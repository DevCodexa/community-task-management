import test from 'node:test';
import assert from 'node:assert/strict';
import { portalDb, migrate, asUser, ids } from './helpers/portal-db.mjs';

const linked = '20261218221000_completed_idea_features.sql';
const routing = '20261218223600_idea_catalog_routing.sql';

async function existingWorkspace(t) {
  const db = await portalDb();
  t.after(() => db.close());
  await migrate(db, '20261218212000_idea_workspaces.sql');
  await migrate(db, '20261218215000_idea_catalog.sql');
  const path = (await db.query("SELECT id FROM idea_catalog WHERE name='PATH'")).rows[0].id;
  const add = async (scope, category, id = null, status = 'completed', kind = 'product') =>
    (
      await db.query(
        "INSERT INTO ideas(kind,category,subject,idea,benefit,catalog_scope,catalog_id,status,responsible_id) VALUES($1,$2,'Başlık','İçerik','Fayda',$3,$4,$5,$6) RETURNING id,status,responsible_id",
        [kind, category, scope, id, status, ids.b],
      )
    ).rows[0];
  const result = async (id) =>
    (await db.query('SELECT id,kind,name,description,parent_id FROM idea_catalog WHERE source_idea_id=$1', [id]))
      .rows;
  const upgrade = async () => {
    await db.exec('RESET ROLE');
    await migrate(db, linked);
    await migrate(db, routing);
    await asUser(db, 'admin');
  };
  return { db, add, path, result, upgrade };
}

test('upgrade publishes historical completions once, preserving previous conversions and unfinished work', async (t) => {
  const { db, add, path, result, upgrade } = await existingWorkspace(t);
  await asUser(db, 'admin');
  const feature = await add('product', 'Eski tür', path);
  const product = await add('independent', 'Yeni ürün');
  const prior = await add('academy', 'Pilot');
  const draft = await add('independent', 'Süreç');
  await db.query("UPDATE ideas SET status='completed' WHERE id<>$1", [draft.id]);
  await db.query("INSERT INTO idea_catalog(kind,name,source_idea_id) VALUES ('academy','Mevcut isim',$1)", [
    prior.id,
  ]);
  await upgrade();
  assert.equal((await result(feature.id))[0].parent_id, path);
  const [entry] = await result(product.id);
  assert.deepEqual(entry, { id: entry.id, kind: 'product', name: 'Başlık', description: 'İçerik', parent_id: null });
  assert.equal((await result(prior.id))[0].name, 'Mevcut isim');
  assert.deepEqual(await result(draft.id), []);
  assert.equal(
    (await db.query('SELECT count(*)::int AS n FROM idea_catalog WHERE source_idea_id IS NOT NULL')).rows[0].n,
    3,
  );
});

test('completion routes all scopes, keeps links and manual edits, and respects explicit removal', async (t) => {
  const { db, add, path, result, upgrade } = await existingWorkspace(t);
  await upgrade();
  const product = await add('independent', 'Yeni ürün', null, 'approved');
  assert.equal(product.responsible_id, ids.b);
  assert.deepEqual(await result(product.id), []);
  const finish = () => db.query("UPDATE ideas SET status='completed' WHERE id=$1", [product.id]);
  await finish();
  const [entry] = await result(product.id);
  assert.equal(entry.kind, 'product');
  await db.query("UPDATE idea_catalog SET name='Yeni başlık' WHERE id=$1", [entry.id]);
  await db.query("UPDATE ideas SET status='review' WHERE id=$1", [product.id]);
  await finish();
  await finish();
  assert.deepEqual(await result(product.id), [{ ...entry, name: 'Yeni başlık' }]);
  await assert.rejects(
    db.query("UPDATE ideas SET category='Pilot' WHERE id=$1", [product.id]),
    (e) => e.code === '22023',
  );
  for (const type of ['Süreç', 'Pilot', 'Araştırma', 'Yeni özellik']) {
    const independent = await add('independent', type);
    assert.equal((await result(independent.id))[0].kind, 'independent');
  }
  const academy = await add('academy', 'Yeni ürün');
  const [course] = await result(academy.id);
  assert.equal(course.kind, 'academy');
  assert.equal((await result((await add('academy', 'Pilot')).id))[0].kind, 'academy');
  for (const [scope, parent] of [
    ['product', path],
    ['product', entry.id],
    ['academy', course.id],
  ]) {
    const feature = await add(scope, 'Yeni özellik', parent);
    const [child] = await result(feature.id);
    assert.equal(child.kind, 'feature');
    assert.equal(child.parent_id, parent);
    await assert.rejects(
      db.query('DELETE FROM idea_catalog WHERE id=$1', [parent]),
      (e) => e.code === '23001' || e.code === '23503',
    );
  }
  for (const kind of ['social', 'community']) {
    const other = await add('independent', 'Yeni ürün', null, 'completed', kind);
    assert.deepEqual(await result(other.id), []);
  }
  const removed = await add('independent', 'Pilot');
  await db.query('DELETE FROM idea_catalog WHERE source_idea_id=$1', [removed.id]);
  await db.query("UPDATE ideas SET subject='Başka ad',status='completed',category='Pilot' WHERE id=$1", [removed.id]);
  assert.deepEqual(await result(removed.id), []);
  assert.equal((await db.query('SELECT subject FROM ideas WHERE id=$1', [removed.id])).rows[0].subject, 'Başka ad');
});

test('stale targets, direct inserts and unauthorized publications are rejected', async (t) => {
  const { db, add, path, result, upgrade } = await existingWorkspace(t);
  await upgrade();
  const invalid = (e) => e.code === '22023';
  const forbidden = (e) => e.code === '42501';
  await assert.rejects(add('product', 'Yeni ürün', path), invalid);
  await assert.rejects(add('product', 'Pilot'), invalid);
  await assert.rejects(add('academy', 'Araştırma', path), invalid);
  await assert.rejects(db.query("INSERT INTO idea_catalog (kind,name) VALUES ('product','Elle')"), forbidden);
  const course = (await result((await add('academy', 'Süreç')).id))[0];
  await assert.rejects(add('academy', 'Yeni ürün', course.id), invalid);
  await assert.rejects(add('product', 'Pilot', course.id), invalid);
  await asUser(db, 'a');
  const userIdea = await add('independent', 'Yeni ürün');
  assert.equal(userIdea.status, 'new');
  assert.equal(userIdea.responsible_id, null);
  assert.deepEqual(await result(userIdea.id), []);
  await assert.rejects(db.query("UPDATE ideas SET status='completed' WHERE id=$1", [userIdea.id]), forbidden);
  await asUser(db, 'super');
  await db.query("UPDATE ideas SET status='completed' WHERE id=$1", [userIdea.id]);
  await asUser(db, 'a');
  await assert.rejects(db.query("UPDATE ideas SET category='Pilot' WHERE id=$1", [userIdea.id]), forbidden);
  assert.deepEqual(
    (await db.query('DELETE FROM idea_catalog WHERE source_idea_id=$1 RETURNING id', [userIdea.id])).rows,
    [],
  );
  assert.equal((await result(userIdea.id))[0].kind, 'product');
  await asUser(db, 'outsider');
  assert.deepEqual(await result(userIdea.id), []);
});


test('manual top-level entries are admin-only and proposal choices are fixed after upgrade', async (t) => {
  const { db, add, result, upgrade } = await existingWorkspace(t);
  await upgrade();
  await db.exec('RESET ROLE');
  await migrate(db, '20261218232500_catalog_manual_entries_fixed_proposals.sql');
  await asUser(db, 'admin');
  for (const kind of ['product', 'academy']) {
    const row = (await db.query("INSERT INTO idea_catalog(kind,name,description) VALUES ($1,'Manual','Description') RETURNING id,source_idea_id", [kind])).rows[0];
    assert.equal(row.source_idea_id, null);
  }
  await assert.rejects(db.query("INSERT INTO idea_catalog(kind,name) VALUES ('independent','Forbidden')"), e => e.code === '22023');
  await assert.rejects(add('academy', 'XXC'), e => e.code === '22023');
  const idea = await add('academy', 'Pilot');
  assert.equal((await result(idea.id))[0].kind, 'academy');
  await asUser(db, 'a');
  await assert.rejects(db.query("INSERT INTO idea_catalog(kind,name) VALUES ('academy','Forbidden')"), e => e.code === '42501');
});


test('deleting a source idea retains the published feature and editing its target does not move it', async (t) => {
  const { db, add, path, result, upgrade } = await existingWorkspace(t);
  await upgrade();
  await db.exec('RESET ROLE');
  await migrate(db, '20261218232500_catalog_manual_entries_fixed_proposals.sql');
  await migrate(db, '20261219003500_idea_catalog_independence.sql');
  await asUser(db, 'admin');
  const target = (await db.query("INSERT INTO idea_catalog(kind,name) VALUES ('product','PET') RETURNING id")).rows[0].id;
  const idea = await add('product', 'Yeni özellik', path);
  const [feature] = await result(idea.id);
  await assert.rejects(db.query("UPDATE idea_catalog SET source_idea_id=NULL WHERE id=$1", [feature.id]), /Catalog source cannot change directly/);
  await db.query("UPDATE ideas SET catalog_id=$2 WHERE id=$1", [idea.id, target]);
  assert.deepEqual(await result(idea.id), [feature]);
  await db.query("UPDATE ideas SET catalog_scope='independent', catalog_id=NULL, category='Pilot' WHERE id=$1", [idea.id]);
  assert.deepEqual(await result(idea.id), [feature]);
  await asUser(db, 'b');
  assert.equal((await db.query("DELETE FROM ideas WHERE id=$1 RETURNING id", [idea.id])).rows.length, 0);
  await asUser(db, 'admin');
  assert.equal((await db.query("DELETE FROM ideas WHERE id=$1 RETURNING id", [idea.id])).rows.length, 1);
  const retained = (await db.query("SELECT id, parent_id, source_idea_id, name FROM idea_catalog WHERE id=$1", [feature.id])).rows[0];
  assert.deepEqual(retained, {id: feature.id, parent_id: path, source_idea_id: null, name: feature.name});
  const other = await add('academy', 'Pilot');
  const [academy] = await result(other.id);
  await db.query("DELETE FROM ideas WHERE id=$1", [other.id]);
  assert.equal((await db.query("SELECT source_idea_id FROM idea_catalog WHERE id=$1", [academy.id])).rows[0].source_idea_id, null);
  await asUser(db, 'a');
  const ownerIdea = await add('product', 'Yeni özellik', path);
  await asUser(db, 'admin');
  await db.query("UPDATE ideas SET status='completed' WHERE id=$1", [ownerIdea.id]);
  const [ownerFeature] = await result(ownerIdea.id);
  await asUser(db, 'a');
  await assert.rejects(db.query("UPDATE ideas SET catalog_id=$2 WHERE id=$1", [ownerIdea.id,target]), e=>e.code==='42501');
  await db.query("DELETE FROM ideas WHERE id=$1", [ownerIdea.id]);
  assert.equal((await db.query("SELECT source_idea_id FROM idea_catalog WHERE id=$1", [ownerFeature.id])).rows[0].source_idea_id, null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,asUser,migrate,ids} from './helpers/portal-db.mjs';
import {ideaCounts,ideaPayload,blankIdea,referenceLink,productGuide} from '../src/lib/ideas.ts';
test('all idea units share counts, validation and safe references',()=>{
 assert.deepEqual(ideaCounts([{status:'new'},{status:'approved'},{status:'waiting'},{status:'review'}]),{total:4,new:1,approved:1,waiting:1});
 assert.throws(()=>ideaPayload('product',blankIdea,false));
 const d={...blankIdea,category:'Yeni özellik',subject:'FIRST',idea:'Idea',benefit:'Benefit',status:'approved'};
 assert.equal(Object.hasOwn(ideaPayload('product',d,false),'status'),false);
 assert.equal(ideaPayload('product',d,true).review_date,null);
 assert.equal(referenceLink('javascript:alert(1)'),null);assert.equal(referenceLink('https://example.invalid/'),'https://example.invalid/');
 assert.deepEqual(productGuide.map(x=>x[0]),['FIRST','STEP','INTO','PATH']);
});
test('idea ownership, category, review authority and active membership enforced in SQL',async t=>{
 const db=await portalDb();t.after(()=>db.close());
 await migrate(db,'20261218212000_idea_workspaces.sql');
 await asUser(db,'a');const idsByKind=[];
 for(const kind of ['product','community','social']){
  const r=(await db.query("INSERT INTO ideas(kind,category,subject,idea,benefit,created_by,created_by_name,status) VALUES($1,'Category','Subject','Idea','Benefit',$2,'Fake','approved') RETURNING id,created_by,status",[kind,ids.b])).rows[0];
  assert.equal(r.created_by,ids.a);assert.equal(r.status,'new');idsByKind.push(r.id);
 }
 const id=idsByKind[0];
 await assert.rejects(db.query("UPDATE ideas SET status='approved' WHERE id=$1",[id]),e=>e.code==='42501');
 await db.query("UPDATE ideas SET idea='Updated' WHERE id=$1",[id]);
 await asUser(db,'b');assert.equal((await db.query('SELECT id FROM ideas')).rows.length,3);assert.equal((await db.query("UPDATE ideas SET idea='Other' WHERE id=$1 RETURNING id",[id])).rows.length,0);
 await asUser(db,'admin');const r=(await db.query("UPDATE ideas SET status='approved',decision='Reviewed',responsible_id=$2 WHERE id=$1 RETURNING decided_by,decided_at",[id,ids.b])).rows[0];assert.equal(r.decided_by,ids.admin);assert.ok(r.decided_at);
 await asUser(db,'outsider');assert.equal((await db.query('SELECT id FROM ideas')).rows.length,0);
 await db.exec('RESET ROLE; SET ROLE anon');await assert.rejects(db.query('SELECT id FROM ideas'),e=>e.code==='42501');
});

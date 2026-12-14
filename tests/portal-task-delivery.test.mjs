import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
const migration='20261210210000_member_task_delivery.sql';
test('member can only start and submit their own task through the scoped RPC',async()=>{
 const db=await portalDb();try{
  await migrate(db,'20261113200634_task_completion_scores.sql');
  await migrate(db,migration);
  await db.exec('CREATE TRIGGER trg_guard_task_updates BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION public.guard_task_updates(); DELETE FROM archived_tasks;');
  await asUser(db,'admin');await db.query('UPDATE tasks SET requires_delivery_link=true WHERE id=$1',[ids.a]);
  await asUser(db,'a');
  const transition=(id,action,link=null)=>db.query('SELECT transition_own_task($1,$2,$3) AS result',[id,action,link]);
  await assert.rejects(transition(ids.b,'start'),e=>e.code==='42501');
  await assert.rejects(transition(ids.a,'complete','https://example.com/result'),e=>e.code==='22023');
  assert.equal((await transition(ids.a,'start')).rows[0].result.status,'started');
  assert.equal((await transition(ids.a,'start')).rows[0].result.status,'started');
  await assert.rejects(transition(ids.a,'complete'),e=>e.code==='22023');
  await assert.rejects(transition(ids.a,'complete','https://user:secret@example.com'),e=>e.code==='22023');
  await assert.rejects(transition(ids.a,'complete','javascript:alert(1)'),e=>e.code==='22023');
  await assert.rejects(transition(ids.a,'done'),e=>e.code==='22023');
  const direct=await db.query("UPDATE tasks SET status='done' WHERE id=$1 RETURNING id",[ids.a]);assert.equal(direct.rows.length,0);
  const link='https://example.com/result';
  assert.equal((await transition(ids.a,'complete',link)).rows[0].result.status,'completed');
  const first=(await db.query('SELECT get_my_profile() AS p')).rows[0].p;
  assert.equal(first.score,10);assert.equal(first.tasks[0].delivery_url,link);assert.equal(first.tasks[0].requires_delivery_link,true);assert.ok(first.tasks[0].completed_at);
  assert.equal((await transition(ids.a,'complete',link)).rows[0].result.status,'completed');
  await assert.rejects(transition(ids.a,'complete','https://example.com/replacement'),e=>e.code==='22023');
  await asUser(db,'b');await assert.rejects(transition(ids.a,'complete',link),e=>e.code==='42501');
  await asUser(db,'outsider');await assert.rejects(transition(ids.a,'start'),e=>e.code==='42501');
  await asUser(db,'admin');await db.query("UPDATE tasks SET status='done' WHERE id=$1",[ids.a]);await db.query('SELECT archive_single_task($1)',[ids.a]);
  await asUser(db,'a');const archived=(await db.query('SELECT get_my_profile() AS p')).rows[0].p;assert.equal(archived.tasks[0].delivery_url,link);assert.equal(archived.tasks[0].archived,true);assert.equal(archived.score,10);
  await asUser(db,'admin');await db.query('SELECT restore_archived_task($1)',[ids.a]);assert.equal((await db.query('SELECT delivery_url FROM tasks WHERE id=$1',[ids.a])).rows[0].delivery_url,link);
  await db.query("UPDATE tasks SET status='backlog' WHERE id=$1",[ids.a]);
  await db.query('UPDATE tasks SET assignee_id=$1 WHERE id=$2',[ids.b,ids.a]);
  await asUser(db,'b');const reassigned=(await db.query('SELECT get_my_profile() AS p')).rows[0].p;
  assert.equal(reassigned.tasks.find(t=>t.id===ids.a).delivery_url,null);
  await db.exec("RESET ROLE; SET ROLE anon");await assert.rejects(transition(ids.a,'start'),e=>e.code==='42501');
 }finally{await db.close()}
});

test('direct completion is owner-scoped and optional delivery stays optional',async()=>{
 const db=await portalDb();try{
  await migrate(db,'20261113200634_task_completion_scores.sql');
  await migrate(db,migration);
  await migrate(db,'20261215000100_direct_member_completion.sql');
  await db.exec('CREATE TRIGGER trg_guard_task_updates BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION public.guard_task_updates(); DELETE FROM archived_tasks;');
  await asUser(db,'admin');await db.query('UPDATE tasks SET requires_delivery_link=true WHERE id=$1',[ids.a]);
  await asUser(db,'a');
  const transition=(id,link=null)=>db.query("SELECT transition_own_task($1,'complete',$2) AS result",[id,link]);
  await assert.rejects(transition(ids.b),e=>e.code==='42501');
  await assert.rejects(transition(ids.a,'javascript:alert(1)'),e=>e.code==='22023');
  assert.equal((await transition(ids.a)).rows[0].result.status,'completed');
  assert.equal((await transition(ids.a)).rows[0].result.status,'completed');
  const result=(await db.query('SELECT get_my_profile() AS p')).rows[0].p;
  assert.equal(result.score,10);assert.equal(result.tasks[0].delivery_url,null);assert.ok(result.tasks[0].completed_at);
  await asUser(db,'outsider');await assert.rejects(transition(ids.a),e=>e.code==='42501');
 }finally{await db.close()}
});

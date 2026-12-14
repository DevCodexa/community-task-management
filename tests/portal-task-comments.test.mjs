import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('task comments are shared with administrators but inaccessible to unrelated members',async()=>{
 const db=await portalDb();try{
  await migrate(db,'20261113200634_task_completion_scores.sql');
  await migrate(db,'20261210210000_member_task_delivery.sql');
  await migrate(db,'20261211000500_task_contributors.sql');
  await migrate(db,'20261215000200_task_comments.sql');
  await asUser(db,'a');
  const add=(task,body,members=[])=>db.query('SELECT public.add_task_comment($1,$2,$3::uuid[]) AS result',[task,body,members]);
  const read=task=>db.query('SELECT public.get_task_comments($1) AS result',[task]);
  await assert.rejects(add(ids.b,'Not my task'),e=>e.code==='42501');
  await assert.rejects(add(ids.a,'   '),e=>e.code==='22023');
  await assert.rejects(add(ids.a,'Invalid contributor',[ids.outsider]),e=>e.code==='22023');
  await add(ids.a,'Work finished',[ids.b]);
  const own=(await read(ids.a)).rows[0].result;
  assert.equal(own.comments.length,1);assert.equal(own.comments[0].body,'Work finished');assert.deepEqual(own.comments[0].contributor_names,['b']);
  await asUser(db,'b');await assert.rejects(read(ids.a),e=>e.code==='42501');
  await asUser(db,'admin');assert.equal((await read(ids.a)).rows[0].result.comments.length,1);
  await add(ids.a,'Reviewed');
  await asUser(db,'a');assert.equal((await read(ids.a)).rows[0].result.comments.length,2);
  await asUser(db,'outsider');await assert.rejects(read(ids.a),e=>e.code==='42501');
  await db.exec('RESET ROLE; SET ROLE anon');await assert.rejects(read(ids.a),e=>e.code==='42501');
 }finally{await db.close()}
});

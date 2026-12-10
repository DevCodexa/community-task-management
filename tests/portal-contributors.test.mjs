import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('contributors are separate from assignment; invitation is verified, one-time, and task-specific',async()=>{
 const db=await portalDb();try{
 await migrate(db,'20261211000500_task_contributors.sql');
 await asUser(db,'b');
 assert.equal((await db.query('SELECT get_task_contributors($1) AS ctx',[ids.a])).rows[0].ctx,null);
 await assert.rejects(db.query('SELECT change_task_contributor($1,$2,true)',[ids.a,ids.b]),e=>e.code==='42501');
 await asUser(db,'a');
 const token=(await db.query('SELECT create_contributor_invite($1) AS token',[ids.a])).rows[0].token;
 await asUser(db,'outsider');await assert.rejects(db.query('SELECT join_contributor_invite($1)',[token]),e=>e.code==='42501');
 await asUser(db,'b');assert.equal((await db.query('SELECT join_contributor_invite($1) AS id',[token])).rows[0].id,ids.a);
 await assert.rejects(db.query('SELECT join_contributor_invite($1)',[token]),e=>e.code==='42501');
 assert.equal((await db.query('SELECT my_contributed_tasks() AS tasks')).rows[0].tasks[0].id,ids.a);
 assert.equal((await db.query('SELECT * FROM tasks WHERE id=$1',[ids.a])).rows.length,0);
 await asUser(db,'a');const ctx=(await db.query('SELECT get_task_contributors($1) AS ctx',[ids.a])).rows[0].ctx;assert.equal(ctx.members[0].id,ids.b);
 assert.equal((await db.query('SELECT assignee_id FROM tasks WHERE id=$1',[ids.a])).rows[0].assignee_id,ids.a);
 await asUser(db,'b');await db.query('SELECT change_task_contributor($1,$2,false)',[ids.a,ids.b]);assert.equal((await db.query('SELECT my_contributed_tasks() AS tasks')).rows[0].tasks.length,0);
 }finally{await db.close()}
});

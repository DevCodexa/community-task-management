import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('completion actor is recorded at transition, not guessed from assignee or archivist',async()=>{
 const db=await portalDb();try{
 await migrate(db,'20261113200634_task_completion_scores.sql');
 await migrate(db,'20261210210000_member_task_delivery.sql');
 await migrate(db,'20261211000400_completion_actor.sql');
 await asUser(db,'admin');
 await db.query('DELETE FROM archived_tasks WHERE id=$1',[ids.a]);
 await db.query("UPDATE tasks SET status='completed' WHERE id=$1",[ids.a]);
 await asUser(db,'super');await db.query('SELECT archive_single_task($1)',[ids.a]);
 const actors=(await db.query('SELECT * FROM read_completion_actors(ARRAY[$1::uuid,$2::uuid])',[ids.a,ids.b])).rows;
 assert.equal(actors.length,1);assert.equal(actors[0].actor_name,'admin');
 await asUser(db,'a');await assert.rejects(db.query('SELECT * FROM read_completion_actors(ARRAY[$1::uuid])',[ids.a]),e=>e.code==='42501');
 await asUser(db,'super');await db.query('SELECT restore_archived_task($1)',[ids.a]);
 await db.query('SELECT archive_single_task($1)',[ids.a]);
 assert.equal((await db.query('SELECT * FROM read_completion_actors(ARRAY[$1::uuid])',[ids.a])).rows[0].actor_name,'admin');
 }finally{await db.close()}
});

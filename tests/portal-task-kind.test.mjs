import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('task kind is validated, independent of status, and retained through archive and restore',async()=>{
 const db=await portalDb();try{
 await migrate(db,'20261113200634_task_completion_scores.sql');
 await migrate(db,'20261210210000_member_task_delivery.sql');
 await migrate(db,'20261211000200_task_kind_labels.sql');
 await asUser(db,'admin');
 await db.query("DELETE FROM archived_tasks WHERE id=$1",[ids.a]);
 assert.equal((await db.query("SELECT task_kind FROM tasks WHERE id=$1",[ids.a])).rows[0].task_kind,'general');
 await assert.rejects(db.query("UPDATE tasks SET task_kind='started' WHERE id=$1",[ids.a]),e=>e.code==='23514');
 await db.query("UPDATE tasks SET task_kind='bug',status='completed' WHERE id=$1",[ids.a]);
 await asUser(db,'a');
 const profile=(await db.query('SELECT get_my_profile() AS p')).rows[0].p;
 assert.equal(profile.tasks.find(t=>t.id===ids.a).task_kind,'bug');
 await asUser(db,'admin');
 await db.query('SELECT archive_single_task($1)',[ids.a]);
 assert.equal((await db.query('SELECT task_kind FROM archived_tasks WHERE id=$1',[ids.a])).rows[0].task_kind,'bug');
 await db.query('SELECT restore_archived_task($1)',[ids.a]);
 assert.equal((await db.query('SELECT task_kind FROM tasks WHERE id=$1',[ids.a])).rows[0].task_kind,'bug');
 }finally{await db.close()}
});

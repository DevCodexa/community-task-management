import test from 'node:test';
import assert from 'node:assert/strict';
import {portalDb,migrate,ids} from './helpers/portal-db.mjs';
test('completion notices require an actual transition and ignore duplicate terminal states',async t=>{
 const db=await portalDb();t.after(()=>db.close());
 await migrate(db,'20261113200634_task_completion_scores.sql');
 await db.exec(`CREATE TABLE public.notifications(id uuid DEFAULT gen_random_uuid(),title text,message text,type text,related_id uuid,related_type text,user_id uuid,actor_id uuid,actor_name text,dedupe_key text UNIQUE);`);
 await migrate(db,'20261219005000_completion_notice_transition.sql');
 await db.exec('CREATE TRIGGER trg_notify_task_completed AFTER UPDATE OF status ON tasks FOR EACH ROW EXECUTE FUNCTION notify_task_completed()');
 const n=async()=>Number((await db.query('SELECT count(*) AS n FROM notifications WHERE related_id=$1',[ids.a])).rows[0].n);
 await db.query("UPDATE tasks SET status='started' WHERE id=$1",[ids.a]);assert.equal(await n(),0);
 await db.query("UPDATE tasks SET status='in_progress' WHERE id=$1",[ids.a]);assert.equal(await n(),0);
 await db.query("UPDATE tasks SET title='Read or edit' WHERE id=$1",[ids.a]);assert.equal(await n(),0);
 await db.query("UPDATE tasks SET status='completed' WHERE id=$1",[ids.a]);const first=await n();assert.ok(first>0);
 for(const status of ['completed','done','completed']){await db.query('UPDATE tasks SET status=$1 WHERE id=$2',[status,ids.a]);assert.equal(await n(),first)}
 await db.query("UPDATE tasks SET status='backlog' WHERE id=$1",[ids.a]);await db.query("UPDATE tasks SET status='completed' WHERE id=$1",[ids.a]);assert.equal(await n(),first);
});

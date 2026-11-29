import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const a='a0000000-0000-4000-8000-000000000001', b='a0000000-0000-4000-8000-000000000002', task='a0000000-0000-4000-8000-000000000003';
async function setup(t) {
 const db=new PGlite(); t.after(()=>db.close());
 await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE TABLE public.members(id uuid PRIMARY KEY, name text, email text, is_active boolean);
 CREATE TABLE public.tasks(id uuid PRIMARY KEY, title text, assignee_id uuid, deadline timestamptz, status text);
 INSERT INTO members VALUES ('${a}','A','a@example.invalid',true),('${b}','B','b@example.invalid',true);
 `);
 await db.exec(await readFile(new URL('../supabase/proposals/portal-task-notification-producer.sql',import.meta.url),'utf8'));
 await db.exec("INSERT INTO portal_notification_config(portal_origin) VALUES ('https://portal.example.invalid/')");
 return db;
}
async function insert(db) {
 await db.query("INSERT INTO tasks VALUES ($1,'Test',$2,'2030-01-03 18:00+03','backlog')",[task,a]);
}
async function active(db) {return (await db.query('SELECT * FROM portal_task_notification_outbox WHERE cancelled_at IS NULL ORDER BY template_code')).rows;}
async function remind(db,clock) {await db.query('SELECT stage_due_portal_reminders($1)',[clock]);}
test('assignment and Istanbul reminder are idempotent; missed run catches up before deadline',async t=>{
 const db=await setup(t); await insert(db);
 assert.equal((await active(db)).length,1);
 assert.equal((await active(db))[0].template_params.portal_url,'https://portal.example.invalid/?task='+task);
 await remind(db,'2030-01-02T05:59:59Z'); assert.equal((await active(db)).length,1);
 await remind(db,'2030-01-02T06:05:00Z'); await remind(db,'2030-01-02T07:00:00Z');
 const rows=await active(db); assert.equal(rows.length,2);
 assert.equal(new Date(rows[1].available_at).toISOString(),'2030-01-02T06:00:00.000Z');
});
test('reassignment, changed deadline, completion and deletion cancel old intents',async t=>{
 const db=await setup(t); await insert(db); await remind(db,'2030-01-02T07:00:00Z');
 await db.query('UPDATE tasks SET assignee_id=$1 WHERE id=$2',[b,task]);
 assert.deepEqual((await active(db)).map(x=>x.assignee_id),[b]);
 await db.exec("UPDATE tasks SET deadline='2030-01-04 18:00+03'");
 assert.equal((await active(db)).length,1);
 await remind(db,'2030-01-03T07:00:00Z'); assert.equal((await active(db)).length,2);
 await db.exec("UPDATE tasks SET status='completed'"); assert.equal((await active(db)).length,0);
 await db.exec("UPDATE tasks SET status='backlog'"); assert.equal((await active(db)).length,1);
 await db.exec('DELETE FROM tasks'); assert.equal((await active(db)).length,0);
});
test('no reminder without deadline, after deadline, or without active recipient; no public access',async t=>{
 const db=await setup(t); await insert(db); await remind(db,'2030-01-04T00:00:00Z'); assert.equal((await active(db)).length,1);
 await db.exec('UPDATE tasks SET deadline=NULL'); await remind(db,'2030-01-02T07:00:00Z'); assert.equal((await active(db)).length,1);
 await db.exec("UPDATE members SET is_active=false; UPDATE tasks SET deadline='2030-01-03 18:00+03'");
 assert.equal((await active(db)).length,0);
 await db.exec('SET ROLE authenticated');
 await assert.rejects(db.query('SELECT * FROM portal_task_notification_outbox'),/permission denied/);
 await assert.rejects(db.query('SELECT stage_due_portal_reminders()'),/permission denied/);
 await db.exec('RESET ROLE; SET ROLE anon');
 await assert.rejects(db.query('SELECT * FROM portal_notification_config'),/permission denied/);
 await db.exec('RESET ROLE');
});

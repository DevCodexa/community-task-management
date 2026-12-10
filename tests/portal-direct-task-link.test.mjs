import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('claimed mail yields one task read-only, without account access; expiry and revocation enforced',async()=>{
 const db=await portalDb();try{
 await db.exec("CREATE TABLE email_queue(id bigint PRIMARY KEY,template_code text,template_params jsonb,recipient_email text,delivery_claim_token uuid,status text)");
 const claim='b0000000-0000-4000-8000-000000000001',token='ab'.repeat(32),hash=createHash('sha256').update(token).digest('hex');
 await db.query("INSERT INTO email_queue VALUES(1,'portal_task_assigned',$1,'a@example.invalid',$2,'pending')",[JSON.stringify({task_id:ids.a,assignee_id:ids.a}),claim]);
 await migrate(db,'20261211000300_scoped_task_mail_links.sql');
 await db.exec('SET ROLE service_role');
 assert.equal((await db.query('SELECT issue_task_mail_link(1,$1,$2) AS ok',[claim,hash])).rows[0].ok,true);
 await db.exec('RESET ROLE; SET ROLE anon');
 const read=()=>db.query('SELECT read_task_mail_link($1) AS task',[token]);
 assert.equal((await read()).rows[0].task.title,'a task');
 assert.deepEqual(Object.keys((await read()).rows[0].task).sort(),['deadline','description','points','status','title']);
 assert.equal((await db.query("SELECT read_task_mail_link('bad') AS task")).rows[0].task,null);
 await assert.rejects(db.query('SELECT * FROM tasks'),e=>e.code==='42501');
 await assert.rejects(db.query('SELECT issue_task_mail_link(1,$1,$2)',[claim,hash]),e=>e.code==='42501');
 await db.exec('RESET ROLE');await db.query("UPDATE private.task_mail_links SET expires_at=now()-interval '1 second'");
 await db.exec('SET ROLE anon');assert.equal((await read()).rows[0].task,null);
 await db.exec('RESET ROLE');await db.query("UPDATE private.task_mail_links SET expires_at=now()+interval '1 day'");
 await asUser(db,'admin');await db.query('UPDATE tasks SET assignee_id=$1 WHERE id=$2',[ids.b,ids.a]);await db.query('UPDATE tasks SET assignee_id=$1 WHERE id=$2',[ids.a,ids.a]);
 await db.exec('RESET ROLE; SET ROLE anon');assert.equal((await read()).rows[0].task,null);
 }finally{await db.close()}
});

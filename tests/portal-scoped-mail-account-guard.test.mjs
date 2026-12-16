import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {portalDb,migrate,asUser,ids} from './helpers/portal-db.mjs';
test('wrong signed-in account cannot view or consume a task mail token',async()=>{
 const db=await portalDb();try{
  await db.exec("CREATE TABLE email_queue(id bigint PRIMARY KEY,template_code text,template_params jsonb,recipient_email text,delivery_claim_token uuid,status text)");
  await migrate(db,'20261211000300_scoped_task_mail_links.sql');
  await migrate(db,'20261216000900_single_use_task_mail_links.sql');
  await db.exec(await readFile(new URL('../supabase/proposals/131_scoped_mail_account_guard.sql',import.meta.url),'utf8'));
  const token='a'.repeat(64),hash=createHash('sha256').update(token).digest('hex');
  const issue=()=>db.query("INSERT INTO private.task_mail_links VALUES($1,$2,$2,'a@example.invalid',now()+interval '1 day')",[hash,ids.a]);
  const read=async()=> (await db.query('SELECT read_task_mail_link($1) AS value',[token])).rows[0].value;
  await issue();await asUser(db,'b');assert.equal(await read(),null);
  await asUser(db,'outsider');assert.equal(await read(),null);
  await asUser(db,'a');assert.equal((await read()).task_id,ids.a);assert.equal(await read(),null);
  await db.exec('RESET ROLE');await issue();
  await db.query("UPDATE private.task_mail_links SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[hash]);
  await asUser(db,'a');assert.equal(await read(),null);
  await db.exec('RESET ROLE');await db.query('DELETE FROM private.task_mail_links WHERE token_hash=$1',[hash]);await issue();
  await db.query("SELECT set_config('test.uid','',false)");await db.exec('SET ROLE anon');
  const anonymous=await read();assert.equal(anonymous.title,'a task');assert.equal(anonymous.task_id,undefined);assert.equal(await read(),null);
 }finally{await db.close()}
});

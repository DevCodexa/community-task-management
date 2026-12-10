import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {freshSQL} from '../scripts/database-plan.mjs';

const admin='10000000-0000-4000-8000-000000000001';
const person='10000000-0000-4000-8000-000000000002';
const teammate='10000000-0000-4000-8000-000000000003';
const dept='20000000-0000-4000-8000-000000000001';
const area='20000000-0000-4000-8000-000000000002';
const project='20000000-0000-4000-8000-000000000003';
const task='30000000-0000-4000-8000-000000000001';
const contract={
 welcome_member:['member_name','join_date'],
 task_assigned:['member_name','task_name','deadline'],
 department_member:['member_name','department_name'],
 area_member:['member_name','area_name'],
 project_member:['member_name','project_name'],
 birthday_personal:['member_name'],
 birthday_team:['birthday_person']
};

test('Task Manager real producers enqueue Worker-compatible jobs without browser grants or delivery',async t=>{
 const db=new PGlite({extensions:{pg_trgm}});t.after(()=>db.close());
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 await db.exec(await read('./helpers/supabase-auth.sql'));
 await db.exec(await freshSQL());
 await db.exec(await read('./helpers/admin-fixture.sql'));
 // Isolated fixture templates only. These do not enable any hosted template or SMTP.
 for(const [code,keys] of Object.entries(contract)){
  await db.query("update email_templates set is_active=true, subject=$2, html_content=$3 where template_code=$1",[code,'Fixture '+keys.map(k=>'{{'+k+'}}').join(' '),'<p>'+keys.map(k=>'{{'+k+'}}').join(' ')+'</p>']);
 }
 // Avoid accidental birthdays for the admin/teammate regardless of CI date.
 await db.exec("update members set birth_month=case when extract(month from now() at time zone 'Europe/Istanbul')=1 then 2 else 1 end,birth_day=1 where id='"+admin+"'");
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:admin,role:'authenticated'})]);
 await db.exec('SET ROLE authenticated');
 await db.exec(`
 insert into members(id,name,email,birth_day,birth_month,system_role)
 values ('${person}','Ada','ada@example.invalid',extract(day from now() at time zone 'Europe/Istanbul'),extract(month from now() at time zone 'Europe/Istanbul'),'User'),
 ('${teammate}','Deniz','deniz@example.invalid',1,case when extract(month from now() at time zone 'Europe/Istanbul')=1 then 2 else 1 end,'User');
 insert into tasks(id,title,assignee_id,status,deadline) values('${task}','Fixture task','${person}','backlog','2030-01-03T12:00:00Z');
 insert into org_departments(id,name) values('${dept}','Fixture department');
 insert into org_areas(id,department_id,name) values('${area}','${dept}','Fixture area');
 insert into org_projects(id,area_id,name) values('${project}','${area}','Fixture project');
 insert into org_department_members(department_id,user_id) values('${dept}','${person}'),('${dept}','${teammate}');
 insert into org_area_members(area_id,user_id) values('${area}','${person}'),('${area}','${teammate}');
 insert into org_project_members(project_id,user_id) values('${project}','${person}'),('${project}','${teammate}');
 `);
 for(const table of ['email_queue','email_settings','email_templates','email_send_logs']){
  await assert.rejects(db.query('select * from '+table),e=>e.code==='42501');
 }
 await db.exec('RESET ROLE; SET ROLE anon');
 await assert.rejects(db.query('select * from email_queue'),e=>e.code==='42501');
 await db.exec('RESET ROLE; SET ROLE service_role');
 await db.exec('select public.enqueue_birthday_emails(); select public.enqueue_birthday_emails()');
 const {rows}=await db.query(`select q.id,q.recipient_email,q.template_code,q.template_params,q.status,q.attempt_count,
 q.delivery_claim_token,q.next_attempt_at,q.idempotency_key,t.is_active,t.subject,t.html_content
 from email_queue q join email_templates t using(template_code)
 where q.recipient_email in ('ada@example.invalid','deniz@example.invalid') order by q.id`);
 for(const code of Object.keys(contract)){
  const jobs=rows.filter(r=>r.template_code===code);
  assert.equal(jobs.length,['task_assigned','birthday_personal','birthday_team'].includes(code)?1:2,code);
  for(const job of jobs){
   assert.equal(job.status,'pending');
   assert.equal(job.attempt_count,0);
   assert.equal(job.delivery_claim_token,null);
   assert.ok(job.next_attempt_at);
   assert.equal(job.is_active,true);
   for(const key of contract[code]) assert.ok(String(job.template_params[key]??'').trim(),code+':'+key);
  }
 }
 const personal=rows.find(r=>r.template_code==='birthday_personal'),team=rows.find(r=>r.template_code==='birthday_team');
 assert.equal(personal.recipient_email,'ada@example.invalid');
 assert.equal(team.recipient_email,'deniz@example.invalid');
 assert.equal(team.template_params.birthday_person,'Ada');
 assert.ok(personal.idempotency_key && team.idempotency_key && personal.idempotency_key!==team.idempotency_key);
 // Mirrors the worker's compare-and-set claim predicate; no provider or send state.
 const id=rows.find(r=>r.template_code==='task_assigned').id;
 const claim=()=>db.query("update email_queue set delivery_claim_token=gen_random_uuid(),delivery_claimed_at=now(),attempt_count=attempt_count+1 where id=$1 and status='pending' and delivery_claim_token is null and attempt_count=0 and next_attempt_at<=now() returning id",[id]);
 assert.equal((await claim()).rows.length,1);
 assert.equal((await claim()).rows.length,0);
 assert.equal((await db.query("select status from email_queue where id=$1",[id])).rows[0].status,'pending');
 await db.exec('RESET ROLE');
});

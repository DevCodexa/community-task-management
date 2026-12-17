import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('contributor notice belongs only to a newly added active non-assignee',async()=>{
 const db=new PGlite();try{
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA private;
 CREATE TYPE public.notification_type_enum AS ENUM ('task_contributor','task_due','task_overdue','birthday_upcoming');
 CREATE TABLE public.members(id uuid PRIMARY KEY,is_active boolean NOT NULL,name text,birth_day integer,birth_month integer);
 CREATE TABLE public.tasks(id uuid PRIMARY KEY,title text,assignee_id uuid,status text,deadline timestamptz);
 CREATE TABLE private.task_contributors(task_id uuid,member_id uuid,PRIMARY KEY(task_id,member_id));
 CREATE TABLE public.notices(member_id uuid,type public.notification_type_enum,title text,dedupe_key text UNIQUE);
 CREATE FUNCTION private.emit_member_notice(p_member uuid,p_type public.notification_type_enum,p_title text,p_message text,p_entity uuid,p_related text,p_key text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$ INSERT INTO public.notices SELECT p_member,p_type,p_title,p_key FROM public.members WHERE id=p_member AND is_active ON CONFLICT DO NOTHING $$;
 INSERT INTO public.members(id,is_active) VALUES ('a0000000-0000-4000-8000-000000000001',true),('a0000000-0000-4000-8000-000000000002',true),('a0000000-0000-4000-8000-000000000003',false);
 INSERT INTO public.tasks(id,title,assignee_id,status) VALUES ('b0000000-0000-4000-8000-000000000001','Task','a0000000-0000-4000-8000-000000000001','backlog');`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261217210300_task_contributor_notifications.sql',import.meta.url),'utf8'));
 await db.exec(`INSERT INTO private.task_contributors VALUES
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003');
 INSERT INTO private.task_contributors VALUES ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002') ON CONFLICT DO NOTHING;`);
 assert.deepEqual((await db.query('SELECT member_id,type FROM public.notices')).rows,[{member_id:'a0000000-0000-4000-8000-000000000002',type:'task_contributor'}]);
 await db.exec("UPDATE public.tasks SET status='completed'; DELETE FROM private.task_contributors; INSERT INTO private.task_contributors VALUES ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002')");
 assert.equal((await db.query('SELECT * FROM public.notices')).rows.length,1);
 await db.exec("UPDATE public.tasks SET status='backlog',deadline=now()+interval '1 hour'; SELECT private.stage_due_in_app_notices(); SELECT private.stage_due_in_app_notices()");
 assert.equal((await db.query("SELECT * FROM public.notices WHERE type='task_due'")).rows.length,2);
 await db.exec("UPDATE public.tasks SET status='completed'; SELECT private.stage_due_in_app_notices()");
 assert.equal((await db.query("SELECT * FROM public.notices WHERE type='task_due'")).rows.length,2);
 }finally{await db.close()}
});

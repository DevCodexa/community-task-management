import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {freshSQL} from '../scripts/database-plan.mjs';

test('mail schema gate passes clean install, detects missing claim and browser grant regression',async t=>{
 const db=new PGlite({extensions:{pg_trgm}});t.after(()=>db.close());
 const read=p=>readFile(new URL(p,import.meta.url),'utf8');
 await db.exec(await read('./helpers/supabase-auth.sql'));
 await db.exec(await freshSQL());
 const sql=await read('../supabase/audits/mail_worker_schema_gate.sql');
 const gate=async()=>Object.fromEntries((await db.query(sql)).rows.map(r=>[r.name,r.ready]));
 const baseline=await gate();
 assert.equal(Object.keys(baseline).length,33);
 assert.deepEqual(Object.entries(baseline).filter(([,ok])=>!ok),[]);
 await db.exec('ALTER TABLE public.email_queue DROP COLUMN delivery_claimed_at CASCADE');
 assert.equal((await gate())['column:email_queue.delivery_claimed_at'],false);
 await db.exec('GRANT SELECT (setting_value) ON public.email_settings TO anon');
 assert.equal((await gate())['browser_denied:email_settings'],false);
 await db.exec('REVOKE SELECT (setting_value) ON public.email_settings FROM anon; REVOKE UPDATE ON public.email_queue FROM service_role');
 assert.equal((await gate())['worker_update:email_queue'],false);
});

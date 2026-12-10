import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {previousDefinitions,rolloutSQL} from '../scripts/mail-rollout-plan.mjs';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
async function fixture(t){
 const db=new PGlite({extensions:{pg_trgm}});t.after(()=>db.close());
 await db.exec(await read('./helpers/supabase-auth.sql'));
 await db.exec(await read('../supabase/bootstrap/schema.sql'));
 await db.exec(await read('../supabase/bootstrap/reference-data.sql'));
 for(const {name,definition} of await previousDefinitions()){
  await db.exec(definition);
  await db.exec('REVOKE EXECUTE ON FUNCTION public.'+name+' FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.'+name+' TO service_role');
 }
 await db.exec("CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations(version text PRIMARY KEY); INSERT INTO supabase_migrations.schema_migrations(version) VALUES ('20261122195412') ON CONFLICT DO NOTHING;");
 await db.exec("insert into email_queue(recipient_email,template_code) values('fixture@example.invalid','welcome_member')");
 return db;
}
test('guarded rollout executes canonical SQL against observed pre-claim function versions and preserves rows/history',async t=>{
 const db=await fixture(t);
 const rows=async()=> (await db.query('select id,status,template_code,template_params from email_queue order by id')).rows;
 const before=await rows();
 await db.exec(await rolloutSQL());
 assert.deepEqual(await rows(),before);
 const result=(await db.query(await read('../supabase/verification/email-delivery-claims.sql'))).rows[0];
 assert.equal(result.valid_claim_columns,4);
 assert.equal(result.valid_claim_indexes,2);
 assert.equal(result.restricted_claim_aware_functions,2);
 assert.equal(result.restricted_queue_tables,2);
 assert.equal(result.claim_history_entries,0); // no fabricated migration history
 assert.equal(result.latest_recorded_version,'20261122195412');
 assert.equal((await db.query("select count(*)::int n from manual_mail_requests")).rows[0].n,0);
 await assert.rejects(db.exec(await rolloutSQL()),/unexpected partial or existing migration/);
 await db.exec('ROLLBACK');
 assert.deepEqual(await rows(),before);
});
test('unexpected function body fails before DDL or mail changes',async t=>{
 const db=await fixture(t);
 await db.exec("CREATE OR REPLACE FUNCTION public.enqueue_birthday_emails(p_personal_only boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$BEGIN RETURN; END;$$;");
 await assert.rejects(db.exec(await rolloutSQL()),/unexpected previous function/);
 await db.exec('ROLLBACK');
 assert.equal((await db.query("select count(*)::int n from information_schema.columns where table_schema='public' and table_name='email_queue' and column_name='delivery_claim_token'")).rows[0].n,0);
 assert.equal((await db.query("select to_regclass('public.manual_mail_requests') is null as absent")).rows[0].absent,true);
});

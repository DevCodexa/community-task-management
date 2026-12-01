// Offline SQL generator, never connects to a database and never updates migration history.
// Review the emitted transaction with the DB owner; run ONLY with explicit production approval.
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {migrationSQL} from './database-plan.mjs';
export const versions=[
 '20261104204533_email_delivery_claims.sql',
 '20261112195906_allow_birthdays_without_email.sql',
 '20261129211534_manual_mail_requests.sql'
];
const old=[
 ['cancel_stale_birthday_jobs_on_date_change()','20261026009000_cancel_stale_birthday_notifications_on_date_change.sql'],
 ['enqueue_birthday_emails(boolean)','20261026007000_avoid_resending_delivered_birthday_mail.sql']
];
export function functionDefinition(sql,name){
 const start=sql.indexOf('CREATE OR REPLACE FUNCTION public.'+name.split('(')[0]+'(');
 if(start<0)throw Error('Missing original function '+name);
 const text=sql.slice(start);
 const match=text.match(/AS (\$[A-Za-z_]*\$)([\s\S]*?)\1\s*;/i);
 if(!match)throw Error('Unexpected function definition '+name);
 return {definition:text.slice(0,match.index+match[0].length),body:match[2]};
}
export async function previousDefinitions(){
 return Promise.all(old.map(async ([name,file])=>({name,...functionDefinition(await migrationSQL(file),name)})));
}
export async function rolloutSQL(){
 const prev=await previousDefinitions();
 const guards=prev.map(({name,body})=>`
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.${name}')
    AND md5(p.prosrc)='${createHash('md5').update(body).digest('hex')}' AND p.prosecdef
    AND p.proconfig=ARRAY['search_path=pg_catalog, public']
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND has_function_privilege('service_role',p.oid,'EXECUTE')) THEN
   RAISE EXCEPTION 'Mail rollout stopped: unexpected previous function ${name}';
 END IF;`).join('\n');
 const sql=(await Promise.all(versions.map(migrationSQL))).map(s=>s.replace(/^\s*(BEGIN|COMMIT);\s*$/gm,'')).join('\n');
 return `-- Reviewed source files: ${versions.join(', ')}
-- No scheduler, role assignment, delivery invocation or history edits.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- Require no active legacy consumers and a reviewed backup BEFORE running.
LOCK TABLE public.email_queue, public.speaker_email_queue IN ACCESS EXCLUSIVE MODE;
DO $preflight$
BEGIN
 IF to_regclass('public.manual_mail_requests') IS NOT NULL
 OR to_regclass('public.email_queue_unclaimed_pending_idx') IS NOT NULL
 OR to_regclass('public.speaker_email_queue_unclaimed_pending_idx') IS NOT NULL
 OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
   AND table_name IN ('email_queue','speaker_email_queue')
   AND column_name IN ('delivery_claim_token','delivery_claimed_at')) THEN
   RAISE EXCEPTION 'Mail rollout stopped: unexpected partial or existing migration';
 END IF;
 IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version IN ('20261104204533','20261112195906','20261129211534')) THEN
   RAISE EXCEPTION 'Mail rollout stopped: source migration history already recorded';
 END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relname IN ('email_queue','speaker_email_queue')
       AND c.relrowsecurity AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
       AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
       AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       AND has_table_privilege('service_role',c.oid,'SELECT')
       AND has_table_privilege('service_role',c.oid,'UPDATE'))<>2 THEN
   RAISE EXCEPTION 'Mail rollout stopped: unexpected queue privileges';
 END IF;
 ${guards}
END;
$preflight$;
${sql}
DO $postflight$
BEGIN
 IF (SELECT count(*) FROM information_schema.columns WHERE table_schema='public'
      AND table_name IN ('email_queue','speaker_email_queue')
      AND ((column_name='delivery_claim_token' AND data_type='uuid') OR
           (column_name='delivery_claimed_at' AND data_type='timestamp with time zone'))
      AND is_nullable='YES')<>4 THEN
    RAISE EXCEPTION 'Mail rollout failed: claim columns';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid='public.manual_mail_requests'::regclass
    AND c.relrowsecurity AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
    AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
    AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    AND has_table_privilege('service_role',c.oid,'SELECT')
    AND has_table_privilege('service_role',c.oid,'INSERT')
    AND has_table_privilege('service_role',c.oid,'UPDATE')
    AND NOT has_table_privilege('service_role',c.oid,'DELETE,TRUNCATE,REFERENCES,TRIGGER')) THEN
   RAISE EXCEPTION 'Mail rollout failed: request ledger privileges';
 END IF;
END;
$postflight$;
COMMIT;
`;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3||process.argv[2]!=='--review-sql'){
  console.error('Usage: node scripts/mail-rollout-plan.mjs --review-sql > /tmp/mail-rollout.sql');
  process.exitCode=1;
 }else process.stdout.write(await rolloutSQL());
}

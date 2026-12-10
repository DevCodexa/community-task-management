-- Catalog-only pre/postflight. Never calls queue producers or provider endpoints.
-- Run against the intended project using an authorized read-only SQL session.
WITH expected_columns(table_name,column_name,data_type) AS (
  VALUES ('email_queue','delivery_claim_token','uuid'),
         ('email_queue','delivery_claimed_at','timestamp with time zone'),
         ('speaker_email_queue','delivery_claim_token','uuid'),
         ('speaker_email_queue','delivery_claimed_at','timestamp with time zone')
), expected_indexes(table_name,index_name,first_column) AS (
  VALUES ('email_queue','email_queue_unclaimed_pending_idx','next_attempt_at'),
         ('speaker_email_queue','speaker_email_queue_unclaimed_pending_idx','scheduled_at')
), expected_functions(signature) AS (
  VALUES ('public.cancel_stale_birthday_jobs_on_date_change()'),
         ('public.enqueue_birthday_emails(boolean)')
), tables AS (
  SELECT c.oid,c.relname,c.relrowsecurity FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('email_queue','speaker_email_queue')
)
SELECT
  (SELECT count(*)::int FROM expected_columns e JOIN information_schema.columns c
     ON c.table_schema='public' AND c.table_name=e.table_name AND c.column_name=e.column_name
     AND c.data_type=e.data_type AND c.is_nullable='YES') AS valid_claim_columns,
  (SELECT count(*)::int FROM expected_indexes e JOIN tables t ON t.relname=e.table_name
     JOIN pg_index i ON i.indrelid=t.oid
     JOIN pg_class idx ON idx.oid=i.indexrelid AND idx.relname=e.index_name
     WHERE i.indisvalid AND i.indisready AND pg_get_indexdef(i.indexrelid,1,true)=e.first_column
       AND pg_get_expr(i.indpred,i.indrelid) ILIKE '%delivery_claim_token IS NULL%'
       AND pg_get_expr(i.indpred,i.indrelid) ILIKE '%pending%') AS valid_claim_indexes,
  (SELECT count(*)::int FROM expected_functions e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
     WHERE position('delivery_claim_token' IN pg_get_functiondef(p.oid))>0
       AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
       AND has_function_privilege('service_role',p.oid,'EXECUTE')) AS restricted_claim_aware_functions,
  (SELECT count(*)::int FROM tables t WHERE t.relrowsecurity
       AND NOT has_table_privilege('anon',t.oid,'SELECT,INSERT,UPDATE,DELETE')
       AND NOT has_table_privilege('authenticated',t.oid,'SELECT,INSERT,UPDATE,DELETE')
       AND has_table_privilege('service_role',t.oid,'SELECT')
       AND has_table_privilege('service_role',t.oid,'UPDATE')) AS restricted_queue_tables,
  (SELECT count(*)::int FROM supabase_migrations.schema_migrations WHERE version='20261104204533') AS claim_history_entries,
  (SELECT max(version) FROM supabase_migrations.schema_migrations) AS latest_recorded_version;

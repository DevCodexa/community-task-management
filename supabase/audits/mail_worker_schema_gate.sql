-- Operator-only read-only schema readiness probe. No mail or user data returned.
-- Run before connecting an updated worker; a passing catalog gate does not
-- establish provider delivery, application Auth or deployed worker readiness.
WITH protected(name) AS (
 VALUES ('email_queue'),('email_templates'),('email_settings'),('email_send_logs'),('speaker_email_queue')
), relations AS (
 SELECT p.name,c.oid,c.relrowsecurity FROM protected p
 LEFT JOIN pg_namespace n ON n.nspname='public'
 LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=p.name AND c.relkind IN ('r','p')
), required_columns(table_name,column_name) AS (
 VALUES ('email_queue','delivery_claim_token'),('email_queue','delivery_claimed_at'),
 ('email_queue','next_attempt_at'),('email_queue','idempotency_key'),('email_queue','cc_emails'),
 ('speaker_email_queue','delivery_claim_token'),('speaker_email_queue','delivery_claimed_at')
), checks AS (
 SELECT 'table:'||name AS name, oid IS NOT NULL AS ready FROM relations
 UNION ALL
 SELECT 'rls:'||name,coalesce(relrowsecurity,false) FROM relations
 UNION ALL
 SELECT 'browser_denied:'||name,coalesce(NOT (
 has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_any_column_privilege('anon',oid,'SELECT,INSERT,UPDATE,REFERENCES')
 OR has_any_column_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,REFERENCES')),false) FROM relations
 UNION ALL
 SELECT 'worker_read:'||name,coalesce(has_table_privilege('service_role',oid,'SELECT'),false) FROM relations
 UNION ALL
 SELECT 'worker_update:'||name,coalesce(has_table_privilege('service_role',oid,'UPDATE'),false) FROM relations
 UNION ALL
 SELECT 'column:'||r.table_name||'.'||r.column_name,EXISTS (
 SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public'
 AND c.table_name=r.table_name AND c.column_name=r.column_name) FROM required_columns r
 UNION ALL
 SELECT 'worker_bypassrls',coalesce((SELECT rolbypassrls FROM pg_roles WHERE rolname='service_role'),false)
)
SELECT name,ready FROM checks ORDER BY name;

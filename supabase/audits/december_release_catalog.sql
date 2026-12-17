-- Operator read-only gate. Names and booleans only, not data or secrets.
WITH columns_required(table_name,column_name) AS (VALUES
 ('events','registration_capacity'),('events','registration_open'),('events','public_description'),('events','public_location'),
 ('community_settings','menu_order'),('community_settings','event_privacy_url'),('community_settings','event_consent_version'),('community_settings','event_consent_text')
), functions_required(signature) AS (VALUES
 ('public.get_my_profile()'),('public.current_member_id()'),('private.consume_task_mail_link(text)'),('public.cancel_own_event_ticket(uuid)'),('private.notify_task_contributor_insert()')
), relations_required(signature) AS (VALUES ('private.task_mail_links'),('public.useful_links'),('public.ideas'))
SELECT 'column:'||r.table_name||'.'||r.column_name AS name,EXISTS(SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name=r.table_name AND c.column_name=r.column_name) AS ready FROM columns_required r
UNION ALL SELECT 'function:'||signature,to_regprocedure(signature) IS NOT NULL FROM functions_required
UNION ALL SELECT 'relation:'||signature,to_regclass(signature) IS NOT NULL FROM relations_required
UNION ALL SELECT 'policy:speakers_member_submit_neutral',EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='speakers' AND policyname='speakers_member_submit_neutral')
ORDER BY 1;

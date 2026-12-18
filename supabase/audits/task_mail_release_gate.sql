-- Read-only release gate. No queue mutations, token issuance or delivery.
SELECT
 to_regclass('private.task_mail_links') IS NOT NULL AS token_table,
 to_regprocedure('public.issue_task_mail_link(bigint,uuid,text)') IS NOT NULL AS issuer,
 to_regprocedure('public.read_task_mail_link(text)') IS NOT NULL AS reader,
 to_regprocedure('private.consume_task_mail_link(text)') IS NOT NULL AS single_use_consumer,
 coalesce(position('IS DISTINCT FROM capability.member_id' IN pg_get_functiondef(to_regprocedure('private.consume_task_mail_link(text)')))>0,false) AS signed_in_account_guard;

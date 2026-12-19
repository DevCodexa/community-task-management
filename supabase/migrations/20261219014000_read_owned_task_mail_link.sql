BEGIN;
-- The portal read endpoint is authenticated and read-only; the old consume
-- endpoint retains its existing one-use semantics. A token never logs in a user.
CREATE OR REPLACE FUNCTION private.read_owned_task_mail_link(p_token text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('task_id',t.id)
 FROM private.task_mail_links l
 JOIN public.tasks t ON t.id=l.task_id AND t.assignee_id=l.member_id
 JOIN public.members m ON m.id=l.member_id AND m.is_active
 WHERE auth.uid() IS NOT NULL AND private.session_member_id()=l.member_id
 AND p_token ~ '^[0-9a-f]{64}$'
 AND l.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
 AND l.expires_at>statement_timestamp()
 AND l.recipient_email=lower(btrim(m.email))
 AND t.status::text IN ('backlog','started','in_progress')
$$;
REVOKE ALL ON FUNCTION private.read_owned_task_mail_link(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.read_owned_task_mail_link(text) TO authenticated;
CREATE OR REPLACE FUNCTION public.read_task_mail_link(p_token text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.read_owned_task_mail_link(p_token) $$;
REVOKE ALL ON FUNCTION public.read_task_mail_link(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_task_mail_link(text) TO authenticated;
COMMIT;

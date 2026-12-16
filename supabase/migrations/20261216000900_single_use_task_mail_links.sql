BEGIN;
-- Exchange is single-use and deliberately does not establish a broad Auth session.
CREATE FUNCTION private.consume_task_mail_link(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE key_hash text; capability private.task_mail_links%ROWTYPE; task public.tasks%ROWTYPE; member_email text; result jsonb;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
 key_hash:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 SELECT * INTO capability FROM private.task_mail_links WHERE token_hash=key_hash;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Same lock order as issuance and reassignment: task, member, then token.
 SELECT * INTO task FROM public.tasks WHERE id=capability.task_id AND assignee_id=capability.member_id AND status::text IN ('backlog','started','in_progress') FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT lower(btrim(email)) INTO member_email FROM public.members WHERE id=capability.member_id AND is_active FOR SHARE;
 IF NOT FOUND OR member_email IS DISTINCT FROM capability.recipient_email THEN RETURN NULL; END IF;
 DELETE FROM private.task_mail_links WHERE token_hash=key_hash AND task_id=task.id AND member_id=capability.member_id AND recipient_email=member_email AND expires_at>clock_timestamp() RETURNING * INTO capability;
 IF NOT FOUND THEN RETURN NULL; END IF;
 result:=jsonb_build_object('title',task.title,'description',task.description,'status',task.status,'deadline',task.deadline,'points',task.points);
 IF auth.uid() IS NOT NULL AND private.session_member_id()=capability.member_id THEN result:=result||jsonb_build_object('task_id',task.id); END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION private.consume_task_mail_link(text) FROM PUBLIC,anon,authenticated;

-- Preserve the existing endpoint name but remove the old reusable read behavior.
CREATE OR REPLACE FUNCTION public.read_task_mail_link(p_token text) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT private.consume_task_mail_link(p_token) $$;
REVOKE ALL ON FUNCTION public.read_task_mail_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_task_mail_link(text) TO anon,authenticated;
CREATE OR REPLACE FUNCTION private.revoke_task_mail_links() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id OR (OLD.status IS DISTINCT FROM NEW.status AND NEW.status::text NOT IN ('backlog','started','in_progress')) THEN DELETE FROM private.task_mail_links WHERE task_id=OLD.id; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER revoke_task_mail_links ON public.tasks;
CREATE TRIGGER revoke_task_mail_links AFTER UPDATE OF assignee_id,status ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.revoke_task_mail_links();
COMMIT;

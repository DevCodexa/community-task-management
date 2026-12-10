BEGIN;
CREATE TABLE private.task_mail_links (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
 member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
 recipient_email text NOT NULL,
 expires_at timestamptz NOT NULL
);
ALTER TABLE private.task_mail_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.task_mail_links FROM PUBLIC,anon,authenticated;
CREATE INDEX task_mail_links_task_idx ON private.task_mail_links(task_id);
CREATE INDEX task_mail_links_member_idx ON private.task_mail_links(member_id);
-- Only a claimed, current task notification can create a capability.
CREATE FUNCTION public.issue_task_mail_link(p_queue_id bigint,p_claim uuid,p_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.email_queue%ROWTYPE; t public.tasks%ROWTYPE; m public.members%ROWTYPE;
BEGIN
 IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' OR p_claim IS NULL THEN RETURN false; END IF;
 SELECT * INTO q FROM public.email_queue WHERE id=p_queue_id;
 IF NOT FOUND OR q.template_code NOT IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue') THEN RETURN false; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=(q.template_params->>'task_id')::uuid FOR SHARE;
 IF NOT FOUND OR t.status::text NOT IN ('backlog','started','in_progress') THEN RETURN false; END IF;
 SELECT * INTO m FROM public.members WHERE id=t.assignee_id AND is_active FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO q FROM public.email_queue WHERE id=p_queue_id AND delivery_claim_token=p_claim AND status='pending' FOR UPDATE;
 IF NOT FOUND OR q.template_params->>'task_id' IS DISTINCT FROM t.id::text OR q.template_params->>'assignee_id' IS DISTINCT FROM m.id::text
 OR lower(btrim(q.recipient_email)) IS DISTINCT FROM lower(btrim(m.email)) OR nullif(btrim(m.email),'') IS NULL THEN RETURN false; END IF;
 DELETE FROM private.task_mail_links WHERE expires_at<=clock_timestamp();
 INSERT INTO private.task_mail_links VALUES(p_hash,t.id,m.id,lower(btrim(m.email)),clock_timestamp()+interval '7 days');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.issue_task_mail_link(bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_task_mail_link(bigint,uuid,text) TO service_role;

-- Intentionally public capability endpoint: returns only the single bound task,
-- never identity data, session, notes, tickets, other tasks, or mutation rights.
CREATE FUNCTION public.read_task_mail_link(p_token text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('title',t.title,'description',t.description,'status',t.status,'deadline',t.deadline,'points',t.points)
 FROM private.task_mail_links l JOIN public.tasks t ON t.id=l.task_id AND t.assignee_id=l.member_id
 JOIN public.members m ON m.id=l.member_id AND m.is_active
 WHERE p_token ~ '^[0-9a-f]{64}$' AND l.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
 AND l.expires_at>statement_timestamp() AND lower(btrim(m.email))=l.recipient_email
$$;
REVOKE ALL ON FUNCTION public.read_task_mail_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_task_mail_link(text) TO anon,authenticated;
CREATE FUNCTION private.revoke_task_mail_links() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN DELETE FROM private.task_mail_links WHERE task_id=OLD.id; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.revoke_task_mail_links() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER revoke_task_mail_links AFTER UPDATE OF assignee_id ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.revoke_task_mail_links();
CREATE FUNCTION private.revoke_member_task_mail_links() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.email IS DISTINCT FROM NEW.email OR OLD.is_active IS DISTINCT FROM NEW.is_active THEN DELETE FROM private.task_mail_links WHERE member_id=OLD.id; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.revoke_member_task_mail_links() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER revoke_member_task_mail_links AFTER UPDATE OF email,is_active ON public.members FOR EACH ROW EXECUTE FUNCTION private.revoke_member_task_mail_links();
COMMIT;

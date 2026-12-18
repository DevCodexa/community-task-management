BEGIN;
-- Preserve the existing superseded sentinel, claim locks and idempotency logic.
ALTER TABLE public.email_queue ADD COLUMN scheduled_at timestamptz;
ALTER TABLE public.email_queue ADD COLUMN cancellation_reason text CHECK(cancellation_reason IN ('task_deleted','assignee_removed','assignee_changed','task_inactive','deadline_changed','recipient_inactive','recipient_email_missing','recipient_email_changed','reminder_expired','notice_superseded_unknown'));
COMMENT ON COLUMN public.email_queue.scheduled_at IS 'First eligible planned delivery, not next retry or promised worker execution. Historical unknown values remain null.';
CREATE FUNCTION private.capture_mail_queue_metadata() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE; m public.members%ROWTYPE; task_ref text; expected_key text;
BEGIN
 IF TG_OP='INSERT' THEN
   NEW.scheduled_at:=greatest(NEW.created_at,NEW.next_attempt_at);
   NEW.cancellation_reason:=NULL;
   RETURN NEW;
 END IF;
 NEW.scheduled_at:=OLD.scheduled_at;
 -- Legacy, never-attempted pending rows still have a known eligible time.
 IF NEW.scheduled_at IS NULL AND OLD.status='pending' AND OLD.attempt_count=0 AND OLD.delivery_claim_token IS NULL THEN
   NEW.scheduled_at:=greatest(OLD.created_at,OLD.next_attempt_at);
 END IF;
 IF NEW.status='pending' AND NEW.attempt_count=0 AND NEW.delivery_claim_token IS NULL
    AND (NEW.next_attempt_at IS DISTINCT FROM OLD.next_attempt_at OR OLD.status='failed') THEN
   NEW.scheduled_at:=greatest(NEW.created_at,NEW.next_attempt_at);
 END IF;
 IF NEW.status<>'failed' THEN NEW.cancellation_reason:=NULL; RETURN NEW; END IF;
 IF OLD.status='failed' AND NEW.error_message IS NOT DISTINCT FROM OLD.error_message THEN
   NEW.cancellation_reason:=OLD.cancellation_reason; RETURN NEW;
 END IF;
 NEW.cancellation_reason:=NULL;
 IF NEW.template_code NOT IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue')
    OR NEW.error_message IS DISTINCT FROM 'Portal notice superseded' AND NEW.error_message IS DISTINCT FROM 'Task mail link not issued; verify active assignment and claimed recipient' THEN RETURN NEW; END IF;
 task_ref:=NEW.template_params->>'task_id';
 IF task_ref IS NULL OR task_ref !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NEW; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=task_ref::uuid;
 IF NOT FOUND THEN NEW.cancellation_reason:='task_deleted';
 ELSIF t.assignee_id IS NULL THEN NEW.cancellation_reason:='assignee_removed';
 ELSIF NEW.template_params->>'assignee_id' IS NOT NULL AND t.assignee_id::text IS DISTINCT FROM NEW.template_params->>'assignee_id' THEN NEW.cancellation_reason:='assignee_changed';
 ELSIF t.status::text NOT IN ('backlog','started','in_progress') THEN NEW.cancellation_reason:='task_inactive';
 ELSE
   SELECT * INTO m FROM public.members WHERE id=t.assignee_id;
   IF NOT FOUND OR m.is_active IS DISTINCT FROM true THEN NEW.cancellation_reason:='recipient_inactive';
   ELSIF nullif(btrim(m.email),'') IS NULL THEN NEW.cancellation_reason:='recipient_email_missing';
   ELSIF lower(btrim(m.email)) IS DISTINCT FROM lower(btrim(NEW.recipient_email)) THEN NEW.cancellation_reason:='recipient_email_changed';
   ELSE
    expected_key:=NEW.template_code||':'||t.id||':'||t.assignee_id||':'||coalesce(extract(epoch FROM t.deadline)::text,'none');
    IF NEW.idempotency_key LIKE NEW.template_code||':'||t.id||':'||t.assignee_id||':%'
      AND NEW.idempotency_key IS DISTINCT FROM expected_key THEN NEW.cancellation_reason:='deadline_changed';
    ELSIF NEW.template_code='portal_task_reminder' AND (t.deadline IS NULL OR t.deadline<=statement_timestamp()) THEN NEW.cancellation_reason:='reminder_expired';
    ELSIF NEW.error_message='Portal notice superseded' THEN NEW.cancellation_reason:='notice_superseded_unknown';
    END IF;
   END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_mail_queue_metadata() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER capture_mail_queue_metadata BEFORE INSERT OR UPDATE ON public.email_queue FOR EACH ROW EXECUTE FUNCTION private.capture_mail_queue_metadata();
-- Superseded notices are cancelled by the database before a worker sends them.
-- Write a single historical event at that exact transition; worker settlement logs
-- its own preparation/provider failures, so those are not duplicated here.
CREATE FUNCTION private.log_superseded_mail_notice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.email_send_logs(queue_id,recipient_email,template_code,event_type,event_data)
 VALUES(NEW.id,NEW.recipient_email,NEW.template_code,'failed',jsonb_build_object('attempt',NEW.attempt_count,'outcome','cancelled','error',NEW.error_message,'cancellation_reason',NEW.cancellation_reason));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.log_superseded_mail_notice() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER log_superseded_mail_notice AFTER UPDATE OF status,error_message ON public.email_queue FOR EACH ROW
 WHEN (OLD.status='pending' AND NEW.status='failed' AND NEW.error_message='Portal notice superseded')
 EXECUTE FUNCTION private.log_superseded_mail_notice();
COMMIT;

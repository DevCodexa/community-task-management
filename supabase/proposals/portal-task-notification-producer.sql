-- Review candidate for #85, NOT part of the deployed migration chain.
-- Isolated producer outbox: no writes to email_queue and no delivery.
BEGIN;
CREATE TABLE public.portal_notification_config (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 portal_origin text NOT NULL CHECK (portal_origin ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?/$')
);
CREATE TABLE public.portal_task_notification_outbox (
 idempotency_key text PRIMARY KEY,
 task_id uuid NOT NULL,
 assignee_id uuid NOT NULL,
 deadline timestamptz,
 template_code text NOT NULL CHECK (template_code IN ('task_assigned','task_reminder')),
 recipient_email text NOT NULL,
 template_params jsonb NOT NULL,
 available_at timestamptz NOT NULL,
 cancelled_at timestamptz
);
ALTER TABLE public.portal_notification_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_task_notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_notification_config, public.portal_task_notification_outbox FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_notification_config TO service_role;
GRANT SELECT ON public.portal_task_notification_outbox TO service_role;
CREATE INDEX portal_task_notification_task_idx ON public.portal_task_notification_outbox(task_id);
CREATE INDEX portal_task_notification_due_idx ON public.portal_task_notification_outbox(available_at) WHERE cancelled_at IS NULL;

CREATE FUNCTION public.stage_portal_task_notice(p_task public.tasks, p_kind text, p_now timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE m public.members%ROWTYPE; origin text; due_at timestamptz; notice_key text;
BEGIN
 IF p_task.assignee_id IS NULL OR p_task.status::text NOT IN ('backlog','started','in_progress') THEN RETURN; END IF;
 SELECT portal_origin INTO origin FROM public.portal_notification_config WHERE singleton;
 IF origin IS NULL THEN RETURN; END IF;
 SELECT * INTO m FROM public.members WHERE id=p_task.assignee_id AND is_active IS TRUE;
 IF NOT FOUND OR nullif(btrim(m.email),'') IS NULL THEN RETURN; END IF;
 IF p_kind='task_reminder' THEN
   IF p_task.deadline IS NULL THEN RETURN; END IF;
   due_at:=(((p_task.deadline AT TIME ZONE 'Europe/Istanbul')::date-1)+time '09:00') AT TIME ZONE 'Europe/Istanbul';
   IF p_now < due_at OR p_now >= p_task.deadline THEN RETURN; END IF;
 ELSIF p_kind='task_assigned' THEN
   due_at:=p_now;
 ELSE RAISE EXCEPTION 'Unsupported notice kind';
 END IF;
 notice_key:='portal:'||p_kind||':'||p_task.id||':'||p_task.assignee_id||':'||coalesce(extract(epoch FROM p_task.deadline)::text,'none');
 INSERT INTO public.portal_task_notification_outbox(idempotency_key,task_id,assignee_id,deadline,template_code,recipient_email,template_params,available_at)
 VALUES(notice_key,p_task.id,p_task.assignee_id,p_task.deadline,p_kind,btrim(m.email),
 jsonb_build_object('member_name',coalesce(nullif(btrim(m.name),''),'Üye'),'task_name',coalesce(nullif(btrim(p_task.title),''),'Yeni Görev'),
 'deadline',coalesce(to_char(p_task.deadline AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY HH24:MI'),'Belirtilmemiş'),
 'task_id',p_task.id,'assignee_id',p_task.assignee_id,'portal_url',origin||'?task='||p_task.id),due_at)
 ON CONFLICT(idempotency_key) DO UPDATE SET recipient_email=excluded.recipient_email,template_params=excluded.template_params,cancelled_at=NULL;
END $$;
REVOKE ALL ON FUNCTION public.stage_portal_task_notice(public.tasks,text,timestamptz) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.sync_portal_task_notices() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE public.portal_task_notification_outbox SET cancelled_at=statement_timestamp() WHERE task_id=OLD.id AND cancelled_at IS NULL;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id AND NEW.deadline IS NOT DISTINCT FROM OLD.deadline
     AND NEW.status::text IN ('backlog','started','in_progress') AND OLD.status::text IN ('backlog','started','in_progress') THEN
   RETURN NEW;
  END IF;
 END IF;
 UPDATE public.portal_task_notification_outbox SET cancelled_at=statement_timestamp() WHERE task_id=NEW.id AND cancelled_at IS NULL;
 PERFORM public.stage_portal_task_notice(NEW,'task_assigned',statement_timestamp());
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.sync_portal_task_notices() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER sync_portal_task_notices AFTER INSERT OR UPDATE OR DELETE ON public.tasks
 FOR EACH ROW EXECUTE FUNCTION public.sync_portal_task_notices();

CREATE FUNCTION public.stage_due_portal_reminders(p_now timestamptz DEFAULT statement_timestamp()) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE;
BEGIN
 IF p_now IS NULL THEN RAISE EXCEPTION 'Clock required'; END IF;
 -- Lock current task rows so updates/deletes cannot race staging.
 FOR t IN SELECT * FROM public.tasks
  WHERE status::text IN ('backlog','started','in_progress') AND assignee_id IS NOT NULL
    AND deadline>p_now AND (((deadline AT TIME ZONE 'Europe/Istanbul')::date-1)+time '09:00') AT TIME ZONE 'Europe/Istanbul' <= p_now
  ORDER BY id FOR UPDATE
 LOOP
  PERFORM public.stage_portal_task_notice(t,'task_reminder',p_now);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.stage_due_portal_reminders(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stage_due_portal_reminders(timestamptz) TO service_role;

-- Revalidate already staged intents against the current Task Manager data.
-- This is still a non-delivering producer. No claim, enqueue or sent status.
CREATE FUNCTION public.refresh_portal_task_notices(p_now timestamptz DEFAULT statement_timestamp())
RETURNS TABLE(refreshed integer, cancelled integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE; m public.members%ROWTYPE; origin text; affected integer;
BEGIN
 IF p_now IS NULL THEN RAISE EXCEPTION 'Clock required'; END IF;
 SELECT portal_origin INTO origin FROM public.portal_notification_config WHERE singleton FOR SHARE;
 IF origin IS NULL THEN RAISE EXCEPTION 'Portal origin required'; END IF;
 refreshed:=0; cancelled:=0;
 -- The same task lock order as the reminder staging function prevents a
 -- reassignment/completion/delete racing the refresh within this transaction.
 FOR t IN SELECT task.* FROM public.tasks task
  WHERE EXISTS (SELECT 1 FROM public.portal_task_notification_outbox o WHERE o.task_id=task.id AND o.cancelled_at IS NULL)
  ORDER BY task.id FOR UPDATE OF task
 LOOP
  SELECT * INTO m FROM public.members WHERE id=t.assignee_id FOR SHARE;
  UPDATE public.portal_task_notification_outbox o
  SET cancelled_at=p_now
  WHERE o.task_id=t.id AND o.cancelled_at IS NULL
    AND (t.status::text NOT IN ('backlog','started','in_progress') OR t.assignee_id IS NULL
     OR o.assignee_id IS DISTINCT FROM t.assignee_id OR o.deadline IS DISTINCT FROM t.deadline
     OR m.id IS NULL OR m.is_active IS DISTINCT FROM true OR nullif(btrim(m.email),'') IS NULL
     OR (o.template_code='task_reminder' AND (t.deadline IS NULL OR t.deadline<=p_now)));
  GET DIAGNOSTICS affected=ROW_COUNT; cancelled:=cancelled+affected;
  UPDATE public.portal_task_notification_outbox o
  SET recipient_email=btrim(m.email),
      template_params=jsonb_build_object('member_name',coalesce(nullif(btrim(m.name),''),'Üye'),
       'task_name',coalesce(nullif(btrim(t.title),''),'Yeni Görev'),
       'deadline',coalesce(to_char(t.deadline AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY HH24:MI'),'Belirtilmemiş'),
       'task_id',t.id,'assignee_id',t.assignee_id,'portal_url',origin||'?task='||t.id)
  WHERE o.task_id=t.id AND o.cancelled_at IS NULL;
  GET DIAGNOSTICS affected=ROW_COUNT; refreshed:=refreshed+affected;
 END LOOP;
 UPDATE public.portal_task_notification_outbox o SET cancelled_at=p_now
 WHERE o.cancelled_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.tasks current_task WHERE current_task.id=o.task_id);
 GET DIAGNOSTICS affected=ROW_COUNT; cancelled:=cancelled+affected;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.refresh_portal_task_notices(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_portal_task_notices(timestamptz) TO service_role;
COMMIT;

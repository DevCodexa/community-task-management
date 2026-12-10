-- Schedule one reminder at deadline minus 24 hours and one overdue notice at deadline.
-- Apply only after the Mail Worker recognizes portal_task_overdue as a protected portal template.
INSERT INTO public.email_templates(template_code,template_name,subject,html_content,is_active)
VALUES ('portal_task_overdue','Portal görev gecikmesi','Görevinizin teslim tarihi geçti','<p>Merhaba {{member_name}},</p><p><strong>{{task_name}}</strong> görevinizin teslim tarihi (<strong>{{deadline}}</strong>) geçti.</p><p><a href="{{portal_url}}">Göreve git</a></p>',true)
ON CONFLICT (template_code) DO NOTHING;

CREATE OR REPLACE FUNCTION private.portal_mail_message(kind text, entity uuid)
RETURNS TABLE (notice_key text, email text, name text, params jsonb, due_at timestamptz)
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT kind || ':' || t.id || ':' || m.id || ':' || coalesce(extract(epoch FROM t.deadline)::text, 'none'),
    btrim(m.email), m.name,
    jsonb_build_object('task_id', t.id, 'assignee_id', m.id, 'member_name', m.name, 'task_name', t.title,
      'deadline', coalesce(to_char(t.deadline AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI'), 'Belirtilmemiş'),
      'portal_url', c.origin || '?task=' || t.id),
    CASE WHEN kind = 'portal_task_reminder' THEN
      t.deadline - interval '24 hours'
    WHEN kind = 'portal_task_overdue' THEN t.deadline
    ELSE statement_timestamp() END
  FROM public.tasks t JOIN public.members m ON m.id = t.assignee_id CROSS JOIN private.portal_mail_config c
  WHERE kind IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue') AND t.id = entity
    AND t.status IN ('backlog','started','in_progress') AND m.is_active AND nullif(btrim(m.email),'') IS NOT NULL
    AND (kind <> 'portal_task_reminder' OR t.deadline > statement_timestamp())
    AND (kind <> 'portal_task_overdue' OR t.deadline IS NOT NULL)
  UNION ALL
  SELECT kind || ':' || t.id, r.email, r.display_name,
    jsonb_build_object('ticket_id', t.id, 'member_name', r.display_name, 'event_name', p.title, 'portal_url', c.origin || '?ticket=' || t.id),
    statement_timestamp()
  FROM public.event_tickets t JOIN public.event_registrations r ON r.id = t.registration_id
  JOIN public.public_event_pages p ON p.event_id = r.event_id CROSS JOIN private.portal_mail_config c
  WHERE kind = 'portal_ticket_confirmed' AND t.id = entity AND t.state = 'valid' AND r.state = 'confirmed'
    AND p.state IN ('open','closed') AND p.ends_at > statement_timestamp();
$$;

CREATE OR REPLACE FUNCTION private.enqueue_portal_notice(kind text, entity uuid) RETURNS void
LANGUAGE sql SET search_path = pg_catalog AS $$
  INSERT INTO public.email_queue AS q (idempotency_key, recipient_email, recipient_name, template_code, template_params, priority, next_attempt_at)
  SELECT m.notice_key, m.email, m.name, kind, m.params, 'high', m.due_at FROM private.portal_mail_message(kind, entity) m
  ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE
    SET recipient_email = excluded.recipient_email, recipient_name = excluded.recipient_name,
        template_params = excluded.template_params, next_attempt_at = CASE WHEN q.attempt_count = 0 THEN excluded.next_attempt_at ELSE greatest(q.next_attempt_at, excluded.next_attempt_at) END, status = 'pending', error_message = NULL, updated_at = statement_timestamp()
    WHERE q.delivery_claim_token IS NULL AND q.dashboard_hidden_at IS NULL AND (q.status = 'pending' OR (q.status = 'failed' AND q.error_message = 'Portal notice superseded'));
$$;

CREATE OR REPLACE FUNCTION private.sync_portal_task_mail() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE task_id uuid; assign boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN task_id := OLD.id; ELSE task_id := NEW.id; END IF;
  UPDATE public.email_queue q SET status = 'failed', error_message = 'Portal notice superseded', updated_at = statement_timestamp()
  WHERE q.template_code IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue') AND q.template_params->>'task_id' = task_id::text
    AND q.status = 'pending' AND q.delivery_claim_token IS NULL AND q.dashboard_hidden_at IS NULL
    AND NOT EXISTS (SELECT FROM private.portal_mail_message(q.template_code, task_id) m WHERE m.notice_key = q.idempotency_key);
  IF TG_OP = 'DELETE' OR NOT private.portal_mail_enabled() THEN RETURN NULL; END IF;
  assign := TG_OP = 'INSERT' OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id OR NEW.deadline IS DISTINCT FROM OLD.deadline
    OR (OLD.status IN ('completed','done') AND NEW.status IN ('backlog','started','in_progress'));
  IF assign THEN PERFORM private.enqueue_portal_notice('portal_task_assigned', task_id); END IF;
  PERFORM private.enqueue_portal_notice('portal_task_reminder', task_id);
  PERFORM private.enqueue_portal_notice('portal_task_overdue', task_id);
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION private.schedule_existing_portal_reminders() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE task_id uuid;
BEGIN
  FOR task_id IN SELECT id FROM public.tasks WHERE deadline IS NOT NULL AND status IN ('backlog','started','in_progress') ORDER BY id FOR UPDATE LOOP
    PERFORM private.enqueue_portal_notice('portal_task_reminder', task_id);
    PERFORM private.enqueue_portal_notice('portal_task_overdue', task_id);
  END LOOP;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.claim_portal_mail(p_queue_id bigint, p_attempt integer, p_retry_limit integer, p_token uuid)
RETURNS SETOF public.email_queue LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE job public.email_queue%ROWTYPE; entity uuid; message record;
BEGIN
  IF p_token IS NULL THEN RETURN; END IF;
  SELECT * INTO job FROM public.email_queue WHERE id = p_queue_id AND template_code IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue','portal_ticket_confirmed');
  IF NOT FOUND THEN RETURN; END IF;
  IF job.template_code = 'portal_ticket_confirmed' THEN
    entity := (job.template_params->>'ticket_id')::uuid;
    PERFORM 1 FROM public.event_tickets WHERE id = entity FOR SHARE;
  ELSE
    entity := (job.template_params->>'task_id')::uuid;
    PERFORM 1 FROM public.tasks WHERE id = entity FOR SHARE;
  END IF;
  SELECT * INTO job FROM public.email_queue WHERE id = p_queue_id AND status = 'pending' AND delivery_claim_token IS NULL
    AND dashboard_hidden_at IS NULL AND attempt_count = p_attempt AND attempt_count < p_retry_limit AND next_attempt_at <= clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO message FROM private.portal_mail_message(job.template_code, entity);
  IF NOT FOUND OR message.notice_key IS DISTINCT FROM job.idempotency_key THEN
    UPDATE public.email_queue SET status = 'failed', error_message = 'Portal notice superseded', updated_at = clock_timestamp() WHERE id = job.id;
    RETURN;
  END IF;
  -- Recheck the exact due time, including jobs scheduled under the old policy.
  IF message.due_at > clock_timestamp() THEN
    UPDATE public.email_queue SET next_attempt_at = greatest(next_attempt_at, message.due_at), updated_at = clock_timestamp() WHERE id = job.id;
    RETURN;
  END IF;
  RETURN QUERY UPDATE public.email_queue SET recipient_email = message.email, recipient_name = message.name, template_params = message.params,
    delivery_claim_token = p_token, delivery_claimed_at = clock_timestamp(), attempt_count = attempt_count + 1,
    last_attempt_at = clock_timestamp(), updated_at = clock_timestamp(), error_message = NULL WHERE id = job.id RETURNING *;
END $$;

CREATE INDEX portal_pending_overdue_mail ON public.email_queue ((template_params->>'task_id'))
 WHERE template_code = 'portal_task_overdue' AND status = 'pending' AND delivery_claim_token IS NULL;

-- Reconcile existing pending notices and schedule both notification types for open tasks.
-- The worker must stay paused during rollout; review older overdue records before enabling.
DO $$
DECLARE task_id uuid;
BEGIN
 IF private.portal_mail_enabled() THEN
  FOR task_id IN SELECT id FROM public.tasks WHERE deadline IS NOT NULL AND status IN ('backlog','started','in_progress') ORDER BY id FOR UPDATE LOOP
   UPDATE public.email_queue q SET status='failed',error_message='Portal notice superseded',updated_at=statement_timestamp()
    WHERE q.template_code IN ('portal_task_reminder','portal_task_overdue')
      AND q.template_params->>'task_id'=task_id::text AND q.status='pending'
      AND q.delivery_claim_token IS NULL AND q.dashboard_hidden_at IS NULL
      AND NOT EXISTS (SELECT FROM private.portal_mail_message(q.template_code,task_id) m WHERE m.notice_key=q.idempotency_key);
   PERFORM private.enqueue_portal_notice('portal_task_reminder',task_id);
   PERFORM private.enqueue_portal_notice('portal_task_overdue',task_id);
  END LOOP;
 END IF;
END $$;

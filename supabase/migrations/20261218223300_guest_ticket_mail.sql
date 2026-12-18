BEGIN;
CREATE TABLE private.guest_ticket_mail_config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO private.guest_ticket_mail_config DEFAULT VALUES;
ALTER TABLE private.guest_ticket_mail_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.guest_ticket_mail_config FROM PUBLIC,anon,authenticated;
GRANT SELECT,UPDATE ON private.guest_ticket_mail_config TO service_role;
CREATE TABLE private.guest_ticket_mail_quota(bucket text NOT NULL,day date NOT NULL,requests integer NOT NULL CHECK(requests>0),PRIMARY KEY(bucket,day));
ALTER TABLE private.guest_ticket_mail_quota ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.guest_ticket_mail_quota FROM PUBLIC,anon,authenticated;
CREATE TABLE private.guest_ticket_mail_links(
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),ticket_id uuid NOT NULL REFERENCES public.event_tickets(id) ON DELETE CASCADE,
 email_hash text NOT NULL,expires_at timestamptz NOT NULL
);
ALTER TABLE private.guest_ticket_mail_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.guest_ticket_mail_links FROM PUBLIC,anon,authenticated;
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
  SELECT kind || ':' || t.id, r.email, CASE WHEN r.auth_user_id IS NULL THEN 'Katılımcı' ELSE r.display_name END,
    jsonb_build_object('ticket_id', t.id, 'member_name', CASE WHEN r.auth_user_id IS NULL THEN 'Katılımcı' ELSE r.display_name END, 'event_name', p.title, 'portal_url', c.origin || '?ticket=' || t.id, 'guest_receipt', CASE WHEN r.auth_user_id IS NULL THEN 'true' ELSE 'false' END),
    statement_timestamp()
  FROM public.event_tickets t JOIN public.event_registrations r ON r.id = t.registration_id
  JOIN public.public_event_pages p ON p.event_id = r.event_id CROSS JOIN private.portal_mail_config c
  WHERE kind = 'portal_ticket_confirmed' AND t.id = entity AND t.state = 'valid' AND r.state = 'confirmed'
    AND p.state IN ('open','closed') AND p.ends_at > statement_timestamp()
    AND (r.auth_user_id IS NOT NULL OR EXISTS(SELECT 1 FROM private.guest_ticket_mail_config WHERE enabled));
$$;


-- Quotas control unsolicited mail, not admission. Failed quota attempts do not roll back registration.
CREATE OR REPLACE FUNCTION private.enqueue_ticket_confirmation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r public.event_registrations%ROWTYPE; h text; today date:=(statement_timestamp() AT TIME ZONE 'UTC')::date; n integer;
BEGIN
 SELECT * INTO r FROM public.event_registrations WHERE id=NEW.registration_id;
 IF NOT FOUND THEN RETURN NULL;END IF;
 IF r.auth_user_id IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM private.guest_ticket_mail_config WHERE enabled) OR NOT private.portal_mail_enabled() THEN RETURN NULL;END IF;
  h:=encode(sha256(convert_to(lower(btrim(r.email)),'UTF8')),'hex');
  BEGIN
   INSERT INTO private.guest_ticket_mail_quota AS q VALUES('global',today,1) ON CONFLICT(bucket,day) DO UPDATE SET requests=q.requests+1 WHERE q.requests<100 RETURNING requests INTO n;
   IF NOT FOUND THEN RAISE EXCEPTION 'guest_mail_quota' USING ERRCODE='P0001';END IF;
   INSERT INTO private.guest_ticket_mail_quota AS q VALUES('recipient:'||h,today,1) ON CONFLICT(bucket,day) DO UPDATE SET requests=q.requests+1 WHERE q.requests<3 RETURNING requests INTO n;
   IF NOT FOUND THEN RAISE EXCEPTION 'guest_mail_quota' USING ERRCODE='P0001';END IF;
   INSERT INTO private.guest_ticket_mail_quota VALUES('event:'||r.event_id::text||':'||h,DATE '1970-01-01',1) ON CONFLICT DO NOTHING;
   IF NOT FOUND THEN RAISE EXCEPTION 'guest_mail_quota' USING ERRCODE='P0001';END IF;
  EXCEPTION WHEN SQLSTATE 'P0001' THEN RETURN NULL;
  END;
 END IF;
 PERFORM private.enqueue_portal_notice('portal_ticket_confirmed',NEW.id);
 RETURN NULL;
END $$;
CREATE FUNCTION public.issue_guest_ticket_mail_link(p_queue_id bigint,p_claim uuid,p_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.email_queue%ROWTYPE; item record; eid uuid; tid uuid;
BEGIN
 IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' OR p_claim IS NULL OR NOT EXISTS(SELECT 1 FROM private.guest_ticket_mail_config WHERE enabled) THEN RETURN false;END IF;
 SELECT * INTO q FROM public.email_queue WHERE id=p_queue_id AND template_code='portal_ticket_confirmed';
 IF NOT FOUND OR q.template_params->>'guest_receipt' IS DISTINCT FROM 'true' THEN RETURN false;END IF;
 tid:=(q.template_params->>'ticket_id')::uuid;
 SELECT r.event_id INTO eid FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE t.id=tid;
 IF NOT FOUND THEN RETURN false;END IF;
 PERFORM 1 FROM public.public_event_pages WHERE event_id=eid FOR SHARE;
 SELECT r.email,p.ends_at INTO item FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id JOIN public.public_event_pages p ON p.event_id=r.event_id
 WHERE t.id=tid AND r.auth_user_id IS NULL AND r.state='confirmed' AND t.state='valid' AND p.state IN ('open','closed') AND p.ends_at>clock_timestamp() FOR SHARE OF t,r;
 IF NOT FOUND THEN RETURN false;END IF;
 SELECT * INTO q FROM public.email_queue WHERE id=p_queue_id AND status='pending' AND delivery_claim_token=p_claim AND template_code='portal_ticket_confirmed' FOR UPDATE;
 IF NOT FOUND OR q.template_params->>'ticket_id' IS DISTINCT FROM tid::text OR q.template_params->>'guest_receipt' IS DISTINCT FROM 'true' OR lower(btrim(q.recipient_email)) IS DISTINCT FROM lower(btrim(item.email)) THEN RETURN false;END IF;
 DELETE FROM private.guest_ticket_mail_links WHERE expires_at<=clock_timestamp();
 INSERT INTO private.guest_ticket_mail_links VALUES(p_hash,tid,encode(sha256(convert_to(lower(btrim(item.email)),'UTF8')),'hex'),item.ends_at);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.issue_guest_ticket_mail_link(bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_guest_ticket_mail_link(bigint,uuid,text) TO service_role;
CREATE FUNCTION public.read_guest_ticket_mail_link(p_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('title',p.title,'starts_at',p.starts_at,'ends_at',p.ends_at,'location',p.location,'reference',t.reference)
 FROM private.guest_ticket_mail_links l JOIN public.event_tickets t ON t.id=l.ticket_id JOIN public.event_registrations r ON r.id=t.registration_id JOIN public.public_event_pages p ON p.event_id=r.event_id
 WHERE p_token ~ '^[0-9a-f]{64}$' AND l.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
 AND l.expires_at>statement_timestamp() AND p.ends_at>statement_timestamp() AND r.auth_user_id IS NULL AND r.state='confirmed' AND t.state='valid' AND p.state IN ('open','closed')
 AND l.email_hash=encode(sha256(convert_to(lower(btrim(r.email)),'UTF8')),'hex')
$$;
REVOKE ALL ON FUNCTION public.read_guest_ticket_mail_link(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_guest_ticket_mail_link(text) TO anon,authenticated;
COMMIT;

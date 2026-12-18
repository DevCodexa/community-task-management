BEGIN;
-- Only an explicit administrator operation may remove attendance records.
-- Event/page locks serialize deletion with admission and receipt issuance.
CREATE FUNCTION private.purge_event_ticket_mail(p_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.email_queue q WHERE q.template_code='portal_ticket_confirmed' AND q.status='pending'
  AND q.template_params->>'ticket_id' IN (SELECT id::text FROM unnest(p_ids) AS id) ORDER BY q.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.email_queue q WHERE q.template_code='portal_ticket_confirmed' AND q.status='pending'
  AND q.delivery_claim_token IS NOT NULL AND q.template_params->>'ticket_id' IN (SELECT id::text FROM unnest(p_ids) AS id)) THEN
  RAISE EXCEPTION 'event_mail_in_flight' USING ERRCODE='55006';
 END IF;
 UPDATE public.email_queue q SET status='failed',error_message='Event registration removed',updated_at=statement_timestamp()
 WHERE q.template_code='portal_ticket_confirmed' AND q.status='pending' AND q.delivery_claim_token IS NULL
 AND q.template_params->>'ticket_id' IN (SELECT id::text FROM unnest(p_ids) AS id);
 DELETE FROM private.hidden_event_tickets WHERE ticket_id=ANY(p_ids);
END;
$$;
REVOKE ALL ON FUNCTION private.purge_event_ticket_mail(uuid[]) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.admin_remove_event_participant(p_event_id uuid,p_record_id uuid,p_kind text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reg uuid; ticket uuid; member uuid;
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.events WHERE id=p_event_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.public_event_pages WHERE event_id=p_event_id FOR UPDATE;
 IF p_kind IN ('registration','external') THEN
   SELECT r.id,t.id INTO reg,ticket FROM public.event_registrations r LEFT JOIN public.event_tickets t ON t.registration_id=r.id
   WHERE r.event_id=p_event_id AND ((p_kind='registration' AND r.id=p_record_id) OR (p_kind='external' AND t.id=p_record_id));
   IF NOT FOUND THEN RETURN false; END IF;
   PERFORM 1 FROM public.event_registrations WHERE id=reg FOR UPDATE;
   IF ticket IS NOT NULL THEN
    PERFORM 1 FROM public.event_tickets WHERE id=ticket FOR UPDATE;
    PERFORM private.purge_event_ticket_mail(ARRAY[ticket]);
   END IF;
   DELETE FROM public.event_registrations WHERE id=reg AND event_id=p_event_id;
   RETURN FOUND;
 ELSIF p_kind='internal' THEN
   SELECT t.id,t.member_id INTO ticket,member FROM private.internal_event_tickets t WHERE t.event_id=p_event_id AND t.id=p_record_id FOR UPDATE;
   IF NOT FOUND THEN RETURN false; END IF;
   PERFORM private.purge_event_ticket_mail(ARRAY[ticket]);
   DELETE FROM public.event_staff WHERE event_id=p_event_id AND member_id=member;
   DELETE FROM private.internal_event_tickets WHERE id=ticket AND event_id=p_event_id;
   RETURN FOUND;
 END IF;
 RAISE EXCEPTION 'Invalid participant kind' USING ERRCODE='22023';
END;
$$;
REVOKE ALL ON FUNCTION private.admin_remove_event_participant(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.admin_remove_event_participant(uuid,uuid,text) TO authenticated;
CREATE FUNCTION public.admin_remove_event_participant(p_event_id uuid,p_record_id uuid,p_kind text) RETURNS boolean
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.admin_remove_event_participant(p_event_id,p_record_id,p_kind) $$;
REVOKE ALL ON FUNCTION public.admin_remove_event_participant(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_event_participant(uuid,uuid,text) TO authenticated;

CREATE FUNCTION private.admin_delete_event(p_event_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE tickets uuid[];
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.events WHERE id=p_event_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.public_event_pages WHERE event_id=p_event_id FOR UPDATE;
 PERFORM 1 FROM public.event_registrations WHERE event_id=p_event_id FOR UPDATE;
 PERFORM 1 FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE r.event_id=p_event_id FOR UPDATE OF t;
 PERFORM 1 FROM private.internal_event_tickets WHERE event_id=p_event_id FOR UPDATE;
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO tickets FROM (
  SELECT t.id FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE r.event_id=p_event_id
  UNION SELECT t.id FROM private.internal_event_tickets t WHERE t.event_id=p_event_id
 ) x;
 PERFORM private.purge_event_ticket_mail(tickets);
 DELETE FROM public.event_registrations WHERE event_id=p_event_id;
 DELETE FROM public.event_staff WHERE event_id=p_event_id;
 DELETE FROM private.internal_event_tickets WHERE event_id=p_event_id;
 DELETE FROM public.events WHERE id=p_event_id;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION private.admin_delete_event(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.admin_delete_event(uuid) TO authenticated;
CREATE FUNCTION public.admin_delete_event(p_event_id uuid) RETURNS boolean
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.admin_delete_event(p_event_id) $$;
REVOKE ALL ON FUNCTION public.admin_delete_event(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_event(uuid) TO authenticated;

CREATE FUNCTION private.admin_event_ticket_rows(p_event_id uuid,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.name,x.id) FROM (
 SELECT * FROM (
 SELECT t.id,r.display_name AS name,'external'::text AS kind,t.checked_in_at,t.state AS state FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE r.event_id=p_event_id
 UNION ALL SELECT t.id,m.name,'internal'::text,t.checked_in_at,t.state FROM private.internal_event_tickets t JOIN public.members m ON m.id=t.member_id WHERE t.event_id=p_event_id
 ) all_rows ORDER BY name,id LIMIT 25 OFFSET greatest(0,least(coalesce(p_offset,0),100000))
 ) x),'[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION private.admin_event_ticket_rows(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.admin_event_ticket_rows(uuid,integer) TO authenticated;
CREATE FUNCTION public.admin_event_ticket_rows(p_event_id uuid,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.admin_event_ticket_rows(p_event_id,p_offset) $$;
REVOKE ALL ON FUNCTION public.admin_event_ticket_rows(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_event_ticket_rows(uuid,integer) TO authenticated;
COMMIT;

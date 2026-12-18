BEGIN;
CREATE TABLE private.hidden_event_tickets(
 auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 ticket_id uuid NOT NULL,
 hidden_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(auth_user_id,ticket_id)
);
ALTER TABLE private.hidden_event_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.hidden_event_tickets FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.my_hidden_event_ticket_ids() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(array_agg(ticket_id),ARRAY[]::uuid[]) FROM private.hidden_event_tickets WHERE auth_user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION private.my_hidden_event_ticket_ids() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.my_hidden_event_ticket_ids() TO authenticated;
CREATE OR REPLACE FUNCTION public.get_my_tickets() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(value||jsonb_build_object('can_cancel',coalesce(
 value->>'state'='valid' AND value->>'registration_state'='confirmed' AND value->>'event_state' IN ('open','closed')
 AND (value->>'ends_at')::timestamptz>statement_timestamp(),false)) ORDER BY ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(public.get_my_external_tickets() || private.my_internal_event_tickets()) WITH ORDINALITY AS t(value,ordinality)
 WHERE NOT ((value->>'id')::uuid=ANY(private.my_hidden_event_ticket_ids()))
$$;
CREATE FUNCTION private.manage_own_event_ticket(p_ticket_id uuid,p_action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE owner_uid uuid:=auth.uid(); me uuid:=private.session_member_id(); item record; eid uuid; response jsonb; internal_ticket boolean:=false; current_ticket boolean;
BEGIN
 IF owner_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501';END IF;
 IF p_action NOT IN ('cancel','hide') OR p_action IS NULL OR p_ticket_id IS NULL THEN RETURN jsonb_build_object('status','invalid_input');END IF;
 SELECT r.event_id INTO eid FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE t.id=p_ticket_id AND r.auth_user_id=owner_uid;
 IF FOUND THEN
  PERFORM 1 FROM public.events WHERE id=eid FOR NO KEY UPDATE;
  PERFORM 1 FROM public.public_event_pages WHERE event_id=eid FOR UPDATE;
  SELECT t.state,r.state AS registration_state,p.state AS event_state,p.ends_at INTO item FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id JOIN public.public_event_pages p ON p.event_id=r.event_id WHERE t.id=p_ticket_id AND r.auth_user_id=owner_uid FOR UPDATE OF t,r;
 ELSE
  SELECT t.event_id INTO eid FROM private.internal_event_tickets t WHERE t.id=p_ticket_id AND t.member_id=me;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket');END IF;
  PERFORM 1 FROM public.events WHERE id=eid FOR NO KEY UPDATE;
  PERFORM 1 FROM public.public_event_pages WHERE event_id=eid FOR UPDATE;
  SELECT t.state,CASE WHEN t.state='revoked' THEN 'cancelled' ELSE 'confirmed' END AS registration_state,coalesce(p.state,'open') AS event_state,e.end_date AS ends_at INTO item FROM private.internal_event_tickets t JOIN public.events e ON e.id=t.event_id LEFT JOIN public.public_event_pages p ON p.event_id=e.id WHERE t.id=p_ticket_id AND t.member_id=me FOR UPDATE OF t;
  internal_ticket:=true;
 END IF;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket');END IF;
 current_ticket:=coalesce(item.ends_at>clock_timestamp() AND item.event_state IN ('open','closed'),false);
 IF p_action='cancel' OR (p_action='hide' AND current_ticket AND item.state='valid' AND item.registration_state='confirmed') THEN
  IF item.state='checked_in' THEN RETURN jsonb_build_object('status','already_checked_in');END IF;
  IF item.state='revoked' OR item.registration_state='cancelled' THEN response:=jsonb_build_object('status','already_cancelled');
  ELSIF NOT current_ticket THEN RETURN jsonb_build_object('status','event_unavailable');
  ELSIF internal_ticket THEN
   -- Revoking a personal entry ticket does not remove the event staff assignment.
   UPDATE private.internal_event_tickets SET state='revoked' WHERE id=p_ticket_id AND member_id=me AND state='valid';
   IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket');END IF;
   response:=jsonb_build_object('status','cancelled');
  ELSE response:=private.cancel_own_event_ticket(p_ticket_id);
  END IF;
  IF response->>'status' NOT IN ('cancelled','already_cancelled') THEN RETURN response;END IF;
  IF p_action='cancel' THEN RETURN response;END IF;
 END IF;
 IF current_ticket AND item.state='checked_in' THEN RETURN jsonb_build_object('status','already_checked_in');END IF;
 INSERT INTO private.hidden_event_tickets(auth_user_id,ticket_id) VALUES(owner_uid,p_ticket_id) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('status','hidden');
END $$;
REVOKE ALL ON FUNCTION private.manage_own_event_ticket(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.manage_own_event_ticket(uuid,text) TO authenticated;
CREATE FUNCTION public.manage_own_event_ticket(p_ticket_id uuid,p_action text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.manage_own_event_ticket(p_ticket_id,p_action) $$;
REVOKE ALL ON FUNCTION public.manage_own_event_ticket(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.manage_own_event_ticket(uuid,text) TO authenticated;
COMMIT;

BEGIN;
-- Review candidate. Run after internal_event_tickets and verify in staging.
-- Use the same page -> ticket/registration lock order as external check-in.
CREATE FUNCTION private.cancel_own_event_ticket(p_ticket_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE owner_uid uuid:=auth.uid(); target_event uuid; page public.public_event_pages%ROWTYPE; item record;
BEGIN
 IF owner_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT r.event_id INTO target_event FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id
 WHERE t.id=p_ticket_id AND r.auth_user_id=owner_uid;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket'); END IF;
 SELECT * INTO page FROM public.public_event_pages WHERE event_id=target_event FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket'); END IF;
 SELECT t.id,t.state AS ticket_state,r.id AS registration_id,r.state AS registration_state INTO item
 FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id
 WHERE t.id=p_ticket_id AND r.event_id=target_event AND r.auth_user_id=owner_uid FOR UPDATE OF t,r;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket'); END IF;
 IF item.ticket_state='checked_in' THEN RETURN jsonb_build_object('status','already_checked_in'); END IF;
 IF item.ticket_state='revoked' OR item.registration_state='cancelled' THEN RETURN jsonb_build_object('status','already_cancelled'); END IF;
 IF page.ends_at<=clock_timestamp() OR page.state NOT IN ('open','closed') THEN RETURN jsonb_build_object('status','event_unavailable'); END IF;
 UPDATE public.event_tickets SET state='revoked',revoked_at=statement_timestamp(),revoked_by=NULL WHERE id=item.id;
 UPDATE public.event_registrations SET state='cancelled' WHERE id=item.registration_id;
 RETURN jsonb_build_object('status','cancelled');
END $$;
REVOKE ALL ON FUNCTION private.cancel_own_event_ticket(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.cancel_own_event_ticket(uuid) TO authenticated;
CREATE FUNCTION public.cancel_own_event_ticket(p_ticket_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.cancel_own_event_ticket(p_ticket_id) $$;
REVOKE ALL ON FUNCTION public.cancel_own_event_ticket(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_own_event_ticket(uuid) TO authenticated;

-- Only public summary, never the management-only event description.
CREATE OR REPLACE FUNCTION public.get_my_external_tickets() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'reference',t.reference,'state',t.state,'checked_in_at',t.checked_in_at,'event_id',r.event_id,'registration_state',r.state,'title',coalesce(p.title,'Etkinlik'),'summary',p.summary,'event_state',coalesce(p.state,'unavailable'),'starts_at',p.starts_at,'ends_at',p.ends_at,'location',p.location) ORDER BY t.created_at DESC,t.id),'[]'::jsonb)
 FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id LEFT JOIN public.public_event_pages p ON p.event_id=r.event_id WHERE r.auth_user_id=(SELECT auth.uid())
$;

-- Capability appears only when the reviewed migration is present.
CREATE OR REPLACE FUNCTION public.get_my_tickets() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(value||jsonb_build_object('can_cancel',coalesce(
   value->>'state'='valid' AND value->>'registration_state'='confirmed'
   AND value->>'event_state' IN ('open','closed') AND (value->>'ends_at')::timestamptz>statement_timestamp(),false)) ORDER BY ordinality),'[]'::jsonb)
 || private.my_internal_event_tickets()
 FROM jsonb_array_elements(public.get_my_external_tickets()) WITH ORDINALITY AS t(value,ordinality)
$$;
COMMIT;

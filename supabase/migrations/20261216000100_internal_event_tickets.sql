BEGIN;
CREATE TABLE private.internal_event_tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
 member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
 reference uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 state text NOT NULL DEFAULT 'valid' CHECK(state IN ('valid','checked_in','revoked')),
 checked_in_at timestamptz,
 checked_in_by uuid REFERENCES public.members(id) ON DELETE SET NULL,
 UNIQUE(event_id,member_id)
);
ALTER TABLE private.internal_event_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.internal_event_tickets FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.sync_internal_event_ticket() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP IN ('DELETE','UPDATE') THEN
  IF NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=OLD.event_id AND member_id=OLD.member_id) THEN
   UPDATE private.internal_event_tickets SET state='revoked' WHERE event_id=OLD.event_id AND member_id=OLD.member_id;
  END IF;
 END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN
  INSERT INTO private.internal_event_tickets(event_id,member_id) VALUES(NEW.event_id,NEW.member_id) ON CONFLICT(event_id,member_id) DO NOTHING;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.sync_internal_event_ticket() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_internal_event_ticket AFTER INSERT OR UPDATE OF event_id,member_id OR DELETE ON public.event_staff FOR EACH ROW EXECUTE FUNCTION private.sync_internal_event_ticket();
INSERT INTO private.internal_event_tickets(event_id,member_id) SELECT DISTINCT event_id,member_id FROM public.event_staff ON CONFLICT(event_id,member_id) DO NOTHING;
CREATE FUNCTION private.my_internal_event_tickets() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'reference',t.reference,'state',t.state,'checked_in_at',t.checked_in_at,'event_id',e.id,'title',e.title,'starts_at',e.start_date,'ends_at',e.end_date,'location',e.location,'registration_state',CASE WHEN t.state='revoked' THEN 'cancelled' ELSE 'confirmed' END,'event_state',CASE WHEN p.state='cancelled' THEN 'cancelled' ELSE 'open' END,'internal',true) ORDER BY e.start_date DESC),'[]'::jsonb)
 FROM private.internal_event_tickets t JOIN public.events e ON e.id=t.event_id LEFT JOIN public.public_event_pages p ON p.event_id=e.id
 WHERE t.member_id=private.session_member_id()
$$;
REVOKE ALL ON FUNCTION private.my_internal_event_tickets() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.my_internal_event_tickets() TO authenticated;
ALTER FUNCTION public.get_my_tickets() RENAME TO get_my_external_tickets;
CREATE FUNCTION public.get_my_tickets() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT public.get_my_external_tickets() || private.my_internal_event_tickets() $$;
REVOKE ALL ON FUNCTION public.get_my_tickets() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_tickets() TO authenticated;
ALTER FUNCTION private.check_in_event_ticket(uuid,uuid,uuid) RENAME TO check_in_external_event_ticket;
CREATE FUNCTION private.check_in_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; t private.internal_event_tickets%ROWTYPE; e public.events%ROWTYPE; member_name text;
BEGIN
 actor:=private.session_member_id();
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_expected_user_id OR actor IS NULL THEN RAISE EXCEPTION 'Authorized operator required' USING ERRCODE='42501'; END IF;
 IF coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') AND NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=p_event_id AND member_id=actor) THEN RAISE EXCEPTION 'Event operator required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM private.internal_event_tickets WHERE event_id=p_event_id AND reference=p_reference FOR UPDATE;
 IF NOT FOUND THEN RETURN private.check_in_external_event_ticket(p_event_id,p_reference,p_expected_user_id); END IF;
 IF t.member_id=actor THEN RETURN jsonb_build_object('status','self_checkin_forbidden'); END IF;
 SELECT name INTO member_name FROM public.members WHERE id=t.member_id AND is_active;
 IF t.state='revoked' OR member_name IS NULL OR NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=p_event_id AND member_id=t.member_id) THEN RETURN jsonb_build_object('status','revoked'); END IF;
 SELECT * INTO e FROM public.events WHERE id=p_event_id;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.public_event_pages WHERE event_id=p_event_id AND state='cancelled') THEN RETURN jsonb_build_object('status','event_unavailable'); END IF;
 IF t.state='checked_in' THEN RETURN jsonb_build_object('status','already_checked_in','name',member_name,'checked_in_at',t.checked_in_at); END IF;
 IF e.start_date IS NULL OR e.end_date IS NULL THEN RETURN jsonb_build_object('status','event_unavailable'); END IF;
 IF clock_timestamp()<e.start_date-interval '4 hours' THEN RETURN jsonb_build_object('status','not_open'); END IF;
 IF clock_timestamp()>e.end_date THEN RETURN jsonb_build_object('status','ended'); END IF;
 UPDATE private.internal_event_tickets SET state='checked_in',checked_in_at=statement_timestamp(),checked_in_by=actor WHERE id=t.id;
 RETURN jsonb_build_object('status','checked_in','name',member_name);
END $$;
REVOKE ALL ON FUNCTION private.check_in_event_ticket(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.check_in_event_ticket(uuid,uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.check_in_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.check_in_event_ticket(p_event_id,p_reference,p_expected_user_id) $$;
ALTER FUNCTION private.revoke_event_ticket(uuid,uuid,uuid) RENAME TO revoke_external_event_ticket;
CREATE FUNCTION private.revoke_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t private.internal_event_tickets%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_expected_user_id OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM private.internal_event_tickets WHERE event_id=p_event_id AND reference=p_reference FOR UPDATE;
 IF NOT FOUND THEN RETURN private.revoke_external_event_ticket(p_event_id,p_reference,p_expected_user_id); END IF;
 IF t.state='revoked' THEN RETURN jsonb_build_object('status','already_revoked'); END IF;
 UPDATE private.internal_event_tickets SET state='revoked' WHERE id=t.id;
 RETURN jsonb_build_object('status','revoked');
END $$;
REVOKE ALL ON FUNCTION private.revoke_event_ticket(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.revoke_event_ticket(uuid,uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.revoke_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.revoke_event_ticket(p_event_id,p_reference,p_expected_user_id) $$;
REVOKE EXECUTE ON FUNCTION private.check_in_external_event_ticket(uuid,uuid,uuid),private.revoke_external_event_ticket(uuid,uuid,uuid) FROM authenticated;
COMMIT;

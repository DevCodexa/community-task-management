BEGIN;
CREATE OR REPLACE FUNCTION private.check_in_external_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; page public.public_event_pages%ROWTYPE; ticket public.event_tickets%ROWTYPE; registration public.event_registrations%ROWTYPE;
BEGIN
 actor:=public.current_member_id();
 IF auth.uid() IS NULL OR p_expected_user_id IS DISTINCT FROM auth.uid() OR actor IS NULL THEN RAISE EXCEPTION 'Authorized operator required' USING ERRCODE='42501'; END IF;
 IF coalesce(public.current_member_role(),'') NOT IN ('Admin','Super Admin')
 AND NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=p_event_id AND member_id=actor)
 THEN RAISE EXCEPTION 'Event operator required' USING ERRCODE='42501'; END IF;
 SELECT * INTO page FROM public.public_event_pages WHERE event_id=p_event_id FOR UPDATE;
 IF NOT FOUND OR page.state IN ('draft','cancelled') THEN RETURN jsonb_build_object('status','event_unavailable'); END IF;
 SELECT t.* INTO ticket FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id
 WHERE t.reference=p_reference AND r.event_id=p_event_id FOR UPDATE OF t;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','invalid_ticket'); END IF;
 SELECT * INTO registration FROM public.event_registrations WHERE id=ticket.registration_id;
 IF registration.auth_user_id=auth.uid() THEN RETURN jsonb_build_object('status','self_checkin_forbidden'); END IF;
 IF ticket.state='revoked' OR registration.state<>'confirmed' THEN RETURN jsonb_build_object('status','revoked'); END IF;
 IF ticket.state='checked_in' THEN RETURN jsonb_build_object('status','already_checked_in','checked_in_at',ticket.checked_in_at,'name',registration.display_name); END IF;
 IF clock_timestamp()<page.starts_at-interval '4 hours' THEN RETURN jsonb_build_object('status','not_open'); END IF;
 IF clock_timestamp()>page.ends_at THEN RETURN jsonb_build_object('status','ended'); END IF;
 UPDATE public.event_tickets SET state='checked_in',checked_in_at=statement_timestamp(),checked_in_by=actor WHERE id=ticket.id RETURNING checked_in_at INTO ticket.checked_in_at;
 RETURN jsonb_build_object('status','checked_in','name',registration.display_name,'checked_in_at',ticket.checked_in_at);
END $$;
CREATE OR REPLACE FUNCTION private.check_in_event_ticket(p_event_id uuid,p_reference uuid,p_expected_user_id uuid) RETURNS jsonb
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
 UPDATE private.internal_event_tickets SET state='checked_in',checked_in_at=statement_timestamp(),checked_in_by=actor WHERE id=t.id RETURNING checked_in_at INTO t.checked_in_at;
 RETURN jsonb_build_object('status','checked_in','name',member_name,'checked_in_at',t.checked_in_at);
END $$;
CREATE FUNCTION private.event_attendance_summary(p_event_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=private.session_member_id();
BEGIN
 IF auth.uid() IS NULL OR actor IS NULL OR (coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') AND NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=p_event_id AND member_id=actor)) THEN RAISE EXCEPTION 'Event operator required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
 'confirmed',(SELECT count(*) FROM public.event_registrations WHERE event_id=p_event_id AND state='confirmed'),
 'cancelled',(SELECT count(*) FROM public.event_registrations WHERE event_id=p_event_id AND state='cancelled'),
 'checked_in',(SELECT count(*) FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE r.event_id=p_event_id AND t.checked_in_at IS NOT NULL),
 'internal_checked_in',(SELECT count(*) FROM private.internal_event_tickets WHERE event_id=p_event_id AND checked_in_at IS NOT NULL));
END $$;
REVOKE ALL ON FUNCTION private.event_attendance_summary(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.event_attendance_summary(uuid) TO authenticated;
CREATE FUNCTION public.event_attendance_summary(p_event_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.event_attendance_summary(p_event_id) $$;
REVOKE ALL ON FUNCTION public.event_attendance_summary(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.event_attendance_summary(uuid) TO authenticated;
COMMIT;

BEGIN;
CREATE FUNCTION private.event_checkin_rows(p_event_id uuid,p_offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=private.session_member_id();
BEGIN
 IF actor IS NULL OR auth.uid() IS NULL OR (coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') AND NOT EXISTS(SELECT 1 FROM public.event_staff WHERE event_id=p_event_id AND member_id=actor)) THEN RAISE EXCEPTION 'Event operator required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.checked_in_at DESC,x.id) FROM (
 SELECT * FROM (SELECT t.id,r.display_name AS name,'external'::text AS kind,t.checked_in_at FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id WHERE r.event_id=p_event_id AND t.state='checked_in'
 UNION ALL SELECT t.id,m.name,'internal'::text,t.checked_in_at FROM private.internal_event_tickets t JOIN public.members m ON m.id=t.member_id WHERE t.event_id=p_event_id AND t.state='checked_in') all_rows ORDER BY checked_in_at DESC,id LIMIT 25 OFFSET greatest(0,least(coalesce(p_offset,0),100000))
 ) x),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION private.event_checkin_rows(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.event_checkin_rows(uuid,integer) TO authenticated;
CREATE FUNCTION public.event_checkin_rows(p_event_id uuid,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.event_checkin_rows(p_event_id,p_offset) $$;
REVOKE ALL ON FUNCTION public.event_checkin_rows(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.event_checkin_rows(uuid,integer) TO authenticated;
COMMIT;

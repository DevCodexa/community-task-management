BEGIN;
-- Membership history is independent of the personal hidden-ticket list.
CREATE OR REPLACE FUNCTION private.get_my_membership_summary() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
 'areas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.name) ORDER BY a.name) FROM public.org_areas a JOIN public.org_departments d ON d.id=a.department_id WHERE a.deleted_at IS NULL AND d.deleted_at IS NULL AND (a.area_leader_id=m.id OR EXISTS(SELECT 1 FROM public.org_area_members x WHERE x.area_id=a.id AND x.user_id=m.id AND x.deleted_at IS NULL))),'[]'::jsonb),
 'events',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',e.title) ORDER BY e.end_date DESC NULLS LAST,e.id)
 FROM public.events e WHERE EXISTS(SELECT 1 FROM public.event_staff x WHERE x.event_id=e.id AND x.member_id=m.id)
 OR EXISTS(SELECT 1 FROM private.internal_event_tickets t WHERE t.event_id=e.id AND t.member_id=m.id AND t.state IN ('valid','checked_in'))
 OR EXISTS(SELECT 1 FROM public.event_registrations r JOIN public.event_tickets t ON t.registration_id=r.id WHERE r.event_id=e.id AND r.auth_user_id=auth.uid() AND (r.state='confirmed' OR t.checked_in_at IS NOT NULL))
 ),'[]'::jsonb))
 FROM public.members m WHERE m.id=private.session_member_id() AND m.is_active
$$;
REVOKE ALL ON FUNCTION private.get_my_membership_summary() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.get_my_membership_summary() TO authenticated;
COMMIT;

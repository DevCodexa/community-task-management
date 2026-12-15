BEGIN;
CREATE FUNCTION private.get_my_membership_summary() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
 'areas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.name) ORDER BY a.name) FROM public.org_areas a JOIN public.org_departments d ON d.id=a.department_id WHERE a.deleted_at IS NULL AND d.deleted_at IS NULL AND (a.area_leader_id=m.id OR EXISTS(SELECT 1 FROM public.org_area_members x WHERE x.area_id=a.id AND x.user_id=m.id AND x.deleted_at IS NULL))),'[]'::jsonb),
 'events',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',e.title) ORDER BY e.start_date DESC) FROM public.events e WHERE EXISTS(SELECT 1 FROM public.event_staff x WHERE x.event_id=e.id AND x.member_id=m.id)),'[]'::jsonb))
 FROM public.members m WHERE m.id=private.session_member_id() AND m.is_active
$$;
REVOKE ALL ON FUNCTION private.get_my_membership_summary() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.get_my_membership_summary() TO authenticated;
CREATE FUNCTION public.get_my_membership_summary() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.get_my_membership_summary() $$;
REVOKE ALL ON FUNCTION public.get_my_membership_summary() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_membership_summary() TO authenticated;
COMMIT;

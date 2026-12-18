BEGIN;
-- Same narrow RPC and grants; add only the avatar reference already shared with active members.
CREATE OR REPLACE FUNCTION private.partnership_responsibles() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN private.session_member_id() IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'avatar',avatar) ORDER BY name,id) FROM public.members WHERE is_active),'[]'::jsonb) END
$$;
REVOKE ALL ON FUNCTION private.partnership_responsibles() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.partnership_responsibles() TO authenticated;
COMMIT;

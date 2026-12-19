BEGIN;
-- Anonymous registration is intentionally public. Keep the private schema
-- inaccessible: expose only the existing validated, rate-limited function.
CREATE OR REPLACE FUNCTION public.register_guest_event(
 p_slug text,p_first text,p_last text,p_email text,p_consent_version text,
 p_accepted boolean,p_guest_key uuid
) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT private.register_guest_event(p_slug,p_first,p_last,p_email,p_consent_version,p_accepted,p_guest_key)
$$;
REVOKE ALL ON FUNCTION private.register_guest_event(text,text,text,text,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.register_guest_event(text,text,text,text,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_guest_event(text,text,text,text,text,boolean,uuid) TO anon,authenticated;
COMMIT;

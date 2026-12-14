BEGIN;
CREATE FUNCTION private.update_own_profile(p_phone text,p_company text,p_job_title text,p_bio text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_phone IS NULL OR p_company IS NULL OR p_job_title IS NULL OR p_bio IS NULL OR length(p_phone)>20 OR length(p_company)>100 OR length(p_job_title)>100 OR length(p_bio)>1000 THEN RAISE EXCEPTION 'Invalid profile fields' USING ERRCODE='22023'; END IF;
 UPDATE public.members SET phone=btrim(p_phone),company=btrim(p_company),job_title=btrim(p_job_title),bio=btrim(p_bio) WHERE id=me AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.update_own_profile(text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.update_own_profile(text,text,text,text) TO authenticated;
CREATE FUNCTION public.update_own_profile(p_phone text,p_company text,p_job_title text,p_bio text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.update_own_profile(p_phone,p_company,p_job_title,p_bio) $$;
REVOKE ALL ON FUNCTION public.update_own_profile(text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_own_profile(text,text,text,text) TO authenticated;
COMMIT;

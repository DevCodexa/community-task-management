BEGIN;
CREATE FUNCTION private.update_own_profile_with_birthday(p_phone text,p_company text,p_job_title text,p_bio text,p_birth_day integer,p_birth_month integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_birth_month IS NULL OR p_birth_month NOT BETWEEN 1 AND 12 OR p_birth_day IS NULL OR p_birth_day<1 THEN RAISE EXCEPTION 'Invalid birthday' USING ERRCODE='22023'; END IF;
 IF p_birth_day>extract(day FROM (make_date(2000,p_birth_month,1)+interval '1 month - 1 day')) THEN RAISE EXCEPTION 'Invalid birthday' USING ERRCODE='22023'; END IF;
 PERFORM private.update_own_profile(p_phone,p_company,p_job_title,p_bio);
 UPDATE public.members SET birth_day=p_birth_day,birth_month=p_birth_month WHERE id=me AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.update_own_profile_with_birthday(text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.update_own_profile_with_birthday(text,text,text,text,integer,integer) TO authenticated;
CREATE FUNCTION public.update_own_profile_with_birthday(p_phone text,p_company text,p_job_title text,p_bio text,p_birth_day integer,p_birth_month integer)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.update_own_profile_with_birthday(p_phone,p_company,p_job_title,p_bio,p_birth_day,p_birth_month) $$;
REVOKE ALL ON FUNCTION public.update_own_profile_with_birthday(text,text,text,text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_own_profile_with_birthday(text,text,text,text,integer,integer) TO authenticated;
COMMIT;

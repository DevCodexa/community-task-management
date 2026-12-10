BEGIN;
-- Only the verified active member can set their own avatar; no member ID input.
CREATE FUNCTION private.set_own_preset_avatar(p_avatar text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE member_id uuid; saved text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 member_id:=private.session_member_id();
 IF member_id IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 IF p_avatar IS NULL OR p_avatar NOT IN ('','/avatars/cat.svg','/avatars/robot.svg','/avatars/fox.svg','/avatars/owl.svg','/avatars/frog.svg','/avatars/bear.svg')
 THEN RAISE EXCEPTION 'Invalid preset avatar' USING ERRCODE='22023'; END IF;
 UPDATE public.members SET avatar=p_avatar WHERE id=member_id AND is_active
 RETURNING avatar INTO saved;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION private.set_own_preset_avatar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.set_own_preset_avatar(text) TO authenticated;
CREATE FUNCTION public.set_own_preset_avatar(p_avatar text) RETURNS text
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT private.set_own_preset_avatar(p_avatar)
$$;
REVOKE ALL ON FUNCTION public.set_own_preset_avatar(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_own_preset_avatar(text) TO authenticated;
COMMIT;

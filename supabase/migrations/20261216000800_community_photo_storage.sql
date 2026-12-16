BEGIN;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('ttc-community-photos','ttc-community-photos',false,5242880,ARRAY['image/jpeg'])
ON CONFLICT(id) DO NOTHING;
-- Registered members can see community photos, never anonymous visitors.
CREATE POLICY ttc_photo_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='ttc-community-photos' AND (SELECT public.current_member_id()) IS NOT NULL);
CREATE POLICY ttc_photo_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='ttc-community-photos' AND (SELECT public.current_member_id()) IS NOT NULL AND name ~ ('^(member|speaker)/'||(SELECT auth.uid())::text||'/[0-9a-f-]{36}\\.jpg$'));
CREATE POLICY ttc_photo_delete_unused ON storage.objects FOR DELETE TO authenticated USING(bucket_id='ttc-community-photos' AND (SELECT public.current_member_id()) IS NOT NULL AND name ~ ('^(member|speaker)/'||(SELECT auth.uid())::text||'/[0-9a-f-]{36}\\.jpg$') AND NOT EXISTS(SELECT 1 FROM public.members WHERE avatar='storage:ttc-community-photos/'||storage.objects.name) AND NOT EXISTS(SELECT 1 FROM public.speakers WHERE image_url='storage:ttc-community-photos/'||storage.objects.name));
CREATE FUNCTION private.set_own_uploaded_avatar(p_path text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid:=private.session_member_id(); saved text;
BEGIN
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_path IS NULL OR p_path !~ ('^member/'||auth.uid()::text||'/[0-9a-f-]{36}\\.jpg$') OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='ttc-community-photos' AND name=p_path AND metadata->>'mimetype'='image/jpeg' AND (metadata->>'size')::bigint BETWEEN 1 AND 5242880) THEN RAISE EXCEPTION 'Invalid photo' USING ERRCODE='22023'; END IF;
 UPDATE public.members SET avatar='storage:ttc-community-photos/'||p_path WHERE id=me AND is_active RETURNING avatar INTO saved;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION private.set_own_uploaded_avatar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.set_own_uploaded_avatar(text) TO authenticated;
CREATE FUNCTION public.set_own_uploaded_avatar(p_path text) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.set_own_uploaded_avatar(p_path) $$;
REVOKE ALL ON FUNCTION public.set_own_uploaded_avatar(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_own_uploaded_avatar(text) TO authenticated;
COMMIT;

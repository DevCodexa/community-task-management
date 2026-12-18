BEGIN;
-- Admins can manage only the three event-consent fields, not community branding or permissions.
CREATE FUNCTION private.manage_event_consent(p_privacy_url text DEFAULT NULL,p_version text DEFAULT NULL,p_text text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cfg public.community_settings%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 IF p_privacy_url IS NOT NULL OR p_version IS NOT NULL OR p_text IS NOT NULL THEN
  IF p_privacy_url IS NULL OR NOT coalesce(public.valid_task_resource_url(btrim(p_privacy_url)),false)
  OR p_version IS NULL OR char_length(btrim(p_version)) NOT BETWEEN 1 AND 50
  OR p_text IS NULL OR char_length(btrim(p_text)) NOT BETWEEN 1 AND 2000 THEN
   RAISE EXCEPTION 'Invalid consent settings' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.community_settings(id,event_privacy_url,event_consent_version,event_consent_text)
  VALUES('00000000-0000-0000-0000-000000000001',btrim(p_privacy_url),btrim(p_version),btrim(p_text))
  ON CONFLICT(id) DO UPDATE SET event_privacy_url=excluded.event_privacy_url,event_consent_version=excluded.event_consent_version,event_consent_text=excluded.event_consent_text,updated_at=statement_timestamp();
 END IF;
 SELECT * INTO cfg FROM public.community_settings WHERE id='00000000-0000-0000-0000-000000000001';
 RETURN jsonb_build_object('privacy_url',coalesce(cfg.event_privacy_url,''),'consent_version',coalesce(cfg.event_consent_version,''),'consent_text',coalesce(cfg.event_consent_text,''));
END;
$$;
REVOKE ALL ON FUNCTION private.manage_event_consent(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.manage_event_consent(text,text,text) TO authenticated;
CREATE FUNCTION public.manage_event_consent(p_privacy_url text DEFAULT NULL,p_version text DEFAULT NULL,p_text text DEFAULT NULL) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.manage_event_consent(p_privacy_url,p_version,p_text) $$;
REVOKE ALL ON FUNCTION public.manage_event_consent(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.manage_event_consent(text,text,text) TO authenticated;
COMMIT;

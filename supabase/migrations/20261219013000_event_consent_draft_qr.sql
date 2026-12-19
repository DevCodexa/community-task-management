BEGIN;
-- Draft QR pages can be prepared before consent; published pages still require valid terms.
ALTER TABLE public.public_event_pages DROP CONSTRAINT public_event_pages_privacy_url_check,
 DROP CONSTRAINT public_event_pages_consent_version_check,
 DROP CONSTRAINT public_event_pages_consent_text_check;
ALTER TABLE public.public_event_pages ADD CONSTRAINT public_event_pages_privacy_url_check CHECK ((state='draft' AND privacy_url='') OR coalesce(public.valid_task_resource_url(privacy_url),false)),
 ADD CONSTRAINT public_event_pages_consent_version_check CHECK (char_length(btrim(consent_version)) BETWEEN 0 AND 50 AND (state='draft' OR char_length(btrim(consent_version))>=1)),
 ADD CONSTRAINT public_event_pages_consent_text_check CHECK (char_length(btrim(consent_text)) BETWEEN 0 AND 2000 AND (state='draft' OR char_length(btrim(consent_text))>=1));
CREATE OR REPLACE FUNCTION private.ensure_public_event_page_internal(p_event_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e public.events%ROWTYPE; p public.public_event_pages%ROWTYPE; cfg public.community_settings%ROWTYPE; consent_ready boolean;
BEGIN
 SELECT * INTO e FROM public.events WHERE id=p_event_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT * INTO p FROM public.public_event_pages WHERE event_id=e.id FOR UPDATE;
 IF FOUND AND p.state<>'draft' THEN
   UPDATE public.public_event_pages SET title=e.title,starts_at=e.start_date,ends_at=e.end_date,registration_closes_at=e.end_date,capacity=e.registration_capacity,state=CASE WHEN p.state='cancelled' THEN 'cancelled' WHEN e.registration_open AND e.end_date>statement_timestamp() THEN 'open' ELSE 'closed' END WHERE event_id=e.id RETURNING * INTO p;
   RETURN to_jsonb(p);
 END IF;
 SELECT * INTO cfg FROM public.community_settings WHERE id='00000000-0000-0000-0000-000000000001';
 consent_ready:=FOUND AND btrim(coalesce(cfg.event_privacy_url,''))<>'' AND coalesce(public.valid_task_resource_url(cfg.event_privacy_url),false) AND btrim(coalesce(cfg.event_consent_version,''))<>'' AND btrim(coalesce(cfg.event_consent_text,''))<>'';
 IF e.start_date IS NULL OR e.end_date IS NULL OR e.end_date<=e.start_date THEN RETURN jsonb_build_object('status','invalid_event'); END IF;
 INSERT INTO public.public_event_pages(event_id,slug,title,summary,location,starts_at,ends_at,registration_closes_at,capacity,state,privacy_url,consent_version,consent_text)
 VALUES(e.id,coalesce(p.slug,'etkinlik-'||e.id::text),e.title,e.public_description,e.public_location,e.start_date,e.end_date,e.end_date,e.registration_capacity,CASE WHEN NOT consent_ready THEN 'draft' WHEN e.registration_open AND e.end_date>statement_timestamp() THEN 'open' ELSE 'closed' END,coalesce(cfg.event_privacy_url,''),coalesce(cfg.event_consent_version,''),coalesce(cfg.event_consent_text,''))
 ON CONFLICT(event_id) DO UPDATE SET title=excluded.title,summary=excluded.summary,location=excluded.location,starts_at=excluded.starts_at,ends_at=excluded.ends_at,registration_closes_at=excluded.registration_closes_at,capacity=excluded.capacity,state=excluded.state,privacy_url=excluded.privacy_url,consent_version=excluded.consent_version,consent_text=excluded.consent_text RETURNING * INTO p;
 RETURN to_jsonb(p);
END $$;

CREATE OR REPLACE FUNCTION private.manage_event_consent(p_privacy_url text DEFAULT NULL,p_version text DEFAULT NULL,p_text text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cfg public.community_settings%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 IF p_privacy_url IS NOT NULL OR p_version IS NOT NULL OR p_text IS NOT NULL THEN
  IF p_privacy_url IS NULL OR (btrim(p_privacy_url)<>'' AND NOT coalesce(public.valid_task_resource_url(btrim(p_privacy_url)),false))
  OR p_version IS NULL OR char_length(btrim(p_version)) >50
  OR p_text IS NULL OR char_length(btrim(p_text)) >2000 THEN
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

COMMIT;

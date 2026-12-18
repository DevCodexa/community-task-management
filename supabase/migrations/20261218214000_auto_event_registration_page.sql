BEGIN;
CREATE FUNCTION private.ensure_public_event_page_internal(p_event_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e public.events%ROWTYPE; p public.public_event_pages%ROWTYPE; cfg public.community_settings%ROWTYPE;
BEGIN
 SELECT * INTO e FROM public.events WHERE id=p_event_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT * INTO p FROM public.public_event_pages WHERE event_id=e.id FOR UPDATE;
 IF FOUND AND p.state<>'draft' THEN RETURN to_jsonb(p); END IF;
 SELECT * INTO cfg FROM public.community_settings WHERE id='00000000-0000-0000-0000-000000000001';
 IF NOT FOUND OR NOT coalesce(public.valid_task_resource_url(cfg.event_privacy_url),false) OR btrim(coalesce(cfg.event_consent_version,''))='' OR btrim(coalesce(cfg.event_consent_text,''))='' THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF e.start_date IS NULL OR e.end_date IS NULL OR e.end_date<=e.start_date THEN RETURN jsonb_build_object('status','invalid_event'); END IF;
 INSERT INTO public.public_event_pages(event_id,slug,title,summary,location,starts_at,ends_at,registration_closes_at,capacity,state,privacy_url,consent_version,consent_text)
 VALUES(e.id,coalesce(p.slug,'etkinlik-'||e.id::text),e.title,e.public_description,e.public_location,e.start_date,e.end_date,e.end_date,e.registration_capacity,CASE WHEN e.registration_open AND e.end_date>statement_timestamp() THEN 'open' ELSE 'closed' END,cfg.event_privacy_url,cfg.event_consent_version,cfg.event_consent_text)
 ON CONFLICT(event_id) DO UPDATE SET title=excluded.title,summary=excluded.summary,location=excluded.location,starts_at=excluded.starts_at,ends_at=excluded.ends_at,registration_closes_at=excluded.registration_closes_at,capacity=excluded.capacity,state=excluded.state,privacy_url=excluded.privacy_url,consent_version=excluded.consent_version,consent_text=excluded.consent_text RETURNING * INTO p;
 RETURN to_jsonb(p);
END $$;
REVOKE ALL ON FUNCTION private.ensure_public_event_page_internal(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.ensure_public_event_page(p_event_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 RETURN private.ensure_public_event_page_internal(p_event_id);
END $$;
REVOKE ALL ON FUNCTION private.ensure_public_event_page(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.ensure_public_event_page(uuid) TO authenticated;
CREATE FUNCTION public.ensure_public_event_page(p_event_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.ensure_public_event_page(p_event_id) $$;
REVOKE ALL ON FUNCTION public.ensure_public_event_page(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_public_event_page(uuid) TO authenticated;
CREATE FUNCTION private.create_event_registration_page() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM private.ensure_public_event_page_internal(NEW.id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION private.create_event_registration_page() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER create_event_registration_page AFTER INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION private.create_event_registration_page();
COMMIT;

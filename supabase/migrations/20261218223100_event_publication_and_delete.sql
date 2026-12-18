BEGIN;
CREATE OR REPLACE FUNCTION private.ensure_public_event_page_internal(p_event_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e public.events%ROWTYPE; p public.public_event_pages%ROWTYPE; cfg public.community_settings%ROWTYPE;
BEGIN
 SELECT * INTO e FROM public.events WHERE id=p_event_id FOR NO KEY UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT * INTO p FROM public.public_event_pages WHERE event_id=e.id FOR UPDATE;
 IF FOUND AND p.state<>'draft' THEN
   UPDATE public.public_event_pages SET title=e.title,starts_at=e.start_date,ends_at=e.end_date,registration_closes_at=e.end_date,capacity=e.registration_capacity,state=CASE WHEN p.state='cancelled' THEN 'cancelled' WHEN e.registration_open AND e.end_date>statement_timestamp() THEN 'open' ELSE 'closed' END WHERE event_id=e.id RETURNING * INTO p;
   RETURN to_jsonb(p);
 END IF;
 SELECT * INTO cfg FROM public.community_settings WHERE id='00000000-0000-0000-0000-000000000001';
 IF NOT FOUND OR btrim(coalesce(cfg.event_privacy_url,''))='' OR NOT coalesce(public.valid_task_resource_url(cfg.event_privacy_url),false) OR btrim(coalesce(cfg.event_consent_version,''))='' OR btrim(coalesce(cfg.event_consent_text,''))='' THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF e.start_date IS NULL OR e.end_date IS NULL OR e.end_date<=e.start_date THEN RETURN jsonb_build_object('status','invalid_event'); END IF;
 INSERT INTO public.public_event_pages(event_id,slug,title,summary,location,starts_at,ends_at,registration_closes_at,capacity,state,privacy_url,consent_version,consent_text)
 VALUES(e.id,coalesce(p.slug,'etkinlik-'||e.id::text),e.title,e.public_description,e.public_location,e.start_date,e.end_date,e.end_date,e.registration_capacity,CASE WHEN e.registration_open AND e.end_date>statement_timestamp() THEN 'open' ELSE 'closed' END,cfg.event_privacy_url,cfg.event_consent_version,cfg.event_consent_text)
 ON CONFLICT(event_id) DO UPDATE SET title=excluded.title,summary=excluded.summary,location=excluded.location,starts_at=excluded.starts_at,ends_at=excluded.ends_at,registration_closes_at=excluded.registration_closes_at,capacity=excluded.capacity,state=excluded.state,privacy_url=excluded.privacy_url,consent_version=excluded.consent_version,consent_text=excluded.consent_text RETURNING * INTO p;
 RETURN to_jsonb(p);
END $$;

-- Remove only unused publication records. Keep registrations and attendance history.
CREATE FUNCTION private.prepare_event_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.public_event_pages WHERE event_id=OLD.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.event_registrations WHERE event_id=OLD.id) OR EXISTS(SELECT 1 FROM private.internal_event_tickets WHERE event_id=OLD.id AND state='checked_in') THEN
  RAISE EXCEPTION 'event_history_exists' USING ERRCODE='23503';
 END IF;
 DELETE FROM public.public_event_pages WHERE event_id=OLD.id;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION private.prepare_event_delete() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER prepare_event_delete BEFORE DELETE ON public.events FOR EACH ROW EXECUTE FUNCTION private.prepare_event_delete();
COMMIT;

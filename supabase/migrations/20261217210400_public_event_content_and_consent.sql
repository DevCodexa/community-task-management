BEGIN;
-- Only previously published data is copied. Internal description/location and drive links are never copied.
ALTER TABLE public.events ADD COLUMN public_description text NOT NULL DEFAULT '' CHECK(char_length(public_description)<=2000);
ALTER TABLE public.events ADD COLUMN public_location text NOT NULL DEFAULT '' CHECK(char_length(public_location)<=500);
UPDATE public.events e SET public_description=p.summary,public_location=p.location FROM public.public_event_pages p WHERE p.event_id=e.id;
ALTER TABLE public.community_settings ADD COLUMN event_privacy_url text NOT NULL DEFAULT '' CHECK(event_privacy_url='' OR public.valid_task_resource_url(event_privacy_url));
ALTER TABLE public.community_settings ADD COLUMN event_consent_version text NOT NULL DEFAULT '' CHECK(char_length(event_consent_version)<=50);
ALTER TABLE public.community_settings ADD COLUMN event_consent_text text NOT NULL DEFAULT '' CHECK(char_length(event_consent_text)<=2000);
-- Existing Super Admin settings policies are unchanged; historical registration consent snapshots are unchanged.
CREATE FUNCTION private.sync_public_event_content() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.public_event_pages SET summary=NEW.public_description,location=NEW.public_location WHERE event_id=NEW.id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_public_event_content() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_public_event_content AFTER UPDATE OF public_description,public_location ON public.events
 FOR EACH ROW WHEN (OLD.public_description IS DISTINCT FROM NEW.public_description OR OLD.public_location IS DISTINCT FROM NEW.public_location)
 EXECUTE FUNCTION private.sync_public_event_content();
COMMIT;

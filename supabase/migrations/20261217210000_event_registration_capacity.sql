BEGIN;
-- Existing pages keep their published status and capacity; unpublished events are not opened.
ALTER TABLE public.events ADD COLUMN registration_capacity integer CHECK(registration_capacity BETWEEN 1 AND 100000);
ALTER TABLE public.events ADD COLUMN registration_open boolean NOT NULL DEFAULT false;
UPDATE public.events e SET registration_capacity=p.capacity,registration_open=(p.state='open')
 FROM public.public_event_pages p WHERE p.event_id=e.id;
ALTER TABLE public.events ALTER COLUMN registration_open SET DEFAULT true;
ALTER TABLE public.public_event_pages ALTER COLUMN capacity DROP NOT NULL;

-- Count the union of confirmed external attendees and non-revoked internal tickets.
-- A verified member identity maps both tickets to one seat; do not match by a supplied email.
CREATE FUNCTION private.event_occupied_seats(p_event_id uuid) RETURNS bigint
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT count(*) FROM (
 SELECT 'auth:'||r.auth_user_id::text AS identity FROM public.event_registrations r
 WHERE r.event_id=p_event_id AND r.state='confirmed'
 UNION
 SELECT CASE WHEN i.auth_user_id IS NOT NULL THEN 'auth:'||i.auth_user_id::text ELSE 'member:'||t.member_id::text END
 FROM private.internal_event_tickets t LEFT JOIN private.member_identities i ON i.member_id=t.member_id
 WHERE t.event_id=p_event_id AND t.state IN ('valid','checked_in')
 ) seats
$$;
REVOKE ALL ON FUNCTION private.event_occupied_seats(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.register_for_event(p_slug text,p_name text,p_consent_version text,p_accepted boolean,p_expected_user_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE page public.public_event_pages%ROWTYPE; registration public.event_registrations%ROWTYPE; verified_email text; target_event uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_expected_user_id IS DISTINCT FROM auth.uid() THEN RETURN jsonb_build_object('status','session_changed'); END IF;
 SELECT email INTO verified_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL THEN RETURN jsonb_build_object('status','verification_required'); END IF;
 -- Return instead of raising: rejected requests must not roll the counter back.
 IF NOT private.allow_event_registration() THEN RETURN jsonb_build_object('status','rate_limited'); END IF;
 IF p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{2,79}$' OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 2 AND 100
 THEN RETURN jsonb_build_object('status','invalid_input'); END IF;
 -- Admissions and staff additions serialize on the event, then the publication row.
 SELECT event_id INTO target_event FROM public.public_event_pages WHERE slug=p_slug;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 PERFORM 1 FROM public.events WHERE id=target_event FOR NO KEY UPDATE;
 SELECT * INTO page FROM public.public_event_pages WHERE slug=p_slug FOR UPDATE;
 IF NOT FOUND OR page.state='draft' THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF page.state='cancelled' THEN RETURN jsonb_build_object('status','cancelled'); END IF;
 SELECT * INTO registration FROM public.event_registrations WHERE event_id=page.event_id AND auth_user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('status',CASE WHEN registration.state='confirmed' THEN 'already_registered' ELSE 'registration_cancelled' END,'registration_id',registration.id); END IF;
 IF page.state<>'open' OR page.registration_closes_at<=clock_timestamp() OR page.ends_at<=clock_timestamp() THEN RETURN jsonb_build_object('status','closed'); END IF;
 IF p_accepted IS DISTINCT FROM true OR p_consent_version IS DISTINCT FROM page.consent_version THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF page.capacity IS NOT NULL AND private.event_occupied_seats(page.event_id)>=page.capacity
 AND NOT EXISTS(SELECT 1 FROM private.internal_event_tickets t JOIN private.member_identities i ON i.member_id=t.member_id
 WHERE t.event_id=page.event_id AND i.auth_user_id=auth.uid() AND t.state IN ('valid','checked_in')) THEN RETURN jsonb_build_object('status','full'); END IF;
 INSERT INTO public.event_registrations(event_id,auth_user_id,display_name,email,consent_version,consent_text,privacy_url)
 VALUES(page.event_id,auth.uid(),btrim(p_name),verified_email,page.consent_version,page.consent_text,page.privacy_url) RETURNING * INTO registration;
 RETURN jsonb_build_object('status','registered','registration_id',registration.id);
END $$;

REVOKE ALL ON FUNCTION private.register_for_event(text,text,text,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.register_for_event(text,text,text,boolean,uuid) TO authenticated;

-- The publication row is the shared serializing lock for external admissions and internal ticket additions.
CREATE FUNCTION private.guard_internal_event_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cap integer; page_cap integer;
BEGIN
 IF NEW.state NOT IN ('valid','checked_in') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.state IN ('valid','checked_in') THEN RETURN NEW; END IF;
 SELECT registration_capacity INTO cap FROM public.events WHERE id=NEW.event_id FOR NO KEY UPDATE;
 SELECT capacity INTO page_cap FROM public.public_event_pages WHERE event_id=NEW.event_id FOR UPDATE;
 IF FOUND THEN cap:=page_cap; END IF;
 IF cap IS NOT NULL AND private.event_occupied_seats(NEW.event_id)>cap THEN
  RAISE EXCEPTION 'Capacity cannot be below confirmed registrations and internal tickets';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_internal_event_capacity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_internal_event_capacity AFTER INSERT OR UPDATE OF state ON private.internal_event_tickets
 FOR EACH ROW EXECUTE FUNCTION private.guard_internal_event_capacity();

CREATE OR REPLACE FUNCTION public.guard_public_event_page() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.slug IS DISTINCT FROM OLD.slug) THEN
  RAISE EXCEPTION 'Published event identity cannot change';
 END IF;
 IF TG_OP='INSERT' THEN PERFORM 1 FROM public.events WHERE id=NEW.event_id FOR NO KEY UPDATE; END IF;
 IF NEW.capacity IS NOT NULL AND private.event_occupied_seats(NEW.event_id)>NEW.capacity THEN
  IF TG_OP='INSERT' OR NEW.capacity IS DISTINCT FROM OLD.capacity THEN RAISE EXCEPTION 'Capacity cannot be below confirmed registrations and internal tickets'; END IF;
 END IF;
 NEW.updated_at:=statement_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_public_event_page() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.sync_event_registration_settings() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.registration_capacity IS NOT NULL AND NEW.registration_capacity IS DISTINCT FROM OLD.registration_capacity AND private.event_occupied_seats(NEW.id)>NEW.registration_capacity THEN
  RAISE EXCEPTION 'Capacity cannot be below confirmed registrations and internal tickets';
 END IF;
 UPDATE public.public_event_pages p
 SET title=NEW.title,starts_at=NEW.start_date,ends_at=NEW.end_date,
     registration_closes_at=NEW.end_date,capacity=NEW.registration_capacity,
     state=CASE WHEN p.state IN ('draft','cancelled') THEN p.state
                WHEN NEW.registration_open AND NEW.end_date>statement_timestamp() THEN 'open'
                ELSE 'closed' END
 WHERE p.event_id=NEW.id;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_event_registration_settings() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_event_registration_settings
 AFTER UPDATE OF title,start_date,end_date,registration_capacity,registration_open ON public.events
 FOR EACH ROW EXECUTE FUNCTION private.sync_event_registration_settings();
COMMIT;

BEGIN;
ALTER TABLE public.event_registrations ALTER COLUMN auth_user_id DROP NOT NULL;
ALTER TABLE public.event_registrations ADD COLUMN guest_key uuid UNIQUE;
ALTER TABLE public.event_registrations ADD CONSTRAINT event_registration_identity CHECK((auth_user_id IS NULL)=(guest_key IS NOT NULL));
CREATE TABLE private.guest_event_limits(event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,window_start timestamptz NOT NULL,requests integer NOT NULL);
ALTER TABLE private.guest_event_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.guest_event_limits FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.event_occupied_seats(p_event_id uuid) RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT count(*) FROM (
 SELECT CASE WHEN r.auth_user_id IS NULL THEN 'guest:'||r.id::text ELSE 'auth:'||r.auth_user_id::text END AS identity FROM public.event_registrations r WHERE r.event_id=p_event_id AND r.state='confirmed'
 UNION SELECT CASE WHEN i.auth_user_id IS NOT NULL THEN 'auth:'||i.auth_user_id::text ELSE 'member:'||t.member_id::text END FROM private.internal_event_tickets t LEFT JOIN private.member_identities i ON i.member_id=t.member_id WHERE t.event_id=p_event_id AND t.state IN ('valid','checked_in')
 ) seats
$$;
CREATE FUNCTION private.register_guest_event(p_slug text,p_first text,p_last text,p_email text,p_consent_version text,p_accepted boolean,p_guest_key uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.public_event_pages%ROWTYPE; r public.event_registrations%ROWTYPE; t public.event_tickets%ROWTYPE; eid uuid; n integer;
BEGIN
 IF p_guest_key IS NULL OR p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{2,79}$' OR p_first IS NULL OR p_last IS NULL OR char_length(btrim(p_first)) NOT BETWEEN 1 AND 49 OR char_length(btrim(p_last)) NOT BETWEEN 1 AND 50 OR p_email IS NULL OR char_length(p_email)>254 OR btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RETURN jsonb_build_object('status','invalid_input'); END IF;
 SELECT event_id INTO eid FROM public.public_event_pages WHERE slug=p_slug;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 PERFORM 1 FROM public.events WHERE id=eid FOR NO KEY UPDATE;
 SELECT * INTO p FROM public.public_event_pages WHERE event_id=eid FOR UPDATE;
 IF NOT FOUND OR p.state='draft' THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF p.state='cancelled' THEN RETURN jsonb_build_object('status','cancelled'); END IF;
 SELECT * INTO r FROM public.event_registrations WHERE guest_key=p_guest_key AND event_id=eid AND auth_user_id IS NULL;
 IF FOUND THEN
  IF r.email<>lower(btrim(p_email)) OR r.display_name<>btrim(p_first)||' '||btrim(p_last) THEN RETURN jsonb_build_object('status','invalid_input'); END IF;
  SELECT * INTO t FROM public.event_tickets WHERE registration_id=r.id;
  IF r.state<>'confirmed' OR t.state<>'valid' THEN RETURN jsonb_build_object('status','registration_cancelled'); END IF;
  RETURN jsonb_build_object('status','already_registered','reference',t.reference);
 END IF;
 INSERT INTO private.guest_event_limits AS l VALUES(eid,clock_timestamp(),1) ON CONFLICT(event_id) DO UPDATE SET requests=CASE WHEN l.window_start<clock_timestamp()-interval '1 minute' THEN 1 ELSE l.requests+1 END,window_start=CASE WHEN l.window_start<clock_timestamp()-interval '1 minute' THEN clock_timestamp() ELSE l.window_start END RETURNING requests INTO n;
 IF n>120 THEN RETURN jsonb_build_object('status','rate_limited'); END IF;
 IF p.state<>'open' OR p.registration_closes_at<=clock_timestamp() OR p.ends_at<=clock_timestamp() THEN RETURN jsonb_build_object('status','closed'); END IF;
 IF p_accepted IS DISTINCT FROM true OR p_consent_version IS DISTINCT FROM p.consent_version THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF p.capacity IS NOT NULL AND private.event_occupied_seats(eid)>=p.capacity THEN RETURN jsonb_build_object('status','full'); END IF;
 INSERT INTO public.event_registrations(event_id,auth_user_id,guest_key,display_name,email,consent_version,consent_text,privacy_url) VALUES(eid,NULL,p_guest_key,btrim(p_first)||' '||btrim(p_last),lower(btrim(p_email)),p.consent_version,p.consent_text,p.privacy_url) RETURNING * INTO r;
 SELECT * INTO t FROM public.event_tickets WHERE registration_id=r.id;
 RETURN jsonb_build_object('status','registered','reference',t.reference);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('status','invalid_input');
END $$;
REVOKE ALL ON FUNCTION private.register_guest_event(text,text,text,text,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.register_guest_event(text,text,text,text,text,boolean,uuid) TO anon,authenticated;
CREATE FUNCTION public.register_guest_event(p_slug text,p_first text,p_last text,p_email text,p_consent_version text,p_accepted boolean,p_guest_key uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.register_guest_event(p_slug,p_first,p_last,p_email,p_consent_version,p_accepted,p_guest_key) $$;
REVOKE ALL ON FUNCTION public.register_guest_event(text,text,text,text,text,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_guest_event(text,text,text,text,text,boolean,uuid) TO anon,authenticated;
COMMIT;

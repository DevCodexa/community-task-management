BEGIN;
-- Decorate the existing producer without changing delivery schedule, identity,
-- eligibility, guest flag, notice keys, or the secure ticket CTA.
DO $copy$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('private.portal_mail_message(text,uuid)'::regprocedure);
 definition:=replace(definition,'FUNCTION private.portal_mail_message(','FUNCTION private.portal_mail_message_before_calendar(');
 EXECUTE definition;
END $copy$;
REVOKE ALL ON FUNCTION private.portal_mail_message_before_calendar(text,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.portal_mail_message(kind text, entity uuid)
RETURNS TABLE(notice_key text,email text,name text,params jsonb,due_at timestamptz)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT m.notice_key,m.email,m.name,m.params ||
 CASE WHEN kind IN ('portal_task_assigned','portal_task_reminder','portal_task_overdue') THEN
   jsonb_build_object('calendar_date',(SELECT to_char(t.deadline AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') FROM public.tasks t WHERE t.id=entity))
 WHEN kind='portal_ticket_confirmed' THEN
   jsonb_build_object('calendar_date',(SELECT to_char(p.ends_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') FROM public.event_tickets t JOIN public.event_registrations r ON r.id=t.registration_id JOIN public.public_event_pages p ON p.event_id=r.event_id WHERE t.id=entity))
 ELSE '{}'::jsonb END,m.due_at
 FROM private.portal_mail_message_before_calendar(kind,entity) m
$$;
-- TTC event preparation starts at start_date; the actual event is on end_date.
CREATE OR REPLACE FUNCTION public.trg_enqueue_event_staff_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_email varchar;
  v_name varchar;
  v_event_name varchar;
  v_event_date text;
  v_calendar_date text;
  v_event_loc text;
BEGIN
  SELECT m.email,m.name INTO v_email,v_name FROM public.members m WHERE m.id=NEW.member_id;
  SELECT e.title,to_char(e.end_date AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY HH24:MI'),COALESCE(e.location,'Belirtilmemiş'),to_char(e.end_date AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD')
    INTO v_event_name,v_event_date,v_event_loc,v_calendar_date FROM public.events e WHERE e.id=NEW.event_id;
  IF v_email IS NOT NULL AND v_event_name IS NOT NULL THEN
    PERFORM public.enqueue_email(v_email,v_name,'event_staff_member',jsonb_build_object(
      'member_name',COALESCE(v_name,'Üye'),
      'event_name',v_event_name,
      'event_date',COALESCE(v_event_date,'Belirtilmemiş'),
      'event_location',v_event_loc,'calendar_date',v_calendar_date),'medium');
  END IF;
  RETURN NEW;
END;
$$;
COMMIT;

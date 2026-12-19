BEGIN;
-- TTC event preparation starts at start_date; the actual event is on end_date.
CREATE OR REPLACE FUNCTION public.trg_enqueue_event_staff_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
  v_email varchar;
  v_name varchar;
  v_event_name varchar;
  v_event_date text;
  v_event_loc text;
BEGIN
  SELECT m.email,m.name INTO v_email,v_name FROM public.members m WHERE m.id=NEW.member_id;
  SELECT e.title,to_char(e.end_date AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY HH24:MI'),COALESCE(e.location,'Belirtilmemiş')
    INTO v_event_name,v_event_date,v_event_loc FROM public.events e WHERE e.id=NEW.event_id;
  IF v_email IS NOT NULL AND v_event_name IS NOT NULL THEN
    PERFORM public.enqueue_email(v_email,v_name,'event_staff_member',jsonb_build_object(
      'member_name',COALESCE(v_name,'Üye'),
      'event_name',v_event_name,
      'event_date',COALESCE(v_event_date,'Belirtilmemiş'),
      'event_location',v_event_loc),'medium');
  END IF;
  RETURN NEW;
END;
$$;
COMMIT;

BEGIN;
CREATE OR REPLACE FUNCTION private.stage_due_in_app_notices() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t record; e record; m record; minutes integer; now_at timestamptz:=statement_timestamp(); today date:=(statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 FOR t IN SELECT task.id,task.title,recipient.member_id,task.deadline FROM public.tasks task
 CROSS JOIN LATERAL (SELECT task.assignee_id AS member_id WHERE task.assignee_id IS NOT NULL UNION SELECT c.member_id FROM private.task_contributors c WHERE c.task_id=task.id) recipient
 WHERE task.status::text IN ('backlog','started','in_progress') AND task.deadline IS NOT NULL AND task.deadline<=now_at+interval '24 hours' LOOP
  IF t.deadline<=now_at THEN
   PERFORM private.emit_member_notice(t.member_id,'task_overdue','Görev Zamanı Geçti',format('"%s" görevinin teslim zamanı geçti.',t.title),t.id,'task','task_overdue:'||t.id||':'||t.member_id||':'||extract(epoch FROM t.deadline)::text);
  ELSE
   PERFORM private.emit_member_notice(t.member_id,'task_due','Yaklaşan Görev',format('"%s" görevinin teslim zamanı yaklaşıyor.',t.title),t.id,'task','task_due:'||t.id||':'||t.member_id||':'||extract(epoch FROM t.deadline)::text);
   minutes:=CASE WHEN t.deadline<=now_at+interval '30 minutes' THEN 30 WHEN t.deadline<=now_at+interval '60 minutes' THEN 60 ELSE NULL END;
   IF minutes IS NOT NULL THEN
    PERFORM private.emit_member_notice(t.member_id,'task_due','Görev Hatırlatması',format('"%s" görevinin teslimine %s dakikadan az kaldı.',t.title,minutes),t.id,'task','task_due_'||minutes||':'||t.id||':'||t.member_id||':'||extract(epoch FROM t.deadline)::text);
   END IF;
  END IF;
 END LOOP;
 FOR e IN
  SELECT ev.id,ev.title,ev.start_date,rec.member_id FROM public.events ev LEFT JOIN public.public_event_pages p ON p.event_id=ev.id
  CROSS JOIN LATERAL (
   SELECT i.member_id FROM private.internal_event_tickets i WHERE i.event_id=ev.id AND i.state='valid'
   UNION SELECT mi.member_id FROM public.event_registrations r JOIN public.event_tickets et ON et.registration_id=r.id JOIN private.member_identities mi ON mi.auth_user_id=r.auth_user_id WHERE r.event_id=ev.id AND r.state='confirmed' AND et.state='valid'
  ) rec
  WHERE ev.start_date>now_at AND ev.start_date<=now_at+interval '60 minutes' AND coalesce(p.state,'open')<>'cancelled'
 LOOP
  minutes:=CASE WHEN e.start_date<=now_at+interval '30 minutes' THEN 30 ELSE 60 END;
  PERFORM private.emit_member_notice(e.member_id,'event_due','Etkinlik Hatırlatması',format('"%s" etkinliğinin başlamasına %s dakikadan az kaldı.',e.title,minutes),e.id,'event','event_due_'||minutes||':'||e.id||':'||e.member_id||':'||extract(epoch FROM e.start_date)::text);
 END LOOP;
 FOR m IN SELECT id,name FROM public.members WHERE is_active AND birth_day=extract(day FROM today+1) AND birth_month=extract(month FROM today+1) LOOP
  PERFORM private.emit_member_notice(m.id,'birthday_upcoming','Yaklaşan Doğum Günü','Yarın doğum gününüz.',m.id,'member','birthday_upcoming:'||m.id||':'||(today+1)::text);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION private.stage_due_in_app_notices() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.stage_due_in_app_notices() TO service_role;
COMMIT;

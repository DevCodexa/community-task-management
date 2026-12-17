BEGIN;
-- Emit only for actual new contributors, not duplicate invite acceptance or assignee.
CREATE FUNCTION private.notify_task_contributor_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE task public.tasks%ROWTYPE;
BEGIN
 SELECT * INTO task FROM public.tasks WHERE id=NEW.task_id;
 IF NOT FOUND OR task.assignee_id IS NOT DISTINCT FROM NEW.member_id
 OR task.status::text NOT IN ('backlog','started','in_progress') THEN RETURN NEW; END IF;
 PERFORM private.emit_member_notice(NEW.member_id,'task_contributor','Göreve Eklendiniz',
 format('"%s" görevine katkı veren olarak eklendiniz.',task.title),task.id,'task');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.notify_task_contributor_insert() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notify_task_contributor_insert AFTER INSERT ON private.task_contributors
 FOR EACH ROW EXECUTE FUNCTION private.notify_task_contributor_insert();
CREATE OR REPLACE FUNCTION private.stage_due_in_app_notices() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t record; kind public.notification_type_enum; label text; today date:=(statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date; m record;
BEGIN
 FOR t IN SELECT task.id,task.title,recipients.member_id AS assignee_id,task.deadline FROM public.tasks task
 CROSS JOIN LATERAL (
 SELECT task.assignee_id AS member_id WHERE task.assignee_id IS NOT NULL
 UNION SELECT c.member_id FROM private.task_contributors c WHERE c.task_id=task.id
 ) recipients
 WHERE task.status::text IN ('backlog','started','in_progress') AND task.deadline IS NOT NULL AND task.deadline<=statement_timestamp()+interval '24 hours' LOOP
  IF t.deadline<=statement_timestamp() THEN kind:='task_overdue';label:='Görev Zamanı Geçti'; ELSE kind:='task_due';label:='Yaklaşan Görev'; END IF;
  PERFORM private.emit_member_notice(t.assignee_id,kind,label,format('"%s" — %s',t.title,label),t.id,'task',kind::text||':'||t.id||':'||t.assignee_id||':'||extract(epoch FROM t.deadline)::text);
 END LOOP;
 FOR m IN SELECT id,name FROM public.members WHERE is_active AND birth_day=extract(day FROM today+1) AND birth_month=extract(month FROM today+1) LOOP
  PERFORM private.emit_member_notice(m.id,'birthday_upcoming','Yaklaşan Doğum Günü','Yarın doğum gününüz.',m.id,'member','birthday_upcoming:'||m.id||':'||(today+1)::text);
 END LOOP;
END $$;

COMMIT;

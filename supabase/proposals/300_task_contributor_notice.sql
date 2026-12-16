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
COMMIT;

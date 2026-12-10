BEGIN;
-- Actual completion actor is different from assignee and archivist.
CREATE TABLE private.task_completion_actors(
 task_id uuid PRIMARY KEY,
 completed_at timestamptz NOT NULL,
 actor_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
 actor_name text
);
ALTER TABLE private.task_completion_actors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.task_completion_actors FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.capture_task_completion_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; name text;
BEGIN
 IF NEW.status::text NOT IN ('completed','done') OR NEW.completed_at IS NULL THEN
   DELETE FROM private.task_completion_actors WHERE task_id=NEW.id;
   RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' AND OLD.status::text IN ('completed','done') THEN RETURN NEW; END IF;
 -- A restore is not a new completion.
 IF TG_OP='INSERT' AND EXISTS(SELECT FROM public.archived_tasks a WHERE a.id=NEW.id) THEN RETURN NEW; END IF;
 actor:=private.session_member_id();
 SELECT m.name INTO name FROM public.members m WHERE m.id=actor;
 INSERT INTO private.task_completion_actors(task_id,completed_at,actor_id,actor_name)
 VALUES(NEW.id,NEW.completed_at,actor,name)
 ON CONFLICT(task_id) DO UPDATE SET completed_at=excluded.completed_at,actor_id=excluded.actor_id,actor_name=excluded.actor_name;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_task_completion_actor() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_task_completion_actor AFTER INSERT OR UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.capture_task_completion_actor();
CREATE FUNCTION private.cleanup_task_completion_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.tasks WHERE id=OLD.id) AND NOT EXISTS(SELECT FROM public.archived_tasks WHERE id=OLD.id) THEN DELETE FROM private.task_completion_actors WHERE task_id=OLD.id; END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION private.cleanup_task_completion_actor() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cleanup_active_completion_actor AFTER DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_completion_actor();
CREATE TRIGGER cleanup_archived_completion_actor AFTER DELETE ON public.archived_tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_completion_actor();
CREATE FUNCTION private.read_completion_actors(p_ids uuid[]) RETURNS TABLE(task_id uuid,actor_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(p_ids),0)>200 THEN RAISE EXCEPTION 'Too many task IDs' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT c.task_id,c.actor_name FROM private.task_completion_actors c
 JOIN public.archived_tasks a ON a.id=c.task_id AND a.completed_at=c.completed_at WHERE c.task_id=ANY(p_ids);
END $$;
REVOKE ALL ON FUNCTION private.read_completion_actors(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.read_completion_actors(uuid[]) TO authenticated;
CREATE FUNCTION public.read_completion_actors(p_ids uuid[]) RETURNS TABLE(task_id uuid,actor_name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT * FROM private.read_completion_actors(p_ids) $$;
REVOKE ALL ON FUNCTION public.read_completion_actors(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.read_completion_actors(uuid[]) TO authenticated;
COMMIT;

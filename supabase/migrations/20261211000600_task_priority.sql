BEGIN;
ALTER TABLE public.tasks ADD COLUMN task_priority text NOT NULL DEFAULT 'normal' CHECK(task_priority IN ('low','normal','high','urgent'));
ALTER TABLE public.archived_tasks ADD COLUMN task_priority text NOT NULL DEFAULT 'normal' CHECK(task_priority IN ('low','normal','high','urgent'));
CREATE OR REPLACE FUNCTION public.archive_single_task(p_task_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE;
BEGIN
 IF (SELECT public.current_member_role()) IS NULL OR (SELECT public.current_member_role()) NOT IN ('Admin','Super Admin')
 THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('completed','done') THEN RAISE EXCEPTION 'Only completed tasks can be archived'; END IF;
 INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,task_priority,done_completed_at,done_completed_by,archived_at,archived_reason)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind,t.task_priority,t.completed_at,public.current_member_id(),now(),'manual_done');
 DELETE FROM public.tasks WHERE id=p_task_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task could not be removed'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.restore_archived_task(task_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE t public.archived_tasks%ROWTYPE;
BEGIN
 IF (SELECT public.current_member_role()) IS NULL OR (SELECT public.current_member_role()) NOT IN ('Admin','Super Admin')
 THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.archived_tasks WHERE id=task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Archive not found'; END IF;
 INSERT INTO public.tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,task_priority)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,now(),t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind,t.task_priority);
 DELETE FROM public.archived_tasks WHERE id=task_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Archive could not be removed'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.archive_single_task(uuid),public.restore_archived_task(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.archive_single_task(uuid),public.restore_archived_task(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.archive_done_tasks_older_than_7_days() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE; moved integer:=0;
BEGIN
 FOR t IN SELECT * FROM public.tasks WHERE status::text='done' AND completed_at<now()-interval '7 days' FOR UPDATE SKIP LOCKED LOOP
  INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,task_priority,done_completed_at,done_completed_by,archived_at,archived_reason)
  VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind,t.task_priority,t.completed_at,NULL,now(),'done_7_days');
  DELETE FROM public.tasks WHERE id=t.id;
  moved:=moved+1;
 END LOOP;
 RETURN moved;
END $$;
REVOKE ALL ON FUNCTION public.archive_done_tasks_older_than_7_days() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.archive_done_tasks_older_than_7_days() TO service_role;



COMMIT;

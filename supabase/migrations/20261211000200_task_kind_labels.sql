BEGIN;
ALTER TABLE public.tasks ADD COLUMN task_kind text NOT NULL DEFAULT 'general' CHECK(task_kind IN ('general','bug','enhancement','research'));
ALTER TABLE public.archived_tasks ADD COLUMN task_kind text NOT NULL DEFAULT 'general' CHECK(task_kind IN ('general','bug','enhancement','research'));
-- Preserve classification during all archive/restore operations and self-profile.
CREATE OR REPLACE FUNCTION public.archive_single_task(p_task_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE;
BEGIN
 IF (SELECT public.current_member_role()) IS NULL OR (SELECT public.current_member_role()) NOT IN ('Admin','Super Admin')
 THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('completed','done') THEN RAISE EXCEPTION 'Only completed tasks can be archived'; END IF;
 INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,done_completed_at,done_completed_by,archived_at,archived_reason)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind,t.completed_at,public.current_member_id(),now(),'manual_done');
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
 INSERT INTO public.tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,now(),t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind);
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
  INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,done_completed_at,done_completed_by,archived_at,archived_reason)
  VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.task_kind,t.completed_at,NULL,now(),'done_7_days');
  DELETE FROM public.tasks WHERE id=t.id;
  moved:=moved+1;
 END LOOP;
 RETURN moved;
END $$;
REVOKE ALL ON FUNCTION public.archive_done_tasks_older_than_7_days() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.archive_done_tasks_older_than_7_days() TO service_role;


CREATE OR REPLACE FUNCTION public.get_my_profile() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
  'member',jsonb_build_object('id',m.id,'name',m.name,'email',m.email,'phone',m.phone,'company',m.company,'job_title',m.job_title,'comm_title',m.comm_title,'avatar',m.avatar,'bio',m.bio),
  'score',coalesce((SELECT total_points FROM public.get_member_scores() s WHERE s.member_id=m.id),0),
  'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'status',t.status,'deadline',t.deadline,'completed_at',t.completed_at,'resource_url',t.resource_url,'requires_delivery_link',t.requires_delivery_link,'delivery_url',t.delivery_url,'task_kind',t.task_kind,'points',t.points,'archived',t.archived) ORDER BY t.created_at DESC,t.id)
   FROM (SELECT id,title,description,status,deadline,completed_at,resource_url,requires_delivery_link,delivery_url,task_kind,points,created_at,false AS archived FROM public.tasks WHERE assignee_id=m.id
    UNION ALL SELECT a.id,a.title,a.description,a.status,a.deadline,a.completed_at,a.resource_url,a.requires_delivery_link,a.delivery_url,a.task_kind,a.points,a.created_at,true FROM public.archived_tasks a WHERE a.assignee_id=m.id AND NOT EXISTS(SELECT 1 FROM public.tasks t WHERE t.id=a.id)) t),'[]'::jsonb),
  'org_department_members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',dm.id,'department',jsonb_build_object('id',d.id,'name',d.name)) ORDER BY d.name) FROM public.org_department_members dm JOIN public.org_departments d ON d.id=dm.department_id WHERE dm.user_id=m.id AND dm.deleted_at IS NULL AND d.deleted_at IS NULL),'[]'::jsonb)
 ) FROM public.members m WHERE m.id=(SELECT public.current_member_id())
$$;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;


COMMIT;

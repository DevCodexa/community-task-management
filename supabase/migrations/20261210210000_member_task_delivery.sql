BEGIN;
-- Narrow member submission path; direct task writes remain administrator-only.
ALTER TABLE public.tasks ADD COLUMN requires_delivery_link boolean NOT NULL DEFAULT false, ADD COLUMN delivery_url text;
ALTER TABLE public.archived_tasks ADD COLUMN requires_delivery_link boolean NOT NULL DEFAULT false, ADD COLUMN delivery_url text;
ALTER TABLE public.tasks ADD CONSTRAINT task_delivery_url_valid CHECK(public.valid_task_resource_url(delivery_url));
ALTER TABLE public.archived_tasks ADD CONSTRAINT archive_delivery_url_valid CHECK(public.valid_task_resource_url(delivery_url));

-- A reopened/reassigned task must never expose a prior member's submitted URL.
CREATE FUNCTION private.clear_stale_task_delivery() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id OR
    (OLD.status::text IN ('completed','done') AND NEW.status::text IN ('backlog','started','in_progress'))
 THEN NEW.delivery_url:=NULL; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.clear_stale_task_delivery() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER clear_stale_task_delivery BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.clear_stale_task_delivery();

-- Existing guard executes after the completion timestamp trigger. Allow its derived
-- timestamp and the submitted URL only for the explicitly scoped self transition.
CREATE OR REPLACE FUNCTION public.guard_task_updates() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF public.current_member_role() IN ('Admin','Super Admin') THEN RETURN NEW; END IF;
 IF public.current_member_id() IS NULL OR OLD.assignee_id IS DISTINCT FROM public.current_member_id()
    OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
    OR NOT ((OLD.status::text='backlog' AND NEW.status::text='started' AND NEW.delivery_url IS NULL)
      OR (OLD.status::text IN ('started','in_progress') AND NEW.status::text='completed'
        AND (NOT NEW.requires_delivery_link OR NEW.delivery_url IS NOT NULL)))
    OR (to_jsonb(NEW)-'status'-'updated_at'-'completed_at'-'delivery_url') IS DISTINCT FROM
       (to_jsonb(OLD)-'status'-'updated_at'-'completed_at'-'delivery_url')
 THEN RAISE EXCEPTION 'Task transition forbidden' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_task_updates() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.transition_own_task(p_task_id uuid,p_action text,p_delivery_url text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE member_id uuid; t public.tasks%ROWTYPE; link text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 member_id:=private.session_member_id();
 IF member_id IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 -- Serializes this member's simultaneous starts. Existing database capacity
 -- and completion triggers remain authoritative.
 PERFORM 1 FROM public.members WHERE id=member_id AND is_active FOR UPDATE;
 IF NOT FOUND OR private.session_member_id() IS DISTINCT FROM member_id THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p_task_id AND assignee_id=member_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='42501'; END IF;
 link:=nullif(btrim(p_delivery_url),'');
 IF p_action='start' THEN
  IF link IS NOT NULL THEN RAISE EXCEPTION 'Unexpected delivery link' USING ERRCODE='22023'; END IF;
  IF t.status::text IN ('started','in_progress') THEN RETURN jsonb_build_object('status',t.status); END IF;
  IF t.status::text<>'backlog' THEN RAISE EXCEPTION 'Invalid start state' USING ERRCODE='22023'; END IF;
  UPDATE public.tasks SET status='started',delivery_url=NULL,updated_at=statement_timestamp() WHERE id=t.id;
  RETURN jsonb_build_object('status','started');
 ELSIF p_action='complete' THEN
  IF (t.requires_delivery_link AND link IS NULL) OR NOT public.valid_task_resource_url(link)
    THEN RAISE EXCEPTION 'Valid HTTPS delivery link required' USING ERRCODE='22023'; END IF;
  IF t.status::text='completed' AND t.delivery_url IS NOT DISTINCT FROM link THEN RETURN jsonb_build_object('status','completed'); END IF;
  IF t.status::text NOT IN ('started','in_progress') THEN RAISE EXCEPTION 'Invalid completion state' USING ERRCODE='22023'; END IF;
  UPDATE public.tasks SET status='completed',delivery_url=link,updated_at=statement_timestamp() WHERE id=t.id;
  RETURN jsonb_build_object('status','completed');
 END IF;
 RAISE EXCEPTION 'Invalid task action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION private.transition_own_task(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.transition_own_task(uuid,text,text) TO authenticated;
CREATE FUNCTION public.transition_own_task(p_task_id uuid,p_action text,p_delivery_url text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT private.transition_own_task(p_task_id,p_action,p_delivery_url)
$$;
REVOKE ALL ON FUNCTION public.transition_own_task(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.transition_own_task(uuid,text,text) TO authenticated;

-- Carry the submitted artifact through the existing atomic archive/restore and self-profile.
CREATE OR REPLACE FUNCTION public.archive_single_task(p_task_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE t public.tasks%ROWTYPE;
BEGIN
 IF (SELECT public.current_member_role()) IS NULL OR (SELECT public.current_member_role()) NOT IN ('Admin','Super Admin')
 THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=p_task_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('completed','done') THEN RAISE EXCEPTION 'Only completed tasks can be archived'; END IF;
 INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,done_completed_at,done_completed_by,archived_at,archived_reason)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.completed_at,public.current_member_id(),now(),'manual_done');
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
 INSERT INTO public.tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url)
 VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,now(),t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url);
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
  INSERT INTO public.archived_tasks(id,title,description,deadline,image_url,points,assignee_id,status,created_at,updated_at,completed_at,resource_url,requires_delivery_link,delivery_url,done_completed_at,done_completed_by,archived_at,archived_reason)
  VALUES(t.id,t.title,t.description,t.deadline,t.image_url,t.points,t.assignee_id,t.status,t.created_at,t.updated_at,t.completed_at,t.resource_url,t.requires_delivery_link,t.delivery_url,t.completed_at,NULL,now(),'done_7_days');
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
  'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'status',t.status,'deadline',t.deadline,'completed_at',t.completed_at,'resource_url',t.resource_url,'requires_delivery_link',t.requires_delivery_link,'delivery_url',t.delivery_url,'points',t.points,'archived',t.archived) ORDER BY t.created_at DESC,t.id)
   FROM (SELECT id,title,description,status,deadline,completed_at,resource_url,requires_delivery_link,delivery_url,points,created_at,false AS archived FROM public.tasks WHERE assignee_id=m.id
    UNION ALL SELECT a.id,a.title,a.description,a.status,a.deadline,a.completed_at,a.resource_url,a.requires_delivery_link,a.delivery_url,a.points,a.created_at,true FROM public.archived_tasks a WHERE a.assignee_id=m.id AND NOT EXISTS(SELECT 1 FROM public.tasks t WHERE t.id=a.id)) t),'[]'::jsonb),
  'org_department_members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',dm.id,'department',jsonb_build_object('id',d.id,'name',d.name)) ORDER BY d.name) FROM public.org_department_members dm JOIN public.org_departments d ON d.id=dm.department_id WHERE dm.user_id=m.id AND dm.deleted_at IS NULL AND d.deleted_at IS NULL),'[]'::jsonb)
 ) FROM public.members m WHERE m.id=(SELECT public.current_member_id())
$$;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

COMMIT;

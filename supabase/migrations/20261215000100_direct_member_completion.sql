BEGIN;
CREATE OR REPLACE FUNCTION public.guard_task_updates() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF public.current_member_role() IN ('Admin','Super Admin') THEN RETURN NEW; END IF;
 IF public.current_member_id() IS NULL OR OLD.assignee_id IS DISTINCT FROM public.current_member_id()
    OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
    OR NOT ((OLD.status::text='backlog' AND NEW.status::text='started' AND NEW.delivery_url IS NULL)
      OR (OLD.status::text IN ('backlog','started','in_progress') AND NEW.status::text='completed'))
    OR (to_jsonb(NEW)-'status'-'updated_at'-'completed_at'-'delivery_url') IS DISTINCT FROM
       (to_jsonb(OLD)-'status'-'updated_at'-'completed_at'-'delivery_url')
 THEN RAISE EXCEPTION 'Task transition forbidden' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_task_updates() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.transition_own_task(p_task_id uuid,p_action text,p_delivery_url text DEFAULT NULL)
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
  IF NOT public.valid_task_resource_url(link)
    THEN RAISE EXCEPTION 'Valid HTTPS delivery link required' USING ERRCODE='22023'; END IF;
  IF t.status::text='completed' AND t.delivery_url IS NOT DISTINCT FROM link THEN RETURN jsonb_build_object('status','completed'); END IF;
  IF t.status::text NOT IN ('backlog','started','in_progress') THEN RAISE EXCEPTION 'Invalid completion state' USING ERRCODE='22023'; END IF;
  UPDATE public.tasks SET status='completed',delivery_url=link,updated_at=statement_timestamp() WHERE id=t.id;
  RETURN jsonb_build_object('status','completed');
 END IF;
 RAISE EXCEPTION 'Invalid task action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION private.transition_own_task(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.transition_own_task(uuid,text,text) TO authenticated;

COMMIT;

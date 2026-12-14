BEGIN;
CREATE TABLE private.task_comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL,
 author_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
 author_name text NOT NULL,
 body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
 contributor_names text[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_comments_task_idx ON private.task_comments(task_id,created_at,id);
ALTER TABLE private.task_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.task_comments FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.task_comment_context(p_task uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; owner uuid; rows jsonb; candidates jsonb;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=p_task;
 IF NOT FOUND THEN SELECT assignee_id INTO owner FROM public.archived_tasks WHERE id=p_task; IF NOT FOUND THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='42501'; END IF; END IF;
 IF owner IS DISTINCT FROM me AND coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.created_at,c.id),'[]'::jsonb) INTO rows FROM (SELECT id,author_name,body,contributor_names,created_at FROM private.task_comments WHERE task_id=p_task ORDER BY created_at DESC,id DESC LIMIT 100) c;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name,id),'[]'::jsonb) INTO candidates FROM public.members WHERE is_active AND id IS DISTINCT FROM owner;
 RETURN jsonb_build_object('comments',rows,'candidates',candidates);
END $$;
CREATE FUNCTION private.add_task_comment(p_task uuid,p_body text,p_members uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; owner uuid; author text; names text[];
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=p_task FOR UPDATE;
 IF NOT FOUND THEN SELECT assignee_id INTO owner FROM public.archived_tasks WHERE id=p_task FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='42501'; END IF; END IF;
 IF owner IS DISTINCT FROM me AND coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_body IS NULL OR char_length(btrim(p_body)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Invalid comment' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT FROM unnest(coalesce(p_members,'{}'::uuid[])) x(id) WHERE x.id IS NULL OR x.id IS NOT DISTINCT FROM owner OR NOT EXISTS(SELECT FROM public.members m WHERE m.id=x.id AND m.is_active)) THEN RAISE EXCEPTION 'Invalid contributor' USING ERRCODE='22023'; END IF;
 SELECT name INTO author FROM public.members WHERE id=me AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(m.name ORDER BY m.name,m.id),'{}'::text[]) INTO names FROM public.members m WHERE m.id=ANY(coalesce(p_members,'{}'::uuid[]));
 INSERT INTO private.task_comments(task_id,author_id,author_name,body,contributor_names) VALUES(p_task,me,author,btrim(p_body),names);
 INSERT INTO private.task_contributors(task_id,member_id) SELECT DISTINCT p_task,x.id FROM unnest(coalesce(p_members,'{}'::uuid[])) x(id) ON CONFLICT DO NOTHING;
 RETURN private.task_comment_context(p_task);
END $$;
CREATE FUNCTION private.cleanup_task_comments() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.tasks WHERE id=OLD.id) AND NOT EXISTS(SELECT FROM public.archived_tasks WHERE id=OLD.id) THEN DELETE FROM private.task_comments WHERE task_id=OLD.id; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER cleanup_active_comments AFTER DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_comments();
CREATE TRIGGER cleanup_archive_comments AFTER DELETE ON public.archived_tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_comments();
REVOKE ALL ON FUNCTION private.cleanup_task_comments() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.task_comment_context(uuid),private.add_task_comment(uuid,text,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.task_comment_context(uuid),private.add_task_comment(uuid,text,uuid[]) TO authenticated;
CREATE FUNCTION public.get_task_comments(p_task uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.task_comment_context(p_task) $$;
CREATE FUNCTION public.add_task_comment(p_task uuid,p_body text,p_members uuid[]) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.add_task_comment(p_task,p_body,p_members) $$;
REVOKE ALL ON FUNCTION public.get_task_comments(uuid),public.add_task_comment(uuid,text,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_task_comments(uuid),public.add_task_comment(uuid,text,uuid[]) TO authenticated;
COMMIT;

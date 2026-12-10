BEGIN;
CREATE TABLE private.task_contributors(
 task_id uuid NOT NULL, member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
 added_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(task_id,member_id)
);
ALTER TABLE private.task_contributors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.task_contributors FROM PUBLIC,anon,authenticated;
CREATE INDEX task_contributors_member_idx ON private.task_contributors(member_id);
CREATE TABLE private.task_contributor_invites(
 token_hash text PRIMARY KEY, task_id uuid NOT NULL, owner_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
ALTER TABLE private.task_contributor_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.task_contributor_invites FROM PUBLIC,anon,authenticated;
CREATE INDEX task_contributor_invites_task_idx ON private.task_contributor_invites(task_id);
CREATE FUNCTION private.contributor_context(p_task uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; owner uuid; allowed boolean; list jsonb; candidates jsonb;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RETURN NULL; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=p_task;
 IF NOT FOUND THEN RETURN NULL; END IF;
 allowed:=coalesce(private.session_member_role(),'') IN ('Admin','Super Admin') OR owner IS NOT DISTINCT FROM me;
 IF NOT allowed AND NOT EXISTS(SELECT FROM private.task_contributors WHERE task_id=p_task AND member_id=me) THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'avatar',m.avatar) ORDER BY m.name),'[]'::jsonb) INTO list
 FROM private.task_contributors c JOIN public.members m ON m.id=c.member_id AND m.is_active WHERE c.task_id=p_task AND m.id IS DISTINCT FROM owner;
 IF allowed THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) ORDER BY m.name),'[]'::jsonb) INTO candidates
  FROM public.members m WHERE m.is_active AND m.id IS DISTINCT FROM owner AND NOT EXISTS(SELECT FROM private.task_contributors c WHERE c.task_id=p_task AND c.member_id=m.id);
 ELSE candidates:='[]'::jsonb; END IF;
 RETURN jsonb_build_object('members',list,'candidates',candidates,'can_manage',allowed,'me',me);
END $$;
CREATE FUNCTION private.change_task_contributor(p_task uuid,p_member uuid,p_add boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; owner uuid; manager boolean;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=p_task FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='42501'; END IF;
 manager:=coalesce(private.session_member_role(),'') IN ('Admin','Super Admin') OR owner IS NOT DISTINCT FROM me;
 IF p_add THEN
   IF NOT manager OR p_member IS NULL OR p_member IS NOT DISTINCT FROM owner OR NOT EXISTS(SELECT FROM public.members WHERE id=p_member AND is_active)
   THEN RAISE EXCEPTION 'Cannot add contributor' USING ERRCODE='42501'; END IF;
   INSERT INTO private.task_contributors(task_id,member_id) VALUES(p_task,p_member) ON CONFLICT DO NOTHING;
 ELSE
   IF NOT manager AND (p_member IS DISTINCT FROM me OR NOT EXISTS(SELECT FROM private.task_contributors WHERE task_id=p_task AND member_id=me))
   THEN RAISE EXCEPTION 'Cannot remove contributor' USING ERRCODE='42501'; END IF;
   DELETE FROM private.task_contributors WHERE task_id=p_task AND member_id=p_member;
 END IF;
 RETURN private.contributor_context(p_task);
END $$;
CREATE FUNCTION private.create_contributor_invite(p_task uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; owner uuid; token text;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=p_task FOR UPDATE;
 IF NOT FOUND OR owner IS NULL OR (owner IS DISTINCT FROM me AND coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin')) THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='42501'; END IF;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 DELETE FROM private.task_contributor_invites WHERE expires_at<=clock_timestamp();
 INSERT INTO private.task_contributor_invites VALUES(encode(sha256(convert_to(token,'UTF8')),'hex'),p_task,owner,clock_timestamp()+interval '24 hours');
 RETURN token;
END $$;
CREATE FUNCTION private.join_contributor_invite(p_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE me uuid; invite private.task_contributor_invites%ROWTYPE; owner uuid; hash text;
BEGIN
 me:=private.session_member_id();
 IF auth.uid() IS NULL OR me IS NULL OR p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invite' USING ERRCODE='42501'; END IF;
 hash:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 SELECT * INTO invite FROM private.task_contributor_invites WHERE token_hash=hash;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid invite' USING ERRCODE='42501'; END IF;
 SELECT assignee_id INTO owner FROM public.tasks WHERE id=invite.task_id FOR UPDATE;
 IF NOT FOUND OR owner IS DISTINCT FROM invite.owner_id OR owner IS NOT DISTINCT FROM me THEN RAISE EXCEPTION 'Invalid invite' USING ERRCODE='42501'; END IF;
 DELETE FROM private.task_contributor_invites WHERE token_hash=hash AND expires_at>clock_timestamp() RETURNING * INTO invite;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid invite' USING ERRCODE='42501'; END IF;
 INSERT INTO private.task_contributors(task_id,member_id) VALUES(invite.task_id,me) ON CONFLICT DO NOTHING;
 RETURN invite.task_id;
END $$;
CREATE FUNCTION private.my_contributed_tasks() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'status',t.status,'deadline',t.deadline) ORDER BY t.title),'[]'::jsonb)
 FROM private.task_contributors c JOIN public.tasks t ON t.id=c.task_id
 WHERE auth.uid() IS NOT NULL AND c.member_id=private.session_member_id() AND t.assignee_id IS DISTINCT FROM c.member_id
$$;
CREATE FUNCTION private.task_contributor_badges(p_ids uuid[]) RETURNS TABLE(task_id uuid,member_id uuid,name text,avatar text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(private.session_member_role(),'') NOT IN ('Admin','Super Admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(p_ids),0)>100 THEN RAISE EXCEPTION 'Too many task IDs' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT c.task_id,m.id,m.name,m.avatar FROM private.task_contributors c JOIN public.members m ON m.id=c.member_id AND m.is_active JOIN public.tasks t ON t.id=c.task_id WHERE c.task_id=ANY(p_ids) AND m.id IS DISTINCT FROM t.assignee_id;
END $$;
CREATE FUNCTION private.cleanup_task_contributors() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN
   DELETE FROM private.task_contributor_invites WHERE task_id=NEW.id;
   DELETE FROM private.task_contributors WHERE task_id=NEW.id AND member_id=NEW.assignee_id;
  END IF;
  RETURN NEW;
 END IF;
 DELETE FROM private.task_contributor_invites WHERE task_id=OLD.id;
 IF NOT EXISTS(SELECT FROM public.tasks WHERE id=OLD.id) AND NOT EXISTS(SELECT FROM public.archived_tasks WHERE id=OLD.id) THEN DELETE FROM private.task_contributors WHERE task_id=OLD.id; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER task_contributors_reassignment AFTER UPDATE OF assignee_id ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_contributors();
CREATE TRIGGER task_contributors_delete AFTER DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_contributors();
CREATE TRIGGER task_contributors_archive_delete AFTER DELETE ON public.archived_tasks FOR EACH ROW EXECUTE FUNCTION private.cleanup_task_contributors();
REVOKE ALL ON FUNCTION private.cleanup_task_contributors() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.contributor_context(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.contributor_context(uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.change_task_contributor(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.change_task_contributor(uuid,uuid,boolean) TO authenticated;
REVOKE ALL ON FUNCTION private.create_contributor_invite(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.create_contributor_invite(uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.join_contributor_invite(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.join_contributor_invite(text) TO authenticated;
REVOKE ALL ON FUNCTION private.my_contributed_tasks() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.my_contributed_tasks() TO authenticated;
REVOKE ALL ON FUNCTION private.task_contributor_badges(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.task_contributor_badges(uuid[]) TO authenticated;
CREATE FUNCTION public.get_task_contributors(p_task uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.contributor_context(p_task) $$;
CREATE FUNCTION public.change_task_contributor(p_task uuid,p_member uuid,p_add boolean) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.change_task_contributor(p_task,p_member,p_add) $$;
CREATE FUNCTION public.create_contributor_invite(p_task uuid) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.create_contributor_invite(p_task) $$;
CREATE FUNCTION public.join_contributor_invite(p_token text) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.join_contributor_invite(p_token) $$;
CREATE FUNCTION public.my_contributed_tasks() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.my_contributed_tasks() $$;
CREATE FUNCTION public.task_contributor_badges(p_ids uuid[]) RETURNS TABLE(task_id uuid,member_id uuid,name text,avatar text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT * FROM private.task_contributor_badges(p_ids) $$;
REVOKE ALL ON FUNCTION public.get_task_contributors(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_task_contributors(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.change_task_contributor(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.change_task_contributor(uuid,uuid,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.create_contributor_invite(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_contributor_invite(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.join_contributor_invite(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.join_contributor_invite(text) TO authenticated;
REVOKE ALL ON FUNCTION public.my_contributed_tasks() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_contributed_tasks() TO authenticated;
REVOKE ALL ON FUNCTION public.task_contributor_badges(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.task_contributor_badges(uuid[]) TO authenticated;
COMMIT;

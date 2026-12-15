BEGIN;
-- Only the assigned active member or the affected member receives these notices.
CREATE FUNCTION private.emit_member_notice(p_member uuid,p_type public.notification_type_enum,p_title text,p_message text,p_entity uuid,p_related text,p_key text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO public.notifications(title,message,type,related_id,related_type,user_id,dedupe_key)
 SELECT p_title,p_message,p_type,p_entity,p_related,m.id,p_key FROM public.members m WHERE m.id=p_member AND m.is_active
 ON CONFLICT DO NOTHING
$$;
REVOKE ALL ON FUNCTION private.emit_member_notice(uuid,public.notification_type_enum,text,text,uuid,text,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.notify_task_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.assignee_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id) THEN
  PERFORM private.emit_member_notice(NEW.assignee_id,'task_assigned','Görev Atandı',format('"%s" görevine atandınız.',NEW.title),NEW.id,'task');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.notify_task_assignment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notify_task_assignment AFTER INSERT OR UPDATE OF assignee_id ON public.tasks FOR EACH ROW EXECUTE FUNCTION private.notify_task_assignment();
CREATE FUNCTION private.notify_member_profile_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF (NEW.name,NEW.job_title,NEW.company,NEW.comm_title,NEW.is_active) IS DISTINCT FROM (OLD.name,OLD.job_title,OLD.company,OLD.comm_title,OLD.is_active) THEN
  PERFORM private.emit_member_notice(NEW.id,'member_updated','Üye Güncellendi','Profil bilgileriniz güncellendi.',NEW.id,'member');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.notify_member_profile_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notify_member_profile_change AFTER UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION private.notify_member_profile_change();
CREATE FUNCTION private.notify_org_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.deleted_at IS NULL AND NEW.user_id=OLD.user_id THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='org_area_members' THEN
  PERFORM private.emit_member_notice(NEW.user_id,'area_assigned','Alana Eklendiniz','Yeni bir çalışma alanına eklendiniz.',NEW.area_id,'area');
 ELSE
  PERFORM private.emit_member_notice(NEW.user_id,'department_assigned','Bölüme Eklendiniz','Yeni bir bölüme eklendiniz.',NEW.department_id,'department');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.notify_org_assignment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER notify_area_assignment AFTER INSERT OR UPDATE OF deleted_at,user_id ON public.org_area_members FOR EACH ROW EXECUTE FUNCTION private.notify_org_assignment();
CREATE TRIGGER notify_department_assignment AFTER INSERT OR UPDATE OF deleted_at,user_id ON public.org_department_members FOR EACH ROW EXECUTE FUNCTION private.notify_org_assignment();
CREATE FUNCTION private.stage_due_in_app_notices() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t record; kind public.notification_type_enum; label text; today date:=(statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date; m record;
BEGIN
 FOR t IN SELECT id,title,assignee_id,deadline FROM public.tasks WHERE status::text IN ('backlog','started','in_progress') AND assignee_id IS NOT NULL AND deadline IS NOT NULL AND deadline<=statement_timestamp()+interval '24 hours' LOOP
  IF t.deadline<=statement_timestamp() THEN kind:='task_overdue';label:='Görev Zamanı Geçti'; ELSE kind:='task_due';label:='Yaklaşan Görev'; END IF;
  PERFORM private.emit_member_notice(t.assignee_id,kind,label,format('"%s" — %s',t.title,label),t.id,'task',kind::text||':'||t.id||':'||t.assignee_id||':'||extract(epoch FROM t.deadline)::text);
 END LOOP;
 FOR m IN SELECT id,name FROM public.members WHERE is_active AND birth_day=extract(day FROM today+1) AND birth_month=extract(month FROM today+1) LOOP
  PERFORM private.emit_member_notice(m.id,'birthday_upcoming','Yaklaşan Doğum Günü','Yarın doğum gününüz.',m.id,'member','birthday_upcoming:'||m.id||':'||(today+1)::text);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION private.stage_due_in_app_notices() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.stage_due_in_app_notices() RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.stage_due_in_app_notices() $$;
REVOKE ALL ON FUNCTION public.stage_due_in_app_notices() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.stage_due_in_app_notices(),public.stage_due_in_app_notices() TO service_role;
COMMIT;

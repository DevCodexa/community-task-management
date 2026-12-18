BEGIN;
-- Only a transition from an active state into completion creates a notice.
-- completed and done represent the same logical completed state.
CREATE OR REPLACE FUNCTION public.notify_task_completed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.status::text IN ('backlog','started','in_progress')
    AND NEW.status::text IN ('completed','done') AND NEW.completed_at IS NOT NULL THEN
  INSERT INTO public.notifications(title,message,type,related_id,related_type,user_id,actor_id,actor_name,dedupe_key)
  SELECT 'Görev Tamamlandı',format('Görev tamamlandı: %s',NEW.title),'task_completed',NEW.id,'task',
   m.id,NEW.assignee_id,NULL,'task_completed:'||NEW.id::text||':'||m.id::text||':completed'
  FROM public.members m WHERE m.is_active
  AND NOT EXISTS(SELECT 1 FROM public.notifications n WHERE n.related_id=NEW.id AND n.related_type='task'
      AND n.user_id=m.id AND n.type='task_completed')
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_task_completed() FROM PUBLIC,anon,authenticated;
COMMIT;

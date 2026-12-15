BEGIN;
CREATE TABLE public.partnerships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category text NOT NULL CHECK(category IN ('university','community','person')),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 university text NOT NULL DEFAULT '', target_year text NOT NULL DEFAULT '', contact_person text NOT NULL DEFAULT '', expertise text NOT NULL DEFAULT '',
 city text NOT NULL DEFAULT '', scope text NOT NULL DEFAULT '', proposal text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
 contact_channel text NOT NULL DEFAULT '', source_url text NOT NULL DEFAULT '' CHECK(source_url='' OR source_url ~ '^https://[^[:space:]@]+$'),
 verification_note text NOT NULL DEFAULT '', priority text NOT NULL DEFAULT 'medium' CHECK(priority IN ('high','medium','low')),
 accessibility text NOT NULL DEFAULT 'medium' CHECK(accessibility IN ('easy','medium','hard')),
 status text NOT NULL DEFAULT 'not_contacted' CHECK(status IN ('not_contacted','waiting','scheduled','contacted','partner','declined')),
 responsible_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
 first_contact date, next_contact date, next_step text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '',
 created_by uuid REFERENCES public.members(id) ON DELETE SET NULL,
 created_by_name text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partnerships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.partnerships FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.partnerships TO authenticated;
CREATE FUNCTION private.guard_partnership() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 -- Referential cleanup is allowed only after the referenced member is gone.
 IF TG_OP='UPDATE' AND pg_trigger_depth()>1 AND (
   (OLD.created_by IS NOT NULL AND NEW.created_by IS NULL AND NOT EXISTS(SELECT 1 FROM public.members WHERE id=OLD.created_by)) OR
   (OLD.responsible_id IS NOT NULL AND NEW.responsible_id IS NULL AND NOT EXISTS(SELECT 1 FROM public.members WHERE id=OLD.responsible_id))
 ) THEN
  NEW.created_by_name:=OLD.created_by_name; NEW.created_at:=OLD.created_at; NEW.updated_at:=statement_timestamp(); RETURN NEW;
 END IF;
 actor:=private.session_member_id();
 IF actor IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 IF NEW.responsible_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.members WHERE id=NEW.responsible_id AND is_active) THEN RAISE EXCEPTION 'Active responsible member required' USING ERRCODE='22023'; END IF;
 IF TG_OP='INSERT' THEN
  NEW.created_by:=actor; SELECT name INTO NEW.created_by_name FROM public.members WHERE id=actor;
  NEW.created_at:=statement_timestamp();
 ELSE
  NEW.created_by:=OLD.created_by; NEW.created_by_name:=OLD.created_by_name; NEW.created_at:=OLD.created_at;
 END IF;
 NEW.updated_at:=statement_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_partnership() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_partnership BEFORE INSERT OR UPDATE ON public.partnerships FOR EACH ROW EXECUTE FUNCTION private.guard_partnership();
CREATE POLICY partnership_read ON public.partnerships FOR SELECT TO authenticated USING(public.current_member_id() IS NOT NULL);
CREATE POLICY partnership_insert ON public.partnerships FOR INSERT TO authenticated WITH CHECK(created_by=public.current_member_id());
CREATE POLICY partnership_update ON public.partnerships FOR UPDATE TO authenticated USING(public.current_member_id() IS NOT NULL AND (created_by=public.current_member_id() OR public.current_member_role() IN ('Admin','Super Admin'))) WITH CHECK(public.current_member_id() IS NOT NULL AND (created_by=public.current_member_id() OR public.current_member_role() IN ('Admin','Super Admin')));
CREATE POLICY partnership_delete ON public.partnerships FOR DELETE TO authenticated USING(public.current_member_id() IS NOT NULL AND (created_by=public.current_member_id() OR public.current_member_role() IN ('Admin','Super Admin')));
CREATE FUNCTION private.partnership_responsibles() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN private.session_member_id() IS NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM public.members WHERE is_active),'[]'::jsonb) END
$$;
REVOKE ALL ON FUNCTION private.partnership_responsibles() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.partnership_responsibles() TO authenticated;
CREATE FUNCTION public.partnership_responsibles() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT private.partnership_responsibles() $$;
REVOKE ALL ON FUNCTION public.partnership_responsibles() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.partnership_responsibles() TO authenticated;
COMMIT;

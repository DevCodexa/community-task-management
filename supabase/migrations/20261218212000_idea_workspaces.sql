BEGIN;
CREATE TABLE public.ideas(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('product','community','social')),
 category text NOT NULL CHECK(char_length(btrim(category)) BETWEEN 1 AND 150),
 subject text NOT NULL CHECK(char_length(btrim(subject)) BETWEEN 1 AND 200),
 idea text NOT NULL CHECK(char_length(btrim(idea)) BETWEEN 1 AND 4000),
 benefit text NOT NULL CHECK(char_length(btrim(benefit)) BETWEEN 1 AND 4000),
 reference text NOT NULL DEFAULT '' CHECK(char_length(reference)<=2000),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','review','waiting','approved','rejected','implementing','completed')),
 decision text NOT NULL DEFAULT '' CHECK(char_length(decision)<=4000),
 responsible_id uuid, target text NOT NULL DEFAULT '' CHECK(char_length(target)<=200), target_date date, review_date date,
 created_by uuid NOT NULL, created_by_name text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 decided_by uuid, decided_by_name text, decided_at timestamptz,
 CHECK(kind<>'product' OR review_date IS NULL)
);
CREATE INDEX ideas_kind_created_idx ON public.ideas(kind,created_at DESC,id);
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ideas FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ideas TO authenticated;
CREATE FUNCTION private.guard_idea() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=private.session_member_id(); manager boolean:=coalesce(private.session_member_role() IN ('Admin','Super Admin'),false); actor_name text;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 SELECT name INTO actor_name FROM public.members WHERE id=actor AND is_active;
 IF TG_OP='INSERT' THEN
  NEW.created_by:=actor; NEW.created_by_name:=actor_name; NEW.created_at:=statement_timestamp();
  NEW.status:='new'; NEW.decision:=''; NEW.responsible_id:=NULL; NEW.review_date:=NULL;
  NEW.decided_by:=NULL;NEW.decided_by_name:=NULL;NEW.decided_at:=NULL;
 ELSE
  NEW.id:=OLD.id;NEW.kind:=OLD.kind;NEW.created_by:=OLD.created_by;NEW.created_by_name:=OLD.created_by_name;NEW.created_at:=OLD.created_at;
  NEW.decided_by:=OLD.decided_by;NEW.decided_by_name:=OLD.decided_by_name;NEW.decided_at:=OLD.decided_at;
  IF NOT manager AND (NEW.status,NEW.decision,NEW.responsible_id,NEW.review_date) IS DISTINCT FROM (OLD.status,OLD.decision,OLD.responsible_id,OLD.review_date) THEN
   RAISE EXCEPTION 'Administrator evaluation required' USING ERRCODE='42501';
  END IF;
  IF NEW.responsible_id IS DISTINCT FROM OLD.responsible_id AND NEW.responsible_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.members WHERE id=NEW.responsible_id AND is_active) THEN
   RAISE EXCEPTION 'Active responsible member required' USING ERRCODE='22023';
  END IF;
  IF (NEW.status,NEW.decision,NEW.responsible_id,NEW.review_date) IS DISTINCT FROM (OLD.status,OLD.decision,OLD.responsible_id,OLD.review_date) THEN
   NEW.decided_by:=actor;NEW.decided_by_name:=actor_name;NEW.decided_at:=statement_timestamp();
  END IF;
 END IF;
 NEW.updated_at:=statement_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_idea() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_idea BEFORE INSERT OR UPDATE ON public.ideas FOR EACH ROW EXECUTE FUNCTION private.guard_idea();
CREATE POLICY ideas_read ON public.ideas FOR SELECT TO authenticated USING((SELECT public.current_member_id()) IS NOT NULL);
CREATE POLICY ideas_insert ON public.ideas FOR INSERT TO authenticated WITH CHECK(created_by=(SELECT public.current_member_id()));
CREATE POLICY ideas_update ON public.ideas FOR UPDATE TO authenticated USING((SELECT public.current_member_id()) IS NOT NULL AND (created_by=(SELECT public.current_member_id()) OR (SELECT public.current_member_role()) IN ('Admin','Super Admin'))) WITH CHECK((SELECT public.current_member_id()) IS NOT NULL AND (created_by=(SELECT public.current_member_id()) OR (SELECT public.current_member_role()) IN ('Admin','Super Admin')));
CREATE POLICY ideas_delete ON public.ideas FOR DELETE TO authenticated USING((SELECT public.current_member_id()) IS NOT NULL AND (created_by=(SELECT public.current_member_id()) OR (SELECT public.current_member_role()) IN ('Admin','Super Admin')));
COMMIT;

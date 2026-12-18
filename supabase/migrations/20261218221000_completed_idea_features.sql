BEGIN;
ALTER TABLE public.ideas DROP CONSTRAINT ideas_priority_check;
ALTER TABLE public.ideas ADD CONSTRAINT ideas_priority_check CHECK(priority IN ('unspecified','low','normal','high','urgent'));
-- Existing priorities and legacy urgent entries remain unchanged.
CREATE OR REPLACE FUNCTION private.guard_idea() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=private.session_member_id(); manager boolean:=coalesce(private.session_member_role() IN ('Admin','Super Admin'),false); actor_name text;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Active member required' USING ERRCODE='42501'; END IF;
 SELECT name INTO actor_name FROM public.members WHERE id=actor AND is_active;
 IF TG_OP='INSERT' THEN
  NEW.created_by:=actor; NEW.created_by_name:=actor_name; NEW.created_at:=statement_timestamp();
  NEW.decision:=''; NEW.review_date:=NULL;
  NEW.decided_by:=NULL;NEW.decided_by_name:=NULL;NEW.decided_at:=NULL;
  IF NOT manager THEN
   NEW.status:='new';NEW.responsible_id:=NULL;
  ELSE
   IF NEW.responsible_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.members WHERE id=NEW.responsible_id AND is_active) THEN
    RAISE EXCEPTION 'Active responsible member required' USING ERRCODE='22023';
   END IF;
   IF NEW.status<>'new' OR NEW.responsible_id IS NOT NULL THEN
    NEW.decided_by:=actor;NEW.decided_by_name:=actor_name;NEW.decided_at:=statement_timestamp();
   END IF;
  END IF;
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

CREATE FUNCTION private.complete_linked_product_idea() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.kind='product' AND NEW.status='completed' AND NEW.catalog_scope='product' AND NEW.catalog_id IS NOT NULL
 AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status OR OLD.catalog_id IS DISTINCT FROM NEW.catalog_id OR OLD.catalog_scope IS DISTINCT FROM NEW.catalog_scope)
 AND coalesce(private.session_member_role(),'') IN ('Admin','Super Admin') THEN
 INSERT INTO public.idea_catalog(kind,name,description,parent_id,source_idea_id)
 VALUES('feature',NEW.subject,NEW.idea,NEW.catalog_id,NEW.id)
 ON CONFLICT(source_idea_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.complete_linked_product_idea() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER complete_linked_product_idea AFTER INSERT OR UPDATE OF status,catalog_scope,catalog_id ON public.ideas FOR EACH ROW EXECUTE FUNCTION private.complete_linked_product_idea();
CREATE FUNCTION private.guard_converted_idea_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF (NEW.catalog_scope,NEW.catalog_id) IS DISTINCT FROM (OLD.catalog_scope,OLD.catalog_id)
 AND EXISTS(SELECT 1 FROM public.idea_catalog WHERE source_idea_id=OLD.id) THEN
 RAISE EXCEPTION 'Converted idea target cannot change' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_converted_idea_link() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guard_converted_idea_link BEFORE UPDATE OF catalog_scope,catalog_id ON public.ideas FOR EACH ROW EXECUTE FUNCTION private.guard_converted_idea_link();
-- Only existing, explicitly completed product-linked ideas; never duplicate or replace prior conversions.
INSERT INTO public.idea_catalog(kind,name,description,parent_id,source_idea_id)
 SELECT 'feature',i.subject,i.idea,i.catalog_id,i.id FROM public.ideas i JOIN public.idea_catalog c ON c.id=i.catalog_id AND c.kind='product'
 WHERE i.kind='product' AND i.status='completed' AND i.catalog_scope='product'
 ON CONFLICT(source_idea_id) DO NOTHING;
COMMIT;

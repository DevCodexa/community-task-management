BEGIN;
ALTER TABLE public.ideas DROP CONSTRAINT ideas_priority_check;
ALTER TABLE public.ideas ADD CONSTRAINT ideas_priority_check CHECK(priority IN ('unspecified','low','normal','high','urgent'));
-- Existing priorities and legacy urgent entries remain unchanged.
CREATE FUNCTION private.complete_linked_product_idea() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.kind='product' AND NEW.status='completed' AND NEW.catalog_scope='product' AND NEW.catalog_id IS NOT NULL
 AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.catalog_id IS DISTINCT FROM NEW.catalog_id OR OLD.catalog_scope IS DISTINCT FROM NEW.catalog_scope)
 AND coalesce(private.session_member_role(),'') IN ('Admin','Super Admin') THEN
 INSERT INTO public.idea_catalog(kind,name,description,parent_id,source_idea_id)
 VALUES('feature',NEW.subject,NEW.idea,NEW.catalog_id,NEW.id)
 ON CONFLICT(source_idea_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.complete_linked_product_idea() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER complete_linked_product_idea AFTER UPDATE OF status,catalog_scope,catalog_id ON public.ideas FOR EACH ROW EXECUTE FUNCTION private.complete_linked_product_idea();
-- Only existing, explicitly completed product-linked ideas; never duplicate or replace prior conversions.
INSERT INTO public.idea_catalog(kind,name,description,parent_id,source_idea_id)
 SELECT 'feature',i.subject,i.idea,i.catalog_id,i.id FROM public.ideas i JOIN public.idea_catalog c ON c.id=i.catalog_id AND c.kind='product'
 WHERE i.kind='product' AND i.status='completed' AND i.catalog_scope='product'
 ON CONFLICT(source_idea_id) DO NOTHING;
COMMIT;

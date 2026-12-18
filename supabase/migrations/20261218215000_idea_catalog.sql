BEGIN;
CREATE TABLE public.idea_catalog(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('product','academy','feature')),
 name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 1 AND 200),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=4000),
 parent_id uuid REFERENCES public.idea_catalog(id) ON DELETE RESTRICT,
 source_idea_id uuid UNIQUE REFERENCES public.ideas(id) ON DELETE RESTRICT,
 CHECK((kind='feature')=(parent_id IS NOT NULL))
);
INSERT INTO public.idea_catalog(kind,name,description) VALUES
 ('product','FIRST','Deneyim · Açık kaynak projeleri ve görünür katkı'),
 ('product','STEP','Kazanç · Doğrulanmış öğrenciler için ücretli iş/proje fırsatları'),
 ('product','INTO','Kariyer · Mentorluk ve kariyer gelişimi'),
 ('product','PATH','Yarışma · Teknoloji yarışmaları ve challenge’lar');
ALTER TABLE public.idea_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.idea_catalog FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.idea_catalog TO authenticated;
CREATE POLICY idea_catalog_read ON public.idea_catalog FOR SELECT TO authenticated USING(public.current_member_id() IS NOT NULL);
CREATE POLICY idea_catalog_admin ON public.idea_catalog FOR ALL TO authenticated USING(public.current_member_role() IN ('Admin','Super Admin')) WITH CHECK(public.current_member_role() IN ('Admin','Super Admin'));
ALTER TABLE public.ideas ADD COLUMN catalog_scope text NOT NULL DEFAULT 'independent' CHECK(catalog_scope IN ('independent','product','academy'));
ALTER TABLE public.ideas ADD COLUMN catalog_id uuid REFERENCES public.idea_catalog(id) ON DELETE RESTRICT;
ALTER TABLE public.ideas ADD CHECK(kind='product' OR (catalog_scope='independent' AND catalog_id IS NULL));
ALTER TABLE public.ideas ADD CHECK(catalog_scope<>'independent' OR catalog_id IS NULL);
CREATE FUNCTION private.guard_idea_catalog() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.kind,NEW.parent_id,NEW.source_idea_id) IS DISTINCT FROM (OLD.kind,OLD.parent_id,OLD.source_idea_id) THEN RAISE EXCEPTION 'Catalog identity cannot change';END IF;
 IF NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.idea_catalog WHERE id=NEW.parent_id AND kind='product') THEN RAISE EXCEPTION 'Product parent required';END IF;
 IF TG_OP='INSERT' AND NEW.source_idea_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.ideas WHERE id=NEW.source_idea_id AND kind='product' AND status='completed') THEN RAISE EXCEPTION 'Completed product-unit idea required';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_idea_catalog() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_idea_catalog BEFORE INSERT OR UPDATE ON public.idea_catalog FOR EACH ROW EXECUTE FUNCTION private.guard_idea_catalog();
CREATE FUNCTION private.guard_idea_catalog_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.catalog_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.idea_catalog WHERE id=NEW.catalog_id AND kind=NEW.catalog_scope) THEN RAISE EXCEPTION 'Catalog target mismatch';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_idea_catalog_link() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_idea_catalog_link BEFORE INSERT OR UPDATE ON public.ideas FOR EACH ROW EXECUTE FUNCTION private.guard_idea_catalog_link();
COMMIT;

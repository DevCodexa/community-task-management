BEGIN;

ALTER TABLE public.idea_catalog DROP CONSTRAINT idea_catalog_kind_check;
ALTER TABLE public.idea_catalog ADD CONSTRAINT idea_catalog_kind_check
  CHECK (kind IN ('product', 'academy', 'independent', 'feature'));

-- Only completion can publish new entries. Existing entries remain editable under RLS.
REVOKE INSERT ON public.idea_catalog FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.guard_idea_catalog()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id, NEW.kind, NEW.parent_id, NEW.source_idea_id)
     IS DISTINCT FROM (OLD.id, OLD.kind, OLD.parent_id, OLD.source_idea_id) THEN
    RAISE EXCEPTION 'Catalog identity cannot change';
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.idea_catalog WHERE id = NEW.parent_id AND kind IN ('product', 'academy')
  ) THEN
    RAISE EXCEPTION 'Product or academy parent required';
  END IF;
  IF TG_OP = 'INSERT' AND NOT EXISTS (
    SELECT 1 FROM public.ideas WHERE id = NEW.source_idea_id AND kind = 'product' AND status = 'completed'
  ) THEN
    RAISE EXCEPTION 'Completed product-unit idea required';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION private.guard_idea_catalog_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.kind <> 'product' THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Keep historical rows readable/editable, but validate every new selection.
    IF (NEW.catalog_scope, NEW.catalog_id, NEW.category) IS NOT DISTINCT FROM
       (OLD.catalog_scope, OLD.catalog_id, OLD.category)
       AND (NEW.status <> 'completed' OR OLD.status = 'completed') THEN
      RETURN NEW;
    END IF;
    IF OLD.status = 'completed' AND coalesce(private.session_member_role(), '') NOT IN ('Admin', 'Super Admin') THEN
      RAISE EXCEPTION 'Administrator evaluation required' USING ERRCODE = '42501';
    END IF;
    -- The previous migration already protects scope and target for published ideas.
    IF NEW.catalog_scope = 'independent' AND (btrim(NEW.category) = 'Yeni ürün') <> (btrim(OLD.category) = 'Yeni ürün')
       AND EXISTS (SELECT 1 FROM public.idea_catalog WHERE source_idea_id = OLD.id) THEN
      RAISE EXCEPTION 'Converted idea target cannot change' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF NEW.catalog_scope = 'product' AND (NEW.catalog_id IS NULL OR btrim(NEW.category) = 'Yeni ürün') THEN
    RAISE EXCEPTION 'Choose an existing product and a non-product proposal' USING ERRCODE = '22023';
  END IF;
  IF NEW.catalog_scope = 'academy' AND NEW.catalog_id IS NOT NULL AND btrim(NEW.category) = 'Yeni ürün' THEN
    RAISE EXCEPTION 'A new academy entry cannot target another entry' USING ERRCODE = '22023';
  END IF;
  IF NEW.catalog_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.idea_catalog WHERE id = NEW.catalog_id AND kind = NEW.catalog_scope
  ) THEN
    RAISE EXCEPTION 'Catalog target mismatch' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;

-- One routing rule for both historical and future completions. A previous manual
-- conversion or a subsequent rename always wins over the original idea text.
CREATE FUNCTION private.publish_completed_idea(source public.ideas)
RETURNS void LANGUAGE sql SET search_path = pg_catalog AS $$
  INSERT INTO public.idea_catalog (kind, name, description, parent_id, source_idea_id)
  SELECT CASE
           WHEN source.catalog_id IS NOT NULL THEN 'feature'
           WHEN source.catalog_scope = 'academy' THEN 'academy'
           WHEN btrim(source.category) = 'Yeni ürün' THEN 'product'
           ELSE 'independent'
         END,
         source.subject, source.idea, source.catalog_id, source.id
  WHERE source.kind = 'product' AND source.status = 'completed'
    AND (source.catalog_scope <> 'product' OR source.catalog_id IS NOT NULL OR btrim(source.category) = 'Yeni ürün')
  ON CONFLICT (source_idea_id) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION private.publish_completed_idea(public.ideas) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.complete_linked_product_idea()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.kind = 'product' AND NEW.status = 'completed'
     AND (TG_OP = 'INSERT' OR OLD.status <> 'completed'
          OR (NEW.catalog_scope, NEW.catalog_id, NEW.category)
             IS DISTINCT FROM (OLD.catalog_scope, OLD.catalog_id, OLD.category))
     AND private.session_member_role() IN ('Admin', 'Super Admin') THEN
    PERFORM private.publish_completed_idea(NEW);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER complete_linked_product_idea ON public.ideas;
CREATE TRIGGER complete_linked_product_idea
  AFTER INSERT OR UPDATE OF status, catalog_scope, catalog_id, category ON public.ideas
  FOR EACH ROW EXECUTE FUNCTION private.complete_linked_product_idea();

SELECT private.publish_completed_idea(i)
FROM public.ideas i
WHERE i.kind = 'product' AND i.status = 'completed'
  AND NOT EXISTS (SELECT 1 FROM public.idea_catalog c WHERE c.source_idea_id = i.id);

COMMIT;

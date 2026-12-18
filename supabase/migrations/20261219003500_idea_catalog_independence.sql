BEGIN;
-- Idea deletion only detaches the published catalog entry. Catalog parent protection stays intact.
ALTER TABLE public.idea_catalog DROP CONSTRAINT idea_catalog_source_idea_id_fkey;
ALTER TABLE public.idea_catalog ADD CONSTRAINT idea_catalog_source_idea_id_fkey
  FOREIGN KEY (source_idea_id) REFERENCES public.ideas(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION private.guard_idea_catalog()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.kind, NEW.parent_id) IS DISTINCT FROM (OLD.id, OLD.kind, OLD.parent_id) THEN
      RAISE EXCEPTION 'Catalog identity cannot change';
    END IF;
    IF NEW.source_idea_id IS DISTINCT FROM OLD.source_idea_id AND NOT (
      NEW.source_idea_id IS NULL AND OLD.source_idea_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.ideas WHERE id = OLD.source_idea_id)
    ) THEN
      RAISE EXCEPTION 'Catalog source cannot change directly';
    END IF;
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.idea_catalog WHERE id = NEW.parent_id AND kind IN ('product', 'academy')
  ) THEN
    RAISE EXCEPTION 'Product or academy parent required';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.source_idea_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ideas WHERE id = NEW.source_idea_id AND kind = 'product' AND status = 'completed'
  ) THEN
    RAISE EXCEPTION 'Completed product-unit idea required';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.source_idea_id IS NULL AND
     (NEW.kind NOT IN ('product', 'academy') OR NEW.parent_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Manual catalog entry must be a product or academy work' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;


-- The existing unique source constraint keeps completed ideas from publishing a duplicate.
-- Administrators may edit the idea's target without moving the already-published entry.
DROP TRIGGER guard_converted_idea_link ON public.ideas;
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
    IF (OLD.status = 'completed' OR EXISTS (SELECT 1 FROM public.idea_catalog WHERE source_idea_id = OLD.id))
       AND coalesce(private.session_member_role(), '') NOT IN ('Admin', 'Super Admin') THEN
      RAISE EXCEPTION 'Administrator evaluation required' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF btrim(NEW.category) NOT IN ('Yeni ürün', 'Yeni özellik', 'Süreç', 'Araştırma', 'Pilot') THEN
    RAISE EXCEPTION 'Unknown proposal type' USING ERRCODE = '22023';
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
END;
$$;



COMMIT;

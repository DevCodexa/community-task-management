BEGIN;
-- Restore explicitly requested admin-only manual entries; existing RLS remains authoritative.
GRANT INSERT ON public.idea_catalog TO authenticated;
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

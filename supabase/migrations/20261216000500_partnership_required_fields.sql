BEGIN;
CREATE FUNCTION private.validate_partnership_required_fields() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 -- Do not block foreign-key cleanup when a responsible member is deleted.
 IF TG_OP='UPDATE' AND pg_trigger_depth()>1 AND ((OLD.responsible_id IS NOT NULL AND NEW.responsible_id IS NULL) OR (OLD.created_by IS NOT NULL AND NEW.created_by IS NULL)) THEN RETURN NEW; END IF;
 IF length(btrim(NEW.name))=0 OR length(btrim(NEW.city))=0 OR length(btrim(NEW.proposal))=0 OR NEW.responsible_id IS NULL OR (NEW.category='university' AND length(btrim(NEW.university))=0) THEN
  RAISE EXCEPTION 'Required partnership fields missing' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.validate_partnership_required_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_partnership_required_fields BEFORE INSERT OR UPDATE ON public.partnerships FOR EACH ROW EXECUTE FUNCTION private.validate_partnership_required_fields();
COMMIT;

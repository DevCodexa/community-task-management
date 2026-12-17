BEGIN;
ALTER TABLE public.community_settings ADD COLUMN IF NOT EXISTS menu_order text[] NOT NULL DEFAULT ARRAY[]::text[];
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.community_settings'::regclass AND conname='community_settings_menu_order_max') THEN
  ALTER TABLE public.community_settings ADD CONSTRAINT community_settings_menu_order_max CHECK(cardinality(menu_order)<=100);
 END IF;
END $$;
COMMIT;

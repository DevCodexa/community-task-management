BEGIN;
-- Apply through the reviewed migration workflow. Existing Super Admin-only write policy stays intact.
ALTER TABLE public.community_settings ADD COLUMN menu_order text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE public.community_settings ADD CONSTRAINT community_settings_menu_order_max CHECK(cardinality(menu_order)<=100);
COMMIT;

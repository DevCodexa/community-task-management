BEGIN;
ALTER TABLE public.community_settings DROP CONSTRAINT IF EXISTS chk_community_settings_logo_url_valid;
ALTER TABLE public.community_settings ADD CONSTRAINT chk_community_settings_logo_url_valid CHECK(logo_url IS NULL OR logo_url IN ('','/branding/ttc-logo.jpg','/branding/ttc-logo.png') OR logo_url ~* '^https?://.+');
COMMIT;

BEGIN;
-- Existing branded relative asset was rejected by the HTTP-only logo check.
ALTER TABLE public.community_settings DROP CONSTRAINT chk_community_settings_logo_url_valid;
ALTER TABLE public.community_settings ADD CONSTRAINT chk_community_settings_logo_url_valid CHECK (logo_url IS NULL OR logo_url='' OR logo_url='/branding/ttc-logo.jpg' OR logo_url ~* '^https?://.+');
-- Registered members still read shared branding/menu configuration; only Super Admin may mutate it.
DROP POLICY IF EXISTS community_settings_admin_manage ON public.community_settings;
CREATE POLICY community_settings_super_admin_manage ON public.community_settings FOR ALL TO authenticated USING ((SELECT public.current_member_role())='Super Admin' AND (SELECT public.current_member_id()) IS NOT NULL) WITH CHECK ((SELECT public.current_member_role())='Super Admin' AND (SELECT public.current_member_id()) IS NOT NULL);
DROP POLICY IF EXISTS menu_items_admin_manage ON public.menu_items;
CREATE POLICY menu_items_super_admin_manage ON public.menu_items FOR ALL TO authenticated USING ((SELECT public.current_member_role())='Super Admin' AND (SELECT public.current_member_id()) IS NOT NULL) WITH CHECK ((SELECT public.current_member_role())='Super Admin' AND (SELECT public.current_member_id()) IS NOT NULL);
INSERT INTO public.menu_items(label,path,icon_key,is_active)
SELECT 'Çalışmalar','/calismalar','users',true WHERE NOT EXISTS(SELECT 1 FROM public.menu_items WHERE path='/calismalar');
UPDATE public.menu_items SET is_active=true WHERE path='/topluluk-ayarlar';
-- Exact verified inactive test menu row; do not touch member or other records.
DELETE FROM public.menu_items WHERE id='6581b190-13dd-45df-ba05-b243d11b6078' AND path='/urem' AND label='Ürem' AND icon_key='external_link' AND NOT is_active;
COMMIT;

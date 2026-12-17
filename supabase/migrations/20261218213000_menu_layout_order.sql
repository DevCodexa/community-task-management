BEGIN;
-- One-time user-approved ordering change, preserving all other saved paths.
-- Empty orders keep using built-in defaults; later custom ordering remains editable.
UPDATE public.community_settings AS settings
SET menu_order=ARRAY(
 SELECT path FROM (
  SELECT path, MIN(ord)::numeric AS position
  FROM unnest(settings.menu_order) WITH ORDINALITY AS p(path,ord)
  WHERE path NOT IN ('/fikirler','/calismalar','/organizasyon/bolumler','/linkler')
  GROUP BY path
  UNION ALL
  SELECT p.path,COALESCE(array_position(settings.menu_order,'/gorev-zinciri'),cardinality(settings.menu_order)+1)::numeric+p.shift_value
  FROM (VALUES('/fikirler',0.1),('/calismalar',0.2),('/organizasyon/bolumler',0.3)) AS p(path,shift_value)
  UNION ALL
  SELECT '/linkler',COALESCE(array_position(settings.menu_order,'/duyurular'),cardinality(settings.menu_order)+2)::numeric-0.1
 ) AS ordered ORDER BY position,path
)
WHERE cardinality(menu_order)>0 AND cardinality(menu_order)<=96;
COMMIT;

-- Register the AI Assistant feature tile in tyapp_app_feature (optional).
-- Super Admin can already open /ai before running this; run this SQL in the
-- Supabase SQL editor when you want the tile to appear on /welcome and under
-- User/Invitation feature grants. Safe to re-run.

INSERT INTO public.tyapp_app_feature (
  app_id,
  name,
  icon,
  route,
  remarks,
  status,
  show_in_launcher,
  is_admin_only
)
SELECT
  (SELECT tb_tyapp_app_id FROM public.tyapp_app WHERE name = 'Jaxfr' LIMIT 1),
  'AI',
  'auto_awesome',
  '/ai',
  'Read-only AI assistant for Articles, Work Attendance charts, and yyHome lookups',
  1,
  true,
  true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.tyapp_app_feature
  WHERE name = 'AI'
    AND deleted_at IS NULL
);

UPDATE public.tyapp_app_feature
SET
  icon = 'auto_awesome',
  route = '/ai',
  status = 1,
  show_in_launcher = true,
  is_admin_only = true,
  updated_at = now()
WHERE name = 'AI'
  AND deleted_at IS NULL;

-- ============================================================
-- 20261205000001_profile_overlap.sql
--
-- The sash overlap (how far the sash covers the frame opening on every side) differs between
-- profile systems, so it is set per profile now, beside the visible widths, instead of once for
-- the whole price list. Every profile starts with the company's current setting, so no price changes.
--
-- The server-side price has to read it too, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Run 20261128000001 first. Paste into the SQL editor of the Fenestio project
-- (not `supabase db push`).
-- ============================================================

-- ── 1. the column, filled with the company's current setting ──
ALTER TABLE window_systems ADD COLUMN IF NOT EXISTS overlap_mm integer;

UPDATE window_systems s
SET overlap_mm = COALESCE((c.window_pricing->>'overlap_mm')::numeric, 8)::integer
FROM companies c
WHERE s.company_id = c.id AND s.overlap_mm IS NULL;

-- ── 2. the price of one window: the profile's overlap first, then the price list's ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
  a1  text := '  ov      numeric := COALESCE((p->>''overlap_mm'')::numeric, 8);';
BEGIN
  IF position('s.overlap_mm' IN def) > 0 THEN RETURN; END IF;
  IF position(a1 IN def) = 0 THEN
    RAISE EXCEPTION 'window_spec_price does not look as expected; run 20261128000001 first or patch it by hand';
  END IF;
  def := replace(def, a1, '  ov      numeric := COALESCE(s.overlap_mm::numeric, (p->>''overlap_mm'')::numeric, 8);');
  EXECUTE def;
END
$patch$;

-- ── 3. what the configurator is told about each profile ──
DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := '''mullion_w'', s.mullion_w,';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('s.overlap_mm' IN def) > 0 THEN CONTINUE; END IF;
    IF position(a IN def) = 0 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || ' ''overlap_mm'', s.overlap_mm,');
    EXECUTE def;
  END LOOP;
END
$patch$;

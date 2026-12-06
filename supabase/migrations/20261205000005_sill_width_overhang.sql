-- ============================================================
-- 20261205000005_sill_width_overhang.sql
--
-- Window sills are priced like the supplier buys them:
--   * per metre (at the sill's standard width) or per m² (length × width),
--   * the sill is as long as the window is wide plus the overhang into the reveal on both sides,
--   * the width is the sill's standard one; inside a quote the real width can be set
--     (a sill priced per metre then changes in proportion).
--
-- The server-side price has to do the same, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Run 20261205000003 first. Paste into the SQL editor of the Fenestio project
-- (not `supabase db push`).
-- ============================================================

-- ── 1. one sill as a billed item of the window: € per metre of the window width, the overhang as a fixed part ──
CREATE OR REPLACE FUNCTION sill_item(sl jsonb, depth numeric, ov numeric)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN sl IS NULL THEN NULL ELSE
    jsonb_build_object('unit', 'window', 'per_w', q.pm, 'fixed', q.pm * 2 * q.o / 1000.0)
  END
  FROM (
    SELECT COALESCE(ov, 0) AS o,
           CASE WHEN sl->>'unit' = 'm2'
             THEN COALESCE((sl->>'cost_m2')::numeric, 0) * COALESCE(NULLIF(depth, 0), NULLIF((sl->>'depth_mm')::numeric, 0), 0) / 1000.0
             ELSE COALESCE((sl->>'cost_m')::numeric, 0)
                  * CASE WHEN COALESCE((sl->>'depth_mm')::numeric, 0) > 0 AND COALESCE(depth, 0) > 0
                         THEN depth / (sl->>'depth_mm')::numeric ELSE 1 END
           END AS pm
  ) q;
$$;

-- ── 2. the enquiry from the configurator: sills as items instead of a price per metre of the width ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  a_sill  text := 'COALESCE((v_sill_in->>''cost_m'')::numeric, 0) + COALESCE((v_sill_out->>''cost_m'')::numeric, 0),';
  a_items text := 'UNION ALL SELECT v_screen';
  a       text;
BEGIN
  IF position('sill_item(' IN def) > 0 THEN RETURN; END IF;
  FOREACH a IN ARRAY ARRAY[a_sill, a_items] LOOP
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION 'submit_configuration does not look as expected (%); patch it by hand', a;
    END IF;
  END LOOP;
  def := replace(def, a_sill, '0,');
  def := replace(def, a_items, a_items || '
                     UNION ALL SELECT sill_item(v_sill_in, NULLIF(v_item->''sills''->>''inDepth'', '''')::numeric, (c.window_pricing->>''sill_overhang_in'')::numeric)
                     UNION ALL SELECT sill_item(v_sill_out, NULLIF(v_item->''sills''->>''outDepth'', '''')::numeric, (c.window_pricing->>''sill_overhang_out'')::numeric)');
  EXECUTE def;
END
$patch$;

-- ── 3. what the configurator is told: the sill's unit, width, thickness and price per m²; the overhangs ──
DO $patch$
DECLARE
  fn   text;
  def  text;
  a_sl text := '''material'', x->>''material'', ''image_url'', x->>''image_url'',';
  a_pr text := '''glass_rebate_mm'', COALESCE((c.window_pricing->>''glass_rebate_mm'')::numeric, 13),';
  a    text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('sill_overhang_in' IN def) > 0 THEN CONTINUE; END IF;
    FOREACH a IN ARRAY ARRAY[a_sl, a_pr] LOOP
      IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
        RAISE EXCEPTION '% does not look as expected (%); patch it by hand', fn, a;
      END IF;
    END LOOP;
    def := replace(def, a_sl, a_sl || '
                  ''unit'', COALESCE(x->>''unit'', ''m''), ''depth_mm'', x->''depth_mm'', ''thickness_mm'', x->''thickness_mm'',
                  ''cost_m2'', CASE WHEN c.configurator_show_prices THEN (COALESCE((x->>''cost_m2'')::numeric, 0) * mf) ELSE 0 END,');
    def := replace(def, a_pr, a_pr || '
        ''sill_overhang_in'', COALESCE((c.window_pricing->>''sill_overhang_in'')::numeric, 0),
        ''sill_overhang_out'', COALESCE((c.window_pricing->>''sill_overhang_out'')::numeric, 0),');
    EXECUTE def;
  END LOOP;
END
$patch$;

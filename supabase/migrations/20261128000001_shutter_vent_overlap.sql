-- ============================================================
-- 20261128000001_shutter_vent_overlap.sql
--
-- Three things the window was missing, and one number that was hidden:
--   * the side the roller shutter's strap hangs on (chosen per window, costs nothing),
--   * the shape of the shutter box (square or bevelled; the bevelled one may cost a little more),
--   * micro-ventilation: the catch that holds a sash a crack open, on every sash that also tilts,
--   * the sash overlap (how far the sash covers the frame opening) is a setting now, not an 8 in the code.
--
-- The server-side price has to know all four, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Paste into the SQL editor of the Fenestio project (not `supabase db push`).
-- ============================================================

-- ── 1. the price of one window ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
  a1 text := '  ov      numeric := 8;';
  a2 text := '  fixeds  integer := 0;';
  a3 text := '      sashes := sashes + 1;';
  a4 text := 'CASE WHEN it->>''unit'' = ''sash'' THEN';
BEGIN
  -- already patched: the overlap is read from the price list
  IF position('overlap_mm' IN def) > 0 THEN RETURN; END IF;
  IF position(a1 IN def) = 0 OR position(a2 IN def) = 0 OR position(a3 IN def) = 0 OR position(a4 IN def) = 0 THEN
    RAISE EXCEPTION 'window_spec_price does not look as expected; patch it by hand';
  END IF;
  -- the sash overlap comes from the price list
  def := replace(def, a1, '  ov      numeric := COALESCE((p->>''overlap_mm'')::numeric, 8);');
  -- sashes that tilt: only those can take micro-ventilation
  def := replace(def, a2, a2 || E'\n  tilts   integer := 0;');
  def := replace(def, a3, a3 || E'\n      IF op IN (''tilt_turn'', ''tilt'') THEN tilts := tilts + 1; END IF;');
  -- an extra billed per tilting sash (micro-ventilation), beside per sash and per window
  def := replace(def, a4, 'CASE WHEN it->>''unit'' = ''tilt_sash'' THEN COALESCE((it->>''fixed'')::numeric, 0) * tilts
           WHEN it->>''unit'' = ''sash'' THEN');
  EXECUTE def;
END
$patch$;

-- ── 2. the enquiry from the configurator ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  a_items text := '(SELECT COALESCE(jsonb_agg(x), ''[]''::jsonb) FROM (SELECT v_shade AS x UNION ALL SELECT v_screen) q WHERE x IS NOT NULL));';
  a_desc  text := 'COALESCE('', '' || (v_screen->>''name''), '''')';
  a_snap  text := '''shading'', jsonb_build_object(''shade'', v_shade->>''name'', ''screen'', v_screen->>''name'', ''color'', v_shcol)';
BEGIN
  IF position('tilt_sash' IN def) > 0 THEN RETURN; END IF;
  IF position(a_items IN def) = 0 OR position(a_desc IN def) = 0 OR position(a_snap IN def) = 0 THEN
    RAISE EXCEPTION 'submit_configuration does not look as expected; patch it by hand';
  END IF;

  -- the bevelled box and micro-ventilation ride along as two more billed items of the window
  def := replace(def, a_items,
'(SELECT COALESCE(jsonb_agg(x), ''[]''::jsonb) FROM (
                     SELECT v_shade AS x
                     UNION ALL SELECT v_screen
                     UNION ALL SELECT CASE WHEN COALESCE((v_shade->>''box'')::boolean, false)
                            AND COALESCE(v_item->''shading''->>''box'', ''square'') = ''bevel''
                            AND COALESCE((v_shade->>''box_bevel_cost'')::numeric, 0) > 0
                       THEN jsonb_build_object(''unit'', ''m2'', ''fixed'', (v_shade->>''box_bevel_cost'')::numeric) END
                     UNION ALL SELECT CASE WHEN COALESCE((v_item->>''vent'')::boolean, false)
                            AND COALESCE((c.window_pricing->>''vent_sash'')::numeric, 0) > 0
                       THEN jsonb_build_object(''unit'', ''tilt_sash'', ''fixed'', (c.window_pricing->>''vent_sash'')::numeric) END
                   ) q WHERE x IS NOT NULL));');

  -- the three choices are written into the line's description, where the fitter reads them
  def := replace(def, a_desc, a_desc || ' || CASE WHEN COALESCE((v_shade->>''strap'')::boolean, false)
              THEN '', trak '' || CASE WHEN COALESCE(v_item->''shading''->>''strap'', ''right'') = ''left'' THEN ''levo'' ELSE ''desno'' END ELSE '''' END
            || CASE WHEN COALESCE((v_shade->>''box'')::boolean, false) AND COALESCE(v_item->''shading''->>''box'', ''square'') = ''bevel''
              THEN '', prisekana omarica'' ELSE '''' END
            || CASE WHEN COALESCE((v_item->>''vent'')::boolean, false) THEN '', mikroprezračevanje'' ELSE '''' END');

  -- and into the frozen copy on the line, so the quote keeps saying them after the price list changes
  def := replace(def, a_snap,
'''shading'', jsonb_build_object(''shade'', v_shade->>''name'', ''screen'', v_screen->>''name'', ''color'', v_shcol,
                                   ''strap'', CASE WHEN COALESCE((v_shade->>''strap'')::boolean, false) THEN COALESCE(v_item->''shading''->>''strap'', ''right'') END,
                                   ''box'', CASE WHEN COALESCE((v_shade->>''box'')::boolean, false) THEN COALESCE(v_item->''shading''->>''box'', ''square'') END),
                               ''vent'', COALESCE((v_item->>''vent'')::boolean, false)');
  EXECUTE def;
END
$patch$;

-- ── 3. what the configurator is told about the price list ──
DO $patch$
DECLARE
  fn   text;
  def  text;
  a_sh text := '''allows_screen'', COALESCE((x->>''allows_screen'')::boolean, false),';
  a_pr text := '''glass_rebate_mm'', COALESCE((c.window_pricing->>''glass_rebate_mm'')::numeric, 13),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('overlap_mm' IN def) > 0 THEN CONTINUE; END IF;
    IF position(a_sh IN def) = 0 OR position(a_pr IN def) = 0 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    -- a strap asks which side it hangs on, a box asks for its shape; the bevelled box carries the margin like every other cost
    def := replace(def, a_sh, a_sh || '
                  ''strap'', COALESCE((x->>''strap'')::boolean, false),
                  ''box'', COALESCE((x->>''box'')::boolean, false),
                  ''box_bevel_cost'', CASE WHEN c.configurator_show_prices THEN (COALESCE((x->>''box_bevel_cost'')::numeric, 0) * mf) ELSE 0 END,');
    -- the overlap decides the sash sizes, micro-ventilation is a part on the sash
    def := replace(def, a_pr, a_pr || '
        ''overlap_mm'', COALESCE((c.window_pricing->>''overlap_mm'')::numeric, 8),
        ''vent_sash'', (COALESCE((c.window_pricing->>''vent_sash'')::numeric, 0) * mf),');
    EXECUTE def;
  END LOOP;
END
$patch$;

-- ── 4. the shading already in the price lists: a manual roller shutter has a strap, every roller shutter has a box ──
UPDATE companies SET window_pricing = jsonb_set(window_pricing, '{shading}', (
  SELECT COALESCE(jsonb_agg(
    CASE WHEN x->>'kind' = 'shade' AND x->>'icon' IN ('roller', 'blinds') AND NOT (x ? 'box')
      THEN x || jsonb_build_object(
             'strap', (x->>'name') ~* 'ročn|jermen|trak',
             'box', x->>'icon' = 'roller',
             'box_bevel_cost', 0)
      ELSE x END ORDER BY i), '[]'::jsonb)
  FROM jsonb_array_elements(window_pricing->'shading') WITH ORDINALITY AS t(x, i)))
WHERE window_pricing ? 'shading'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(window_pricing->'shading') y
              WHERE y->>'kind' = 'shade' AND y->>'icon' IN ('roller', 'blinds') AND NOT (y ? 'box'));

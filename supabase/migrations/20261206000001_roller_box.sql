-- ============================================================
-- 20261206000001_roller_box.sql
--
-- A roller shutter with a box: the customer enters the whole opening, the box sits in it above the window.
-- So the window is lower by the box height, and an adapter profile as high as the box goes on top of the frame
-- (purchase price per metre of the window width, with the colour surcharge, like the frame).
-- The shading itself, the finishing strip and the per-window extras still count the whole opening.
--
-- The server-side price has to do the same, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Paste into the SQL editor of the Fenestio project (not `supabase db push`).
-- ============================================================

-- ── 1. the price of one window ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
  a_decl  text := '  fixeds  integer := 0;';
  a_begin text := '  IF top_b <> ''none'' THEN top_h :=';
  a_items text := '* h / 1000.0 + COALESCE((it->>''cost'')::numeric, 0) * w * h / 1000000.0';
  a_cost  text := '        + xs;';
  a       text;
BEGIN
  IF position('adp_m' IN def) > 0 THEN RETURN; END IF;
  FOREACH a IN ARRAY ARRAY[a_decl, a_begin, a_items, a_cost] LOOP
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION 'window_spec_price does not look as expected (%); patch it by hand', a;
    END IF;
  END LOOP;
  def := replace(def, a_decl, a_decl || E'\n  htot    numeric := h;\n  bh      numeric := 0;\n  adp_m   numeric := 0;\n  adp     numeric := 0;');
  -- the box of the chosen roller shutter takes its height from the opening (the window keeps at least 300 mm)
  def := replace(def, a_begin, '  SELECT COALESCE(LEAST(round((x->>''box_h'')::numeric), GREATEST(0, h - 300)), 0), COALESCE((x->>''adapter_m'')::numeric, 0)
    INTO bh, adp_m
    FROM jsonb_array_elements(COALESCE(items, ''[]''::jsonb)) x
   WHERE x->>''kind'' = ''shade'' AND COALESCE((x->>''box'')::boolean, false) AND COALESCE((x->>''box_h'')::numeric, 0) > 0
   LIMIT 1;
  bh := COALESCE(bh, 0);
  IF bh > 0 THEN
    h := h - bh;
    inner_w := w - 2 * fw;
    -- adapter profile across the whole width, bought with the offcut and the colour surcharge like the frame
    adp := w / 1000.0 * waste * COALESCE(adp_m, 0) * (1 + COALESCE(color_pct, 0) / 100);
  END IF;
' || a_begin);
  -- shading, strip and per-window extras keep the whole opening
  def := replace(def, a_items, '* htot / 1000.0 + COALESCE((it->>''cost'')::numeric, 0) * w * htot / 1000000.0');
  def := replace(def, a_cost, E'        + xs\n        + adp;');
  EXECUTE def;
END
$patch$;

-- ── 2. the enquiry: the fitter reads in the line that the window is lower by the box ──
DO $patch$
DECLARE
  def    text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  a_desc text := 'COALESCE('', '' || (v_screen->>''name''), '''')';
BEGIN
  IF position('nižje za omarico' IN def) > 0 THEN RETURN; END IF;
  IF (length(def) - length(replace(def, a_desc, ''))) / length(a_desc) <> 1 THEN
    RAISE EXCEPTION 'submit_configuration does not look as expected; patch it by hand';
  END IF;
  def := replace(def, a_desc, a_desc || ' || CASE WHEN COALESCE((v_shade->>''box'')::boolean, false) AND COALESCE((v_shade->>''box_h'')::numeric, 0) > 0
              THEN '', okno nižje za omarico '' || round((v_shade->>''box_h'')::numeric) || '' mm'' ELSE '''' END');
  EXECUTE def;
END
$patch$;

-- ── 3. what the configurator is told: the box height and the adapter profile (price with the margin folded in) ──
DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := '''box'', COALESCE((x->>''box'')::boolean, false),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('adapter_m' IN def) > 0 THEN CONTINUE; END IF;
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || '
                  ''box_h'', COALESCE((x->>''box_h'')::numeric, 0),
                  ''adapter_m'', CASE WHEN c.configurator_show_prices THEN (COALESCE((x->>''adapter_m'')::numeric, 0) * mf) ELSE 0 END,');
    EXECUTE def;
  END LOOP;
END
$patch$;

-- ── 4. roller shutters already in the price lists: the usual box (165 mm) and adapter profile (9,50 €/m) ──
UPDATE companies SET window_pricing = jsonb_set(window_pricing, '{shading}', (
  SELECT COALESCE(jsonb_agg(
    CASE WHEN x->>'kind' = 'shade' AND x->>'icon' = 'roller' AND COALESCE((x->>'box')::boolean, false) AND NOT (x ? 'box_h')
      THEN x || jsonb_build_object('box_h', 165, 'adapter_m', COALESCE((x->>'adapter_m')::numeric, 9.5))
      ELSE x END ORDER BY i), '[]'::jsonb)
  FROM jsonb_array_elements(window_pricing->'shading') WITH ORDINALITY AS t(x, i)))
WHERE window_pricing ? 'shading'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(window_pricing->'shading') y
              WHERE y->>'kind' = 'shade' AND y->>'icon' = 'roller' AND COALESCE((y->>'box')::boolean, false) AND NOT (y ? 'box_h'));

-- ============================================================
-- 20261128000002_labour_per_m2.sql
--
-- Labour could be charged per window, per sash, per metre of frame and per metre of sash,
-- per fixed field and per bar — everything except per square metre of the window, which is
-- how many suppliers actually think about it. It is a setting now, beside the others, so the
-- supplier can price labour whichever way fits and leave the rest at zero.
--
-- The server-side price has to know it too, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Run 20261128000001 first. Paste into the SQL editor of the Fenestio project.
-- ============================================================

-- ── 1. the price of one window ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
  a text := '+ fixeds * COALESCE((p->>''labour_field'')::numeric, 12) + bars * COALESCE((p->>''labour_bar'')::numeric, 8))';
BEGIN
  IF position('labour_m2' IN def) > 0 THEN RETURN; END IF;
  IF position(a IN def) = 0 THEN
    RAISE EXCEPTION 'window_spec_price does not look as expected; patch it by hand';
  END IF;
  def := replace(def, a,
    '+ fixeds * COALESCE((p->>''labour_field'')::numeric, 12) + bars * COALESCE((p->>''labour_bar'')::numeric, 8)
                + COALESCE((p->>''labour_m2'')::numeric, 0) * w * h / 1000000.0)');
  EXECUTE def;
END
$patch$;

-- ── 2. what the configurator is told about the price list ──
DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := '''labour_bar'', (COALESCE((c.window_pricing->>''labour_bar'')::numeric, 8) * lmf),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('labour_m2' IN def) > 0 THEN CONTINUE; END IF;
    IF position(a IN def) = 0 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || '
        ''labour_m2'', (COALESCE((c.window_pricing->>''labour_m2'')::numeric, 0) * lmf),');
    EXECUTE def;
  END LOOP;
END
$patch$;

-- ============================================================
-- 20261205000006_trim_service.sql
--
-- Finishing strips come with a finishing service: when the customer picks that service,
-- the first strip of the price list is added to every window. The configurator has to know which service it is.
-- Re-runnable. Paste into the SQL editor of the Fenestio project (not `supabase db push`).
-- ============================================================

DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := '''glass_rebate_mm'', COALESCE((c.window_pricing->>''glass_rebate_mm'')::numeric, 13),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('trim_service_id' IN def) > 0 THEN CONTINUE; END IF;
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || '
        ''trim_service_id'', c.window_pricing->>''trim_service_id'',');
    EXECUTE def;
  END LOOP;
END
$patch$;

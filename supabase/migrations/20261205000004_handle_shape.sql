-- ============================================================
-- 20261205000004_handle_shape.sql
--
-- A handle has a shape now (square-edged or round), drawn in the configurator.
-- The configurator has to be told it. Patched in place from the functions' own definitions.
-- Re-runnable. Paste into the SQL editor of the Fenestio project (not `supabase db push`).
-- ============================================================

DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := '''image_url'', x->>''image_url'', ''lockable'', COALESCE((x->>''lockable'')::boolean, false),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('''shape'', x->>''shape''' IN def) > 0 THEN CONTINUE; END IF;
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || ' ''shape'', x->>''shape'',');
    EXECUTE def;
  END LOOP;
END
$patch$;

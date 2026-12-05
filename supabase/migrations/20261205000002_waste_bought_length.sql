-- ============================================================
-- 20261205000002_waste_bought_length.sql
--
-- The waste % is the share of the bought profile that ends as offcut when cutting.
-- So the bar bought is the used length ÷ (1 − waste), not used length × (1 + waste).
-- 6 % means: 5,200 m used → 5,200 ÷ 0,94 = 5,532 m bought (was 5,512 m).
--
-- The server-side price has to do the same, or the configurator's price would differ from the app's.
-- The function is patched in place from its own definition, so nothing else in it can drift.
-- Re-runnable. Run 20261205000001 first. Paste into the SQL editor of the Fenestio project
-- (not `supabase db push`).
-- After running it, save the price list once in the app, so the stored prices per m² are refreshed.
-- ============================================================

DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
BEGIN
  -- the old formula is still there: 1 + waste
  IF def ~ 'waste\s+numeric\s*:=\s*\(?1\s*\+' THEN
    def := regexp_replace(def,
      'waste(\s+)numeric(\s*):=[^;]*;',
      'waste\1numeric\2:= 1 / (1 - COALESCE((p->>''waste_pct'')::numeric, 6) / 100);');
    EXECUTE def;
  ELSIF def ~ 'waste\s+numeric\s*:=' THEN
    -- already patched: nothing to do
    RETURN;
  ELSE
    RAISE EXCEPTION 'window_spec_price does not look as expected; patch it by hand';
  END IF;
END
$patch$;

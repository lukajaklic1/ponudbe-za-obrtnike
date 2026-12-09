-- English names for everything the supplier typed in, so a quote can be issued fully in English.
-- Empty means "not translated yet": the app then falls back to the Slovenian name.
ALTER TABLE window_systems ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE window_systems ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE window_types ADD COLUMN IF NOT EXISTS name_en text;

ALTER TABLE window_options ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE window_options ADD COLUMN IF NOT EXISTS description_en text;

-- Quote lines keep their English twin, so an issued quote can be shown in either language
-- without re-deriving anything from the price list (which may have changed since).
ALTER TABLE quote_lines ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE quote_lines ADD COLUMN IF NOT EXISTS description_en text;

-- The note a company without VAT prints under the totals, in English.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS vat_exempt_note_en text;

-- ── the public configurator must hand the English names to the browser too ──
-- get_configurator / get_configurator_internal build their JSON field by field, so the two
-- name fields are patched into those definitions in place. Re-runnable.
DO $patch$
DECLARE
  f    record;
  def  text;
  a_sys text := '''id'', s.id, ''name'', s.name, ''material'', s.material, ''description'', s.description';
  a_typ text := '''id'', t.id, ''name'', t.name, ''template'', t.template';
  a_opt text := '''id'', o.id, ''group_key'', o.group_key, ''name'', o.name, ''description'', o.description';
BEGIN
  -- whatever signatures these two have on this database, and only the ones that are actually there:
  -- the internal one took no arguments until the super admin could look into another company
  FOR f IN
    SELECT p.oid FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
     WHERE ns.nspname = 'public'
       AND p.proname IN ('get_configurator', 'get_configurator_internal')
  LOOP
    def := pg_get_functiondef(f.oid);
    IF position('name_en' IN def) > 0 THEN CONTINUE; END IF;
    IF position(a_sys IN def) = 0 OR position(a_typ IN def) = 0 OR position(a_opt IN def) = 0 THEN
      RAISE EXCEPTION '% does not look as expected; add name_en by hand', f.oid::regprocedure;
    END IF;
    def := replace(def, a_sys, a_sys || ', ''name_en'', s.name_en, ''description_en'', s.description_en');
    def := replace(def, a_typ, a_typ || ', ''name_en'', t.name_en');
    def := replace(def, a_opt, a_opt || ', ''name_en'', o.name_en, ''description_en'', o.description_en');
    EXECUTE def;
  END LOOP;
END
$patch$;

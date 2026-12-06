-- 20261206000002_spacer_color.sql
-- The enquiry from the configurator keeps the colour of the chosen spacer next to its name,
-- so the quote and its PDF can say "TGI, barva črna" (two spacers can share a name).

DO $patch$
DECLARE
  def text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  a   text := '''spacer'', v_spacer->>''name'',';
BEGIN
  IF position('spacer_color' IN def) > 0 THEN RETURN; END IF;
  IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
    RAISE EXCEPTION 'submit_configuration does not look as expected; patch it by hand';
  END IF;
  def := replace(def, a, a || ' ''spacer_color'', NULLIF(v_spacer->>''color'', ''''),');
  EXECUTE def;
END
$patch$;

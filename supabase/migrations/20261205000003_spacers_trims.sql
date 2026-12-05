-- ============================================================
-- 20261205000003_spacers_trims.sql
--
-- Two new parts of the window in the price list:
--   * spacers between the panes of the glass unit (TGI, aluminium …): purchase price per metre of
--     pane edge, once for every gap (double glass 1, triple glass 2). The first spacer is the
--     standard one and is in the window price; the others are a surcharge in the configurator.
--   * finishing strips round the window (cover the joint with the wall): purchase price per metre
--     over the window perimeter 2 × (width + height). Not included; the customer adds one.
--
-- The server-side price has to count them too, or the configurator's price would differ from the app's.
-- The functions are patched in place from their own definitions, so nothing else in them can drift.
-- Re-runnable. Run 20261205000001 and 20261205000002 first. Paste into the SQL editor of the
-- Fenestio project (not `supabase db push`).
-- ============================================================

-- ── 1. the price of one window: the edge length of all panes, and a 'spacer' item priced over it ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('window_spec_price(window_systems,jsonb,jsonb,integer,integer,numeric,numeric,numeric,numeric,jsonb)'::regprocedure);
  a1  text := '  glass   numeric := 0;';
  a2  text := '      glass := glass + GREATEST((r.cw + 2 * reb) * (r.ch + 2 * reb) / 1000000.0, gmin);';
  a3  text := '      IF gw > 0 AND gh > 0 THEN glass := glass + GREATEST((gw + 2 * reb) * (gh + 2 * reb) / 1000000.0, gmin); END IF;';
  a4  text := 'CASE WHEN it->>''unit'' = ''tilt_sash'' THEN';
  a   text;
BEGIN
  IF position('gedge' IN def) > 0 THEN RETURN; END IF;
  FOREACH a IN ARRAY ARRAY[a1, a2, a3, a4] LOOP
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION 'window_spec_price does not look as expected (%); patch it by hand', a;
    END IF;
  END LOOP;
  -- edge length of all panes (mm), the pane reaching into the rebate on every side
  def := replace(def, a1, a1 || E'\n  gedge   numeric := 0;');
  def := replace(def, a2, a2 || E'\n      gedge := gedge + 2 * (r.cw + r.ch + 4 * reb);');
  def := replace(def, a3, a3 || E'\n      IF gw > 0 AND gh > 0 THEN gedge := gedge + 2 * (gw + gh + 4 * reb); END IF;');
  -- spacer: €/m × number of gaps × edge length of all panes
  def := replace(def, a4, 'CASE WHEN it->>''unit'' = ''spacer'' THEN COALESCE((it->>''cost_m'')::numeric, 0) * COALESCE((it->>''gaps'')::numeric, 1) * gedge / 1000.0
           WHEN it->>''unit'' = ''tilt_sash'' THEN');
  EXECUTE def;
END
$patch$;

-- ── 2. the enquiry from the configurator: the chosen spacer (or the standard one) and strip ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  a_decl  text := '  v_screen     jsonb;';
  a_reset text := 'SELECT g INTO v_glass FROM jsonb_array_elements(';
  a_look  text := 'v_handle := COALESCE(v_handle, c.window_pricing->''handles''->0);';
  a_items text := 'UNION ALL SELECT v_screen';
  a_win   text := '0, ''[]''::jsonb);';
  a_desc  text := 'COALESCE('', '' || (v_screen->>''name''), '''')';
  a_snap  text := '''vent'', COALESCE((v_item->>''vent'')::boolean, false)';
  a       text;
BEGIN
  IF position('v_spacer' IN def) > 0 THEN RETURN; END IF;
  FOREACH a IN ARRAY ARRAY[a_decl, a_reset, a_look, a_items, a_win, a_desc, a_snap] LOOP
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION 'submit_configuration does not look as expected (%); run 20261128000001 first or patch it by hand', a;
    END IF;
  END LOOP;

  def := replace(def, a_decl, a_decl || E'\n  v_spacer     jsonb;\n  v_trim       jsonb;');
  def := replace(def, a_reset, 'v_spacer := NULL; v_trim := NULL;
      ' || a_reset);
  -- spacer: the chosen one or the first (standard) one; strip: only when chosen
  def := replace(def, a_look, a_look || '
      SELECT x INTO v_spacer FROM jsonb_array_elements(COALESCE(c.window_pricing->''spacers'', ''[]''::jsonb)) x WHERE x->>''id'' = v_item->>''spacer'' LIMIT 1;
      v_spacer := COALESCE(v_spacer, c.window_pricing->''spacers''->0);
      SELECT x INTO v_trim FROM jsonb_array_elements(COALESCE(c.window_pricing->''trims'', ''[]''::jsonb)) x WHERE x->>''id'' = v_item->>''trim'' LIMIT 1;');
  -- both ride along as billed items of the window: the spacer over the pane edges, the strip over the perimeter
  def := replace(def, a_items, a_items || '
                     UNION ALL SELECT CASE WHEN v_spacer IS NOT NULL THEN jsonb_build_object(''unit'', ''spacer'',
                       ''cost_m'', COALESCE((v_spacer->>''cost_m'')::numeric, 0), ''gaps'', GREATEST(1, COALESCE((v_glass->>''layers'')::integer, 2) - 1)) END
                     UNION ALL SELECT CASE WHEN v_trim IS NOT NULL THEN jsonb_build_object(''unit'', ''window'',
                       ''per_w'', 2 * COALESCE((v_trim->>''cost_m'')::numeric, 0), ''per_h'', 2 * COALESCE((v_trim->>''cost_m'')::numeric, 0)) END');
  -- the window alone keeps the standard spacer with the standard glass: it is part of the window
  def := replace(def, a_win, '0, CASE WHEN c.window_pricing->''spacers''->0 IS NOT NULL THEN jsonb_build_array(jsonb_build_object(''unit'', ''spacer'',
                    ''cost_m'', COALESCE((c.window_pricing->''spacers''->0->>''cost_m'')::numeric, 0),
                    ''gaps'', GREATEST(1, COALESCE((c.window_pricing->''glass''->0->>''layers'')::integer, (v_glass->>''layers'')::integer, 2) - 1))) ELSE ''[]''::jsonb END);');
  -- written into the line's description and the frozen copy on the line
  def := replace(def, a_desc, a_desc || ' || COALESCE('', distančnik '' || (v_spacer->>''name'') || COALESCE('' ('' || NULLIF(v_spacer->>''color'', '''') || '')'', ''''), '''')
            || COALESCE('', zaključna letvica '' || (v_trim->>''name''), '''')');
  def := replace(def, a_snap, a_snap || ',
                               ''spacer'', v_spacer->>''name'', ''trim'', v_trim->>''name''');
  EXECUTE def;
END
$patch$;

-- ── 3. what the configurator is told: both lists, the price with the margin folded in ──
DO $patch$
DECLARE
  fn  text;
  def text;
  a   text := 'FROM jsonb_array_elements(COALESCE(c.window_pricing->''sills'', ''[]''::jsonb)) WITH ORDINALITY AS t(x, i)),';
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_configurator(text)', 'get_configurator_internal()'] LOOP
    def := pg_get_functiondef(fn::regprocedure);
    IF position('''spacers''' IN def) > 0 THEN CONTINUE; END IF;
    IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
      RAISE EXCEPTION '% does not look as expected; patch it by hand', fn;
    END IF;
    def := replace(def, a, a || '
      ''spacers'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', x->>''id'', ''name'', x->>''name'', ''color'', x->>''color'', ''description'', x->>''description'',
                  ''cost_m'', CASE WHEN c.configurator_show_prices THEN (COALESCE((x->>''cost_m'')::numeric, 0) * mf) ELSE 0 END) ORDER BY i), ''[]''::jsonb)
                FROM jsonb_array_elements(COALESCE(c.window_pricing->''spacers'', ''[]''::jsonb)) WITH ORDINALITY AS t(x, i)),
      ''trims'', (SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'', x->>''id'', ''name'', x->>''name'', ''color'', x->>''color'', ''description'', x->>''description'',
                  ''width_mm'', x->''width_mm'', ''thickness_mm'', x->''thickness_mm'',
                  ''cost_m'', CASE WHEN c.configurator_show_prices THEN (COALESCE((x->>''cost_m'')::numeric, 0) * mf) ELSE 0 END) ORDER BY i), ''[]''::jsonb)
                FROM jsonb_array_elements(COALESCE(c.window_pricing->''trims'', ''[]''::jsonb)) WITH ORDINALITY AS t(x, i)),');
    EXECUTE def;
  END LOOP;
END
$patch$;

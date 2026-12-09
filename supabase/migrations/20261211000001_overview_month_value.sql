-- The twelve months behind the panel's chart carry the value of the quotes too, not only how many
-- there were, so "quotes over time" can be read in euros as well. Everything else about the overview
-- stays as it was; the function is rebuilt from its own definition so nothing can drift.
DO $$
DECLARE src text; out_src text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO src
    FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname = 'public' AND p.proname = 'get_platform_overview'
   LIMIT 1;
  IF src IS NULL THEN RAISE EXCEPTION 'get_platform_overview is not on this database'; END IF;
  IF position('AS value' IN src) > 0 THEN RETURN; END IF;   -- already done

  out_src := replace(src,
    '(SELECT count(*)::integer FROM quotes q    WHERE date_trunc(''month'', q.created_at) = m) AS quotes',
    '(SELECT count(*)::integer FROM quotes q    WHERE date_trunc(''month'', q.created_at) = m) AS quotes,
               (SELECT COALESCE(sum(q.total_net), 0) FROM quotes q WHERE date_trunc(''month'', q.created_at) = m) AS value');
  IF out_src = src THEN RAISE EXCEPTION 'the months in get_platform_overview do not look as expected; add the value by hand'; END IF;
  EXECUTE out_src;
END
$$;

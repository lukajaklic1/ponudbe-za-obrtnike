-- A super admin looking into a company must see THEIR numbers, not an error and not their own.
--
-- Two things were in the way. The report functions refuse anybody outside the company, which is right for a
-- normal user and wrong for the platform owner, who may already read every one of those rows through the
-- super_admin_read policies. And the internal configurator always read the signed-in user's own company,
-- so a super admin would have been shown their own price list under someone else's name — quietly wrong,
-- which is worse than an error.
--
-- Both are patched from the live definitions rather than rewritten here, so none of the bodies can drift.
-- Re-runnable: a second run finds nothing left to replace.

-- ── the reports and the customer figures ────────────────────────────────────
DO $$
DECLARE f record; src text; out_src text; n integer := 0;
BEGIN
  FOR f IN
    SELECT p.oid, p.proname
      FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
     WHERE ns.nspname = 'public'
       AND p.proname IN ('get_quote_dashboard_stats', 'get_quote_trends', 'get_customer_stats')
  LOOP
    src := pg_get_functiondef(f.oid);
    out_src := replace(src,
      'get_my_company_id() IS DISTINCT FROM p_company_id THEN',
      'get_my_company_id() IS DISTINCT FROM p_company_id AND NOT is_super_admin() THEN');
    out_src := replace(out_src,
      'get_my_company_id() != p_company_id THEN',
      'get_my_company_id() != p_company_id AND NOT is_super_admin() THEN');
    IF out_src <> src THEN
      EXECUTE out_src;
      n := n + 1;
      RAISE NOTICE 'odprto za super admina: %', f.proname;
    END IF;
  END LOOP;
  RAISE NOTICE 'popravljenih funkcij: %', n;
END $$;

-- ── the configurator reads the company it is asked about ────────────────────
DO $$
DECLARE src text; out_src text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO src
    FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname = 'public' AND p.proname = 'get_configurator_internal'
     AND p.pronargs = 0;
  IF src IS NULL THEN
    RAISE NOTICE 'get_configurator_internal() brez argumentov ne obstaja — nič za popraviti';
    RETURN;
  END IF;
  out_src := replace(src, 'get_configurator_internal()', 'get_configurator_internal(p_company uuid DEFAULT NULL)');
  -- a company may be named only by the platform owner; everybody else still gets their own
  out_src := replace(out_src,
    'FROM companies WHERE id = get_my_company_id();',
    'FROM companies WHERE id = CASE WHEN p_company IS NOT NULL AND is_super_admin() THEN p_company ELSE get_my_company_id() END;');
  IF out_src = src THEN
    RAISE EXCEPTION 'get_configurator_internal se ni dal popraviti — telo je drugačno, kot je bilo pričakovano';
  END IF;
  EXECUTE out_src;
  -- the old one has to go, or PostgREST cannot tell a no-argument call from the new one
  DROP FUNCTION IF EXISTS get_configurator_internal();
  REVOKE ALL ON FUNCTION get_configurator_internal(uuid) FROM anon;
  GRANT EXECUTE ON FUNCTION get_configurator_internal(uuid) TO authenticated;
  RAISE NOTICE 'get_configurator_internal zdaj sprejme podjetje';
END $$;

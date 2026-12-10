-- ============================================================
-- Fenestio: a read-only check of the database's own defences.
-- Paste it into the Supabase SQL editor and read the five answers.
-- It writes nothing. Run it whenever a migration has been added.
-- ============================================================

-- 1) Tables without row level security. Expected answer: no rows.
--    Any table listed here is readable by every signed-in user of every company.
SELECT 'RLS IS OFF' AS problem, c.relname AS table_name
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
 ORDER BY 1;

-- 2) Tables with RLS on but no policy at all (nobody reads them from the app),
--    and tables that carry company_id but no policy mentioning it.
--    Expected: nothing with a company_id column.
SELECT c.relname AS table_name,
       count(p.polname) AS policies,
       bool_or(pg_get_expr(p.polqual, p.polrelid) ILIKE '%company_id%') AS scoped_by_company,
       EXISTS (SELECT 1 FROM information_schema.columns col
                WHERE col.table_schema = 'public' AND col.table_name = c.relname
                  AND col.column_name = 'company_id') AS has_company_id
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_policy p ON p.polrelid = c.oid
 WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
 GROUP BY c.relname
HAVING count(p.polname) = 0
    OR (NOT bool_or(pg_get_expr(p.polqual, p.polrelid) ILIKE '%company_id%')
        AND EXISTS (SELECT 1 FROM information_schema.columns col
                     WHERE col.table_schema = 'public' AND col.table_name = c.relname
                       AND col.column_name = 'company_id'))
 ORDER BY 1;

-- 3) Policies open to anonymous visitors, and policies that let anybody through.
--    Expected: nothing, or only what the public configurator needs.
SELECT tablename, policyname, cmd, roles::text, qual, with_check
  FROM pg_policies
 WHERE schemaname = 'public'
   AND (roles::text ILIKE '%anon%' OR qual = 'true' OR with_check = 'true')
 ORDER BY tablename, policyname;

-- 4) SECURITY DEFINER functions with no fixed search_path: they run as the owner,
--    so the schema they look things up in must not be the caller's choice.
--    Expected: no rows.
SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS args
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.prosecdef
   AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) cfg WHERE cfg LIKE 'search_path=%')
 ORDER BY 1;

-- 5) What anonymous visitors may call. Expected: get_configurator and
--    submit_configuration (and nothing else that touches company data).
SELECT p.proname AS anon_can_execute, pg_get_function_identity_arguments(p.oid) AS args
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND has_function_privilege('anon', p.oid, 'EXECUTE')
   AND p.prokind = 'f'
 ORDER BY 1;

-- Super admin (Fenestio staff): subscriptions, platform analytics and read-only access to a company.
-- The super admin is set by hand: UPDATE users SET is_super_admin = true WHERE email = '...';
-- Re-runnable.

-- ── subscriptions ────────────────────────────────────────────────────────────
-- plan and its state live on the company; until Stripe is in, the super admin sets them by hand
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'trial';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan_status text NOT NULL DEFAULT 'trial';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan_until timestamptz;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan_note text;

-- ── read-only access to every company ────────────────────────────────────────
-- One extra permissive SELECT policy per table that belongs to a company. Permissive policies are OR-ed,
-- so this only adds reading and touches no policy that is already there. No INSERT/UPDATE/DELETE policy
-- is created anywhere: that is what makes browsing a company read-only in the database itself, whatever
-- the interface may offer.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
       AND EXISTS (SELECT 1 FROM information_schema.columns col
                    WHERE col.table_schema = 'public' AND col.table_name = c.relname
                      AND col.column_name = 'company_id')
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies
                    WHERE schemaname = 'public' AND tablename = t.name AND policyname = 'super_admin_read') THEN
      EXECUTE format('CREATE POLICY super_admin_read ON public.%I FOR SELECT TO authenticated USING (is_super_admin())', t.name);
    END IF;
  END LOOP;
END $$;

-- ── the plan is changed through a function, never through a table policy ─────
CREATE OR REPLACE FUNCTION admin_set_plan(p_company uuid, p_plan text, p_status text, p_until timestamptz, p_note text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_plan NOT IN ('trial', 'basic', 'pro', 'enterprise') THEN RAISE EXCEPTION 'unknown plan %', p_plan; END IF;
  IF p_status NOT IN ('trial', 'active', 'past_due', 'cancelled') THEN RAISE EXCEPTION 'unknown status %', p_status; END IF;
  UPDATE companies SET plan = p_plan, plan_status = p_status, plan_until = p_until, plan_note = p_note
   WHERE id = p_company;
END;
$$;
GRANT EXECUTE ON FUNCTION admin_set_plan(uuid, text, text, timestamptz, text) TO authenticated;

-- ── one row per company for the admin list: who they are and how much they use ─
-- dropped first: later migrations give this function more columns, and a plain replace
-- cannot change what a function returns
DROP FUNCTION IF EXISTS get_platform_companies();
CREATE OR REPLACE FUNCTION get_platform_companies()
RETURNS TABLE (
  id uuid, name text, created_at timestamptz, is_active boolean,
  plan text, plan_status text, plan_until timestamptz,
  users integer, quotes integer, quote_value numeric, web_quotes integer, last_activity timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.name, c.created_at, c.is_active,
         c.plan, c.plan_status, c.plan_until,
         (SELECT count(*)::integer FROM users u WHERE u.company_id = c.id),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id),
         COALESCE((SELECT sum(q.total_net) FROM quotes q WHERE q.company_id = c.id), 0),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id AND q.source = 'configurator'),
         GREATEST(
           (SELECT max(q.updated_at) FROM quotes q WHERE q.company_id = c.id),
           (SELECT max(u.created_at) FROM users u WHERE u.company_id = c.id),
           c.created_at)
    FROM companies c
   WHERE is_super_admin()
   ORDER BY c.created_at DESC;
$$;
GRANT EXECUTE ON FUNCTION get_platform_companies() TO authenticated;

-- ── the numbers on the super admin dashboard ─────────────────────────────────
CREATE OR REPLACE FUNCTION get_platform_overview()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v json;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT json_build_object(
    'companies',        (SELECT count(*) FROM companies),
    'companies_active', (SELECT count(*) FROM companies WHERE is_active),
    'companies_paying', (SELECT count(*) FROM companies WHERE plan_status = 'active'),
    'companies_trial',  (SELECT count(*) FROM companies WHERE plan_status = 'trial'),
    'users',            (SELECT count(*) FROM users WHERE is_active),
    'quotes',           (SELECT count(*) FROM quotes),
    'quotes_30d',       (SELECT count(*) FROM quotes WHERE created_at >= now() - interval '30 days'),
    'quote_value',      (SELECT COALESCE(sum(total_net), 0) FROM quotes),
    'web_quotes',       (SELECT count(*) FROM quotes WHERE source = 'configurator'),
    -- companies that did something in the last 30 days: a quote made or changed
    'active_30d',       (SELECT count(DISTINCT company_id) FROM quotes WHERE updated_at >= now() - interval '30 days'),
    'months',           COALESCE((SELECT json_agg(r ORDER BY r.month) FROM (
                          SELECT to_char(date_trunc('month', c.created_at), 'YYYY-MM') AS month,
                                 count(*)::integer AS companies,
                                 (SELECT count(*)::integer FROM quotes q
                                   WHERE date_trunc('month', q.created_at) = date_trunc('month', c.created_at)) AS quotes
                            FROM companies c
                           WHERE c.created_at >= now() - interval '12 months'
                           GROUP BY 1, date_trunc('month', c.created_at)) r), '[]'::json)
  ) INTO v;
  RETURN v;
END;
$$;
GRANT EXECUTE ON FUNCTION get_platform_overview() TO authenticated;

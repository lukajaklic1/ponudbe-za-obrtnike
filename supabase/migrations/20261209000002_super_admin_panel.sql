-- The super admin panel: a record of what the super admin does, and the numbers the panel reads.
-- Re-runnable.

-- ── what the super admin did ─────────────────────────────────────────────────
-- Looking into a company means reading someone else's business. That is allowed, but it is never silent:
-- every entry, every plan change and every switch is written down here and nothing can delete it from the app.
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_email text,
  action text NOT NULL,
  company_id uuid,
  company_name text,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_company_idx ON admin_audit_log (company_id, created_at DESC);
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_audit_log' AND policyname = 'super_admin_audit_read') THEN
    CREATE POLICY super_admin_audit_read ON admin_audit_log FOR SELECT TO authenticated USING (is_super_admin());
  END IF;
END $$;
-- nobody writes to it directly: admin_log() is the only way in
REVOKE INSERT, UPDATE, DELETE ON admin_audit_log FROM authenticated;

CREATE OR REPLACE FUNCTION admin_log(p_action text, p_company uuid, p_detail jsonb DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO admin_audit_log (actor_id, actor_email, action, company_id, company_name, detail)
  VALUES (auth.uid(),
          (SELECT email FROM users WHERE id = auth.uid()),
          p_action, p_company,
          (SELECT name FROM companies WHERE id = p_company),
          p_detail);
END;
$$;
GRANT EXECUTE ON FUNCTION admin_log(text, uuid, jsonb) TO authenticated;

-- ── the plan, and the switches, go through functions that write to the log ───
-- admin_set_plan now lives in 20261209000003 (it also carries the price), so it is not defined here.

CREATE OR REPLACE FUNCTION admin_set_company_active(p_company uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE companies SET is_active = p_active WHERE id = p_company;
  PERFORM admin_log(CASE WHEN p_active THEN 'company_on' ELSE 'company_off' END, p_company, NULL);
END;
$$;
GRANT EXECUTE ON FUNCTION admin_set_company_active(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION admin_set_user_active(p_user uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_company uuid; v_email text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT company_id, email INTO v_company, v_email FROM users WHERE id = p_user;
  UPDATE users SET is_active = p_active WHERE id = p_user;
  PERFORM admin_log(CASE WHEN p_active THEN 'user_on' ELSE 'user_off' END, v_company, jsonb_build_object('email', v_email));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_set_user_active(uuid, boolean) TO authenticated;

-- ── one row per company, with everything the list and the warnings need ──────
-- get_platform_companies now lives in 20261209000003 (it also carries price, sign-in and invoices).

-- ── the dashboard, for a period and the one before it ────────────────────────
DROP FUNCTION IF EXISTS get_platform_overview();
DROP FUNCTION IF EXISTS get_platform_overview(integer);
CREATE OR REPLACE FUNCTION get_platform_overview(p_days integer DEFAULT 30)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v json; d integer := GREATEST(COALESCE(p_days, 30), 1); t0 timestamptz; t1 timestamptz;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  t0 := now() - make_interval(days => d);          -- the period
  t1 := now() - make_interval(days => d * 2);      -- the period before it, for the comparison
  SELECT json_build_object(
    'days', d,
    'companies',        (SELECT count(*) FROM companies),
    'companies_active', (SELECT count(*) FROM companies WHERE is_active),
    'companies_paying', (SELECT count(*) FROM companies WHERE plan_status = 'active'),
    'companies_trial',  (SELECT count(*) FROM companies WHERE plan_status = 'trial'),
    'companies_past_due',(SELECT count(*) FROM companies WHERE plan_status = 'past_due'),
    'companies_cancelled',(SELECT count(*) FROM companies WHERE plan_status = 'cancelled'),
    'users',            (SELECT count(*) FROM users WHERE is_active),
    'quotes',           (SELECT count(*) FROM quotes),
    'quote_value',      (SELECT COALESCE(sum(total_net), 0) FROM quotes),
    'web_quotes',       (SELECT count(*) FROM quotes WHERE source = 'configurator'),
    'published',        (SELECT count(*) FROM companies WHERE configurator_slug IS NOT NULL AND COALESCE(configurator_enabled, false)),
    -- the period itself
    'new_companies',    (SELECT count(*) FROM companies WHERE created_at >= t0),
    'new_users',        (SELECT count(*) FROM users WHERE created_at >= t0),
    'new_quotes',       (SELECT count(*) FROM quotes WHERE created_at >= t0),
    'new_quote_value',  (SELECT COALESCE(sum(total_net), 0) FROM quotes WHERE created_at >= t0),
    'active_companies', (SELECT count(DISTINCT company_id) FROM quotes WHERE updated_at >= t0),
    -- the period before, so every number can say whether it is going up or down
    'prev_companies',   (SELECT count(*) FROM companies WHERE created_at >= t1 AND created_at < t0),
    'prev_users',       (SELECT count(*) FROM users WHERE created_at >= t1 AND created_at < t0),
    'prev_quotes',      (SELECT count(*) FROM quotes WHERE created_at >= t1 AND created_at < t0),
    'prev_quote_value', (SELECT COALESCE(sum(total_net), 0) FROM quotes WHERE created_at >= t1 AND created_at < t0),
    'prev_active_companies', (SELECT count(DISTINCT company_id) FROM quotes WHERE updated_at >= t1 AND updated_at < t0),
    -- twelve months of companies, users and quotes, for the curves
    'months', COALESCE((SELECT json_agg(r ORDER BY r.month) FROM (
        SELECT to_char(m, 'YYYY-MM') AS month,
               (SELECT count(*)::integer FROM companies c WHERE date_trunc('month', c.created_at) = m) AS companies,
               (SELECT count(*)::integer FROM users u     WHERE date_trunc('month', u.created_at) = m) AS users,
               (SELECT count(*)::integer FROM quotes q    WHERE date_trunc('month', q.created_at) = m) AS quotes
          FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
      ) r), '[]'::json)
  ) INTO v;
  RETURN v;
END;
$$;
GRANT EXECUTE ON FUNCTION get_platform_overview(integer) TO authenticated;

-- ── everything one company holds, for a GDPR request or a hand-over ──────────
CREATE OR REPLACE FUNCTION admin_export_company(p_company uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v json;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT json_build_object(
    'exported_at', now(),
    'company',   (SELECT to_json(c) FROM companies c WHERE c.id = p_company),
    'users',     COALESCE((SELECT json_agg(to_json(u)) FROM users u WHERE u.company_id = p_company), '[]'::json),
    'customers', COALESCE((SELECT json_agg(to_json(x)) FROM customers x WHERE x.company_id = p_company), '[]'::json),
    'quotes',    COALESCE((SELECT json_agg(to_json(q)) FROM quotes q WHERE q.company_id = p_company), '[]'::json),
    'quote_lines', COALESCE((SELECT json_agg(to_json(l)) FROM quote_lines l
                              WHERE l.quote_id IN (SELECT id FROM quotes WHERE company_id = p_company)), '[]'::json)
  ) INTO v;
  PERFORM admin_log('export', p_company, NULL);
  RETURN v;
END;
$$;
GRANT EXECUTE ON FUNCTION admin_export_company(uuid) TO authenticated;

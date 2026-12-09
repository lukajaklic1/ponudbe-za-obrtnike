-- Fenestio: migracije, ki še niso pognane na živi bazi (hxgfzxedvrlxgqedpklq).
-- Pognati v Supabase SQL editorju, od zgoraj navzdol. Vse so napisane tako, da jih je varno pognati večkrat.
-- Sestavljeno 2026-12-09.

-- ═══════════════════════════════════════════════════════════════════════
-- 20261208000001_english_names.sql
-- ═══════════════════════════════════════════════════════════════════════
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


-- ═══════════════════════════════════════════════════════════════════════
-- 20261209000001_platform_admin.sql
-- ═══════════════════════════════════════════════════════════════════════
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


-- ═══════════════════════════════════════════════════════════════════════
-- 20261209000002_super_admin_panel.sql
-- ═══════════════════════════════════════════════════════════════════════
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


-- ═══════════════════════════════════════════════════════════════════════
-- 20261209000003_super_admin_billing.sql
-- ═══════════════════════════════════════════════════════════════════════
-- Subscriptions with a price, and the invoices that follow from them.
-- This is Fenestio's own bookkeeping, not e-invoicing: an invoice is written in an accounting tool and
-- recorded here, so the panel knows what was charged, what was sent, what was paid and what is overdue.
-- Re-runnable.

-- ── what a company pays, and how often ───────────────────────────────────────
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan_price numeric(12,2);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS plan_period text NOT NULL DEFAULT 'monthly';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'companies_plan_period_check') THEN
    ALTER TABLE companies ADD CONSTRAINT companies_plan_period_check CHECK (plan_period IN ('monthly', 'yearly'));
  END IF;
END $$;

-- ── the invoices ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  number text NOT NULL,
  status text NOT NULL DEFAULT 'issued',
  issued_at date NOT NULL DEFAULT current_date,
  due_at date NOT NULL DEFAULT (current_date + 8),
  period_from date,
  period_to date,
  amount_net numeric(12,2) NOT NULL DEFAULT 0,
  vat_rate numeric(5,2) NOT NULL DEFAULT 22,
  amount_gross numeric(12,2) GENERATED ALWAYS AS (round(amount_net * (1 + vat_rate / 100), 2)) STORED,
  sent_at date,
  paid_at date,
  paid_amount numeric(12,2),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscription_invoices_status_check') THEN
    ALTER TABLE subscription_invoices ADD CONSTRAINT subscription_invoices_status_check
      CHECK (status IN ('issued', 'sent', 'paid', 'cancelled'));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS subscription_invoices_number_idx ON subscription_invoices (number);
CREATE INDEX IF NOT EXISTS subscription_invoices_company_idx ON subscription_invoices (company_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS subscription_invoices_due_idx ON subscription_invoices (status, due_at);

ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
-- only the super admin sees them, and only through functions does anybody write them
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'subscription_invoices' AND policyname = 'super_admin_invoices_read') THEN
    CREATE POLICY super_admin_invoices_read ON subscription_invoices FOR SELECT TO authenticated USING (is_super_admin());
  END IF;
END $$;
REVOKE INSERT, UPDATE, DELETE ON subscription_invoices FROM authenticated;

-- the next number of the year: 2026-0001, 2026-0002 …
CREATE OR REPLACE FUNCTION admin_next_invoice_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE y text := to_char(now(), 'YYYY'); n integer;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT COALESCE(max(split_part(number, '-', 2)::integer), 0) + 1 INTO n
    FROM subscription_invoices WHERE number LIKE y || '-%';
  RETURN y || '-' || lpad(n::text, 4, '0');
END;
$$;
GRANT EXECUTE ON FUNCTION admin_next_invoice_number() TO authenticated;

-- write an invoice: p_id null creates one, otherwise it changes that one
CREATE OR REPLACE FUNCTION admin_invoice_save(
  p_id uuid, p_company uuid, p_number text, p_issued date, p_due date,
  p_from date, p_to date, p_amount numeric, p_vat numeric, p_note text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_company IS NULL THEN RAISE EXCEPTION 'company is required'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO subscription_invoices (company_id, number, issued_at, due_at, period_from, period_to, amount_net, vat_rate, note)
    VALUES (p_company, COALESCE(NULLIF(p_number, ''), admin_next_invoice_number()),
            COALESCE(p_issued, current_date), COALESCE(p_due, current_date + 8),
            p_from, p_to, COALESCE(p_amount, 0), COALESCE(p_vat, 22), p_note)
    RETURNING id INTO v_id;
    PERFORM admin_log('invoice_new', p_company, jsonb_build_object('amount', p_amount));
  ELSE
    UPDATE subscription_invoices
       SET company_id = p_company, number = COALESCE(NULLIF(p_number, ''), number),
           issued_at = COALESCE(p_issued, issued_at), due_at = COALESCE(p_due, due_at),
           period_from = p_from, period_to = p_to,
           amount_net = COALESCE(p_amount, amount_net), vat_rate = COALESCE(p_vat, vat_rate),
           note = p_note, updated_at = now()
     WHERE id = p_id
     RETURNING id INTO v_id;
    PERFORM admin_log('invoice_edit', p_company, jsonb_build_object('amount', p_amount));
  END IF;
  RETURN v_id;
END;
$$;
GRANT EXECUTE ON FUNCTION admin_invoice_save(uuid, uuid, text, date, date, date, date, numeric, numeric, text) TO authenticated;

-- move an invoice along: issued → sent → paid (or cancelled)
CREATE OR REPLACE FUNCTION admin_invoice_status(p_id uuid, p_status text, p_date date, p_amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_company uuid; v_number text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_status NOT IN ('issued', 'sent', 'paid', 'cancelled') THEN RAISE EXCEPTION 'unknown status %', p_status; END IF;
  SELECT company_id, number INTO v_company, v_number FROM subscription_invoices WHERE id = p_id;
  UPDATE subscription_invoices
     SET status = p_status,
         sent_at = CASE WHEN p_status = 'sent' THEN COALESCE(p_date, current_date)
                        WHEN p_status = 'issued' THEN NULL ELSE sent_at END,
         paid_at = CASE WHEN p_status = 'paid' THEN COALESCE(p_date, current_date) ELSE NULL END,
         paid_amount = CASE WHEN p_status = 'paid' THEN COALESCE(p_amount, amount_gross) ELSE NULL END,
         updated_at = now()
   WHERE id = p_id;
  PERFORM admin_log('invoice_' || p_status, v_company, jsonb_build_object('number', v_number));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_invoice_status(uuid, text, date, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION admin_invoice_delete(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_company uuid; v_number text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT company_id, number INTO v_company, v_number FROM subscription_invoices WHERE id = p_id;
  DELETE FROM subscription_invoices WHERE id = p_id;
  PERFORM admin_log('invoice_delete', v_company, jsonb_build_object('number', v_number));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_invoice_delete(uuid) TO authenticated;

-- ── the plan keeps its price alongside its state ─────────────────────────────
-- the five-argument version has to go, or PostgREST cannot tell the two apart
DROP FUNCTION IF EXISTS admin_set_plan(uuid, text, text, timestamptz, text);
CREATE OR REPLACE FUNCTION admin_set_plan(
  p_company uuid, p_plan text, p_status text, p_until timestamptz, p_note text,
  p_price numeric DEFAULT NULL, p_period text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE was record;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_plan NOT IN ('trial', 'basic', 'pro', 'enterprise') THEN RAISE EXCEPTION 'unknown plan %', p_plan; END IF;
  IF p_status NOT IN ('trial', 'active', 'past_due', 'cancelled') THEN RAISE EXCEPTION 'unknown status %', p_status; END IF;
  IF p_period IS NOT NULL AND p_period NOT IN ('monthly', 'yearly') THEN RAISE EXCEPTION 'unknown period %', p_period; END IF;
  SELECT plan, plan_status, plan_until, plan_price INTO was FROM companies WHERE id = p_company;
  UPDATE companies
     SET plan = p_plan, plan_status = p_status, plan_until = p_until, plan_note = p_note,
         plan_price = COALESCE(p_price, plan_price),
         plan_period = COALESCE(p_period, plan_period)
   WHERE id = p_company;
  PERFORM admin_log('set_plan', p_company, jsonb_build_object(
    'from', jsonb_build_object('plan', was.plan, 'status', was.plan_status, 'until', was.plan_until, 'price', was.plan_price),
    'to',   jsonb_build_object('plan', p_plan, 'status', p_status, 'until', p_until, 'price', p_price)));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_set_plan(uuid, text, text, timestamptz, text, numeric, text) TO authenticated;

-- ── money: what is running, what was invoiced, what came in, what is late ────
CREATE OR REPLACE FUNCTION get_billing_overview(p_days integer DEFAULT 30)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v json; d integer := GREATEST(COALESCE(p_days, 30), 1); t0 date; t1 date;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  t0 := current_date - d;
  t1 := current_date - d * 2;
  SELECT json_build_object(
    'days', d,
    -- what the subscriptions are worth per month, whatever the billing period
    'mrr', (SELECT COALESCE(sum(CASE WHEN plan_period = 'yearly' THEN plan_price / 12 ELSE plan_price END), 0)
              FROM companies WHERE plan_status = 'active' AND plan_price IS NOT NULL),
    'arr', (SELECT COALESCE(sum(CASE WHEN plan_period = 'yearly' THEN plan_price ELSE plan_price * 12 END), 0)
              FROM companies WHERE plan_status = 'active' AND plan_price IS NOT NULL),
    'paying', (SELECT count(*) FROM companies WHERE plan_status = 'active' AND plan_price IS NOT NULL),
    'no_price', (SELECT count(*) FROM companies WHERE plan_status = 'active' AND plan_price IS NULL),
    -- invoices
    'invoiced',      (SELECT COALESCE(sum(amount_gross), 0) FROM subscription_invoices WHERE status <> 'cancelled' AND issued_at >= t0),
    'prev_invoiced', (SELECT COALESCE(sum(amount_gross), 0) FROM subscription_invoices WHERE status <> 'cancelled' AND issued_at >= t1 AND issued_at < t0),
    'paid',          (SELECT COALESCE(sum(COALESCE(paid_amount, amount_gross)), 0) FROM subscription_invoices WHERE status = 'paid' AND paid_at >= t0),
    'prev_paid',     (SELECT COALESCE(sum(COALESCE(paid_amount, amount_gross)), 0) FROM subscription_invoices WHERE status = 'paid' AND paid_at >= t1 AND paid_at < t0),
    'open_amount',   (SELECT COALESCE(sum(amount_gross), 0) FROM subscription_invoices WHERE status IN ('issued', 'sent')),
    'open_count',    (SELECT count(*) FROM subscription_invoices WHERE status IN ('issued', 'sent')),
    'overdue_amount',(SELECT COALESCE(sum(amount_gross), 0) FROM subscription_invoices WHERE status IN ('issued', 'sent') AND due_at < current_date),
    'overdue_count', (SELECT count(*) FROM subscription_invoices WHERE status IN ('issued', 'sent') AND due_at < current_date),
    'paid_total',    (SELECT COALESCE(sum(COALESCE(paid_amount, amount_gross)), 0) FROM subscription_invoices WHERE status = 'paid'),
    -- how long it takes customers to pay, on average, over the last year
    'avg_days_to_pay', (SELECT round(avg(paid_at - issued_at)) FROM subscription_invoices
                         WHERE status = 'paid' AND paid_at >= current_date - 365),
    -- twelve months of invoiced and paid, for the curve
    'months', COALESCE((SELECT json_agg(r ORDER BY r.month) FROM (
        SELECT to_char(m, 'YYYY-MM') AS month,
               (SELECT COALESCE(sum(i.amount_gross), 0) FROM subscription_invoices i
                 WHERE i.status <> 'cancelled' AND date_trunc('month', i.issued_at) = m) AS invoiced,
               (SELECT COALESCE(sum(COALESCE(i.paid_amount, i.amount_gross)), 0) FROM subscription_invoices i
                 WHERE i.status = 'paid' AND date_trunc('month', i.paid_at) = m) AS paid
          FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
      ) r), '[]'::json)
  ) INTO v;
  RETURN v;
END;
$$;
GRANT EXECUTE ON FUNCTION get_billing_overview(integer) TO authenticated;

-- ── the invoice list, with the company's name beside it ──────────────────────
CREATE OR REPLACE FUNCTION get_platform_invoices()
RETURNS TABLE (
  id uuid, company_id uuid, company_name text, number text, status text,
  issued_at date, due_at date, sent_at date, paid_at date,
  period_from date, period_to date,
  amount_net numeric, vat_rate numeric, amount_gross numeric, paid_amount numeric, note text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.company_id, c.name, i.number, i.status,
         i.issued_at, i.due_at, i.sent_at, i.paid_at,
         i.period_from, i.period_to,
         i.amount_net, i.vat_rate, i.amount_gross, i.paid_amount, i.note
    FROM subscription_invoices i
    JOIN companies c ON c.id = i.company_id
   WHERE is_super_admin()
   ORDER BY i.issued_at DESC, i.number DESC;
$$;
GRANT EXECUTE ON FUNCTION get_platform_invoices() TO authenticated;

-- ── the company list also carries the price and when its people last signed in ─
DROP FUNCTION IF EXISTS get_platform_companies();
CREATE OR REPLACE FUNCTION get_platform_companies()
RETURNS TABLE (
  id uuid, name text, created_at timestamptz, is_active boolean, email text, phone text,
  plan text, plan_status text, plan_until timestamptz, plan_note text,
  plan_price numeric, plan_period text,
  users integer, quotes integer, quote_value numeric, web_quotes integer, enquiries integer,
  last_quote_at timestamptz, last_activity timestamptz, last_sign_in timestamptz,
  published boolean, onboarding_done boolean,
  invoiced numeric, paid numeric, overdue integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.name, c.created_at, c.is_active, c.email, c.phone,
         c.plan, c.plan_status, c.plan_until, c.plan_note,
         c.plan_price, c.plan_period,
         (SELECT count(*)::integer FROM users u WHERE u.company_id = c.id),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id),
         COALESCE((SELECT sum(q.total_net) FROM quotes q WHERE q.company_id = c.id), 0),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id AND q.source = 'configurator'),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id AND q.status = 'enquiry'),
         (SELECT max(q.created_at) FROM quotes q WHERE q.company_id = c.id),
         GREATEST(
           (SELECT max(q.updated_at) FROM quotes q WHERE q.company_id = c.id),
           (SELECT max(u.created_at) FROM users u WHERE u.company_id = c.id),
           c.created_at),
         (SELECT max(a.last_sign_in_at) FROM auth.users a
           WHERE a.id IN (SELECT u.id FROM users u WHERE u.company_id = c.id)),
         (c.configurator_slug IS NOT NULL AND COALESCE(c.configurator_enabled, false)),
         COALESCE((c.window_pricing #>> '{onboarding,done}')::boolean, false),
         COALESCE((SELECT sum(i.amount_gross) FROM subscription_invoices i WHERE i.company_id = c.id AND i.status <> 'cancelled'), 0),
         COALESCE((SELECT sum(COALESCE(i.paid_amount, i.amount_gross)) FROM subscription_invoices i WHERE i.company_id = c.id AND i.status = 'paid'), 0),
         (SELECT count(*)::integer FROM subscription_invoices i
           WHERE i.company_id = c.id AND i.status IN ('issued', 'sent') AND i.due_at < current_date)
    FROM companies c
   WHERE is_super_admin()
   ORDER BY c.created_at DESC;
$$;
GRANT EXECUTE ON FUNCTION get_platform_companies() TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════
-- 20261209000004_super_admin_read_company_data.sql
-- ═══════════════════════════════════════════════════════════════════════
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


-- ═══════════════════════════════════════════════════════════════════════
-- 20261209000005_lock_privileged_columns.sql
-- ═══════════════════════════════════════════════════════════════════════
-- Nobody gives themselves rights by writing to a table.
--
-- RLS decides which ROWS a user may write, never which COLUMNS. The policies on users and companies let a
-- person edit their own row, so until now a signed-in user could send one request to PostgREST and set
-- users.is_super_admin = true on themselves — the whole platform, from any customer's account. The same
-- gap let a company admin set their own plan to enterprise and stop paying.
--
-- These two triggers close it. The privileged columns may change only through a SECURITY DEFINER function
-- (which runs as the table owner and does its own checks) or in the SQL editor; a request coming straight
-- from the app arrives as the role 'authenticated' or 'anon' and is refused.
-- Re-runnable.

CREATE OR REPLACE FUNCTION guard_user_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- not a direct request from the app: a checked function or the SQL editor is doing this
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    RAISE EXCEPTION 'is_super_admin se ne spreminja iz aplikacije';
  END IF;
  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'is_admin se spreminja samo prek set_user_admin';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'is_active se spreminja samo prek set_user_active';
  END IF;
  IF NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    RAISE EXCEPTION 'uporabnika ni mogoče prestaviti v drugo podjetje';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'id se ne spreminja';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_user_columns ON users;
CREATE TRIGGER guard_user_columns BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION guard_user_columns();

CREATE OR REPLACE FUNCTION guard_company_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NEW.plan IS DISTINCT FROM OLD.plan
     OR NEW.plan_status IS DISTINCT FROM OLD.plan_status
     OR NEW.plan_until IS DISTINCT FROM OLD.plan_until
     OR NEW.plan_note IS DISTINCT FROM OLD.plan_note
     OR NEW.plan_price IS DISTINCT FROM OLD.plan_price
     OR NEW.plan_period IS DISTINCT FROM OLD.plan_period THEN
    RAISE EXCEPTION 'naročnino ureja samo Fenestio';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'is_active se spreminja samo prek admin_set_company_active';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_company_columns ON companies;
CREATE TRIGGER guard_company_columns BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION guard_company_columns();


-- ═══════════════════════════════════════════════════════════════════════
-- 20261210000001_terms_acceptance.sql
-- ═══════════════════════════════════════════════════════════════════════
-- Accepting the terms is recorded, not assumed.
--
-- Registration now asks for a tick, and what was accepted travels with the account: the version of the
-- terms and the moment they were accepted. The row in users does not exist yet while someone signs up,
-- so the app first keeps it in the sign-up metadata and writes it here at the first onboarding step.
-- Re-runnable.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_version     text;

COMMENT ON COLUMN public.users.terms_accepted_at IS 'When this person accepted the terms of service and the privacy policy.';
COMMENT ON COLUMN public.users.terms_version     IS 'Which published version of those two documents they accepted.';

-- The record is written once. The app may fill it in when it is empty; changing or clearing it from the
-- app is refused, so a consent cannot be rewritten later (the same guard as for the privileged columns).
CREATE OR REPLACE FUNCTION guard_user_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    RAISE EXCEPTION 'is_super_admin se ne spreminja iz aplikacije';
  END IF;
  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'is_admin se spreminja samo prek set_user_admin';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'is_active se spreminja samo prek set_user_active';
  END IF;
  IF NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    RAISE EXCEPTION 'uporabnika ni mogoče prestaviti v drugo podjetje';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'id se ne spreminja';
  END IF;
  IF OLD.terms_accepted_at IS NOT NULL
     AND (NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
          OR NEW.terms_version IS DISTINCT FROM OLD.terms_version) THEN
    RAISE EXCEPTION 'sprejem pogojev se ne spreminja iz aplikacije';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_user_columns ON users;
CREATE TRIGGER guard_user_columns BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION guard_user_columns();


-- ═══════════════════════════════════════════════════════════════════════
-- 20261210000002_plan_limits.sql
-- ═══════════════════════════════════════════════════════════════════════
-- The plan's limits, enforced where they cannot be talked around, and set per company from the panel.
--
-- The rule the whole thing is built on: the configurator never stops. A window maker must not lose a
-- customer's enquiry because of our invoice, so a quote that arrives through the public configurator is
-- always accepted. What the allowance does instead is hold back the work: once a company has used up its
-- month, nobody there can start a quote by hand, and the app shows the quotes over the allowance locked.
--
-- submit_configuration and the other public paths are SECURITY DEFINER, so they come in as the table's
-- owner; only a request made straight from a signed-in app session arrives as 'authenticated'. That is
-- exactly the line this trigger draws.
-- Re-runnable.

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS quota_quotes integer,
  ADD COLUMN IF NOT EXISTS quota_users  integer;

COMMENT ON COLUMN public.companies.quota_quotes IS 'Quotes a month for this company; NULL means the plan''s own number.';
COMMENT ON COLUMN public.companies.quota_users  IS 'People who may work in this company; NULL means the plan''s own number.';

-- ── what a plan carries ──────────────────────────────────────────────────────
-- The stored keys are older than the names on the website: basic = Starter, pro = Professional,
-- enterprise = Business. A trial gets the Professional numbers, so the product shows what it can do.
CREATE OR REPLACE FUNCTION plan_quota_quotes(p_company uuid)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(c.quota_quotes, CASE c.plan
           WHEN 'basic' THEN 20 WHEN 'pro' THEN 100 WHEN 'enterprise' THEN 300 ELSE 100 END)
    FROM companies c WHERE c.id = p_company;
$$;

CREATE OR REPLACE FUNCTION plan_quota_users(p_company uuid)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(c.quota_users, CASE c.plan
           WHEN 'basic' THEN 1 WHEN 'pro' THEN 5 WHEN 'enterprise' THEN 15 ELSE 5 END)
    FROM companies c WHERE c.id = p_company;
$$;

-- ── a quote started by hand, over the month's allowance ──────────────────────
CREATE OR REPLACE FUNCTION enforce_quote_quota()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE used integer; allowed integer;
BEGIN
  -- the configurator and every other checked function run as the owner: they are never stopped
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF NEW.source IS NOT DISTINCT FROM 'configurator' THEN RETURN NEW; END IF;

  allowed := plan_quota_quotes(NEW.company_id);
  SELECT count(*) INTO used FROM quotes q
   WHERE q.company_id = NEW.company_id
     AND q.created_at >= date_trunc('month', now());
  IF used >= allowed THEN
    RAISE EXCEPTION 'Mesečna meja paketa je dosežena (% ponudb). Povpraševanja iz konfiguratorja prihajajo naprej.', allowed
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_quote_quota ON quotes;
CREATE TRIGGER enforce_quote_quota BEFORE INSERT ON quotes
  FOR EACH ROW EXECUTE FUNCTION enforce_quote_quota();

-- ── one more person than the plan carries ────────────────────────────────────
-- This one holds for the invitation functions too (they are SECURITY DEFINER), because a company must not
-- end up with more people than it pays for. The first person of a company is the owner being created.
CREATE OR REPLACE FUNCTION enforce_user_quota()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE used integer; allowed integer;
BEGIN
  SELECT count(*) INTO used FROM users u WHERE u.company_id = NEW.company_id AND COALESCE(u.is_active, true);
  IF used = 0 THEN RETURN NEW; END IF;
  allowed := plan_quota_users(NEW.company_id);
  IF used >= allowed THEN
    RAISE EXCEPTION 'Paket vključuje % uporabnikov. Za več uporabnikov nadgradite paket.', allowed
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_user_quota ON users;
CREATE TRIGGER enforce_user_quota BEFORE INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION enforce_user_quota();

-- ── the limits are ours to set, like the plan ────────────────────────────────
CREATE OR REPLACE FUNCTION guard_company_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NEW.plan IS DISTINCT FROM OLD.plan
     OR NEW.plan_status IS DISTINCT FROM OLD.plan_status
     OR NEW.plan_until IS DISTINCT FROM OLD.plan_until
     OR NEW.plan_note IS DISTINCT FROM OLD.plan_note
     OR NEW.plan_price IS DISTINCT FROM OLD.plan_price
     OR NEW.plan_period IS DISTINCT FROM OLD.plan_period
     OR NEW.quota_quotes IS DISTINCT FROM OLD.quota_quotes
     OR NEW.quota_users IS DISTINCT FROM OLD.quota_users THEN
    RAISE EXCEPTION 'naročnino ureja samo Fenestio';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'is_active se spreminja samo prek admin_set_company_active';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_company_columns ON companies;
CREATE TRIGGER guard_company_columns BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION guard_company_columns();

-- ── the panel sets them ──────────────────────────────────────────────────────
-- NULL in either field puts the company back on its plan's own number.
CREATE OR REPLACE FUNCTION admin_set_quota(p_company uuid, p_quotes integer, p_users integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE was record;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF p_quotes IS NOT NULL AND p_quotes < 1 THEN RAISE EXCEPTION 'meja ponudb mora biti vsaj 1'; END IF;
  IF p_users IS NOT NULL AND p_users < 1 THEN RAISE EXCEPTION 'meja uporabnikov mora biti vsaj 1'; END IF;
  SELECT quota_quotes, quota_users INTO was FROM companies WHERE id = p_company;
  UPDATE companies SET quota_quotes = p_quotes, quota_users = p_users WHERE id = p_company;
  PERFORM admin_log('set_quota', p_company, jsonb_build_object(
    'from', jsonb_build_object('quotes', was.quota_quotes, 'users', was.quota_users),
    'to',   jsonb_build_object('quotes', p_quotes, 'users', p_users)));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_set_quota(uuid, integer, integer) TO authenticated;

-- ── the panel's list: the allowance, what was used, and who went over ────────
DROP FUNCTION IF EXISTS get_platform_companies();
CREATE OR REPLACE FUNCTION get_platform_companies()
RETURNS TABLE (
  id uuid, name text, created_at timestamptz, is_active boolean, email text, phone text,
  plan text, plan_status text, plan_until timestamptz, plan_note text,
  plan_price numeric, plan_period text,
  users integer, quotes integer, quote_value numeric, web_quotes integer, enquiries integer,
  last_quote_at timestamptz, last_activity timestamptz, last_sign_in timestamptz,
  published boolean, onboarding_done boolean,
  invoiced numeric, paid numeric, overdue integer,
  quota_quotes integer, quota_users integer,
  quotes_month integer, quotes_prev_month integer, over_quota boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.name, c.created_at, c.is_active, c.email, c.phone,
         c.plan, c.plan_status, c.plan_until, c.plan_note,
         c.plan_price, c.plan_period,
         (SELECT count(*)::integer FROM users u WHERE u.company_id = c.id),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id),
         COALESCE((SELECT sum(q.total_net) FROM quotes q WHERE q.company_id = c.id), 0),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id AND q.source = 'configurator'),
         (SELECT count(*)::integer FROM quotes q WHERE q.company_id = c.id AND q.status = 'enquiry'),
         (SELECT max(q.created_at) FROM quotes q WHERE q.company_id = c.id),
         GREATEST(
           (SELECT max(q.updated_at) FROM quotes q WHERE q.company_id = c.id),
           (SELECT max(u.created_at) FROM users u WHERE u.company_id = c.id),
           c.created_at),
         (SELECT max(a.last_sign_in_at) FROM auth.users a
           WHERE a.id IN (SELECT u.id FROM users u WHERE u.company_id = c.id)),
         (c.configurator_slug IS NOT NULL AND COALESCE(c.configurator_enabled, false)),
         COALESCE((c.window_pricing #>> '{onboarding,done}')::boolean, false),
         COALESCE((SELECT sum(i.amount_gross) FROM subscription_invoices i WHERE i.company_id = c.id AND i.status <> 'cancelled'), 0),
         COALESCE((SELECT sum(COALESCE(i.paid_amount, i.amount_gross)) FROM subscription_invoices i WHERE i.company_id = c.id AND i.status = 'paid'), 0),
         (SELECT count(*)::integer FROM subscription_invoices i
           WHERE i.company_id = c.id AND i.status IN ('issued', 'sent') AND i.due_at < current_date),
         c.quota_quotes, c.quota_users,
         (SELECT count(*)::integer FROM quotes q
           WHERE q.company_id = c.id AND q.created_at >= date_trunc('month', now())),
         (SELECT count(*)::integer FROM quotes q
           WHERE q.company_id = c.id
             AND q.created_at >= date_trunc('month', now()) - interval '1 month'
             AND q.created_at <  date_trunc('month', now())),
         ((SELECT count(*) FROM quotes q
            WHERE q.company_id = c.id AND q.created_at >= date_trunc('month', now()))
          >= plan_quota_quotes(c.id))
    FROM companies c
   WHERE is_super_admin()
   ORDER BY c.created_at DESC;
$$;
GRANT EXECUTE ON FUNCTION get_platform_companies() TO authenticated;



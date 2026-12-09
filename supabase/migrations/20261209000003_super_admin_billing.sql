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

-- 20261214000001_plan_requests.sql
--
-- Choosing a plan, the way Fenestio sells it today: no card, no automatic payment.
--
--   1. A company admin picks a plan (and monthly or yearly) in the app. That is a request, nothing more.
--   2. The super admin sees it in the panel, writes the proforma from it (amount from the price list).
--   3. The company pays; the super admin marks the proforma paid — and the plan switches on by itself.
--      (Or the super admin approves the request straight away, for a deal settled some other way.)
--
-- Alongside it the trial gets a real end: 14 days from the day the company is made, counted on the
-- server. When it ends nothing is lost and nobody is locked out: the company reads everything it has,
-- it cannot make a new quote and its configurator comes off the web until a plan is chosen.
--
-- Safe to run twice.

-- ── the trial: a start and an end, set by the database ───────────────────────
ALTER TABLE companies ADD COLUMN IF NOT EXISTS trial_from timestamptz;

CREATE OR REPLACE FUNCTION start_company_trial()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- a company made from the app always starts on the 14-day trial, whatever the client sent
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.plan := 'trial';
    NEW.plan_status := 'trial';
    NEW.plan_until := now() + interval '14 days';
    NEW.trial_from := now();
  ELSIF COALESCE(NEW.plan_status, 'trial') = 'trial' THEN
    NEW.trial_from := COALESCE(NEW.trial_from, now());
    NEW.plan_until := COALESCE(NEW.plan_until, NEW.trial_from + interval '14 days');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS start_company_trial ON companies;
CREATE TRIGGER start_company_trial BEFORE INSERT ON companies
  FOR EACH ROW EXECUTE FUNCTION start_company_trial();

-- trials that never had an end get 14 days from today (they never saw a countdown, so it starts now);
-- the platform's own company — the one a super admin belongs to — is left without an end
UPDATE companies c
   SET trial_from = now(), plan_until = now() + interval '14 days'
 WHERE c.plan_status = 'trial' AND c.plan_until IS NULL
   AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.is_super_admin);
UPDATE companies
   SET trial_from = plan_until - interval '14 days'
 WHERE plan_status = 'trial' AND trial_from IS NULL AND plan_until IS NOT NULL;

-- ── after the date: "expired", which reads but does not make ─────────────────
-- A lapsed trial or a lapsed paid period used to become "cancelled", which closed the app entirely.
-- It now becomes "expired": everything stays readable, new quotes and the configurator wait for a plan.
CREATE OR REPLACE FUNCTION company_is_live(p_company uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT c.is_active
     AND c.plan_status NOT IN ('cancelled', 'deleted', 'expired')
     AND (c.plan_until IS NULL OR c.plan_until >= now())
    FROM companies c WHERE c.id = p_company;
$$;
GRANT EXECUTE ON FUNCTION company_is_live(uuid) TO authenticated, anon;

CREATE OR REPLACE FUNCTION expire_lapsed_subscriptions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE companies SET
    plan_status = 'expired',
    configurator_enabled = false,
    updated_at = now()
  WHERE plan_status IN ('trial', 'past_due')
    AND plan_until IS NOT NULL
    AND plan_until < now();
END;
$$;
GRANT EXECUTE ON FUNCTION expire_lapsed_subscriptions() TO authenticated;

-- the panel may set the new state by hand too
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
  IF p_status NOT IN ('trial', 'active', 'past_due', 'expired', 'cancelled') THEN RAISE EXCEPTION 'unknown status %', p_status; END IF;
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

-- ── the price list, as the website sells it (net, without VAT) ───────────────
-- monthly: the month's price · yearly: the whole year at the lower monthly rate
CREATE OR REPLACE FUNCTION plan_list_price(p_plan text, p_period text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_period = 'yearly' THEN CASE p_plan WHEN 'basic' THEN 49 WHEN 'pro' THEN 119 WHEN 'enterprise' THEN 249 END * 12
    ELSE CASE p_plan WHEN 'basic' THEN 59 WHEN 'pro' THEN 149 WHEN 'enterprise' THEN 299 END
  END::numeric;
$$;
GRANT EXECUTE ON FUNCTION plan_list_price(text, text) TO authenticated;

-- ── requests ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS plan_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan text NOT NULL,
  period text NOT NULL DEFAULT 'monthly',
  -- pending → invoiced (a proforma is out) → approved; or rejected / cancelled on the way
  status text NOT NULL DEFAULT 'pending',
  price numeric(12,2),
  note text,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  invoice_id uuid REFERENCES subscription_invoices(id) ON DELETE SET NULL,
  decided_at timestamptz,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plan_requests_plan_check') THEN
    ALTER TABLE plan_requests ADD CONSTRAINT plan_requests_plan_check CHECK (plan IN ('basic', 'pro', 'enterprise'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plan_requests_period_check') THEN
    ALTER TABLE plan_requests ADD CONSTRAINT plan_requests_period_check CHECK (period IN ('monthly', 'yearly'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plan_requests_status_check') THEN
    ALTER TABLE plan_requests ADD CONSTRAINT plan_requests_status_check
      CHECK (status IN ('pending', 'invoiced', 'approved', 'rejected', 'cancelled'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS plan_requests_company_idx ON plan_requests (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS plan_requests_open_idx ON plan_requests (status) WHERE status IN ('pending', 'invoiced');

ALTER TABLE plan_requests ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  -- a company reads its own requests, the super admin reads all; nobody writes them but the functions below
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'plan_requests' AND policyname = 'plan_requests_read') THEN
    CREATE POLICY plan_requests_read ON plan_requests FOR SELECT TO authenticated
      USING (is_super_admin() OR company_id = (SELECT u.company_id FROM users u WHERE u.id = auth.uid()));
  END IF;
END $$;
REVOKE INSERT, UPDATE, DELETE ON plan_requests FROM authenticated, anon;

/** A company admin asks for a plan. An earlier open request is replaced, unless its proforma is out. */
CREATE OR REPLACE FUNCTION request_plan(p_plan text, p_period text DEFAULT 'monthly', p_note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE me record; v_id uuid; v_out record;
BEGIN
  SELECT u.id, u.company_id, u.is_admin INTO me FROM users u WHERE u.id = auth.uid();
  IF me.company_id IS NULL THEN RAISE EXCEPTION 'no company'; END IF;
  IF NOT COALESCE(me.is_admin, false) THEN
    RAISE EXCEPTION 'only an admin' USING HINT = 'Paket lahko izbere samo skrbnik podjetja.';
  END IF;
  IF p_plan NOT IN ('basic', 'pro', 'enterprise') THEN RAISE EXCEPTION 'unknown plan %', p_plan; END IF;
  IF COALESCE(p_period, 'monthly') NOT IN ('monthly', 'yearly') THEN RAISE EXCEPTION 'unknown period %', p_period; END IF;

  SELECT * INTO v_out FROM plan_requests WHERE company_id = me.company_id AND status = 'invoiced' LIMIT 1;
  IF v_out.id IS NOT NULL THEN
    RAISE EXCEPTION 'proforma already issued'
      USING HINT = 'Predračun za izbrani paket je že izdan. Za spremembo paketa nam pišite na info@tce.si.';
  END IF;

  UPDATE plan_requests SET status = 'cancelled', updated_at = now()
   WHERE company_id = me.company_id AND status = 'pending';

  INSERT INTO plan_requests (company_id, plan, period, price, note, requested_by)
  VALUES (me.company_id, p_plan, COALESCE(p_period, 'monthly'), plan_list_price(p_plan, COALESCE(p_period, 'monthly')),
          NULLIF(trim(COALESCE(p_note, '')), ''), me.id)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
GRANT EXECUTE ON FUNCTION request_plan(text, text, text) TO authenticated;

/** The company takes back a request that nobody has acted on yet. */
CREATE OR REPLACE FUNCTION cancel_plan_request(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE me record;
BEGIN
  SELECT u.company_id, u.is_admin INTO me FROM users u WHERE u.id = auth.uid();
  IF NOT COALESCE(me.is_admin, false) THEN RAISE EXCEPTION 'only an admin'; END IF;
  UPDATE plan_requests SET status = 'cancelled', updated_at = now()
   WHERE id = p_id AND company_id = me.company_id AND status = 'pending';
END;
$$;
GRANT EXECUTE ON FUNCTION cancel_plan_request(uuid) TO authenticated;

/**
 * Everything the app shows about the company's subscription, in one call, with the days counted by
 * the server's clock and not by the visitor's.
 */
DROP FUNCTION IF EXISTS my_subscription();
CREATE OR REPLACE FUNCTION my_subscription(p_company uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE c record; v_req jsonb; v_used integer; v_cid uuid;
BEGIN
  SELECT u.company_id INTO v_cid FROM users u WHERE u.id = auth.uid();
  -- a super admin looking into a company from the panel reads that company's subscription
  IF p_company IS NOT NULL AND is_super_admin() THEN v_cid := p_company; END IF;
  IF v_cid IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO c FROM companies WHERE id = v_cid;

  SELECT count(*) INTO v_used FROM quotes q
   WHERE q.company_id = v_cid AND q.created_at >= date_trunc('month', now());

  SELECT jsonb_build_object(
           'id', r.id, 'plan', r.plan, 'period', r.period, 'status', r.status, 'price', r.price,
           'created_at', r.created_at,
           'invoice', CASE WHEN i.id IS NULL THEN NULL ELSE jsonb_build_object(
             'number', i.number, 'amount', i.amount_gross, 'due_at', i.due_at, 'status', i.status, 'file_url', i.file_url) END)
    INTO v_req
    FROM plan_requests r
    LEFT JOIN subscription_invoices i ON i.id = r.invoice_id
   WHERE r.company_id = v_cid AND r.status IN ('pending', 'invoiced')
   ORDER BY r.created_at DESC LIMIT 1;

  RETURN jsonb_build_object(
    'plan', c.plan, 'status', c.plan_status, 'period', c.plan_period, 'price', c.plan_price,
    'trial_from', c.trial_from, 'until', c.plan_until,
    'now', now(),
    'days_left', CASE WHEN c.plan_until IS NULL THEN NULL
                      ELSE GREATEST(0, ceil(extract(epoch FROM (c.plan_until - now())) / 86400))::int END,
    'live', company_is_live(v_cid),
    'quota', plan_quota_quotes(v_cid),
    'used', v_used,
    'request', v_req);
END;
$$;
GRANT EXECUTE ON FUNCTION my_subscription(uuid) TO authenticated;

-- ── the panel: the requests, the proforma, the approval ──────────────────────
CREATE OR REPLACE FUNCTION get_plan_requests()
RETURNS TABLE (
  id uuid, company_id uuid, company_name text, company_plan text, company_status text, company_until timestamptz,
  plan text, period text, status text, price numeric, note text, admin_note text,
  requested_by_name text, requested_by_email text,
  invoice_id uuid, invoice_number text, invoice_status text, invoice_amount numeric, invoice_due date,
  created_at timestamptz, decided_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.company_id, c.name, c.plan, c.plan_status, c.plan_until,
         r.plan, r.period, r.status, r.price, r.note, r.admin_note,
         NULLIF(trim(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), ''), u.email,
         i.id, i.number, i.status, i.amount_gross, i.due_at,
         r.created_at, r.decided_at
    FROM plan_requests r
    JOIN companies c ON c.id = r.company_id
    LEFT JOIN users u ON u.id = r.requested_by
    LEFT JOIN subscription_invoices i ON i.id = r.invoice_id
   WHERE is_super_admin()
   ORDER BY (r.status IN ('pending', 'invoiced')) DESC, r.created_at DESC;
$$;
GRANT EXECUTE ON FUNCTION get_plan_requests() TO authenticated;

/** Write the proforma for a request: the plan's list price for one month or one year, from today. */
CREATE OR REPLACE FUNCTION admin_plan_request_invoice(p_id uuid, p_days integer DEFAULT 8)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record; v_from date; v_to date; v_inv uuid; v_label text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO r FROM plan_requests WHERE id = p_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'request is %', r.status; END IF;

  v_from := current_date;
  v_to := (v_from + CASE WHEN r.period = 'yearly' THEN interval '1 year' ELSE interval '1 month' END)::date;
  v_label := CASE r.plan WHEN 'basic' THEN 'Starter' WHEN 'pro' THEN 'Professional' ELSE 'Business' END;

  INSERT INTO subscription_invoices (company_id, number, kind, status, issued_at, due_at, period_from, period_to, amount_net, vat_rate, note)
  VALUES (r.company_id, admin_next_invoice_number(), 'proforma', 'issued', current_date, current_date + COALESCE(p_days, 8),
          v_from, v_to, COALESCE(r.price, plan_list_price(r.plan, r.period)), 22,
          'Naročnina Fenestio ' || v_label || (CASE WHEN r.period = 'yearly' THEN ', letno' ELSE ', mesečno' END)
            || ', ' || to_char(v_from, 'DD.MM.YYYY') || '–' || to_char(v_to, 'DD.MM.YYYY'))
  RETURNING id INTO v_inv;

  UPDATE plan_requests SET status = 'invoiced', invoice_id = v_inv, updated_at = now() WHERE id = p_id;
  PERFORM admin_log('plan_request_invoice', r.company_id, jsonb_build_object('request', p_id, 'plan', r.plan, 'period', r.period, 'invoice', v_inv));
  RETURN v_inv;
END;
$$;
GRANT EXECUTE ON FUNCTION admin_plan_request_invoice(uuid, integer) TO authenticated;

/** Put a request's plan on the company. Used by the approval and by a paid proforma alike. */
CREATE OR REPLACE FUNCTION apply_plan_request(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record; c record; v_until timestamptz; v_inv record;
BEGIN
  SELECT * INTO r FROM plan_requests WHERE id = p_id;
  IF r.id IS NULL OR r.status NOT IN ('pending', 'invoiced') THEN RETURN; END IF;
  SELECT * INTO c FROM companies WHERE id = r.company_id;
  SELECT * INTO v_inv FROM subscription_invoices WHERE id = r.invoice_id;

  -- the period the proforma was for; without one, a month or a year from today (or from a later paid date)
  v_until := COALESCE(v_inv.period_to::timestamptz,
                      GREATEST(now(), COALESCE(CASE WHEN c.plan_status = 'active' THEN c.plan_until END, now()))
                        + CASE WHEN r.period = 'yearly' THEN interval '1 year' ELSE interval '1 month' END);

  UPDATE companies
     SET plan = r.plan, plan_status = 'active',
         plan_price = COALESCE(r.price, plan_list_price(r.plan, r.period)), plan_period = r.period,
         plan_until = GREATEST(COALESCE(CASE WHEN plan_status = 'active' THEN plan_until END, v_until), v_until),
         updated_at = now()
   WHERE id = r.company_id;

  UPDATE plan_requests SET status = 'approved', decided_at = now(), updated_at = now() WHERE id = p_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION apply_plan_request(uuid) FROM PUBLIC, authenticated, anon;

CREATE OR REPLACE FUNCTION admin_plan_request_approve(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO r FROM plan_requests WHERE id = p_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'request not found'; END IF;
  IF r.status NOT IN ('pending', 'invoiced') THEN RAISE EXCEPTION 'request is %', r.status; END IF;
  PERFORM apply_plan_request(p_id);
  PERFORM admin_log('plan_request_approve', r.company_id, jsonb_build_object('request', p_id, 'plan', r.plan, 'period', r.period));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_plan_request_approve(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION admin_plan_request_reject(p_id uuid, p_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO r FROM plan_requests WHERE id = p_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'request not found'; END IF;
  UPDATE plan_requests SET status = 'rejected', admin_note = NULLIF(trim(COALESCE(p_note, '')), ''),
         decided_at = now(), updated_at = now()
   WHERE id = p_id AND status IN ('pending', 'invoiced');
  -- a proforma written for it and not paid goes with it
  UPDATE subscription_invoices SET status = 'cancelled', updated_at = now()
   WHERE id = r.invoice_id AND status IN ('issued', 'sent');
  PERFORM admin_log('plan_request_reject', r.company_id, jsonb_build_object('request', p_id));
END;
$$;
GRANT EXECUTE ON FUNCTION admin_plan_request_reject(uuid, text) TO authenticated;

-- a paid bill carries the subscription on, as before — and a paid proforma of a request switches the plan on
CREATE OR REPLACE FUNCTION admin_invoice_paid_extends() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_req uuid;
BEGIN
  IF NEW.status = 'paid' AND COALESCE(OLD.status, '') <> 'paid' AND NEW.period_to IS NOT NULL THEN
    SELECT id INTO v_req FROM plan_requests WHERE invoice_id = NEW.id AND status = 'invoiced' LIMIT 1;
    IF v_req IS NOT NULL THEN
      PERFORM apply_plan_request(v_req);
    ELSE
      UPDATE companies
         SET plan_until = GREATEST(COALESCE(plan_until, now()), NEW.period_to::timestamptz),
             plan_status = 'active',
             updated_at = now()
       WHERE id = NEW.company_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS admin_invoice_paid_extends ON subscription_invoices;
CREATE TRIGGER admin_invoice_paid_extends AFTER UPDATE ON subscription_invoices
  FOR EACH ROW EXECUTE FUNCTION admin_invoice_paid_extends();

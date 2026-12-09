-- Billing that the app keeps track of, so issuing is a decision and not a search.
--
-- The app knows what every company pays and until when, so it can say by itself which subscriptions
-- fall due next: who, for what period, for how much. From that it writes a proforma (predračun) —
-- not an invoice, which stays with the accountant — the company sees it in the app, pays it, and the
-- payment, once marked, carries their subscription to the end of the period it was for.

ALTER TABLE subscription_invoices ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'invoice';
ALTER TABLE subscription_invoices ADD COLUMN IF NOT EXISTS file_url text;
ALTER TABLE subscription_invoices ADD COLUMN IF NOT EXISTS file_name text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscription_invoices_kind_check') THEN
    ALTER TABLE subscription_invoices ADD CONSTRAINT subscription_invoices_kind_check
      CHECK (kind IN ('proforma', 'invoice'));
  END IF;
END $$;

-- a company reads its own bills, and writes none
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'subscription_invoices' AND policyname = 'company_invoices_read') THEN
    CREATE POLICY company_invoices_read ON subscription_invoices FOR SELECT TO authenticated
      USING (company_id = (SELECT u.company_id FROM users u WHERE u.id = auth.uid()));
  END IF;
END $$;

/**
 * What falls due: every paying company whose period ends within the next fortnight or has ended,
 * and for which no bill covering that period has been written yet.
 */
CREATE OR REPLACE FUNCTION get_billing_due()
RETURNS TABLE (
  company_id uuid, name text, plan text, plan_status text,
  price numeric, period text, period_from date, period_to date, due_at date, days_left integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.name, c.plan, c.plan_status,
         c.plan_price,
         COALESCE(c.plan_period, 'monthly'),
         COALESCE(c.plan_until::date, current_date),
         (COALESCE(c.plan_until::date, current_date)
            + CASE WHEN COALESCE(c.plan_period, 'monthly') = 'yearly' THEN interval '1 year' ELSE interval '1 month' END)::date,
         COALESCE(c.plan_until::date, current_date),
         (COALESCE(c.plan_until::date, current_date) - current_date)
    FROM companies c
   WHERE is_super_admin()
     AND c.is_active
     AND c.plan_status IN ('active', 'past_due', 'trial')
     AND c.plan_price IS NOT NULL AND c.plan_price > 0
     AND COALESCE(c.plan_until::date, current_date) <= current_date + 14
     AND NOT EXISTS (
       SELECT 1 FROM subscription_invoices i
        WHERE i.company_id = c.id
          AND i.status <> 'cancelled'
          AND i.period_from = COALESCE(c.plan_until::date, current_date))
   ORDER BY COALESCE(c.plan_until::date, current_date);
$$;
GRANT EXECUTE ON FUNCTION get_billing_due() TO authenticated;

/** Write the proforma for a company's next period, from what it pays. */
CREATE OR REPLACE FUNCTION admin_proforma_create(p_company uuid, p_days integer DEFAULT 8)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE c record; v_from date; v_to date; v_id uuid;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO c FROM companies WHERE id = p_company;
  IF c IS NULL THEN RAISE EXCEPTION 'company not found'; END IF;
  IF c.plan_price IS NULL OR c.plan_price <= 0 THEN RAISE EXCEPTION 'no price set for this company'; END IF;

  v_from := COALESCE(c.plan_until::date, current_date);
  v_to := (v_from + CASE WHEN COALESCE(c.plan_period, 'monthly') = 'yearly' THEN interval '1 year' ELSE interval '1 month' END)::date;

  INSERT INTO subscription_invoices (company_id, number, kind, status, issued_at, due_at, period_from, period_to, amount_net, vat_rate, note)
  VALUES (p_company, admin_next_invoice_number(), 'proforma', 'issued', current_date, current_date + COALESCE(p_days, 8),
          v_from, v_to, c.plan_price, 22,
          'Naročnina ' || COALESCE(c.plan, '') || ', ' || to_char(v_from, 'DD.MM.YYYY') || '–' || to_char(v_to, 'DD.MM.YYYY'))
  RETURNING id INTO v_id;
  PERFORM admin_log('proforma_new', p_company, jsonb_build_object('amount', c.plan_price, 'from', v_from, 'to', v_to));
  RETURN v_id;
END;
$$;
GRANT EXECUTE ON FUNCTION admin_proforma_create(uuid, integer) TO authenticated;

/**
 * A paid bill carries the subscription to the end of the period it was written for: the date moves,
 * the state goes to paying, and nothing has to be remembered by hand.
 */
CREATE OR REPLACE FUNCTION admin_invoice_paid_extends() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'paid' AND COALESCE(OLD.status, '') <> 'paid' AND NEW.period_to IS NOT NULL THEN
    UPDATE companies
       SET plan_until = GREATEST(COALESCE(plan_until, now()), NEW.period_to::timestamptz),
           plan_status = 'active',
           updated_at = now()
     WHERE id = NEW.company_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS admin_invoice_paid_extends ON subscription_invoices;
CREATE TRIGGER admin_invoice_paid_extends AFTER UPDATE ON subscription_invoices
  FOR EACH ROW EXECUTE FUNCTION admin_invoice_paid_extends();

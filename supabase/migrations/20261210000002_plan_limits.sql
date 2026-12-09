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
           WHEN 'basic' THEN 30 WHEN 'pro' THEN 100 WHEN 'enterprise' THEN 300 ELSE 100 END)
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

-- Fenestio: migracije, ki še niso bile zagnane na živi bazi (hxgfzxedvrlxgqedpklq)
-- Pripravljeno 2026-12-11. Zaženite v Supabase SQL editorju v tem vrstnem redu.


-- ───────────────────────────────────────────────────────────
-- 20261127000001_quote_events.sql
-- ───────────────────────────────────────────────────────────
-- ============================================================
-- 20261127000001_quote_events.sql
-- History of a quote: who did what to it, and when.
-- Status changes are written by a trigger, so the history has no holes
-- even when the status is changed by the public configurator RPC or by SQL.
-- The app adds what the database cannot see: saved edits, issuing, sending,
-- the customer opening the offer, attachments, a change of assignee.
-- ============================================================

CREATE TABLE IF NOT EXISTS quote_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  quote_id    uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  actor_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  -- created | edited | issued | sent | status | viewed | downloaded
  -- | assignee | attachment_added | attachment_removed
  action      text NOT NULL,
  from_status text,
  to_status   text,
  meta        jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quote_events_quote ON quote_events(quote_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quote_events_company ON quote_events(company_id, created_at DESC);

ALTER TABLE quote_events ENABLE ROW LEVEL SECURITY;

-- Members of the company read and write their own company's history.
DROP POLICY IF EXISTS "Company members read quote events" ON quote_events;
CREATE POLICY "Company members read quote events"
ON quote_events FOR SELECT
TO authenticated
USING (company_id = (SELECT get_my_company_id()));

DROP POLICY IF EXISTS "Company members write quote events" ON quote_events;
CREATE POLICY "Company members write quote events"
ON quote_events FOR INSERT
TO authenticated
WITH CHECK (company_id = (SELECT get_my_company_id()));

-- The history is a record: nobody edits or deletes a line of it.
REVOKE UPDATE, DELETE ON quote_events FROM authenticated;

-- ── the trigger: a quote is born, and every status change after that ──
CREATE OR REPLACE FUNCTION log_quote_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO quote_events (company_id, quote_id, actor_id, action, to_status, meta)
    VALUES (NEW.company_id, NEW.id, v_actor, 'created', NEW.status,
            jsonb_build_object('source', COALESCE(NEW.source, 'app'), 'total_net', NEW.total_net));
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO quote_events (company_id, quote_id, actor_id, action, from_status, to_status, meta)
    VALUES (NEW.company_id, NEW.id, v_actor, 'status', OLD.status, NEW.status,
            jsonb_build_object('total_net', NEW.total_net));
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_quote_events_ins ON quotes;
CREATE TRIGGER trg_quote_events_ins
AFTER INSERT ON quotes
FOR EACH ROW EXECUTE FUNCTION log_quote_event();

DROP TRIGGER IF EXISTS trg_quote_events_upd ON quotes;
CREATE TRIGGER trg_quote_events_upd
AFTER UPDATE OF status ON quotes
FOR EACH ROW EXECUTE FUNCTION log_quote_event();

-- ── the history of the quotes that already exist ──
-- One line per quote so the timeline does not start empty: when it was made,
-- and, where the timestamps say so, when it was issued, sent and closed.
INSERT INTO quote_events (company_id, quote_id, actor_id, action, to_status, meta, created_at)
SELECT q.company_id, q.id, q.created_by, 'created', 'draft',
       jsonb_build_object('source', COALESCE(q.source, 'app'), 'backfilled', true), q.created_at
FROM quotes q
WHERE NOT EXISTS (SELECT 1 FROM quote_events e WHERE e.quote_id = q.id AND e.action = 'created');

INSERT INTO quote_events (company_id, quote_id, actor_id, action, to_status, meta, created_at)
SELECT q.company_id, q.id, q.created_by, 'status', 'issued',
       jsonb_build_object('backfilled', true), q.issued_at
FROM quotes q
WHERE q.issued_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM quote_events e WHERE e.quote_id = q.id AND e.to_status = 'issued');

INSERT INTO quote_events (company_id, quote_id, actor_id, action, to_status, meta, created_at)
SELECT q.company_id, q.id, q.created_by, 'status', 'sent',
       jsonb_build_object('backfilled', true), q.sent_at
FROM quotes q
WHERE q.sent_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM quote_events e WHERE e.quote_id = q.id AND e.to_status = 'sent');

INSERT INTO quote_events (company_id, quote_id, actor_id, action, to_status, meta, created_at)
SELECT q.company_id, q.id, q.created_by, 'status', q.status,
       jsonb_build_object('backfilled', true), COALESCE(q.closed_at, q.updated_at)
FROM quotes q
WHERE q.status IN ('won', 'lost')
  AND NOT EXISTS (SELECT 1 FROM quote_events e WHERE e.quote_id = q.id AND e.to_status = q.status);


-- ───────────────────────────────────────────────────────────
-- 20261211000001_overview_month_value.sql
-- ───────────────────────────────────────────────────────────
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


-- ───────────────────────────────────────────────────────────
-- 20261211000002_delete_account.sql
-- ───────────────────────────────────────────────────────────
-- "Delete my account": the company asks for everything of theirs to be removed, and it is.
--
-- What goes: every row that belongs to the company — quotes, customers, price lists, attachments,
-- enquiries, the lot — and the people, in the application and in the sign-in table, so nobody can
-- get back in. What stays: the company row itself, emptied and marked as deleted, and the invoices
-- Fenestio issued to it, which are our own accounting records and not the company's data.
--
-- The row that stays is a tombstone: a name, when it was deleted, and nothing else.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION delete_my_company(p_confirm text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cid uuid;
  t   record;
BEGIN
  -- the words have to be typed out, the same ones the screen asks for
  IF lower(btrim(coalesce(p_confirm, ''))) <> 'delete my account' THEN
    RAISE EXCEPTION 'confirmation does not match';
  END IF;

  SELECT u.company_id INTO cid
    FROM users u
   WHERE u.id = auth.uid() AND u.is_active AND u.is_admin;
  IF cid IS NULL THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- everything that carries a company_id, except the two tables that are Fenestio's own records
  FOR t IN
    SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
       AND c.relname NOT IN ('companies', 'users', 'admin_audit_log', 'subscription_invoices')
       AND EXISTS (SELECT 1 FROM information_schema.columns col
                    WHERE col.table_schema = 'public' AND col.table_name = c.relname
                      AND col.column_name = 'company_id')
  LOOP
    EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t.name) USING cid;
  END LOOP;

  -- the people: out of the application and out of the sign-in table
  DELETE FROM auth.users WHERE id IN (SELECT u.id FROM users u WHERE u.company_id = cid);
  DELETE FROM users WHERE company_id = cid;

  -- what is left of the company: a name and a date
  UPDATE companies SET
    is_active = false,
    plan_status = 'deleted',
    deleted_at = now(),
    configurator_enabled = false,
    configurator_slug = NULL,
    configurator_theme = NULL,
    logo_url = NULL,
    email = NULL,
    phone = NULL,
    tax_id = NULL,
    address_street = NULL,
    address_city = NULL,
    address_postal_code = NULL,
    quote_terms = NULL,
    updated_at = now()
  WHERE id = cid;
END;
$$;

REVOKE ALL ON FUNCTION delete_my_company(text) FROM anon;
GRANT EXECUTE ON FUNCTION delete_my_company(text) TO authenticated;


-- ───────────────────────────────────────────────────────────
-- 20261211000003_subscription_gate.sql
-- ───────────────────────────────────────────────────────────
-- What a company may still do once its subscription is over.
--
-- A trial lasts until its date. After that the company is not locked out: they sign in, they read
-- their quotes, their customers and their price list. What they cannot do is make a new quote or
-- keep the configurator up — a subscription that has run out takes the configurator off the web,
-- because that is the part their customers see.
--
-- A payment that is late only warns, as it did before; the date is what decides.

/** true while the subscription still allows work to be made */
CREATE OR REPLACE FUNCTION company_is_live(p_company uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT c.is_active
     AND c.plan_status NOT IN ('cancelled', 'deleted')
     AND (c.plan_until IS NULL OR c.plan_until >= now())
    FROM companies c WHERE c.id = p_company;
$$;
GRANT EXECUTE ON FUNCTION company_is_live(uuid) TO authenticated, anon;

/**
 * A trial that has run its course becomes a cancelled subscription, and its configurator comes down.
 * Anyone may call it; it only ever touches a company whose own date has passed, and it is the app
 * calling for the company the user belongs to.
 */
CREATE OR REPLACE FUNCTION expire_lapsed_subscriptions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE companies SET
    plan_status = 'cancelled',
    configurator_enabled = false,
    updated_at = now()
  WHERE plan_status IN ('trial', 'past_due')
    AND plan_until IS NOT NULL
    AND plan_until < now();
END;
$$;
GRANT EXECUTE ON FUNCTION expire_lapsed_subscriptions() TO authenticated;

-- the month's quota trigger also holds the line for a subscription that is over
CREATE OR REPLACE FUNCTION enforce_quote_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE used integer; allowed integer;
BEGIN
  -- only what the application itself writes: the configurator runs as the owner and is never stopped
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF NEW.source = 'configurator' THEN RETURN NEW; END IF;

  IF NOT company_is_live(NEW.company_id) THEN
    RAISE EXCEPTION 'subscription is over'
      USING HINT = 'Naročnina je potekla: novih ponudb ni mogoče ustvariti.';
  END IF;

  allowed := plan_quota_quotes(NEW.company_id);
  SELECT count(*) INTO used
    FROM quotes q
   WHERE q.company_id = NEW.company_id
     AND q.created_at >= date_trunc('month', now());
  IF used >= allowed THEN
    RAISE EXCEPTION 'monthly quote limit reached'
      USING HINT = 'Mesečna meja ponudb je dosežena.';
  END IF;
  RETURN NEW;
END;
$$;

-- and the configurator cannot be put back up while the subscription is over
CREATE OR REPLACE FUNCTION guard_configurator_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF COALESCE(NEW.configurator_enabled, false) AND NOT COALESCE(OLD.configurator_enabled, false)
     AND NOT company_is_live(NEW.id) THEN
    RAISE EXCEPTION 'subscription is over'
      USING HINT = 'Naročnina je potekla: konfiguratorja ni mogoče objaviti.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_configurator_publish ON companies;
CREATE TRIGGER guard_configurator_publish BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION guard_configurator_publish();


-- ───────────────────────────────────────────────────────────
-- 20261211000004_billing_schedule.sql
-- ───────────────────────────────────────────────────────────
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


-- ───────────────────────────────────────────────────────────
-- 20261211000005_security_review.sql
-- ───────────────────────────────────────────────────────────
-- ============================================================
-- 20261211000005_security_review.sql
-- Findings of the security review of 2026-12-10, each fixed here.
-- Re-runnable: every statement drops and recreates, or is guarded.
--
-- 1. A blanket "FOR ALL" policy on quotes, customers and quote attachments made the
--    admin-only DELETE policies pointless: PostgreSQL ORs permissive policies, so any
--    member of the company could delete any quote, draft or not, straight through the API.
--    They also carried no permission check, so a user with "view" could write.
-- 2. The month's quota trusted quotes.source: a signed-in user could write
--    source = 'configurator' and the quota trigger would wave the quote through.
-- 3. expire_lapsed_subscriptions touched every company in the database, from any account.
-- 4. The column guards on users and companies only ran on UPDATE, so an INSERT could still
--    carry is_super_admin or a plan of its own choosing.
-- 5. Invitations (with their tokens) were readable by every member of the company.
-- 6. Invitations never expired.
-- 7. The public configurator was rate-limited per e-mail address only.
-- 8. Dead Toolingdesk / procurement RPCs were still callable by any signed-in user.
-- 9. The logo bucket accepted SVG, which is a script file the browser runs when opened.
-- ============================================================

-- ─── 1. quotes, customers, quote_attachments: one policy per command ─────────
-- (the delete policies from 20261011000004 / 20260705000008 stay as they are and now bind)
DROP POLICY IF EXISTS "Company members manage quotes" ON quotes;
DROP POLICY IF EXISTS "quotes_select" ON quotes;
DROP POLICY IF EXISTS "quotes_insert" ON quotes;
DROP POLICY IF EXISTS "quotes_update" ON quotes;
CREATE POLICY "quotes_select" ON quotes FOR SELECT TO authenticated
  USING (company_id = get_my_company_id() AND has_perm('quotes', 'view'));
CREATE POLICY "quotes_insert" ON quotes FOR INSERT TO authenticated
  WITH CHECK (company_id = get_my_company_id() AND has_perm('quotes', 'create'));
CREATE POLICY "quotes_update" ON quotes FOR UPDATE TO authenticated
  USING (company_id = get_my_company_id() AND has_perm('quotes', 'create'))
  WITH CHECK (company_id = get_my_company_id());

DROP POLICY IF EXISTS "Company members manage customers" ON customers;
DROP POLICY IF EXISTS "customers_select" ON customers;
DROP POLICY IF EXISTS "customers_insert" ON customers;
DROP POLICY IF EXISTS "customers_update" ON customers;
CREATE POLICY "customers_select" ON customers FOR SELECT TO authenticated
  USING (company_id = get_my_company_id());
CREATE POLICY "customers_insert" ON customers FOR INSERT TO authenticated
  WITH CHECK (company_id = get_my_company_id() AND has_perm('customers', 'create'));
CREATE POLICY "customers_update" ON customers FOR UPDATE TO authenticated
  USING (company_id = get_my_company_id() AND has_perm('customers', 'create'))
  WITH CHECK (company_id = get_my_company_id());

DROP POLICY IF EXISTS "Company members manage quote attachments" ON quote_attachments;
DROP POLICY IF EXISTS "quote_attachments_select" ON quote_attachments;
DROP POLICY IF EXISTS "quote_attachments_write" ON quote_attachments;
DROP POLICY IF EXISTS "quote_attachments_delete" ON quote_attachments;
CREATE POLICY "quote_attachments_select" ON quote_attachments FOR SELECT TO authenticated
  USING (company_id = get_my_company_id() AND has_perm('quotes', 'view'));
CREATE POLICY "quote_attachments_write" ON quote_attachments FOR INSERT TO authenticated
  WITH CHECK (company_id = get_my_company_id() AND has_perm('quotes', 'create'));
CREATE POLICY "quote_attachments_delete" ON quote_attachments FOR DELETE TO authenticated
  USING (company_id = get_my_company_id() AND has_perm('quotes', 'create'));

-- ─── 2. the quota does not take the client's word for where a quote came from ─
CREATE OR REPLACE FUNCTION enforce_quote_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE used integer; allowed integer;
BEGIN
  -- The configurator writes through a SECURITY DEFINER function, so it arrives as the owner
  -- and is never stopped. A request straight from the app arrives as authenticated or anon,
  -- and for it the source column proves nothing.
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NOT company_is_live(NEW.company_id) THEN
    RAISE EXCEPTION 'subscription is over'
      USING HINT = 'Naročnina je potekla: novih ponudb ni mogoče ustvariti.';
  END IF;

  allowed := plan_quota_quotes(NEW.company_id);
  SELECT count(*) INTO used
    FROM quotes q
   WHERE q.company_id = NEW.company_id
     AND q.created_at >= date_trunc('month', now());
  IF used >= allowed THEN
    RAISE EXCEPTION 'monthly quote limit reached'
      USING HINT = 'Mesečna meja ponudb je dosežena.';
  END IF;
  RETURN NEW;
END;
$$;

-- ─── 3. a lapsed subscription is settled for the caller's own company ────────
CREATE OR REPLACE FUNCTION expire_lapsed_subscriptions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_scope uuid;
BEGIN
  -- called from the app: only the company the caller belongs to; from the SQL editor: all of them
  IF current_user IN ('authenticated', 'anon') THEN
    v_scope := get_my_company_id();
    IF v_scope IS NULL THEN RETURN; END IF;
  END IF;
  UPDATE companies SET
    plan_status = 'cancelled',
    configurator_enabled = false,
    updated_at = now()
  WHERE (v_scope IS NULL OR id = v_scope)
    AND plan_status IN ('trial', 'past_due')
    AND plan_until IS NOT NULL
    AND plan_until < now();
END;
$$;

-- ─── 4. the column guards also watch inserts ─────────────────────────────────
CREATE OR REPLACE FUNCTION guard_user_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  -- nobody writes themselves in as a platform owner
  NEW.is_super_admin := false;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_user_insert ON users;
CREATE TRIGGER guard_user_insert BEFORE INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION guard_user_insert();

CREATE OR REPLACE FUNCTION guard_company_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  -- a company that signs itself up starts on the trial, whatever the request asked for
  NEW.plan        := 'trial';
  NEW.plan_status := 'trial';
  NEW.plan_price  := NULL;
  NEW.plan_note   := NULL;
  NEW.is_active   := true;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_company_insert ON companies;
CREATE TRIGGER guard_company_insert BEFORE INSERT ON companies
  FOR EACH ROW EXECUTE FUNCTION guard_company_insert();

-- ─── 5. an invitation and its token are the admin's business ─────────────────
DROP POLICY IF EXISTS "Members can view invitations" ON user_invitations;
DROP POLICY IF EXISTS "Admins can view invitations" ON user_invitations;
CREATE POLICY "Admins can view invitations" ON user_invitations FOR SELECT TO authenticated
  USING (
    company_id = get_my_company_id()
    AND (SELECT is_admin FROM users WHERE id = auth.uid() AND is_active = true)
  );

-- ─── 6. an invitation is good for fourteen days ──────────────────────────────
CREATE OR REPLACE FUNCTION public.accept_invitation(p_token text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid;
  v_email text;
  v_inv   user_invitations%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM users WHERE id = v_uid) THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  -- the token, the e-mail it was sent to, and a date that has not run out: all three
  SELECT * INTO v_inv
  FROM user_invitations
  WHERE lower(email) = lower(v_email)
    AND token = p_token
    AND status = 'pending'
    AND created_at > now() - interval '14 days'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Invalid or expired invitation'; END IF;

  INSERT INTO public.users (id, company_id, first_name, last_name, email, is_admin, department_id, job_title)
  VALUES (v_uid, v_inv.company_id, coalesce(v_inv.first_name, ''), coalesce(v_inv.last_name, ''), v_email,
          v_inv.is_admin, v_inv.department_id, v_inv.job_title)
  ON CONFLICT (id) DO NOTHING;

  IF v_inv.permissions IS NOT NULL THEN
    INSERT INTO public.user_permissions (user_id, module, can_view, can_create, can_approve, can_pay)
    SELECT v_uid, p->>'module',
           coalesce((p->>'can_view')::boolean, false),
           coalesce((p->>'can_create')::boolean, false),
           coalesce((p->>'can_approve')::boolean, false),
           coalesce((p->>'can_pay')::boolean, false)
    FROM jsonb_array_elements(v_inv.permissions) AS p
    ON CONFLICT (user_id, module) DO UPDATE
      SET can_view = EXCLUDED.can_view, can_create = EXCLUDED.can_create,
          can_approve = EXCLUDED.can_approve, can_pay = EXCLUDED.can_pay;
  END IF;

  UPDATE user_invitations SET status = 'accepted', accepted_at = now() WHERE id = v_inv.id;
  RETURN json_build_object('company_id', v_inv.company_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;

-- ─── 7. the configurator keeps working, but not as a firehose ────────────────
-- Five enquiries an hour from one e-mail address was already refused inside
-- submit_configuration; this is the same answer to a thousand different addresses.
CREATE OR REPLACE FUNCTION limit_configurator_flood()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.source <> 'configurator' THEN RETURN NEW; END IF;
  IF (SELECT count(*) FROM quotes q
        WHERE q.company_id = NEW.company_id AND q.source = 'configurator'
          AND q.created_at > now() - interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS limit_configurator_flood ON quotes;
CREATE TRIGGER limit_configurator_flood BEFORE INSERT ON quotes
  FOR EACH ROW EXECUTE FUNCTION limit_configurator_flood();

-- and a form filled in with a megabyte of text is cut to a length a name can be
CREATE OR REPLACE FUNCTION trim_customer_text()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.name                := left(NEW.name, 200);
  NEW.first_name          := left(NEW.first_name, 100);
  NEW.last_name           := left(NEW.last_name, 100);
  NEW.contact_person      := left(NEW.contact_person, 200);
  NEW.email               := left(NEW.email, 160);
  NEW.phone               := left(NEW.phone, 60);
  NEW.vat_number          := left(NEW.vat_number, 40);
  NEW.address             := left(NEW.address, 300);
  NEW.address_street      := left(NEW.address_street, 200);
  NEW.address_postal_code := left(NEW.address_postal_code, 20);
  NEW.address_city        := left(NEW.address_city, 120);
  NEW.country             := left(NEW.country, 80);
  NEW.notes               := left(NEW.notes, 4000);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trim_customer_text ON customers;
CREATE TRIGGER trim_customer_text BEFORE INSERT OR UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION trim_customer_text();

-- ─── 8. the dead procurement and Toolingdesk RPCs go ────────────────────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
      AND p.proname IN (
        'get_dashboard_stats', 'generate_po_number', 'generate_request_number', 'generate_receipt_number',
        'generate_invoice_number', 'submit_request', 'decide_request', 'cancel_request', 'decide_approval',
        'create_po_from_request', 'save_po_change_order', 'create_receipt', 'recompute_po_received_status',
        'get_project_budget_status', 'get_quote_trends', 'get_platform_stats', 'mark_job_invoiced',
        'sync_job_from_quote')
  LOOP
    BEGIN
      EXECUTE format('DROP FUNCTION %s', f.sig);
      RAISE NOTICE 'dropped %', f.sig;
    EXCEPTION WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'kept % (something still depends on it)', f.sig;
    END;
  END LOOP;
END $$;

-- ─── 9. no SVG among the logos ──────────────────────────────────────────────
UPDATE storage.buckets
   SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
 WHERE id = 'logos';


-- ───────────────────────────────────────────────────────────
-- 20261212000001_hardening_and_export.sql
-- ───────────────────────────────────────────────────────────
-- ============================================================
-- 20261212000001_hardening_and_export.sql
-- What the live test of 2026-12-10 turned up, and two things the law asks for.
--
-- 1. PostgreSQL grants EXECUTE on a new function to PUBLIC. Every function in the schema was
--    therefore callable by an anonymous visitor. Each one refused to do anything (they all check
--    who is asking), but the door should not be open at all: this revokes the lot and hands
--    execution back to signed-in users, with the two the public configurator needs kept for anon.
-- 2. export_my_company(): a company takes its own data with it, without asking us (GDPR, article 20).
-- 3. client_errors: what breaks in a customer's browser is written down, so we hear about it.
-- Re-runnable.
-- ============================================================

-- ─── 1. nothing is callable by a stranger unless it is meant to be ──────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind = 'f'
       -- only our own: a function an extension installed stays exactly as the extension left it
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END $$;

-- the public configurator: these two are the whole public surface
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname IN ('get_configurator', 'submit_configuration')
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f.sig);
  END LOOP;
END $$;

-- helpers that row level security itself calls: without these a policy cannot be evaluated
GRANT EXECUTE ON FUNCTION get_my_company_id() TO anon;
GRANT EXECUTE ON FUNCTION has_perm(text, text) TO anon;
GRANT EXECUTE ON FUNCTION is_super_admin() TO anon;

-- and nothing new is open by default either
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- ─── 2. a company's own data, in one file, whenever they want it ────────────
CREATE OR REPLACE FUNCTION export_my_company()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE cid uuid; v json;
BEGIN
  SELECT u.company_id INTO cid FROM users u
   WHERE u.id = auth.uid() AND u.is_active AND u.is_admin;
  IF cid IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT json_build_object(
    'exported_at', now(),
    'company',     (SELECT to_json(c) FROM companies c WHERE c.id = cid),
    'users',       COALESCE((SELECT json_agg(to_json(u)) FROM users u WHERE u.company_id = cid), '[]'::json),
    'customers',   COALESCE((SELECT json_agg(to_json(x)) FROM customers x WHERE x.company_id = cid), '[]'::json),
    'quotes',      COALESCE((SELECT json_agg(to_json(q)) FROM quotes q WHERE q.company_id = cid), '[]'::json),
    'quote_lines', COALESCE((SELECT json_agg(to_json(l)) FROM quote_lines l
                              WHERE l.quote_id IN (SELECT id FROM quotes WHERE company_id = cid)), '[]'::json),
    'price_list',  json_build_object(
                     'systems', COALESCE((SELECT json_agg(to_json(s)) FROM window_systems s WHERE s.company_id = cid), '[]'::json),
                     'types',   COALESCE((SELECT json_agg(to_json(t)) FROM window_types t WHERE t.company_id = cid), '[]'::json),
                     'prices',  COALESCE((SELECT json_agg(to_json(p)) FROM window_prices p WHERE p.company_id = cid), '[]'::json),
                     'options', COALESCE((SELECT json_agg(to_json(o)) FROM window_options o WHERE o.company_id = cid), '[]'::json)),
    'invoices',    COALESCE((SELECT json_agg(to_json(i)) FROM subscription_invoices i WHERE i.company_id = cid), '[]'::json)
  ) INTO v;
  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION export_my_company() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION export_my_company() TO authenticated;

-- ─── 3. what breaks in a browser, written down ──────────────────────────────
CREATE TABLE IF NOT EXISTS client_errors (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  user_id    uuid,
  path       text,
  message    text,
  stack      text,
  agent      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_errors_created ON client_errors(created_at DESC);
ALTER TABLE client_errors ENABLE ROW LEVEL SECURITY;

-- a signed-in user writes their own report and reads nothing; the platform owner reads them all
DROP POLICY IF EXISTS client_errors_insert ON client_errors;
CREATE POLICY client_errors_insert ON client_errors FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS client_errors_read ON client_errors;
CREATE POLICY client_errors_read ON client_errors FOR SELECT TO authenticated
  USING (is_super_admin());

-- the report is trimmed to what a report needs, so the table cannot be used as storage
CREATE OR REPLACE FUNCTION trim_client_error()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.path    := left(NEW.path, 300);
  NEW.message := left(NEW.message, 1000);
  NEW.stack   := left(NEW.stack, 4000);
  NEW.agent   := left(NEW.agent, 300);
  NEW.company_id := (SELECT u.company_id FROM users u WHERE u.id = auth.uid());
  -- no more than twenty reports an hour from one person
  IF (SELECT count(*) FROM client_errors e
       WHERE e.user_id = NEW.user_id AND e.created_at > now() - interval '1 hour') >= 20 THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trim_client_error ON client_errors;
CREATE TRIGGER trim_client_error BEFORE INSERT ON client_errors
  FOR EACH ROW EXECUTE FUNCTION trim_client_error();

-- the platform owner's view: the last week, newest first
CREATE OR REPLACE FUNCTION get_client_errors(p_days integer DEFAULT 7)
RETURNS TABLE (id uuid, company_id uuid, company_name text, email text, path text, message text, stack text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id, e.company_id, c.name, u.email, e.path, e.message, e.stack, e.created_at
    FROM client_errors e
    LEFT JOIN companies c ON c.id = e.company_id
    LEFT JOIN users u ON u.id = e.user_id
   WHERE is_super_admin()
     AND e.created_at > now() - make_interval(days => GREATEST(p_days, 1))
   ORDER BY e.created_at DESC
   LIMIT 500;
$$;
REVOKE ALL ON FUNCTION get_client_errors(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_client_errors(integer) TO authenticated;


-- ───────────────────────────────────────────────────────────
-- 20261213000001_lead_source_ai.sql
-- ───────────────────────────────────────────────────────────
-- 20261213000001_lead_source_ai.sql
-- "Kje ste izvedeli za nas?" gains one answer: an AI assistant (ChatGPT, Gemini and the like).
-- submit_configuration only stores a channel it recognises, so the list inside it has to learn the
-- new key as well — the rest of the function is unchanged (from 20261120000006_configurator_modes).

CREATE OR REPLACE FUNCTION submit_configuration(p_slug text, p_customer jsonb, p_items jsonb, p_note text DEFAULT NULL, p_services jsonb DEFAULT '[]'::jsonb)
RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c            companies%ROWTYPE;
  v_owner      uuid;
  v_email      text := lower(trim(COALESCE(p_customer->>'email', '')));
  v_first      text := trim(COALESCE(p_customer->>'first_name', ''));
  v_last       text := trim(COALESCE(p_customer->>'last_name', ''));
  v_person     text := trim(trim(COALESCE(p_customer->>'first_name', '')) || ' ' || trim(COALESCE(p_customer->>'last_name', '')));
  v_ctype      text := CASE WHEN p_customer->>'customer_type' = 'company' THEN 'company' ELSE 'person' END;
  v_cname_in   text := trim(COALESCE(p_customer->>'company_name', ''));
  v_vatno      text := NULLIF(trim(COALESCE(p_customer->>'vat_number', '')), '');
  v_installing boolean;
  v_shcol      text;      -- colour of the shading and its box, in words
  v_win        numeric;   -- the window alone (standard glass and handle): the profile's lowest price applies to it
  v_full       numeric;   -- the window with everything chosen
  -- installation address: street + house number, postal code, town, country (code)
  v_street     text := NULLIF(trim(COALESCE(p_customer->>'street', '')), '');
  v_postal     text := NULLIF(trim(COALESCE(p_customer->>'postal_code', '')), '');
  v_city       text := NULLIF(trim(COALESCE(p_customer->>'city', '')), '');
  v_ccode      text := upper(NULLIF(trim(COALESCE(p_customer->>'country', '')), ''));
  v_country    text;
  v_site       text;
  v_customer   uuid;
  v_quote      uuid;
  v_number     integer;
  v_qnum       text;
  v_vat        numeric;
  v_item       jsonb;
  v_pos        integer := 0;
  v_sys        window_systems%ROWTYPE;
  v_typ        window_types%ROWTYPE;
  v_w          integer;
  v_h          integer;
  v_qty        integer;
  v_area       numeric;
  v_base       numeric;
  v_unit       numeric;
  v_opt        window_options%ROWTYPE;
  v_opt_names  text[];
  v_opt_ids    uuid[];
  v_opts       jsonb;
  v_color      text;
  v_spec       jsonb;
  v_rm         jsonb;
  v_rs         jsonb;
  v_rf         jsonb;
  v_clist      jsonb;
  v_cout       jsonb;
  v_cin        jsonb;
  v_cpct       numeric;
  v_cname      text;
  v_glass      jsonb;
  v_handle     jsonb;
  v_sill_in    jsonb;
  v_sill_out   jsonb;
  v_shade      jsonb;
  v_screen     jsonb;
  v_rv         jsonb;
  v_n          integer;
  v_tname      text;
  v_net        numeric := 0;
  v_line_net   numeric;
  v_hinge      text;
  -- totals over all windows, for services priced per piece / m² / metre
  v_sum_pcs    numeric := 0;
  v_sum_area   numeric := 0;
  v_sum_perim  numeric := 0;
  v_sum_width  numeric := 0;
  v_sum_base   numeric := 0;
  -- chosen sills (inside + outside), shadings and insect screens, for services counted per chosen piece
  v_sum_sills   numeric := 0;
  v_sum_shades  numeric := 0;
  v_sum_screens numeric := 0;
  -- roof windows are counted apart: window work (installation, removal, finishing) does not apply to them
  v_roof_pcs    numeric := 0;
  v_roof_area   numeric := 0;
  v_roof_perim  numeric := 0;
  v_roof_width  numeric := 0;
  v_s_pcs       numeric;
  v_s_area      numeric;
  v_s_perim     numeric;
  v_s_width     numeric;
  v_svc_qty    numeric;
  v_svc_unit   text;
  v_svc_price  numeric;
BEGIN
  SELECT * INTO c FROM companies WHERE configurator_slug = lower(p_slug) AND configurator_enabled = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'configurator_not_found'; END IF;

  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'invalid_email'; END IF;
  IF v_first = '' AND v_last = '' THEN RAISE EXCEPTION 'name_required'; END IF;
  IF v_ctype = 'company' AND v_cname_in = '' THEN RAISE EXCEPTION 'company_required'; END IF;
  IF v_street IS NULL OR v_postal IS NULL OR v_city IS NULL THEN RAISE EXCEPTION 'address_required'; END IF;
  v_country := CASE v_ccode WHEN 'SI' THEN 'Slovenija' WHEN 'HR' THEN 'Hrvaška' WHEN 'AT' THEN 'Avstrija' WHEN 'IT' THEN 'Italija'
                            WHEN 'HU' THEN 'Madžarska' WHEN 'DE' THEN 'Nemčija' ELSE v_ccode END;
  v_site := concat_ws(', ', v_street, concat_ws(' ', v_postal, v_city), CASE WHEN v_ccode <> 'SI' THEN v_country END);
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  IF (SELECT count(*) FROM quotes q JOIN customers cu ON cu.id = q.customer_id
      WHERE q.company_id = c.id AND q.source = 'configurator' AND lower(cu.email) = v_email
        AND q.created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  SELECT id INTO v_owner FROM users WHERE company_id = c.id AND is_admin AND COALESCE(is_active, true)
  ORDER BY created_at LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no_owner'; END IF;

  SELECT id INTO v_customer FROM customers WHERE company_id = c.id AND lower(email) = v_email ORDER BY created_at LIMIT 1;
  IF v_customer IS NULL THEN
    -- a company: the company is the customer, the person who filled in the form is its contact
    INSERT INTO customers (company_id, name, customer_type, first_name, last_name, contact_person, vat_number, email, phone, address, notes,
                           address_street, address_postal_code, address_city, country)
    VALUES (c.id, CASE WHEN v_ctype = 'company' THEN v_cname_in ELSE v_person END, v_ctype,
            CASE WHEN v_ctype = 'person' THEN NULLIF(v_first, '') END, CASE WHEN v_ctype = 'person' THEN NULLIF(v_last, '') END,
            CASE WHEN v_ctype = 'company' THEN NULLIF(v_person, '') END, CASE WHEN v_ctype = 'company' THEN v_vatno END,
            v_email, NULLIF(trim(COALESCE(p_customer->>'phone', '')), ''), v_site,
            'Spletni konfigurator', v_street, v_postal, v_city, v_country)
    RETURNING id INTO v_customer;
  ELSE
    -- a customer we already know by e-mail: keep what is there, fill in what is missing
    UPDATE customers SET
      first_name     = COALESCE(first_name, CASE WHEN customer_type = 'person' THEN NULLIF(v_first, '') END),
      last_name      = COALESCE(last_name, CASE WHEN customer_type = 'person' THEN NULLIF(v_last, '') END),
      contact_person = COALESCE(contact_person, CASE WHEN customer_type = 'company' THEN NULLIF(v_person, '') END),
      vat_number     = COALESCE(vat_number, CASE WHEN customer_type = 'company' THEN v_vatno END),
      phone          = COALESCE(phone, NULLIF(trim(COALESCE(p_customer->>'phone', '')), '')),
      address        = COALESCE(address, v_site),
      address_street = COALESCE(address_street, v_street),
      address_postal_code = COALESCE(address_postal_code, v_postal),
      address_city   = COALESCE(address_city, v_city),
      country        = COALESCE(country, v_country)
    WHERE id = v_customer;
  END IF;

  UPDATE companies SET quote_counter = quote_counter + 1 WHERE id = c.id
  RETURNING quote_counter INTO v_number;
  v_qnum := COALESCE(NULLIF(c.quote_prefix, ''), 'P') || '-' || to_char(now(), 'YYYY') || '-' || lpad(v_number::text, 4, '0');

  -- 9,5% for installed windows in a home (private person), otherwise 22%
  v_installing := EXISTS (SELECT 1 FROM window_options o WHERE o.company_id = c.id AND o.group_key = 'installation'
                          AND o.id IN (SELECT (x)::uuid FROM jsonb_array_elements_text(COALESCE(p_services, '[]')) x));
  v_vat := CASE WHEN NOT COALESCE(c.vat_payer, true) THEN 0
                WHEN v_installing AND (SELECT customer_type FROM customers WHERE id = v_customer) = 'person' THEN 9.5
                ELSE 22 END;

  INSERT INTO quotes (company_id, customer_id, quote_number, title, status, source, created_by, assignee_id,
                      site_address, notes, valid_until, payment_terms, contact_email, contact_phone, lead_source, contact_person)
  VALUES (c.id, v_customer, v_qnum, (SELECT name FROM customers WHERE id = v_customer), 'draft', 'configurator', v_owner, v_owner,
          v_site, NULLIF(trim(COALESCE(p_note, '')), ''),
          current_date + COALESCE(c.default_valid_days, 30), c.default_payment_terms,
          v_email, NULLIF(trim(COALESCE(p_customer->>'phone', '')), ''),
          -- where the customer heard of the supplier (one of the fixed keys, anything else is ignored)
          CASE WHEN p_customer->>'lead_source' IN ('google', 'ai', 'facebook', 'instagram', 'referral', 'existing', 'fair', 'ad', 'other') THEN p_customer->>'lead_source' END,
          NULLIF(v_person, ''))
  RETURNING id INTO v_quote;

  -- ── windows ────────────────────────────────────────────────
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_pos := v_pos + 1;

    -- roof window from the catalogue (model + size + flashing), priced on the server
    IF v_item ? 'roof' THEN
      v_rm := NULL; v_rs := NULL; v_rf := NULL; v_rv := NULL;
      SELECT m INTO v_rm FROM jsonb_array_elements(COALESCE(c.window_pricing->'roof'->'models', '[]'::jsonb)) m
      WHERE m->>'id' = v_item->'roof'->>'model' LIMIT 1;
      IF v_rm IS NULL OR NOT COALESCE((c.window_pricing->'offer'->>'roof')::boolean, true) THEN RAISE EXCEPTION 'invalid_type'; END IF;
      SELECT z INTO v_rs FROM jsonb_array_elements(COALESCE(v_rm->'sizes', '[]'::jsonb)) z WHERE z->>'id' = v_item->'roof'->>'size' LIMIT 1;
      IF v_rs IS NULL THEN RAISE EXCEPTION 'size_out_of_range'; END IF;
      IF COALESCE(v_item->'roof'->>'flashing', '') <> '' THEN
        SELECT f INTO v_rf FROM jsonb_array_elements(COALESCE(c.window_pricing->'roof'->'flashings', '[]'::jsonb)) f
        WHERE f->>'id' = v_item->'roof'->>'flashing' LIMIT 1;
      END IF;
      -- material / colour of the model: surcharge in % on the size price
      IF COALESCE(v_item->'roof'->>'variant', '') <> '' THEN
        SELECT v INTO v_rv FROM jsonb_array_elements(COALESCE(v_rm->'variants', '[]'::jsonb)) v WHERE v->>'id' = v_item->'roof'->>'variant' LIMIT 1;
      END IF;
      v_qty  := GREATEST(1, LEAST(100, COALESCE((v_item->>'quantity')::integer, 1)));
      -- catalogue products: the prices are sale prices, no margin is added
      v_unit := round((v_rs->>'price')::numeric * (1 + COALESCE((v_rv->>'pct')::numeric, 0) / 100) + COALESCE((v_rf->>'price')::numeric, 0), 2);
      v_w := round((v_rs->>'w')::numeric * 10); v_h := round((v_rs->>'h')::numeric * 10);
      v_line_net := round(v_unit * v_qty, 2);
      v_net := v_net + v_line_net;
      v_roof_pcs   := v_roof_pcs + v_qty;
      v_roof_area  := v_roof_area + (v_w::numeric * v_h::numeric) / 1000000 * v_qty;
      v_roof_perim := v_roof_perim + 2 * (v_w + v_h) / 1000.0 * v_qty;
      v_roof_width := v_roof_width + v_w / 1000.0 * v_qty;
      v_sum_base   := v_sum_base + v_unit * v_qty;
      INSERT INTO quote_lines (quote_id, company_id, position, room, name, description, unit, quantity, unit_price,
                               discount_pct, vat_rate, total_net, config)
      VALUES (v_quote, c.id, v_pos, NULLIF(trim(COALESCE(v_item->>'label', '')), ''),
              'Strešno okno ' || concat_ws(' ', NULLIF(v_rm->>'brand', ''), v_rm->>'name') || COALESCE(', ' || NULLIF(v_rv->>'name', ''), '') || ' ' || (v_rs->>'w') || ' × ' || (v_rs->>'h') || ' cm',
              NULLIF(COALESCE(v_rf->>'name', ''), ''),
              'pcs', v_qty, v_unit, 0, v_vat, v_line_net,
              jsonb_build_object('template', 'roof', 'roof', v_item->'roof', 'type_name', 'Strešno okno', 'model_name', v_rm->>'name',
                                 'opening', v_rm->>'opening', 'width', v_w, 'height', v_h, 'flashing_name', v_rf->>'name',
                                 'brand', v_rm->>'brand', 'variant_name', v_rv->>'name', 'image_url', v_rm->>'image_url'));
      CONTINUE;
    END IF;
    SELECT * INTO v_sys FROM window_systems WHERE id = (v_item->>'system_id')::uuid AND company_id = c.id AND is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_system'; END IF;
    v_spec := v_item->'spec';
    -- a built product only with a profile the supplier uses for that product group
    IF v_spec IS NOT NULL AND v_sys.applies_to IS NOT NULL AND NOT (
         CASE v_spec->>'kind' WHEN 'sliding' THEN 'slidingWindows' WHEN 'door' THEN 'doors' WHEN 'wall' THEN 'walls' ELSE 'windows' END = ANY (v_sys.applies_to)
       ) THEN RAISE EXCEPTION 'invalid_system'; END IF;
    IF v_spec IS NULL THEN
      SELECT * INTO v_typ FROM window_types WHERE id = (v_item->>'type_id')::uuid AND company_id = c.id AND is_active;
      IF NOT FOUND THEN RAISE EXCEPTION 'invalid_type'; END IF;
      v_tname := v_typ.name;
    ELSE
      -- window built from sashes: only what the supplier offers
      v_n := COALESCE((v_spec->>'sashes')::integer, 0);
      IF v_n < 1 OR v_n > 4
         OR (v_spec->>'kind' = 'sliding' AND NOT COALESCE((c.window_pricing->'offer'->>'slidingWindows')::boolean, true))
         OR (v_spec->>'kind' = 'door' AND NOT COALESCE((c.window_pricing->'offer'->>'doors')::boolean, false))
         OR (v_spec->>'kind' = 'wall' AND NOT COALESCE((c.window_pricing->'offer'->>'sliding')::boolean, false))
         OR (COALESCE(v_spec->>'kind', '') NOT IN ('sliding', 'door', 'wall') AND NOT COALESCE((c.window_pricing->'offer'->>'windows')::boolean, false)) THEN RAISE EXCEPTION 'invalid_type'; END IF;
      v_typ := NULL;
      v_tname := CASE WHEN v_spec->>'kind' = 'sliding' THEN 'Drsno okno'
                      WHEN v_spec->>'kind' = 'wall' THEN CASE v_n WHEN 2 THEN 'Dvodelna drsna stena' WHEN 3 THEN 'Tridelna drsna stena' ELSE 'Štiridelna drsna stena' END
                      WHEN v_spec->>'kind' = 'door' THEN CASE v_n WHEN 1 THEN 'Enokrilna balkonska vrata' WHEN 2 THEN 'Dvokrilna balkonska vrata' ELSE 'Trokrilna balkonska vrata' END
                      WHEN v_n = 1 THEN 'Enokrilno okno' WHEN v_n = 2 THEN 'Dvokrilno okno' WHEN v_n = 3 THEN 'Trokrilno okno' ELSE 'Štirikrilno okno' END
        || CASE WHEN v_spec->>'top' IN ('single','split') THEN ' z nadsvetlobo' ELSE '' END
        || CASE WHEN v_spec->>'bottom' IN ('single','split') THEN ' z ločenim spodnjim delom' ELSE '' END;
    END IF;

    v_w   := (v_item->>'width')::integer;
    v_h   := (v_item->>'height')::integer;
    v_qty := GREATEST(1, LEAST(100, COALESCE((v_item->>'quantity')::integer, 1)));
    IF (v_spec IS NULL AND (v_w < v_typ.min_width OR v_w > v_typ.max_width OR v_h < v_typ.min_height OR v_h > v_typ.max_height))
       OR (v_spec IS NOT NULL AND (v_w < 300 * v_n OR v_w > 1600 * v_n OR v_h < 300 OR v_h > 2800)) THEN
      RAISE EXCEPTION 'size_out_of_range';
    END IF;
    v_hinge := CASE WHEN v_item->>'hinge' = 'right' THEN 'right' ELSE 'left' END;

    v_area := (v_w::numeric * v_h::numeric) / 1000000;
    -- colour of the profiles (outside / inside) from the colours of the profile's material; missing = the first one
    v_cpct := 0; v_cname := NULL; v_cout := NULL; v_cin := NULL;
    v_clist := c.window_pricing->'colors'->v_sys.material;
    IF v_spec IS NOT NULL AND jsonb_typeof(v_clist) = 'array' AND jsonb_array_length(v_clist) > 0 THEN
      SELECT x INTO v_cout FROM jsonb_array_elements(v_clist) x WHERE x->>'id' = v_item->'colors'->>'out' LIMIT 1;
      SELECT x INTO v_cin  FROM jsonb_array_elements(v_clist) x WHERE x->>'id' = v_item->'colors'->>'in' LIMIT 1;
      v_cout := COALESCE(v_cout, v_clist->0); v_cin := COALESCE(v_cin, v_clist->0);
      v_cpct := CASE
        WHEN (COALESCE((v_cout->>'one')::numeric, 0) <> 0 OR COALESCE((v_cout->>'both')::numeric, 0) <> 0)
         AND (COALESCE((v_cin->>'one')::numeric, 0) <> 0 OR COALESCE((v_cin->>'both')::numeric, 0) <> 0)
          THEN GREATEST(COALESCE((v_cout->>'both')::numeric, 0), COALESCE((v_cin->>'both')::numeric, 0))
        WHEN COALESCE((v_cout->>'one')::numeric, 0) <> 0 OR COALESCE((v_cout->>'both')::numeric, 0) <> 0 THEN COALESCE((v_cout->>'one')::numeric, 0)
        WHEN COALESCE((v_cin->>'one')::numeric, 0) <> 0 OR COALESCE((v_cin->>'both')::numeric, 0) <> 0 THEN COALESCE((v_cin->>'one')::numeric, 0)
        ELSE 0 END;
      v_cname := CASE WHEN v_cout->>'id' = v_cin->>'id' THEN 'barva ' || (v_cout->>'name')
                      ELSE 'zunaj ' || (v_cout->>'name') || ', znotraj ' || (v_cin->>'name') END;
    END IF;
    -- glass package and handle: the chosen one or the first (standard) one
    v_glass := NULL; v_handle := NULL; v_sill_in := NULL; v_sill_out := NULL; v_shade := NULL; v_screen := NULL; v_shcol := NULL;
    IF v_spec IS NOT NULL THEN
      SELECT g INTO v_glass FROM jsonb_array_elements(COALESCE(c.window_pricing->'glass', '[]'::jsonb)) g WHERE g->>'id' = v_item->>'glass' LIMIT 1;
      v_glass := COALESCE(v_glass, c.window_pricing->'glass'->0);
      SELECT x INTO v_handle FROM jsonb_array_elements(COALESCE(c.window_pricing->'handles', '[]'::jsonb)) x WHERE x->>'id' = v_item->>'handle' LIMIT 1;
      v_handle := COALESCE(v_handle, c.window_pricing->'handles'->0);
      -- window sills: only when chosen (none by default)
      SELECT x INTO v_sill_in FROM jsonb_array_elements(COALESCE(c.window_pricing->'sills', '[]'::jsonb)) x
        WHERE x->>'side' = 'inner' AND x->>'id' = v_item->'sills'->>'in' LIMIT 1;
      SELECT x INTO v_sill_out FROM jsonb_array_elements(COALESCE(c.window_pricing->'sills', '[]'::jsonb)) x
        WHERE x->>'side' = 'outer' AND x->>'id' = v_item->'sills'->>'out' LIMIT 1;
      -- shading and insect screen: only when chosen
      SELECT x INTO v_shade FROM jsonb_array_elements(COALESCE(c.window_pricing->'shading', '[]'::jsonb)) x
        WHERE x->>'kind' = 'shade' AND x->>'id' = v_item->'shading'->>'shade' LIMIT 1;
      v_shcol := CASE WHEN v_shade IS NULL THEN NULL ELSE CASE v_item->'shading'->>'color'
                   WHEN 'white' THEN 'bela' WHEN 'silver' THEN 'srebrna' WHEN 'anthracite' THEN 'antracit' WHEN 'brown' THEN 'rjava'
                   ELSE 'enaka kot okvir' END END;
      SELECT x INTO v_screen FROM jsonb_array_elements(COALESCE(c.window_pricing->'shading', '[]'::jsonb)) x
        WHERE x->>'kind' = 'screen' AND x->>'id' = v_item->'shading'->>'screen' LIMIT 1;
      -- a screen built into the shading's box and guides: only its own parts count (no lowest price)
      IF v_shade IS NOT NULL AND v_screen IS NOT NULL
         AND COALESCE((v_shade->>'allows_screen')::boolean, false) AND COALESCE((v_screen->>'can_integrate')::boolean, false)
         AND v_screen ? 'integrated' THEN
        v_screen := v_screen || jsonb_build_object('unit', 'm2', 'min', 0,
          'fixed', COALESCE((v_screen->'integrated'->>'fixed')::numeric, 0), 'per_w', COALESCE((v_screen->'integrated'->>'per_w')::numeric, 0),
          'per_h', COALESCE((v_screen->'integrated'->>'per_h')::numeric, 0), 'cost', COALESCE((v_screen->'integrated'->>'cost')::numeric, 0),
          'name', (v_screen->>'name') || ' (vgrajen)');
      END IF;
    END IF;
    IF v_spec IS NULL THEN
      v_base := COALESCE(window_base_price(v_sys.id, v_typ.id, v_w, v_h), 0);
    ELSE
      v_full := window_spec_price(v_sys, c.window_pricing, v_spec, v_w, v_h, v_cpct,
                  (v_glass->>'cost_m2')::numeric, COALESCE((v_handle->>'cost')::numeric, 0),
                  COALESCE((v_sill_in->>'cost_m')::numeric, 0) + COALESCE((v_sill_out->>'cost_m')::numeric, 0),
                  (SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM (SELECT v_shade AS x UNION ALL SELECT v_screen) q WHERE x IS NOT NULL));
      -- the same window with the first (standard) glass and handle, without sills, shading and screens
      v_win := window_spec_price(v_sys, c.window_pricing, v_spec, v_w, v_h, v_cpct,
                  COALESCE((c.window_pricing->'glass'->0->>'cost_m2')::numeric, (v_glass->>'cost_m2')::numeric),
                  COALESCE((c.window_pricing->'handles'->0->>'cost')::numeric, (v_handle->>'cost')::numeric, 0),
                  0, '[]'::jsonb);
      -- lowest price only for the window; the extras come on top of it
      v_base := GREATEST(COALESCE(v_sys.min_price, 0), v_win) + (v_full - v_win);
    END IF;
    v_unit := v_base;
    v_opt_names := ARRAY[]::text[];
    v_opt_ids   := ARRAY[]::uuid[];
    v_opts      := '[]'::jsonb;
    v_color     := NULL;

    -- extras on the window itself (services are handled per order below)
    FOR v_opt IN
      SELECT o.* FROM window_options o
      WHERE o.company_id = c.id AND o.is_active
        AND o.group_key NOT IN ('installation','removal','finishing','transport')
        AND o.pricing <> 'flat'
        AND o.id IN (SELECT (x)::uuid FROM jsonb_array_elements_text(COALESCE(v_item->'option_ids', '[]')) x)
      ORDER BY o.group_key, o.sort_order
    LOOP
      v_unit := v_unit + CASE v_opt.pricing
        WHEN 'piece'     THEN v_opt.price
        WHEN 'm2'        THEN v_opt.price * v_area
        WHEN 'percent'   THEN v_base * v_opt.price / 100
        WHEN 'perimeter' THEN v_opt.price * 2 * (v_w + v_h) / 1000.0
        WHEN 'width'     THEN v_opt.price * v_w / 1000.0
        ELSE 0 END;
      v_opt_names := v_opt_names || v_opt.name;
      v_opt_ids   := v_opt_ids || v_opt.id;
      v_opts      := v_opts || jsonb_build_array(jsonb_build_object('group', v_opt.group_key, 'name', v_opt.name));
      IF v_opt.group_key = 'color' AND v_opt.description ~* '^#[0-9a-f]{6}$' THEN v_color := v_opt.description; END IF;
    END LOOP;

    v_unit := round(v_unit, 2);
    v_line_net := round(v_unit * v_qty, 2);
    v_net := v_net + v_line_net;

    v_sum_pcs   := v_sum_pcs + v_qty;
    v_sum_area  := v_sum_area + v_area * v_qty;
    v_sum_perim := v_sum_perim + 2 * (v_w + v_h) / 1000.0 * v_qty;
    v_sum_width := v_sum_width + v_w / 1000.0 * v_qty;
    v_sum_base  := v_sum_base + v_base * v_qty;
    v_sum_sills   := v_sum_sills + ((v_sill_in IS NOT NULL)::int + (v_sill_out IS NOT NULL)::int) * v_qty;
    v_sum_shades  := v_sum_shades + (v_shade IS NOT NULL)::int * v_qty;
    v_sum_screens := v_sum_screens + (v_screen IS NOT NULL)::int * v_qty;

    INSERT INTO quote_lines (quote_id, company_id, position, room, name, description, unit, quantity, unit_price,
                             discount_pct, vat_rate, total_net, config)
    VALUES (v_quote, c.id, v_pos, NULLIF(trim(COALESCE(v_item->>'label', '')), ''),
            v_tname || ' ' || v_w || ' × ' || v_h || ' mm',
            v_sys.name || COALESCE(', ' || v_cname, '') || COALESCE(', ' || (v_glass->>'name'), '') || COALESCE(', ' || (v_handle->>'name'), '') || COALESCE(', notranja polica ' || (v_sill_in->>'name'), '') || COALESCE(', zunanja polica ' || (v_sill_out->>'name'), '') || COALESCE(', ' || (v_shade->>'name') || COALESCE(' (barva ' || v_shcol || ')', ''), '') || COALESCE(', ' || (v_screen->>'name'), '') || CASE WHEN array_length(v_opt_names, 1) > 0 THEN ' · ' || array_to_string(v_opt_names, ', ') ELSE '' END,
            'pcs', v_qty, v_unit, 0, v_vat, v_line_net,
            jsonb_build_object('system_id', v_sys.id, 'type_id', v_typ.id, 'template', COALESCE(v_typ.template, 'spec'), 'spec', v_spec,
                               'width', v_w, 'height', v_h, 'hinge', v_hinge, 'option_ids', to_jsonb(v_opt_ids),
                               -- frozen copy: the line keeps looking the same after the price list changes
                               'type_name', v_tname, 'system_name', v_sys.name, 'material', v_sys.material,
                               'image_url', v_sys.image_url, 'color', COALESCE(v_color, CASE WHEN v_cout->>'look' ~* '^#[0-9a-f]{6}' THEN substr(v_cout->>'look', 1, 7) END), 'options', v_opts,
                               'colors', jsonb_build_object('out', v_cout->>'name', 'in', v_cin->>'name', 'out_look', v_cout->>'look', 'in_look', v_cin->>'look', 'pct', v_cpct),
                               'glass', CASE WHEN v_glass IS NOT NULL THEN jsonb_build_object('name', v_glass->>'name', 'ug', v_glass->'ug') END,
                               'handle', CASE WHEN v_handle IS NOT NULL THEN jsonb_build_object('name', v_handle->>'name', 'look', v_handle->>'look') END,
                               'sills', jsonb_build_object('in', v_sill_in->>'name', 'out', v_sill_out->>'name'),
                               'shading', jsonb_build_object('shade', v_shade->>'name', 'screen', v_screen->>'name', 'color', v_shcol)));
  END LOOP;

  -- ── services for the whole order (one line each, quantity summed over all windows) ──
  FOR v_opt IN
    SELECT o.* FROM window_options o
    WHERE o.company_id = c.id AND o.is_active
      AND (o.group_key IN ('installation','removal','finishing','transport') OR o.pricing = 'flat')
      AND (o.id IN (SELECT (x)::uuid FROM jsonb_array_elements_text(COALESCE(p_services, '[]')) x)
        -- work on chosen sills / shadings / insect screens comes automatically with any chosen installation
        -- (roof window work is picked by the customer, see p_services)
        OR (o.per_item NOT IN ('window', 'roof') AND EXISTS (
              SELECT 1 FROM window_options i
              WHERE i.company_id = c.id AND i.is_active AND i.group_key = 'installation'
                AND i.id IN (SELECT (x)::uuid FROM jsonb_array_elements_text(COALESCE(p_services, '[]')) x))))
    ORDER BY o.group_key, o.sort_order
  LOOP
    -- counted per chosen sill / shading / insect screen: only the pieces the customer picked, none = no line
    IF COALESCE(v_opt.per_item, 'window') <> 'window' THEN
      v_svc_qty := CASE v_opt.per_item WHEN 'sill' THEN v_sum_sills WHEN 'shade' THEN v_sum_shades WHEN 'roof' THEN v_roof_pcs ELSE v_sum_screens END;
      CONTINUE WHEN v_svc_qty = 0;
      v_pos := v_pos + 1;
      v_svc_price := round(COALESCE(v_opt.price_piece, 0), 2);
      v_line_net  := round(v_svc_qty * v_svc_price, 2);
      v_net := v_net + v_line_net;
      INSERT INTO quote_lines (quote_id, company_id, position, room, name, description, unit, quantity, unit_price,
                               discount_pct, vat_rate, total_net)
      VALUES (v_quote, c.id, v_pos, NULL, v_opt.name, v_opt.description, 'pcs', v_svc_qty, v_svc_price, 0, v_vat, v_line_net);
      CONTINUE;
    END IF;
    -- delivery and disposal count every window, roof windows too; work on windows counts only the windows
    IF v_opt.group_key = 'transport' THEN
      v_s_pcs := v_sum_pcs + v_roof_pcs; v_s_area := v_sum_area + v_roof_area; v_s_perim := v_sum_perim + v_roof_perim; v_s_width := v_sum_width + v_roof_width;
    ELSE
      v_s_pcs := v_sum_pcs; v_s_area := v_sum_area; v_s_perim := v_sum_perim; v_s_width := v_sum_width;
    END IF;
    -- nothing to work on (e.g. an order with roof windows only): no line
    CONTINUE WHEN v_s_pcs = 0 AND v_opt.pricing NOT IN ('flat', 'percent');
    v_pos := v_pos + 1;
    v_svc_price := v_opt.price;
    CASE v_opt.pricing
      WHEN 'piece'     THEN v_svc_qty := v_s_pcs;   v_svc_unit := 'pcs';
      WHEN 'm2'        THEN v_svc_qty := v_s_area;  v_svc_unit := 'm2';
      WHEN 'perimeter' THEN v_svc_qty := v_s_perim; v_svc_unit := 'm';
      WHEN 'width'     THEN v_svc_qty := v_s_width; v_svc_unit := 'm';
      WHEN 'percent'   THEN v_svc_qty := 1;           v_svc_unit := 'lump'; v_svc_price := v_sum_base * v_opt.price / 100;
      ELSE                  v_svc_qty := 1;           v_svc_unit := 'lump';
    END CASE;
    -- an amount per window on top (installation, removal): one line per window with the average price
    IF COALESCE(v_opt.price_piece, 0) <> 0 AND v_s_pcs > 0 THEN
      v_svc_price := v_opt.price_piece + v_svc_qty * v_svc_price / v_s_pcs;
      v_svc_qty   := v_s_pcs;
      v_svc_unit  := 'pcs';
    END IF;
    v_svc_qty   := round(v_svc_qty, 2);
    v_svc_price := round(v_svc_price, 2);
    v_line_net  := round(v_svc_qty * v_svc_price, 2);
    v_net := v_net + v_line_net;

    INSERT INTO quote_lines (quote_id, company_id, position, room, name, description, unit, quantity, unit_price,
                             discount_pct, vat_rate, total_net)
    VALUES (v_quote, c.id, v_pos, NULL, v_opt.name, v_opt.description, v_svc_unit, v_svc_qty, v_svc_price, 0, v_vat, v_line_net);
  END LOOP;

  UPDATE quotes SET total_net = round(v_net, 2), total_vat = round(v_net * v_vat / 100, 2),
                    total_gross = round(v_net, 2) + round(v_net * v_vat / 100, 2)
  WHERE id = v_quote;

  RETURN json_build_object('quote_number', v_qnum, 'total_net', round(v_net, 2),
                           'total_gross', round(v_net, 2) + round(v_net * v_vat / 100, 2),
                           'valid_until', current_date + COALESCE(c.default_valid_days, 30),
                           -- the supplier's details for the informative offer the customer can download
                           'company', json_build_object(
                             'name', c.name, 'address_street', c.address_street, 'address_postal_code', c.address_postal_code,
                             'address_city', c.address_city, 'address_country', c.address_country, 'tax_id', c.tax_id,
                             'legal_form', c.legal_form, 'registration_number', c.registration_number, 'registry_authority', c.registry_authority,
                             'share_capital', c.share_capital, 'unpaid_capital', c.unpaid_capital, 'email', c.email, 'phone', c.phone,
                             'bank_name', c.bank_name, 'bank_iban', c.bank_iban, 'bank_bic', c.bank_bic, 'logo_url', c.logo_url,
                             'quote_terms', c.quote_terms, 'quote_terms_en', c.quote_terms_en, 'website', c.website, 'currency', c.currency,
                             'vat_payer', c.vat_payer, 'vat_exempt_note', c.vat_exempt_note, 'default_payment_terms', c.default_payment_terms,
                             'advance_discount_pct', c.advance_discount_pct));
END;
$$;

GRANT EXECUTE ON FUNCTION submit_configuration(text, jsonb, jsonb, text, jsonb) TO anon, authenticated;


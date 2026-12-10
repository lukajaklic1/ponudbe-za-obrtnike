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

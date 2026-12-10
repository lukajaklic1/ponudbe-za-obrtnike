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

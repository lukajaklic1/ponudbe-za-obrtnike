-- 20261215000001_roles_permissions.sql
--
-- Who may do what in a company.
--
--   Lastnik (owner)  the person who made the company. Always an admin; nobody can change, demote
--                    or switch them off, not even another admin.
--   Skrbnik (admin)  everything: every section, the users, the settings, the subscription.
--   Uporabnik        each section on its own: no access, view, or edit.
--
-- Sections: quotes (Ponudbe), customers (Stranke), price_list (Konfigurator: the price list),
-- publish (Objava: the public configurator), dashboard (Poročila).
-- The database holds the line, not only the screen. Rights reach an open app at once (realtime).
--
-- Safe to run twice.

-- ── the owner ────────────────────────────────────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_owner boolean NOT NULL DEFAULT false;

-- every company gets one: its oldest admin (or, failing that, its oldest person)
UPDATE users u SET is_owner = true, is_admin = true
 WHERE u.id IN (
   SELECT DISTINCT ON (x.company_id) x.id FROM users x
    WHERE x.company_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM users o WHERE o.company_id = x.company_id AND o.is_owner)
    ORDER BY x.company_id, x.is_admin DESC, x.created_at ASC);

-- the first person of a new company is its owner
CREATE OR REPLACE FUNCTION set_company_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE company_id = NEW.company_id) THEN
    NEW.is_owner := true;
    NEW.is_admin := true;
  ELSE
    NEW.is_owner := false;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS set_company_owner ON users;
CREATE TRIGGER set_company_owner BEFORE INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION set_company_owner();

-- nobody makes themselves the owner from the app, and the owner stays an active admin
CREATE OR REPLACE FUNCTION guard_user_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.is_owner AND (NEW.is_admin IS DISTINCT FROM true OR NEW.is_active IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'Lastnika podjetja ni mogoče spremeniti ali izklopiti.';
  END IF;
  -- not a direct request from the app: a checked function or the SQL editor is doing this
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
    RAISE EXCEPTION 'is_super_admin se ne spreminja iz aplikacije';
  END IF;
  IF NEW.is_owner IS DISTINCT FROM OLD.is_owner THEN
    RAISE EXCEPTION 'lastnik se ne spreminja iz aplikacije';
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

-- an admin's name and phone may be changed by another admin, the owner's only by the owner
DROP POLICY IF EXISTS "users_update_owner_guard" ON users;
CREATE POLICY "users_update_owner_guard" ON users AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT is_owner OR id = auth.uid() OR is_super_admin());

CREATE OR REPLACE FUNCTION set_user_admin(p_user_id uuid, p_is_admin boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT COALESCE((SELECT is_admin FROM users WHERE id = auth.uid() AND is_active = true), false) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND company_id = get_my_company_id()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND is_owner) THEN
    RAISE EXCEPTION 'Lastnika podjetja ni mogoče spremeniti.';
  END IF;
  UPDATE users SET is_admin = p_is_admin, updated_at = now() WHERE id = p_user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION set_user_admin(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION set_user_active(p_user_id uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT COALESCE((SELECT is_admin FROM users WHERE id = auth.uid() AND is_active = true), false) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'cannot deactivate yourself'; END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND company_id = get_my_company_id()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND is_owner) THEN
    RAISE EXCEPTION 'Lastnika podjetja ni mogoče izklopiti.';
  END IF;
  UPDATE users SET is_active = p_active, updated_at = now() WHERE id = p_user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION set_user_active(uuid, boolean) TO authenticated;

-- ── the sections ─────────────────────────────────────────────────────────────
ALTER TABLE user_permissions DROP CONSTRAINT IF EXISTS user_permissions_module_check;
ALTER TABLE user_permissions ADD CONSTRAINT user_permissions_module_check
  CHECK (module IN ('quotes', 'customers', 'price_list', 'publish', 'dashboard'));

-- people already working keep what they had: Objava went with the price list, Poročila were open to all
INSERT INTO user_permissions (user_id, module, can_view, can_create, can_approve, can_pay)
SELECT p.user_id, 'publish', p.can_view, p.can_create, false, false
  FROM user_permissions p WHERE p.module = 'price_list'
ON CONFLICT (user_id, module) DO NOTHING;
INSERT INTO user_permissions (user_id, module, can_view, can_create, can_approve, can_pay)
SELECT u.id, 'dashboard', true, true, false, false
  FROM users u WHERE NOT u.is_admin AND u.company_id IS NOT NULL
ON CONFLICT (user_id, module) DO NOTHING;

/**
 * An admin sets a person's rights in one go: {"quotes": "edit", "customers": "view", "publish": "none", …}.
 * "edit" includes "view". Admins and the owner have every right and need no rows.
 */
CREATE OR REPLACE FUNCTION set_user_permissions(p_user_id uuid, p_perms jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE k text; v text;
BEGIN
  IF NOT COALESCE((SELECT is_admin FROM users WHERE id = auth.uid() AND is_active = true), false) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND company_id = get_my_company_id()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  FOR k, v IN SELECT key, value #>> '{}' FROM jsonb_each(COALESCE(p_perms, '{}'::jsonb)) LOOP
    IF k NOT IN ('quotes', 'customers', 'price_list', 'publish', 'dashboard') THEN RAISE EXCEPTION 'unknown section %', k; END IF;
    IF v NOT IN ('none', 'view', 'edit') THEN RAISE EXCEPTION 'unknown level %', v; END IF;
    INSERT INTO user_permissions (user_id, module, can_view, can_create, can_approve, can_pay)
    VALUES (p_user_id, k, v <> 'none', v = 'edit', false, false)
    ON CONFLICT (user_id, module) DO UPDATE SET can_view = EXCLUDED.can_view, can_create = EXCLUDED.can_create;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION set_user_permissions(uuid, jsonb) TO authenticated;

-- ── the database holds the line ──────────────────────────────────────────────
-- customers: read with Stranke, or with Ponudbe (a quote shows whose it is)
DROP POLICY IF EXISTS "customers_select" ON customers;
CREATE POLICY "customers_select" ON customers FOR SELECT TO authenticated
  USING (company_id = get_my_company_id() AND (has_perm('customers', 'view') OR has_perm('quotes', 'view')));

-- the company row: admins change all of it; someone with Konfigurator or Objava only their part
DROP POLICY IF EXISTS "companies_update" ON companies;
CREATE POLICY "companies_update" ON companies FOR UPDATE TO authenticated
  USING (id = get_my_company_id())
  WITH CHECK (id = get_my_company_id()
    AND (is_my_admin() OR has_perm('price_list', 'create') OR has_perm('publish', 'create')));

CREATE OR REPLACE FUNCTION guard_company_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE k text; can_price boolean; can_publish boolean;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR is_my_admin() OR is_super_admin() THEN RETURN NEW; END IF;
  can_price := has_perm('price_list', 'create');
  can_publish := has_perm('publish', 'create');
  FOR k IN
    SELECT n.key FROM jsonb_each(to_jsonb(NEW)) n WHERE n.value IS DISTINCT FROM (to_jsonb(OLD) -> n.key)
  LOOP
    CONTINUE WHEN k = 'updated_at';
    CONTINUE WHEN can_price AND k IN ('window_pricing', 'services_seeded');
    CONTINUE WHEN can_publish AND (k LIKE 'configurator\_%' OR k = 'logo_url');
    RAISE EXCEPTION 'Nimate dovoljenja za to spremembo (%).', k;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_company_member_columns ON companies;
CREATE TRIGGER guard_company_member_columns BEFORE UPDATE ON companies
  FOR EACH ROW EXECUTE FUNCTION guard_company_member_columns();

-- ── no more invitations than the plan has seats ──────────────────────────────
CREATE OR REPLACE FUNCTION enforce_invite_quota()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE used integer; allowed integer;
BEGIN
  SELECT count(*) INTO used FROM users u WHERE u.company_id = NEW.company_id AND COALESCE(u.is_active, true);
  SELECT used + count(*) INTO used FROM user_invitations i
   WHERE i.company_id = NEW.company_id AND i.status = 'pending' AND i.created_at > now() - interval '14 days'
     AND lower(i.email) <> lower(NEW.email);
  allowed := plan_quota_users(NEW.company_id);
  IF used >= allowed THEN
    RAISE EXCEPTION 'Paket vključuje % uporabnikov. Za več uporabnikov nadgradite paket.', allowed
      USING ERRCODE = 'check_violation';
  END IF;
  -- a second invitation to the same address replaces the first
  UPDATE user_invitations SET status = 'revoked'
   WHERE company_id = NEW.company_id AND lower(email) = lower(NEW.email) AND status = 'pending';
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_invite_quota ON user_invitations;
CREATE TRIGGER enforce_invite_quota BEFORE INSERT ON user_invitations
  FOR EACH ROW EXECUTE FUNCTION enforce_invite_quota();

-- ── rights reach an open app at once ─────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'user_permissions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE user_permissions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'users') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE users;
  END IF;
END $$;
-- a removed right arrives as a deletion; the old row must say whose it was
ALTER TABLE user_permissions REPLICA IDENTITY FULL;

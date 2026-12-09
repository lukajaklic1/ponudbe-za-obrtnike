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

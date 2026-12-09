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

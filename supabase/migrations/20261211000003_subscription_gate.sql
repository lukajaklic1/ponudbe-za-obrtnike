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

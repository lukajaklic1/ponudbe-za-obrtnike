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

-- 20261216000001_delete_account_files_notify.sql
--
-- 1. Deleting an account: the owner types the company's name and "Izbriši moj račun"; the super admin
--    can delete a company from the panel the same way. Everything of the company goes (rows, people,
--    sign-ins); its files are removed by the app through the storage API just before, which is why
--    the super admin may now list and remove files in every company's folder.
-- 2. Attachments: a company keeps at most 300 MB of quote attachments. One file stays at most 10 MB
--    and only PDF, JPG, PNG or WebP (the bucket already refuses anything else).
-- 3. Registration notice: the app asks for it right after a company is made; the edge function sends it
--    only for a company made in the last hour and only once (registration_notified_at).
--
-- Safe to run twice.

-- ── 1. deleting ──────────────────────────────────────────────────────────────
ALTER TABLE companies ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION purge_company(cid uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t record;
BEGIN
  -- everything that carries a company_id, except Fenestio's own records about the company
  FOR t IN
    SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
       AND c.relname NOT IN ('companies', 'users', 'admin_audit_log', 'subscription_invoices')
       AND EXISTS (SELECT 1 FROM information_schema.columns col
                    WHERE col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'company_id')
  LOOP
    EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t.name) USING cid;
  END LOOP;

  -- the people: out of the application and out of the sign-in table
  DELETE FROM user_permissions WHERE user_id IN (SELECT u.id FROM users u WHERE u.company_id = cid);
  DELETE FROM auth.users WHERE id IN (SELECT u.id FROM users u WHERE u.company_id = cid AND NOT COALESCE(u.is_super_admin, false));
  DELETE FROM users WHERE company_id = cid AND NOT COALESCE(is_super_admin, false);

  -- what is left of the company: a name and a date
  UPDATE companies SET
    is_active = false, plan_status = 'deleted', deleted_at = now(),
    configurator_enabled = false, configurator_slug = NULL, configurator_theme = NULL,
    logo_url = NULL, email = NULL, phone = NULL, tax_id = NULL,
    address_street = NULL, address_city = NULL, address_postal_code = NULL,
    quote_terms = NULL, updated_at = now()
  WHERE id = cid;
END;
$$;
REVOKE EXECUTE ON FUNCTION purge_company(uuid) FROM PUBLIC, authenticated, anon;

DROP FUNCTION IF EXISTS delete_my_company(text);
CREATE OR REPLACE FUNCTION delete_my_company(p_company_name text, p_confirm text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE cid uuid; cname text;
BEGIN
  SELECT u.company_id INTO cid FROM users u WHERE u.id = auth.uid() AND u.is_active AND u.is_owner;
  IF cid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING HINT = 'Račun lahko izbriše samo lastnik podjetja.';
  END IF;
  SELECT name INTO cname FROM companies WHERE id = cid;
  IF btrim(coalesce(p_company_name, '')) <> btrim(coalesce(cname, '')) THEN
    RAISE EXCEPTION 'company name does not match';
  END IF;
  IF lower(btrim(coalesce(p_confirm, ''))) <> 'izbriši moj račun' THEN
    RAISE EXCEPTION 'confirmation does not match';
  END IF;
  PERFORM purge_company(cid);
END;
$$;
REVOKE ALL ON FUNCTION delete_my_company(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION delete_my_company(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION admin_delete_company(p_company uuid, p_company_name text, p_confirm text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE cname text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT name INTO cname FROM companies WHERE id = p_company;
  IF cname IS NULL THEN RAISE EXCEPTION 'company not found'; END IF;
  IF btrim(coalesce(p_company_name, '')) <> btrim(cname) THEN RAISE EXCEPTION 'company name does not match'; END IF;
  IF lower(btrim(coalesce(p_confirm, ''))) <> 'izbriši račun' THEN RAISE EXCEPTION 'confirmation does not match'; END IF;
  -- the platform's own company is not deleted from the panel
  IF EXISTS (SELECT 1 FROM users WHERE company_id = p_company AND is_super_admin) THEN
    RAISE EXCEPTION 'Podjetja super admina ni mogoče izbrisati.';
  END IF;
  PERFORM admin_log('delete_company', p_company, jsonb_build_object('name', cname));
  PERFORM purge_company(p_company);
END;
$$;
GRANT EXECUTE ON FUNCTION admin_delete_company(uuid, text, text) TO authenticated;

-- the super admin may list and remove the files of any company (to delete it completely)
DROP POLICY IF EXISTS "Super admin reads company files" ON storage.objects;
CREATE POLICY "Super admin reads company files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('quotations', 'logos') AND public.is_super_admin());
DROP POLICY IF EXISTS "Super admin removes company files" ON storage.objects;
CREATE POLICY "Super admin removes company files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('quotations', 'logos') AND public.is_super_admin());

-- ── 2. attachments: a ceiling per company ────────────────────────────────────
/** bytes of quote attachments the company already keeps */
CREATE OR REPLACE FUNCTION company_attachment_bytes(p_company uuid DEFAULT NULL)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
  SELECT COALESCE(sum((o.metadata->>'size')::bigint), 0)
    FROM storage.objects o
   WHERE o.bucket_id = 'quotations'
     AND (storage.foldername(o.name))[1] = COALESCE(p_company, get_my_company_id())::text
     AND (p_company IS NULL OR p_company = get_my_company_id() OR is_super_admin());
$$;
GRANT EXECUTE ON FUNCTION company_attachment_bytes(uuid) TO authenticated;

UPDATE storage.buckets
   SET file_size_limit = 10485760,
       allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
 WHERE id = 'quotations';

-- upload: own folder, the quotes right, and under 300 MB in all
DROP POLICY IF EXISTS "Company members can upload quotations" ON storage.objects;
CREATE POLICY "Company members can upload quotations" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'quotations'
    AND (storage.foldername(name))[1] = (SELECT public.get_my_company_id()::text)
    AND public.has_perm('quotes', 'create')
    AND public.company_attachment_bytes() < 314572800
  );

-- ── 3. the registration notice is sent once ─────────────────────────────────
ALTER TABLE companies ADD COLUMN IF NOT EXISTS registration_notified_at timestamptz;

-- 20261207000001_default_seller.sql
-- The salesperson on the quote: name, phone and e-mail of the person responsible for it are printed on the PDF.
--   * companies.default_seller_id: the default salesperson; enquiries from the public configurator go to him
--     (before: always the first admin, who stays the fallback)
--   * get_configurator tells the configurator who the salesperson is, so the PDF the customer downloads shows him

ALTER TABLE companies ADD COLUMN IF NOT EXISTS default_seller_id uuid REFERENCES users(id) ON DELETE SET NULL;

-- ── 1. enquiries from the configurator: the default salesperson owns them ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('submit_configuration(text,jsonb,jsonb,text,jsonb)'::regprocedure);
  pat text := 'WHERE company_id = c\.id AND is_admin AND COALESCE\(is_active, true\)\s+ORDER BY created_at LIMIT 1;';
BEGIN
  IF position('default_seller_id' IN def) > 0 THEN RETURN; END IF;
  IF (SELECT count(*) FROM regexp_matches(def, pat, 'g')) <> 1 THEN
    RAISE EXCEPTION 'submit_configuration does not look as expected; patch it by hand';
  END IF;
  def := regexp_replace(def, pat,
    'WHERE company_id = c.id AND COALESCE(is_active, true) AND (is_admin OR id = c.default_seller_id)
  ORDER BY (id = c.default_seller_id) IS TRUE DESC, created_at LIMIT 1;');
  EXECUTE def;
END
$patch$;

-- ── 2. the configurator knows the salesperson (for the PDF the customer downloads) ──
DO $patch$
DECLARE
  def text := pg_get_functiondef('get_configurator(text)'::regprocedure);
  a   text := '''company'', json_build_object(';
BEGIN
  IF position('''seller''' IN def) > 0 THEN RETURN; END IF;
  IF (length(def) - length(replace(def, a, ''))) / length(a) <> 1 THEN
    RAISE EXCEPTION 'get_configurator does not look as expected; patch it by hand';
  END IF;
  def := replace(def, a, a || '
      ''seller'', (SELECT json_build_object(''name'', trim(u.first_name || '' '' || u.last_name), ''email'', u.email, ''phone'', u.phone)
                   FROM users u WHERE u.company_id = c.id AND COALESCE(u.is_active, true) AND (u.is_admin OR u.id = c.default_seller_id)
                   ORDER BY (u.id = c.default_seller_id) IS TRUE DESC, u.created_at LIMIT 1),');
  EXECUTE def;
END
$patch$;

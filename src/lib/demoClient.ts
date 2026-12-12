// Demo mode: a tiny in-browser stand-in for supabase-js, used when no Supabase
// project is configured in .env.local. Data lives in localStorage and is seeded
// with a sample painting company so every screen can be clicked through.
import { STARTER } from './starterPriceList'
import { sampleColors, sampleGlass, sampleHandles, sampleSills, sampleSpacers, sampleTrims, sampleShading, sampleRoofCatalog, DEFAULT_PRICING, SAMPLE_PROFILE_PRICES } from './costing'
import { buildSnapshot } from './offerSnapshot'
import { lineTotal, quoteTotals } from './quoteTotals'

type Row = Record<string, any>
type DB = Record<string, Row[]>
interface AuthUser { id: string; email: string; password: string }

const DB_KEY = 'obrtdesk-demo-db-windows-3'
const AUTH_KEY = 'obrtdesk-demo-auth'
const SESSION_KEY = 'obrtdesk-demo-session'

export const DEMO_EMAIL = 'demo@obrtdesk.si'
export const DEMO_PASSWORD = 'demo1234'

const uid = () => (crypto as any).randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)
const now = () => new Date().toISOString()
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString()

// ─── Persistence ─────────────────────────────────────────────
function load<T>(key: string, fallback: () => T): T {
  try { const v = localStorage.getItem(key); if (v) return JSON.parse(v) } catch { /* ignore */ }
  const f = fallback(); save(key, f); return f
}
function save(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* ignore */ } }

let auth: AuthUser[] = load(AUTH_KEY, () => [{ id: 'demo-user', email: DEMO_EMAIL, password: DEMO_PASSWORD }])
let db: DB = load(DB_KEY, seed)
const persist = () => save(DB_KEY, db)

// ─── Seed ────────────────────────────────────────────────────
function seed(): DB {
  const companyId = 'demo-company'
  const userId = 'demo-user'
  const company: Row = {
    id: companyId, name: 'Okna Novak d.o.o.', currency: 'EUR', po_prefix: 'PO', po_next_number: 1,
    address_street: 'Celovška cesta 120', address_city: 'Ljubljana', address_postal_code: '1000', address_country: 'Slovenija',
    email: 'info@okna-novak.si', phone: '041 555 123', tax_id: 'SI12345678', logo_url: null,
    bank_name: 'NLB d.d.', bank_iban: 'SI56 0201 0001 2345 678', bank_bic: 'LJBASI2X', website: 'www.okna-novak.si',
    vat_payer: true, vat_exempt_note: 'DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.', proforma_prefix: 'PR', proforma_counter: 0, invoice_prefix: 'R', invoice_counter: 0, invoice_due_days: 8, invoice_note: null,
    quote_prefix: 'P', quote_counter: 4,
    legal_form: 'sp', registration_number: '1234567000', registry_authority: null, share_capital: null, unpaid_capital: null,
    payment_terms_list: ['30% avans, ostalo po končanju del', '8 dni po izstavitvi računa', 'Takoj ob končanju del'],
    default_payment_terms: '30% avans, ostalo po končanju del', default_valid_days: 30, default_parity: null, advance_discount_pct: 3,
    quote_terms: 'Cene so brez DDV, razen kjer je navedeno drugače. Material je vključen v ceno postavk. Dodatna dela se obračunajo po dejanskih količinah in veljavnem ceniku.',
    quote_terms_en: 'Prices exclude VAT unless stated otherwise. Material is included in item prices. Additional work is charged per actual quantities.',
    is_active: true, created_at: daysAgo(200), updated_at: daysAgo(10),
  }
  const user: Row = { id: userId, company_id: companyId, first_name: 'Janez', last_name: 'Novak', email: DEMO_EMAIL, phone: null, is_admin: true, is_active: true, department_id: null, job_title: 'Lastnik', is_super_admin: false, created_at: daysAgo(200), updated_at: daysAgo(200) }

  const customers: Row[] = [
    ['Maja Kovač', 'Maja Kovač', 'maja.kovac@gmail.com', '031 222 333', 'Trubarjeva 14', 'Ljubljana', '1000', null],
    ['Peter Horvat', 'Peter Horvat', 'peter.horvat@siol.net', '040 111 222', 'Gorenjska cesta 5', 'Kranj', '4000', null],
    ['Stanovanjska zadruga Bežigrad', 'Ana Zupan', 'ana.zupan@sz-bezigrad.si', '01 234 56 78', 'Dunajska 50', 'Ljubljana', '1000', 'SI87654321'],
    ['Tina Mlakar', 'Tina Mlakar', 'tina.mlakar@gmail.com', '051 999 888', 'Ob potoku 3', 'Domžale', '1230', null],
  ].map(([name, contact, email, phone, street, city, postal, vat], i) => ({
    id: `demo-cust-${i + 1}`, company_id: companyId, name, customer_type: vat ? 'company' : 'person',
    first_name: vat ? null : String(name).split(' ')[0], last_name: vat ? null : String(name).split(' ').slice(1).join(' '),
    contact_person: vat ? contact : null, email, phone, address: null,
    address_street: street, address_city: city, address_postal_code: postal, vat_number: vat, country: 'Slovenija',
    payment_terms: i === 2 ? '30 dni po izstavitvi računa' : '30% avans, ostalo po končanju del', parity: null,
    status: 'active', notes: null, created_at: daysAgo(150 - i * 20), updated_at: daysAgo(150 - i * 20),
  }))

  const price_items: Row[] = STARTER.map((x, i) => ({
    id: `demo-pi-${i + 1}`, company_id: companyId, code: x.code, name: x.sl, description: null, category: x.category,
    unit: x.unit, price: x.price, vat_rate: 22, is_active: true, created_by: userId, updated_by: null,
    created_at: daysAgo(180), updated_at: daysAgo(180),
  }))
  const pi = (code: string) => price_items.find(p => p.code === code)!

  // [room, service code | window name, qty, unit price for a window line]
  type L = [string | null, string, number, number?]
  const quoteDefs: { cust: number; status: string; age: number; site: string; lead: string; disc: number; vat: number; lines: L[] }[] = [
    { cust: 0, status: 'won', age: 70, site: 'Trubarjeva 14, Ljubljana', lead: '4 tedne', disc: 0, vat: 9.5, lines: [
      ['Dnevna soba', 'Dvokrilno okno s stebričkom 1800 × 1400 mm · PVC 82 mm, troslojno steklo', 2, 742],
      ['Dnevna soba', 'Balkonska vrata 900 × 2200 mm · PVC 82 mm, troslojno steklo', 1, 815],
      ['Spalnica', 'Enokrilno okno, odpiranje in kip, 1000 × 1400 mm · PVC 82 mm, troslojno steklo', 2, 468],
      [null, 'D01', 5], [null, 'M02', 4], [null, 'M03', 1], [null, 'D03', 1],
    ] },
    { cust: 2, status: 'sent', age: 25, site: 'Dunajska 50, Ljubljana – stopnišče', lead: '6 tednov', disc: 5, vat: 22, lines: [
      ['Stopnišče', 'Fiksno okno 1200 × 1600 mm · ALU 75 mm', 6, 690],
      ['Stopnišče', 'Kip okno 1200 × 700 mm · ALU 75 mm', 6, 520],
      [null, 'D01', 12], [null, 'M01', 12], [null, 'T01', 1],
    ] },
    { cust: 1, status: 'lost', age: 45, site: 'Gorenjska cesta 5, Kranj', lead: '5 tednov', disc: 0, vat: 22, lines: [
      ['Pritličje', 'Trokrilno okno 2600 × 1400 mm · PVC 76 mm', 1, 1180],
      ['Pritličje', 'Enokrilno okno, odpiranje in kip, 800 × 1200 mm · PVC 76 mm', 3, 365],
      [null, 'M01', 4], [null, 'A03', 4],
    ] },
    { cust: 3, status: 'draft', age: 2, site: 'Ob potoku 3, Domžale', lead: '', disc: 0, vat: 9.5, lines: [
      ['Kuhinja', 'Enokrilno okno, odpiranje in kip, 1200 × 1200 mm · PVC 82 mm', 1, 492],
      ['Otroška soba', 'Dvokrilno okno brez stebrička 1400 × 1400 mm · PVC 82 mm', 1, 655],
      [null, 'I01', 1], [null, 'M02', 2],
    ] },
  ]

  const quotes: Row[] = []
  const quote_lines: Row[] = []
  quoteDefs.forEach((d, qi) => {
    const id = `demo-quote-${qi + 1}`
    const created = daysAgo(d.age)
    const lines = d.lines.map(([room, code, qty, price]) => {
      if (price != null) return { room, priceItemId: null as string | null, name: code, description: null, unit: 'pcs', quantity: qty, unit_price: price, discount_pct: 0, vat_rate: d.vat }
      const p = pi(code)
      return { room, priceItemId: p.id as string | null, name: p.name, description: null, unit: p.unit, quantity: qty, unit_price: p.price, discount_pct: 0, vat_rate: d.vat }
    })
    const tot = quoteTotals(lines, d.disc)
    const cust = customers[d.cust]
    const q: Row = {
      id, company_id: companyId, customer_id: cust.id, quote_number: `P-${new Date(created).getFullYear()}-${String(qi + 1).padStart(4, '0')}`,
      title: cust.name, status: d.status, lost_reason: d.status === 'lost' ? 'price' : null,
      valid_until: new Date(Date.parse(created) + 30 * 86400000).toISOString().slice(0, 10), delivery_date: null, lead_time: d.lead || null,
      contact_person: cust.contact_person, contact_email: cust.email, contact_phone: cust.phone, payment_terms: cust.payment_terms, parity: null,
      notes: d.vat === 9.5 ? 'Obračunan znižan DDV 9,5% za popravila stanovanjskih objektov.' : null,
      created_by: userId, assignee_id: userId, sent_at: d.status !== 'draft' ? created : null, snapshot: null,
      issued_at: d.status !== 'draft' ? created : null, pdf_path: null, site_address: d.site, discount_pct: d.disc,
      total_net: tot.total_net, total_vat: tot.total_vat, total_gross: tot.total_gross, created_at: created, updated_at: created,
      // a mix of sales channels and sources, so the reports have something to show
      lead_source: ['google', 'referral', 'facebook', 'existing', 'instagram'][qi % 5], source: qi % 3 === 0 ? 'configurator' : 'manual',
    }
    if (d.status !== 'draft') {
      q.snapshot = buildSnapshot(q as any, cust as any, company as any, lines)
      q.snapshot.offer.issued_at = created
    }
    quotes.push(q)
    lines.forEach(({ priceItemId, ...l }, i) => quote_lines.push({ id: `${id}-l${i + 1}`, quote_id: id, company_id: companyId, position: i + 1, price_item_id: priceItemId, ...l, total_net: lineTotal(l), created_at: created }))
  })

  // ─── a sample window price list, so the configurator and the window parts of a quote can be tried ───
  const sys = (id: string, name: string, material: string, description: string, w: [number, number, number], min: number, i: number): Row => ({
    id, company_id: companyId, name, material, description, sort_order: i, is_active: true, price_per_m2: 0, min_price: min, image_url: null,
    ...(SAMPLE_PROFILE_PRICES[material] ?? SAMPLE_PROFILE_PRICES.pvc), frame_w: w[0], sash_w: w[1], mullion_w: w[2], applies_to: null,
  })
  const window_systems: Row[] = [
    sys('demo-sys-1', 'PVC 76 mm Classic', 'pvc', '6 komor, 2 tesnili, jekleno ojačanje. Uw do 1,0 W/m²K. Ugodna izbira za prenove.', [70, 78, 86], 150, 1),
    sys('demo-sys-2', 'PVC 82 mm Comfort', 'pvc', '7 komor, srednje tesnilo, troslojno steklo. Uw do 0,78 W/m²K.', [70, 78, 86], 190, 2),
    sys('demo-sys-3', 'ALU 70 mm', 'alu', 'Aluminijast profil s termičnim prekinitvijo.', [62, 72, 80], 320, 3),
    sys('demo-sys-4', 'Les 78 mm', 'wood', 'Lepljen les, troslojno steklo.', [78, 78, 90], 300, 4),
  ]
  const colors = Object.fromEntries(['pvc', 'alu', 'wood'].map(m => [m, sampleColors()]))
  company.window_pricing = {
    ...DEFAULT_PRICING, margin_pct: 45, labour_margin_pct: 45, services_seeded: true,
    colors, glass: sampleGlass(), handles: sampleHandles(), sills: sampleSills(), spacers: sampleSpacers(), trims: sampleTrims(), shading: sampleShading(), roof: sampleRoofCatalog(), shade_colors: [],
  }
  const svc = (id: string, group_key: string, name: string, description: string, pricing: string, price: number, price_piece: number, per_item: string): Row => ({
    id, company_id: companyId, group_key, name, description, pricing, price, price_piece, per_item, is_default: false, sort_order: 0, is_active: true,
  })
  const window_options: Row[] = [
    svc('demo-opt-1', 'installation', 'Klasična montaža', 'Montaža z obdelavo špalet.', 'perimeter', 6, 20, 'window'),
    svc('demo-opt-2', 'installation', 'RAL montaža', 'Montaža s trakovi po RAL.', 'perimeter', 12, 25, 'window'),
    svc('demo-opt-3', 'removal', 'Demontaža starih oken', 'Odstranitev obstoječih oken.', 'perimeter', 3, 10, 'window'),
    svc('demo-opt-4', 'removal', 'Demontaža starih senčil', 'Odstranitev obstoječih senčil.', 'piece', 0, 15, 'shade'),
    svc('demo-opt-5', 'transport', 'Prevoz in odvoz odpadka', 'Prevoz do kupca in odvoz starih oken.', 'flat', 60, 0, 'window'),
  ]
  return { companies: [company], users: [user], user_permissions: [], user_invitations: [], customers, price_items, quotes, quote_lines, quote_attachments: [], window_systems, window_types: [], window_prices: [], window_options }
}

// ─── Select parsing (supports "*, customers(name), alias:users!fk(cols)") ──
interface Embed { alias: string; table: string; fk: string; cols: string[] }
function splitTop(s: string): string[] {
  const out: string[] = []; let depth = 0, cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}
function parseSelect(sel: string) {
  const cols: string[] = []; const embeds: Embed[] = []
  for (const tok of splitTop(sel || '*')) {
    const m = tok.match(/^(?:(\w+):)?(\w+)(?:!(\w+))?(?:!inner)?\((.*)\)$/)
    if (m) {
      const table = m[2]
      embeds.push({ alias: m[1] ?? table, table, fk: m[3] ?? table.replace(/s$/, '') + '_id', cols: splitTop(m[4]) })
    } else cols.push(tok)
  }
  return { cols, embeds }
}
function pick(row: Row, cols: string[]): Row {
  if (cols.includes('*') || cols.length === 0) return { ...row }
  const o: Row = {}; for (const c of cols) o[c] = row[c]; return o
}

const DEFAULTS: Record<string, () => Row> = {
  quotes: () => ({ status: 'draft', discount_pct: 0, total_net: 0, total_vat: 0, total_gross: 0, snapshot: null, assignee_id: null, lost_reason: null, sent_at: null, issued_at: null, pdf_path: null }),
  price_items: () => ({ is_active: true, vat_rate: 22, unit: 'pcs' }),
  customers: () => ({ status: 'active' }),
  users: () => ({ is_active: true, is_admin: false }),
}

// ─── Query builder ───────────────────────────────────────────
type Filter = (r: Row) => boolean
class Query implements PromiseLike<{ data: any; error: any; count?: number }> {
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private sel = '*'
  private wantReturn = false
  private payload: any = null
  private conflict = 'id'
  private filters: Filter[] = []
  private orders: { col: string; asc: boolean }[] = []
  private lim: number | null = null
  private mode: 'many' | 'single' | 'maybe' = 'many'
  private table: string
  private wantCount = false
  constructor(table: string) { this.table = table }

  select(cols = '*', opts?: { count?: string; head?: boolean }) { if (opts?.count) this.wantCount = true; if (this.op === 'select') this.sel = cols; else { this.wantReturn = true; this.sel = cols } return this }
  insert(rows: any) { this.op = 'insert'; this.payload = rows; return this }
  upsert(rows: any, opts?: { onConflict?: string }) { this.op = 'upsert'; this.payload = rows; this.conflict = opts?.onConflict ?? 'id'; return this }
  update(patch: any) { this.op = 'update'; this.payload = patch; return this }
  delete() { this.op = 'delete'; return this }
  eq(c: string, v: any) { this.filters.push(r => r[c] === v); return this }
  // "a.eq.1,b.eq.2" (only eq is needed by the app)
  or(expr: string) {
    const parts = expr.split(',').map(p => { const [c, , ...v] = p.split('.'); return [c, v.join('.')] as const })
    this.filters.push(r => parts.some(([c, v]) => String(r[c]) === v)); return this
  }
  neq(c: string, v: any) { this.filters.push(r => r[c] !== v); return this }
  in(c: string, vs: any[]) { this.filters.push(r => vs.includes(r[c])); return this }
  is(c: string, v: any) { this.filters.push(r => (r[c] ?? null) === v); return this }
  not(c: string, op: string, v: any) { this.filters.push(r => op === 'is' ? (r[c] ?? null) !== v : r[c] !== v); return this }
  gte(c: string, v: any) { this.filters.push(r => r[c] >= v); return this }
  lte(c: string, v: any) { this.filters.push(r => r[c] <= v); return this }
  gt(c: string, v: any) { this.filters.push(r => r[c] > v); return this }
  lt(c: string, v: any) { this.filters.push(r => r[c] < v); return this }
  ilike(c: string, v: string) { const re = new RegExp('^' + v.replace(/%/g, '.*') + '$', 'i'); this.filters.push(r => re.test(String(r[c] ?? ''))); return this }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending !== false }); return this }
  limit(n: number) { this.lim = n; return this }
  range(from: number, to: number) { this.lim = to - from + 1; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  private rows(): Row[] { return (db[this.table] ??= []) }
  private match(r: Row) { return this.filters.every(f => f(r)) }

  private shape(list: Row[]) {
    const { cols, embeds } = parseSelect(this.sel)
    return list.map(r => {
      const o = pick(r, cols)
      for (const e of embeds) {
        const ref = r[e.fk]
        if (ref !== undefined) {
          const t = (db[e.table] ?? []).find(x => x.id === ref)
          o[e.alias] = t ? pick(t, e.cols) : null
        } else {
          // reverse relation (one-to-many): child rows pointing at this row
          const back = this.table.replace(/s$/, '') + '_id'
          o[e.alias] = (db[e.table] ?? []).filter(x => x[back] === r.id).map(x => pick(x, e.cols))
        }
      }
      return o
    })
  }

  private exec(): { data: any; error: any } {
    let out: Row[] = []
    if (this.op === 'select') {
      out = this.rows().filter(r => this.match(r))
      for (const o of [...this.orders].reverse()) out.sort((a, b) => {
        const av = a[o.col], bv = b[o.col]
        const c = av == null ? -1 : bv == null ? 1 : typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true })
        return o.asc ? c : -c
      })
      if (this.lim != null) out = out.slice(0, this.lim)
    } else if (this.op === 'insert' || this.op === 'upsert') {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[]
      for (const p of list) {
        const keys = this.conflict.split(',')
        const existing = this.op === 'upsert' ? this.rows().find(r => keys.every(k => r[k] === p[k])) : undefined
        if (existing) { Object.assign(existing, p, { updated_at: now() }); out.push(existing) }
        else {
          const row = { ...(DEFAULTS[this.table]?.() ?? {}), id: uid(), created_at: now(), updated_at: now(), ...p }
          this.rows().push(row); out.push(row)
          if (this.table === 'quotes') { const q = row as Row; (db.quote_events ??= []).push({ id: uid(), created_at: now(), company_id: q.company_id, quote_id: q.id, actor_id: q.created_by ?? null, action: 'created', to_status: q.status, meta: { source: q.source ?? 'app' } }) }
        }
      }
      persist()
    } else if (this.op === 'update') {
      out = this.rows().filter(r => this.match(r))
      // the real database writes a quote's status history with a trigger; the demo does the same here
      const before = this.table === 'quotes' ? out.map(r => ({ id: r.id, company_id: r.company_id, status: r.status })) : []
      for (const r of out) Object.assign(r, this.payload)
      for (const b of before) {
        const now2 = out.find(r => r.id === b.id)
        if (now2 && now2.status !== b.status) (db.quote_events ??= []).push({ id: uid(), created_at: now(), company_id: b.company_id, quote_id: b.id, actor_id: db.users?.[0]?.id ?? null, action: 'status', from_status: b.status, to_status: now2.status, meta: { total_net: now2.total_net } })
      }
      persist()
    } else if (this.op === 'delete') {
      out = this.rows().filter(r => this.match(r))
      db[this.table] = this.rows().filter(r => !this.match(r))
      if (this.table === 'quotes') { const ids = new Set(out.map(r => r.id)); for (const t of ['quote_lines', 'quote_attachments']) db[t] = (db[t] ?? []).filter(r => !ids.has(r.quote_id)) }
      persist()
    }
    if (this.op !== 'select' && !this.wantReturn) return { data: null, error: null }
    const shaped = this.shape(out)
    if (this.mode === 'single') return shaped.length === 1 ? { data: shaped[0], error: null } : { data: null, error: { message: 'Row not found', code: 'PGRST116' } }
    if (this.mode === 'maybe') return { data: shaped[0] ?? null, error: null }
    return { data: shaped, error: null, ...(this.wantCount ? { count: shaped.length } : {}) }
  }

  then<A = any, B = never>(ok?: ((v: { data: any; error: any }) => A | PromiseLike<A>) | null, fail?: ((e: any) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.exec()).then(ok, fail)
  }
}

// ─── Auth ────────────────────────────────────────────────────
type Session = { access_token: string; token_type: string; user: { id: string; email: string } }
type Listener = (event: string, session: Session | null) => void
const listeners = new Set<Listener>()
let session: Session | null = load<Session | null>(SESSION_KEY, () => null)
function setSession(s: Session | null, event: string) {
  session = s
  try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY) } catch { /* ignore */ }
  for (const l of listeners) l(event, s)
}
const mkSession = (u: AuthUser): Session => ({ access_token: 'demo', token_type: 'bearer', user: { id: u.id, email: u.email } })
const me = () => (db.users ?? []).find(u => u.id === session?.user.id)
const myCompanyId = () => me()?.company_id as string | undefined

// ─── RPC ─────────────────────────────────────────────────────
function rpc(fn: string, a: Record<string, any> = {}): { data: any; error: any } {
  const cid = myCompanyId()
  const quotes = (db.quotes ?? []).filter(q => q.company_id === cid
    && (!a.p_customer_id || q.customer_id === a.p_customer_id)
    && (!a.p_assignee_id || q.assignee_id === a.p_assignee_id))
  const sentish = (q: Row) => ['sent', 'downloaded', 'measure', 'won', 'lost'].includes(q.status)
  const sum = (l: Row[]) => Math.round(l.reduce((s, q) => s + Number(q.total_net || 0), 0) * 100) / 100

  switch (fn) {
    case 'is_super_admin': return { data: false, error: null }
    // the subscription as my_subscription() returns it; the demo trial started three days ago unless the row says otherwise
    case 'my_subscription': {
      const c = db.companies.find(x => x.id === cid) ?? {}
      const from = c.trial_from ?? new Date(Date.now() - 3 * 86400000).toISOString()
      const until = c.plan_until ?? new Date(Date.parse(from) + 14 * 86400000).toISOString()
      const status = c.plan_status ?? 'trial'
      const left = Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 86400000))
      const live = !['cancelled', 'deleted', 'expired'].includes(status) && Date.parse(until) >= Date.now()
      const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
      const used = (db.quotes ?? []).filter(q => q.company_id === cid && Date.parse(q.created_at) >= monthStart.getTime()).length
      const req = (db.plan_requests ?? []).filter(r => r.company_id === cid && ['pending', 'invoiced'].includes(r.status)).slice(-1)[0] ?? null
      const quota = c.quota_quotes ?? ({ basic: 30, pro: 100, enterprise: 300 } as Record<string, number>)[c.plan ?? 'trial'] ?? 100
      return { data: { plan: c.plan ?? 'trial', status, period: c.plan_period ?? null, price: c.plan_price ?? null, trial_from: from, until,
        now: new Date().toISOString(), days_left: left, live, quota, used, request: req }, error: null }
    }
    case 'request_plan': {
      const PRICE: Record<string, [number, number]> = { basic: [59, 49], pro: [149, 119], enterprise: [299, 249] }
      db.plan_requests = (db.plan_requests ?? []).map(r => r.company_id === cid && r.status === 'pending' ? { ...r, status: 'cancelled' } : r)
      const p = PRICE[a.p_plan] ?? [0, 0]
      const row = { id: crypto.randomUUID(), company_id: cid, plan: a.p_plan, period: a.p_period ?? 'monthly', status: 'pending',
        price: a.p_period === 'yearly' ? p[1] * 12 : p[0], note: a.p_note ?? null, created_at: new Date().toISOString() }
      db.plan_requests.push(row); persist()
      return { data: row.id, error: null }
    }
    case 'cancel_plan_request': {
      db.plan_requests = (db.plan_requests ?? []).map(r => r.id === a.p_id && r.status === 'pending' ? { ...r, status: 'cancelled' } : r)
      persist(); return { data: null, error: null }
    }
    case 'handle_onboarding': {
      if (!session) return { data: null, error: { message: 'Not signed in' } }
      if (me()) return { data: null, error: null }
      const companyId = uid()
      db.companies.push({ id: companyId, name: a.p_company_name, currency: 'EUR', po_prefix: 'PO', po_next_number: 1, address_street: null, address_city: null, address_postal_code: null, address_country: null, email: null, phone: null, tax_id: null, logo_url: null, bank_name: null, bank_iban: null, quote_prefix: 'P', quote_counter: 0, quote_terms: null, quote_terms_en: null, is_active: true, created_at: now(), updated_at: now() })
      db.users.push({ id: session.user.id, company_id: companyId, first_name: a.p_first_name, last_name: a.p_last_name, email: session.user.email, phone: null, is_admin: true, is_active: true, department_id: null, job_title: null, is_super_admin: false, created_at: now(), updated_at: now() })
      persist(); return { data: companyId, error: null }
    }
    case 'generate_quote_number': {
      const c = db.companies.find(x => x.id === a.p_company_id)
      if (!c) return { data: null, error: { message: 'forbidden' } }
      c.quote_counter = (c.quote_counter ?? 0) + 1; persist()
      return { data: `${c.quote_prefix || 'P'}-${new Date().getFullYear()}-${String(c.quote_counter).padStart(4, '0')}`, error: null }
    }
    case 'get_quote_dashboard_stats': {
      const recent = quotes.filter(q => Date.parse(q.created_at) >= Date.now() - 90 * 86400000)
      const won = recent.filter(q => q.status === 'won').length, lost = recent.filter(q => q.status === 'lost').length
      const month = new Date().toISOString().slice(0, 7)
      return { data: {
        pipeline_value: sum(quotes.filter(sentish)),
        win_rate: won + lost ? Math.round(won / (won + lost) * 1000) / 10 : 0,
        won_90d: won, lost_90d: lost,
        active_quotes: quotes.filter(sentish).length,
        realized_this_month: sum(quotes.filter(q => q.status === 'won' && q.created_at.slice(0, 7) === month)),
      }, error: null }
    }
    case 'get_quote_trends': {
      const months = a.p_months ?? 12
      const out = []
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i)
        const key = d.toISOString().slice(0, 7)
        const inM = quotes.filter(q => q.created_at.slice(0, 7) === key)
        out.push({ period: key, sent_count: inM.filter(sentish).length, sent_value: sum(inM.filter(sentish)), realized_count: inM.filter(q => q.status === 'won').length, realized_value: sum(inM.filter(q => q.status === 'won')) })
      }
      return { data: out, error: null }
    }
    case 'get_customer_stats': {
      const data = (db.customers ?? []).filter(c => c.company_id === cid).map(c => {
        const qs = quotes.filter(q => q.customer_id === c.id && (!a.p_status || q.status === a.p_status))
        const sent = qs.filter(sentish), won = qs.filter(q => q.status === 'won')
        return { customer_id: c.id, customer_name: c.name, sent_value: sum(sent), realized_value: sum(won), sent_count: sent.length, realized_count: won.length, win_rate: sent.length ? Math.round(won.length / sent.length * 1000) / 10 : 0 }
      }).sort((x, y) => y.sent_value - x.sent_value)
      return { data, error: null }
    }
    case 'set_user_active': { const u = db.users.find(x => x.id === a.p_user_id); if (u) u.is_active = a.p_active; persist(); return { data: null, error: null } }
    case 'set_user_permissions': {
      for (const [module, lvl] of Object.entries(a.p_perms ?? {})) {
        db.user_permissions = (db.user_permissions ?? []).filter(p => !(p.user_id === a.p_user_id && p.module === module))
        db.user_permissions.push({ id: crypto.randomUUID(), user_id: a.p_user_id, module, can_view: lvl !== 'none', can_create: lvl === 'edit', can_approve: false, can_pay: false })
      }
      persist(); return { data: null, error: null }
    }
    case 'set_user_admin': { const u = db.users.find(x => x.id === a.p_user_id); if (u) u.is_admin = a.p_is_admin; persist(); return { data: null, error: null } }
    // public configurator in demo mode: same shape as the SQL function (margin folded into prices)
    case 'get_configurator':
    case 'get_configurator_internal': {
      const c = db.companies[0]
      const wp = (c.window_pricing ?? {}) as Record<string, any>
      const mf = 1 + Number(wp.margin_pct ?? 45) / 100
      const lmf = 1 + Number(wp.labour_margin_pct ?? wp.margin_pct ?? 45) / 100
      const hw = { tilt_turn: 20, turn: 15, tilt: 18, passive: 10, slide_window: 40, slide: 120, lift_slide: 450, ...(wp.hw ?? {}) } as Record<string, number>
      const hwM = { tilt_turn: 1, turn: 1, tilt: 1, passive: 0.5, slide_window: 2, slide: 5, lift_slide: 20, ...(wp.hw_m ?? {}) } as Record<string, number>
      const r2 = (n: number) => Math.round(n * 100) / 100
      const active = (t: string) => (db[t] ?? []).filter((x: Row) => x.company_id === c.id && x.is_active !== false)
      return { data: {
        company: { name: c.name, logo_url: c.logo_url, email: c.email, phone: c.phone, seller: (() => { const us = (db.users ?? []).filter((u: Row) => u.company_id === c.id && u.is_active !== false); const u = us.find((x: Row) => x.id === c.default_seller_id) ?? us.find((x: Row) => x.is_admin) ?? us[0]; return u ? { name: `${u.first_name} ${u.last_name}`.trim(), email: u.email ?? null, phone: u.phone ?? null } : null })(), currency: c.currency || 'EUR', accent: c.configurator_accent || '#101112', intro: c.configurator_intro ?? null, show_prices: !(c.configurator_price_mode === 'never' && (c.configurator_end_mode ?? 'enquiry') === 'enquiry'), vat_rate: c.vat_payer === false ? 0 : 22, area: c.configurator_area ?? null, price_mode: c.configurator_price_mode ?? 'live', end_mode: c.configurator_end_mode ?? 'enquiry', logo_size: c.configurator_logo_size ?? 'm', theme: c.configurator_theme ?? null },
        systems: active('window_systems').map((s: Row) => ({ ...s, frame_m: Number(s.frame_m ?? 0) * mf, sash_m: Number(s.sash_m ?? 0) * mf, mullion_m: Number(s.mullion_m ?? 0) * mf, bead_m: Number(s.bead_m ?? 0) * mf })),
        types: active('window_types'),
        prices: (db.window_prices ?? []).filter((p: Row) => p.company_id === c.id),
        combos: (db.window_prices ?? []).filter((p: Row) => p.company_id === c.id).map((p: Row) => ({ system_id: p.system_id, type_id: p.type_id })),
        options: active('window_options'),
        builder: wp.offer?.windows || wp.offer?.slidingWindows || wp.offer?.doors || wp.offer?.sliding || (wp.offer?.roof !== false && wp.roof) ? { offer: wp.offer, colors: wp.colors ?? null,
          glass: (wp.glass ?? []).map((g: Row) => ({ ...g, cost_m2: Number(g.cost_m2 ?? 0) * mf })),
          handles: (wp.handles ?? []).map((h: Row) => ({ ...h, cost: Number(h.cost ?? 0) * mf })),
          sills: (wp.sills ?? []).map((x: Row) => ({ ...x, cost_m: Number(x.cost_m ?? 0) * mf, cost_m2: Number(x.cost_m2 ?? 0) * mf })),
          spacers: (wp.spacers ?? []).map((x: Row) => ({ ...x, cost_m: Number(x.cost_m ?? 0) * mf })),
          trims: (wp.trims ?? []).map((x: Row) => ({ ...x, cost_m: Number(x.cost_m ?? 0) * mf })),
          shade_colors: wp.shade_colors ?? [],
          shading: (wp.shading ?? []).map((x: Row) => ({ ...x, cost: Number(x.cost ?? 0) * mf, fixed: Number(x.fixed ?? 0) * mf, per_w: Number(x.per_w ?? 0) * mf, per_h: Number(x.per_h ?? 0) * mf, min: r2(Number(x.min ?? 0)),
            box_bevel_cost: Number(x.box_bevel_cost ?? 0) * mf, adapter_m: Number(x.adapter_m ?? 0) * mf,
            integrated: x.integrated ? Object.fromEntries(Object.entries(x.integrated).map(([k, v]) => [k, Number(v ?? 0) * mf])) : undefined })),
          roof: wp.offer?.roof !== false && wp.roof ? {
          models: wp.roof.models ?? [], flashings: wp.roof.flashings ?? [],
        } : null, pricing: {
          hw: Object.fromEntries(Object.entries(hw).map(([k, v]) => [k, Number(v) * mf])),
          hw_m: Object.fromEntries(Object.entries(hwM).map(([k, v]) => [k, Number(v) * mf])),
          glass_m2: Number(wp.glass_m2 ?? 32) * mf, glass_min_m2: Number(wp.glass_min_m2 ?? 0), glass_rebate_mm: Number(wp.glass_rebate_mm ?? 13), overlap_mm: Number(wp.overlap_mm ?? 8), sill_overhang_in: Number(wp.sill_overhang_in ?? 0), trim_service_id: wp.trim_service_id ?? null, sill_overhang_out: Number(wp.sill_overhang_out ?? 0), vent_sash: Number(wp.vent_sash ?? 0) * mf, labour_window: Number(wp.labour_window ?? 30) * lmf, labour_sash: Number(wp.labour_sash ?? 22) * lmf, labour_frame_m: Number(wp.labour_frame_m ?? 0) * lmf, labour_sash_m: Number(wp.labour_sash_m ?? 0) * lmf, labour_field: Number(wp.labour_field ?? 12) * lmf, labour_bar: Number(wp.labour_bar ?? 8) * lmf, labour_m2: Number(wp.labour_m2 ?? 0) * lmf,
          waste_pct: Number(wp.waste_pct ?? 6), margin_pct: 0, labour_margin_pct: 0, both_sides_pct: Number(wp.both_sides_pct ?? 10),
        } } : null,
      }, error: null }
    }
    case 'submit_configuration': {
      const c = db.companies[0]
      const d = new Date(); d.setDate(d.getDate() + (c.default_valid_days || 30))
      return { data: { quote_number: 'DEMO-' + Math.floor(Math.random() * 9000 + 1000), valid_until: d.toISOString().slice(0, 10), company: c }, error: null }
    }
    default: return { data: null, error: { message: `Demo način: funkcija ${fn} ni na voljo` } }
  }
}

// ─── Storage (in-memory blobs; uploads last until page reload) ───
const files = new Map<string, Blob>()
const storage = {
  from: (_bucket: string) => ({
    upload: async (path: string, file: Blob) => { files.set(path, file); return { data: { path }, error: null } },
    download: async (path: string) => files.has(path) ? { data: files.get(path)!, error: null } : { data: null, error: { message: 'Not found' } },
    list: async (folder: string) => ({ data: [...files.keys()].filter(k => k.startsWith(folder + '/')).map(k => ({ name: k.slice(folder.length + 1) })), error: null }),
    remove: async (paths: string[]) => { paths.forEach(p => files.delete(p)); return { data: null, error: null } },
    createSignedUrl: async (path: string) => files.has(path) ? { data: { signedUrl: URL.createObjectURL(files.get(path)!) }, error: null } : { data: null, error: { message: 'Not found' } },
    getPublicUrl: (path: string) => ({ data: { publicUrl: files.has(path) ? URL.createObjectURL(files.get(path)!) : '' } }),
  }),
}

// ─── Client ──────────────────────────────────────────────────
export const demoClient: any = {
  from: (table: string) => new Query(table),
  rpc: (fn: string, args?: Record<string, any>) => Promise.resolve().then(() => rpc(fn, args)),
  storage,
  functions: { invoke: async () => ({ data: null, error: { message: 'Demo način: vabila po e-pošti niso na voljo' } }) },
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
    onAuthStateChange: (cb: Listener) => {
      listeners.add(cb)
      queueMicrotask(() => cb('INITIAL_SESSION', session))
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
    },
    signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
      const u = auth.find(x => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password)
      if (!u) return { data: { session: null, user: null }, error: { message: 'Napačen e-naslov ali geslo' } }
      setSession(mkSession(u), 'SIGNED_IN'); return { data: { session, user: session!.user }, error: null }
    },
    signUp: async ({ email, password }: { email: string; password: string }) => {
      if (auth.some(x => x.email.toLowerCase() === email.trim().toLowerCase())) return { data: { session: null, user: null }, error: { message: 'Uporabnik s tem e-naslovom že obstaja' } }
      const u = { id: uid(), email: email.trim(), password }
      auth = [...auth, u]; save(AUTH_KEY, auth)
      setSession(mkSession(u), 'SIGNED_IN'); return { data: { session, user: session!.user }, error: null }
    },
    signOut: async () => { setSession(null, 'SIGNED_OUT'); return { error: null } },
    updateUser: async (attrs: { password?: string }) => {
      if (attrs.password && session) { auth = auth.map(x => x.id === session!.user.id ? { ...x, password: attrs.password! } : x); save(AUTH_KEY, auth) }
      return { data: { user: session?.user ?? null }, error: null }
    },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
  },
}

export function resetDemo() {
  for (const k of [DB_KEY, AUTH_KEY, SESSION_KEY]) try { localStorage.removeItem(k) } catch { /* ignore */ }
  location.href = '/login'
}

// Demo team: two more colleagues
;(function ensureDemoTeam() {
  const c = db.companies?.[0]
  if (!c || (db.users ?? []).length > 1) return
  for (const [i, [fn, ln]] of [['Marko', 'Kralj'], ['Ana', 'Zupan']].entries()) {
    db.users.push({ id: `demo-worker-${i + 1}`, company_id: c.id, first_name: fn, last_name: ln, email: `${fn.toLowerCase()}@okna-novak.si`, phone: null, is_admin: false, is_active: true, department_id: null, job_title: null, is_super_admin: false, created_at: now(), updated_at: now() })
  }
  persist()
})()

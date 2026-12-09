/** What the super admin panel reads. The shapes mirror the SECURITY DEFINER functions in the database. */

export interface AdminCompany {
  id: string
  name: string
  created_at: string
  is_active: boolean
  email: string | null
  phone: string | null
  plan: string
  plan_status: string
  plan_until: string | null
  plan_note: string | null
  plan_price: number | null
  plan_period: string
  users: number
  quotes: number
  quote_value: number
  web_quotes: number
  enquiries: number
  last_quote_at: string | null
  last_activity: string
  last_sign_in: string | null
  published: boolean
  onboarding_done: boolean
  invoiced: number
  paid: number
  overdue: number
  /** the company's own limits, null when it runs on the plan's numbers */
  quota_quotes: number | null
  quota_users: number | null
  /** how much of the allowance is gone: this month, and the month before it */
  quotes_month: number
  quotes_prev_month: number
  over_quota: boolean
}

/** One invoice Fenestio issued to a company. Written elsewhere, recorded here. */
export interface Invoice {
  id: string
  company_id: string
  company_name: string
  number: string
  status: string
  issued_at: string
  due_at: string
  sent_at: string | null
  paid_at: string | null
  period_from: string | null
  period_to: string | null
  amount_net: number
  vat_rate: number
  amount_gross: number
  paid_amount: number | null
  note: string | null
}

export interface Billing {
  days: number
  mrr: number; arr: number; paying: number; no_price: number
  invoiced: number; prev_invoiced: number; paid: number; prev_paid: number
  open_amount: number; open_count: number
  overdue_amount: number; overdue_count: number
  paid_total: number
  avg_days_to_pay: number | null
  months: { month: string; invoiced: number; paid: number }[]
}

export const INVOICE_STATUS: Record<string, { label: string; style: React.CSSProperties }> = {
  issued:    { label: 'Izdan',      style: { backgroundColor: '#f0eafd', color: '#6b3fc4' } },
  sent:      { label: 'Poslan',     style: { backgroundColor: '#fef3cd', color: '#8a6100' } },
  paid:      { label: 'Plačan',     style: { backgroundColor: '#dbfce7', color: '#267a47' } },
  cancelled: { label: 'Storniran',  style: { backgroundColor: '#eeeff1', color: '#52525b' } },
  overdue:   { label: 'Zapadel',    style: { backgroundColor: '#feeee1', color: '#9e3f00' } },
}

/** Overdue is not a status anybody sets: it is what an unpaid invoice becomes when its date passes. */
export function invoiceState(i: { status: string; due_at: string }): string {
  if ((i.status === 'issued' || i.status === 'sent') && Date.parse(i.due_at) < Date.now() - 86400000) return 'overdue'
  return i.status
}

export interface MonthRow { month: string; companies: number; users: number; quotes: number; value?: number }

export interface Overview {
  days: number
  companies: number; companies_active: number; companies_paying: number
  companies_trial: number; companies_past_due: number; companies_cancelled: number
  users: number; quotes: number; quote_value: number; web_quotes: number; published: number
  new_companies: number; new_users: number; new_quotes: number; new_quote_value: number; active_companies: number
  prev_companies: number; prev_users: number; prev_quotes: number; prev_quote_value: number; prev_active_companies: number
  months: MonthRow[]
}

/** whatever the billing period, what a company is worth in a month */
export const monthlyPrice = (c: { plan_price: number | null; plan_period: string }) =>
  c.plan_price == null ? 0 : c.plan_period === 'yearly' ? c.plan_price / 12 : c.plan_price

export interface AuditRow {
  id: string
  actor_email: string | null
  action: string
  company_id: string | null
  company_name: string | null
  detail: Record<string, unknown> | null
  created_at: string
}

/** Every action the panel writes down, in the words the log shows. */
export const AUDIT_ACTIONS: Record<string, string> = {
  invoice_new: 'Nov račun',
  invoice_edit: 'Račun spremenjen',
  invoice_sent: 'Račun poslan',
  invoice_paid: 'Račun plačan',
  invoice_issued: 'Račun znova izdan',
  invoice_cancelled: 'Račun storniran',
  invoice_delete: 'Račun izbrisan',
  enter_company: 'Vstop v podjetje',
  leave_company: 'Izhod iz podjetja',
  set_plan: 'Sprememba naročnine',
  company_on: 'Podjetje aktivirano',
  company_off: 'Podjetje deaktivirano',
  user_on: 'Uporabnik aktiviran',
  user_off: 'Uporabnik deaktiviran',
  export: 'Izvoz podatkov',
}

export const num = (n: number) => (Number(n) || 0).toLocaleString('sl-SI')
export const money = (n: number) =>
  (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
export const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('sl-SI') : '—')
export const dayTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('sl-SI', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

/** How a number moved against the period before it; null when there is nothing to compare with. */
/**
 * The change against the period just before, as a percentage. With nothing to compare against there is
 * no percentage: "100 %" against a period in which nothing happened says nothing, so the card then
 * carries only the number of the period before it.
 */
export function delta(now: number, before: number): { pct: number; up: boolean } | null {
  if (!before) return null
  const pct = Math.round(((now - before) / before) * 100)
  if (pct === 0) return null
  return { pct: Math.abs(pct), up: pct > 0 }
}

/**
 * The window a date must fall in: the preset, or the two dates if either is filled in, which win.
 * `to` counts the whole day. Everything is in the browser's own time, as the tables show it.
 */
export function dateWindow(since: string, from: string, to: string): { a: number; b: number } {
  const a = from ? Date.parse(from) : since ? Date.now() - Number(since) * 86400000 : -Infinity
  const b = to ? Date.parse(to) + 86400000 : Infinity
  return { a: Number.isNaN(a) ? -Infinity : a, b: Number.isNaN(b) ? Infinity : b }
}
export const inWindow = (iso: string | null, w: { a: number; b: number }) => {
  if (w.a === -Infinity && w.b === Infinity) return true
  const t = iso ? Date.parse(iso) : NaN
  return !Number.isNaN(t) && t >= w.a && t < w.b
}

export const PERIODS: [number, string][] = [[7, '7 dni'], [30, '30 dni'], [90, '90 dni'], [365, 'leto']]

/** the last n months, oldest first, as YYYY-MM */
export function MONTH_KEYS(n = 12): string[] {
  const out: string[] = []
  const d = new Date()
  d.setDate(1)
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

/**
 * What each plan brought in, month by month: either what was invoiced (by the date of the invoice)
 * or what came in (by the date it was paid). The plan is the one the company is on now — an invoice
 * does not carry one — which is right while a company stays on its plan and worth knowing if it moves.
 */
export function byPlanPerMonth(
  invoices: Invoice[],
  planOf: Map<string, string>,
  plans: string[],
  mode: 'invoiced' | 'paid',
  months = 12,
): Record<string, string | number>[] {
  const keys = MONTH_KEYS(months)
  const rows = new Map(keys.map(k => [k, Object.fromEntries([['month', k], ...plans.map(p => [p, 0])]) as Record<string, string | number>]))
  for (const i of invoices) {
    const when = mode === 'paid' ? i.paid_at : i.issued_at
    if (!when) continue
    const key = when.slice(0, 7)
    const row = rows.get(key)
    if (!row) continue
    const plan = planOf.get(i.company_id) ?? 'trial'
    if (!plans.includes(plan)) continue
    const amount = mode === 'paid' ? Number(i.paid_amount ?? i.amount_net) : Number(i.amount_net)
    row[plan] = Number(row[plan] ?? 0) + (Number.isFinite(amount) ? amount : 0)
  }
  return keys.map(k => rows.get(k)!)
}

/** A subscription whose period is about to end and has no bill written for it yet. */
export interface DueRow {
  company_id: string
  name: string
  plan: string
  plan_status: string
  price: number
  period: string
  period_from: string
  period_to: string
  due_at: string
  days_left: number
}

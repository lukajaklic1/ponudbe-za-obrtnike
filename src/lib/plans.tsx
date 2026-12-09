/**
 * Subscriptions, as the super admin panel and the app both see them.
 *
 * Until payments run themselves, the plan is set by hand in the panel. Only a cancelled subscription closes
 * the app; an overdue one warns and keeps working, because locking a window maker out of their own quotes
 * over a late invoice costs more goodwill than it recovers.
 */
export const PLANS: Record<string, { label: string; hint: string }> = {
  trial:      { label: 'Preizkus',    hint: '14 dni brezplačno' },
  basic:      { label: 'Starter',     hint: '1 uporabnik · 20 ponudb na mesec' },
  pro:        { label: 'Professional', hint: '5 uporabnikov · 100 ponudb na mesec' },
  enterprise: { label: 'Business',    hint: '15 uporabnikov · 300 ponudb na mesec' },
}

/**
 * How many quotes a month a plan carries, as the price list sells them (the stored keys are older than
 * the names on the website: basic = Starter, pro = Professional, enterprise = Business).
 *
 * The limit is SOFT, and that is the rule: the configurator never stops and is never locked, because a
 * window maker must not lose a customer's enquiry over our invoice. What the limit does instead:
 *   · a new quote cannot be started by hand once the month's allowance is used up,
 *   · the quotes that arrive over the allowance come in locked — they are kept and counted, but they
 *     open only after an upgrade or when the next month starts.
 */
export const QUOTES_A_MONTH: Record<string, number> = { trial: 100, basic: 20, pro: 100, enterprise: 300 }
export const quotaOf = (plan: string | null | undefined) => QUOTES_A_MONTH[plan ?? 'trial'] ?? QUOTES_A_MONTH.trial

const monthOf = (iso: string) => iso.slice(0, 7)
export const thisMonth = () => new Date().toISOString().slice(0, 7)

/** How many quotes this company has made in the current month, whoever made them. */
export const usedThisMonth = (rows: { created_at: string }[]) => rows.filter(q => monthOf(q.created_at) === thisMonth()).length

/**
 * The quotes that went over the allowance of the month they were made in, oldest first — so the ones a
 * company worked on stay open and only the overflow is held back. Raising the plan unlocks them at once.
 */
export function lockedQuotes<T extends { id: string; created_at: string }>(rows: T[], quota: number): Set<string> {
  const months = new Map<string, T[]>()
  for (const q of rows) {
    const k = monthOf(q.created_at)
    const list = months.get(k)
    if (list) list.push(q); else months.set(k, [q])
  }
  const locked = new Set<string>()
  for (const list of months.values()) {
    list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    for (const q of list.slice(quota)) locked.add(q.id)
  }
  return locked
}

export const PLAN_STATUS: Record<string, { label: string; style: React.CSSProperties }> = {
  trial:     { label: 'Preizkus',   style: { backgroundColor: '#fef3cd', color: '#8a6100' } },
  active:    { label: 'Plačuje',    style: { backgroundColor: '#dbfce7', color: '#267a47' } },
  past_due:  { label: 'Zapadlo',    style: { backgroundColor: '#feeee1', color: '#9e3f00' } },
  cancelled: { label: 'Preklicano', style: { backgroundColor: '#eeeff1', color: '#52525b' } },
}

export function PlanBadge({ plan, status }: { plan: string; status: string }) {
  const st = PLAN_STATUS[status] ?? PLAN_STATUS.trial
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={st.style}>{st.label}</span>
      <span className="text-xs font-medium text-[#5e5e5e]">{PLANS[plan]?.label ?? plan}</span>
    </span>
  )
}

export interface PlanFields {
  plan_status?: string | null
  plan_until?: string | null
  is_active?: boolean
  last_activity?: string | null
  onboarding_done?: boolean
  published?: boolean
  created_at?: string
  /** how many of its invoices are unpaid past their date */
  overdue?: number
}

const DAY = 86400000
export const daysLeft = (until: string | null | undefined) =>
  until ? Math.ceil((Date.parse(until) - Date.now()) / DAY) : null

/** The app is closed only for a cancelled subscription, and only once its date has passed. */
export function planBlocked(c: PlanFields | null | undefined): boolean {
  if (!c || c.plan_status !== 'cancelled') return false
  const left = daysLeft(c.plan_until)
  return left === null || left <= 0
}

export type Warning = { kind: 'past_due' | 'invoice' | 'ending' | 'cancelled' | 'idle' | 'unpublished' | 'off'; label: string }

/** What a company needs looking at, strongest first. The panel sorts its attention list by this. */
export function companyWarning(c: PlanFields): Warning | null {
  if (c.is_active === false) return { kind: 'off', label: 'Deaktivirano' }
  if (c.plan_status === 'cancelled') return { kind: 'cancelled', label: 'Preklicano' }
  if (c.plan_status === 'past_due') return { kind: 'past_due', label: 'Plačilo zapadlo' }
  // an unpaid invoice past its date, even while the plan itself still says active
  if (c.overdue && c.overdue > 0) return { kind: 'invoice', label: c.overdue === 1 ? 'Zapadel račun' : `${c.overdue} zapadlih računov` }
  const left = daysLeft(c.plan_until)
  if (c.plan_status === 'trial' && left !== null && left <= 7) {
    return { kind: 'ending', label: left <= 0 ? 'Preizkus je potekel' : `Preizkus poteče čez ${left} dni` }
  }
  const idle = c.last_activity ? Math.floor((Date.now() - Date.parse(c.last_activity)) / DAY) : null
  if (idle !== null && idle >= 30) return { kind: 'idle', label: `Brez aktivnosti ${idle} dni` }
  // a company that signed up but never published the configurator is a set-up that stalled
  if (c.published === false && c.created_at && Date.now() - Date.parse(c.created_at) > 7 * DAY) {
    return { kind: 'unpublished', label: 'Konfigurator ni objavljen' }
  }
  return null
}

export const WARNING_STYLE: Record<Warning['kind'], React.CSSProperties> = {
  off:         { backgroundColor: '#eeeff1', color: '#52525b' },
  cancelled:   { backgroundColor: '#eeeff1', color: '#52525b' },
  past_due:    { backgroundColor: '#feeee1', color: '#9e3f00' },
  invoice:     { backgroundColor: '#feeee1', color: '#9e3f00' },
  ending:      { backgroundColor: '#fef3cd', color: '#8a6100' },
  idle:        { backgroundColor: '#fef3cd', color: '#8a6100' },
  unpublished: { backgroundColor: '#e5eeff', color: '#215bcf' },
}

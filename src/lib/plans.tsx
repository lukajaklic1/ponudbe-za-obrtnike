/**
 * Subscriptions, as the super admin panel and the app both see them.
 *
 * Until payments run themselves, the plan is set by hand in the panel. Only a cancelled subscription closes
 * the app; an overdue one warns and keeps working, because locking a window maker out of their own quotes
 * over a late invoice costs more goodwill than it recovers.
 */
export const PLANS: Record<string, { label: string; hint: string }> = {
  trial:      { label: 'Preizkus',    hint: '14 dni brezplačno' },
  basic:      { label: 'Starter',     hint: '1 uporabnik · 30 ponudb na mesec' },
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
export const QUOTES_A_MONTH: Record<string, number> = { trial: 100, basic: 30, pro: 100, enterprise: 300 }
export const quotaOf = (plan: string | null | undefined) => QUOTES_A_MONTH[plan ?? 'trial'] ?? QUOTES_A_MONTH.trial

/** How many people may work in a company. Same keys, same mapping as the quotes. */
export const USERS_IN_PLAN: Record<string, number> = { trial: 5, basic: 1, pro: 5, enterprise: 15 }
export const usersQuotaOf = (plan: string | null | undefined) => USERS_IN_PLAN[plan ?? 'trial'] ?? USERS_IN_PLAN.trial

/**
 * What a plan unlocks, as the price list sells it: the look of the configurator (own logo, colours and
 * typeface), the second language, user roles and the finer permissions. The limits above say how much
 * a company may do; this says what it may reach for.
 */
export type PlanFeature = 'branding' | 'languages' | 'roles' | 'permissions' | 'analytics'
const LEVEL: Record<string, number> = { trial: 2, basic: 1, pro: 2, enterprise: 3 }
const NEEDS: Record<PlanFeature, number> = { branding: 2, languages: 2, roles: 2, permissions: 3, analytics: 2 }
export const planLevel = (plan: string | null | undefined) => LEVEL[plan ?? 'trial'] ?? LEVEL.trial
export const can = (plan: string | null | undefined, f: PlanFeature) => planLevel(plan) >= NEEDS[f]
/** The plan a feature starts at, for the sentence that says so. */
export const featurePlan = (f: PlanFeature) => (NEEDS[f] >= 3 ? 'Business' : 'Professional')

const monthOf = (iso: string) => iso.slice(0, 7)
export const thisMonth = () => new Date().toISOString().slice(0, 7)

/** How many quotes this company has made in the current month, whoever made them. */
export const usedThisMonth = (rows: { created_at: string }[]) => rows.filter(q => monthOf(q.created_at) === thisMonth()).length

/** The month before this one, so the panel shows whether a company is growing or going quiet. */
export const usedPrevMonth = (rows: { created_at: string }[]) => {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1)
  const k = d.toISOString().slice(0, 7)
  return rows.filter(q => monthOf(q.created_at) === k).length
}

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
  expired:   { label: 'Poteklo',    style: { backgroundColor: '#fde8e7', color: '#b42318' } },
  cancelled: { label: 'Preklicano', style: { backgroundColor: '#eeeff1', color: '#52525b' } },
  // the company asked for everything of theirs to be deleted; only a name and a date are left
  deleted:   { label: 'Izbrisano',  style: { backgroundColor: '#f4f4f5', color: '#71717a' } },
}

/**
 * Whether the subscription still allows work to be made. The same rule the database holds: a trial or
 * a late payment lasts until its date, and after that only reading is left — the quotes, the customers
 * and the price list stay, new quotes and a published configurator do not.
 */
export function isLive(c: { is_active?: boolean; plan_status?: string | null; plan_until?: string | null } | null | undefined) {
  if (!c) return true
  if (c.is_active === false) return false
  if (c.plan_status === 'cancelled' || c.plan_status === 'deleted' || c.plan_status === 'expired') return false
  return !c.plan_until || Date.parse(c.plan_until) >= Date.now()
}

/** how many days a trial still has; null when there is no date */
export function daysOfPlanLeft(c: { plan_until?: string | null } | null | undefined) {
  if (!c?.plan_until) return null
  return Math.ceil((Date.parse(c.plan_until) - Date.now()) / 86400000)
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
  /** the month's allowance is used up — a company to call, not a problem to fix */
  over_quota?: boolean
}

const DAY = 86400000
export const daysLeft = (until: string | null | undefined) =>
  until ? Math.ceil((Date.parse(until) - Date.now()) / DAY) : null

/**
 * The app is closed only for a company whose data is gone. An expired trial, a lapsed or a cancelled
 * subscription keep the app open for reading — the quotes, the customers and the price list are theirs —
 * while new quotes and the configurator wait for a plan (the database holds that line).
 */
export function planBlocked(c: PlanFields | null | undefined): boolean {
  return !!c && c.plan_status === 'deleted'
}

export type Warning = { kind: 'past_due' | 'invoice' | 'quota' | 'ending' | 'cancelled' | 'idle' | 'unpublished' | 'off'; label: string }

/** What a company needs looking at, strongest first. The panel sorts its attention list by this. */
export function companyWarning(c: PlanFields): Warning | null {
  if (c.is_active === false) return { kind: 'off', label: 'Deaktivirano' }
  if (c.plan_status === 'cancelled') return { kind: 'cancelled', label: 'Preklicano' }
  if (c.plan_status === 'expired') return { kind: 'ending', label: 'Naročnina je potekla' }
  if (c.plan_status === 'past_due') return { kind: 'past_due', label: 'Plačilo zapadlo' }
  // an unpaid invoice past its date, even while the plan itself still says active
  if (c.overdue && c.overdue > 0) return { kind: 'invoice', label: c.overdue === 1 ? 'Zapadel račun' : `${c.overdue} zapadlih računov` }
  // the month is full: they are working, and the plan is in their way
  if (c.over_quota) return { kind: 'quota', label: 'Mesečna meja dosežena' }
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
  quota:       { backgroundColor: '#e5eeff', color: '#215bcf' },
  ending:      { backgroundColor: '#fef3cd', color: '#8a6100' },
  idle:        { backgroundColor: '#fef3cd', color: '#8a6100' },
  unpublished: { backgroundColor: '#e5eeff', color: '#215bcf' },
}

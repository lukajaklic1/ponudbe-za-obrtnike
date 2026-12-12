/**
 * The company's subscription as the app shows it: one call to the server (my_subscription), and from
 * it the words, the colour and the button every place uses — the card in the settings, the card in
 * the sidebar, the line at the top and the quote counter. Days are counted by the server's clock.
 *
 * Choosing a plan is a request, not a payment: the super admin writes a proforma from it, and the plan
 * switches on when the proforma is paid. Nothing is charged by itself.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { supabase } from './supabase'

export type PlanKey = 'basic' | 'pro' | 'enterprise'
export type Period = 'monthly' | 'yearly'

export interface PlanRequest {
  id: string; plan: PlanKey; period: Period; status: 'pending' | 'invoiced'; price: number | null; created_at: string
  invoice?: { number: string; amount: number; due_at: string; status: string; file_url: string | null } | null
}

export interface Subscription {
  plan: string; status: string; period: Period | null; price: number | null
  trial_from: string | null; until: string | null; now: string
  days_left: number | null; live: boolean; quota: number; used: number
  request: PlanRequest | null
}

/**
 * The plans on sale, as the price list on the website sells them (net prices, without VAT).
 * The database prices a request with plan_list_price(); the two must say the same.
 */
export const OFFER: { key: PlanKey; name: string; month: number; year: number; users: number; quotes: number; who: string; items: string[] }[] = [
  { key: 'basic', name: 'Starter', month: 59, year: 49, users: 1, quotes: 30, who: 'Za samostojne ponudnike oken.',
    items: ['Spletni konfigurator', 'Ponudbe in stranke', 'Ceniki in kalkulacije', 'Ponudbe v PDF'] },
  { key: 'pro', name: 'Professional', month: 149, year: 119, users: 5, quotes: 100, who: 'Za manjše in rastoče prodajne ekipe.',
    items: ['Vse iz paketa Starter', 'Lasten dizajn konfiguratorja', 'Dva jezika', 'Napredna analitika'] },
  { key: 'enterprise', name: 'Business', month: 299, year: 249, users: 15, quotes: 300, who: 'Za večje ponudnike in proizvajalce oken.',
    items: ['Vse iz paketa Professional', 'Napredne pravice', 'Pomoč pri vzpostavitvi', 'Prednostna podpora'] },
]
export const planName = (k: string | null | undefined) =>
  OFFER.find(p => p.key === k)?.name ?? (k === 'trial' || !k ? 'Preizkus' : k)
/** what the period costs, net: the month's price, or the whole year at the yearly rate */
export const periodPrice = (k: PlanKey, period: Period) => {
  const p = OFFER.find(x => x.key === k)!
  return period === 'yearly' ? p.year * 12 : p.month
}
export const eur = (n: number) => `${n.toLocaleString('sl-SI', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
export const dateSl = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('sl-SI') : '—')

// ── the words and colours of a state ────────────────────────────────────────
const TONE = {
  green:  { backgroundColor: '#dbfce7', color: '#267a47' },
  blue:   { backgroundColor: '#e5eeff', color: '#215bcf' },
  amber:  { backgroundColor: '#fef3cd', color: '#8a6100' },
  orange: { backgroundColor: '#feeee1', color: '#9e3f00' },
  red:    { backgroundColor: '#fde8e7', color: '#b42318' },
  grey:   { backgroundColor: '#eeeff1', color: '#52525b' },
} satisfies Record<string, CSSProperties>
export type Tone = keyof typeof TONE
export const toneStyle = (t: Tone) => TONE[t]
/** the colour of the countdown bar and of the big number */
export const toneInk: Record<Tone, string> = {
  green: '#1f9d55', blue: '#215bcf', amber: '#c28a00', orange: '#d9600f', red: '#b42318', grey: '#71717a',
}

export interface SubView {
  trial: boolean
  /** the small badge: Aktiven preizkus, Kmalu poteče, Potekel … */
  badge: string; tone: Tone
  /** the one sentence: "Še 12 dni brezplačnega preizkusa", "Preizkus je potekel" … */
  headline: string
  /** the button, always there */
  cta: string
  /** how much of the trial has gone, 0–1; null outside a trial */
  spent: number | null
  /** the request that is waiting, in words */
  pending: string | null
}

export function viewOf(s: Subscription): SubView {
  const left = s.days_left ?? null
  const trial = s.status === 'trial' || (s.status === 'expired' && (s.plan === 'trial' || !s.plan))
  const from = s.trial_from ? Date.parse(s.trial_from) : null
  const until = s.until ? Date.parse(s.until) : null
  const now = Date.parse(s.now)
  const spent = trial && from && until && until > from ? Math.min(1, Math.max(0, (now - from) / (until - from))) : null
  const pending = s.request
    ? s.request.status === 'invoiced'
      ? `Predračun za paket ${planName(s.request.plan)} je izdan — paket aktiviramo ob plačilu.`
      : `Prošnja za paket ${planName(s.request.plan)} je v obdelavi. Kmalu vas kontaktiramo.`
    : null

  const over = !s.live || (left !== null && left <= 0)
  if (s.status === 'cancelled') {
    return { trial, badge: 'Preklicana', tone: 'grey', headline: 'Naročnina je preklicana', cta: 'Obnovite paket', spent, pending }
  }
  if (trial) {
    if (over) return { trial, badge: 'Potekel', tone: 'red', headline: 'Preizkus je potekel', cta: 'Aktivirajte paket', spent: 1, pending }
    if (left !== null && left <= 3) {
      return { trial, badge: 'Kmalu poteče', tone: 'orange', headline: left === 1 ? 'Preizkus se izteče jutri' : 'Preizkus se kmalu izteče', cta: 'Izberite paket', spent, pending }
    }
    if (left !== null && left <= 7) {
      return { trial, badge: 'Aktiven preizkus', tone: 'amber', headline: `Preizkus se izteče čez ${left} dni`, cta: 'Izberite paket', spent, pending }
    }
    return { trial, badge: 'Aktiven preizkus', tone: 'green', headline: `Še ${left ?? 14} dni brezplačnega preizkusa`, cta: 'Nadgradite paket', spent, pending }
  }
  if (over || s.status === 'expired') {
    return { trial, badge: 'Potekel', tone: 'red', headline: 'Naročnina je potekla', cta: 'Aktivirajte paket', spent, pending }
  }
  if (s.status === 'past_due') {
    return { trial, badge: 'Plačilo zapadlo', tone: 'orange', headline: 'Plačilo naročnine je zapadlo', cta: 'Nadgradite paket', spent, pending }
  }
  return { trial, badge: 'Aktiven', tone: 'green', headline: `Paket ${planName(s.plan)}`, cta: 'Nadgradite paket', spent, pending }
}

/** "dni", "dan", "dneva" — Slovene counts its days */
export const days = (n: number) => {
  const m = Math.abs(n) % 100
  return m === 1 ? 'dan' : m === 2 ? 'dneva' : m === 3 || m === 4 ? 'dnevi' : 'dni'
}

// ── loading it, and telling every place when it changed ─────────────────────
const CHANGED = 'fenestio-subscription-changed'
export const notifySubscriptionChanged = () => window.dispatchEvent(new Event(CHANGED))
/** opens the plan picker from anywhere (it lives once, in the app layout) */
export const OPEN_PICKER = 'fenestio-open-plan-picker'
export const openPlanPicker = () => window.dispatchEvent(new Event(OPEN_PICKER))

/** companyId: only for a super admin looking into another company from the panel */
export function useSubscription(companyId?: string | null, enabled = true) {
  const [sub, setSub] = useState<Subscription | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => {
    if (!enabled) { setLoading(false); return }
    supabase.rpc('my_subscription', companyId ? { p_company: companyId } : {}).then(({ data, error }: { data: unknown; error: unknown }) => {
      setSub(error ? null : (data as Subscription | null))
      setLoading(false)
    })
  }, [enabled, companyId])
  useEffect(() => {
    load()
    window.addEventListener(CHANGED, load)
    window.addEventListener('fenestio-company-changed', load)
    return () => { window.removeEventListener(CHANGED, load); window.removeEventListener('fenestio-company-changed', load) }
  }, [load])
  return { sub, loading, refresh: load }
}

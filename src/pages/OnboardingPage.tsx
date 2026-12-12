import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Check, Settings2, House, Upload, Image as ImageIcon, ArrowRight, ArrowLeft, LogOut, Receipt, Percent, Wallet, FileText, Plus, Trash2 } from 'lucide-react'
import NumberInput from '../components/ui/NumberInput'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { currencySymbol } from '../lib/currency'
import { INCOTERMS } from '../lib/incoterms'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { trimImage } from '../lib/trimImage'
import { SI_POSTS } from '../lib/siPosts'
import { countryOptions } from '../lib/countries'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'
import Input from '../components/ui/Input'
import Select from '../components/ui/Select'
import Button from '../components/ui/Button'
import { toast } from '../components/ui/Toast'
import { cn } from '../lib/cn'
import type { Company } from '../types/database'

/** Progress of the guided set-up, kept in companies.window_pricing.onboarding (no own column needed).
 *  Companies without it (set up before the onboarding existed) count as done. */
export interface OnboardingState { step: number; done: boolean }
export function onboardingOf(company: Pick<Company, 'window_pricing'> | null | undefined): OnboardingState | null {
  const o = (company?.window_pricing as { onboarding?: OnboardingState } | null | undefined)?.onboarding
  return o && typeof o === 'object' ? o : null
}
export async function markOnboarding(companyId: string, state: OnboardingState, key: 'onboarding' | 'cfg_onboarding' = 'onboarding') {
  // read the newest price list first, so nothing saved in the meantime is overwritten
  const { data } = await supabase.from('companies').select('window_pricing').eq('id', companyId).single()
  const wp = ((data as { window_pricing?: Record<string, unknown> | null } | null)?.window_pricing ?? {}) as Record<string, unknown>
  await supabase.from('companies').update({ window_pricing: { ...wp, [key]: state } } as never).eq('id', companyId)
}
/** The guided first run of the configurator (companies.window_pricing.cfg_onboarding).
 *  Only companies that came through the new onboarding get it; older ones count as set up. */
export function cfgOnboardingOf(company: Pick<Company, 'window_pricing'> | null | undefined): OnboardingState | null {
  const o = (company?.window_pricing as { cfg_onboarding?: OnboardingState } | null | undefined)?.cfg_onboarding
  return o && typeof o === 'object' ? o : null
}
/** number of price list steps of the guided set-up (the publishing comes after them) */
export const CFG_PRICE_STEPS = 14
type CfgCompany = Pick<Company, 'window_pricing' | 'configurator_slug' | 'configurator_enabled'>
/** The configurator is published (its link works for customers). */
export const cfgPublished = (company: CfgCompany | null | undefined) => !!company?.configurator_slug && !!company?.configurator_enabled
/** The configurator was published at least once (its link is saved only when publishing): hiding it later
 *  does not undo the first-run step */
export const cfgEverPublished = (company: CfgCompany | null | undefined) => !!company?.configurator_slug
/** The price list is finished: the guided set-up was done to its end, or the configurator is published anyway
 *  (a published configurator always has a price list; this also covers older versions of the set-up). */
export function cfgPriceListDone(company: CfgCompany | null | undefined): boolean {
  if (!company) return false
  const o = cfgOnboardingOf(company)
  return onboardingOf(company) === null || !!o?.done || (o?.step ?? 0) >= CFG_PRICE_STEPS || cfgPublished(company)
}
export function needsCfgSetup(company: CfgCompany | null | undefined): boolean {
  return !!company && !cfgPriceListDone(company)
}

type Lang = 'sl' | 'en'
const TXT = {
  sl: {
    stepOf: (n: number, all: number) => `Korak ${n} od ${all}`,
    next: 'Naprej', back: 'Nazaj', finish: 'Zaključite nastavitve', signOut: 'Odjava', setup: 'Začetne nastavitve', stepsLabel: 'Vzpostavitev računa', language: 'Jezik',
    later: 'Vse nastavitve lahko kasneje uredite v aplikaciji.',
    steps: [
      { nav: 'Osnovni podatki', title: 'Pa začnimo', hint: 'Najprej vnesite osnovne podatke o sebi in svojem podjetju. Vse nastavitve lahko pozneje uredite v aplikaciji.' },
      { nav: 'Podatki o podjetju', title: 'Vnesite podatke o podjetju', hint: 'Vnesite podatke vašega podjetja, ki bodo prikazani na izdanih ponudbah in drugih dokumentih.' },
      { nav: 'Naslov in kontakt', title: 'Naslov in kontakt', hint: 'Vnesite naslov in kontaktne podatke podjetja ter dodajte logotip za prikaz na ponudbah in v konfiguratorju.' },
      { nav: 'Nastavitve ponudb', title: 'Nastavite vaše ponudbe', hint: 'Določite privzete nastavitve za pripravo in izdajo ponudb ter jih prilagodite načinu poslovanja svojega podjetja.' },
      { nav: 'Bančni podatki', title: 'Vnesite bančni račun, ki bo prikazan na ponudbah', hint: 'Vnesite podatke o bančnem računu, na katerega vam stranke plačujejo. Prikazani bodo na vsaki ponudbi. Fenestio ne obdeluje nobenih plačil, zato vpišete le podatke, ki bodo vidni na ponudbi.' },
      { nav: 'Plačilni pogoji', title: 'Nastavite plačilne in splošne pogoje', hint: 'Določite privzete plačilne pogoje in splošne pogoje, ki bodo vključeni v vaše ponudbe.' },
    ],
    companyName: 'Naziv podjetja', firstName: 'Ime', lastName: 'Priimek',
    legalForm: 'Pravna oblika', legalOther: 'Drugo', select: 'Izberite', searchCountry: 'Poiščite državo',
    taxId: 'Davčna številka', regNo: 'Matična številka', street: 'Ulica in hišna številka', postal: 'Poštna številka', city: 'Kraj', country: 'Država',
    phone: 'Telefon', email: 'E-pošta za stranke', website: 'Spletna stran',
    logo: 'Logotip', logoHint: 'Prikaže se na ponudbah in v konfiguratorju.', logoFormats: 'png, jpg, svg ali webp · do 2 MB', upload: 'Naložite logotip', replace: 'Zamenjajte logotip', remove: 'Odstranite',
    required: 'Izpolnite obvezna polja.',
    companyTitle: 'Podatki o podjetju', addressTitle: 'Naslov in kontakt', quotesTitle: 'Nastavitve ponudb', accountTitle: 'Osnovni podatki',
   
    registry: 'Registrski organ', registryHint: 'npr. Okrožno sodišče v Ljubljani', capital: 'Osnovni kapital', unpaid: 'Nevplačani kapital',
    currency: 'Valuta', parity: 'Pariteta dobave', none: 'Brez', advance: 'Popust ob plačilu 100 % avansa (%)', advanceHint: 'Ponudba pokaže ceno brez avansa in ceno ob plačilu 100 % avansa. 0 pomeni brez te cene.',
    payTitle: 'Plačilni pogoji', payHint: 'Pogoji, med katerimi izbirate na ponudbi. Označeni je privzet na novih ponudbah.', payDefault: 'Privzet', payAdd: 'Dodajte plačilni pogoj', payPlaceholder: 'npr. 50 % avans, preostanek ob montaži',
    paySamples: ['50 % avans ob naročilu, preostanek ob montaži', '100 % avans ob naročilu', 'Plačilo v 8 dneh po montaži'],
    payRemoveTitle: 'Odstranim plačilni pogoj?', payRemoveMsg: (t: string) => `Plačilni pogoj »${t}« bo odstranjen s seznama.`, payRemove: 'Odstrani', cancel: 'Prekliči',
    termsEn: 'V angleščini', termsEnHint: 'Uporabijo se na ponudbah v angleščini. Če jih ne vpišete, se izpišejo slovenski.', bankTitle: 'Bančni podatki', termsTitle: 'Splošni pogoji',
    vatQ: 'Ste zavezanec za DDV?', yes: 'Da', no: 'Ne', vatNote: 'Opomba na ponudbi', vatNoteDefault: 'DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.',
    prefix: 'Oznaka ponudb', prefixHint: (p: string) => `Ponudbe bodo oštevilčene kot ${p || 'P'}-${new Date().getFullYear()}-0001.`,
    valid: 'Veljavnost ponudbe (dni)', bank: 'Banka', iban: 'IBAN', bic: 'BIC', terms: 'V slovenščini', termsHint: 'Besedilo na dnu vsake ponudbe: plačilo, dobavni rok, garancija …',
    termsDefault: 'Plačilo: 50 % avans ob naročilu, preostanek ob montaži.\nDobavni rok: 4–6 tednov od potrditve naročila.\nGarancija na okna: 10 let.',
    termsEnDefault: 'Payment: 50% advance on order, the rest on installation.\nDelivery: 4–6 weeks from order confirmation.\nWindow warranty: 10 years.',
    doneTitle: 'Osnovne nastavitve so zaključene', doneHint: 'Vaš račun je pripravljen. Sedaj nastavite spletni konfigurator ali nadaljujte v aplikacijo in ga nastavite pozneje.',
    recommended: 'Priporočeno', doneNote: 'Konfigurator lahko kadar koli nastavite na domači strani aplikacije.',
    setupCfg: 'Nastavite konfigurator', setupCfgHint: 'Prilagodite izdelke, cenike in videz spletnega konfiguratorja ter ga pripravite za objavo.', setupCfgCta: 'Nastavite konfigurator',
    toApp: 'Raziščite aplikacijo', toAppHint: 'Spoznajte funkcionalnosti Fenestia in nastavite spletni konfigurator, ko boste pripravljeni.', toAppCta: 'Odprite aplikacijo',
  },
  en: {
    stepOf: (n: number, all: number) => `Step ${n} of ${all}`,
    next: 'Next', back: 'Back', finish: 'Finish set-up', signOut: 'Sign out', setup: 'Initial set-up', stepsLabel: 'Account set-up', language: 'Language',
    later: 'You can change every setting later in the app.',
    steps: [
      { nav: 'Basic details', title: 'Let’s get started', hint: 'First, enter the basic details about yourself and your company. You can change every setting later in the app.' },
      { nav: 'Company details', title: 'Enter your company details', hint: 'Enter your company’s details. They are shown on the quotes and other documents you issue.' },
      { nav: 'Address and contact', title: 'Address and contact', hint: 'Enter your company’s address and contact details, and add a logo to show on quotes and in the configurator.' },
      { nav: 'Quote settings', title: 'Set up your quotes', hint: 'Set the defaults for preparing and issuing quotes and adapt them to the way your company works.' },
      { nav: 'Bank details', title: 'Enter the bank account shown on your quotes', hint: 'Enter the bank account your customers pay into. It is printed on every quote. Fenestio does not process any payments, so you only enter what is shown on the quote.' },
      { nav: 'Payment terms', title: 'Set your payment and general terms', hint: 'Set the default payment terms and general terms included in your quotes.' },
    ],
    companyName: 'Company name', firstName: 'First name', lastName: 'Last name',
    legalForm: 'Legal form', legalOther: 'Other', select: 'Select', searchCountry: 'Search for a country',
    taxId: 'Tax number', regNo: 'Registration number', street: 'Street and number', postal: 'Postal code', city: 'City', country: 'Country',
    phone: 'Phone', email: 'Email for customers', website: 'Website',
    logo: 'Logo', logoHint: 'Shown on quotes and in the configurator.', logoFormats: 'png, jpg, svg or webp · up to 2 MB', upload: 'Upload logo', replace: 'Replace logo', remove: 'Remove',
    required: 'Fill in the required fields.',
    companyTitle: 'Company details', addressTitle: 'Address and contact', quotesTitle: 'Quote settings', accountTitle: 'Basic details',
   
    registry: 'Registry court', registryHint: 'e.g. District Court of Ljubljana', capital: 'Share capital', unpaid: 'Unpaid capital',
    currency: 'Currency', parity: 'Delivery terms (Incoterms)', none: 'None', advance: 'Discount for 100% advance payment (%)', advanceHint: 'The quote shows the price without and with 100% advance payment. 0 means no such price.',
    payTitle: 'Payment terms', payHint: 'The terms you choose from on a quote. The marked one is the default on new quotes.', payDefault: 'Default', payAdd: 'Add a payment term', payPlaceholder: 'e.g. 50% advance, the rest on installation',
    paySamples: ['50% advance on order, the rest on installation', '100% advance on order', 'Payment within 8 days of installation'],
    payRemoveTitle: 'Remove the payment term?', payRemoveMsg: (t: string) => `The payment term “${t}” will be removed from the list.`, payRemove: 'Remove', cancel: 'Cancel',
    termsEn: 'In English', termsEnHint: 'Used on quotes in English. Left empty, the Slovene terms are printed.', bankTitle: 'Bank details', termsTitle: 'General terms',
    vatQ: 'Are you VAT registered?', yes: 'Yes', no: 'No', vatNote: 'Note on the quote', vatNoteDefault: 'VAT not charged under Article 94(1) of ZDDV-1.',
    prefix: 'Quote prefix', prefixHint: (p: string) => `Quotes will be numbered ${p || 'P'}-${new Date().getFullYear()}-0001.`,
    valid: 'Quote valid for (days)', bank: 'Bank', iban: 'IBAN', bic: 'BIC', terms: 'In Slovene', termsHint: 'Text at the bottom of every quote: payment, delivery time, warranty …',
    termsDefault: 'Payment: 50% advance on order, the rest on installation.\nDelivery: 4–6 weeks from order confirmation.\nWindow warranty: 10 years.',
    termsEnDefault: 'Payment: 50% advance on order, the rest on installation.\nDelivery: 4–6 weeks from order confirmation.\nWindow warranty: 10 years.',
    doneTitle: 'Your basic settings are done', doneHint: 'Your account is ready. Set up the online configurator, or go on to the app and set it up later.',
    recommended: 'Recommended', doneNote: 'You can set up the configurator any time from the home page of the app.',
    setupCfg: 'Set up the configurator', setupCfgHint: 'Adjust the products, price lists and look of your online configurator and get it ready to publish.', setupCfgCta: 'Set up the configurator',
    toApp: 'Explore the app', toAppHint: 'Get to know what Fenestio can do and set up the configurator when you are ready.', toAppCta: 'Open the app',
  },
}
type TT = typeof TXT['sl']

const LAST = 5

/** Guided set-up of a new company: every setting the app needs, one topic per step, before the dashboard. */
export default function OnboardingPage() {
  const { session, loading: authLoading, signOut } = useAuth()
  const { company, profile, loading, refetch } = useCompany()
  const { lang, setLang } = useLanguage()
  const T = TXT[lang as Lang] ?? TXT.sl
  const navigate = useNavigate()
  const [step, setStep] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  // each step hands the page its own save; it returns false when something is missing
  const saveRef = useRef<(() => Promise<boolean>) | null>(null)

  // start where the user left off
  useEffect(() => {
    if (authLoading || !session || loading || step !== null) return
    if (company) {
      const o = onboardingOf(company)
      // a company set up before the onboarding existed has nothing to do here
      if (!o) { navigate('/home', { replace: true }); return }
      setStep(o.done ? LAST + 1 : Math.min(Math.max(o.step, 1), LAST))
      return
    }
    // no company in state yet: start at the first step only when the user really has none
    // (right after a reload the company may simply not be loaded yet)
    let off = false
    supabase.from('users').select('company_id').eq('id', session.user.id).maybeSingle().then(({ data }) => {
      if (!off && !(data as { company_id?: string } | null)?.company_id) setStep(0)
    })
    return () => { off = true }
  }, [authLoading, session?.user.id, loading, company?.id])

  if (authLoading) return null
  if (!session) return <Navigate to="/login" replace />
  if (loading || step === null) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>

  const go = (n: number) => { saveRef.current = null; setStep(n); window.scrollTo({ top: 0 }) }

  async function next() {
    if (step === null) return
    setBusy(true)
    try {
      const ok = saveRef.current ? await saveRef.current() : true
      if (!ok) return
      // the first step creates the company, so its id is read fresh
      const { data: me } = await supabase.from('users').select('company_id').eq('id', session!.user.id).single()
      const cid = (me as { company_id?: string } | null)?.company_id
      if (!cid) return
      await markOnboarding(cid, step === LAST ? { step: LAST, done: true } : { step: step + 1, done: false })
      refetch()
      go(step + 1)
    } finally { setBusy(false) }
  }

  const steps = T.steps
  const done = step > LAST

  const logout = async () => { await signOut(); navigate('/') }

  return (
    <div className="app-ui relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      {/* same frame as the sign-in page: logo in the middle, only language and sign-out on the side */}
      <header className="relative flex justify-center pt-10">
        <AppLogo size="md" showName={true} />
        <div className="absolute right-5 sm:right-8 top-10 flex items-center gap-4">
          <div className="hidden sm:flex gap-1">
            {(['sl', 'en'] as const).map(l => <button key={l} type="button" onClick={() => setLang(l)}
              className={cn('px-2 py-0.5 rounded text-xs font-medium transition-colors', lang === l ? 'bg-[#101112] text-white' : 'text-gray-500 hover:text-gray-900 hover:bg-[#f6f6f6]')}>
              {l.toUpperCase()}</button>)}
          </div>
          <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900">
            <LogOut className="w-4 h-4" /><span className="hidden sm:inline">{T.signOut}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-5 flex flex-col">
        {done ? <DoneStep T={T} onApp={() => navigate('/home')} onSetup={() => navigate('/setup/configurator')} /> :
          <div className="w-full max-w-[560px] mx-auto my-auto py-8 sm:py-12 sm:-translate-y-6">
            {/* one thin line that fills as the steps are done */}
            <div className="flex items-center justify-between text-xs font-medium text-[#52525b] mb-2">
              <span>{T.stepOf(step + 1, LAST + 1)}</span>
            </div>
            <div className="h-[3px] rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full rounded-full bg-[#101112] transition-[width] duration-500 ease-out" style={{ width: `${((step + 1) / (LAST + 1)) * 100}%` }} />
            </div>

            <h1 className="text-2xl font-semibold text-gray-900 text-center mt-8 sm:mt-12">{steps[step].title}</h1>
            <p className="text-[15px] leading-6 text-[#3f3f46] text-center mt-2 max-w-[460px] mx-auto">{steps[step].hint}</p>

            <div className="mt-7 sm:mt-10">
              {step === 0 && <AccountStep key="0" T={T} company={company} profile={profile} saveRef={saveRef} />}
              {step === 1 && company && <CompanyStep key="1" part="legal" T={T} company={company} email={session.user.email ?? ''} saveRef={saveRef} onSaved={refetch} />}
              {step === 2 && company && <CompanyStep key="2" part="contact" T={T} company={company} email={session.user.email ?? ''} saveRef={saveRef} onSaved={refetch} />}
              {step === 3 && company && <QuotesStep key="3" T={T} company={company} saveRef={saveRef} />}
              {step === 4 && company && <BankStep key="4" part="bank" T={T} company={company} saveRef={saveRef} />}
              {step === 5 && company && <BankStep key="5" part="terms" T={T} company={company} saveRef={saveRef} />}
            </div>

            {/* back on the left as quiet text, next on the right as the one strong button */}
            <div className="flex items-center justify-between gap-3 mt-8 sm:mt-10">
              {step > 0 ? <Button variant="ghost" disabled={busy} onClick={() => go(step - 1)} className="h-10 px-3 -ml-3 gap-1.5"><ArrowLeft className="w-4 h-4" />{T.back}</Button> : <span />}
              <Button loading={busy} onClick={next} className="h-10 px-6 gap-1.5">{step === LAST ? T.finish : T.next}{step !== LAST && <ArrowRight className="w-4 h-4" />}</Button>
            </div>
          </div>}
      </main>
    </div>
  )
}

type SaveRef = { current: (() => Promise<boolean>) | null }

/** a section of the form, no box: a small title and hint, then the fields; a thin line separates sections */
export function Card({ title, hint, children }: { icon?: React.ElementType; title?: string; hint?: string; children: React.ReactNode }) {
  return <section className="[&+&]:border-t [&+&]:border-gray-100 [&+&]:pt-8">
    {title && <div className="mb-4">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {hint && <p className="text-xs text-[#52525b] mt-0.5">{hint}</p>}
    </div>}
    {children}
  </section>
}
const TEXTAREA = 'block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 transition-colors hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]'
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HRK']
export const LABEL = 'block text-xs font-medium text-[#52525b] mb-1'

export function Segmented<V extends string | boolean>({ value, options, onChange }: { value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return <div className="inline-flex p-1 rounded-[10px] bg-[#f1f1f1] w-fit">
    {options.map(([v, label]) => <button key={String(v)} type="button" onClick={() => onChange(v)}
      className={cn('h-9 px-5 rounded-lg text-sm font-semibold transition-colors', value === v ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900')}>{label}</button>)}
  </div>
}

/**
 * The agreement given at registration is kept with the account from the first moment (in the sign-up
 * metadata), because the person has no row in users yet. This copies it over as soon as that row exists.
 */
async function writeTermsConsent() {
  const { data } = await supabase.auth.getUser()
  const md = data.user?.user_metadata as { terms_version?: string; terms_accepted_at?: string } | undefined
  if (!data.user || !md?.terms_accepted_at) return
  await supabase.from('users').update({ terms_accepted_at: md.terms_accepted_at, terms_version: md.terms_version ?? null } as never).eq('id', data.user.id)
}

// ─── 1. you and your company ─────────────────────────────────────
function AccountStep({ T, company, profile, saveRef }: { T: TT; company: Company | null; profile: { first_name: string; last_name: string; id: string } | null; saveRef: SaveRef }) {
  const [f, setF] = useState({ company: company?.name ?? '', first: profile?.first_name ?? '', last: profile?.last_name ?? '' })
  const [tried, setTried] = useState(false)
  saveRef.current = async () => {
    setTried(true)
    if (!f.company.trim() || !f.first.trim() || !f.last.trim()) { toast.error(T.required); return false }
    if (!company) {
      const { error } = await (supabase as any).rpc('handle_onboarding', { p_company_name: f.company.trim(), p_first_name: f.first.trim(), p_last_name: f.last.trim() })
      if (error) { toast.error(error.message); return false }
      // the row exists only now, so this is the first moment the accepted terms can be written to it
      await writeTermsConsent()
      // tells Fenestio a company has signed up; never holds up the sign-up if it fails
      if (import.meta.env.VITE_SUPABASE_URL) supabase.functions.invoke('notify-registration', { body: {} }).catch(() => {})
      return true
    }
    const [a, b] = await Promise.all([
      supabase.from('companies').update({ name: f.company.trim(), updated_at: new Date().toISOString() }).eq('id', company.id),
      profile ? supabase.from('users').update({ first_name: f.first.trim(), last_name: f.last.trim() }).eq('id', profile.id) : Promise.resolve({ error: null }),
    ])
    const err = a.error ?? b.error
    if (err) { toast.error(err.message); return false }
    return true
  }
  const miss = (v: string) => tried && !v.trim() ? ' ' : undefined
  return <Card>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2"><Input id="ob-company" label={T.companyName} requiredMark autoFocus placeholder="Okna Novak d.o.o." value={f.company} error={miss(f.company)} onChange={e => setF({ ...f, company: e.target.value })} /></div>
      <Input id="ob-first" label={T.firstName} requiredMark placeholder="Janez" value={f.first} error={miss(f.first)} onChange={e => setF({ ...f, first: e.target.value })} />
      <Input id="ob-last" label={T.lastName} requiredMark placeholder="Novak" value={f.last} error={miss(f.last)} onChange={e => setF({ ...f, last: e.target.value })} />
    </div>
  </Card>
}

// ─── 2. company details and logo ─────────────────────────────────
/** one component, two steps: 'legal' = what the law wants on a quote, 'contact' = address, contact and logo.
 *  Each part saves only its own fields, so a stale copy of the company never overwrites the other part. */
const LEGAL_KEYS = ['legal_form', 'tax_id', 'registration_number', 'registry_authority'] as const
function CompanyStep({ part, T, company, email, saveRef, onSaved }: { part: 'legal' | 'contact'; T: TT; company: Company; email: string; saveRef: SaveRef; onSaved: () => void }) {
  const [f, setF] = useState({
    legal_form: company.legal_form ?? null, tax_id: company.tax_id ?? '', registration_number: company.registration_number ?? '',
    address_street: company.address_street ?? '', address_postal_code: company.address_postal_code ?? '', address_city: company.address_city ?? '',
    address_country: company.address_country ?? 'Slovenija', phone: company.phone ?? '', email: company.email ?? email, website: company.website ?? '',
    registry_authority: company.registry_authority ?? '',
  })
  const [capital, setCapital] = useState<number | null>(company.share_capital ?? null)
  const [unpaid, setUnpaid] = useState<number | null>(company.unpaid_capital ?? null)
  const corp = f.legal_form === 'doo' || f.legal_form === 'dd'
  const [tried, setTried] = useState(false)
  const [logo, setLogo] = useState<string | null>(company.logo_url ?? null)
  const [uploading, setUploading] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(x => ({ ...x, [k]: e.target.value }))
  // what the law (ZGD-1) wants on every quote, plus an address and e-mail to reach you
  const legal = part === 'legal'
  const { lang } = useLanguage()
  const countries = useMemo(() => countryOptions(lang === 'en' ? 'en' : 'sl'), [lang])
  const need: (keyof typeof f)[] = legal
    ? ['legal_form', 'tax_id', 'registration_number', ...(corp ? ['registry_authority' as const] : [])]
    : ['address_street', 'address_postal_code', 'address_city', 'address_country', 'email']
  saveRef.current = async () => {
    setTried(true)
    if (need.some(k => !String(f[k] ?? '').trim()) || (legal && corp && capital == null)) { toast.error(T.required); return false }
    const mine = Object.entries(f).filter(([k]) => (LEGAL_KEYS as readonly string[]).includes(k) === legal)
    const patch: Record<string, unknown> = Object.fromEntries(mine.map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]))
    if (legal) {
      patch.share_capital = corp ? capital : null; patch.unpaid_capital = corp ? unpaid : null
      if (!corp) patch.registry_authority = null
    }
    const { error } = await supabase.from('companies').update({ ...patch, updated_at: new Date().toISOString() } as never).eq('id', company.id)
    if (error) { toast.error(error.message); return false }
    onSaved(); return true
  }
  async function upload(original: File) {
    if (original.size > 2 * 1024 * 1024) { toast.error('Max 2 MB'); return }
    setUploading(true)
    try {
      const file = await trimImage(original)
      const ext = (file.name.split('.').pop() || 'png').toLowerCase()
      const path = `${company.id}/logo-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('logos').upload(path, file, { upsert: true, contentType: file.type })
      if (upErr) { toast.error(upErr.message); return }
      const url = supabase.storage.from('logos').getPublicUrl(path).data.publicUrl
      const { error } = await supabase.from('companies').update({ logo_url: url, updated_at: new Date().toISOString() }).eq('id', company.id)
      if (error) { toast.error(error.message); return }
      setLogo(url); onSaved()
    } finally { setUploading(false) }
  }
  async function removeLogo() {
    const { error } = await supabase.from('companies').update({ logo_url: null, updated_at: new Date().toISOString() }).eq('id', company.id)
    if (error) { toast.error(error.message); return }
    setLogo(null); onSaved()
  }
  const err = (k: keyof typeof f) => tried && need.includes(k) && !String(f[k] ?? '').trim() ? ' ' : undefined
  // the city follows the Slovene postal code
  function postal(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value
    const hit = /^\d{4}$/.test(v.trim()) ? SI_POSTS.find(p => p.code === v.trim()) : undefined
    setF(x => ({ ...x, address_postal_code: v, address_city: hit && !x.address_city.trim() ? hit.name : x.address_city }))
  }
  return <div className="space-y-8">
    {legal && <Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={LABEL}>{T.legalForm}<span style={{ color: '#b42318' }} aria-hidden> *</span></label>
          <Select className="h-[37.6px]" value={f.legal_form ?? ''} placeholder={T.select} onChange={v => setF(x => ({ ...x, legal_form: (v || null) as Company['legal_form'] }))}
            options={[{ value: 'sp', label: 's.p.' }, { value: 'doo', label: 'd.o.o.' }, { value: 'dd', label: 'd.d.' }, { value: 'other', label: T.legalOther }]} />
          {tried && !f.legal_form && <p className="text-xs font-medium text-red-600 mt-1">{T.required}</p>}
        </div>
        <Input id="ob-tax" label={T.taxId} requiredMark error={err('tax_id')} placeholder="SI12345678" value={f.tax_id} onChange={set('tax_id')} />
        <Input id="ob-reg" label={T.regNo} requiredMark placeholder="1234567000" error={err('registration_number')} value={f.registration_number} onChange={set('registration_number')} />
        {/* companies (d.o.o., d.d.) must also state the registry and the share capital */}
        {corp && <>
          <div className="sm:col-span-2"><Input id="ob-registry" label={T.registry} requiredMark error={err('registry_authority')} placeholder={T.registryHint} value={f.registry_authority} onChange={set('registry_authority')} /></div>
          <div>
            <NumberInput id="ob-capital" label={T.capital} requiredMark placeholder="7.500,00" unit="€" decimals={2} value={capital} onValue={setCapital} />
            {tried && capital == null && <p className="text-xs font-medium text-red-600 mt-1">{T.required}</p>}
          </div>
          <NumberInput id="ob-unpaid" label={T.unpaid} placeholder="0,00" unit="€" decimals={2} value={unpaid} onValue={setUnpaid} />
        </>}
      </div>
    </Card>}
    {!legal && <Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2"><Input id="ob-street" label={T.street} requiredMark value={f.address_street} error={err('address_street')} onChange={set('address_street')} /></div>
        <Input id="ob-postal" label={T.postal} requiredMark value={f.address_postal_code} error={err('address_postal_code')} onChange={postal} />
        <Input id="ob-city" label={T.city} requiredMark value={f.address_city} error={err('address_city')} onChange={set('address_city')} />
        <div>
          <label className={LABEL}>{T.country}<span style={{ color: '#b42318' }} aria-hidden> *</span></label>
          <Select searchable searchPlaceholder={T.searchCountry} value={f.address_country} placeholder={T.select} error={err('address_country')}
            options={countries.some(o => o.value === f.address_country) || !f.address_country ? countries : [{ value: f.address_country, label: f.address_country }, ...countries]}
            onChange={v => setF(x => ({ ...x, address_country: v }))} />
        </div>
        <Input id="ob-phone" label={T.phone} value={f.phone} onChange={set('phone')} />
        <Input id="ob-email" type="email" label={T.email} requiredMark value={f.email} error={err('email')} onChange={set('email')} />
        <Input id="ob-web" label={T.website} placeholder="www.podjetje.si" value={f.website} onChange={set('website')} />
      </div>
    </Card>}
    {!legal && <>
    <Card>
      {/* a drop zone: the preview on the left, what it is for and the buttons on the right */}
      <div onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); const x = e.dataTransfer.files?.[0]; if (x) upload(x) }}
        className={cn('flex flex-col sm:flex-row sm:items-center gap-5 rounded-xl border border-dashed p-4 transition-colors', drag ? 'border-[#101112] bg-gray-50' : 'border-gray-300')}>
        <button type="button" onClick={() => input.current?.click()} aria-label={logo ? T.replace : T.upload}
          className="w-40 h-20 rounded-lg border border-gray-200 bg-white flex items-center justify-center overflow-hidden shrink-0 hover:border-gray-400 transition-colors"
          style={logo ? undefined : { backgroundImage: 'linear-gradient(45deg,#f4f4f5 25%,transparent 25%,transparent 75%,#f4f4f5 75%),linear-gradient(45deg,#f4f4f5 25%,transparent 25%,transparent 75%,#f4f4f5 75%)', backgroundSize: '12px 12px', backgroundPosition: '0 0,6px 6px' }}>
          {logo ? <img src={logo} alt="" className="max-w-full max-h-full object-contain p-2" /> : <ImageIcon className="w-5 h-5 text-gray-400" />}
        </button>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900">{T.logo}</p>
          <p className="text-xs text-[#52525b] mt-0.5">{T.logoHint}</p>
          <p className="text-xs text-[#52525b]">{T.logoFormats}</p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <Button variant="secondary" size="sm" className="gap-1.5" loading={uploading} onClick={() => input.current?.click()}><Upload className="w-4 h-4" />{logo ? T.replace : T.upload}</Button>
            {logo && <Button variant="ghost" size="sm" onClick={removeLogo} className="hover:text-red-600 hover:bg-red-50">{T.remove}</Button>}
          </div>
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={e => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = '' }} />
      </div>
    </Card>
    </>}
  </div>
}

// ─── 3. quotes: currency, VAT, numbering, payment terms ──────────
function QuotesStep({ T, company, saveRef }: { T: TT; company: Company; saveRef: SaveRef }) {
  const [f, setF] = useState({
    currency: company.currency || 'EUR', vat_payer: company.vat_payer !== false, vat_exempt_note: company.vat_exempt_note ?? T.vatNoteDefault,
    quote_prefix: company.quote_prefix || 'P', default_valid_days: String(company.default_valid_days ?? 30),
    default_parity: company.default_parity ?? '', advance: String(company.advance_discount_pct ?? 3),
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(x => ({ ...x, [k]: e.target.value }))
  const [tried, setTried] = useState(false)
  const validOk = Number(f.default_valid_days) >= 1
  saveRef.current = async () => {
    setTried(true)
    if (!f.currency || !f.quote_prefix.trim() || !validOk) { toast.error(T.required); return false }
    const { error } = await supabase.from('companies').update({
      currency: f.currency, vat_payer: f.vat_payer, vat_exempt_note: f.vat_payer ? company.vat_exempt_note : (f.vat_exempt_note.trim() || null),
      quote_prefix: f.quote_prefix.trim() || 'P', default_valid_days: Math.max(1, Math.round(Number(f.default_valid_days) || 30)),
      default_parity: f.default_parity || null, advance_discount_pct: Math.max(0, Number(f.advance.replace(',', '.')) || 0),
      updated_at: new Date().toISOString(),
    } as never).eq('id', company.id)
    if (error) { toast.error(error.message); return false }
    return true
  }
  return <div className="space-y-8">
    <Card icon={Receipt} title={T.quotesTitle}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL}>{T.currency}<span style={{ color: '#b42318' }} aria-hidden> *</span></label>
          <Select className="h-[37.6px]" value={f.currency} onChange={v => setF(x => ({ ...x, currency: v }))}
            options={CURRENCIES.map(c => ({ value: c, label: `${currencySymbol(c)} · ${c}` }))} />
        </div>
        <div><Input id="ob-prefix" label={T.prefix} requiredMark error={tried && !f.quote_prefix.trim() ? ' ' : undefined} value={f.quote_prefix} onChange={set('quote_prefix')} /><p className="text-xs font-medium text-[#52525b] mt-1">{T.prefixHint(f.quote_prefix.trim())}</p></div>
        <Input id="ob-valid" type="number" min={1} label={T.valid} requiredMark error={tried && !validOk ? ' ' : undefined} value={f.default_valid_days} onChange={set('default_valid_days')} />
        <div>
          <label className={LABEL}>{T.parity}</label>
          <Select className="h-[37.6px]" value={f.default_parity} onChange={v => setF(x => ({ ...x, default_parity: v }))}
            options={[{ value: '', label: T.none }, ...INCOTERMS.map(i => ({ value: i.code, label: i.code, hint: i.name }))]} />
        </div>
        <div className="sm:col-span-2">
          <Input id="ob-advance" type="number" min={0} step="0.5" label={T.advance} value={f.advance} onChange={set('advance')} />
          <p className="text-xs font-medium text-[#52525b] mt-1">{T.advanceHint}</p>
        </div>
      </div>
    </Card>
    <Card icon={Percent} title={T.vatQ}>
      <Segmented value={f.vat_payer} options={[[true, T.yes], [false, T.no]]} onChange={v => setF(x => ({ ...x, vat_payer: v }))} />
      {!f.vat_payer && <div className="mt-4"><Input id="ob-vatnote" label={T.vatNote} value={f.vat_exempt_note} onChange={set('vat_exempt_note')} /></div>}
    </Card>
  </div>
}

// ─── 4. bank account, payment terms and the terms on every quote ────────────────
// one component, two steps (5 bank, 6 terms); each part saves only its own fields
function BankStep({ part, T, company, saveRef }: { part: 'bank' | 'terms'; T: TT; company: Company; saveRef: SaveRef }) {
  const bank = part === 'bank'
  const [f, setF] = useState({
    bank_name: company.bank_name ?? '', bank_iban: company.bank_iban ?? '', bank_bic: company.bank_bic ?? '',
    quote_terms: company.quote_terms ?? T.termsDefault, quote_terms_en: company.quote_terms_en ?? T.termsEnDefault,
  })
  const [terms, setTerms] = useState<string[]>(() => company.payment_terms_list?.length ? company.payment_terms_list : [...T.paySamples])
  const [def, setDef] = useState<string>(() => company.default_payment_terms ?? (company.payment_terms_list?.length ? '' : T.paySamples[0]))
  const [askRemove, setAskRemove] = useState<number | null>(null)
  const [tried, setTried] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(x => ({ ...x, [k]: e.target.value }))
  saveRef.current = async () => {
    setTried(true)
    if (bank && !f.bank_iban.trim()) { toast.error(T.required); return false }
    const clean = terms.map(x => x.trim()).filter(Boolean)
    const patch = bank
      ? { bank_name: f.bank_name.trim() || null, bank_iban: f.bank_iban.replace(/\s+/g, ' ').trim().toUpperCase(), bank_bic: f.bank_bic.trim().toUpperCase() || null }
      : { quote_terms: f.quote_terms.trim() || null, quote_terms_en: f.quote_terms_en.trim() || null,
          payment_terms_list: clean, default_payment_terms: def.trim() && clean.includes(def.trim()) ? def.trim() : (clean[0] ?? null) }
    const { error } = await supabase.from('companies').update({ ...patch, updated_at: new Date().toISOString() } as never).eq('id', company.id)
    if (error) { toast.error(error.message); return false }
    return true
  }
  return <div className="space-y-8">
    {bank && <Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2"><Input id="ob-iban" label={T.iban} requiredMark error={tried && !f.bank_iban.trim() ? ' ' : undefined} placeholder="SI56 0000 0000 0000 000" value={f.bank_iban} onChange={set('bank_iban')} /></div>
        <Input id="ob-bank" label={T.bank} value={f.bank_name} onChange={set('bank_name')} />
        <Input id="ob-bic" label={T.bic} value={f.bank_bic} onChange={set('bank_bic')} />
      </div>
    </Card>}
    {!bank && <>
    <Card icon={Wallet} title={T.payTitle} hint={T.payHint}>
      <div className="flex flex-col gap-2">
        {terms.map((term, i) => (
          <div key={i} className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#52525b] shrink-0 cursor-pointer">
              <input type="radio" name="ob-default-term" checked={!!term && def === term} onChange={() => setDef(term)} className="accent-gray-900" />{T.payDefault}
            </label>
            <div className="flex-1"><Input id={'ob-term-' + i} value={term} placeholder={T.payPlaceholder}
              onChange={e => { const v = e.target.value; if (def === term) setDef(v); setTerms(terms.map((x, j) => j === i ? v : x)) }} /></div>
            <button type="button" aria-label={T.payRemove} onClick={() => term.trim() ? setAskRemove(i) : setTerms(terms.filter((_, j) => j !== i))}
              className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <button type="button" onClick={() => setTerms([...terms, ''])} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-900 self-start mt-2 hover:underline"><Plus className="w-4 h-4" />{T.payAdd}</button>
      </div>
      <ConfirmDialog open={askRemove !== null} onClose={() => setAskRemove(null)} danger title={T.payRemoveTitle} message={askRemove !== null ? T.payRemoveMsg(terms[askRemove] ?? '') : ''}
        confirmLabel={T.payRemove} cancelLabel={T.cancel}
        onConfirm={() => { if (askRemove !== null) { if (def === terms[askRemove]) setDef(''); setTerms(terms.filter((_, j) => j !== askRemove)) } setAskRemove(null) }} />
    </Card>
    <Card icon={FileText} title={T.termsTitle} hint={T.termsHint}>
      <div className="space-y-4">
        <div>
          <label className={LABEL} htmlFor="ob-terms">{T.terms}</label>
          <textarea id="ob-terms" rows={5} value={f.quote_terms} onChange={set('quote_terms')} className={TEXTAREA} />
        </div>
        <div>
          <label className={LABEL} htmlFor="ob-terms-en">{T.termsEn}</label>
          <textarea id="ob-terms-en" rows={4} value={f.quote_terms_en} onChange={set('quote_terms_en')} className={TEXTAREA} />
          <p className="text-xs font-medium text-[#52525b] mt-1">{T.termsEnHint}</p>
        </div>
      </div>
    </Card>
    </>}
  </div>
}

// ─── done ────────────────────────────────────────────────────────
function DoneStep({ T, onApp, onSetup }: { T: TT; onApp: () => void; onSetup: () => void }) {
  // choose first, then continue, so a stray click does not leave the page
  const [choice, setChoice] = useState<'cfg' | 'home'>('cfg')
  const option = (key: 'cfg' | 'home', Icon: typeof Check, title: string, hint: string, badge?: string) => {
    const on = choice === key
    return <button type="button" role="radio" aria-checked={on} onClick={() => setChoice(key)}
      className={cn('relative h-full text-left rounded-xl border p-6 flex flex-col transition-all',
        on ? 'border-[#101112] bg-[#f5f9ff] shadow-[inset_0_0_0_1px_#101112,0_2px_8px_rgba(16,24,40,0.06)]' : 'border-gray-300 bg-white hover:border-gray-400')}>
      <span className={cn('absolute top-5 right-5 w-5 h-5 rounded-full flex items-center justify-center', on ? 'bg-[#101112] text-white' : 'border-[1.5px] border-gray-300')}>
        {on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
      <span className={cn('w-9 h-9 rounded-lg flex items-center justify-center', on ? 'bg-[#101112] text-white' : 'bg-[#f1f1f1] text-gray-700')}><Icon className="w-[18px] h-[18px]" /></span>
      <span className="flex items-center gap-2 mt-4">
        <span className="text-[15px] font-semibold text-gray-900">{title}</span>
        {badge && <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap bg-[#e5eeff] text-[#215bcf]">{badge}</span>}
      </span>
      <span className="block text-sm leading-5 text-[#52525b] mt-1">{hint}</span>
    </button>
  }
  return <div className="w-full max-w-[640px] mx-auto my-auto py-8 sm:py-12 sm:-translate-y-6 text-center">
    <div className="w-12 h-12 rounded-full bg-[#dbfce7] text-[#267a47] flex items-center justify-center mx-auto"><Check className="w-6 h-6" strokeWidth={2.5} /></div>
    <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-gray-900 mt-6">{T.doneTitle}</h1>
    <p className="text-[15px] leading-6 text-[#3f3f46] mt-2 max-w-[520px] mx-auto">{T.doneHint}</p>
    <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-10">
      {option('cfg', Settings2, T.setupCfg, T.setupCfgHint, T.recommended)}
      {option('home', House, T.toApp, T.toAppHint)}
    </div>
    <div className="flex flex-col items-center mt-8">
      <Button onClick={choice === 'cfg' ? onSetup : onApp} className="h-10 px-6 gap-1.5">{choice === 'cfg' ? T.setupCfgCta : T.toAppCta}<ArrowRight className="w-4 h-4" /></Button>
      <p className="text-sm text-[#52525b] mt-4">{T.doneNote}</p>
    </div>
  </div>
}

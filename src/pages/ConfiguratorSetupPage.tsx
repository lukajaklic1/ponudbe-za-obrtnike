import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Check, ArrowRight, ArrowLeft, LogOut, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { SI_AREAS, DEFAULT_AREA, normalizeAreas, type InstallArea } from '../lib/siPosts'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'
import Button from '../components/ui/Button'
import { toast } from '../components/ui/Toast'
import { cn } from '../lib/cn'
import PriceListSetupPage from './PriceListSetupPage'
import { Card, Segmented, cfgOnboardingOf, markOnboarding, onboardingOf } from './OnboardingPage'
import type { Company } from '../types/database'

type Lang = 'sl' | 'en'
const TXT = {
  sl: {
    stepOf: (n: number, all: number) => `Korak ${n} od ${all}`,
    next: 'Naprej', back: 'Nazaj', finish: 'Objavite konfigurator', signOut: 'Odjava', later: 'Na domačo stran',
    steps: [
      { title: 'Kaj prodajate?', hint: 'Izberite skupine izdelkov, ki jih ponujate. Stranke v konfiguratorju vidijo samo skupine, ki jih izberete tukaj. Vse nastavitve konfiguratorja lahko pozneje kadar koli spremenite, zato lahko korak, za katerega zdaj nimate na voljo dovolj podatkov, preskočite.' },
      { title: 'Katere izvedbe ponujate?', hint: 'Za vsako skupino izdelkov izberite izvedbe in načine odpiranja, ki jih izdelujete. Kliknite na skupino in na Izvedbe, da odprete seznam. Stranke v konfiguratorju vidijo samo obkljukane izvedbe.' },
      { title: 'Materiali in profili', hint: 'Izberite materiale in profile, ki jih uporabljate, ter vpišite njihove nabavne cene.' },
      { title: 'Delo, odrez in marža', hint: 'Vpišite svoje stroške dela, odrez in maržo. Iz njih Fenestio izračuna ceno vsakega okna.' },
      { title: 'Okovje', hint: 'Vpišite dodatne stroške okovja za vsako krilo.' },
      { title: 'Barve profilov', hint: 'Izberite barve, ki jih ponujate za vsak material, in njihovo doplačilo.' },
      { title: 'Steklo', hint: 'Izberite vrste stekla, ki jih ponujate, in vpišite njihove nabavne cene.' },
      { title: 'Kljuke', hint: 'Izberite kljuke, ki jih ponujate, in vpišite njihove nabavne cene.' },
      { title: 'Police', hint: 'Izberite notranje in zunanje police, ki jih ponujate, in vpišite njihove nabavne cene.' },
      { title: 'Senčila in komarniki', hint: 'Izberite senčila in komarnike, ki jih ponujate, in vpišite njihove nabavne cene.' },
      { title: 'Montaža', hint: 'Vrste montaže, ki jih ponujate, in njihove prodajne cene.' },
      { title: 'Demontaža', hint: 'Odstranitev starih oken, ki jo ponujate, in njene prodajne cene.' },
      { title: 'Zaključna dela', hint: 'Zaključna dela po montaži in njihove prodajne cene.' },
      { title: 'Dostava in odvoz', hint: 'Koliko zaračunate za dostavo novih in odvoz starih oken.' },
      { title: 'Objavite konfigurator', hint: 'Izberite, kako konfigurator deluje za vaše stranke, v katerem jeziku se odpre in na kateri povezavi je dostopen.' },
    ],
    langTitle: 'Jezik konfiguratorja', langHint: 'V katerem jeziku se konfigurator odpre vašim strankam.', langSl: 'Slovenščina', langEn: 'Angleščina',
    langSwitch: 'Stranka lahko zamenja jezik', langSwitchHint: 'V zgornjem desnem kotu konfiguratorja se prikaže izbira med slovenščino in angleščino.',
    howTitle: 'Kako konfigurator deluje za stranke', areaTitle: 'Kje izvajate montažo',
    areaHint: 'Če ne izberete nobene regije, velja vsa Slovenija. Stranka izven območja lahko pošlje povpraševanje brez montaže.',
    linkTitle: 'Povezava do konfiguratorja', publish: 'Konfigurator objavite takoj', publishHint: 'Stranke ga lahko odprejo na tej povezavi. Pozneje ga lahko skrijete.',
    slugInvalid: 'Povezava: 3–40 znakov, male črke, številke in vezaji', slugTaken: 'Ta povezava je že zasedena, izberite drugo.',
    doneTitle: 'Konfigurator je pripravljen', doneHint: 'Odslej vse nastavitve konfiguratorja najdete na eni strani in jih lahko kadar koli uredite.',
    openCfg: 'Odprite konfigurator', toApp: 'Na domačo stran',
    combos: [
      ['live', 'pdf', 'Cene in ponudba takoj', 'Stranka med izbiro vidi cene in na koncu takoj prenese ponudbo.'],
      ['never', 'pdf', 'Brez cen, ponudba takoj', 'Stranka med izbiro ne vidi cen, na koncu pa takoj prenese ponudbo.'],
      ['live', 'enquiry', 'Cene in povpraševanje', 'Stranka vidi cene in pošlje povpraševanje. Vi ga pregledate ter stranki pošljete ponudbo.'],
      ['never', 'enquiry', 'Samo povpraševanje', 'Stranka ne vidi cen in pošlje povpraševanje. Vi ga pregledate ter stranki pošljete ponudbo.'],
    ] as [string, string, string, string][],
  },
  en: {
    stepOf: (n: number, all: number) => `Step ${n} of ${all}`,
    next: 'Next', back: 'Back', finish: 'Publish the configurator', signOut: 'Sign out', later: 'Go to the home page',
    steps: [
      { title: 'What do you sell?', hint: 'Choose the product groups you offer. Customers see only the groups you choose here. You can change every configurator setting at any time later, so you can skip a step you do not have enough information for yet.' },
      { title: 'Which versions do you offer?', hint: 'For every product group choose the versions and opening types you make. Click a group and then Versions to open the list. Customers see only the ticked versions.' },
      { title: 'Materials and profiles', hint: 'Choose the materials and profiles you use and enter their purchase prices.' },
      { title: 'Labour, waste and margin', hint: 'Enter your labour costs, waste and margin. Fenestio prices every window from them.' },
      { title: 'Hardware', hint: 'Enter the additional hardware costs for every sash.' },
      { title: 'Profile colours', hint: 'Choose the colours you offer for every material and their surcharge.' },
      { title: 'Glass', hint: 'Choose the glass types you offer and enter their purchase prices.' },
      { title: 'Handles', hint: 'Choose the handles you offer and enter their purchase prices.' },
      { title: 'Window sills', hint: 'Choose the inside and outside sills you offer and enter their purchase prices.' },
      { title: 'Shading and insect screens', hint: 'Choose the shading and insect screens you offer and enter their purchase prices.' },
      { title: 'Installation', hint: 'The kinds of installation you offer and their sale prices.' },
      { title: 'Removal', hint: 'Removal of old windows you offer and its sale prices.' },
      { title: 'Finishing work', hint: 'Finishing work after installation and its sale prices.' },
      { title: 'Delivery and disposal', hint: 'What you charge for delivering new and taking away old windows.' },
      { title: 'Publish the configurator', hint: 'Choose how the configurator works for your customers, its language and its link.' },
    ],
    langTitle: 'Configurator language', langHint: 'The language the configurator opens in for your customers.', langSl: 'Slovene', langEn: 'English',
    langSwitch: 'Customers can switch the language', langSwitchHint: 'A Slovene / English choice is shown in the top right corner of the configurator.',
    howTitle: 'How the configurator works for customers', areaTitle: 'Where you install',
    areaHint: 'If no region is chosen, all of Slovenia applies. A customer outside the area can still send an enquiry without installation.',
    linkTitle: 'Configurator link', publish: 'Publish the configurator now', publishHint: 'Customers can open it at this link. You can hide it later.',
    slugInvalid: 'Link: 3–40 chars, lowercase letters, digits and dashes', slugTaken: 'This link is taken, choose another one.',
    doneTitle: 'Your configurator is ready', doneHint: 'From now on every configurator setting is on one page, and you can edit it any time.',
    openCfg: 'Open the configurator', toApp: 'Go to the home page',
    combos: [
      ['live', 'pdf', 'Prices and instant quote', 'The customer sees prices and downloads the quote at the end.'],
      ['never', 'pdf', 'No prices, instant quote', 'The customer does not see prices but downloads the quote at the end.'],
      ['live', 'enquiry', 'Prices and enquiry', 'The customer sees prices and sends an enquiry. You review it and send a quote.'],
      ['never', 'enquiry', 'Enquiry only', 'The customer does not see prices and sends an enquiry. You review it and send a quote.'],
    ] as [string, string, string, string][],
  },
}
type TT = typeof TXT['sl']

// one part of the price list page per step (the page's own section numbers), in the order a window is priced
const PRICE_STEPS: number[][] = [[1], [2], [3], [10], [5], [4], [6], [7], [8], [9], [11], [12], [13], [14]]
const LAST = PRICE_STEPS.length // the publish step

function slugify(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
}

/** The first run of the configurator: the price list and the publishing, one topic per step, every step filled
 *  with suggested values. Once finished, the configurator pages show everything at once as usual. */
export default function ConfiguratorSetupPage() {
  const { session, loading: authLoading, signOut } = useAuth()
  const { company, loading, refetch } = useCompany()
  const { lang, setLang } = useLanguage()
  const T = TXT[lang as Lang] ?? TXT.sl
  const navigate = useNavigate()
  const [step, setStep] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const saveRef = useRef<(() => Promise<boolean>) | null>(null)

  useEffect(() => {
    if (loading || !company || step !== null) return
    const o = cfgOnboardingOf(company)
    setStep(o?.done ? LAST + 1 : Math.min(Math.max(o?.step ?? 0, 0), LAST))
  }, [loading, company?.id])
  // right after sign-in the company can still be on its way, so ask the user row before sending anyone to the onboarding
  const [noCompany, setNoCompany] = useState(false)
  useEffect(() => {
    if (!session || loading || company) return
    let off = false
    supabase.from('users').select('company_id').eq('id', session.user.id).maybeSingle().then(({ data }) => {
      if (off) return
      if ((data as { company_id?: string } | null)?.company_id) refetch(); else setNoCompany(true)
    })
    return () => { off = true }
  }, [session?.user.id, loading, company?.id])

  if (authLoading) return null
  if (!session) return <Navigate to="/login" replace />
  if (noCompany) return <Navigate to="/onboarding" replace />
  // the company itself comes first
  if (company && onboardingOf(company)?.done === false) return <Navigate to="/onboarding" replace />
  if (loading || step === null || !company) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>

  const go = (n: number) => { saveRef.current = null; setStep(n); window.scrollTo({ top: 0 }) }
  async function next() {
    if (step === null || !company) return
    setBusy(true)
    try {
      const ok = saveRef.current ? await saveRef.current() : true
      if (!ok) return
      await markOnboarding(company.id, step === LAST ? { step: LAST, done: true } : { step: step + 1, done: false }, 'cfg_onboarding')
      refetch()
      go(step + 1)
    } finally { setBusy(false) }
  }
  const logout = async () => { await signOut(); navigate('/') }
  const done = step > LAST
  const wide = step < LAST

  return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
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

      <main className="flex-1 px-5 flex flex-col">
        {done ? <CfgDone T={T} company={company} onApp={() => navigate('/home')} /> :
          <div className={cn('w-full mx-auto py-12', wide ? 'max-w-[960px]' : 'max-w-[560px]')}>
            <div className="max-w-[560px] mx-auto">
              <div className="flex items-center justify-between text-xs font-medium text-[#52525b] mb-2">
                <span>{T.stepOf(step + 1, LAST + 1)}</span>
                <button type="button" onClick={() => navigate('/home')} className="hover:text-gray-900">{T.later}</button>
              </div>
              <div className="h-[3px] rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#101112] transition-[width] duration-500 ease-out" style={{ width: `${((step + 1) / (LAST + 1)) * 100}%` }} />
              </div>
              <h1 className="text-2xl font-semibold text-gray-900 text-center mt-12">{T.steps[step].title}</h1>
              <p className="text-[15px] leading-6 text-[#3f3f46] text-center mt-2 max-w-[520px] mx-auto">{T.steps[step].hint}</p>
            </div>

            <div className="mt-10">
              {wide
                ? <div className="space-y-4"><PriceListSetupPage key={step} embed={{ steps: PRICE_STEPS[step], saveRef }} /></div>
                : <PublishStep key="publish" T={T} company={company} saveRef={saveRef} />}
            </div>

            <div className="flex items-center justify-between gap-3 mt-10">
              {step > 0 ? <Button variant="ghost" disabled={busy} onClick={() => go(step - 1)} className="h-10 px-3 -ml-3 gap-1.5"><ArrowLeft className="w-4 h-4" />{T.back}</Button> : <span />}
              <Button loading={busy} onClick={next} className="h-10 px-6 gap-1.5">{step === LAST ? T.finish : T.next}{step !== LAST && <ArrowRight className="w-4 h-4" />}</Button>
            </div>
          </div>}
      </main>
    </div>
  )
}

type SaveRef = { current: (() => Promise<boolean>) | null }

// ─── the last step: how it works, language, area, link ───────────
function PublishStep({ T, company, saveRef }: { T: TT; company: Company; saveRef: SaveRef }) {
  const c = company as Company & { configurator_price_mode?: string | null; configurator_end_mode?: string | null; configurator_area?: InstallArea | null; configurator_theme?: Record<string, string> | null }
  const { lang } = useLanguage()
  const [mode, setMode] = useState<[string, string]>([c.configurator_price_mode ?? 'live', c.configurator_end_mode ?? 'pdf'])
  const [area, setArea] = useState<InstallArea>(() => { const a = c.configurator_area ?? DEFAULT_AREA; return { ...a, si_areas: normalizeAreas(a.si_areas ?? []) } })
  const [slug, setSlug] = useState(company.configurator_slug ?? slugify(company.name))
  const [enabled, setEnabled] = useState(company.configurator_slug ? company.configurator_enabled : true)
  const [cfgLang, setCfgLang] = useState<'sl' | 'en'>(c.configurator_theme?.lang === 'en' ? 'en' : 'sl')
  const [langSwitch, setLangSwitch] = useState(c.configurator_theme?.lang_switch !== 'off')
  const slugOk = /^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$/.test(slug)
  saveRef.current = async () => {
    if (!slugOk) { toast.error(T.slugInvalid); return false }
    const theme: Record<string, string> = { ...(c.configurator_theme ?? {}) }
    delete theme.lang; delete theme.lang_switch
    if (cfgLang === 'en') theme.lang = 'en'
    if (!langSwitch) theme.lang_switch = 'off'
    const { error } = await supabase.from('companies').update({
      configurator_price_mode: mode[0], configurator_end_mode: mode[1],
      configurator_show_prices: !(mode[0] === 'never' && mode[1] === 'enquiry'),
      configurator_area: area, configurator_slug: slug,
      configurator_theme: Object.keys(theme).length ? theme : null, configurator_enabled: enabled, updated_at: new Date().toISOString(),
    } as never).eq('id', company.id)
    if (error) { toast.error(error.code === '23505' ? T.slugTaken : error.message); return false }
    return true
  }
  return <div className="space-y-8">
    <Card title={T.howTitle}>
      <div className="grid sm:grid-cols-2 gap-3">
        {T.combos.map(([pm, em, title, hint]) => { const on = mode[0] === pm && mode[1] === em
          return <button key={pm + em} type="button" onClick={() => setMode([pm, em])}
            className={cn('relative text-left rounded-xl border px-4 py-4 transition-colors bg-white', on ? 'border-[#101112] shadow-[inset_0_0_0_1px_#101112]' : 'border-gray-300 hover:border-gray-400')}>
            {on && <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center"><Check className="w-3 h-3" strokeWidth={3} /></span>}
            <div className="text-sm font-semibold text-gray-900 pr-7">{title}</div>
            <div className="text-sm leading-5 text-[#52525b] mt-1">{hint}</div>
          </button> })}
      </div>
    </Card>
    <Card title={T.langTitle} hint={T.langHint}>
      <Segmented value={cfgLang} options={[['sl', T.langSl], ['en', T.langEn]]} onChange={setCfgLang} />
      <label className="mt-5 flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={langSwitch} onChange={e => setLangSwitch(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#101112]" />
        <span><span className="block text-sm font-semibold text-gray-900">{T.langSwitch}</span><span className="block text-sm text-[#52525b]">{T.langSwitchHint}</span></span>
      </label>
    </Card>
    <Card title={T.areaTitle} hint={T.areaHint}>
      <div className="flex flex-wrap gap-2">
        {SI_AREAS.map(a => { const on = area.si_areas.includes(a.key)
          return <button key={a.key} type="button" onClick={() => setArea(x => ({ ...x, countries: ['SI'], si_areas: on ? x.si_areas.filter(k => k !== a.key) : [...x.si_areas, a.key] }))}
            className={cn('h-9 px-3.5 rounded-[10px] border text-sm font-medium transition-colors', on ? 'border-[#101112] bg-[#101112] text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400')}>{lang === 'en' ? a.en : a.sl}</button> })}
      </div>
    </Card>
    <Card title={T.linkTitle}>
      <div className={cn('flex items-center rounded-lg border bg-white text-sm overflow-hidden', slugOk ? 'border-gray-300' : 'border-red-400')}>
        <span className="pl-3 text-[#6b6b6b] shrink-0 hidden sm:inline">{window.location.origin}/k/</span>
        <input value={slug} onChange={e => setSlug(slugify(e.target.value))} aria-label={T.linkTitle} className="flex-1 min-w-0 bg-transparent px-3 sm:pl-0 py-2 text-gray-900 font-medium focus:outline-none" />
      </div>
      {!slugOk && <p className="text-xs font-medium text-red-600 mt-1">{T.slugInvalid}</p>}
      <label className="mt-4 flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#101112]" />
        <span><span className="block text-sm font-semibold text-gray-900">{T.publish}</span><span className="block text-sm text-[#52525b]">{T.publishHint}</span></span>
      </label>
    </Card>
  </div>
}

function CfgDone({ T, company, onApp }: { T: TT; company: Company; onApp: () => void }) {
  const url = company.configurator_slug && company.configurator_enabled ? `/k/${company.configurator_slug}` : null
  return <div className="max-w-[560px] mx-auto px-5 py-12 my-auto text-center">
    <div className="w-14 h-14 rounded-full bg-[#dbfce7] text-[#267a47] flex items-center justify-center mx-auto"><Check className="w-7 h-7" strokeWidth={2.5} /></div>
    <h1 className="text-2xl font-semibold text-gray-900 mt-6">{T.doneTitle}</h1>
    <p className="text-[15px] leading-6 text-[#3f3f46] mt-2">{T.doneHint}</p>
    <div className="flex flex-wrap justify-center gap-2 mt-8">
      <Button variant="secondary" onClick={onApp}>{T.toApp}</Button>
      {url && <a href={url} target="_blank" rel="noreferrer"><Button className="gap-1.5">{T.openCfg}<ExternalLink className="w-4 h-4" /></Button></a>}
    </div>
  </div>
}

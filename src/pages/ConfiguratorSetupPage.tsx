import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Check, ArrowRight, ArrowLeft, LogOut, ExternalLink, Globe, House, Copy, Lock, AlertTriangle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { SI_AREAS, DEFAULT_AREA, normalizeAreas, type InstallArea } from '../lib/siPosts'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'
import Button from '../components/ui/Button'
import Checkbox from '../components/ui/Checkbox'
import { toast } from '../components/ui/Toast'
import { cn } from '../lib/cn'
import PriceListSetupPage from './PriceListSetupPage'
import { Card, Segmented, cfgOnboardingOf, cfgPriceListDone, cfgPublished, markOnboarding, onboardingOf } from './OnboardingPage'
import { can, featurePlan } from '../lib/plans'
import type { Company } from '../types/database'
import { THEME_FONTS, THEME_DEFAULTS } from '../lib/configuratorTheme'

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
      { title: 'Barve profilov', hint: 'Izberite barve, ki jih ponujate za vsak material, in njihovo doplačilo. Doplačilo se računa kot odstotek nabavne cene profilov. Če je okno barvno samo na eni strani, velja doplačilo za eno stran, če je barvno na obeh straneh, pa doplačilo za obe strani. Primer: pri 15 % doplačilu in profilih, katerih nabavna cena znaša 100 €, znaša doplačilo 15 €.' },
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
    lookTitle: 'Videz konfiguratorja', lookHint: 'Izberite pisavo in barve, ki jih stranke vidijo na vaši strani. Kar ne spremenite, ostane privzeto.',
    logoSize: 'Velikost logotipa', logoSizes: { s: 'Majhen', m: 'Srednji', l: 'Velik' } as Record<string, string>,
    font: 'Pisava', colours: [['button', 'Gumbi in izbrane možnosti'], ['bg', 'Ozadje strani'], ['ink', 'Naslovi in glavno besedilo'], ['muted', 'Sivo besedilo'], ['border', 'Obrobe']] as [string, string][],
    byDefault: 'privzeto', reset: 'ponastavi',
    langTitle: 'Jezik konfiguratorja', langHint: 'V katerem jeziku se konfigurator odpre vašim strankam.', langSl: 'Slovenščina', langEn: 'Angleščina',
    langSwitch: 'Stranka lahko zamenja jezik', langSwitchHint: 'V zgornjem desnem kotu konfiguratorja se prikaže izbira med slovenščino in angleščino.',
    howTitle: 'Nastavitve delovanja konfiguratorja', howHint: 'Izberite eno od spodnjih opcij, ki bo definirala delovanje vašega konfiguratorja.', areaTitle: 'Območje montaže',
    areaHint: 'Izberite regije, v katerih izvajate montažo. Če ne izberete nobene, velja vsa Slovenija. Stranka izven območja lahko pošlje povpraševanje brez montaže.',
    linkTitle: 'Povezava do konfiguratorja', publish: 'Konfigurator objavite takoj', publishHint: 'Stranke ga lahko odprejo na tej povezavi. Pozneje ga lahko skrijete.',
    slugInvalid: 'Povezava: 3–40 znakov, male črke, številke in vezaji', slugTaken: 'Spletni naslov je že zaseden, izberite drugo ime.',
    slugTakenTitle: 'Spletni naslov je že zaseden',
    slugTakenText: 'Spletni naslov § je že zaseden. Prosimo, da izberete drugo ime spletne strani za vaš konfigurator. Predlogi:',
    slugTakenPick: 'Kliknite predlog ali vpišite svoje ime.',
    finishPrices: 'Zaključite cenik', backToApp: 'Nazaj v aplikacijo', publishCta: 'Objavite konfigurator',
    skipPublish: 'Nadaljujte brez objave', skipPublishHint: 'Konfigurator lahko objavite kadar koli pozneje na strani Objava.',
    priceDoneTitle: 'Vaš konfigurator je pripravljen',
    priceDoneHint: 'Fenestio lahko na podlagi vnesenih podatkov samodejno izračuna cene vaših izdelkov. Konfigurator lahko objavite za svoje stranke ali začnete samostojno pripravljati ponudbe.',
    choicePublish: 'Objavite konfigurator', choicePublishHint: 'Prilagodite nastavitve konfiguratorja in omogočite strankam samostojno konfiguracijo izdelkov ter pridobivanje ponudb.', choicePublishCta: 'Nadaljujte z objavo konfiguratorja',
    choiceHome: 'Odprite aplikacijo', choiceHomeHint: 'Preverite izračune cen, pripravite prve ponudbe in spoznajte funkcionalnosti aplikacije.', choiceHomeCta: 'Odprite aplikacijo',
    choiceNote: 'Konfigurator lahko objavite tudi pozneje v aplikaciji.',
    doneTitle: 'Konfigurator je objavljen', doneHint: 'Stranke ga lahko odprejo na vaši povezavi. Vse nastavitve konfiguratorja najdete na eni strani in jih lahko kadar koli uredite.',
    openCfg: 'Odprite konfigurator', toApp: 'Na domačo stran',
    openCfgNote: 'Konfigurator se odpre v novem zavihku, tukaj pa vas pospremimo na domačo stran aplikacije.',
    linkStep: 'Kako povezati konfigurator s svojo spletno stranjo?',
    linkStepHint: "Na svoji spletni strani ustvarite gumb z besedilom, na primer »Pridobite ponudbo v 5 minutah«, »Pridobite ponudbo« ali »Oddajte povpraševanje«. Kopirajte spodnjo povezavo do konfiguratorja in jo nastavite kot ciljno povezavo gumba. Ob kliku na gumb bodo stranke samodejno preusmerjene na vaš konfigurator.",
    linkStepMore: "Povezavo lahko vključite tudi v navigacijski meni, nogo spletne strani, e-poštna sporočila ali objave na družbenih omrežjih.",
    copyLink: 'Kopiraj povezavo', copied: 'Povezava je kopirana',
    combos: [
      ['live', 'pdf', 'Sprotne cene, ponudba takoj', 'Stranka med konfiguracijo vidi cene. Po konfiguraciji lahko takoj prenese ponudbo.'],
      ['never', 'pdf', 'Brez cen, ponudba takoj', 'Stranka med konfiguracijo ne vidi cen. Po konfiguraciji lahko takoj prenese ponudbo.'],
      ['live', 'enquiry', 'Sprotne cene, povpraševanje', 'Stranka med konfiguracijo vidi cene. Po konfiguraciji pošlje povpraševanje. Vi povpraševanje potrdite, izdate ponudbo in jo pošljete stranki.'],
      ['never', 'enquiry', 'Brez cen, povpraševanje', 'Stranka med konfiguracijo ne vidi cen. Po konfiguraciji pošlje povpraševanje. Vi povpraševanje potrdite, izdate ponudbo in jo pošljete stranki.'],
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
      { title: 'Profile colours', hint: 'Choose the colours you offer for every material and their surcharge. The surcharge is a percentage of the purchase price of the profiles. If the window is coloured on one side only, the one-side surcharge applies; if it is coloured on both sides, the both-sides surcharge applies. Example: a 15 % surcharge on profiles worth 100 € comes to 15 €.' },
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
    lookTitle: 'Configurator look', lookHint: 'Choose the font and colours customers see on your page. What you do not change stays default.',
    logoSize: 'Logo size', logoSizes: { s: 'Small', m: 'Medium', l: 'Large' } as Record<string, string>,
    font: 'Font', colours: [['button', 'Buttons and selected options'], ['bg', 'Page background'], ['ink', 'Headings and main text'], ['muted', 'Grey text'], ['border', 'Borders']] as [string, string][],
    byDefault: 'default', reset: 'reset',
    langTitle: 'Configurator language', langHint: 'The language the configurator opens in for your customers.', langSl: 'Slovene', langEn: 'English',
    langSwitch: 'Customers can switch the language', langSwitchHint: 'A Slovene / English choice is shown in the top right corner of the configurator.',
    howTitle: 'How the configurator works for customers', howHint: 'Choose one of the options below to define your configurator.', areaTitle: 'Installation area',
    areaHint: 'Choose the regions where you install. If none is chosen, all of Slovenia applies. A customer outside the area can still send an enquiry without installation.',
    linkTitle: 'Configurator link', publish: 'Publish the configurator now', publishHint: 'Customers can open it at this link. You can hide it later.',
    slugInvalid: 'Link: 3–40 chars, lowercase letters, digits and dashes', slugTaken: 'This web address is already taken, choose another name.',
    slugTakenTitle: 'This web address is already taken',
    slugTakenText: 'The web address § is already taken. Please choose another name for your configurator page. Suggestions:',
    slugTakenPick: 'Click a suggestion or type your own name.',
    finishPrices: 'Finish the price list', backToApp: 'Back to the app', publishCta: 'Publish the configurator',
    skipPublish: 'Continue without publishing', skipPublishHint: 'You can publish the configurator later, any time, on the Objava page.',
    priceDoneTitle: 'Your configurator is ready',
    priceDoneHint: 'From the data you entered Fenestio can price your products automatically. You can publish the configurator for your customers or start making quotes yourself.',
    choicePublish: 'Publish the configurator', choicePublishHint: 'Adjust the configurator settings and let customers configure products and get quotes on their own.', choicePublishCta: 'Continue to publishing the configurator',
    choiceHome: 'Open the app', choiceHomeHint: 'Check the price calculations, make your first quotes and get to know the app.', choiceHomeCta: 'Open the app',
    choiceNote: 'You can also publish the configurator later in the app.',
    doneTitle: 'Your configurator is published', doneHint: 'Customers can open it at your link. Every configurator setting is on one page, and you can edit it any time.',
    openCfg: 'Open the configurator', toApp: 'Go to the home page',
    openCfgNote: 'The configurator opens in a new tab, and this tab takes you to the home page of the app.',
    linkStep: 'How do you connect the configurator to your website?',
    linkStepHint: "On your website create a button with text such as \"Get a quote in 5 minutes\", \"Get a quote\" or \"Send an enquiry\". Copy the configurator link below and set it as the button's target. Clicking the button takes your customers straight to your configurator.",
    linkStepMore: "You can also put the link in your navigation menu, in the footer, in e-mails or in social media posts.",
    copyLink: 'Copy the link', copied: 'Link copied',
    combos: [
      ['live', 'pdf', 'Live prices, quote right away', 'The customer sees prices while configuring. After configuring they can download the quote right away.'],
      ['never', 'pdf', 'No prices, quote right away', 'The customer does not see prices while configuring. After configuring they can download the quote right away.'],
      ['live', 'enquiry', 'Live prices, enquiry', 'The customer sees prices while configuring. After configuring they send an enquiry. You confirm the enquiry, issue a quote and send it to the customer.'],
      ['never', 'enquiry', 'No prices, enquiry', 'The customer does not see prices while configuring. After configuring they send an enquiry. You confirm the enquiry, issue a quote and send it to the customer.'],
    ] as [string, string, string, string][],
  },
}
type TT = typeof TXT['sl']

// one part of the price list page per step (the page's own section numbers), in the order a window is priced
const PRICE_STEPS: number[][] = [[1], [2], [3], [10], [5], [4], [6], [7], [8], [9], [11], [12], [13], [14]]
// after the price list a hard line: the price list is done (quotes can be made), publishing is a choice of its own
const PRICE_N = PRICE_STEPS.length
const CHOICE = PRICE_N, PUBLISH = PRICE_N + 1, DONE = PRICE_N + 2

/** names to offer when the one they chose is taken: their town, their trade, and a number */
function slugIdeas(base: string, city?: string | null): string[] {
  const town = slugify(city ?? '')
  const out = [town && `${base}-${town}`, `${base}-okna`, `${base}-1`].filter(Boolean) as string[]
  return [...new Set(out)].filter(s => s.length <= 40).slice(0, 3)
}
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
  const location = useLocation()
  const [step, setStep] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const saveRef = useRef<(() => Promise<boolean>) | null>(null)

  useEffect(() => {
    if (loading || !company || step !== null) return
    const o = cfgOnboardingOf(company)
    const done = cfgPriceListDone(company)
    // finished but not marked (an older version of this page, or published from elsewhere): mark it, once
    if (done && o && !o.done) markOnboarding(company.id, { step: PRICE_N, done: true }, 'cfg_onboarding').then(() => refetch())
    // a finished price list is edited on the Konfigurator page, a published configurator on the Objava page;
    // here only the publishing of a finished price list is left (?publish, from the home page)
    if (done && (cfgPublished(company) || !new URLSearchParams(location.search).has('publish'))) { navigate(cfgPublished(company) ? '/publish' : '/configurator', { replace: true }); return }
    setStep(done ? PUBLISH : Math.min(Math.max(o?.step ?? 0, 0), CHOICE))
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
      if (step === PUBLISH) {
        // publishing needs a finished price list, so it is marked finished too (in case it was not yet)
        if (!cfgOnboardingOf(company)?.done) await markOnboarding(company.id, { step: PRICE_N, done: true }, 'cfg_onboarding')
        refetch(); go(DONE); return
      }
      // the last step of the price list finishes it: from then on quotes can be made
      await markOnboarding(company.id, step === PRICE_N - 1 ? { step: PRICE_N, done: true } : { step: step + 1, done: false }, 'cfg_onboarding')
      refetch()
      go(step + 1)
    } finally { setBusy(false) }
  }
  const logout = async () => { await signOut(); navigate('/') }
  const wide = step < PRICE_N

  return (
    <div className="app-ui relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      <header className="relative flex justify-center pt-10">
        {/* publishing: the way back to the app, top left (the price list steps have it next to the step count) */}
        {step === PUBLISH && <button type="button" onClick={() => navigate('/home')}
          className="absolute left-5 sm:left-8 top-10 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900">
          <ArrowLeft className="w-4 h-4" /><span className="hidden sm:inline">{T.backToApp}</span></button>}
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
        {step >= DONE ? <CfgDone T={T} company={company} onApp={() => navigate('/home')} />
          : step === CHOICE ? <PriceDone T={T} onPublish={() => go(PUBLISH)} onApp={() => navigate('/home')} /> :
          <div className={cn('w-full mx-auto py-8 sm:py-12', wide ? 'max-w-[960px]' : 'max-w-[560px]')}>
            <div className="max-w-[560px] mx-auto">
              {/* the step count and the way out belong to the price list; publishing has Back below */}
              {wide && <div className="flex items-center justify-between text-xs font-medium text-[#52525b] mb-2">
                <span>{T.stepOf(step + 1, PRICE_N)}</span>
                <button type="button" onClick={() => navigate('/home')} className="hover:text-gray-900">{T.later}</button>
              </div>}
              {wide && <div className="h-[3px] rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#101112] transition-[width] duration-500 ease-out" style={{ width: `${((step + 1) / PRICE_N) * 100}%` }} />
              </div>}
              <h1 className={cn('text-2xl font-semibold text-gray-900 text-center', wide ? 'mt-12' : 'mt-4')}>{T.steps[Math.min(step, PRICE_N)].title}</h1>
              <p className="text-[15px] leading-6 text-[#3f3f46] text-center mt-2 max-w-[520px] mx-auto">{T.steps[Math.min(step, PRICE_N)].hint}</p>
            </div>

            <div className="mt-10">
              {wide
                ? <div className="space-y-4"><PriceListSetupPage key={step} embed={{ steps: PRICE_STEPS[step], saveRef }} /></div>
                : <PublishStep key="publish" T={T} company={company} saveRef={saveRef} />}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 mt-10">
              {step > 0 ? <Button variant="ghost" disabled={busy} onClick={() => go(step === PUBLISH ? CHOICE : step - 1)} className="h-10 px-3 -ml-3 gap-1.5"><ArrowLeft className="w-4 h-4" />{T.back}</Button> : <span />}
              <div className="flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:flex-col-reverse max-sm:items-stretch">
                {step === PUBLISH && <Button variant="secondary" disabled={busy} onClick={() => navigate('/home')} className="h-10 px-4 max-sm:w-full">{T.skipPublish}</Button>}
                <Button loading={busy} onClick={next} className={cn("h-10 px-6 gap-1.5", step === PUBLISH && "max-sm:w-full")}>{step === PUBLISH ? T.publishCta : step === PRICE_N - 1 ? T.finishPrices : T.next}{step !== PUBLISH && <ArrowRight className="w-4 h-4" />}</Button>
              </div>
            </div>
            {step === PUBLISH && <p className="text-xs leading-5 text-[#6b6b6b] mt-2.5 sm:text-right">{T.skipPublishHint}</p>}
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
  // A company that has never set its area starts on Osrednjeslovenska, so the map plainly shows that a region
  // is picked and that picking is expected. A saved area is left alone — there an empty list means "all of Slovenia".
  const [area, setArea] = useState<InstallArea>(() => {
    const a = c.configurator_area ?? { ...DEFAULT_AREA, si_areas: ['osrednjeslovenska'] }
    return { ...a, si_areas: normalizeAreas(a.si_areas ?? []) }
  })
  // the look and the second language belong to the higher plans; the wizard says so and moves on
  const brand = can(company.plan, 'branding')
  const [slug, setSlug] = useState(company.configurator_slug ?? slugify(company.name))
  // the link name another supplier already holds; stays under the field until a different one is typed
  const [taken, setTaken] = useState<string | null>(null)
  const [cfgLang, setCfgLang] = useState<'sl' | 'en'>(c.configurator_theme?.lang === 'en' ? 'en' : 'sl')
  const [langSwitch, setLangSwitch] = useState(c.configurator_theme?.lang_switch !== 'off')
  // look: font and colours (only what differs from the default is stored), logo size
  const [look, setLook] = useState<Record<string, string>>(() => { const t = { ...(c.configurator_theme ?? {}) }; delete t.lang; delete t.lang_switch; return t })
  const [logoSize, setLogoSize] = useState<string>((c as { configurator_logo_size?: string | null }).configurator_logo_size ?? 'm')
  const setLookValue = (k: string, v: string | null) => setLook(t => { const n = { ...t }; if (v === null || (k === 'font' ? v === 'default' : v.toLowerCase() === (THEME_DEFAULTS as Record<string, string>)[k])) delete n[k]; else n[k] = v; return n })
  const slugOk = /^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$/.test(slug)
  saveRef.current = async () => {
    if (!slugOk) { toast.error(T.slugInvalid); return false }
    const theme: Record<string, string> = { ...look }
    if (cfgLang === 'en') theme.lang = 'en'
    if (!langSwitch) theme.lang_switch = 'off'
    const { error } = await supabase.from('companies').update({
      configurator_price_mode: mode[0], configurator_end_mode: mode[1],
      configurator_show_prices: !(mode[0] === 'never' && mode[1] === 'enquiry'),
      configurator_area: area, configurator_slug: slug, configurator_logo_size: logoSize,
      // the button colour is the one colour of the page: kept in step with the old accent field
      configurator_accent: look.button ?? THEME_DEFAULTS.button,
      configurator_theme: Object.keys(theme).length ? theme : null, configurator_enabled: true, updated_at: new Date().toISOString(),
    } as never).eq('id', company.id)
    if (error) {
      if (error.code === '23505') { setTaken(slug); toast.error(T.slugTaken) } else toast.error(error.message)
      return false
    }
    setTaken(null)
    return true
  }
  return <div className="space-y-8">
    {/* the same choice and wording as on the Publishing page of the app */}
    <Card title={T.howTitle} hint={T.howHint}>
      <div className="grid gap-2">
        {T.combos.map(([pm, em, , hint]) => { const on = mode[0] === pm && mode[1] === em
          return <button key={pm + em} type="button" role="radio" aria-checked={on} onClick={() => setMode([pm, em])}
            className={cn('text-left rounded-xl border px-4 py-3 transition-colors', on ? 'border-[#101112] bg-white shadow-[inset_0_0_0_1px_#101112]' : 'border-gray-200 bg-white hover:border-gray-400')}>
            <div className="flex items-start gap-3">
              <span className={cn('w-4 h-4 mt-1 rounded-full border-2 shrink-0', on ? 'border-[#101112] bg-[#101112] shadow-[inset_0_0_0_2px_#fff]' : 'border-gray-300')} />
              <span className="text-sm leading-6 font-medium text-gray-900">{hint}</span>
            </div>
          </button> })}
      </div>
    </Card>
    <Card title={T.lookTitle} hint={T.lookHint}>
      {!brand && <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#f3d9a6] bg-[#fef8e9] px-4 py-3">
        <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#8a6100]" />
        <p className="text-sm leading-5 text-[#8a6100]">Lasten logotip, barve in pisava so na voljo od paketa {featurePlan('branding')} naprej. Konfigurator dela naprej s privzetim videzom.</p>
      </div>}
      <fieldset disabled={!brand} className="space-y-5">
        <div>
          <div className="text-sm font-semibold text-gray-900 mb-2">{T.logoSize}</div>
          <Segmented value={logoSize} options={(['s', 'm', 'l'] as const).map(k => [k, T.logoSizes[k]] as [string, string])} onChange={setLogoSize} />
        </div>
        <div className="sm:max-w-[240px]">
          <div className="text-sm font-semibold text-gray-900 mb-2">{T.font}</div>
          <select value={look.font ?? 'default'} onChange={e => setLookValue('font', e.target.value)} className="h-10 w-full rounded-lg border border-gray-300 bg-white px-2 text-sm">
            {THEME_FONTS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {T.colours.map(([k, label]) => <div key={k}>
            <div className="text-sm font-semibold text-gray-900 mb-2">{label}</div>
            <div className="flex items-center gap-2">
              <input type="color" value={look[k] ?? (THEME_DEFAULTS as Record<string, string>)[k]} onChange={e => setLookValue(k, e.target.value)} aria-label={label} className="h-9 w-12 rounded border border-gray-300 bg-white p-1" />
              <span className="text-sm text-[#52525b]">{look[k] ?? T.byDefault}</span>
              {look[k] && <button type="button" onClick={() => setLookValue(k, null)} className="text-sm text-[#52525b] hover:text-gray-900 underline">{T.reset}</button>}
            </div>
          </div>)}
        </div>
      </fieldset>
    </Card>
    <Card title={T.langTitle} hint={T.langHint}>
      {!brand && <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#f3d9a6] bg-[#fef8e9] px-4 py-3">
        <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#8a6100]" />
        <p className="text-sm leading-5 text-[#8a6100]">Drugi jezik je na voljo od paketa {featurePlan('languages')} naprej.</p>
      </div>}
      <fieldset disabled={!brand}>
        <Segmented value={cfgLang} options={[['sl', T.langSl], ['en', T.langEn]]} onChange={setCfgLang} />
        <div className="mt-5">
          <Checkbox checked={langSwitch} onChange={setLangSwitch} label={T.langSwitch} />
          <p className="text-sm text-[#52525b] mt-1 pl-[28px]">{T.langSwitchHint}</p>
        </div>
      </fieldset>
    </Card>
    <Card title={T.areaTitle} hint={T.areaHint}>
      <div className="flex flex-wrap gap-2">
        {SI_AREAS.map(a => { const on = area.si_areas.includes(a.key)
          return <button key={a.key} type="button" onClick={() => setArea(x => ({ ...x, countries: ['SI'], si_areas: on ? x.si_areas.filter(k => k !== a.key) : [...x.si_areas, a.key] }))}
            className={cn('h-9 px-3.5 rounded-[10px] border text-sm font-medium transition-colors', on ? 'border-[#101112] bg-[#101112] text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400')}>{lang === 'en' ? a.en : a.sl}</button> })}
      </div>
    </Card>
    <Card title={T.linkTitle}>
      <div className={cn('flex items-center rounded-lg border bg-white text-sm overflow-hidden', slugOk && !taken ? 'border-gray-300' : 'border-red-400')}>
        <span className="pl-3 text-[#6b6b6b] shrink-0 hidden sm:inline">{window.location.origin}/k/</span>
        <input value={slug} onChange={e => { setTaken(null); setSlug(slugify(e.target.value)) }} aria-label={T.linkTitle} className="flex-1 min-w-0 bg-transparent px-3 sm:pl-0 py-2 text-gray-900 font-medium focus:outline-none" />
      </div>
      {!slugOk && <p className="text-xs font-medium text-red-600 mt-1">{T.slugInvalid}</p>}
      {taken && <div className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-[#f3c6c2] bg-[#fdf4f3] px-4 py-3">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#b42318]" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#b42318]">{T.slugTakenTitle}</p>
          <p className="text-sm leading-5 text-[#912018] mt-0.5">
            {T.slugTakenText.split('§').map((part: string, i: number) => i === 0 ? part : <span key={i}><span className="font-semibold break-all">{window.location.host}/k/{taken}</span>{part}</span>)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {slugIdeas(taken, c.address_city).map(s => <button key={s} type="button" onClick={() => { setSlug(s); setTaken(null) }}
              className="h-8 px-2.5 rounded-lg border border-[#e7bdb8] bg-white text-[13px] font-medium text-[#912018] hover:bg-[#fdeceb] transition-colors break-all">/k/{s}</button>)}
          </div>
          <p className="text-xs text-[#a1554c] mt-2">{T.slugTakenPick}</p>
        </div>
      </div>}
      <p className="text-sm text-[#52525b] mt-2">{T.publishHint}</p>
    </Card>
  </div>
}

/** The hard line after the price list: quotes can be made now; publishing is a choice, now or later. */
function PriceDone({ T, onPublish, onApp }: { T: TT; onPublish: () => void; onApp: () => void }) {
  // choose first, then continue, so a stray click does not leave the page
  const [choice, setChoice] = useState<'publish' | 'home'>('publish')
  const option = (key: 'publish' | 'home', Icon: typeof Check, title: string, hint: string) => {
    const on = choice === key
    return <button type="button" role="radio" aria-checked={on} onClick={() => setChoice(key)}
      className={cn('relative h-full text-left rounded-xl border p-6 flex flex-col transition-all',
        on ? 'border-[#101112] bg-white shadow-[inset_0_0_0_1px_#101112,0_2px_8px_rgba(16,24,40,0.06)]' : 'border-gray-300 bg-white hover:border-gray-400')}>
      <span className={cn('absolute top-5 right-5 w-5 h-5 rounded-full flex items-center justify-center', on ? 'bg-[#101112] text-white' : 'border-[1.5px] border-gray-300')}>
        {on && <Check className="w-3 h-3" strokeWidth={3} />}</span>
      <span className={cn('w-9 h-9 rounded-lg flex items-center justify-center', on ? 'bg-[#101112] text-white' : 'bg-[#f1f1f1] text-gray-700')}><Icon className="w-[18px] h-[18px]" /></span>
      <span className="text-[15px] font-semibold text-gray-900 mt-4">{title}</span>
      <span className="block text-sm leading-5 text-[#52525b] mt-1">{hint}</span>
    </button>
  }
  return <div className="w-full max-w-[640px] mx-auto my-auto py-8 sm:py-12 sm:-translate-y-6 text-center">
    <div className="w-12 h-12 rounded-full bg-[#dbfce7] text-[#267a47] flex items-center justify-center mx-auto"><Check className="w-6 h-6" strokeWidth={2.5} /></div>
    <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-gray-900 mt-6">{T.priceDoneTitle}</h1>
    <p className="text-[15px] leading-6 text-[#3f3f46] mt-2 max-w-[520px] mx-auto">{T.priceDoneHint}</p>
    <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-10">
      {option('publish', Globe, T.choicePublish, T.choicePublishHint)}
      {option('home', House, T.choiceHome, T.choiceHomeHint)}
    </div>
    <div className="flex flex-col items-center mt-8">
      <Button onClick={choice === 'publish' ? onPublish : onApp} className="h-10 px-6 gap-1.5">{choice === 'publish' ? T.choicePublishCta : T.choiceHomeCta}<ArrowRight className="w-4 h-4" /></Button>
      <p className="text-sm text-[#52525b] mt-4">{T.choiceNote}</p>
    </div>
  </div>
}

function CfgDone({ T, company, onApp }: { T: TT; company: Company; onApp: () => void }) {
  const path = company.configurator_slug && company.configurator_enabled ? `/k/${company.configurator_slug}` : null
  const url = path ? `${window.location.origin}${path}` : null
  const [copied, setCopied] = useState(false)
  async function copy() {
    if (!url) return
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* ignore */ }
  }
  return <div className="max-w-[560px] mx-auto px-4 sm:px-5 py-8 sm:py-12 my-auto text-center">
    <div className="w-14 h-14 rounded-full bg-[#dbfce7] text-[#267a47] flex items-center justify-center mx-auto"><Check className="w-7 h-7" strokeWidth={2.5} /></div>
    <h1 className="text-2xl font-semibold text-gray-900 mt-6">{T.doneTitle}</h1>
    <p className="text-[15px] leading-6 text-[#3f3f46] mt-2">{T.doneHint}</p>
    {/* the one thing still to be done, and it happens outside Fenestio: put this link on their own website */}
    {url && <div className="mt-7 rounded-xl border border-gray-200 bg-white p-5 text-left">
      <h2 className="text-[15px] font-semibold text-gray-900">{T.linkStep}</h2>
      <p className="text-sm leading-6 text-[#52525b] mt-1.5">{T.linkStepHint}</p>
      <p className="text-sm leading-6 text-[#52525b] mt-2.5">{T.linkStepMore}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="flex-1 min-w-0 truncate rounded-lg border border-gray-200 bg-[#fbfbfb] px-3 py-2 text-sm text-gray-900">{url}</code>
        <Button variant="secondary" onClick={copy} className="gap-1.5 shrink-0">{copied ? <><Check className="w-4 h-4" />{T.copied}</> : <><Copy className="w-4 h-4" />{T.copyLink}</>}</Button>
      </div>
    </div>}
    <div className="flex flex-wrap justify-center gap-2 mt-8">
      <Button variant="secondary" onClick={onApp}>{T.toApp}</Button>
      {path && <Button className="gap-1.5" onClick={() => { window.open(path, '_blank', 'noopener'); onApp() }}>{T.openCfg}<ExternalLink className="w-4 h-4" /></Button>}
    </div>
    {path && <p className="text-xs leading-5 text-[#6b6b6b] mt-3">{T.openCfgNote}</p>}
  </div>
}

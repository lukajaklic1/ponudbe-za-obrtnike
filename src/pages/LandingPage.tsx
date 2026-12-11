// The public page for Fenestio.
//
// Measured off the reference rather than guessed: sections breathe at 80–112px, the dominant radius
// is 24 (buttons 8, inner panels 16), shadows are blue-grey and soft — rgba(60,79,109,…), never
// black — the type ramp runs 64 / 40 / 24 / 20 / 17 / 15 at weight 500 for headings and 400 for
// text, and eyebrows are uppercase tracked 0.12em. Geist carries the public pages; the app keeps Inter.
//
// The navbar sits straight on the green with no box around it, and turns into a light bar once the
// page is scrolled past the hero. Pictures are real screens of Fenestio, captured one to one so they
// stay sharp; anything that would be unreadable at that size is drawn in markup instead.
import '@fontsource-variable/geist'
import { Link } from 'react-router-dom'
import { useLayoutEffect, useEffect, useState } from 'react'
import {
  ArrowRight, Check, X, Plus, SlidersHorizontal, Palette, Rocket,
  UserPlus,
} from 'lucide-react'
import { INK, MUTED, HAIR, GREY_BAND, SHADOW, FONT, WRAP, LEAD, LEAD_STYLE, Cta, Reveal, PublicNav, PublicFooter, ClosingCall } from '../components/landing/PublicChrome'
import WindowDrawing from '../components/WindowDrawing'
import ConfigFlow from '../components/landing/ConfigFlow'
import ConfigStory from '../components/landing/ConfigStory'
import CrmStory from '../components/landing/CrmStory'
import { useLanguage } from '../hooks/useLanguage'

/* ── tokens ─────────────────────────────────────────────────────────── */
const PANEL = '#eef4fd'
const SOFT = '#f4f3f0'        // warm neutral; the cold grey made the page feel sterile

/** the hero canvas: deepest in the top right corner, gone by the bottom left; a different hue per picture */
const TINTS = [
  { deep: '#74b0f6', mid: '#a8d0fb', pale: '#dcecfd', bloom: 'rgba(104,165,246,0.46)' },
  { deep: '#6fc4de', mid: '#a4dcef', pale: '#dcf1f8', bloom: 'rgba(88,190,219,0.44)' },
  { deep: '#7fd0a9', mid: '#aee0ca', pale: '#dff4ea', bloom: 'rgba(100,198,152,0.42)' },
]

const SECTION = 'py-20 sm:py-28'
const BODY = 'text-[16px] leading-[1.65] sm:text-[17px]'

export default function LandingPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang === 'sl'
  // Before the first paint: otherwise the page is laid out at the scroll position of the page we
  // came from, everything that fades in on its way into view counts as already seen, and the
  // landing page appears whole instead of coming up.
  useLayoutEffect(() => { if (!window.location.hash) window.scrollTo(0, 0) }, [])
  // the public page glides between anchors; the app keeps its instant jumps
  useEffect(() => {
    const root = document.documentElement
    const before = root.style.scrollBehavior
    root.style.scrollBehavior = 'smooth'
    return () => { root.style.scrollBehavior = before }
  }, [])
  // which step of the configurator the hero graphic is on; the canvas follows it
  const [slide, setSlide] = useState(0)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  // arriving from another page with an anchor: wait for the page to draw, then go there
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!id) return
    const tm = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior }), 300)
    return () => clearTimeout(tm)
  }, [])

  /* ── drawn pieces of the interface ──────────────────────────────── */
  const before = sl
    ? ['Nepopolna povpraševanja po e-pošti',
       'Zamudno usklajevanje zahtev s strankami',
       'Ročna priprava in popravljanje ponudb',
       'Zamudno izračunavanje cen',
       'Nepregledno spremljanje ponudb in njihovih statusov',
       'Ročno posodabljanje cenikov in predlog ponudb']
    : ['Incomplete enquiries by e-mail',
       'Working out what the customer wants takes time',
       'Quotes written and corrected by hand',
       'Working the prices out takes time',
       'No clear view of the quotes and their statuses',
       'Price lists and quote templates updated by hand']
  const after = sl
    ? ['Strukturirana povpraševanja prek spletnega konfiguratorja',
       'Več časa za stranke, ki jih ponudba dejansko zanima',
       'Samodejna priprava in enostavno urejanje ponudb',
       'Avtomatiziran izračun cen na podlagi vašega cenika',
       'Centraliziran pregled in upravljanje vseh ponudb',
       'Enotno upravljanje cenikov in prodajnih marž']
    : ['Structured enquiries through the online configurator',
       'More time for the customers who are actually buying',
       'Quotes prepared for you and easy to adjust',
       'Prices worked out automatically from your own price list',
       'Every quote seen and managed in one place',
       'Price lists and margins kept in one place']

  const faq = [
    { q: sl ? 'Ali potrebujem novo spletno stran?' : 'Do I need a new website?',
      a: sl ? 'Ne. Konfigurator lahko vključite na obstoječo spletno stran prek povezave ali gumba, ne da bi spreminjali njeno obstoječo zasnovo.' : 'No. You can add the configurator to your existing website with a link or a button, without changing its design.' },
    { q: sl ? 'Ali lahko uporabljam svoje cenike?' : 'Can I use my own price lists?',
      a: sl ? 'Da. V Fenestiu določite lastne nabavne cene, doplačila in prodajne marže. Vse ponudbe se samodejno izračunavajo na podlagi vaših cenikov in nastavitev.' : 'Yes. In Fenestio you set your own purchase prices, surcharges and margins. Every quote is calculated automatically from your price lists and settings.' },
    { q: sl ? 'Ali lahko prilagodim videz konfiguratorja?' : 'Can I change how the configurator looks?',
      a: sl ? 'Da. Konfigurator lahko prilagodite svoji blagovni znamki, dodate logotip in izberete barve. Prav tako določite, kateri izdelki in možnosti konfiguracije so na voljo vašim strankam.' : 'Yes. You can match the configurator to your brand, add your logo and choose colours. You also decide which products and configuration options your customers can pick.' },
    { q: sl ? 'Ali lahko Fenestio uporabljam brez spletne strani?' : 'Can I use Fenestio without a website?',
      a: sl ? 'Da. Konfigurator lahko s strankami delite prek neposredne povezave, ponudbe pa lahko pripravljate in upravljate tudi samostojno znotraj platforme.' : 'Yes. You can share the configurator with customers through a direct link, and you can also prepare and manage quotes on their own inside the platform.' },
    { q: sl ? 'Ali lahko platformo preizkusim brezplačno?' : 'Can I try the platform for free?',
      a: sl ? 'Da. Fenestio lahko 14 dni brezplačno preizkušate brez vnosa podatkov kreditne kartice in brez obveznosti sklenitve naročnine.' : 'Yes. You can try Fenestio free for 14 days without entering card details and with no obligation to subscribe.' },
    { q: sl ? 'Ali lahko samodejno pripravljene ponudbe naknadno urejam?' : 'Can I edit automatically prepared quotes?',
      a: sl ? 'Da. Vse pripravljene ponudbe lahko naknadno urejate, spreminjate konfiguracije, prilagajate cene in dodajate popuste glede na zahteve posamezne stranke.' : 'Yes. You can edit any prepared quote afterwards, change configurations, adjust prices and add discounts to suit each customer.' },
    { q: sl ? 'Ali potrebujem tehnično znanje za vzpostavitev konfiguratorja?' : 'Do I need technical skills to set up the configurator?',
      a: sl ? 'Ne. Fenestio je zasnovan za samostojno uporabo brez programiranja. Izdelke, cenike in konfigurator nastavite neposredno v uporabniškem vmesniku.' : 'No. Fenestio is built to be used on your own, without any programming. You set up products, price lists and the configurator directly in the app.' },
    { q: sl ? 'Ali lahko Fenestio uporablja več zaposlenih?' : 'Can several employees use Fenestio?',
      a: sl ? 'Da. V platformo lahko vključite sodelavce ter na enem mestu upravljate ponudbe, stranke in prodajne aktivnosti.' : 'Yes. You can invite colleagues and manage quotes, customers and sales activity in one place.' },
    { q: sl ? 'Ali moram namestiti programsko opremo?' : 'Do I have to install any software?',
      a: sl ? 'Ne. Fenestio je spletna aplikacija, do katere dostopate neposredno prek spletnega brskalnika, brez nameščanja dodatne programske opreme.' : 'No. Fenestio is a web app you open directly in your browser, with nothing extra to install.' },
    { q: sl ? 'Ali lahko naročnino kadar koli prekličem?' : 'Can I cancel my subscription at any time?',
      a: sl ? 'Da. Naročnino lahko prekličete brez dolgoročne vezave in platformo uporabljate do izteka plačanega naročniškega obdobja.' : 'Yes. There is no long-term commitment: you can cancel and keep using the platform until the end of the paid period.' },
  ]

  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />

      {/* ══ hero on the green ═════════════════════════════════════════ */}
      <div className="relative overflow-hidden -mt-16 sm:-mt-20 pt-16 sm:pt-20 bg-white">
        {TINTS.map((c, i) => (
          <div key={c.deep} className="pointer-events-none absolute inset-0 transition-opacity duration-[1200ms]" style={{ opacity: i === ([0, 0, 1, 1, 2][slide] ?? 0) ? 1 : 0 }}>
            <div className="absolute inset-0" style={{ background: `linear-gradient(218deg, ${c.deep} 0%, ${c.deep} 12%, ${c.mid} 34%, ${c.pale} 56%, #f2f8ff 72%, #ffffff 86%)` }} />
            <div className="absolute inset-0" style={{ background: `radial-gradient(1400px 1000px at 78% 18%, ${c.bloom}, rgba(255,255,255,0) 64%)` }} />
            <div className="absolute inset-0" style={{ background: 'radial-gradient(900px 520px at 6% 88%, rgba(255,255,255,0.88), rgba(255,255,255,0) 60%)' }} />
          </div>
        ))}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0), rgba(255,255,255,0.72) 46%, #ffffff 86%)' }} />
        <section className={`relative ${WRAP} min-h-[92vh] flex items-center pt-10 sm:pt-14 pb-[112px] sm:pb-[132px]`}>
          <div className="w-full grid gap-14 xl:grid-cols-[minmax(0,760px)_minmax(0,1fr)] xl:gap-20 xl:items-center">
            <Reveal>
              <span className="inline-flex items-center px-5 sm:px-7 py-2 sm:py-2.5 rounded-full text-[15px] sm:text-[17px] leading-6 font-medium"
                style={{ color: INK, border: '1px solid #7fb0ef', backgroundColor: 'rgba(255,255,255,0.90)' }}>
                {sl ? 'Platforma za ponudnike oken' : 'The platform for window suppliers'}
              </span>
              <h1 className="mt-10 sm:mt-12 text-[34px] leading-[1.08] sm:text-[58px] sm:leading-[1.05] lg:text-[74px] lg:leading-[1.03] tracking-[-0.036em]" style={{ color: INK, fontWeight: 400 }}>
                {sl ? <>Spletni konfigurator{' '}<br className="hidden sm:inline" />oken in avtomatizirana{' '}<br className="hidden sm:inline" />priprava ponudb</> : <>Online window{' '}<br className="hidden sm:inline" />configurator and{' '}<br className="hidden sm:inline" />automatic quotes</>}
              </h1>
              {/* the reference stacks short lines here rather than running a paragraph */}
              <p className={`mt-7 max-w-[46ch] ${LEAD}`} style={LEAD_STYLE}>
                {sl ? 'Stranke lahko same skonfigurirajo okna na vaši spletni strani. Fenestio samodejno izračuna cene, ter pošlje informativno ponudbo vaši stranki.'
                    : 'Customers can configure the windows themselves on your website. Fenestio prices them automatically and sends your customer an informative offer.'}
              </p>
              <div className="mt-10 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-7">
                <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
                <Link to="/demo/konfigurator" className="inline-flex h-12 items-center gap-2 text-[16px] font-medium transition-opacity hover:opacity-60" style={{ color: INK }}>
                  {sl ? 'Oglejte si konfigurator' : 'See the configurator'}<ArrowRight className="w-[18px] h-[18px]" />
                </Link>
              </div>
            </Reveal>

            <div className="relative w-full max-w-[560px] xl:ml-auto">
              <ConfigFlow lang={sl ? 'sl' : 'en'} controls onScene={setSlide} />
            </div>
          </div>

        </section>
      </div>

      {/* ══ before / with ═════════════════════════════════════════════ */}
      <section className="bg-white">
        <div className={`${WRAP} ${SECTION}`}>
          <Reveal><h2 className="mx-auto max-w-[24ch] text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">
            {sl ? 'Manj administracije in več časa za prodajo' : 'Less admin and more time to sell'}
          </h2></Reveal>
          <div className="mt-12 mx-auto max-w-[1480px] grid gap-5 md:grid-cols-2">
            <Reveal className="h-full"><div className="rounded-[24px] p-8 sm:p-10 h-full" style={{ backgroundColor: SOFT }}>
              <h3 className="text-[26px] leading-9 sm:text-[30px] sm:leading-10 tracking-[-0.022em]">{sl ? 'Brez Fenestia' : 'Without Fenestio'}</h3>
              <ul className="mt-6 space-y-3.5">
                {before.map(x => (
                  <li key={x} className={`flex items-start gap-3 ${BODY}`} style={{ color: MUTED }}>
                    <X className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: 'rgba(4,24,24,0.35)' }} />{x}
                  </li>
                ))}
              </ul>
            </div></Reveal>
            <Reveal className="h-full"><div className="rounded-[24px] p-8 sm:p-10 h-full" style={{ backgroundColor: PANEL }}>
              <h3 className="text-[26px] leading-9 sm:text-[30px] sm:leading-10 tracking-[-0.022em]">{sl ? 'S Fenestiem' : 'With Fenestio'}</h3>
              <ul className="mt-6 space-y-3.5">
                {after.map(x => (
                  <li key={x} className={`flex items-start gap-3 ${BODY}`}>
                    <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: '#00a35f' }} />{x}
                  </li>
                ))}
              </ul>
            </div></Reveal>
          </div>
        </div>
      </section>

      {/* ══ what the platform is made of: the three chapters named ═══ */}
      <section className={`${WRAP} pt-14 sm:pt-16 pb-20 sm:pb-24`}>
        <div className="mx-auto max-w-[1480px]">
        <div className="rounded-[32px] px-6 pt-16 pb-14 sm:pt-20 sm:pb-16"
          style={{ background: 'linear-gradient(180deg, #d6e6ff 0%, #e5eeff 34%, #f2f8ff 62%, #ffffff 86%)' }}>
        <h2 className="mx-auto max-w-[22ch] text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]" style={{ color: INK }}>
          {sl ? 'Ena platforma za celoten prodajni proces' : 'One platform for the whole sales process'}
        </h2>
        <p className="mx-auto mt-8 max-w-[104ch] text-center text-[18px] leading-[1.55] sm:text-[20px]" style={{ color: INK, fontWeight: 450 }}>
          {sl ? 'Od prvega obiska vaše spletne strani, konfiguracije oken in priprave ponudbe do usklajevanja s stranko ter realizacije prodaje.'
              : 'From the first visit to your website, the window configured and the quote prepared, through to agreeing it with the customer and winning the job.'}
        </p>
        </div>

        <div className="mt-8 sm:mt-10 px-0 sm:px-6 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-3 md:gap-20 lg:gap-28">
          {([
            { h: sl ? 'Spletni konfigurator' : 'Online configurator',
              p: sl ? 'Strankam omogočite, da samostojno konfigurirajo okna in pridobijo informativno ponudbo neposredno na vaši spletni strani. Konfigurator prilagodite svoji blagovni znamki, ponudbi izdelkov in ceniku.'
                    : 'Let your customers configure windows themselves and get an informative offer straight from your own website. The configurator takes your branding, your range and your price list.' },
            { h: sl ? 'Upravljanje ponudb' : 'Managing the quotes',
              p: sl ? 'Ponudbe prvič obravnavajte šele takrat, ko stranke izrazijo zanimanje za prejeto informativno ponudbo. Enostavno jih posodabljajte, prilagajajte novim zahtevam strank in spremljajte njihov status vse do realizacije prodaje.'
                    : 'Spend your time on a quote only once the customer shows interest in the offer they received. Update it, adjust it to what they ask for and follow its status all the way to the job.' },
            { h: sl ? 'Ceniki in kalkulacije' : 'Price lists and calculations',
              p: sl ? 'Upravljajte nabavne cene, prodajne marže, materiale, dodatke in storitve na enem mestu. Avtomatizirajte izračun prodajnih cen in ohranite popoln pregled nad kalkulacijami.'
                    : 'Keep your purchase prices, margins, materials, extras and services in one place. The sale prices are worked out for you, and every calculation stays open to look at.' },
          ] as const).map(x => (
            <Reveal key={x.h} className="min-w-0">
              {/* a card only while the three sit one under the other; from md on it is plain text again */}
              <div className="rounded-[24px] p-8 sm:p-10 bg-[#eef4fd] md:p-0 md:rounded-none md:bg-transparent">
                <h3 className="text-[26px] leading-9 sm:text-[30px] sm:leading-10 tracking-[-0.022em]">{x.h}</h3>
                <p className="mt-5 md:mt-5 text-[16px] leading-[1.65] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{x.p}</p>
              </div>
            </Reveal>
          ))}
          </div>
        </div>
      </section>

      {/* ══ chapter: the configurator ════════════════════════════════════════════ */}
      <section id="konfigurator" className={`${WRAP} pt-24 sm:pt-32 pb-16 sm:pb-20 scroll-mt-24`}>
        <h2 className="mx-auto max-w-[24ch] text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">{sl ? 'Naj vaša spletna stran začne prodajati sama' : 'Let your website start doing the selling'}</h2>
      </section>

      {/* ══ Janez's way through, told as you scroll past it ═══════════ */}
      <section>
        <ConfigStory lang={sl ? 'sl' : 'en'} />
      </section>

      {/* ══ four blue cards, each with a small piece of the programme ══ */}
      <section className={`${WRAP} ${SECTION}`}>
        <h2 className="mx-auto text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em] mb-16 sm:mb-20" style={{ color: INK }}>
          <span className="text-balance">{sl ? <>Od prvega obiska stranke na vaši spletni strani{' '}<span className="hidden sm:inline"><br /></span>do realizirane prodaje</> : <>From a customer’s first visit to your website{' '}<span className="hidden sm:inline"><br /></span>to the realised sale</>}</span>
        </h2>
        <div className="grid gap-6 md:grid-cols-2">

          {/* 1 · the configurator */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="app-ui flex-1 min-h-[340px] flex items-center justify-center">
                <div className="w-full max-w-[400px] h-[340px] flex flex-col justify-center rounded-[18px] bg-white p-6" style={{ boxShadow: SHADOW }}>
                  <p className="text-[13px] font-medium" style={{ color: INK }}>{sl ? 'Kaj želite kupiti?' : 'What would you like to buy?'}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {([[sl ? 'Okna' : 'Windows', true], [sl ? 'Vrata' : 'Doors', false], [sl ? 'Senčila' : 'Shading', false]] as const).map(([k, on]) => (
                      <div key={k} className="rounded-lg py-2 flex items-center justify-center gap-1.5 text-[12.5px] font-medium" style={{ border: `1px solid ${on ? INK : HAIR}`, color: on ? INK : 'rgba(4,24,24,0.40)' }}>
                        {on && <Check className="w-3 h-3" strokeWidth={3} style={{ color: '#267a47' }} />}{k}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex justify-center">
                    <WindowDrawing template="double" width={1800} height={1400} size={132} frameColor="#3b3f44" showDims />
                  </div>
                  <div className="mt-4 pt-3 flex items-center justify-between" style={{ borderTop: `1px solid ${HAIR}` }}>
                    <span className="text-[12px] min-w-0" style={{ color: 'rgba(4,24,24,0.66)' }}>{sl ? 'Dvokrilno · 1800 × 1400 mm' : 'Double · 1800 × 1400 mm'}</span>
                    <span className="text-[14px] font-medium tabular-nums whitespace-nowrap shrink-0 pl-3" style={{ color: INK }}>615,16 €</span>
                  </div>
                </div>
              </div>
              <h3 className="mt-10 text-[26px] sm:text-[30px] leading-[1.2] tracking-[-0.02em]" style={{ color: INK }}>{sl ? 'Stranka si sama skonfigurira okno' : 'The customer configures the window alone'}</h3>
              <p className="mt-4 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Stranka izbere tip okna, število kril, mere, barvo, steklo, rolete in komarnike. Cena se izračunava sproti po vašem ceniku, stranka pa vidi predogled svojega okna, še preden prenese ponudbo.' : 'The customer picks the window type, number of sashes, sizes, colour, glass, blinds and mosquito nets. The price is calculated as they go from your price list, and they see a preview of their window before they download the offer.'}</p>
            </div>
          </Reveal>

          {/* 2 · the quote */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="app-ui flex-1 min-h-[340px] flex items-center justify-center">
                <div className="w-full max-w-[400px] h-[340px] flex flex-col justify-center rounded-[18px] bg-white p-6" style={{ boxShadow: SHADOW }}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[10.5px] uppercase tracking-[0.14em]" style={{ color: 'rgba(4,24,24,0.40)' }}>{sl ? 'Informativna ponudba' : 'Informative offer'}</p>
                      <p className="mt-1 text-[18px] font-medium" style={{ color: INK }}>P-2026-0031</p>
                    </div>
                    <span className="inline-flex h-6 items-center px-2 rounded-full text-[11px] font-medium" style={{ backgroundColor: '#e7f6ed', color: '#267a47' }}>{sl ? 'Poslano' : 'Sent'}</span>
                  </div>
                  <div className="mt-4 space-y-2.5 text-[13px]" style={{ color: INK }}>
                    {([[sl ? 'Izdelek' : 'Product', sl ? 'Okno 1800 × 1400 mm' : 'Window 1800 × 1400 mm'], [sl ? 'Steklo' : 'Glass', sl ? 'Troslojno' : 'Triple glazed']] as const).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 pb-2.5" style={{ borderBottom: `1px solid ${HAIR}` }}><span style={{ color: 'rgba(4,24,24,0.66)' }}>{k}</span><span className="font-medium">{v}</span></div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <span className="text-[12px]" style={{ color: 'rgba(4,24,24,0.66)' }}>{sl ? 'Skupaj z DDV' : 'Total incl. VAT'}</span>
                    <span className="text-[24px] font-medium tabular-nums tracking-[-0.02em]" style={{ color: INK }}>750,50 €</span>
                  </div>
                </div>
              </div>
              <h3 className="mt-10 text-[26px] sm:text-[30px] leading-[1.2] tracking-[-0.02em]" style={{ color: INK }}>{sl ? 'Ponudba je izdana avtomatsko' : 'The quote is issued automatically'}</h3>
              <p className="mt-4 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Iz konfiguracije nastane informativna ponudba z vsemi pozicijami po izboru stranke. Ponudba je pripravljena takoj, po zaključeni konfiguraciji oken, vi pa jo lahko pregledate, dopolnite in dodatno usklajujete.' : 'The configuration becomes an informative offer with every position the customer chose. It is ready as soon as the configuration is finished, and you can review, complete and fine-tune it with the customer.'}</p>
            </div>
          </Reveal>

          {/* 3 · the statuses */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="app-ui flex-1 min-h-[340px] flex items-center justify-center">
                <div className="w-full max-w-[400px] h-[340px] flex flex-col justify-center space-y-3">
                  {([['P-2026-0031', sl ? 'Poslano' : 'Sent', '14.457 €', '#e7f6ed', '#267a47'], ['P-2026-0030', sl ? 'Novo povpraševanje' : 'New enquiry', '2.478 €', '#eef4ff', '#1d55c8'], ['P-2026-0029', sl ? 'Potrjeno' : 'Confirmed', '6.654 €', '#e7f6ed', '#267a47']] as const).map(([no, st, sum, bg, col]) => (
                    <div key={no} className="rounded-[16px] bg-white px-5 py-4 flex items-center justify-between" style={{ boxShadow: SHADOW }}>
                      <div>
                        <p className="text-[13px] font-medium" style={{ color: INK }}>{no}</p>
                        <p className="mt-0.5 text-[12.5px] tabular-nums" style={{ color: 'rgba(4,24,24,0.66)' }}>{sum}</p>
                      </div>
                      <span className="inline-flex h-6 items-center px-2.5 rounded-full text-[11.5px] font-medium" style={{ backgroundColor: bg, color: col }}>{st}</span>
                    </div>
                  ))}
                </div>
              </div>
              <h3 className="mt-10 text-[26px] sm:text-[30px] leading-[1.2] tracking-[-0.02em]" style={{ color: INK }}>{sl ? 'Vi lahko spremljate status vsake ponudbe' : 'You can follow the status of every quote'}</h3>
              <p className="mt-4 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Znotraj platforme lahko spremljate status vseh izdanih ponudb. Vsaka ponudba ima svoj status, vrednost in odgovorno osebo. Ponudbe lahko pregledujete, urejate in zaključite znotraj aplikacije.' : 'Inside the platform you can follow the status of all issued quotes. Every quote has its own status, value and responsible person. You can review, edit and close every quote.'}</p>
            </div>
          </Reveal>

          {/* 4 · the reports */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="app-ui flex-1 min-h-[340px] flex items-center justify-center">
                <div className="w-full max-w-[400px] h-[340px] flex flex-col rounded-[18px] bg-white p-6" style={{ boxShadow: SHADOW }}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.12em]" style={{ color: 'rgba(4,24,24,0.50)' }}>{sl ? 'Ponudbe letos' : 'Quotes this year'}</p>
                      <p className="mt-2 text-[26px] leading-none font-medium tabular-nums" style={{ color: INK }}>342</p>
                    </div>
                    <span className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium tabular-nums" style={{ backgroundColor: '#f1f3f7', color: '#4a5566' }}>{sl ? '38 % potrjenih' : '38 % confirmed'}</span>
                  </div>
                  <div className="relative mt-8 flex-1 min-h-[150px]">
                    <div className="absolute inset-0 flex items-end gap-4">
                      {[['jan', 38], ['feb', 52], ['mar', 44], ['apr', 66], ['maj', 58], ['jun', 84]].map(([m, h], i) => (
                        <div key={m as string} className="flex-1 h-full flex flex-col items-center justify-end">
                          <span className="mb-2 text-[11px] leading-none tabular-nums" style={{ color: i === 5 ? INK : 'rgba(4,24,24,0.44)', fontWeight: i === 5 ? 500 : 400 }}>{h}</span>
                          <div className="w-full rounded-t-[6px]" style={{ height: `${h}%`, backgroundColor: i === 5 ? '#8fb4f6' : '#d9e6fc' }} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex gap-4 pt-3" style={{ borderTop: '1px solid rgba(4,24,24,0.08)' }}>
                    {(sl ? ['jan', 'feb', 'mar', 'apr', 'maj', 'jun'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']).map(m => (
                      <span key={m} className="flex-1 text-center text-[11px] leading-none" style={{ color: 'rgba(4,24,24,0.50)' }}>{m}</span>
                    ))}
                  </div>
                </div>
              </div>
              <h3 className="mt-10 text-[26px] sm:text-[30px] leading-[1.2] tracking-[-0.02em]" style={{ color: INK }}>{sl ? 'Pregled prodaje in celovita analitika' : 'Sales overview and full analytics'}</h3>
              <p className="mt-4 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Povpraševanja, ponudbe in realizacija so zbrane na enem mestu. Analitika vam pokaže, koliko ponudb je še odprtih, poslovanje po mesecih in kateri kanal prinaša največ povpraševanj.' : 'Enquiries, quotes and sales sit in one place. Analytics shows you how many quotes are still open, business month by month and which channel brings the most enquiries.'}</p>
            </div>
          </Reveal>

        </div>
      </section>

      {/* ══ three numbers under the four cards ════════════════════════ */}
      <section className={`${WRAP} pt-4 pb-20 sm:pb-24`}>
        <div className="grid gap-10 sm:grid-cols-3 sm:gap-12">
          {([
            { n: '100 %', l: sl ? 'ponudb za povpraševanja prek vaše spletne strani je pripravljenih avtomatsko' : 'of enquiries from your website get an offer prepared automatically' },
            { n: sl ? '5 minut' : '5 minutes', l: sl ? 'od obiska stranke na vaši spletni strani do ponudbe' : 'from a customer landing on your website to the offer' },
            { n: '1', l: sl ? 'platforma za celoten prodajni proces' : 'platform for the whole sales process' },
          ] as const).map((x, i) => (
            <Reveal key={x.n} delay={i * 90} className={`text-center sm:text-left ${i > 0 ? 'sm:pl-12 sm:border-l sm:border-[rgba(4,24,24,0.10)]' : ''}`}>
              <p className="text-[52px] leading-none tracking-[-0.04em] whitespace-nowrap" style={{ color: INK, fontWeight: 400 }}>{x.n}</p>
              <p className="mt-4 text-[16px] leading-[1.5] max-w-[26ch] mx-auto sm:mx-0" style={{ color: MUTED }}>{x.l}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ call to action under the numbers ═══════════════════════════ */}
      <section className={`${WRAP} pb-20 sm:pb-24 flex justify-center`}>
        <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
      </section>

      {/* ══ the CRM, shown in three rows: text and a picture, alternating ══ */}
      {/* ══ faq: heading on the left, questions that open on the right ══ */}
      <section id="vprasanja" className="scroll-mt-24" style={{ borderTop: `1px solid ${HAIR}` }}>
        <div className={`${WRAP} py-24 sm:py-32 grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 max-w-[1400px]`}>
          <Reveal>
            <h2 className="text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]" style={{ color: INK }}>{sl ? 'Pogosta vprašanja' : 'Frequently asked questions'}</h2>
            <p className="mt-5 text-[19px] leading-[1.55] sm:text-[20px] max-w-[30ch]" style={{ color: INK, fontWeight: 450 }}>
              {sl ? 'Vse, kar morate vedeti pred začetkom uporabe platforme.' : 'Everything you need to know before you start.'}
            </p>
          </Reveal>
          <Reveal delay={80}>
            <div style={{ borderTop: `1px solid ${HAIR}` }}>
              {faq.map((x, i) => {
                const open = openFaq === i
                return (
                  <div key={x.q} style={{ borderBottom: `1px solid ${HAIR}` }}>
                    <button type="button" onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open}
                      className="w-full flex items-center justify-between gap-4 sm:gap-6 py-6 text-left">
                      <span className="text-[19px] sm:text-[20px] leading-7 tracking-[-0.01em]" style={{ color: INK }}>{x.q}</span>
                      <Plus className="w-5 h-5 shrink-0 transition-transform duration-300" strokeWidth={1.6} style={{ color: INK, transform: open ? 'rotate(45deg)' : 'none' }} />
                    </button>
                    <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }}>
                      <div className="overflow-hidden">
                        <p className="pb-6 pr-10 text-[17px] leading-[1.6] sm:text-[18px] max-w-[62ch]" style={{ color: INK, fontWeight: 450 }}>{x.a}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </Reveal>
        </div>
      </section>

      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}

// small, quiet pictures of each getting-started step; drawn in markup so they stay sharp
function StepArt({ step, sl }: { step: number; sl: boolean }) {
  const line = 'rgba(4,24,24,0.10)'
  let body: React.ReactNode
  if (step === 0) {
    body = (
      <div className="w-full max-w-[200px] space-y-2">
        <div className="h-8 rounded-md px-2.5 flex items-center text-[11px]" style={{ border: `1px solid ${line}`, color: 'rgba(4,24,24,0.55)' }}>{sl ? 'vaš e-naslov' : 'your email'}</div>
        <div className="h-8 rounded-md flex items-center justify-center text-[11px] font-medium text-white" style={{ backgroundColor: INK }}>{sl ? 'Ustvari račun' : 'Create account'}</div>
      </div>
    )
  } else if (step === 1) {
    const rows: [string, string][] = sl ? [['PVC okno', '289 €'], ['Troslojno steklo', '+ 64 €'], ['Marža', '25 %']] : [['PVC window', '€289'], ['Triple glazing', '+ €64'], ['Margin', '25%']]
    body = (
      <div className="w-full max-w-[200px]">
        {rows.map(([k, v], i) => (
          <div key={k} className="flex items-center justify-between h-9 text-[11.5px]" style={{ borderTop: i ? `1px solid ${line}` : undefined, color: INK }}>
            <span>{k}</span><span className="tabular-nums font-medium">{v}</span>
          </div>
        ))}
      </div>
    )
  } else if (step === 2) {
    body = (
      <div className="w-full max-w-[220px] rounded-lg overflow-hidden" style={{ border: `1px solid ${line}` }}>
        <div className="h-5 flex items-center gap-1 px-2" style={{ backgroundColor: '#f4f5f7', borderBottom: `1px solid ${line}` }}>
          {[0, 1, 2].map(k => <span key={k} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'rgba(4,24,24,0.18)' }} />)}
        </div>
        <div className="p-4 flex items-center gap-4">
          <svg width="44" height="56" viewBox="0 0 64 80" className="shrink-0" aria-hidden>
            <rect x="1" y="1" width="62" height="78" rx="2" fill="#fff" stroke="#3b3f45" strokeWidth="2.5" />
            <rect x="6" y="6" width="52" height="68" fill="#dbeafe" stroke="#3b3f45" strokeWidth="2" />
            <line x1="32" y1="6" x2="32" y2="74" stroke="#3b3f45" strokeWidth="2" />
          </svg>
          <div className="flex flex-col gap-2.5">
            <div className="flex gap-1.5">
              {['#ffffff', '#3b3f45', '#7a5232'].map((c, i) => (
                <span key={c} className="w-4 h-4 rounded-full" style={{ backgroundColor: c, border: `1px solid ${line}`, boxShadow: i === 1 ? '0 0 0 1.5px #fff, 0 0 0 3px #266df0' : undefined }} />
              ))}
            </div>
            <div className="inline-flex h-6 items-center px-2.5 rounded-md text-[10px] font-medium text-white whitespace-nowrap" style={{ backgroundColor: '#266df0' }}>{sl ? 'Pridobi ponudbo' : 'Get a quote'}</div>
          </div>
        </div>
      </div>
    )
  } else {
    const rows: [string, string, string, string][] = sl
      ? [['Maja Kos', '2.480 €', 'Nova', '#266df0'], ['Gradnje Vrh', '6.920 €', 'Poslana', '#6b7280'], ['Tomaž Zupan', '1.750 €', 'Sprejeta', '#267a47']]
      : [['Maja Kos', '€2,480', 'New', '#266df0'], ['Gradnje Vrh', '€6,920', 'Sent', '#6b7280'], ['Tomaž Zupan', '€1,750', 'Accepted', '#267a47']]
    body = (
      <div className="w-full max-w-[220px]">
        {rows.map(([n, v, st, c], i) => (
          <div key={n} className="flex items-center justify-between gap-3 h-9 text-[11.5px] whitespace-nowrap" style={{ borderTop: i ? `1px solid ${line}` : undefined, color: INK }}>
            <span>{n}</span>
            <span className="flex items-center gap-2.5">
              <span className="hidden xl:inline tabular-nums font-medium">{v}</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium" style={{ color: c }}><span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />{st}</span>
            </span>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="app-ui h-[200px] rounded-[18px] bg-white flex items-center justify-center px-6">{body}</div>
  )
}

/** What the app does, as its own page and as the section the landing page links to. */
export function FeaturesSection({ sl, hero }: { sl: boolean; hero?: boolean }) {
  return (
    <>
      <section id="funkcionalnosti" className="bg-white pt-0 pb-24 sm:pb-32 scroll-mt-24">
        <div className={WRAP}>
          {!hero && <Reveal><h2 className="text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]" style={{ color: INK }}>
            {sl ? 'Vse, kar potrebujete za učinkovito prodajo oken' : 'Everything you need to sell windows effectively'}
          </h2></Reveal>}

          <div className={hero ? '' : 'mt-14 sm:mt-16'}>
            <CrmStory lang={sl ? 'sl' : 'en'} />
          </div>
          <div className="mt-24 sm:mt-28 space-y-28 sm:space-y-36">
            {([
              {
                eyebrow: sl ? 'Spletni konfigurator' : 'Online configurator',
                title: sl ? 'Konfigurator, prilagojen vašemu podjetju' : 'A configurator tailored to your company',
                body: sl ? 'Ustvarite lasten spletni konfigurator oken in ga prilagodite svoji ponudbi izdelkov, ceniku in vizualni identiteti. Objavite ga na svoji spletni strani ter strankam omogočite samostojno konfiguracijo in pridobitev informativne ponudbe.' : 'Build your own online window configurator and tailor it to your product range, price list and visual identity. Publish it on your website so customers can configure and request an informative quote on their own.',
                link: sl ? 'Spoznajte konfigurator' : 'Explore the configurator',
                imageFirst: false,
              },
              {
                eyebrow: sl ? 'Upravljanje ponudb' : 'Quote management',
                title: sl ? 'Vse ponudbe in stranke na enem mestu' : 'All quotes and customers in one place',
                body: sl ? 'Upravljajte samodejno pripravljene ponudbe, jih prilagajate zahtevam strank in spremljate njihov status. Ohranite pregled nad odprtimi povpraševanji, komunikacijo s strankami in realizacijo prodaje.' : 'Manage automatically prepared quotes, adapt them to customer requests and follow their status. Keep track of open enquiries, customer communication and sales that go through.',
                link: sl ? 'Spoznajte upravljanje ponudb' : 'Explore quote management',
                imageFirst: true,
              },
              {
                eyebrow: sl ? 'Cenik in kalkulacije' : 'Price lists and calculations',
                title: sl ? 'Popoln nadzor nad cenami in prodajnimi maržami' : 'Full control over prices and sales margins',
                body: sl ? 'Vzpostavite lastne cenike, določite nabavne cene in prodajne marže ter avtomatizirajte kalkulacije. Vsaka ponudba se izračuna na podlagi vaših cen in pravil, brez ročnega preračunavanja.' : 'Set up your own price lists, define purchase prices and sales margins, and automate the calculations. Every quote is calculated from your prices and rules, with no manual recalculation.',
                link: sl ? 'Spoznajte kalkulacije' : 'Explore calculations',
                imageFirst: false,
              },
            ]).map((row, idx) => (
              <Reveal key={idx}><div className="grid items-center gap-16 grid-cols-[minmax(0,1fr)] lg:grid-cols-[0.81fr_1fr] lg:gap-20">
                <div className={row.imageFirst ? 'lg:order-2' : ''}>
                  <h3 className="text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] tracking-[-0.028em]" style={{ color: INK }}>{row.title}</h3>
                  <p className="mt-6 text-[19px] leading-[1.55] sm:text-[20px] max-w-[46ch]" style={{ color: INK, fontWeight: 450 }}>{row.body}</p>
                  <div className="mt-10">
                    <Cta to="/demo/konfigurator" tone="ink">{row.link}</Cta>
                  </div>
                </div>

                <div className={`relative w-full aspect-[7/4] rounded-[24px] p-5 sm:p-10 flex items-center justify-center ${row.imageFirst ? 'lg:order-1' : ''}`} style={{ backgroundColor: PANEL }}>
                  <div className="app-ui w-full rounded-[16px] bg-white p-5 sm:p-7" style={{ boxShadow: SHADOW }}>
                    {idx === 0 && (
                      <div>
                        <div className="inline-flex rounded-full p-1" style={{ backgroundColor: '#f1f3f7' }}>
                          {(sl ? ['Okna', 'Vrata', 'Strehe'] : ['Windows', 'Doors', 'Roofs']).map((tab, i) => (
                            <span key={tab} className="rounded-full px-3.5 py-1.5 text-[12px] font-medium" style={{ backgroundColor: i === 0 ? '#ffffff' : 'transparent', color: i === 0 ? INK : MUTED, boxShadow: i === 0 ? SHADOW : 'none' }}>{tab}</span>
                          ))}
                        </div>
                        <div className="mt-6 flex items-center justify-between">
                          <span className="text-[14px]" style={{ color: MUTED }}>{sl ? 'Barva profilov' : 'Profile colour'}</span>
                          <div className="flex gap-2">
                            {['#041818', '#266df0', '#c9d8f5', '#b48a5f'].map((c, i) => <span key={c} className="h-5 w-5 rounded-full" style={{ backgroundColor: c, boxShadow: i === 1 ? '0 0 0 2px #ffffff, 0 0 0 3.5px #266df0' : 'none' }} />)}
                          </div>
                        </div>
                        <div className="mt-4 divide-y" style={{ borderColor: HAIR }}>
                          {(sl ? ['Prikaz informativne cene', 'Prenos ponudbe v PDF', 'Samodejno pošiljanje ponudbe'] : ['Show indicative price', 'Quote download as PDF', 'Automatic quote sending']).map(label => (
                            <div key={label} className="flex items-center justify-between py-3.5" style={{ borderColor: HAIR }}>
                              <span className="text-[14px]" style={{ color: INK }}>{label}</span>
                              <span className="relative inline-flex h-5 w-9 rounded-full" style={{ backgroundColor: '#266df0' }}><span className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white" /></span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {idx === 1 && (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-[15px] font-medium" style={{ color: INK }}>{sl ? 'Ponudbe' : 'Quotes'}</p>
                          <span className="rounded-lg px-3 py-1.5 text-[12px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>{sl ? '+ Nova ponudba' : '+ New quote'}</span>
                        </div>
                        <div className="mt-5 grid grid-cols-[1.2fr_1fr_0.8fr] gap-x-3 pb-2 text-[11px] uppercase tracking-[0.1em]" style={{ color: MUTED, borderBottom: `1px solid ${HAIR}` }}>
                          <span>{sl ? 'Številka' : 'Number'}</span><span>{sl ? 'Znesek' : 'Amount'}</span><span className="text-right">{sl ? 'Status' : 'Status'}</span>
                        </div>
                        {[['PON-2026-041', '1.240 €', sl ? 'Potrjeno' : 'Confirmed', '#267a47'], ['PON-2026-042', '2.105 €', sl ? 'Poslano' : 'Sent', '#266df0'], ['PON-2026-043', '890 €', sl ? 'Osnutek' : 'Draft', '#8a9099']].map(([no, val, st, c]) => (
                          <div key={no} className="grid grid-cols-[1.2fr_1fr_0.8fr] items-center gap-x-3 py-3.5 text-[14px]" style={{ color: INK, borderBottom: `1px solid ${HAIR}` }}>
                            <span className="tabular-nums whitespace-nowrap">{no}</span>
                            <span className="tabular-nums">{val}</span>
                            <span className="flex items-center justify-end gap-2 text-[13px]"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />{st}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {idx === 2 && (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-[15px] font-medium" style={{ color: INK }}>{sl ? 'Kalkulacija okna' : 'Window calculation'}</p>
                          <span className="rounded-full px-2.5 py-1 text-[12px] font-medium" style={{ backgroundColor: '#eef4fd', color: '#1d4fbf' }}>{sl ? 'brez DDV' : 'excl. VAT'}</span>
                        </div>
                        <div className="mt-5 space-y-2.5">
                          {(sl ? [['Nabavna cena', '385,13 €'], ['Marža 45 %', '140,58 €'], ['Montaža', '60,00 €']] : [['Purchase price', '385.13 €'], ['Margin 45%', '140.58 €'], ['Installation', '60.00 €']]).map(([a, b]) => (
                            <div key={a} className="flex items-center justify-between text-[14px]" style={{ color: INK }}>
                              <span style={{ color: MUTED }}>{a}</span>
                              <span className="tabular-nums">{b}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-5 space-y-2.5 border-t pt-4" style={{ borderColor: HAIR }}>
                          <div className="flex items-center justify-between text-[14px]" style={{ color: INK }}>
                            <span style={{ color: MUTED }}>{sl ? 'Prodajna cena brez DDV' : 'Sales price excl. VAT'}</span>
                            <span className="tabular-nums">{sl ? '585,71 €' : '585.71 €'}</span>
                          </div>
                          <div className="flex items-center justify-between text-[14px]" style={{ color: INK }}>
                            <span style={{ color: MUTED }}>{sl ? 'DDV 22 %' : 'VAT 22%'}</span>
                            <span className="tabular-nums">{sl ? '128,86 €' : '128.86 €'}</span>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between rounded-[12px] p-4" style={{ backgroundColor: INK }}>
                          <span className="text-[14px] font-medium" style={{ color: '#ffffff' }}>{sl ? 'Skupaj z DDV' : 'Total incl. VAT'}</span>
                          <span className="text-[20px] font-medium tabular-nums" style={{ color: '#ffffff' }}>{sl ? '714,57 €' : '714.57 €'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div></Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

/** The four steps from signing up to selling. */
export function StartSection({ sl, hero }: { sl: boolean; hero?: boolean }) {
  const steps: [typeof Check, string, string][] = [
    [UserPlus, sl ? 'Ustvarite račun v nekaj minutah' : 'Create your account in minutes', sl ? 'Registrirajte se brez kreditne kartice in začnite uporabljati Fenestio. Prvih 14 dni lahko brezplačno preizkusite vse funkcionalnosti platforme.' : 'Sign up without a credit card and start using Fenestio. For the first 14 days you can try every feature of the platform for free.'],
    [SlidersHorizontal, sl ? 'Nastavite izdelke, cenike in marže' : 'Set up products, price lists and margins', sl ? 'Dodajte svoje izdelke, materiale in nabavne cene ter določite doplačila in prodajne marže. Fenestio na podlagi vaših nastavitev samodejno izračunava prodajne cene.' : 'Add your products, materials and purchase prices, then set surcharges and margins. Fenestio works out selling prices automatically from your settings.'],
    [Palette, sl ? 'Prilagodite in objavite konfigurator' : 'Tailor and publish the configurator', sl ? 'Izberite možnosti konfiguracije, dodajte svoj logotip in barve ter konfigurator vključite na obstoječo spletno stran prek povezave ali gumba.' : 'Choose the configuration options, add your logo and colours, and put the configurator on your existing website with a link or a button.'],
    [Rocket, sl ? 'Začnite prejemati ponudbe in prodajati' : 'Start receiving quotes and selling', sl ? 'Stranke samostojno konfigurirajo okna in prejmejo informativne ponudbe. Vi jih upravljate, prilagajate zahtevam strank in spremljate vse do realizacije prodaje.' : 'Customers configure windows on their own and receive informative quotes. You manage them, adjust them to each request and follow them through to the sale.'],
  ]

  return (
    <>
      {/* ══ getting started: heading, then the three steps as grey cards on white ══ */}
      <section id="zacetek" className="scroll-mt-24 bg-white">
        <div className={`${WRAP} ${hero ? '' : 'pt-8 sm:pt-10 '}pb-24 sm:pb-28`}>
          {!hero && <Reveal>
            <h2 className="text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]" style={{ color: INK }}>
              {sl ? 'Začnite v štirih preprostih korakih' : 'Get started in four simple steps'}
            </h2>
          </Reveal>}
          <div className={(hero ? '' : 'mt-14 sm:mt-16 ') + 'grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:grid-cols-4 lg:gap-6'}>
            {steps.map(([, title, text], i) => (
              <Reveal key={title} delay={i * 90} className="h-full">
                <div className="h-full rounded-[24px] p-8 sm:p-10 lg:p-8 flex flex-col" style={{ backgroundColor: GREY_BAND }}>
                  <StepArt step={i} sl={sl} />
                  <h3 className="mt-8 whitespace-pre-line text-[22px] leading-7 sm:text-[24px] sm:leading-8 tracking-[-0.015em]" style={{ color: INK }}>{title}</h3>
                  <p className="mt-3 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{text}</p>
                  <Link to="/register" className="mt-auto pt-8 self-start inline-flex items-center gap-1.5 text-[16px] font-medium transition-opacity hover:opacity-60" style={{ color: INK }}>
                    {sl ? 'Začnite brezplačno' : 'Start for free'} <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-16 sm:mt-20 flex flex-col items-center gap-4">
            <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
          </Reveal>
        </div>
      </section>
    </>
  )
}

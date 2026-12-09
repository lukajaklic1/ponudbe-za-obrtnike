// The public pricing page: three plans, monthly or yearly, a full comparison, what every plan
// includes and the questions people ask before they pay. Same bar, closing call and footer as the landing page.
import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Minus, Plus, Globe, RefreshCw, LifeBuoy, SlidersHorizontal } from 'lucide-react'
import { INK, MUTED, HAIR, GREY_BAND, SHADOW, FONT, WRAP, Cta, Reveal, PublicNav, PublicFooter, ClosingCall } from '../components/landing/PublicChrome'
import { useLanguage } from '../hooks/useLanguage'

const GREEN_TEXT = '#267a47'
// the same tokens as the landing page
const PANEL = '#eef4fd'
const TICK = '#00a35f'
const BODY = 'text-[16px] leading-[1.65] sm:text-[17px]'

export default function PricingPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang === 'sl'
  // yearly is what we want compared first: switching to monthly then reads as the dearer choice
  const [billing, setBilling] = useState<'month' | 'year'>('year')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  useEffect(() => { window.scrollTo(0, 0) }, [])

  // Two prices per plan: the monthly one, and the lower one that yearly billing brings (charged for a year).
  const plans = [
    { name: 'Starter', month: 59, year: 49,
      who: sl ? 'Za samostojne ponudnike oken.' : 'For one-person window suppliers.',
      items: sl
        ? ['30 ponudb na mesec', '1 uporabnik', 'Spletni konfigurator', 'Upravljanje ponudb', 'Upravljanje strank', 'Ceniki in kalkulacije', 'Ponudbe v PDF', 'Osnovna analitika']
        : ['30 quotes a month', '1 user', 'Online configurator', 'Quote management', 'Customer management', 'Price lists and calculations', 'Quotes as PDF', 'Basic analytics'] },
    { name: 'Professional', month: 149, year: 119,
      who: sl ? 'Za manjše in rastoče prodajne ekipe.' : 'For small and growing sales teams.',
      items: sl
        ? ['100 ponudb na mesec', '5 uporabnikov', 'Vse iz paketa Starter', 'Lasten dizajn konfiguratorja', 'Večjezični konfigurator in ponudbe', 'Napredna analitika', 'Uporabniške vloge']
        : ['100 quotes a month', '5 users', 'Everything in Starter', 'Your own configurator design', 'Configurator and quotes in two languages', 'Advanced analytics', 'User roles'] },
    { name: 'Business', month: 299, year: 249,
      who: sl ? 'Za večje ponudnike in proizvajalce oken.' : 'For larger suppliers and window manufacturers.',
      items: sl
        ? ['300 ponudb na mesec', '15 uporabnikov', 'Vse iz paketa Professional', 'Napredne uporabniške pravice', 'Pomoč pri vzpostavitvi', 'Prednostna podpora']
        : ['300 quotes a month', '15 users', 'Everything in Professional', 'Advanced user permissions', 'Help with the set-up', 'Priority support'] },
  ]

  // a number means "from this plan up" (1 Starter, 2 Professional, 3 Business); text is shown as is per plan
  const groups: [string, [string, number | [string, string, string]][]][] = [
    [sl ? 'Obseg uporabe' : 'What it covers', [
      [sl ? 'Število uporabnikov' : 'Users', ['1', '5', '15']],
      [sl ? 'Število strank' : 'Customers', (sl ? ['Neomejeno', 'Neomejeno', 'Neomejeno'] : ['Unlimited', 'Unlimited', 'Unlimited']) as [string, string, string]],
      [sl ? 'Število izdelkov' : 'Products', (sl ? ['Neomejeno', 'Neomejeno', 'Neomejeno'] : ['Unlimited', 'Unlimited', 'Unlimited']) as [string, string, string]],
      [sl ? 'Število ponudb na mesec' : 'Quotes a month', ['30', '100', '300']],
      [sl ? 'Obiski konfiguratorja' : 'Configurator visits', (sl ? ['Neomejeno', 'Neomejeno', 'Neomejeno'] : ['Unlimited', 'Unlimited', 'Unlimited']) as [string, string, string]],
    ]],
    [sl ? 'Spletni konfigurator' : 'Online configurator', [
      [sl ? 'Konfigurator oken, vrat in senčil' : 'Configurator for windows, doors and blinds', 1],
      [sl ? 'Objava prek povezave na vaši spletni strani' : 'Published as a link on your website', 1],
      [sl ? 'Izbira izdelkov, ki jih ponujate' : 'You choose the products you offer', 1],
      [sl ? 'Izbira izvedb in načinov odpiranja' : 'You choose the designs and opening types', 1],
      [sl ? 'Omejitve dimenzij izdelkov' : 'Size limits per product', 1],
      [sl ? 'Samodejni izračun cen' : 'Prices worked out automatically', 1],
      [sl ? 'Oddaja povpraševanja' : 'Enquiries', 1],
      [sl ? 'Takojšnja informativna ponudba' : 'An instant indicative quote', 1],
      [sl ? 'Lastno uvodno besedilo' : 'Your own introduction text', 1],
      [sl ? 'Lasten logotip v konfiguratorju' : 'Your logo in the configurator', 2],
      [sl ? 'Lastne barve in pisava' : 'Your own colours and typeface', 2],
      [sl ? 'Konfigurator v slovenščini in angleščini' : 'The configurator in two languages', 2],
    ]],
    [sl ? 'Upravljanje ponudb' : 'Quotes', [
      [sl ? 'Ročna priprava ponudb' : 'Quotes made by hand', 1],
      [sl ? 'Samodejne ponudbe iz povpraševanj' : 'Quotes made from enquiries', 1],
      [sl ? 'Urejanje ponudb' : 'Editing quotes', 1],
      [sl ? 'Postavke po meri' : 'Lines of your own', 1],
      [sl ? 'Popusti in doplačila' : 'Discounts and surcharges', 1],
      [sl ? 'Spremljanje statusov' : 'Status tracking', 1],
      [sl ? 'Zgodovina sprememb ponudbe' : 'The history of a quote', 1],
      [sl ? 'Ponudbe v PDF' : 'Quotes as PDF', 1],
      [sl ? 'Lasten logotip na ponudbah' : 'Your logo on the quotes', 1],
      [sl ? 'Lastni pogoji poslovanja' : 'Your own terms on the quotes', 1],
      [sl ? 'Ponudbe v slovenščini in angleščini' : 'Quotes in two languages', 2],
    ]],
    [sl ? 'Stranke' : 'Customers', [
      [sl ? 'Evidenca strank' : 'A record of every customer', 1],
      [sl ? 'Kontaktni podatki in naslovi' : 'Contacts and addresses', 1],
      [sl ? 'Pregled povpraševanj' : 'Enquiries in one place', 1],
      [sl ? 'Zgodovina ponudb stranke' : 'Every quote of a customer', 1],
      [sl ? 'Zapiski o strankah' : 'Notes on a customer', 1],
      [sl ? 'Dodeljevanje ponudb prodajalcem' : 'Quotes assigned to a salesperson', 2],
    ]],
    [sl ? 'Ceniki in kalkulacije' : 'Price lists and calculations', [
      [sl ? 'Nabavne cene materialov' : 'Purchase prices of the materials', 1],
      [sl ? 'Prodajne marže' : 'Selling margins', 1],
      [sl ? 'Ceniki profilov' : 'Profile prices', 1],
      [sl ? 'Ceniki stekel' : 'Glass prices', 1],
      [sl ? 'Ceniki okovja in kljuk' : 'Hardware and handle prices', 1],
      [sl ? 'Ceniki senčil' : 'Blind and shutter prices', 1],
      [sl ? 'Ceniki dodatkov in polic' : 'Prices of sills and extras', 1],
      [sl ? 'Ceniki storitev in montaže' : 'Prices of services and installation', 1],
      [sl ? 'Avtomatizirane kalkulacije' : 'Calculations run on their own', 1],
    ]],
    [sl ? 'Analitika' : 'Analytics', [
      [sl ? 'Število in vrednost ponudb' : 'How many quotes and what they are worth', 1],
      [sl ? 'Realizirana prodaja' : 'What was actually sold', 1],
      [sl ? 'Uspešnost ponudb' : 'Win rate', 1],
      [sl ? 'Analitika po skupinah izdelkov' : 'Value by product group', 2],
      [sl ? 'Analitika prodajnih kanalov' : 'Sales channels', 2],
      [sl ? 'Analitika spletnega konfiguratorja' : 'Where the quotes come from', 2],
    ]],
    [sl ? 'Administracija' : 'Administration', [
      [sl ? 'Nastavitve podjetja' : 'Company settings', 1],
      [sl ? 'Uporabniške vloge' : 'User roles', 2],
      [sl ? 'Napredne uporabniške pravice' : 'Advanced user permissions', 3],
    ]],
    [sl ? 'Podpora in vzdrževanje' : 'Support', [
      [sl ? 'Brezplačne posodobitve' : 'Updates at no extra cost', 1],
      [sl ? 'Podpora po e-pošti' : 'Email support', 1],
      [sl ? 'Pomoč pri vzpostavitvi' : 'Help with the set-up', 1],
      [sl ? 'Prednostna podpora' : 'Priority support', 3],
    ]],
  ]

  const included = [
    [Globe, sl ? 'Dostop od kjerkoli' : 'Access from anywhere', sl ? 'Do platforme dostopajte prek spletnega brskalnika, brez namestitve programske opreme.' : 'Use the platform in your web browser, with no software to install.'],
    [RefreshCw, sl ? 'Redne posodobitve' : 'Regular updates', sl ? 'Nove funkcionalnosti in izboljšave platforme so vključene v vašo naročnino.' : 'New features and improvements are included in your subscription.'],
    [LifeBuoy, sl ? 'Podpora uporabnikom' : 'User support', sl ? 'Pomagamo vam pri vzpostavitvi platforme in vprašanjih, povezanih z uporabo.' : 'We help you set up the platform and answer questions about using it.'],
    [SlidersHorizontal, sl ? 'Samostojna vzpostavitev' : 'Set it up yourself', sl ? 'Platformo prilagodite svojemu podjetju brez zahtevnih implementacij in programiranja.' : 'Tailor the platform to your company without complex implementation or programming.'],
  ] as const

  const faq = [
    { q: sl ? 'Ali lahko platformo preizkusim brezplačno?' : 'Can I try the platform for free?',
      a: sl ? 'Da. Fenestio lahko 14 dni brezplačno preizkušate brez vnosa podatkov kreditne kartice in brez obveznosti sklenitve naročnine.' : 'Yes. You can try Fenestio free for 14 days without entering card details and with no obligation to subscribe.' },
    { q: sl ? 'Ali so cene navedene z DDV?' : 'Do the prices include VAT?',
      a: sl ? 'Ne. Vse cene so navedene brez DDV, ki se obračuna v skladu z veljavno zakonodajo.' : 'No. All prices exclude VAT, which is charged in line with applicable law.' },
    { q: sl ? 'Kaj pridobim z letnim plačilom?' : 'What do I get by paying yearly?',
      a: sl ? 'Pri letnem plačilu je cena do 20 % nižja kot pri mesečnem: naročnino poravnate enkrat za celo leto.' : 'Yearly billing is up to 20% cheaper than monthly: you pay once for the whole year.' },
    { q: sl ? 'Kaj se zgodi, ko porabim mesečno število ponudb?' : 'What happens when I use up the quotes for the month?',
      a: sl ? 'Konfigurator dela naprej in povpraševanja strank prihajajo kot prej, zato nobenega posla ne izgubite. Nove ponudbe v tistem mesecu ne morete več pripraviti ročno, ponudbe nad mejo pa so zaklenjene, dokler ne nadgradite paketa ali se ne začne nov mesec.' : 'The configurator keeps running and enquiries keep arriving, so no lead is lost. You cannot start another quote by hand that month, and the quotes above the limit stay locked until you move up a plan or the next month starts.' },
    { q: sl ? 'Ali lahko naročnino kadar koli prekličem?' : 'Can I cancel my subscription at any time?',
      a: sl ? 'Da. Naročnino lahko prekličete brez dolgoročne vezave in platformo uporabljate do izteka plačanega naročniškega obdobja.' : 'Yes. There is no long-term commitment: you can cancel and keep using the platform until the end of the paid period.' },
  ]

  const monthly = (p: { month: number; year: number }) => billing === 'year' ? p.year : p.month

  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />

      {/* ══ hero: the same blue canvas as the landing page, with the plans standing in it ══ */}
      <div className="relative overflow-hidden -mt-16 sm:-mt-20 pt-16 sm:pt-20 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[980px]">
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #bcd8fb 0%, #d4e6fc 20%, #e9f2fe 42%, #f7fbff 62%, #ffffff 80%)' }} />
          <div className="absolute inset-0" style={{ background: 'radial-gradient(1400px 1000px at 78% 10%, rgba(104,165,246,0.08), rgba(255,255,255,0) 64%)' }} />
          <div className="absolute inset-0" style={{ background: 'radial-gradient(900px 520px at 6% 80%, rgba(255,255,255,0.88), rgba(255,255,255,0) 60%)' }} />
          <div className="absolute inset-x-0 bottom-0 h-72" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0), #ffffff 86%)' }} />
        </div>

        <section className={`relative ${WRAP} pt-14 sm:pt-20 pb-14 sm:pb-16 text-center`}>
          <Reveal>
            <h1 className="mx-auto max-w-[18ch] text-balance text-[34px] leading-[1.08] sm:text-[58px] sm:leading-[1.05] lg:text-[68px] lg:leading-[1.03] tracking-[-0.036em]" style={{ fontWeight: 400 }}>
              {sl ? 'Izberite paket za svoje podjetje' : 'Choose the plan for your company'}
            </h1>
            <p className="mx-auto mt-7 max-w-[46ch] text-[19px] leading-[1.55] sm:text-[21px] sm:leading-[1.5]" style={{ fontWeight: 450 }}>
              {sl ? '14 dni brezplačnega preizkusa. Brez kreditne kartice. Brez stroškov vzpostavitve.' : '14 days free. No credit card. No set-up fee.'}
            </p>
            <div className="mt-10 inline-flex p-1.5 rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.72)', boxShadow: 'inset 0 0 0 1px rgba(127,176,239,0.55)' }}>
              {([['month', sl ? 'Mesečno plačilo' : 'Monthly'], ['year', sl ? 'Letno plačilo' : 'Yearly']] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setBilling(k)}
                  className="h-11 px-4 sm:px-6 rounded-full text-[14px] sm:text-[16px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-2"
                  style={billing === k ? { backgroundColor: '#ffffff', color: INK, boxShadow: SHADOW } : { color: INK }}>
                  {label}
                  {k === 'year' && <span className="hidden sm:inline text-[12.5px] px-2.5 py-0.5 rounded-full" style={{ backgroundColor: '#e7f6ed', color: GREEN_TEXT }}>{sl ? 'Prihranite do 20 %' : 'Save up to 20%'}</span>}
                </button>
              ))}
            </div>
            <p className="sm:hidden mt-3 text-[14px] font-medium" style={{ color: GREEN_TEXT }}>{sl ? 'Z letnim plačilom prihranite do 20 %' : 'Yearly billing saves up to 20%'}</p>
          </Reveal>
        </section>

        {/* ══ plans: light blue cards like the landing page panels, the recommended one ringed ══ */}
        <section className={`relative ${WRAP} pb-20 sm:pb-28`}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3 lg:gap-6 max-w-[1280px] mx-auto items-stretch">
            {plans.map((p, i) => {
              const top = i === 1
              const price = monthly(p)
              return (
                <Reveal key={p.name} delay={i * 90} className="h-full min-w-0">
                  <div className="h-full rounded-[28px] p-6 sm:p-10 flex flex-col" style={{ backgroundColor: '#ffffff', boxShadow: top ? `inset 0 0 0 1.5px ${INK}, ${SHADOW}` : SHADOW }}>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 min-h-[34px]">
                      <h2 className="min-w-0 text-[30px] sm:text-[34px] leading-none tracking-[-0.024em]">{p.name}</h2>
                      {top && <span className="inline-flex items-center h-[30px] px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap"
                        style={{ color: INK, backgroundColor: PANEL }}>{sl ? 'Priporočen paket' : 'Recommended'}</span>}
                    </div>
                    <p className={`mt-4 min-h-[56px] ${BODY}`} style={{ fontWeight: 450 }}>{p.who}</p>
                    <p className="mt-8 flex items-baseline gap-2">
                      <span className="text-[52px] sm:text-[56px] leading-none tracking-[-0.034em] tabular-nums">{price} €</span>
                      <span className="text-[17px]">/ {sl ? 'mesec' : 'month'}</span>
                    </p>
                    <p className="mt-3 h-5 text-[15px]" style={{ color: MUTED }}>
                      {billing === 'year' ? (sl ? `${(price * 12).toLocaleString('de-DE')} € obračunano letno` : `€${(price * 12).toLocaleString('en-GB')} billed yearly`) : (sl ? `Mesečno plačilo, brez vezave` : 'Billed monthly, no commitment')}
                    </p>
                    <Link to="/register" className="mt-8 w-full inline-flex h-12 items-center justify-center gap-2 rounded-lg text-[16px] font-medium transition-[opacity,transform] hover:opacity-90 active:scale-[0.99]"
                      style={top ? { backgroundColor: INK, color: '#ffffff' } : { backgroundColor: PANEL, color: INK }}>
                      {sl ? 'Začnite brezplačno' : 'Start for free'}<ArrowRight className="w-[18px] h-[18px]" />
                    </Link>
                    <ul className="mt-8 pt-8 space-y-3.5" style={{ borderTop: '1px solid rgba(4,24,24,0.12)' }}>
                      {p.items.map((x, j) => (
                        <li key={x} className={`flex items-start gap-3 ${BODY}`} style={{ fontWeight: j === 0 ? 500 : 450 }}>
                          <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: TICK }} />{x}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              )
            })}
          </div>
          <Reveal className="mt-12"><div className="mx-auto max-w-[760px] rounded-[24px] px-6 py-5 sm:px-8 sm:py-6 text-center" style={{ backgroundColor: PANEL }}>
            <p className="text-[16px] leading-[1.6] sm:text-[17px]" style={{ fontWeight: 450 }}>
              {sl
                ? 'Mesečna omejitev števila ponudb vključuje tako ročno pripravljene ponudbe kot ponudbe, samodejno ustvarjene prek spletnega konfiguratorja. Ko dosežete mesečno omejitev, konfigurator nemoteno deluje naprej, povpraševanja strank pa še vedno prejemate. Ponudbe, ustvarjene nad mesečno omejitvijo, se samodejno odklenejo s prvim dnem naslednjega meseca ali takoj ob nadgradnji naročniškega paketa.'
                : 'The monthly quote limit covers both the quotes you prepare by hand and the ones created automatically through the online configurator. Once you reach the limit, the configurator keeps running without interruption and customer enquiries keep arriving. Quotes created above the monthly limit unlock automatically on the first day of the next month, or immediately when you move up a plan.'}
            </p>
          </div></Reveal>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[16px] sm:text-[17px]" style={{ fontWeight: 450 }}>
            <span>{sl ? 'Vse cene so brez DDV.' : 'All prices exclude VAT.'}</span>
            {(sl ? ['14 dni brezplačno', 'Brez kreditne kartice', 'Naročnino lahko kadarkoli prekličete'] : ['14 days free', 'No credit card', 'Cancel any time']).map(x => (
              <span key={x} className="inline-flex items-center gap-2"><Check className="w-[18px] h-[18px]" style={{ color: TICK }} />{x}</span>
            ))}
          </div>
        </section>
      </div>

      {/* ══ full comparison, in a light blue panel like the landing page bands ══ */}
      <section className={`${WRAP} pb-20 sm:pb-28`}>
        <div className="mx-auto max-w-[1480px] rounded-[32px] px-5 sm:px-10 lg:px-16 pt-16 pb-12 sm:pt-20 sm:pb-16"
          style={{ background: 'linear-gradient(180deg, #d6e6ff 0%, #e5eeff 22%, #f2f8ff 44%, #ffffff 70%)' }}>
          <Reveal className="text-center">
            <h2 className="mx-auto max-w-[22ch] text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">{sl ? 'Primerjajte pakete' : 'Compare the plans'}</h2>
            <p className="mx-auto mt-5 max-w-[46ch] text-[19px] leading-[1.55] sm:text-[20px]" style={{ fontWeight: 450 }}>{sl ? 'Poiščite paket, ki najbolje ustreza vašemu načinu poslovanja.' : 'Find the plan that best fits the way you work.'}</p>
          </Reveal>
          <Reveal className="mt-14 max-w-[1180px] mx-auto">
            <p className="sm:hidden mb-3 text-[13.5px] text-center" style={{ color: MUTED }}>{sl ? 'Tabelo povlecite v levo za vse pakete' : 'Swipe the table to see every plan'}</p>
            <div className="overflow-x-auto rounded-[24px] bg-white px-5 sm:px-8 pb-4" style={{ boxShadow: SHADOW }}>
              <table className="w-full min-w-[560px] sm:min-w-[640px] text-left">
                <thead>
                  <tr>
                    <th className="py-6 pr-4 w-[150px] sm:w-[40%] text-[15px] sm:text-[16px] font-medium" style={{ borderBottom: `1px solid ${HAIR}` }}>{sl ? 'Funkcionalnosti' : 'Features'}</th>
                    {plans.map((p, i) => (
                      <th key={p.name} className="py-6 px-4 text-center align-bottom" style={{ borderBottom: `1px solid ${HAIR}` }}>
                        <span className="block text-[20px] font-medium tracking-[-0.01em]">{p.name}</span>
                        <span className="block mt-1 text-[14.5px] font-normal tabular-nums" style={{ color: MUTED }}>{monthly(p)} € / {sl ? 'mesec' : 'month'}</span>
                        {i === 1 && <span className="mx-auto mt-2 block h-[3px] w-10 rounded-full" style={{ backgroundColor: '#7fb0ef' }} />}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([g, rows]) => (
                    <Fragment key={g}>
                      <tr>
                        <td colSpan={4} className="pt-9 pb-3 text-[12px] font-medium uppercase tracking-[0.12em]" style={{ color: MUTED }}>{g}</td>
                      </tr>
                      {rows.map(([label, v]) => (
                        <tr key={label} style={{ borderTop: `1px solid ${HAIR}` }}>
                          <td className="py-4 pr-4 text-[15px] sm:text-[17px]" style={{ fontWeight: 450 }}>{label}</td>
                          {[0, 1, 2].map(n => (
                            <td key={n} className="py-4 px-4 text-center text-[16px]" style={n === 1 ? { backgroundColor: 'rgba(238,244,253,0.7)' } : undefined}>
                              {Array.isArray(v)
                                ? v[n]
                                : n + 1 >= v
                                  ? <Check className="inline w-[18px] h-[18px]" style={{ color: TICK }} aria-label={sl ? 'Vključeno' : 'Included'} />
                                  : <Minus className="inline w-4 h-4" strokeWidth={2} style={{ color: 'rgba(4,24,24,0.26)' }} aria-label={sl ? 'Ni vključeno' : 'Not included'} />}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ══ what every plan includes: grey cards on white, like the steps on the landing page ══ */}
      <section className="bg-white">
        <div className={`${WRAP} pt-8 sm:pt-10 pb-24 sm:pb-28`}>
          <Reveal>
            <h2 className="text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">{sl ? 'Vsi paketi vključujejo' : 'Every plan includes'}</h2>
          </Reveal>
          <div className="mt-14 sm:mt-16 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {included.map(([Icon, title, text], i) => (
              <Reveal key={title} delay={i * 90} className="h-full">
                <div className="h-full rounded-[24px] p-8 sm:p-10 lg:p-8 flex flex-col" style={{ backgroundColor: GREY_BAND }}>
                  <span className="w-12 h-12 rounded-[14px] bg-white flex items-center justify-center" style={{ boxShadow: '0 1px 3px rgba(60,79,109,0.10)' }}>
                    <Icon className="w-[22px] h-[22px]" strokeWidth={1.7} style={{ color: INK }} />
                  </span>
                  <h3 className="mt-8 text-[22px] leading-7 sm:text-[24px] sm:leading-8 tracking-[-0.015em]">{title}</h3>
                  <p className="mt-3 text-[17px] leading-[1.6] sm:text-[18px]" style={{ fontWeight: 450 }}>{text}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-16 sm:mt-20 flex justify-center">
            <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
          </Reveal>
        </div>
      </section>

      {/* ══ questions about paying: same open-and-close as the landing page ══ */}
      <section style={{ borderTop: `1px solid ${HAIR}` }}>
        <div className={`${WRAP} py-24 sm:py-32 grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 max-w-[1400px]`}>
          <Reveal>
            <h2 className="text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">{sl ? 'Vprašanja o ceniku' : 'Pricing questions'}</h2>
            <p className="mt-5 text-[19px] leading-[1.55] sm:text-[20px] max-w-[30ch]" style={{ fontWeight: 450 }}>
              {sl ? <>Ne najdete odgovora? Pišite nam na <a href="mailto:info@tce.si" className="underline underline-offset-4">info@tce.si</a>.</> : <>Can't find an answer? Write to us at <a href="mailto:info@tce.si" className="underline underline-offset-4">info@tce.si</a>.</>}
            </p>
          </Reveal>
          <Reveal delay={80}>
            <div style={{ borderTop: `1px solid ${HAIR}` }}>
              {faq.map((x, i) => {
                const open = openFaq === i
                return (
                  <div key={x.q} style={{ borderBottom: `1px solid ${HAIR}` }}>
                    <button type="button" onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open}
                      className="w-full flex items-center justify-between gap-6 py-6 text-left">
                      <span className="text-[19px] sm:text-[20px] leading-7 tracking-[-0.01em]">{x.q}</span>
                      <Plus className="w-5 h-5 shrink-0 transition-transform duration-300" strokeWidth={1.6} style={{ transform: open ? 'rotate(45deg)' : 'none' }} />
                    </button>
                    <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }}>
                      <div className="overflow-hidden">
                        <p className="pb-6 pr-10 text-[17px] leading-[1.6] sm:text-[18px] max-w-[62ch]" style={{ fontWeight: 450 }}>{x.a}</p>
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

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
  const [billing, setBilling] = useState<'month' | 'year'>('month')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  useEffect(() => { window.scrollTo(0, 0) }, [])

  const plans = [
    { name: 'Starter', price: 79,
      who: sl ? 'Za manjše ponudnike oken, ki želijo avtomatizirati pripravo ponudb.' : 'For smaller window suppliers who want to automate their quotes.',
      items: sl
        ? ['1 uporabnik', 'Spletni konfigurator', 'Samodejna priprava ponudb', 'Upravljanje ponudb', 'Upravljanje strank', 'Ceniki in kalkulacije', 'Prilagoditev konfiguratorja']
        : ['1 user', 'Online configurator', 'Automatic quotes', 'Quote management', 'Customer management', 'Price lists and calculations', 'Configurator branding'] },
    { name: 'Professional', price: 159,
      who: sl ? 'Za podjetja, ki želijo digitalizirati celoten prodajni proces.' : 'For companies that want to digitise the whole sales process.',
      items: sl
        ? ['5 uporabnikov', 'Vse iz paketa Starter', 'Napredna prodajna analitika', 'Zgodovina sprememb ponudb', 'Upravljanje uporabnikov', 'Odstranitev oznake Fenestio']
        : ['5 users', 'Everything in Starter', 'Advanced sales analytics', 'Quote change history', 'User management', 'Remove the Fenestio label'] },
    { name: 'Business', price: 299,
      who: sl ? 'Za večja podjetja z več prodajnimi ekipami in zahtevnejšimi procesi.' : 'For larger companies with several sales teams and more complex processes.',
      items: sl
        ? ['15 uporabnikov', 'Vse iz paketa Professional', 'Napredna uporabniška dovoljenja', 'Napredna poročila', 'Izvoz podatkov', 'Prednostna podpora']
        : ['15 users', 'Everything in Professional', 'Advanced user permissions', 'Advanced reports', 'Data export', 'Priority support'] },
  ]

  // a number means "from this plan up" (1 Starter, 2 Professional, 3 Business); text is shown as is per plan
  const groups: [string, [string, number | [string, string, string]][]][] = [
    [sl ? 'Splošno' : 'General', [
      [sl ? 'Število uporabnikov' : 'Users', ['1', '5', '15']],
      [sl ? 'Število ponudb' : 'Quotes', sl ? ['Neomejeno', 'Neomejeno', 'Neomejeno'] : ['Unlimited', 'Unlimited', 'Unlimited']],
    ]],
    [sl ? 'Spletni konfigurator' : 'Online configurator', [
      [sl ? 'Konfiguracija izdelkov' : 'Product configuration', 1],
      [sl ? 'Prikaz informativnih cen' : 'Indicative prices', 1],
      [sl ? 'Samodejna priprava ponudb' : 'Automatic quotes', 1],
      [sl ? 'Prenos ponudbe v PDF' : 'Quote as PDF', 1],
      [sl ? 'Lasten logotip in barve' : 'Your own logo and colours', 1],
      [sl ? 'Odstranitev oznake Fenestio' : 'Remove the Fenestio label', 2],
    ]],
    [sl ? 'Ponudbe in stranke' : 'Quotes and customers', [
      [sl ? 'Ročna priprava ponudb' : 'Manual quotes', 1],
      [sl ? 'Urejanje ponudb' : 'Editing quotes', 1],
      [sl ? 'Spremljanje statusov' : 'Status tracking', 1],
      [sl ? 'Upravljanje strank' : 'Customer management', 1],
      [sl ? 'Zgodovina sprememb' : 'Change history', 2],
    ]],
    [sl ? 'Ceniki in kalkulacije' : 'Price lists and calculations', [
      [sl ? 'Upravljanje nabavnih cen' : 'Purchase prices', 1],
      [sl ? 'Prodajne marže' : 'Selling margins', 1],
      [sl ? 'Avtomatizirane kalkulacije' : 'Automated calculations', 1],
      [sl ? 'Popusti in doplačila' : 'Discounts and surcharges', 1],
    ]],
    [sl ? 'Analitika in poročila' : 'Analytics and reports', [
      [sl ? 'Osnovni pregled prodaje' : 'Sales overview', 1],
      [sl ? 'Napredna prodajna analitika' : 'Advanced sales analytics', 2],
      [sl ? 'Napredna poročila' : 'Advanced reports', 3],
      [sl ? 'Izvoz podatkov' : 'Data export', 3],
    ]],
    [sl ? 'Uporabniki in podpora' : 'Users and support', [
      [sl ? 'Uporabniška dovoljenja' : 'User permissions', 2],
      [sl ? 'Napredna uporabniška dovoljenja' : 'Advanced user permissions', 3],
      [sl ? 'Podpora po e-pošti' : 'Email support', 1],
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
      a: sl ? 'Pri letnem plačilu plačate deset mesecev, dva meseca pa dobite brezplačno.' : 'With yearly billing you pay for ten months and get two months free.' },
    { q: sl ? 'Ali lahko naročnino kadar koli prekličem?' : 'Can I cancel my subscription at any time?',
      a: sl ? 'Da. Naročnino lahko prekličete brez dolgoročne vezave in platformo uporabljate do izteka plačanega naročniškega obdobja.' : 'Yes. There is no long-term commitment: you can cancel and keep using the platform until the end of the paid period.' },
  ]

  const monthly = (p: number) => billing === 'year' ? Math.round(p * 10 / 12) : p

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
              {sl ? 'Vse, kar potrebujete za digitalizacijo prodaje oken. Preizkusite Fenestio 14 dni brezplačno.' : 'Everything you need to digitise your window sales. Try Fenestio free for 14 days.'}
            </p>
            <div className="mt-10 inline-flex p-1.5 rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.72)', boxShadow: 'inset 0 0 0 1px rgba(127,176,239,0.55)' }}>
              {([['month', sl ? 'Mesečno plačilo' : 'Monthly'], ['year', sl ? 'Letno plačilo' : 'Yearly']] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setBilling(k)}
                  className="h-11 px-4 sm:px-6 rounded-full text-[14px] sm:text-[16px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-2"
                  style={billing === k ? { backgroundColor: '#ffffff', color: INK, boxShadow: SHADOW } : { color: INK }}>
                  {label}
                  {k === 'year' && <span className="hidden sm:inline text-[12.5px] px-2.5 py-0.5 rounded-full" style={{ backgroundColor: '#e7f6ed', color: GREEN_TEXT }}>{sl ? '2 meseca brezplačno' : '2 months free'}</span>}
                </button>
              ))}
            </div>
            <p className="sm:hidden mt-3 text-[14px] font-medium" style={{ color: GREEN_TEXT }}>{sl ? 'Letno plačilo: 2 meseca brezplačno' : 'Yearly: 2 months free'}</p>
          </Reveal>
        </section>

        {/* ══ plans: light blue cards like the landing page panels, the recommended one ringed ══ */}
        <section className={`relative ${WRAP} pb-20 sm:pb-28`}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3 lg:gap-6 max-w-[1280px] mx-auto items-stretch">
            {plans.map((p, i) => {
              const top = i === 1
              const price = monthly(p.price)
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
                      {billing === 'year' ? (sl ? `Letno plačilo, ${price * 12} € na leto` : `Billed yearly, €${price * 12} a year`) : (sl ? 'Mesečno plačilo' : 'Billed monthly')}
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
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[16px] sm:text-[17px]" style={{ fontWeight: 450 }}>
            <span>{sl ? 'Vse cene so brez DDV.' : 'All prices exclude VAT.'}</span>
            {(sl ? ['14 dni brezplačno', 'Brez kreditne kartice', 'Brez dolgoročne vezave'] : ['14 days free', 'No credit card', 'No long-term commitment']).map(x => (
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
                        <span className="block mt-1 text-[14.5px] font-normal tabular-nums" style={{ color: MUTED }}>{monthly(p.price)} € / {sl ? 'mesec' : 'month'}</span>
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

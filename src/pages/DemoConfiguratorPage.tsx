import { useLayoutEffect, useEffect, useMemo } from 'react'
import { ConfiguratorCore } from './ConfiguratorPage'
import { vitreaDemoData } from '../lib/vitreaDemo'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, WRAP, LEAD, LEAD_STYLE, SHADOW, BlueWash, Reveal, PublicNav, PublicFooter, ClosingCall } from '../components/landing/PublicChrome'

/**
 * The configurator as a customer of a window supplier would meet it, for the made-up company
 * Vitrea d.o.o. Nothing is saved.
 *
 * It opens like the other public pages — the same navigation, the same blue canvas, a title and a
 * sentence — and the configurator itself stands under that in a screen of its own, the way the
 * screenshots on the landing page do. That way the demo reads as a part of the site showing the
 * product, not as having walked out of the site into somebody's configurator.
 */
export default function DemoConfiguratorPage() {
  const data = useMemo(() => vitreaDemoData(), [])
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useEffect(() => { document.title = 'Konfigurator oken · Vitrea d.o.o. (demo)' }, [])
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])

  return (
    <div className="fen-public fen-page-in min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />

      <div className="relative overflow-hidden -mt-16 sm:-mt-20 pt-16 sm:pt-20 bg-white">
        <BlueWash height={1100} />

        <section className="relative pt-14 sm:pt-20 pb-10 sm:pb-12">
          <div className={WRAP}>
            <Reveal>
              <h1 className="text-center text-[38px] leading-[1.08] sm:text-[58px] sm:leading-[1.06] lg:text-[70px] lg:leading-[1.04] tracking-[-0.03em]" style={{ color: INK }}>
                {sl ? <>Preizkusite konfigurator<br />tako kot vaša stranka</> : <>Try the configurator<br />the way your customer will</>}
              </h1>
              <p className={`mt-6 sm:mt-7 mx-auto max-w-[62ch] text-center ${LEAD}`} style={LEAD_STYLE}>
                {sl ? 'Spodaj je konfigurator izmišljenega podjetja Vitrea d.o.o. Sestavite okno, izberite izvedbo in poglejte, kaj stranka vidi in kakšno ponudbo prejme.'
                    : 'Below is the configurator of the made-up company Vitrea d.o.o. Build a window, choose how it opens and see what the customer sees and what offer they get.'}
              </p>
            </Reveal>
          </div>
        </section>

        {/* the configurator in a screen of its own, as the screenshots on the landing page are shown */}
        <div className={`relative ${WRAP} pb-20 sm:pb-28`}>
          <Reveal>
            {/* on a wide screen the frame stands still and the configurator scrolls inside it;
                on a phone that would be a scroll within a scroll, so there the page simply carries on */}
            <div className="rounded-[24px] bg-white overflow-hidden lg:h-[82vh] lg:max-h-[940px] lg:flex lg:flex-col" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center gap-2 px-5 py-3.5 shrink-0" style={{ borderBottom: '1px solid rgba(4,24,24,0.08)' }}>
                <span className="flex gap-1.5">
                  {['#ff5f57', '#febc2e', '#28c840'].map(c => <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c }} />)}
                </span>
                <span className="mx-auto rounded-full px-4 py-1 text-[12.5px] font-medium" style={{ backgroundColor: '#f4f5f7', color: 'rgba(4,24,24,0.62)' }}>
                  vitrea.si/konfigurator
                </span>
              </div>
              <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain">
                <ConfiguratorCore data={data} slug="vitrea-demo" demo hideHeader framed
                  notice="Demo: Vitrea d.o.o. je izmišljeno podjetje. Cene so izmišljene, ponudba ni pravno veljavna." />
              </div>
            </div>
          </Reveal>
        </div>
      </div>

      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}

import { useLayoutEffect, useEffect, useMemo, useRef } from 'react'
import { ConfiguratorCore } from './ConfiguratorPage'
import { vitreaDemoData } from '../lib/vitreaDemo'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, WRAP, LEAD, LEAD_STYLE, SHADOW, BlueWash, Cta, Reveal, PublicNav, PublicFooter, ClosingCall } from '../components/landing/PublicChrome'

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

  // The first touch of the demo brings the screen up under the navigation and leaves it there:
  // from then on the wheel stays inside the screen (the frame keeps the scroll to itself), so the
  // reader works the configurator instead of sliding the site past it.
  const frameRef = useRef<HTMLDivElement>(null)
  const settled = useRef(false)
  function settle() {
    if (settled.current || !frameRef.current) return
    settled.current = true
    const top = window.scrollY + frameRef.current.getBoundingClientRect().top - 72
    window.scrollTo({ top, behavior: 'smooth' })
  }

  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />

      <div className="relative overflow-hidden -mt-16 sm:-mt-20 pt-16 sm:pt-20 bg-white">
        <BlueWash height={1100} />

        <section className="relative pt-12 sm:pt-24 lg:pt-28 pb-16 sm:pb-20 lg:pb-24">
          <div className={WRAP}>
            <Reveal>
              <h1 className="text-center text-[31px] leading-[1.2] sm:text-[52px] sm:leading-[1.14] lg:text-[62px] lg:leading-[1.12] tracking-[-0.028em]" style={{ color: INK }}>
                {sl ? <>Preizkusite konfigurator<span className="hidden sm:inline"><br /></span><span className="sm:hidden"> </span>z vidika vaše stranke</>
                    : <>See the configurator<span className="hidden sm:inline"><br /></span><span className="sm:hidden"> </span>through your customer's eyes</>}
              </h1>
              <p className={`mt-7 sm:mt-8 mx-auto max-w-[58ch] text-center ${LEAD}`} style={LEAD_STYLE}>
                {sl ? 'Konfigurirajte okno po svojih željah, spoznajte uporabniško izkušnjo in preverite, kakšno informativno ponudbo prejme vaša stranka.'
                    : 'Configure a window as you like, see the experience for yourself and check what informative offer your customer receives.'}
              </p>
              <div className="mt-9 sm:mt-10 flex justify-center">
                <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
              </div>
            </Reveal>
          </div>
        </section>

        {/* the configurator in a screen of its own, as the screenshots on the landing page are shown */}
        <div className={`relative ${WRAP} pb-20 sm:pb-28`}>
          <Reveal>
            {/* on a wide screen the frame stands still and the configurator scrolls inside it;
                on a phone that would be a scroll within a scroll, so there the page simply carries on */}
            <div ref={frameRef} onPointerDown={settle} className="rounded-[24px] bg-white overflow-hidden lg:h-[82vh] lg:max-h-[940px] lg:flex lg:flex-col" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center gap-2 px-5 py-3.5 shrink-0" style={{ borderBottom: '1px solid rgba(4,24,24,0.08)' }}>
                <span className="flex gap-1.5">
                  {['#ff5f57', '#febc2e', '#28c840'].map(c => <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c }} />)}
                </span>
                <span className="mx-auto rounded-full px-4 py-1 text-[12.5px] font-medium" style={{ backgroundColor: '#f4f5f7', color: 'rgba(4,24,24,0.62)' }}>
                  demo.vitrea.si/konfigurator
                </span>
              </div>
              <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain">
                <ConfiguratorCore data={data} slug="vitrea-demo" demo framed />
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

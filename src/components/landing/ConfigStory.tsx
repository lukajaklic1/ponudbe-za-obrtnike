// Janez's story, told as you scroll past it: he lands on the supplier's website, opens the
// configurator, builds his window and gets the offer. The stage is pinned while the page moves
// behind it, so each scene drives up and out and the next one comes up from below — the surfaces
// are the same ones the app draws, not pictures of them.
import { useEffect, useRef, useState } from 'react'
import { Check, Download, MousePointer2 } from 'lucide-react'
import ConfigWide from './ConfigWide'
import WindowDrawing from '../WindowDrawing'

const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const FAINT = 'rgba(4,24,24,0.34)'
const HAIR = 'rgba(4,24,24,0.10)'
const SOFT = '#f4f3f0'
const GREEN = '#81de60'
const DEEP_GREEN = '#267a47'
const SHADOW = '0 40px 120px -30px rgba(60,79,109,0.30), 0 8px 24px rgba(60,79,109,0.08)'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const BEATS = {
  sl: ['Janez pride na vašo spletno stran', 'Odpre konfigurator in izbere okno', 'Vpiše mere in izbere barvo', 'Takoj dobi informativno ponudbo'],
  en: ['Janez lands on your website', 'He opens the configurator and picks a window', 'He enters the sizes and picks a colour', 'He gets the informative offer at once'],
}

export default function ConfigStory({ lang }: { lang: 'sl' | 'en' }) {
  const sl = lang === 'sl'
  const wrap = useRef<HTMLDivElement | null>(null)
  const [at, setAt] = useState(0)

  // how far through the section we are decides which scene is on the stage
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const on = () => {
      const r = el.getBoundingClientRect()
      const run = r.height - window.innerHeight
      const p = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0
      setAt(Math.min(3, Math.floor(p * 4.0)))
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [])

  /** the scenes are stacked in one cell: the one before has driven up, the one after waits below */
  const Scene = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <div style={{
      gridArea: '1 / 1',
      opacity: n === at ? 1 : 0,
      transform: n === at ? 'none' : `translateY(${n < at ? -70 : 70}px) scale(${n < at ? 0.97 : 0.98})`,
      transition: `opacity 620ms ${EASE}, transform 820ms ${EASE}`,
      pointerEvents: 'none',
    }} aria-hidden={n !== at}>{children}</div>
  )

  return (
    <div ref={wrap} className="relative" style={{ height: '340vh' }}>
      <div className="sticky top-24 overflow-hidden" style={{ height: 'calc(100vh - 7rem)' }}>
        <div className="h-full flex flex-col justify-center">

          <div className="grid">
            {/* 1 · the supplier's own website, with the button that starts it */}
            <Scene n={0}>
              <div className="overflow-hidden">
                <div className="mx-auto" style={{ width: 'min(1680px, 124vw)' }}>
                  <div className="rounded-[28px] bg-white overflow-hidden" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
                    <div className="flex items-center justify-between gap-6 px-8 py-5" style={{ borderBottom: `1px solid ${HAIR}` }}>
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg" style={{ backgroundColor: SOFT, border: `1px solid ${HAIR}` }} />
                        <span className="text-[15px] font-medium">Okna Novak d.o.o.</span>
                      </div>
                      <div className="hidden sm:flex items-center gap-7 text-[13px]" style={{ color: MUTED }}>
                        {(sl ? ['Okna', 'Vrata', 'Senčila', 'O nas', 'Kontakt'] : ['Windows', 'Doors', 'Shading', 'About', 'Contact']).map(x => <span key={x}>{x}</span>)}
                      </div>
                    </div>
                    <div className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-10 items-center px-10 py-12 sm:py-16">
                      <div>
                        <h4 className="text-[28px] sm:text-[38px] leading-[1.1] tracking-[-0.025em] max-w-[18ch]">
                          {sl ? 'PVC in aluminijasta okna po meri' : 'PVC and aluminium windows made to measure'}
                        </h4>
                        <p className="mt-5 text-[15px] sm:text-[16px] max-w-[52ch]" style={{ color: MUTED }}>
                          {sl ? 'Izdelujemo in vgrajujemo okna na Gorenjskem že od leta 1998.' : 'We have been making and fitting windows since 1998.'}
                        </p>
                        <span className="relative mt-8 inline-flex h-12 items-center px-6 rounded-lg text-[15px] font-medium" style={{ backgroundColor: GREEN, color: INK }}>
                          {sl ? 'Konfigurirajte svoje okno' : 'Configure your window'}
                          <MousePointer2 className="absolute -right-5 -bottom-5 w-6 h-6" style={{ color: INK, fill: '#ffffff' }} strokeWidth={1.4} />
                        </span>
                      </div>
                      <div className="hidden lg:flex w-[320px] justify-center">
                        <WindowDrawing template="double" width={1800} height={1400} size={240} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Scene>

            {/* 2 · the configurator, on its first question */}
            <Scene n={1}><ConfigWide lang={lang} step="product" still /></Scene>

            {/* 3 · the window built, the price following */}
            <Scene n={2}><ConfigWide lang={lang} step="colour" still /></Scene>

            {/* 4 · the offer, in Janez's hands */}
            <Scene n={3}>
              <div className="overflow-hidden">
                <div className="mx-auto" style={{ width: 'min(1180px, 112vw)' }}>
                  <div className="rounded-[28px] bg-white overflow-hidden" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
                    <div className="flex items-start justify-between gap-6 px-10 pt-9 pb-6" style={{ borderBottom: `1px solid ${HAIR}` }}>
                      <div>
                        <p className="text-[17px] font-medium">Okna Novak d.o.o.</p>
                        <p className="text-[12.5px] mt-1" style={{ color: MUTED }}>Celovška cesta 120, 1000 Ljubljana · SI12345678</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[12.5px]" style={{ color: MUTED }}>{sl ? 'Informativna ponudba' : 'Informative offer'}</p>
                        <p className="text-[17px] font-medium tabular-nums">P-2026-0031</p>
                      </div>
                    </div>

                    <div className="px-10 py-7 grid sm:grid-cols-[auto_minmax(0,1fr)] gap-8 items-center">
                      <div className="w-[150px] flex justify-center">
                        <WindowDrawing template="double" width={1800} height={1400} size={132} frameColor="#3b3f44" showDims />
                      </div>
                      <div className="text-[13.5px]">
                        {([[sl ? 'Stranka' : 'Customer', 'Janez Kovač'],
                           [sl ? 'Pozicija 1' : 'Position 1', sl ? 'Okno 1800 × 1400 mm' : 'Window 1800 × 1400 mm'],
                           [sl ? 'Krili' : 'Sashes', sl ? 'Odpiranje in kip / odpiranje' : 'Tilt & turn / turn'],
                           [sl ? 'Barva' : 'Colour', sl ? 'Antracit zunaj / bela znotraj' : 'Anthracite out / white in']] as const).map(([k, v]) => (
                          <div key={k} className="flex items-baseline justify-between gap-6 py-1.5" style={{ borderBottom: `1px solid ${HAIR}` }}>
                            <span style={{ color: MUTED }}>{k}</span><span className="font-medium text-right">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="px-10 pb-9 flex flex-wrap items-center justify-between gap-5">
                      <span className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-[13px] font-medium"
                        style={{ backgroundColor: '#e7f6ed', color: DEEP_GREEN }}>
                        <Check className="w-4 h-4" strokeWidth={2.4} />{sl ? 'Poslano Janezu' : 'Sent to Janez'}
                      </span>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-[12px]" style={{ color: MUTED }}>{sl ? 'Skupaj brez DDV' : 'Total excl. VAT'}</p>
                          <p className="text-[28px] font-medium tabular-nums tracking-[-0.02em] leading-tight">615,16 €</p>
                        </div>
                        <span className="inline-flex h-11 items-center gap-2 px-5 rounded-lg text-[14px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
                          <Download className="w-4 h-4" strokeWidth={1.8} />{sl ? 'Prenesite ponudbo' : 'Download the offer'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Scene>
          </div>

          {/* where the story has got to */}
          <div className="mt-10 sm:mt-12 px-6">
            <div className="mx-auto max-w-[1180px] grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-5">
              {BEATS[lang].map((b, i) => (
                <div key={b}>
                  <span className="block h-[3px] rounded-full" style={{ backgroundColor: i <= at ? INK : 'rgba(4,24,24,0.14)', transition: 'background-color 500ms' }} />
                  <p className="mt-3 text-[13.5px] leading-[1.45]" style={{ color: i === at ? INK : FAINT, transition: 'color 500ms' }}>{b}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

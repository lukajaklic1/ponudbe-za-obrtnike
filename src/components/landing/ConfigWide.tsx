// The configurator as one wide surface, drawn rather than captured so it stays sharp and stays
// editable. It is meant to be shown full-bleed: wider than the screen, cropped at both edges, so it
// reads as a working page that carries on past the window rather than a picture pasted on the page.
import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import WindowDrawing from '../WindowDrawing'

const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const FAINT = 'rgba(4,24,24,0.34)'
const HAIR = 'rgba(4,24,24,0.10)'
const SOFT = '#f4f3f0'
const DEEP_GREEN = '#267a47'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const STEPS = {
  sl: ['Izdelek', 'Število kril', 'Mere', 'Profil', 'Barva okvirja', 'Steklo', 'Odpiranje', 'Kljuke', 'Police', 'Senčila'],
  en: ['Product', 'Sashes', 'Sizes', 'Profile', 'Frame colour', 'Glass', 'Opening', 'Handles', 'Sills', 'Shading'],
}
const COLOURS = [
  { sl: 'Bela', en: 'White', hex: '#fbfbfa' },
  { sl: 'Antracit', en: 'Anthracite', hex: '#3b3f44' },
  { sl: 'Zlati hrast', en: 'Golden oak', hex: '#8a5a2b' },
  { sl: 'Siva', en: 'Grey', hex: '#8d9499' },
]

export default function ConfigWide({ lang, step = 'colour', still = false }: { lang: 'sl' | 'en'; step?: 'product' | 'colour'; still?: boolean }) {
  const sl = lang === 'sl'
  const atProduct = step === 'product'
  const box = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  // it comes in from the right as it reaches the screen, once
  useEffect(() => {
    const el = box.current
    if (!el) return
    if (still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [still])

  return (
    <div className="overflow-hidden">
      <div ref={box} className="mx-auto" style={{ width: 'min(1680px, 124vw)' }}>
        <div className="rounded-[28px] bg-white overflow-hidden"
          style={{
            border: `1px solid ${HAIR}`,
            boxShadow: '0 40px 120px -30px rgba(60,79,109,0.30), 0 8px 24px rgba(60,79,109,0.08)',
            color: INK,
            opacity: shown ? 1 : 0,
            transform: shown ? 'none' : 'translateX(72px) scale(0.985)',
            transition: `opacity 900ms ${EASE}, transform 1100ms ${EASE}`,
          }}>

          {/* the supplier's own header, the way the configurator carries it */}
          <div className="flex items-center justify-between gap-6 px-8 py-5" style={{ borderBottom: `1px solid ${HAIR}` }}>
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg" style={{ backgroundColor: SOFT, border: `1px solid ${HAIR}` }} />
              <span className="text-[15px] font-medium">Okna Novak d.o.o.</span>
            </div>
            <div className="hidden sm:flex items-center gap-7 text-[13px]" style={{ color: MUTED }}>
              <span>041 555 XXX</span><span>info@okna-novak.si</span>
            </div>
          </div>

          <div className="grid grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,1fr)_300px]">
            {/* the steps, with the one that is open marked */}
            <div className="py-7 px-6" style={{ borderRight: `1px solid ${HAIR}`, backgroundColor: '#fcfdfe' }}>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] mb-4" style={{ color: FAINT }}>
                {sl ? 'Koraki' : 'Steps'}
              </p>
              <ol className="space-y-[11px]">
                {STEPS[lang].map((s, i) => {
                  const here = atProduct ? 0 : 4
                  const done = i < here, open = i === here
                  return (
                    <li key={s} className="flex items-center gap-3 text-[13.5px]"
                      style={{ color: open ? INK : done ? MUTED : FAINT, fontWeight: open ? 500 : 400 }}>
                      <span className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: done ? '#e7f6ed' : open ? INK : 'transparent', border: done || open ? 'none' : `1px solid ${HAIR}` }}>
                        {done
                          ? <Check className="w-3 h-3" strokeWidth={3} style={{ color: DEEP_GREEN }} />
                          : <span className="text-[10px]" style={{ color: open ? '#ffffff' : FAINT }}>{i + 1}</span>}
                      </span>
                      {s}
                    </li>
                  )
                })}
                <li className="text-[13.5px] pl-[30px]" style={{ color: FAINT }}>{sl ? '… in še 5' : '… and 5 more'}</li>
              </ol>
            </div>

            {/* the step that is open */}
            <div className="py-7 px-8">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-[20px] sm:text-[22px] tracking-[-0.015em]">
                  {atProduct ? (sl ? 'Kaj želite kupiti?' : 'What would you like to buy?')
                             : (sl ? 'Kakšne barve naj bo okvir zunaj?' : 'What colour should the frame be outside?')}
                </h3>
                <span className="text-[12px] whitespace-nowrap" style={{ color: MUTED }}>
                  {sl ? `Korak ${atProduct ? 1 : 5} od 15` : `Step ${atProduct ? 1 : 5} of 15`}
                </span>
              </div>

              {atProduct ? (
                <div className="mt-6 grid grid-cols-3 gap-4">
                  {([['double', 1500, 1200, 'Okna', 'Windows'], ['door', 900, 2100, 'Balkonska vrata', 'Balcony doors'], ['fixed', 780, 1180, 'Strešna okna', 'Roof windows']] as const).map(([tpl, w, h, s, e], i) => (
                    <div key={tpl} className="relative rounded-xl py-6 px-3 flex flex-col items-center gap-3 justify-center"
                      style={{ border: `1px solid ${i === 0 ? INK : HAIR}`, boxShadow: i === 0 ? `inset 0 0 0 1px ${INK}` : undefined, backgroundColor: i === 0 ? 'rgba(4,24,24,0.035)' : '#ffffff' }}>
                      {i === 0 && (
                        <span className="absolute top-3 right-3 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
                          <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
                        </span>
                      )}
                      <WindowDrawing template={tpl} width={w} height={h} size={104} plain />
                      <span className="text-[13.5px] font-medium">{sl ? s : e}</span>
                    </div>
                  ))}
                </div>
              ) : (
              <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-8 items-start">
                <div className="grid grid-cols-2 gap-3">
                  {COLOURS.map((c, i) => (
                    <div key={c.hex} className="relative rounded-xl p-3.5 flex items-center gap-3"
                      style={{
                        border: `1px solid ${i === 1 ? INK : HAIR}`,
                        boxShadow: i === 1 ? `inset 0 0 0 1px ${INK}` : undefined,
                        backgroundColor: i === 1 ? 'rgba(4,24,24,0.035)' : '#ffffff',
                      }}>
                      {i === 1 && (
                        <span className="absolute top-2.5 right-2.5 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
                          <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
                        </span>
                      )}
                      <span className="w-9 h-9 rounded-lg shrink-0" style={{ backgroundColor: c.hex, border: `1px solid ${HAIR}` }} />
                      <span className="text-[13.5px] font-medium">{sl ? c.sl : c.en}</span>
                    </div>
                  ))}
                </div>
                <div className="w-[220px] flex items-center justify-center pt-1">
                  <WindowDrawing template="double" width={1800} height={1400} size={200} frameColor="#3b3f44" showDims />
                </div>
              </div>
              )}
            </div>

            {/* the price, following along on the right */}
            <div className="hidden lg:block py-7 px-7" style={{ borderLeft: `1px solid ${HAIR}`, backgroundColor: '#fcfdfe' }}>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: FAINT }}>
                {sl ? 'Pozicija 1' : 'Position 1'}
              </p>
              <div className="mt-5 space-y-2.5 text-[13px]">
                {(atProduct
                  ? [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window']] as const
                  : [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window'],
                     [sl ? 'Krila' : 'Sashes', sl ? 'Dvokrilno' : 'Double'],
                     [sl ? 'Mere' : 'Size', '1800 × 1400 mm'],
                     [sl ? 'Profil' : 'Profile', 'PVC 82 mm'],
                     [sl ? 'Barva' : 'Colour', sl ? 'Antracit' : 'Anthracite']] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4">
                    <span style={{ color: MUTED }}>{k}</span><span className="font-medium text-right">{v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-5" style={{ borderTop: `1px solid ${HAIR}` }}>
                <p className="text-[11px]" style={{ color: MUTED }}>{sl ? 'Cena pozicije' : 'Position price'}</p>
                <p className="text-[26px] font-medium tabular-nums tracking-[-0.02em] leading-tight mt-1">{atProduct ? '—' : '615,16 €'}</p>
                <span className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg text-[14px] font-medium"
                  style={{ backgroundColor: INK, color: '#ffffff' }}>
                  {sl ? 'Naprej' : 'Next'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

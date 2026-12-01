// Janez's way through, playing itself inside one surface.
//
// Built after watching the reference frame by frame, where "smooth" turns out to mean four things:
// the surface never moves or changes size once it has arrived, only its contents change; the
// contents cross-fade a few pieces at a time rather than the whole picture at once; scale does the
// transition, not position, so nothing slides about; and the holds are long — four seconds still,
// about a second moving. The surface itself comes onto the page once, from below.
import { useEffect, useRef, useState } from 'react'
import { Check, Download, MousePointer2 } from 'lucide-react'
import WindowDrawing from '../WindowDrawing'

const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const FAINT = 'rgba(4,24,24,0.34)'
const HAIR = 'rgba(4,24,24,0.10)'
const SOFT = '#f4f3f0'
const GREEN = '#81de60'
const DEEP_GREEN = '#267a47'
const SHADOW = '0 50px 130px -34px rgba(60,79,109,0.32), 0 10px 28px rgba(60,79,109,0.08)'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const HOLD = 4600

const BEATS = {
  sl: ['Janez pride na vašo spletno stran', 'Odpre konfigurator in izbere okno', 'Vpiše mere in izbere barvo', 'Pusti svoje podatke', 'Prenese informativno ponudbo'],
  en: ['Janez lands on your website', 'He opens the configurator and picks a window', 'He enters the sizes and picks a colour', 'He leaves his details', 'He downloads the informative offer'],
}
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

export default function ConfigStory({ lang }: { lang: 'sl' | 'en' }) {
  const sl = lang === 'sl'
  const wrap = useRef<HTMLDivElement | null>(null)
  const [at, setAt] = useState(0)
  const [live, setLive] = useState(false)
  const [here, setHere] = useState(false)
  const [held, setHeld] = useState(false)
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // it arrives once, and it only plays while someone can see it
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    if (still) { setHere(true); setLive(true); return }
    const io = new IntersectionObserver(([e]) => {
      setLive(e.isIntersecting)
      if (e.isIntersecting) setHere(true)
    }, { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [still])

  useEffect(() => {
    if (!live || held || still) return
    const id = setInterval(() => setAt(i => (i + 1) % 5), HOLD)
    return () => clearInterval(id)
  }, [live, held, still])

  /** the pieces inside the surface change, the surface does not: a cross-fade with a touch of scale */
  const Layer = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <div style={{
      gridArea: '1 / 1',
      opacity: n === at ? 1 : 0,
      transform: n === at ? 'none' : `scale(${n < at ? 1.03 : 0.985})`,
      transition: `opacity 760ms ${EASE}, transform 1000ms ${EASE}`,
      pointerEvents: 'none',
    }} aria-hidden={n !== at}>{children}</div>
  )

  const rail = (openAt: number) => (
    <div className="hidden lg:block py-7 px-6 h-full" style={{ borderRight: `1px solid ${HAIR}`, backgroundColor: '#fcfdfe' }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] mb-4" style={{ color: FAINT }}>{sl ? 'Koraki' : 'Steps'}</p>
      <ol className="space-y-[11px]">
        {STEPS[lang].map((s, i) => {
          const done = i < openAt, open = i === openAt
          return (
            <li key={s} className="flex items-center gap-3 text-[13.5px]"
              style={{ color: open ? INK : done ? MUTED : FAINT, fontWeight: open ? 500 : 400 }}>
              <span className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: done ? '#e7f6ed' : open ? INK : 'transparent', border: done || open ? 'none' : `1px solid ${HAIR}` }}>
                {done ? <Check className="w-3 h-3" strokeWidth={3} style={{ color: DEEP_GREEN }} />
                      : <span className="text-[10px]" style={{ color: open ? '#ffffff' : FAINT }}>{i + 1}</span>}
              </span>
              {s}
            </li>
          )
        })}
      </ol>
    </div>
  )

  const price = (shown: boolean) => (
    <div className="hidden lg:block py-7 px-7 h-full" style={{ borderLeft: `1px solid ${HAIR}`, backgroundColor: '#fcfdfe' }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: FAINT }}>{sl ? 'Pozicija 1' : 'Position 1'}</p>
      <div className="mt-5 space-y-2.5 text-[13px]">
        {(shown
          ? [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window'], [sl ? 'Krila' : 'Sashes', sl ? 'Dvokrilno' : 'Double'],
             [sl ? 'Mere' : 'Size', '1800 × 1400 mm'], [sl ? 'Barva' : 'Colour', sl ? 'Antracit' : 'Anthracite']] as const
          : [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window']] as const
        ).map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <span style={{ color: MUTED }}>{k}</span><span className="font-medium text-right">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-6 pt-5" style={{ borderTop: `1px solid ${HAIR}` }}>
        <p className="text-[11px]" style={{ color: MUTED }}>{sl ? 'Cena pozicije' : 'Position price'}</p>
        <p className="text-[26px] font-medium tabular-nums tracking-[-0.02em] leading-tight mt-1">{shown ? '615,16 €' : '—'}</p>
        <span className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg text-[14px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
          {sl ? 'Naprej' : 'Next'}
        </span>
      </div>
    </div>
  )

  return (
    <div ref={wrap} className="overflow-hidden">
      <div className="mx-auto" style={{ width: 'min(1570px, 84vw)' }}>
        {/* the surface arrives once and then holds its place: nothing after this moves it */}
        <div className="rounded-[28px] bg-white overflow-hidden"
          style={{
            border: `1px solid ${HAIR}`, boxShadow: SHADOW, color: INK, aspectRatio: '2.25 / 1',
            opacity: here ? 1 : 0,
            transform: here ? 'none' : 'translateY(56px) scale(0.985)',
            transition: `opacity 1000ms ${EASE}, transform 1200ms ${EASE}`,
          }}>

          {/* the supplier's own bar, the one constant through the whole story */}
          <div className="flex items-center justify-between gap-6 px-8 h-[68px] shrink-0" style={{ borderBottom: `1px solid ${HAIR}` }}>
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg" style={{ backgroundColor: SOFT, border: `1px solid ${HAIR}` }} />
              <span className="text-[15px] font-medium">Okna Novak d.o.o.</span>
            </div>
            <div className="hidden sm:flex items-center gap-7 text-[13px]" style={{ color: MUTED }}>
              <span style={{ opacity: at === 0 ? 1 : 0.35, transition: 'opacity 700ms' }}>{sl ? 'Okna' : 'Windows'}</span>
              <span style={{ opacity: at === 0 ? 1 : 0.35, transition: 'opacity 700ms' }}>{sl ? 'Senčila' : 'Shading'}</span>
              <span>041 555 123</span>
            </div>
          </div>

          <div className="grid h-[calc(100%-68px)]">
            {/* 1 · the website, and the button that starts it */}
            <Layer n={0}>
              <div className="h-full grid lg:grid-cols-[minmax(0,1fr)_auto] gap-10 items-center px-10 sm:px-14">
                <div>
                  <h4 className="text-[30px] sm:text-[40px] leading-[1.08] tracking-[-0.025em] max-w-[16ch]">
                    {sl ? 'PVC in aluminijasta okna po meri' : 'PVC and aluminium windows made to measure'}
                  </h4>
                  <p className="mt-5 text-[15px] sm:text-[16px] max-w-[48ch]" style={{ color: MUTED }}>
                    {sl ? 'Izdelujemo in vgrajujemo okna na Gorenjskem že od leta 1998.' : 'We have been making and fitting windows since 1998.'}
                  </p>
                  <span className="relative mt-8 inline-flex h-12 items-center px-6 rounded-lg text-[15px] font-medium" style={{ backgroundColor: GREEN, color: INK }}>
                    {sl ? 'Pridobite ponudbo' : 'Get your offer'}
                    <MousePointer2 className="absolute -right-5 -bottom-5 w-6 h-6" style={{ color: INK, fill: '#ffffff' }} strokeWidth={1.4} />
                  </span>
                </div>
                <div className="hidden lg:flex w-[300px] justify-center">
                  <WindowDrawing template="double" width={1800} height={1400} size={230} />
                </div>
              </div>
            </Layer>

            {/* 2 · the configurator, on its first question */}
            <Layer n={1}>
              <div className="h-full grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(0)}
                <div className="py-7 px-8">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-[20px] sm:text-[22px] tracking-[-0.015em]">{sl ? 'Kaj želite kupiti?' : 'What would you like to buy?'}</h3>
                    <span className="text-[12px] whitespace-nowrap" style={{ color: MUTED }}>{sl ? 'Korak 1 od 15' : 'Step 1 of 15'}</span>
                  </div>
                  <div className="mt-6 grid grid-cols-3 gap-4">
                    {([['double', 1500, 1200, 'Okna', 'Windows'], ['door', 900, 2100, 'Balkonska vrata', 'Balcony doors'], ['fixed', 780, 1180, 'Strešna okna', 'Roof windows']] as const).map(([tpl, w, h, s, e], i) => (
                      <div key={tpl} className="relative rounded-xl py-6 px-3 flex flex-col items-center gap-3 justify-center"
                        style={{ border: `1px solid ${i === 0 ? INK : HAIR}`, boxShadow: i === 0 ? `inset 0 0 0 1px ${INK}` : undefined, backgroundColor: i === 0 ? 'rgba(4,24,24,0.035)' : '#ffffff' }}>
                        {i === 0 && (
                          <span className="absolute top-3 right-3 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
                            <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
                          </span>
                        )}
                        <WindowDrawing template={tpl} width={w} height={h} size={96} plain />
                        <span className="text-[13.5px] font-medium">{sl ? s : e}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {price(false)}
              </div>
            </Layer>

            {/* 3 · the window built, the price following */}
            <Layer n={2}>
              <div className="h-full grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(4)}
                <div className="py-7 px-8">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-[20px] sm:text-[22px] tracking-[-0.015em]">{sl ? 'Kakšne barve naj bo okvir zunaj?' : 'What colour should the frame be outside?'}</h3>
                    <span className="text-[12px] whitespace-nowrap" style={{ color: MUTED }}>{sl ? 'Korak 5 od 15' : 'Step 5 of 15'}</span>
                  </div>
                  <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-8 items-start">
                    <div className="grid grid-cols-2 gap-3">
                      {COLOURS.map((c, i) => (
                        <div key={c.hex} className="relative rounded-xl p-3.5 flex items-center gap-3"
                          style={{ border: `1px solid ${i === 1 ? INK : HAIR}`, boxShadow: i === 1 ? `inset 0 0 0 1px ${INK}` : undefined, backgroundColor: i === 1 ? 'rgba(4,24,24,0.035)' : '#ffffff' }}>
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
                    <div className="w-[200px] flex items-center justify-center">
                      <WindowDrawing template="double" width={1800} height={1400} size={178} frameColor="#3b3f44" showDims />
                    </div>
                  </div>
                </div>
                {price(true)}
              </div>
            </Layer>

            {/* 4 · the details he leaves */}
            <Layer n={3}>
              <div className="h-full grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(10)}
                <div className="py-7 px-8">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-[20px] sm:text-[22px] tracking-[-0.015em]">{sl ? 'Kam naj pošljemo ponudbo?' : 'Where should the offer go?'}</h3>
                    <span className="text-[12px] whitespace-nowrap" style={{ color: MUTED }}>{sl ? 'Korak 15 od 15' : 'Step 15 of 15'}</span>
                  </div>
                  <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-4">
                    {([[sl ? 'Ime in priimek' : 'Name', 'Janez Kovač'],
                       [sl ? 'E-pošta' : 'E-mail', 'janez.kovac@gmail.com'],
                       [sl ? 'Telefon' : 'Phone', '041 234 567'],
                       [sl ? 'Kraj vgradnje' : 'Where it goes', 'Kranj']] as const).map(([k, v], i) => (
                      <div key={k}>
                        <p className="text-[12px] mb-1.5" style={{ color: MUTED }}>{k}</p>
                        <div className="h-11 rounded-lg flex items-center px-3.5 text-[14px]"
                          style={{ border: `1px solid ${i === 1 ? INK : HAIR}`, boxShadow: i === 1 ? `inset 0 0 0 1px ${INK}` : undefined }}>
                          <span className="font-medium">{v}</span>
                          {i === 1 && <span className="ml-[2px] w-[1.5px] h-[17px]" style={{ backgroundColor: INK, animation: 'fen-caret 1s steps(1, end) infinite' }} />}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-7 flex items-center gap-3">
                    <span className="relative inline-flex h-11 items-center gap-2 px-5 rounded-lg text-[14px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
                      <Download className="w-4 h-4" strokeWidth={1.8} />{sl ? 'Prenesite ponudbo' : 'Download the offer'}
                      <MousePointer2 className="absolute -right-4 -bottom-4 w-5 h-5" style={{ color: INK, fill: '#ffffff' }} strokeWidth={1.4} />
                    </span>
                    <span className="text-[12.5px]" style={{ color: MUTED }}>{sl ? 'Ponudbo prejmete tudi po e-pošti.' : 'The offer also comes by e-mail.'}</span>
                  </div>
                </div>
                {price(true)}
              </div>
            </Layer>

            {/* 5 · the offer, in Janez's hands */}
            <Layer n={4}>
              <div className="h-full px-10 sm:px-14 py-8 flex flex-col justify-center">
                <div className="flex items-start justify-between gap-6 pb-5" style={{ borderBottom: `1px solid ${HAIR}` }}>
                  <div>
                    <p className="text-[12.5px]" style={{ color: MUTED }}>{sl ? 'Informativna ponudba' : 'Informative offer'}</p>
                    <p className="text-[20px] font-medium tabular-nums mt-0.5">P-2026-0031</p>
                  </div>
                  <span className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-[13px] font-medium" style={{ backgroundColor: '#e7f6ed', color: DEEP_GREEN }}>
                    <Check className="w-4 h-4" strokeWidth={2.4} />{sl ? 'Poslano Janezu' : 'Sent to Janez'}
                  </span>
                </div>
                <div className="py-6 grid sm:grid-cols-[auto_minmax(0,1fr)] gap-10 items-center">
                  <div className="w-[160px] flex justify-center">
                    <WindowDrawing template="double" width={1800} height={1400} size={140} frameColor="#3b3f44" showDims />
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
                <div className="flex flex-wrap items-center justify-end gap-6">
                  <div className="text-right">
                    <p className="text-[12px]" style={{ color: MUTED }}>{sl ? 'Skupaj brez DDV' : 'Total excl. VAT'}</p>
                    <p className="text-[28px] font-medium tabular-nums tracking-[-0.02em] leading-tight">615,16 €</p>
                  </div>
                  <span className="inline-flex h-11 items-center gap-2 px-5 rounded-lg text-[14px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
                    <Download className="w-4 h-4" strokeWidth={1.8} />{sl ? 'Prenesite ponudbo' : 'Download the offer'}
                  </span>
                </div>
              </div>
            </Layer>
          </div>
        </div>

        {/* where the story has got to, and a way to take it somewhere else */}
        <div className="mt-12 sm:mt-14 grid grid-cols-2 sm:grid-cols-5 gap-x-7 gap-y-5">
          {BEATS[lang].map((b, i) => (
            <button key={b} type="button" className="text-left" onClick={() => { setHeld(true); setAt(i) }}>
              <span className="block h-[3px] rounded-full" style={{ backgroundColor: i <= at ? INK : 'rgba(4,24,24,0.14)', transition: 'background-color 600ms' }} />
              <p className="mt-3 text-[13.5px] leading-[1.45]" style={{ color: i === at ? INK : FAINT, transition: 'color 600ms' }}>{b}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

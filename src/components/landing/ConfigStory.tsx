// Janez's way through, playing itself inside one surface — and he does the clicking.
//
// Built after watching the reference frame by frame, where "smooth" turns out to mean: the surface
// never moves or changes size once it has arrived, the contents cross-fade a few pieces at a time,
// scale does the transition rather than position, and the holds are long. The pointer works the
// same way as the one in the hero: one clock decides which scene is on, where the hand is and when
// it presses, and the hand is placed from the page itself so it lands on the real thing.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Download, ChevronLeft, ChevronRight, ChevronDown, Menu, Phone } from 'lucide-react'
import WindowDrawing from '../WindowDrawing'
import SpecDrawing from '../SpecDrawing'
import { makeSpec } from '../../lib/costing'

const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const FAINT = 'rgba(4,24,24,0.34)'
const HAIR = 'rgba(4,24,24,0.10)'
const SOFT = '#f4f3f0'
const DEEP_GREEN = '#267a47'
const SHADOW = '0 6px 18px rgba(60,79,109,0.05)'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

type Target = 'cta' | 'pick' | 'size' | 'next' | 'mail' | 'dl'
interface Beat { at: number; target: Target; click?: boolean }
interface Scene { dur: number; beats: Beat[] }

const SCENES: Scene[] = [
  { dur: 2600, beats: [{ at: 600, target: 'cta' }, { at: 2100, target: 'cta', click: true }] },
  { dur: 4200, beats: [{ at: 450, target: 'pick' }, { at: 1500, target: 'pick', click: true }, { at: 2600, target: 'next' }, { at: 3700, target: 'next', click: true }] },
  { dur: 5000, beats: [{ at: 400, target: 'size' }, { at: 1100, target: 'size', click: true }, { at: 3400, target: 'next' }, { at: 4500, target: 'next', click: true }] },
  { dur: 4200, beats: [{ at: 450, target: 'pick' }, { at: 1500, target: 'pick', click: true }, { at: 2600, target: 'next' }, { at: 3700, target: 'next', click: true }] },
  { dur: 4800, beats: [{ at: 450, target: 'mail' }, { at: 1400, target: 'mail', click: true }, { at: 3100, target: 'dl' }, { at: 4300, target: 'dl', click: true }] },
  { dur: 4800, beats: [] },
]
const LOOP = SCENES.reduce((a, s) => a + s.dur, 0)
const startOf = (n: number) => SCENES.slice(0, n).reduce((a, s) => a + s.dur, 0)

const BEATS = {
  sl: ['Janez pride na vašo spletno stran', 'Odpre konfigurator in izbere okno', 'Vpiše mere okna', 'Izbere barvo okvirja', 'Pusti svoje podatke', 'Prenese informativno ponudbo'],
  en: ['Janez lands on your website', 'He opens the configurator and picks a window', 'He types the sizes', 'He picks the frame colour', 'He leaves his details', 'He downloads the informative offer'],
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
  const surface = useRef<HTMLDivElement | null>(null)
  const hand = useRef<HTMLSpanElement | null>(null)
  const ring = useRef<HTMLSpanElement | null>(null)
  const tRef = useRef(0)
  const startRef = useRef(0)
  const [t, setT] = useState(0)
  const [live, setLive] = useState(false)
  const [here, setHere] = useState(false)
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [narrow, setNarrow] = useState(typeof window !== 'undefined' && window.matchMedia('(max-width: 1279px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1279px)')
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // it arrives once, and it only plays while someone can see it
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    if (still) { setHere(true); return }
    const io = new IntersectionObserver(([e]) => { setLive(e.isIntersecting); if (e.isIntersecting) setHere(true) }, { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [still])

  useEffect(() => {
    if (!live || still) return
    startRef.current = performance.now() - tRef.current
    const id = setInterval(() => { tRef.current = (performance.now() - startRef.current) % LOOP; setT(tRef.current) }, 50)
    return () => clearInterval(id)
  }, [live, still])

  const jump = useCallback((n: number) => {
    const to = startOf((n + SCENES.length) % SCENES.length)
    startRef.current = performance.now() - to
    tRef.current = to
    setT(to)
  }, [])

  // which scene is on, and how far into it we are
  let at = 0, local = still ? 99999 : t
  while (at < SCENES.length - 1 && local >= SCENES[at].dur) { local -= SCENES[at].dur; at++ }
  const scene = SCENES[at]
  const firstClick = SCENES[at].beats.find(b => b.click)?.at ?? 0
  const chose = still || local > firstClick

  const beat = [...scene.beats].reverse().find(b => local >= b.at) ?? scene.beats[0]
  const press = scene.beats.find(b => b.click && local >= b.at && local < b.at + 340)
  const pressId = press ? `${at}-${press.at}` : null
  const target = beat?.target

  /** where the thing the hand is pointing at actually is, inside the surface and inside this scene */
  const spot = () => {
    const card = surface.current
    const all = card ? [...card.querySelectorAll<HTMLElement>(`[data-layer="${at}"] [data-t="${target}"]`)] : []
    const el = all.find(e => e.getBoundingClientRect().width > 0)
    if (!card || !el) return null
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect()
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }
  }
  useLayoutEffect(() => {
    const p = hand.current, s = spot()
    if (!p || !s) return
    p.style.left = `${s.x}px`
    p.style.top = `${s.y}px`
  })
  useLayoutEffect(() => {
    const r = ring.current, s = spot()
    if (!r || !s) return
    // half the ring's own size, so its middle lands on the tip
    r.style.left = `${s.x + 2 - 16}px`
    r.style.top = `${s.y + 2 - 16}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressId])

  /** the pieces inside the surface change, the surface does not */
  const Layer = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <div data-layer={n} style={{
      gridArea: '1 / 1',
      opacity: n === at ? 1 : 0,
      transition: `opacity 420ms ${EASE}`,
      pointerEvents: 'none',
    }} aria-hidden={n !== at}>{children}</div>
  )

  /** walks a number from `from` up to `to` over the first moments of a scene, one step at a time */
  const walk = (from: number, to: number, live: boolean) => {
    if (!live || from >= to) return to
    const per = Math.max(70, Math.min(150, 640 / (to - from)))
    return Math.min(to, from + Math.floor(Math.max(0, local - 140) / per))
  }

  /** the question, the step it is, and how far through the fifteen we are */
  const stepHead = (title: string, from: number, to: number, scene: number) => {
    const n = walk(from, to, scene === at) + 1
    return (
      <>
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-[19px] sm:text-[20px] lg:text-[22px] tracking-[-0.015em] min-w-0">{title}</h3>
          <span className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <span className="hidden sm:block w-[150px] h-[4px] rounded-full overflow-hidden" style={{ backgroundColor: HAIR }}>
              <span className="block h-full rounded-full" style={{ width: `${(n / 15) * 100}%`, backgroundColor: INK, transition: `width 220ms ${EASE}` }} />
            </span>
            <span className="text-[12.5px] whitespace-nowrap tabular-nums" style={{ color: MUTED }}>{sl ? `Korak ${n} od 15` : `Step ${n} of 15`}</span>
          </span>
        </div>
      </>
    )
  }

  const rail = (openAt: number, from = openAt, scene = -1) => {
    const open_ = walk(from, openAt, scene === at)
    return (
    <div className="hidden xl:block py-7 px-6 h-full" style={{ borderRight: `1px solid ${HAIR}`, backgroundColor: '#ffffff' }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] mb-4" style={{ color: FAINT }}>{sl ? 'Koraki' : 'Steps'}</p>
      <ol className="space-y-[11px]">
        {STEPS[lang].map((s, i) => {
          const done = i < open_, open = i === open_
          return (
            <li key={s} className="flex items-center gap-3 text-[13.5px]" style={{ color: open ? INK : done ? MUTED : FAINT, fontWeight: open ? 500 : 400, transition: `color 200ms ${EASE}` }}>
              <span className="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: done ? '#e7f6ed' : open ? INK : 'transparent', border: done || open ? 'none' : `1px solid ${HAIR}`, transition: `background-color 200ms ${EASE}` }}>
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
  }

  const price = (level: 1 | 2 | 3) => (
    <>
    {/* on a phone the running price closes the step off, where a wide screen has it in a column */}
    <div className="xl:hidden mt-auto flex items-end justify-between gap-4 px-4 pt-3 pb-4"
      style={{ borderTop: `1px solid ${HAIR}`, backgroundColor: '#ffffff' }}>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: FAINT }}>{sl ? 'Pozicija 1' : 'Position 1'}</p>
        <p className="mt-1.5 text-[13px] truncate" style={{ color: MUTED }}>
          {level === 3 ? (sl ? 'Okno · 1800 × 1400 mm · Antracit' : 'Window · 1800 × 1400 mm · Anthracite')
            : level === 2 ? (sl ? 'Okno · dvokrilno' : 'Window · double')
            : (sl ? 'Okno' : 'Window')}
        </p>
        <p className="mt-1.5 text-[23px] font-medium tabular-nums tracking-[-0.02em] leading-none">{level === 3 ? '615,16 €' : '-'}</p>
      </div>
      <span data-t="next" className="inline-flex h-11 items-center px-5 rounded-lg text-[14px] font-medium shrink-0 whitespace-nowrap" style={{ backgroundColor: INK, color: '#ffffff' }}>
        {sl ? 'Naprej' : 'Next'}
      </span>
    </div>
    <div className="hidden xl:block py-7 px-7 h-full" style={{ borderLeft: `1px solid ${HAIR}`, backgroundColor: '#ffffff' }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: FAINT }}>{sl ? 'Pozicija 1' : 'Position 1'}</p>
      <div className="mt-5 space-y-2.5 text-[13px]">
        {(level === 3
          ? [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window'], [sl ? 'Krila' : 'Sashes', sl ? 'Dvokrilno' : 'Double'],
             [sl ? 'Mere' : 'Size', '1800 × 1400 mm'], [sl ? 'Barva' : 'Colour', sl ? 'Antracit' : 'Anthracite']] as const
          : level === 2
          ? [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window'], [sl ? 'Krila' : 'Sashes', sl ? 'Dvokrilno' : 'Double']] as const
          : [[sl ? 'Izdelek' : 'Product', sl ? 'Okno' : 'Window']] as const
        ).map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <span style={{ color: MUTED }}>{k}</span><span className="font-medium text-right">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-6 pt-5" style={{ borderTop: `1px solid ${HAIR}` }}>
        <p className="text-[11px]" style={{ color: MUTED }}>{sl ? 'Cena pozicije' : 'Position price'}</p>
        <p className="text-[26px] font-medium tabular-nums tracking-[-0.02em] leading-tight mt-1">{level === 3 ? '615,16 €' : '-'}</p>
        <span data-t="next" className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg text-[14px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
          {sl ? 'Naprej' : 'Next'}
        </span>
      </div>
    </div>
    </>
  )

  return (
    <div ref={wrap} className="app-ui overflow-hidden">
      <div className="mx-auto w-[min(1508px,94vw)] sm:w-[min(1508px,86vw)]">
        <div className="rounded-[36px] p-2.5 sm:p-3.5"
          style={{
            backgroundColor: '#e1ebfc',
            opacity: here ? 1 : 0,
            transform: here ? 'none' : 'translateY(44px) scale(1.055)',
            transition: `opacity 900ms ${EASE}, transform 1400ms ${EASE}`,
          }}>
        <div ref={surface} className="relative rounded-[20px] sm:rounded-[28px] bg-white overflow-hidden select-none aspect-auto sm:aspect-[1.05/1] lg:aspect-[1.4/1] xl:aspect-[1.78/1] 2xl:aspect-[2.25/1]"
          style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW, color: INK }}>

          {/* the supplier's own bar, the one constant through the whole story */}
          <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-6 px-4 sm:px-8 h-[52px] sm:h-[68px]"
            style={{
              backgroundColor: '#ffffff',
              borderBottom: `1px solid ${HAIR}`,
              color: INK,
              transition: `background-color 700ms ${EASE}, color 700ms ${EASE}, border-color 700ms ${EASE}`,
            }}>
            <div className="flex items-center gap-7 xl:gap-9 min-w-0">
              <div className="flex items-center gap-2.5 shrink-0">
                <svg width="23" height="23" viewBox="2.6 2.6 18.8 18.8" fill="none" aria-hidden>
                  <defs>
                    <mask id="vitrea-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                      <rect width="24" height="24" fill="#ffffff" />
                      <path d="M0 17.8 L24 12.6" stroke="#000000" strokeWidth="2" />
                      <path d="M0 11.4 L24 6.2" stroke="#000000" strokeWidth="2" />
                    </mask>
                  </defs>
                  <rect mask="url(#vitrea-cut)" x="3.4" y="3.4" width="17.2" height="17.2" rx="5.4"
                    fill={INK} style={{ transition: `fill 700ms ${EASE}` }} />
                </svg>
                <span className="text-[19px] font-medium tracking-[-0.035em] leading-none">vitrea</span>
              </div>
              <nav className="hidden xl:flex items-center gap-6 text-[13.5px] font-medium whitespace-nowrap"
                style={{ color: at === 0 ? INK : MUTED, opacity: at === 0 ? 1 : 0.25, transition: `opacity 700ms ${EASE}, color 700ms ${EASE}` }}>
                {(sl ? ['Okna', 'Vrata', 'Senčila', 'Reference', 'Kontakt'] : ['Windows', 'Doors', 'Shading', 'Our work', 'Contact']).map(x => (
                  <span key={x}>{x}</span>
                ))}
              </nav>
            </div>
            <div className="flex sm:hidden items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap" style={{ color: at === 0 ? INK : MUTED, transition: `color 700ms ${EASE}` }}>
                <Phone className="w-[13px] h-[13px]" strokeWidth={2} />041 555 XXX
              </span>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg" style={{ border: `1px solid ${HAIR}` }}>
                <Menu className="w-[17px] h-[17px]" style={{ color: INK }} />
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-3 sm:gap-5 shrink-0">
              <span className="text-[13.5px] font-medium whitespace-nowrap" style={{ color: at === 0 ? INK : MUTED, transition: `color 700ms ${EASE}` }}>041 555 XXX</span>
              <span className="hidden xl:flex items-center gap-1.5 text-[13.5px] font-medium whitespace-nowrap" style={{ color: at === 0 ? INK : MUTED, transition: `color 700ms ${EASE}` }}>
                SL<ChevronDown className="w-3.5 h-3.5" />
              </span>
              <span className="inline-flex h-9 items-center px-4 rounded-lg text-[13.5px] font-medium whitespace-nowrap"
                style={{
                  backgroundColor: at === 0 ? INK : SOFT,
                  color: at === 0 ? '#ffffff' : INK,
                  border: at === 0 ? 'none' : `1px solid ${HAIR}`,
                  transition: `background-color 700ms ${EASE}`,
                }}>
                {sl ? 'Povpraševanje' : 'Enquiry'}
              </span>
            </div>
          </div>

          <div className="grid h-auto sm:h-[calc(100%-68px)]">
            {/* 1 · the supplier's own page, in the supplier's own colour */}
            <Layer n={0}>
              <div className="relative h-full overflow-hidden flex flex-col" style={{ color: INK, backgroundColor: '#ffffff' }}>

                <div className="relative flex-1 min-h-0 grid xl:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)] gap-5 xl:gap-10 items-start px-5 sm:px-10 xl:px-14">
                  <div className="min-w-0 pt-5 sm:pt-14 lg:pt-20">
                    <p className="text-[12px] font-medium uppercase tracking-[0.16em]" style={{ color: INK }}>
                      {sl ? 'Okna in vrata po meri' : 'Windows and doors made to measure'}
                    </p>
                    <h4 className="mt-3 sm:mt-4 text-[27px] sm:text-[32px] lg:text-[44px] leading-[1.1] sm:leading-[1.04] tracking-[-0.03em] max-w-[15ch]" style={{ color: INK, fontWeight: 450 }}>
                      {sl ? 'Okna, ki jih izdelamo po vaši meri' : 'Windows made to your own measure'}
                    </h4>
                    <ul className="mt-5 sm:mt-6 space-y-[10px] sm:space-y-[9px]">
                      {(sl ? ['Ceno vašega okna pridobite v 5 minutah', 'Brezplačna izmera na vašem naslovu', 'Montaža v treh tednih od naročila', 'Garancija 10 let na okna in vgradnjo']
                           : ['The price of your window in five minutes', 'Free measuring at your address', 'Fitted within three weeks of the order', 'Ten-year guarantee on the windows and the fitting']).map((x, i) => (
                        <li key={x} className={`items-start gap-2.5 sm:gap-3 text-[14.5px] sm:text-[14px] leading-[1.42] ${i === 3 ? "hidden xl:flex" : "flex"}`} style={{ color: INK }}>
                          <span className="w-[18px] h-[18px] flex items-center justify-center shrink-0 mt-[1px]">
                            <Check className="w-[14px] h-[14px]" strokeWidth={2.6} style={{ color: INK }} />
                          </span>
                          {x}
                        </li>
                      ))}
                    </ul>
                    <span data-t="cta" className="mt-6 sm:mt-7 inline-flex h-12 items-center px-6 rounded-lg text-[15px] font-medium" style={{ backgroundColor: INK, color: '#ffffff' }}>
                      {sl ? 'Pridobite ponudbo' : 'Get your offer'}
                    </span>
                  </div>

                  {/* the window, on a frosted square that lets the hero through */}
                  <div className="flex sm:hidden xl:flex justify-center pt-4 xl:pt-12">
                    <div className="relative w-full rounded-[18px] xl:rounded-[22px] overflow-hidden flex items-center justify-center"
                      style={{ maxWidth: narrow ? 236 : 372, aspectRatio: narrow ? '1.6 / 1' : '1 / 1', backgroundColor: '#ffffff', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', border: `1px solid ${HAIR}` }}>
                      <div className="flex items-center justify-center">
                        <SpecDrawing spec={{ ...makeSpec(2), main: [{ opening: 'passive', hinge: 'left' }, { opening: 'tilt_turn', hinge: 'right' }] }}
                          width={1800} height={1400} size={narrow ? 142 : 286} frameColor="#2c3034" photo className="max-w-full h-auto" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* the band of figures that closes the hero off */}
                <div className="relative shrink-0 hidden xl:block px-10 sm:px-14 py-6" style={{ backgroundColor: '#ffffff', borderTop: `1px solid ${HAIR}` }}>
                  <div className="grid grid-cols-3 gap-6">
                    {([['25', sl ? 'let izkušenj' : 'years of experience'],
                       ['1.800', sl ? 'vgrajenih oken' : 'windows fitted'],
                       ['10', sl ? 'let garancije' : 'years of guarantee']] as const).map(([n, l], i) => (
                      <div key={n} className={`flex items-baseline gap-3 ${i > 0 ? 'xl:pl-8 xl:border-l' : ''}`} style={i > 0 ? { borderColor: HAIR } : undefined}>
                        <span className="text-[46px] leading-none tabular-nums tracking-[-0.035em]" style={{ color: INK }}>{n}</span>
                        <span className="text-[16px] leading-[1.35] max-w-[13ch]" style={{ color: MUTED }}>{l}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Layer>

            {/* 2 · the configurator, on its first question */}
            <Layer n={1}>
              <div className="h-full grid grid-cols-1 grid-rows-[minmax(0,1fr)_auto] xl:grid-rows-1 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(0, 0, 1)}
                <div className="py-5 px-4 sm:py-7 sm:px-8 flex flex-col">
                  {stepHead(sl ? 'Kaj želite kupiti?' : 'What would you like to buy?', 0, 0, 1)}
                  <div className="my-auto xl:my-0 xl:mt-6 grid grid-cols-3 gap-2 sm:gap-4">
                    {([['double', 1500, 1200, 'Okna', 'Windows'], ['door', 900, 2100, 'Balkonska vrata', 'Balcony doors'], ['fixed', 780, 1180, 'Strešna okna', 'Roof windows']] as const).map(([tpl, w, h, s, e], i) => {
                      const on = i === 0 && at === 1 && chose
                      return (
                        <div key={tpl} data-t={i === 0 ? 'pick' : undefined} className="relative overflow-hidden rounded-xl py-9 px-2 sm:py-6 sm:px-3 flex flex-col items-center gap-3.5 sm:gap-3 justify-center text-center"
                          style={{ border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? `inset 0 0 0 1px ${INK}` : undefined, backgroundColor: on ? 'rgba(4,24,24,0.035)' : '#ffffff', transition: `all 260ms ${EASE}` }}>
                          {on && (
                            <span className="absolute top-3 right-3 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
                              <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
                            </span>
                          )}
                          <WindowDrawing template={tpl} width={w} height={h} size={narrow ? 84 : 96} plain />
                          <span className="text-[12.5px] leading-[1.25] sm:text-[13.5px] font-medium">{sl ? s : e}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                {price(1)}
              </div>
            </Layer>

            {/* 3 · the sizes, typed in */}
            <Layer n={2}>
              <div className="h-full grid grid-cols-1 grid-rows-[minmax(0,1fr)_auto] xl:grid-rows-1 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(2, 0, 2)}
                <div className="py-5 px-4 sm:py-7 sm:px-8 flex flex-col">
                  {stepHead(sl ? 'Kakšne mere potrebujete?' : 'What sizes do you need?', 0, 2, 2)}
                  <div className="my-auto xl:my-0 xl:mt-6 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-5 sm:gap-8 items-start">
                    <div className="grid grid-cols-2 gap-4">
                      {([[sl ? 'Širina' : 'Width', '1800', 1100], [sl ? 'Višina' : 'Height', '1400', 2300]] as const).map(([k, v, from], i) => {
                        const typed = at === 2 ? v.slice(0, Math.max(0, Math.min(v.length, Math.floor((local - from) / 190)))) : v
                        const on = at === 2 && local >= from && typed.length < v.length
                        const done = typed.length === v.length
                        return (
                          <div key={k} className="min-w-0">
                            <p className="text-[12.5px] mb-1.5" style={{ color: MUTED }}>{k}</p>
                            <div data-t={i === 0 ? 'size' : undefined} className="h-12 sm:h-11 rounded-lg flex items-center justify-between gap-2 px-3.5 text-[15px] sm:text-[14px]"
                              style={{ border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? '0 0 0 3px rgba(4,24,24,0.10)' : undefined, transition: 'border-color 220ms, box-shadow 220ms' }}>
                              <span className="flex items-center font-medium tabular-nums">
                                {typed}
                                {on && <span className="ml-[2px] w-[1.5px] h-[17px]" style={{ backgroundColor: INK, animation: 'fen-caret 1s steps(1, end) infinite' }} />}
                              </span>
                              <span className="text-[12.5px]" style={{ color: done ? MUTED : FAINT }}>mm</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <div className="w-full sm:w-[200px] flex items-center justify-center">
                      <WindowDrawing template="double" width={1800} height={1400} size={narrow ? 168 : 178} showDims />
                    </div>
                  </div>
                </div>
                {price(2)}
              </div>
            </Layer>

            {/* 4 · the colour, and the window taking it */}
            <Layer n={3}>
              <div className="h-full grid grid-cols-1 grid-rows-[minmax(0,1fr)_auto] xl:grid-rows-1 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(4, 2, 3)}
                <div className="py-5 px-4 sm:py-7 sm:px-8 flex flex-col">
                  {stepHead(sl ? 'Kakšne barve naj bo okvir zunaj?' : 'What colour should the frame be outside?', 2, 4, 3)}
                  <div className="my-auto xl:my-0 xl:mt-6 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-5 sm:gap-8 items-start">
                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      {COLOURS.map((c, i) => {
                        const on = i === 1 && at === 3 && chose
                        return (
                          <div key={c.hex} data-t={i === 1 ? 'pick' : undefined} className="relative rounded-xl p-2.5 sm:p-3.5 flex items-center gap-2 sm:gap-3 min-w-0"
                            style={{ border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? `inset 0 0 0 1px ${INK}` : undefined, backgroundColor: on ? 'rgba(4,24,24,0.035)' : '#ffffff', transition: `all 260ms ${EASE}` }}>
                            {on && (
                              <span className="absolute top-2.5 right-2.5 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
                                <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
                              </span>
                            )}
                            <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg shrink-0" style={{ backgroundColor: c.hex, border: `1px solid ${HAIR}` }} />
                            <span className="text-[12px] sm:text-[13.5px] font-medium truncate">{sl ? c.sl : c.en}</span>
                          </div>
                        )
                      })}
                    </div>
                    <div className="w-full sm:w-[200px] flex items-center justify-center">
                      <WindowDrawing template="double" width={1800} height={1400} size={narrow ? 152 : 178} frameColor={at === 3 && chose ? '#3b3f44' : '#fbfbfa'} showDims />
                    </div>
                  </div>
                </div>
                {price(3)}
              </div>
            </Layer>

            {/* 5 · the details he leaves */}
            <Layer n={4}>
              <div className="h-full grid grid-cols-1 grid-rows-[minmax(0,1fr)_auto] xl:grid-rows-1 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
                {rail(10, 4, 4)}
                <div className="py-5 px-4 sm:py-7 sm:px-8 flex flex-col">
                  {stepHead(sl ? 'Kam naj pošljemo ponudbo?' : 'Where should the offer go?', 4, 14, 4)}
                  <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-5 sm:gap-y-4">
                    {([[sl ? 'Ime in priimek' : 'Name', 'Janez Novak'],
                       [sl ? 'E-pošta' : 'E-mail', 'janez.novak@email.com'],
                       [sl ? 'Telefon' : 'Phone', '041 234 XXX'],
                       [sl ? 'Kraj vgradnje' : 'Where it goes', 'Kranj']] as const).map(([k, v], i) => {
                      const on = i === 1 && at === 4 && local > 1400
                      return (
                        <div key={k} className={`min-w-0 ${i === 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
                          <p className="text-[12.5px] mb-1.5" style={{ color: MUTED }}>{k}</p>
                          <div data-t={i === 1 ? 'mail' : undefined} className="h-12 sm:h-11 rounded-lg flex items-center px-3 sm:px-3.5 text-[13px] sm:text-[14px]"
                            style={{ border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? '0 0 0 3px rgba(4,24,24,0.10)' : undefined, transition: 'border-color 220ms, box-shadow 220ms' }}>
                            <span className="font-medium truncate">{v}</span>
                            {on && <span className="ml-[2px] w-[1.5px] h-[17px]" style={{ backgroundColor: INK, animation: 'fen-caret 1s steps(1, end) infinite' }} />}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-7 flex items-center gap-3">
                    <span data-t="dl" className="inline-flex h-11 items-center gap-2 px-4 sm:px-5 rounded-lg text-[13px] sm:text-[14px] font-medium whitespace-nowrap" style={{ backgroundColor: INK, color: '#ffffff' }}>
                      <Download className="w-4 h-4" strokeWidth={1.8} />{sl ? 'Prenesite ponudbo' : 'Download the offer'}
                    </span>
                  </div>
                </div>
                {price(3)}
              </div>
            </Layer>

            {/* 6 · the offer, in Janez's hands — a sheet on the screen, and a quiet notice that it came down */}
            <Layer n={5}>
              <div className="relative h-full px-3 sm:px-10 py-4 sm:py-6 flex items-center justify-center" style={{ backgroundColor: '#ffffff' }}>

                <div className="w-full rounded-[18px] overflow-hidden" style={{ maxWidth: 640, backgroundColor: '#ffffff', border: `1px solid ${HAIR}`, boxShadow: '0 20px 44px -26px rgba(4,24,24,0.30)' }}>

                  {/* the letterhead */}
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-start justify-between gap-2.5 sm:gap-6 px-4 sm:px-7 pt-3 sm:pt-6 pb-3 sm:pb-5" style={{ borderBottom: `1px solid ${HAIR}` }}>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-[10.5px] font-medium uppercase tracking-[0.15em]" style={{ color: FAINT }}>{sl ? 'Informativna ponudba' : 'Informative offer'}</p>
                      <p className="text-[19px] sm:text-[21px] font-medium tabular-nums tracking-[-0.015em] mt-1 sm:mt-1.5 leading-none whitespace-nowrap">P-2026-0031</p>
                      <p className="text-[11.5px] sm:text-[12px] mt-1.5 sm:mt-2" style={{ color: MUTED }}>{sl ? 'Za Janeza Novaka · velja 30 dni' : 'For Janez Novak · valid 30 days'}</p>
                    </div>
                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 sm:gap-2.5 shrink-0">
                      <span className="flex items-center gap-2">
                        <svg width="20" height="20" viewBox="2.6 2.6 18.8 18.8" fill="none" aria-hidden>
                          <defs>
                            <mask id="vitrea-cut-sheet" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                              <rect width="24" height="24" fill="#ffffff" />
                              <path d="M0 17.8 L24 12.6" stroke="#000000" strokeWidth="2" />
                              <path d="M0 11.4 L24 6.2" stroke="#000000" strokeWidth="2" />
                            </mask>
                          </defs>
                          <rect mask="url(#vitrea-cut-sheet)" x="3.4" y="3.4" width="17.2" height="17.2" rx="5.4" fill={INK} />
                        </svg>
                        <span className="text-[16px] font-medium tracking-[-0.035em] leading-none">vitrea</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] sm:text-[11.5px] font-medium whitespace-nowrap" style={{ backgroundColor: '#e7f6ed', color: DEEP_GREEN }}>
                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />{sl ? 'Poslano po e-pošti' : 'Sent by e-mail'}
                      </span>
                    </div>
                  </div>

                  {/* the position */}
                  <div className="px-4 sm:px-7 py-4 sm:py-6 grid grid-cols-[112px_minmax(0,1fr)] sm:grid-cols-[168px_minmax(0,1fr)] gap-3 sm:gap-7 items-center">
                    <div className="rounded-xl py-2 sm:py-3 flex items-center justify-center" style={{ backgroundColor: '#ffffff', border: `1px solid ${HAIR}` }}>
                      <WindowDrawing template="double" width={1800} height={1400} size={narrow ? 118 : 132} frameColor="#3b3f44" />
                    </div>
                    <div className="text-[12px] sm:text-[13px] min-w-0">
                      <p className="text-[10px] sm:text-[10.5px] font-medium uppercase tracking-[0.14em] mb-1.5 sm:mb-2" style={{ color: FAINT }}>{sl ? 'Pozicija 1' : 'Position 1'}</p>
                      {([[sl ? 'Izdelek' : 'Product', sl ? 'Okno 1800 × 1400 mm' : 'Window 1800 × 1400 mm'],
                         [sl ? 'Krili' : 'Sashes', sl ? 'Odpiranje in kip / odpiranje' : 'Tilt & turn / turn'],
                         [sl ? 'Barva' : 'Colour', sl ? 'Antracit zunaj / bela znotraj' : 'Anthracite out / white in'],
                         [sl ? 'Steklo' : 'Glazing', sl ? 'Troslojno' : 'Triple']] as const).map(([k, v]) => (
                        <div key={k} className="grid grid-cols-[58px_minmax(0,1fr)] sm:flex sm:items-baseline sm:justify-between gap-2 sm:gap-6 py-[5px] sm:py-[7px]" style={{ borderTop: `1px solid ${HAIR}` }}>
                          <span style={{ color: MUTED }}>{k}</span><span className="font-medium sm:text-right">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* what it comes to */}
                  <div className="px-4 sm:px-7 py-4 sm:py-6 flex items-end justify-end gap-6" style={{ backgroundColor: '#ffffff', borderTop: `1px solid ${HAIR}` }}>
                    <div className="text-right shrink-0">
                      <p className="text-[12px] tabular-nums" style={{ color: MUTED }}>{sl ? 'Brez DDV' : 'Excl. VAT'} <span className="font-medium" style={{ color: INK }}>615,16 €</span></p>
                      <p className="text-[11.5px] mt-1.5" style={{ color: MUTED }}>{sl ? 'Skupaj z DDV' : 'Total incl. VAT'}</p>
                      <p className="text-[24px] sm:text-[30px] font-medium tabular-nums tracking-[-0.02em] leading-tight" style={{ color: INK }}>750,50 €</p>
                    </div>
                  </div>
                </div>

                {/* the download, the way a browser mentions it */}
                <span className="absolute left-4 sm:left-11 bottom-4 sm:bottom-5 inline-flex items-center gap-2 h-9 pl-2.5 pr-3.5 rounded-full text-[12px] sm:text-[12.5px] max-w-[calc(100%-32px)]"
                  style={{ backgroundColor: '#ffffff', border: `1px solid ${HAIR}`, boxShadow: '0 6px 18px -10px rgba(4,24,24,0.30)',
                    opacity: at === 5 && local > 240 ? 1 : 0,
                    transform: at === 5 && local > 240 ? 'translateY(0)' : 'translateY(6px)',
                    transition: `opacity 320ms ${EASE}, transform 420ms ${EASE}` }}>
                  <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: '#e7f6ed' }}>
                    <Check className="w-3 h-3" strokeWidth={2.6} style={{ color: DEEP_GREEN }} />
                  </span>
                  <span className="font-medium whitespace-nowrap">{sl ? 'Ponudba prenesena' : 'Offer downloaded'}</span>
                  <span className="hidden sm:inline truncate" style={{ color: FAINT }}>ponudba-P-2026-0031.pdf</span>
                </span>
              </div>
            </Layer>
          </div>

          {/* the ring stays where it was pressed, and the hand carries on */}
          {!still && pressId && (
            <span key={pressId} ref={ring} className="absolute z-20 pointer-events-none rounded-full" aria-hidden
              style={{ width: 32, height: 32, backgroundColor: 'rgba(4,24,24,0.16)', animation: 'fen-ping 340ms ease-out forwards' }} />
          )}
          {!still && target && (
            <span ref={hand} className="absolute z-20 pointer-events-none" aria-hidden
              style={{ left: 0, top: 0, transition: `left 820ms ${EASE}, top 820ms ${EASE}` }}>
              <svg width="22" height="24" viewBox="0 0 20 22" style={{ filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.3))' }}>
                <path d="M2 1.4 L2 17.2 L6.2 13.4 L8.9 19.8 L11.6 18.6 L8.9 12.4 L14.4 12.1 Z" fill="#ffffff" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
              </svg>
            </span>
          )}
        </div>
        </div>

        {/* where the story has got to, and a way to take it somewhere else */}
        <div className="mt-10 sm:mt-12 flex items-center justify-center gap-4">
          <button type="button" onClick={() => jump(at - 1)} aria-label={sl ? 'Nazaj' : 'Back'}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-black/5" style={{ color: MUTED }}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="flex items-center gap-2">
            {BEATS[lang].map((b, i) => (
              <button key={b} type="button" onClick={() => jump(i)} aria-label={b}
                className="h-[3px] rounded-full transition-all duration-300"
                style={{ width: i === at ? 34 : 18, backgroundColor: i === at ? INK : 'rgba(4,24,24,0.18)' }} />
            ))}
          </span>
          <button type="button" onClick={() => jump(at + 1)} aria-label={sl ? 'Naprej' : 'Next'}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-black/5" style={{ color: MUTED }}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

// The configurator, playing itself. It walks the first steps the way the real one does: a finished
// step folds into one line with the answer on it, the page glides down, and the next step opens.
// The pointer picks, types the sizes and moves on; the price is not a prop — it is the app's own
// costing run on the size and colour that are on screen, so it is right whatever the demo picks.
//
// One clock drives everything: the elapsed time inside the loop decides which step is open, where
// the pointer stands and how many digits are typed, so nothing can drift out of step. It stops when
// it is off screen and holds still for anyone who asked their system not to animate.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Check, Inbox } from 'lucide-react'
import WindowDrawing from '../WindowDrawing'
import { costWindow, specToLayout, makeSpec, DEFAULT_PRICING, SAMPLE_PROFILE_PRICES } from '../../lib/costing'
import type { WindowTemplate } from '../../lib/windows'

const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const FAINT = 'rgba(4,24,24,0.38)'
const HAIR = 'rgba(4,24,24,0.10)'
const SOFT = '#f4f3f0'
const DEEP_GREEN = '#267a47'
const SHADOW = '0 12px 40px rgba(60,79,109,0.10), 0 2px 8px rgba(60,79,109,0.05)'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** the open step is this tall, a folded one this tall; the window onto them shows one fold and the step */
const OPEN = 196
const OPEN_SM = 214
const ROW = 48
const BODY = OPEN + ROW + 26
const BODY_SM = OPEN_SM + ROW + 26

/** what the pointer is aiming at, and whether it clicks when it gets there (ms inside the step) */
type Target = 'pick' | 'w' | 'h' | 'next'
interface Beat { at: number; target: Target; click?: boolean }
interface Scene { id: string; step: number; q: { sl: string; en: string }; dur: number; beats: Beat[] }

const SCENES: Scene[] = [
  { id: 'product', step: 1, dur: 4000,
    q: { sl: 'Kaj želite kupiti?', en: 'What would you like to buy?' },
    beats: [] },
  { id: 'sashes', step: 2, dur: 4000,
    q: { sl: 'Koliko kril naj ima okno?', en: 'How many sashes?' },
    beats: [] },
  { id: 'size', step: 3, dur: 6400,
    q: { sl: 'Vpišite mere okna', en: 'Enter the size of the window' },
    beats: [] },
  { id: 'colour', step: 4, dur: 4100,
    q: { sl: 'Kakšne barve naj bo okvir?', en: 'What colour should the frame be?' },
    beats: [] },
  { id: 'sent', step: 5, dur: 3400,
    q: { sl: 'Vaše okno', en: 'Your window' },
    beats: [] },
]

SCENES[0].beats = [{ at: 600, target: 'pick' }, { at: 1500, target: 'pick', click: true }, { at: 2800, target: 'next' }, { at: 3800, target: 'next', click: true }]
SCENES[1].beats = [{ at: 600, target: 'pick' }, { at: 1500, target: 'pick', click: true }, { at: 2800, target: 'next' }, { at: 3800, target: 'next', click: true }]
SCENES[2].beats = [
  { at: 500, target: 'w' }, { at: 1150, target: 'w', click: true },
  { at: 2600, target: 'h' }, { at: 3200, target: 'h', click: true },
  { at: 5200, target: 'next' }, { at: 6200, target: 'next', click: true },
]
SCENES[3].beats = [{ at: 600, target: 'pick' }, { at: 1500, target: 'pick', click: true }, { at: 2900, target: 'next' }, { at: 3900, target: 'next', click: true }]
SCENES[4].beats = [{ at: 500, target: 'next' }, { at: 1300, target: 'next', click: true }]

const LOOP = SCENES.reduce((a, s) => a + s.dur, 0)
const startOf = (n: number) => SCENES.slice(0, n).reduce((a, s) => a + s.dur, 0)

const PRODUCTS = [
  { k: 'win', sl: 'Okna', en: 'Windows', tpl: 'double' as WindowTemplate, w: 1500, h: 1200 },
  { k: 'door', sl: 'Balkonska vrata', en: 'Balcony doors', tpl: 'door' as WindowTemplate, w: 900, h: 2100 },
  { k: 'roof', sl: 'Strešna okna', en: 'Roof windows', tpl: 'fixed' as WindowTemplate, w: 780, h: 1180 },
]
const SASHES = [
  { k: 'one', sl: 'Enokrilno', en: 'Single', tpl: 'tilt_turn' as WindowTemplate, w: 900 },
  { k: 'two', sl: 'Dvokrilno', en: 'Double', tpl: 'double' as WindowTemplate, w: 1500 },
  { k: 'three', sl: 'Trokrilno', en: 'Triple', tpl: 'triple' as WindowTemplate, w: 2100 },
]
/** pct is the surcharge on the profiles, the same number the price list keeps for a colour */
const COLOURS = [
  { k: 'white', sl: 'Bela', en: 'White', hex: '#fbfbfa', pct: 0 },
  { k: 'anthracite', sl: 'Antracit', en: 'Antracit', hex: '#3b3f44', pct: 18 },
  { k: 'oak', sl: 'Zlati hrast', en: 'Golden oak', hex: '#8a5a2b', pct: 18 },
  { k: 'grey', sl: 'Siva', en: 'Grey', hex: '#8d9499', pct: 18 },
]

const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
/** the digits that are on screen at this moment of typing */
const typed = (full: string, from: number, per: number, t: number) =>
  full.slice(0, Math.max(0, Math.min(full.length, Math.floor((t - from) / per))))

interface Props {
  lang: 'sl' | 'en'
  /** the dots and arrows under the card: progress, and a way to jump to a step */
  controls?: boolean
  /** which step is open, for whatever surrounds the card */
  onScene?: (i: number) => void
}

export default function ConfigFlow({ lang, controls = false, onScene }: Props) {
  const sl = lang === 'sl'
  const [t, setT] = useState(0)
  const tRef = useRef(0)
  const startRef = useRef(0)
  const box = useRef<HTMLDivElement | null>(null)
  const [live, setLive] = useState(false)
  // phone width: the drawing, the tiles and the type all step down a size
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const open_h = narrow ? OPEN_SM : OPEN
  const draw = narrow ? { box: { width: 104, height: 128 }, size: 94 } : { box: { width: 146, height: 158 }, size: 128 }
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // twenty frames a second is enough: the movement itself is done by css
  useEffect(() => {
    if (!live || still) return
    startRef.current = performance.now() - tRef.current
    const id = setInterval(() => {
      tRef.current = (performance.now() - startRef.current) % LOOP
      setT(tRef.current)
    }, 50)
    return () => clearInterval(id)
  }, [live, still])

  const jump = useCallback((n: number) => {
    const to = startOf((n + SCENES.length) % SCENES.length)
    startRef.current = performance.now() - to
    tRef.current = to
    setT(to)
  }, [])

  // which step is open, and how far into it we are
  let i = 0, local = still ? 99999 : t
  while (i < SCENES.length - 1 && local >= SCENES[i].dur) { local -= SCENES[i].dur; i++ }
  const scene = SCENES[i]
  useEffect(() => { onScene?.(i) }, [i, onScene])


  const firstClick = (n: number) => SCENES[n].beats.find(b => b.click)?.at ?? 0
  const done = (n: number) => still || i > n || (i === n && local > firstClick(n))

  const beat = [...scene.beats].reverse().find(b => local >= b.at) ?? scene.beats[0]
  const press = scene.beats.find(b => b.click && local >= b.at && local < b.at + 340)
  const pressId = press ? `${i}-${press.at}` : null
  const target = beat?.target ?? 'next'

  // the hand is put where the thing it points at actually is, so it keeps up while the steps slide
  const hand = useRef<HTMLSpanElement | null>(null)
  const ring = useRef<HTMLSpanElement | null>(null)
  const spot = () => {
    const card = box.current, el = card?.querySelector<HTMLElement>(`[data-t="${target}"]`)
    if (!card || !el) return null
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect()
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }
  }
  // placed before the browser paints, so neither of them is ever seen in the corner first
  useLayoutEffect(() => {
    const p = hand.current, s = spot()
    if (!p || !s) return
    p.style.left = `${s.x}px`
    p.style.top = `${s.y}px`
  })
  // the ring is placed once, when the press happens, and stays there while it fades
  useLayoutEffect(() => {
    const r = ring.current, s = spot()
    if (!r || !s) return
    // the arrow is drawn down and right from its tip, so the ring goes round the tip itself
    // half the ring's own size, so its middle lands on the tip (margin classes do not reach here)
    r.style.left = `${s.x + 2 - 16}px`
    r.style.top = `${s.y + 2 - 16}px`
    // only when a new press begins
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressId])

  const w = still || i > 2 ? '1800' : i < 2 ? '' : typed('1800', 1200, 230, local)
  const h = still || i > 2 ? '1400' : i < 2 ? '' : typed('1400', 3300, 230, local)
  const colour = done(3) ? COLOURS[1] : COLOURS[0]
  const sized = w.length === 4 && h.length === 4

  // the price is the app's own costing, run on what is on screen
  const price = useMemo(() => {
    if (!sized) return null
    const spec = makeSpec(2, 'none', 'none', 'tilt_turn')
    // the left sash opens, the right one opens and tilts — the same window the drawing shows
    spec.main = [{ opening: 'turn', hinge: 'left' }, { opening: 'tilt_turn', hinge: 'right' }]
    const c = costWindow(specToLayout(spec), Number(w), Number(h), SAMPLE_PROFILE_PRICES.pvc, DEFAULT_PRICING, { colorPct: colour.pct })
    return c.price
  }, [w, h, sized, colour.pct])

  /** the answer a folded step shows on its line */
  const answer = (n: number): string => {
    if (n === 0) return done(0) ? (sl ? PRODUCTS[0].sl : PRODUCTS[0].en) : ''
    if (n === 1) return done(1) ? (sl ? SASHES[1].sl : SASHES[1].en) : ''
    if (n === 2) return sized ? `${w} × ${h} mm` : ''
    if (n === 3) return done(3) ? (sl ? COLOURS[1].sl : COLOURS[1].en) : ''
    return ''
  }

  const tile = (on: boolean) => ({
    border: `1px solid ${on ? INK : HAIR}`,
    boxShadow: on ? `inset 0 0 0 1px ${INK}` : undefined,
    backgroundColor: on ? 'rgba(4,24,24,0.035)' : '#ffffff',
    transition: `border-color 260ms ${EASE}, box-shadow 260ms ${EASE}, background-color 260ms ${EASE}`,
  })

  const picked = (on: boolean) => on && (
    <span className="absolute top-2 right-2 w-[18px] h-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: DEEP_GREEN }}>
      <Check className="w-3 h-3" style={{ color: '#ffffff' }} strokeWidth={3} />
    </span>
  )

  const stepBody = (n: number) => {
    if (n === 0) return (
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {PRODUCTS.map((p, k) => (
          <div key={p.k} data-t={k === 0 ? 'pick' : undefined} className="relative rounded-xl py-3 px-1.5 sm:px-2 flex flex-col items-center gap-2 h-[138px] sm:h-[150px] justify-center" style={tile(k === 0 && done(0))}>
            {picked(k === 0 && done(0))}
            <WindowDrawing template={p.tpl} width={p.w} height={p.h} size={narrow ? 60 : 72} plain />
            <span className="text-[11px] sm:text-[12px] font-medium leading-4 text-center">{sl ? p.sl : p.en}</span>
          </div>
        ))}
      </div>
    )
    if (n === 1) return (
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {SASHES.map((s, k) => (
          <div key={s.k} data-t={k === 1 ? 'pick' : undefined} className="relative rounded-xl py-3 px-1.5 sm:px-2 flex flex-col items-center gap-2 h-[138px] sm:h-[150px] justify-center" style={tile(k === 1 && done(1))}>
            {picked(k === 1 && done(1))}
            <WindowDrawing template={s.tpl} width={s.w} height={1400} size={narrow ? 62 : 74} />
            <span className="text-[11px] sm:text-[12px] font-medium leading-4 text-center">{sl ? s.sl : s.en}</span>
          </div>
        ))}
      </div>
    )
    if (n === 2) return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:gap-5 items-center">
        <div className="space-y-3">
          {([[sl ? 'Širina' : 'Width', w, 1150, 2600, 'w'], [sl ? 'Višina' : 'Height', h, 3200, 4900, 'h']] as const).map(([label, val, from, to, key]) => {
            const on = i === 2 && local >= from && local < to
            return (
              <div key={label}>
                <p className="text-[12px] mb-1" style={{ color: MUTED }}>{label}</p>
                <div data-t={key} className="h-10 rounded-lg flex items-center px-3 text-[14px] tabular-nums"
                  style={{ border: `1px solid ${on ? INK : HAIR}`, boxShadow: on ? '0 0 0 3px rgba(4,24,24,0.10)' : undefined, transition: 'border-color 200ms, box-shadow 200ms' }}>
                  <span className="font-medium">{val}</span>
                  {on && <span className="ml-[2px] w-[1.5px] h-[17px]" style={{ backgroundColor: INK, animation: 'fen-caret 1s steps(1, end) infinite' }} />}
                  <span className="ml-auto text-[12px]" style={{ color: MUTED }}>mm</span>
                </div>
              </div>
            )
          })}
        </div>
        <div className="flex items-center justify-center shrink-0" style={draw.box}>
          <WindowDrawing template="double" width={Number(w) || 1200} height={Number(h) || 1000} size={draw.size} frameColor={colour.hex} showDims />
        </div>
      </div>
    )
    if (n === 3) return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:gap-5 items-center">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
          {COLOURS.map((c, k) => (
            <div key={c.k} data-t={k === 1 ? 'pick' : undefined} className="relative rounded-xl p-2 sm:p-2.5 flex items-center gap-2.5" style={tile(k === 1 && done(3))}>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shrink-0" style={{ backgroundColor: c.hex, border: `1px solid ${HAIR}` }} />
              <span className="text-[11.5px] sm:text-[12px] font-medium leading-4">{sl ? c.sl : c.en}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-center shrink-0" style={draw.box}>
          <WindowDrawing template="double" width={1800} height={1400} size={draw.size} frameColor={colour.hex} />
        </div>
      </div>
    )
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:gap-5 items-center">
        <div className="rounded-xl p-3 sm:p-4" style={{ backgroundColor: SOFT }}>
          {([[sl ? 'Mere' : 'Size', '1800 × 1400 mm'],
             [sl ? 'Krili' : 'Sashes', sl ? 'Odpiranje in kip / odpiranje' : 'Tilt & turn / turn'],
             [sl ? 'Barva' : 'Colour', sl ? 'Antracit' : 'Antracit'],
             [sl ? 'Steklo' : 'Glass', sl ? 'Troslojno' : 'Triple']] as const).map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-1 text-[12px] sm:text-[13px]">
              <span style={{ color: MUTED }}>{k}</span><span className="font-medium">{v}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-center shrink-0" style={draw.box}>
          <WindowDrawing template="double" width={1800} height={1400} size={draw.size} frameColor={colour.hex} showDims />
        </div>
      </div>
    )
  }

  // the finished steps scroll away above: the open one always starts at the top of the window
  const shift = i * ROW

  return (
    <div className="w-full">
      <div ref={box} className="relative rounded-[24px] bg-white p-5 sm:p-6 select-none"
        style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW, color: INK }}>

        <span className="hidden sm:inline-flex absolute -top-5 -left-4 md:-left-8 items-center gap-2 h-10 px-4 rounded-full text-[13px] font-medium whitespace-nowrap"
          style={{ backgroundColor: '#ffffff', color: INK, border: `1px solid ${HAIR}`, boxShadow: SHADOW,
            opacity: i === 4 && local > firstClick(4) ? 1 : 0, transform: `translateY(${i === 4 && local > firstClick(4) ? 0 : 8}px)`,
            transition: `opacity 420ms ${EASE}, transform 420ms ${EASE}` }}>
          <Inbox className="w-4 h-4 shrink-0" strokeWidth={1.7} style={{ color: DEEP_GREEN }} />
          {sl ? 'Ponudba prenesena' : 'Offer downloaded'}
        </span>

        {/* the configurator's own heading, and where in it we are */}
        <div className="flex items-baseline justify-between gap-3" style={{ height: 34 }}>
          <span className="text-[14px] font-medium">{sl ? 'Konfigurator oken' : 'Window configurator'}</span>
          <span className="text-[11px] whitespace-nowrap" style={{ color: MUTED }}>
            {sl ? `Korak ${scene.step} od 15` : `Step ${scene.step} of 15`}
          </span>
        </div>

        {/* the steps, stacked: the ones behind are folded onto one line each */}
        <div className="mt-4 overflow-hidden" style={{ height: narrow ? BODY_SM : BODY }}>
          <div style={{ transform: `translateY(${-shift}px)`, transition: `transform 460ms ${EASE}` }}>
            {SCENES.map((s, n) => {
              const open = n === i
              const past = n < i
              return (
                <div key={s.id} className="rounded-xl" style={{ height: open ? open_h : ROW, transition: `height 440ms ${EASE}` }}>
                  <div className="flex items-baseline justify-between gap-3" style={{ height: ROW - 14 }}>
                    <span className="text-[13px] font-medium truncate" style={{ color: open ? INK : past ? MUTED : FAINT, transition: 'color 400ms' }}>
                      {sl ? s.q.sl : s.q.en}
                    </span>
                    {past && answer(n) && (
                      <span className="text-[12px] font-medium whitespace-nowrap flex items-center gap-1.5" style={{ color: MUTED }}>
                        <Check className="w-3.5 h-3.5" style={{ color: DEEP_GREEN }} strokeWidth={2.4} />{answer(n)}
                      </span>
                    )}
                  </div>
                  <div style={{ opacity: open ? 1 : 0, transition: `opacity 360ms ${EASE}`, pointerEvents: 'none' }} aria-hidden={!open}>
                    {open && stepBody(n)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* the price panel that stands beside the configurator, and the button that moves it on */}
        <div className="mt-4 pt-4 flex items-center justify-between gap-4 border-t" style={{ borderColor: HAIR }}>
          <div>
            <p className="text-[11px]" style={{ color: MUTED }}>{sl ? 'Cena pozicije' : 'Position price'}</p>
            <p className="text-[20px] font-medium tabular-nums tracking-[-0.02em] leading-tight"
              style={{ transition: `color 300ms ${EASE}` }}>{price == null ? '-' : eur(price)}</p>
          </div>
          <span data-t="next" className="inline-flex h-10 items-center px-5 rounded-lg text-[14px] font-medium"
            style={{ backgroundColor: INK, color: '#ffffff', transition: `background-color 400ms ${EASE}, color 400ms ${EASE}` }}>
            {i === 4 ? (sl ? 'Prenesite ponudbo' : 'Download the offer') : (sl ? 'Naprej' : 'Next')}
          </span>
        </div>

        {/* the hand doing the clicking */}
        {!still && pressId && (
          <span key={pressId} ref={ring} className="absolute z-10 pointer-events-none rounded-full" aria-hidden
            style={{ width: 32, height: 32, backgroundColor: 'rgba(4,24,24,0.16)', animation: 'fen-ping 340ms ease-out forwards' }} />
        )}
        {!still && (
          <span ref={hand} className="absolute z-10 pointer-events-none" aria-hidden
            style={{ left: 0, top: 0, transition: `left 700ms ${EASE}, top 700ms ${EASE}` }}>
            <svg width="20" height="22" viewBox="0 0 20 22" className="relative" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.25))' }}>
              <path d="M2 1.4 L2 17.2 L6.2 13.4 L8.9 19.8 L11.6 18.6 L8.9 12.4 L14.4 12.1 Z" fill="#ffffff" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </div>

      {controls && (
        <div className="mt-8 flex items-center justify-center gap-4">
          <button type="button" onClick={() => jump(i - 1)} aria-label={sl ? 'Prejšnji korak' : 'Previous step'}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-black/5" style={{ color: MUTED }}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="flex items-center gap-2">
            {SCENES.map((s, n) => (
              <button key={s.id} type="button" onClick={() => jump(n)} aria-label={sl ? s.q.sl : s.q.en}
                className="h-[3px] rounded-full transition-all duration-300"
                style={{ width: n === i ? 34 : 18, backgroundColor: n === i ? INK : 'rgba(4,24,24,0.18)' }} />
            ))}
          </span>
          <button type="button" onClick={() => jump(i + 1)} aria-label={sl ? 'Naslednji korak' : 'Next step'}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-black/5" style={{ color: MUTED }}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  )
}

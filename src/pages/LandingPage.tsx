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
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Check, X, MonitorSmartphone, FileText, Calculator, BarChart3, History, Users,
  Ruler, Layers, Globe, Pencil, Send, Trophy, Inbox, Download, ChevronDown,
} from 'lucide-react'
import AppLogo from '../components/ui/AppLogo'
import WindowDrawing from '../components/WindowDrawing'
import ConfigFlow from '../components/landing/ConfigFlow'
import ConfigStory from '../components/landing/ConfigStory'
import CrmStory from '../components/landing/CrmStory'
import { useLanguage } from '../hooks/useLanguage'

/* ── tokens ─────────────────────────────────────────────────────────── */
const INK = '#041818'
const MUTED = 'rgba(4,24,24,0.66)'
const HAIR = 'rgba(4,24,24,0.10)'
const DARK = '#072928'
const DARKER = '#041a1a'
const ON_DARK = '#dff9f9'
const ON_DARK_MUTED = 'rgba(223,249,249,0.70)'
const ON_DARK_HAIR = 'rgba(223,249,249,0.16)'
const LIME = '#a1ed86'
const GREEN = '#81de60'
const PANEL = '#eef4fd'
const SOFT = '#f4f3f0'        // warm neutral; the cold grey made the page feel sterile
const BLUE = '#266df0'
const SHADOW = '0 12px 40px rgba(60,79,109,0.10), 0 2px 8px rgba(60,79,109,0.05)'
const SHADOW_LIFT = '0 40px 90px rgba(0,0,0,0.45)'
const FONT = "'Geist Variable', Inter, ui-sans-serif, system-ui, sans-serif"

/** the hero canvas: deepest in the top right corner, gone by the bottom left; a different hue per picture */
const TINTS = [
  { deep: '#74b0f6', mid: '#a8d0fb', pale: '#dcecfd', bloom: 'rgba(104,165,246,0.46)' },
  { deep: '#6fc4de', mid: '#a4dcef', pale: '#dcf1f8', bloom: 'rgba(88,190,219,0.44)' },
  { deep: '#7fd0a9', mid: '#aee0ca', pale: '#dff4ea', bloom: 'rgba(100,198,152,0.42)' },
]

const WRAP = 'max-w-[1730px] mx-auto px-6 sm:px-10 lg:px-16'
const SECTION = 'py-20 sm:py-28'
const H2 = 'text-[30px] leading-[1.14] sm:text-[40px] sm:leading-[1.12] font-medium tracking-[-0.025em]'
const H3 = 'text-[20px] leading-7 sm:text-[24px] sm:leading-8 font-medium tracking-[-0.015em]'
const LEAD = 'text-[18px] leading-[1.6] sm:text-[20px] sm:leading-[1.55]'
const BODY = 'text-[16px] leading-[1.65] sm:text-[17px]'

function Eyebrow({ children, on = 'light' }: { children: React.ReactNode; on?: 'light' | 'dark' }) {
  return <p className="text-[14px] font-medium uppercase" style={{ letterSpacing: '0.12em', color: on === 'dark' ? LIME : MUTED }}>{children}</p>
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center h-7 px-3 rounded-full text-[12px] font-medium border bg-white" style={{ borderColor: HAIR, color: INK }}>{children}</span>
}

function Cta({ to, children, tone = 'green', small = false }: { to: string; children: React.ReactNode; tone?: 'green' | 'ink'; small?: boolean }) {
  const style = tone === 'green' ? { backgroundColor: GREEN, color: INK } : { backgroundColor: INK, color: '#ffffff' }
  return (
    <Link to={to} style={style}
      className={`inline-flex items-center gap-2 rounded-lg font-medium transition-[opacity,transform] hover:opacity-90 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#266df0] ${small ? 'h-10 pl-4 pr-3.5 text-[15px]' : 'h-12 pl-6 pr-5 text-[16px]'}`}>
      {children}<ArrowRight className={small ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
    </Link>
  )
}

function Ghost({ href, children, on = 'light' }: { href: string; children: React.ReactNode; on?: 'light' | 'dark' }) {
  return (
    <a href={href} className="inline-flex h-12 items-center gap-2 rounded-lg px-6 text-[16px] font-medium border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#266df0]"
      style={on === 'dark' ? { borderColor: 'rgba(223,249,249,0.28)', color: ON_DARK } : { borderColor: 'rgba(4,24,24,0.18)', color: INK }}>
      {children}<ArrowRight className="w-[18px] h-[18px]" />
    </a>
  )
}

/** fades a block in the first time it comes into view; honours prefers-reduced-motion */
function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(true); return }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={className} style={{
      opacity: shown ? 1 : 0,
      transform: shown ? 'none' : 'translateY(16px)',
      transition: `opacity 600ms ease ${delay}ms, transform 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
    }}>{children}</div>
  )
}

/** the language picker in the bar: same height as the buttons, opens a small menu */
function LangMenu({ lang, setLang, onDark }: { lang: 'sl' | 'en'; setLang: (l: 'sl' | 'en') => void; onDark: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div ref={ref} className="relative hidden sm:block">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#266df0]"
        style={{ color: onDark ? ON_DARK : INK }}>
        {lang === 'sl' ? 'SL' : 'EN'}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white py-1.5" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
          {([['sl', 'Slovensko'], ['en', 'English']] as const).map(([k, label]) => (
            <button key={k} type="button" role="menuitem" onClick={() => { setLang(k); setOpen(false) }}
              className="w-full flex items-center justify-between px-3.5 py-2 text-[15px] text-left transition-colors hover:bg-black/5"
              style={{ color: INK }}>
              {label}{lang === k && <Check className="w-4 h-4" style={{ color: '#00a35f' }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** a real screen of the app: one hairline, one soft shadow, nothing else */
function Shot({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  return (
    <Reveal className={className}>
      <figure className="rounded-[24px] overflow-hidden bg-white" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
        <img src={src} alt={alt} loading="lazy" className="block w-full" />
      </figure>
    </Reveal>
  )
}

export default function LandingPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang === 'sl'
  // the bar rides on the green while the hero is on screen, then turns light
  const [scrolled, setScrolled] = useState(false)
  // the public page glides between anchors; the app keeps its instant jumps
  useEffect(() => {
    const root = document.documentElement
    const before = root.style.scrollBehavior
    root.style.scrollBehavior = 'smooth'
    return () => { root.style.scrollBehavior = before }
  }, [])
  // which step of the configurator the hero graphic is on; the canvas follows it
  const [slide, setSlide] = useState(0)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 120)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  /* ── drawn pieces of the interface ──────────────────────────────── */
  const PositionCard = () => (
    <div className="rounded-[24px] bg-white p-5 sm:p-6" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
      {/* header: which position this is, and where it stands */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[14px] font-medium">{sl ? 'Pozicija 1 od 3' : 'Position 1 of 3'}</span>
        <span className="inline-flex items-center h-6 px-2.5 rounded-md text-[11px] font-medium" style={{ color: '#215bcf', backgroundColor: '#e5eeff' }}>
          {sl ? 'Izdano' : 'Issued'}
        </span>
      </div>

      <div className="my-4 flex justify-center"><WindowDrawing template="double_mullion" width={1800} height={1400} size={140} showDims /></div>

      {/* what the window is */}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[13.5px]">
        {[[sl ? 'Mere' : 'Size', '1800 × 1400 mm'],
          [sl ? 'Profil' : 'Profile', 'PVC 82 mm'],
          [sl ? 'Barva' : 'Colour', sl ? 'Antracit zunaj / bela znotraj' : 'Anthracite out / white in'],
          [sl ? 'Steklo' : 'Glass', sl ? 'Troslojno, Ug 0,7 W/m²K' : 'Triple, Ug 0.7 W/m²K'],
          [sl ? 'Krili' : 'Sashes', sl ? 'Kip in odpiranje / fiksno' : 'Tilt and turn / fixed']].map(([k, v]) => (
          <div key={k} className="contents">
            <dt style={{ color: MUTED }}>{k}</dt><dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      {/* what is on it, and what each part costs */}
      <div className="mt-3.5 pt-3.5 border-t" style={{ borderColor: HAIR }}>
        {[[sl ? 'Okno' : 'Window', '1.052,00 €'],
          [sl ? 'Roleta z motorjem' : 'Roller shutter, motorised', '184,00 €'],
          [sl ? 'Notranja polica, 1800 mm' : 'Inside sill, 1800 mm', '48,00 €']].map(([n, v]) => (
          <div key={n} className="grid grid-cols-[minmax(0,1fr)_56px_92px] items-baseline gap-x-4 py-0.5 text-[13.5px]">
            <span className="truncate">{n}</span>
            <span className="text-right tabular-nums" style={{ color: MUTED }}>1 {sl ? 'kos' : 'pc'}</span>
            <span className="text-right font-medium tabular-nums">{v}</span>
          </div>
        ))}
      </div>

      <div className="mt-3.5 pt-3.5 flex items-baseline justify-between border-t" style={{ borderColor: HAIR }}>
        <span className="text-[13.5px]" style={{ color: MUTED }}>{sl ? 'Skupaj brez DDV' : 'Total excl. VAT'}</span>
        <span className="text-[22px] font-medium tabular-nums tracking-[-0.02em]">1.284,00 €</span>
      </div>
    </div>
  )

  /** every quote of the business on one board, by status */
  const BoardCard = () => (
    <div className="rounded-[24px] bg-white p-5 sm:p-6" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <span className="text-[14px] font-medium">{sl ? 'Ponudbe' : 'Quotes'}</span>
        <span className="text-[11px]" style={{ color: MUTED }}>{sl ? '9 ponudb · 34.120 €' : '9 quotes · 34.120 €'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {([
          { h: sl ? 'Povpraševanje' : 'Enquiry', c: '#f59e0b', rows: [['P-2026-0031', '1.284 €'], ['P-2026-0030', '2.470 €'], ['P-2026-0029', '940 €']] },
          { h: sl ? 'Izdano' : 'Issued', c: BLUE, rows: [['P-2026-0028', '8.028 €'], ['P-2026-0027', '3.190 €'], ['P-2026-0025', '5.640 €'], ['P-2026-0024', '1.770 €']] },
          { h: sl ? 'Pridobljeno' : 'Won', c: '#267a47', rows: [['P-2026-0022', '8.028 €'], ['P-2026-0019', '5.478 €'], ['P-2026-0016', '2.310 €']] },
        ] as const).map(col => (
          <div key={col.h} className="rounded-xl p-2.5" style={{ backgroundColor: SOFT }}>
            <div className="flex items-center gap-1.5 mb-2">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: col.c }} />
              <span className="text-[11px] font-medium truncate">{col.h}</span>
            </div>
            <div className="space-y-1.5">
              {col.rows.map(([n, v]) => (
                <div key={n} className="rounded-lg bg-white px-2 py-2.5" style={{ border: `1px solid ${HAIR}` }}>
                  <p className="text-[11px] font-medium tabular-nums truncate">{n}</p>
                  <p className="text-[11px] tabular-nums mt-0.5" style={{ color: MUTED }}>{v}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 pt-4 flex items-baseline justify-between border-t" style={{ borderColor: HAIR }}>
        <span className="text-[13.5px]" style={{ color: MUTED }}>{sl ? 'Uspešnost zaključenih' : 'Win rate of decided'}</span>
        <span className="text-[22px] font-medium tabular-nums tracking-[-0.02em]">50 %</span>
      </div>
    </div>
  )

  const CalcCard = ({ lifted = false }: { lifted?: boolean }) => (
    <div className="rounded-[24px] bg-white p-6 sm:p-8" style={{ border: `1px solid ${HAIR}`, boxShadow: lifted ? SHADOW_LIFT : SHADOW, color: INK }}>
      <div className="flex items-center justify-between mb-5">
        <span className="text-[15px] font-medium">{sl ? 'Kalkulacija pozicije' : 'Position calculation'}</span>
        <Tag>{sl ? 'Nabavne cene' : 'Purchase prices'}</Tag>
      </div>
      <div className="text-[14px] leading-6 tabular-nums">
        {[
          [sl ? 'Okvir' : 'Frame', '2×(1800+1400) = 6,4 m + 6 %', '6,784 m', '105,15 €'],
          [sl ? 'Steber' : 'Mullion', '1×1260', '1,336 m', '28,05 €'],
          [sl ? 'Krila' : 'Sashes', '2×(805+1276)', '4,412 m', '78,31 €'],
          [sl ? 'Letvice' : 'Beads', '2×(649+1120) + 2×(789+1260)', '8,094 m', '31,36 €'],
          [sl ? 'Steklo' : 'Glass', '675×1146 + 815×1286 mm', '1,822 m²', '58,29 €'],
          [sl ? 'Okovje' : 'Hardware', '20,00 € + 1,00 €/m × 4,162 m', '1 ' + (sl ? 'kos' : 'pc'), '24,16 €'],
          [sl ? 'Delo' : 'Labour', '30 € + 22 € + 12 € + 8 €', '1 ' + (sl ? 'kos' : 'pc'), '72,00 €'],
        ].map(([a, b, c, d]) => (
          <div key={a} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[100px_minmax(0,1fr)_82px_84px] gap-x-4 py-2 border-b last:border-0" style={{ borderColor: 'rgba(4,24,24,0.07)' }}>
            <span className="font-medium">{a}</span>
            <span className="hidden sm:block truncate" style={{ color: MUTED }}>{b}</span>
            <span className="hidden sm:block text-right" style={{ color: MUTED }}>{c}</span>
            <span className="text-right font-medium">{d}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 pt-5 space-y-2 border-t text-[14px]" style={{ borderColor: HAIR }}>
        <div className="flex items-baseline justify-between"><span style={{ color: MUTED }}>{sl ? 'Nabavna vrednost' : 'Purchase value'}</span><span className="font-medium tabular-nums">397,33 €</span></div>
        <div className="flex items-baseline justify-between"><span style={{ color: MUTED }}>{sl ? 'Marža 45 %' : 'Margin 45 %'}</span><span className="font-medium tabular-nums">+ 178,79 €</span></div>
        <div className="flex items-baseline justify-between pt-2 border-t" style={{ borderColor: HAIR }}>
          <span className="font-medium">{sl ? 'Prodajna cena' : 'Sale price'}</span><span className="text-[20px] font-medium tabular-nums tracking-[-0.02em]">576,12 €</span>
        </div>
      </div>
    </div>
  )

  const HistoryCard = () => (
    <div className="rounded-[24px] bg-white p-6 sm:p-7" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
      <div className="text-[15px] font-medium mb-4">{sl ? 'Zgodovina ponudbe' : 'Quote history'}</div>
      {[
        { i: Trophy, t: sl ? 'Status: Poslano → Pridobljeno' : 'Status: Sent → Won', s: '8.028 €', w: 'Janez Novak · 27. 11. ob 18:52', on: true },
        { i: Send, t: sl ? 'Status: Izdano → Poslano' : 'Status: Issued → Sent', s: '', w: 'Janez Novak · 26. 11. ob 09:14', on: false },
        { i: Pencil, t: sl ? 'Ponudba spremenjena in shranjena' : 'Quote edited and saved', s: '7.480 € → 8.028 €', w: 'Ana Zupan · 25. 11. ob 17:04', on: false },
        { i: Inbox, t: sl ? 'Povpraševanje prek konfiguratorja' : 'Enquiry via the configurator', s: '', w: sl ? 'Stranka · 24. 11. ob 22:08' : 'The customer · 24 Nov, 22:08', on: false },
      ].map(e => (
        <div key={e.t} className="flex gap-3.5 py-2.5 border-b last:border-0" style={{ borderColor: 'rgba(4,24,24,0.07)' }}>
          <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: e.on ? '#dbfce7' : SOFT }}>
            <e.i className="w-4 h-4" style={{ color: e.on ? '#267a47' : MUTED }} strokeWidth={1.7} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium">{e.t}{e.s && <span className="font-normal" style={{ color: MUTED }}> · {e.s}</span>}</p>
            <p className="text-[12px] mt-0.5" style={{ color: MUTED }}>{e.w}</p>
          </div>
        </div>
      ))}
    </div>
  )

  const RateCard = () => (
    <div className="rounded-[24px] bg-white p-6 sm:p-8" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
      <div className="text-[15px] font-medium">{sl ? 'Uspešnost zaključenih ponudb po kanalih' : 'Win rate of decided quotes by channel'}</div>
      <p className="text-[13px] mt-1 mb-5" style={{ color: MUTED }}>
        {sl ? 'Kanal, ki prinese veliko povpraševanj, ni nujno tisti, ki prinese posle.' : 'The channel that brings the most enquiries is not always the one that brings the jobs.'}
      </p>
      {[[sl ? 'Priporočilo' : 'Referral', 100, '3 ' + (sl ? 'od' : 'of') + ' 3', '12.154 €'],
        ['Google', 50, '2 ' + (sl ? 'od' : 'of') + ' 4', '6.213 €'],
        ['Instagram', 33, '1 ' + (sl ? 'od' : 'of') + ' 3', '3.288 €'],
        ['Facebook', 0, '0 ' + (sl ? 'od' : 'of') + ' 2', '—']].map(([n, v, c, m]) => (
        <div key={n as string} className="py-2.5 border-b last:border-0" style={{ borderColor: 'rgba(4,24,24,0.07)' }}>
          <div className="flex items-baseline justify-between text-[14px]">
            <span className="font-medium">{n}</span><span className="tabular-nums font-medium">{v} %</span>
          </div>
          <div className="mt-2 h-2.5 rounded-full" style={{ backgroundColor: '#f4f4f5' }}>
            <span className="block h-2.5 rounded-full" style={{ width: `${Math.max(Number(v), 2)}%`, backgroundColor: Number(v) === 100 ? BLUE : '#93c5fd' }} />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between text-[12px]" style={{ color: MUTED }}>
            <span>{c} {sl ? 'zaključenih' : 'decided'}</span><span className="tabular-nums">{m}</span>
          </div>
        </div>
      ))}
    </div>
  )

  /** the quote as the customer receives it */
  const PdfCard = () => (
    <div className="rounded-[24px] bg-white p-7 sm:p-9" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
      <div className="flex items-start justify-between gap-6 pb-5 border-b" style={{ borderColor: HAIR }}>
        <div>
          <p className="text-[17px] font-medium">Okna Novak d.o.o.</p>
          <p className="text-[12px] mt-1" style={{ color: MUTED }}>Celovška cesta 120, 1000 Ljubljana · SI12345678</p>
        </div>
        <div className="text-right">
          <p className="text-[12px]" style={{ color: MUTED }}>{sl ? 'Ponudba' : 'Quote'}</p>
          <p className="text-[17px] font-medium tabular-nums">P-2026-0031</p>
        </div>
      </div>
      <div className="py-5 flex gap-5 border-b" style={{ borderColor: HAIR }}>
        <WindowDrawing template="double_mullion" width={1800} height={1400} size={96} />
        <div className="min-w-0 flex-1 text-[13px]">
          <p className="font-medium text-[14px]">{sl ? '1 · Dvokrilno okno s stebričkom' : '1 · Двое Double sash with mullion'}</p>
          <p className="mt-1" style={{ color: MUTED }}>1800 × 1400 mm · PVC 82 mm · {sl ? 'Antracit / bela' : 'Anthracite / white'} · Ug 0,7</p>
          <p className="mt-0.5" style={{ color: MUTED }}>{sl ? 'Kip in odpiranje levo, fiksno desno · roleta' : 'Tilt and turn left, fixed right · roller shutter'}</p>
        </div>
        <div className="text-right text-[14px] font-medium tabular-nums">1.284,00 €</div>
      </div>
      <div className="py-5 flex gap-5 border-b" style={{ borderColor: HAIR }}>
        <WindowDrawing template="tilt_turn" width={900} height={1400} size={96} />
        <div className="min-w-0 flex-1 text-[13px]">
          <p className="font-medium text-[14px]">{sl ? '2 · Enokrilno okno' : '2 · Single sash'}</p>
          <p className="mt-1" style={{ color: MUTED }}>900 × 1400 mm · PVC 82 mm · {sl ? 'Bela' : 'White'} · Ug 0,7</p>
          <p className="mt-0.5" style={{ color: MUTED }}>{sl ? 'Kip in odpiranje desno · notranja polica' : 'Tilt and turn right · inside sill'}</p>
        </div>
        <div className="text-right text-[14px] font-medium tabular-nums">612,40 €</div>
      </div>
      <dl className="mt-5 ml-auto max-w-[280px] text-[13px] tabular-nums space-y-1.5">
        <div className="flex justify-between"><dt style={{ color: MUTED }}>{sl ? 'Skupaj postavke' : 'Items'}</dt><dd>1.896,40 €</dd></div>
        <div className="flex justify-between"><dt style={{ color: MUTED }}>{sl ? 'Popust 5 %' : 'Discount 5 %'}</dt><dd>− 94,82 €</dd></div>
        <div className="flex justify-between"><dt style={{ color: MUTED }}>{sl ? 'DDV 22 %' : 'VAT 22 %'}</dt><dd>396,35 €</dd></div>
        <div className="flex justify-between pt-2 border-t text-[16px] font-medium" style={{ borderColor: HAIR }}>
          <dt>{sl ? 'Za plačilo' : 'Total'}</dt><dd>2.197,93 €</dd>
        </div>
      </dl>
    </div>
  )

  /* ── content ────────────────────────────────────────────────────── */
  const audience = [
    { icon: Calculator, t: sl ? 'Proizvajalci oken' : 'Window makers', d: sl ? 'Profili po tekočem metru, okovje po krilu, delo in marža — kalkulacija kot v proizvodnji.' : 'Profiles per metre, hardware per sash, labour and margin — a calculation like the workshop does it.' },
    { icon: Ruler, t: sl ? 'Monterji in trgovci' : 'Fitters and dealers', d: sl ? 'Cenik dobavitelja z vašo maržo, montaža, odvoz in police kot storitve na ponudbi.' : 'Your supplier list with your margin, installation, disposal and sills as services on the quote.' },
    { icon: Users, t: sl ? 'Ekipe z več prodajalci' : 'Teams with several sellers', d: sl ? 'Vsaka ponudba ima odgovorno osebo, zgodovino sprememb in status, ki ga vidijo vsi.' : 'Every quote has an assignee, a history of changes and a status everyone can see.' },
  ]

  const statuses = [
    { i: Inbox, t: sl ? 'Povpraševanje' : 'Enquiry' }, { i: Pencil, t: sl ? 'Osnutek' : 'Draft' },
    { i: FileText, t: sl ? 'Izdano' : 'Issued' }, { i: Send, t: sl ? 'Poslano' : 'Sent' },
    { i: Download, t: sl ? 'Preneseno' : 'Downloaded' }, { i: Ruler, t: sl ? 'Izmera' : 'Measurement' },
    { i: Trophy, t: sl ? 'Pridobljeno' : 'Won' }, { i: X, t: sl ? 'Izgubljeno' : 'Lost' },
  ]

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

  const steps = [
    { n: '01', t: sl ? 'Vnesete svoj cenik' : 'Enter your price list', d: sl ? 'Skupine izdelkov, profili, barve, stekla, okovje, kljuke, police, senčila in storitve — z nabavnimi cenami in maržo. Pri vnosu vam pomagamo.' : 'Product groups, profiles, colours, glass, hardware, handles, sills, shading and services — with purchase prices and margin. We help you enter it.' },
    { n: '02', t: sl ? 'Objavite konfigurator' : 'Publish the configurator', d: sl ? 'Povezavo dodate na svojo spletno stran. Izberete, ali stranka vidi cene in ali dobi ponudbo takoj ali odda povpraševanje.' : 'Add the link to your website. You choose whether the customer sees prices and whether they get the offer at once or send an enquiry.' },
    { n: '03', t: sl ? 'Izdajate ponudbe' : 'Issue the quotes', d: sl ? 'Povpraševanje pregledate, popravite pozicije, ponudbo izdate in jo spremljate po statusih do naročila.' : 'Review the enquiry, adjust the positions, issue the quote and follow it through the statuses to the order.' },
  ]

  const grid = [
    { icon: MonitorSmartphone, t: sl ? 'Konfigurator na vaši povezavi' : 'A configurator at your link', d: sl ? 'Svoja stran z vašim logotipom, barvo in kontakti, ki jo dodate na obstoječo spletno stran.' : 'Its own page with your logo, colour and contacts, added to your existing site.' },
    { icon: Ruler, t: sl ? 'Mere in odpiranje po krilih' : 'Sizes and opening per sash', d: sl ? 'Širine kril, nadsvetloba, spodnji del, fiksna polja, kip, odpiranje, drsna in strešna okna.' : 'Sash widths, top lights, bottom panels, fixed fields, tilt, turn, sliding and roof windows.' },
    { icon: Calculator, t: sl ? 'Kalkulacija iz osnovnih podatkov' : 'A calculation from the base data', d: sl ? 'Profili po metru, steklo po m², okovje po krilu, delo in marža — vsaka vrstica razložena.' : 'Profiles per metre, glass per m², hardware per sash, labour and margin — every line explained.' },
    { icon: FileText, t: sl ? 'PDF ponudba z risbami' : 'A PDF quote with drawings', d: sl ? 'Vsaka pozicija z risbo, merami, izbirami in ceno, v glavi vašega dokumenta.' : 'Every position with a drawing, sizes, choices and price, under your letterhead.' },
    { icon: History, t: sl ? 'Zgodovina vsake ponudbe' : 'A history on every quote', d: sl ? 'Kdo je kaj spremenil in kdaj. Zapisa ni mogoče urediti ali izbrisati.' : 'Who changed what and when. The record cannot be edited or deleted.' },
    { icon: BarChart3, t: sl ? 'Poročila po kanalih' : 'Reports by channel', d: sl ? 'Uspešnost zaključenih ponudb, vrednost po skupinah izdelkov, primerjava s prejšnjim obdobjem.' : 'Win rate of decided quotes, value by product group, a comparison with the period before.' },
    { icon: Users, t: sl ? 'Stranke in uporabniki' : 'Customers and users', d: sl ? 'Podjetja in fizične osebe, odgovorne osebe, pravice po modulih, vabila po e-pošti.' : 'Companies and private customers, assignees, permissions per module, e-mail invitations.' },
    { icon: Layers, t: sl ? 'Strešna okna kot katalog' : 'Roof windows as a catalogue', d: sl ? 'Modeli, mere, obrobe in montažne storitve na kos, s prodajnimi cenami brez marže.' : 'Models, sizes, flashings and per-piece installation, at sale prices without margin.' },
    { icon: Globe, t: sl ? 'Slovensko in angleško' : 'Slovenian and English', d: sl ? 'Aplikacija, konfigurator in ponudbe v obeh jezikih, z enim klikom.' : 'The app, the configurator and the quotes in both languages, one click apart.' },
  ]

  const faq = [
    { q: sl ? 'Ali moram zamenjati spletno stran?' : 'Do I need to replace my website?',
      a: sl ? 'Ne. Konfigurator je svoja stran na povezavi, ki jo objavite — dodate jo kot gumb ali povezavo na obstoječo stran.' : 'No. The configurator is its own page at a link you publish — you add it as a button or a link on your existing site.' },
    { q: sl ? 'Ali stranka vidi moje cene?' : 'Does the customer see my prices?',
      a: sl ? 'Samo če tako izberete. Na voljo so štiri različice: s cenami ali brez, s povpraševanjem ali s takojšnjo ponudbo v PDF.' : 'Only if you choose so. Four variants: with or without prices, ending in an enquiry or an instant PDF offer.' },
    { q: sl ? 'Kako vem, da je cena pravilna?' : 'How do I know the price is right?',
      a: sl ? 'Pri vsaki postavki piše, iz katerih dolžin, površin in cen je sestavljena, zato jo lahko preverite na papirju.' : 'Every line shows the lengths, areas and prices behind it, so you can check it on paper.' },
    { q: sl ? 'Kaj pa strešna okna, senčila in police?' : 'What about roof windows, shading and sills?',
      a: sl ? 'Strešna okna so katalog z merami, obrobami in montažo na kos. Senčila, komarniki in police so del konfiguracije okna.' : 'Roof windows are a catalogue with sizes, flashings and per-piece installation. Shading, screens and sills are part of the window.' },
    { q: sl ? 'Koliko ljudi lahko dela v aplikaciji?' : 'How many people can work in it?',
      a: sl ? 'Kolikor jih potrebujete. Vsak ima svoj račun in pravice po modulih, vsaka ponudba pa odgovorno osebo.' : 'As many as you need. Everyone has their own account and permissions per module, and every quote has an assignee.' },
    { q: sl ? 'Kako začnem?' : 'How do I start?',
      a: sl ? 'Odprete račun, vnesete cenik in objavite konfigurator. Pri vnosu cenika vam pomagamo, da so prve ponudbe takoj prave.' : 'Open an account, enter your price list and publish the configurator. We help with the price list so the first quotes are right away correct.' },
  ]

  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      {/* ══ navbar: on the green, then light ══════════════════════════ */}
      <header className="sticky top-0 z-40 transition-colors duration-300"
        style={scrolled
          ? { backgroundColor: 'rgba(255,255,255,0.68)', backdropFilter: 'blur(18px) saturate(150%)', WebkitBackdropFilter: 'blur(18px) saturate(150%)', borderBottom: '1px solid transparent' }
          : { backgroundColor: 'transparent', borderBottom: '1px solid transparent' }}>
        <div className={`${WRAP} h-16 sm:h-20 flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-8 min-w-0">
            <Link to="/" className="shrink-0" onClick={e => {
              e.preventDefault()
              // the address keeps the last anchor otherwise, and a reload would drop the reader back down the page
              window.history.replaceState(null, '', window.location.pathname + window.location.search)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}><AppLogo size="md" showName /></Link>
            <nav className="hidden lg:flex items-center gap-7">
              {([['/demo/konfigurator', 'Konfigurator', 'Configurator'],
                 ['#ponudbe', 'Ponudbe', 'Quotes'],
                 ['#kalkulacija', 'Kalkulacija', 'Calculation'],
                 ['#porocila', 'Poročila', 'Reports'],
                 ['#cena', 'Cena', 'Pricing']] as const).map(([href, s, e]) => (
                <a key={href} href={href} className="text-[15px] font-medium whitespace-nowrap transition-opacity hover:opacity-60" style={{ color: INK }}>
                  {sl ? s : e}
                </a>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-1 sm:gap-3">
            <LangMenu lang={sl ? 'sl' : 'en'} setLang={setLang} onDark={false} />
            <Link to="/login" className="hidden sm:inline-flex h-10 px-3 items-center rounded-lg text-[15px] font-medium transition-colors"
              style={{ color: INK }}>{sl ? 'Prijava' : 'Log in'}</Link>
            <Cta to="/register" tone="ink" small>{sl ? 'Preizkusite' : 'Try it'}</Cta>
          </div>
        </div>
      </header>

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
            <div>
              <span className="inline-flex items-center h-[42px] px-7 rounded-full text-[17px] font-medium"
                style={{ color: INK, border: '1px solid #7fb0ef', backgroundColor: 'rgba(255,255,255,0.90)' }}>
                {sl ? 'Platforma za ponudnike oken' : 'The platform for window suppliers'}
              </span>
              <h1 className="mt-10 sm:mt-12 text-[34px] leading-[1.08] sm:text-[58px] sm:leading-[1.05] lg:text-[74px] lg:leading-[1.03] tracking-[-0.036em]" style={{ color: INK, fontWeight: 400 }}>
                {sl ? <>Spletni konfigurator{' '}<br className="hidden sm:inline" />oken in avtomatizirana{' '}<br className="hidden sm:inline" />priprava ponudb</> : <>Online window{' '}<br className="hidden sm:inline" />configurator and{' '}<br className="hidden sm:inline" />automatic quotes</>}
              </h1>
              {/* the reference stacks short lines here rather than running a paragraph */}
              <p className="mt-7 text-[19px] leading-[1.55] sm:text-[21px] sm:leading-[1.5] max-w-[46ch]" style={{ color: INK, fontWeight: 450 }}>
                {sl ? 'Stranke lahko same skonfigurirajo okna na vaši spletni strani. Fenestio samodejno izračuna cene, ter pošlje informativno ponudbo vaši stranki.'
                    : 'Customers can configure the windows themselves on your website. Fenestio prices them automatically and sends your customer an informative offer.'}
              </p>
              <div className="mt-10 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-7">
                <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
                <a href="#konfigurator" className="inline-flex h-12 items-center gap-2 text-[16px] font-medium transition-opacity hover:opacity-60" style={{ color: INK }}>
                  {sl ? 'Oglejte si konfigurator' : 'See the configurator'}<ArrowRight className="w-[18px] h-[18px]" />
                </a>
              </div>
            </div>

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
              <h3 className="text-[26px] leading-9 sm:text-[34px] sm:leading-10 font-medium tracking-[-0.022em]">{sl ? 'Brez Fenestia' : 'Without Fenestio'}</h3>
              <ul className="mt-6 space-y-3.5">
                {before.map(x => (
                  <li key={x} className={`flex items-start gap-3 ${BODY}`} style={{ color: MUTED }}>
                    <X className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: 'rgba(4,24,24,0.35)' }} />{x}
                  </li>
                ))}
              </ul>
            </div></Reveal>
            <Reveal className="h-full"><div className="rounded-[24px] p-8 sm:p-10 h-full" style={{ backgroundColor: PANEL }}>
              <h3 className="text-[26px] leading-9 sm:text-[34px] sm:leading-10 font-medium tracking-[-0.022em]">{sl ? 'S Fenestiem' : 'With Fenestio'}</h3>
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
        <h2 className="mx-auto max-w-[22ch] text-center text-[36px] leading-[1.1] sm:text-[48px] sm:leading-[1.08] lg:text-[56px] tracking-[-0.03em]" style={{ color: INK }}>
          {sl ? 'Ena platforma za celoten prodajni proces' : 'One platform for the whole sales process'}
        </h2>
        <p className="mx-auto mt-8 max-w-[104ch] text-center text-[18px] leading-[1.55] sm:text-[20px]" style={{ color: INK, fontWeight: 450 }}>
          {sl ? 'Od prvega obiska vaše spletne strani, konfiguracije oken in priprave ponudbe do usklajevanja s stranko ter realizacije prodaje.'
              : 'From the first visit to your website, the window configured and the quote prepared, through to agreeing it with the customer and winning the job.'}
        </p>
        </div>

        <div className="mt-6 sm:mt-10 px-2 sm:px-6 grid gap-12 md:grid-cols-3 md:gap-20 lg:gap-28">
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
            <Reveal key={x.h}>
              <h3 className="text-[24px] leading-9 sm:text-[30px] sm:leading-10 tracking-[-0.022em]">{x.h}</h3>
              <p className="mt-5 text-[17px] leading-[1.6] sm:text-[18px]" style={{ color: INK, fontWeight: 450 }}>{x.p}</p>
            </Reveal>
          ))}
          </div>
        </div>
      </section>

      {/* ══ chapter: the configurator ════════════════════════════════════════════ */}
      <section id="konfigurator" className={`${WRAP} pt-24 sm:pt-32 pb-16 sm:pb-20 scroll-mt-24`}>
        <h2 className="mx-auto max-w-[24ch] text-center text-[32px] leading-[1.12] sm:text-[42px] sm:leading-[1.1] lg:text-[48px] tracking-[-0.028em]">{sl ? 'Naj vaša spletna stran začne prodajati sama' : 'Let your website start doing the selling'}</h2>
      </section>

      {/* ══ Janez's way through, told as you scroll past it ═══════════ */}
      <section>
        <ConfigStory lang={sl ? 'sl' : 'en'} />
      </section>

      {/* ══ four blue cards, each with a small piece of the programme ══ */}
      <section className={`${WRAP} ${SECTION}`}>
        <h2 className="mx-auto text-center text-[32px] leading-[1.12] sm:text-[42px] sm:leading-[1.1] lg:text-[48px] tracking-[-0.028em] mb-16 sm:mb-20" style={{ color: INK }}>
          {sl ? <>Od prvega obiska stranke na vaši spletni strani<br />do realizirane prodaje</> : <>From a customer’s first visit to your website<br />to the realised sale</>}
        </h2>
        <div className="grid gap-6 md:grid-cols-2">

          {/* 1 · the configurator */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="flex-1 min-h-[340px] flex items-center justify-center">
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
                    <span className="text-[12px]" style={{ color: 'rgba(4,24,24,0.66)' }}>{sl ? 'Dvokrilno · 1800 × 1400 mm' : 'Double · 1800 × 1400 mm'}</span>
                    <span className="text-[14px] font-medium tabular-nums" style={{ color: INK }}>615,16 €</span>
                  </div>
                </div>
              </div>
              <h3 className="mt-10 text-[26px] sm:text-[30px] leading-[1.2] tracking-[-0.02em]" style={{ color: INK }}>{sl ? 'Stranka si sama skonfigurira okno' : 'The customer configures the window alone'}</h3>
              <p className="mt-4 text-[17px] leading-[1.6]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Stranka izbere tip okna, število kril, mere, barvo, steklo, rolete in komarnike. Cena se izračunava sproti po vašem ceniku, stranka pa vidi predogled svojega okna, še preden prenese ponudbo.' : 'The customer picks the window type, number of sashes, sizes, colour, glass, blinds and mosquito nets. The price is calculated as they go from your price list, and they see a preview of their window before they download the offer.'}</p>
            </div>
          </Reveal>

          {/* 2 · the quote */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="flex-1 min-h-[340px] flex items-center justify-center">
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
              <p className="mt-4 text-[17px] leading-[1.6]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Iz konfiguracije nastane informativna ponudba z vsemi pozicijami po izboru stranke. Ponudba je pripravljena takoj, po zaključeni konfiguraciji oken, vi pa jo lahko pregledate, dopolnite in dodatno usklajujete.' : 'The configuration becomes an informative offer with every position the customer chose. It is ready as soon as the configuration is finished, and you can review, complete and fine-tune it with the customer.'}</p>
            </div>
          </Reveal>

          {/* 3 · the statuses */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="flex-1 min-h-[340px] flex items-center justify-center">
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
              <p className="mt-4 text-[17px] leading-[1.6]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Znotraj platforme lahko spremljate status vseh izdanih ponudb. Vsaka ponudba ima svoj status, vrednost in odgovorno osebo. Ponudbe lahko pregledujete, urejate in zaključite znotraj aplikacije.' : 'Inside the platform you can follow the status of all issued quotes. Every quote has its own status, value and responsible person. You can review, edit and close every quote.'}</p>
            </div>
          </Reveal>

          {/* 4 · the reports */}
          <Reveal className="h-full">
            <div className="h-full rounded-[28px] p-8 sm:p-10 flex flex-col" style={{ backgroundColor: '#e8f0fe' }}>
              <div className="flex-1 min-h-[340px] flex items-center justify-center">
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
                          <div className="w-full rounded-t-[6px]" style={{ height: `${h}%`, backgroundColor: i === 5 ? '#266df0' : '#d9e6fc' }} />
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
              <p className="mt-4 text-[17px] leading-[1.6]" style={{ color: INK, fontWeight: 450 }}>{sl ? 'Povpraševanja, ponudbe in realizacija so zbrane na enem mestu. Analitika vam pokaže, koliko ponudb je še odprtih, poslovanje po mesecih in kateri kanal prinaša največ povpraševanj.' : 'Enquiries, quotes and sales sit in one place. Analytics shows you how many quotes are still open, business month by month and which channel brings the most enquiries.'}</p>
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
            <Reveal key={x.n} delay={i * 90} className={i > 0 ? 'sm:pl-12 sm:border-l sm:border-[rgba(4,24,24,0.10)]' : ''}>
              <p className="text-[52px] leading-none tracking-[-0.04em] whitespace-nowrap" style={{ color: INK, fontWeight: 400 }}>{x.n}</p>
              <p className="mt-4 text-[16px] leading-[1.5] max-w-[26ch]" style={{ color: MUTED }}>{x.l}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ call to action under the numbers ═══════════════════════════ */}
      <section className={`${WRAP} pb-20 sm:pb-24 flex justify-center`}>
        <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
      </section>

      {/* ══ the CRM, shown in three rows: text and a picture, alternating ══ */}
      <section className="bg-white pt-0 pb-24 sm:pb-32">
        <div className={WRAP}>
          <Reveal><h2 className="text-center text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]" style={{ color: INK }}>
            {sl ? 'Vse, kar potrebujete za učinkovito prodajo oken' : 'Everything you need to sell windows effectively'}
          </h2></Reveal>

          <div className="mt-14 sm:mt-16">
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
                  <div className="w-full rounded-[16px] bg-white p-5 sm:p-7" style={{ boxShadow: SHADOW }}>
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
                            <span className="tabular-nums">{no}</span>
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

      {/* ══ automatic quotes: text and a dark picture, the reference pattern, no section heading ══ */}
      <section className={`${WRAP} py-24 sm:py-32`}>
        <Reveal><div className="grid items-center gap-16 lg:grid-cols-[0.81fr_1fr] lg:gap-20">
          <div>
            <span className="inline-flex items-center h-8 px-4 rounded-full border text-[14px]" style={{ borderColor: HAIR, color: INK }}>
              {sl ? 'Samodejne ponudbe' : 'Automatic quotes'}
            </span>
            <h3 className="mt-8 text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] tracking-[-0.028em]" style={{ color: INK }}>
              {sl ? 'Ponudba stranki v nekaj sekundah, brez ročnega dela' : 'A quote for your customer in seconds, with no manual work'}
            </h3>
            <p className="mt-6 text-[17px] leading-[1.6] max-w-[46ch]" style={{ color: MUTED }}>
              {sl ? 'Ko stranka konča konfiguracijo, Fenestio izračuna ceno in ji pošlje informativno ponudbo v PDF. Vi dobite povpraševanje v aplikaciji in ga lahko takoj potrdite.'
                  : 'When a customer finishes the configuration, Fenestio calculates the price and sends them an informative PDF quote. You get the enquiry in the app and can confirm it straight away.'}
            </p>
            <div className="mt-10">
              <Cta to="/demo/konfigurator" tone="ink">{sl ? 'Oglejte si demo' : 'See the demo'}</Cta>
            </div>
          </div>

          <div className="relative w-full aspect-[7/4] rounded-[24px] p-5 sm:p-10 flex items-center justify-center" style={{ backgroundColor: PANEL }}>
            <div className="w-full rounded-[16px] bg-white p-6 sm:p-8" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-medium" style={{ color: INK }}>{sl ? 'Informativna ponudba' : 'Informative quote'}</span>
                <span className="rounded-full px-2.5 py-1 text-[12px] font-medium" style={{ backgroundColor: '#e7f6ed', color: '#267a47' }}>{sl ? 'Poslano' : 'Sent'}</span>
              </div>
              <div className="mt-6 space-y-3">
                <div className="h-3 w-full rounded-full" style={{ backgroundColor: '#eef1f6' }} />
                <div className="h-3 w-[70%] rounded-full" style={{ backgroundColor: '#eef1f6' }} />
                <div className="h-3 w-[85%] rounded-full" style={{ backgroundColor: '#eef1f6' }} />
              </div>
              <div className="mt-8 flex items-center justify-between border-t pt-5" style={{ borderColor: HAIR }}>
                <span className="text-[14px]" style={{ color: MUTED }}>{sl ? 'Skupaj z DDV' : 'Total incl. VAT'}</span>
                <span className="text-[22px] font-medium tabular-nums" style={{ color: INK }}>{sl ? '585,71 €' : '585.71 €'}</span>
              </div>
            </div>
          </div>
        </div></Reveal>
      </section>

      {/* ══ heading for the configurator, under the call to action ══ */}
      <section className={`${WRAP} pt-4 pb-6`}>
        <h2 className="mx-auto text-center text-[32px] leading-[1.12] sm:text-[42px] sm:leading-[1.1] lg:text-[48px] tracking-[-0.028em]" style={{ color: INK }}>
          {sl ? 'Kako izgleda konfigurator za vašo stranko' : 'What the configurator looks like for your customer'}
        </h2>
        <p className="mx-auto mt-5 max-w-[60ch] text-center text-[17px] leading-[1.6]" style={{ color: MUTED }}>
          {sl ? 'Sodoben CRM sistem za ponudbe. Kanban pogled vam pokaže, kje je vsaka ponudba, od novega povpraševanja do potrjene prodaje.' : 'A modern CRM for quotes. The kanban view shows you where every quote stands, from a new enquiry to a confirmed sale.'}
        </p>
        <div className="mx-auto mt-16 max-w-[1180px] grid gap-6 md:grid-cols-3">
          <div className="rounded-[24px] p-5" style={{ backgroundColor: '#f4f7fd' }}>
            <div className="flex items-center justify-between px-2 pb-5 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#266df0' }} />
                <p className="text-[15px] font-medium" style={{ color: INK }}>{sl ? 'Novo povpraševanje' : 'New enquiry'}</p>
              </div>
              <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white px-2 text-[12px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>2</span>
            </div>
            <div className="rounded-[18px] bg-white p-5 mb-3" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium tabular-nums" style={{ color: INK }}>P-2026-0030</p>
                <span className="inline-flex h-6 items-center px-2.5 rounded-full text-[11px] font-medium" style={{ backgroundColor: '#e8f0fe', color: '#266df0' }}>{sl ? 'Novo' : 'New'}</span>
              </div>
              <p className="mt-2 text-[13px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>2.478 €</p>
            </div>
            <div className="rounded-[18px] bg-white p-5 mb-3" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium tabular-nums" style={{ color: INK }}>P-2026-0032</p>
                <span className="inline-flex h-6 items-center px-2.5 rounded-full text-[11px] font-medium" style={{ backgroundColor: '#e8f0fe', color: '#266df0' }}>{sl ? 'Novo' : 'New'}</span>
              </div>
              <p className="mt-2 text-[13px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>1.936 €</p>
            </div>
          </div>
          <div className="rounded-[24px] p-5" style={{ backgroundColor: '#f4f7fd' }}>
            <div className="flex items-center justify-between px-2 pb-5 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#8a97ab' }} />
                <p className="text-[15px] font-medium" style={{ color: INK }}>{sl ? 'Poslano' : 'Sent'}</p>
              </div>
              <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white px-2 text-[12px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>1</span>
            </div>
            <div className="rounded-[18px] bg-white p-5 mb-3" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium tabular-nums" style={{ color: INK }}>P-2026-0031</p>
                <span className="inline-flex h-6 items-center px-2.5 rounded-full text-[11px] font-medium" style={{ backgroundColor: '#f1f3f7', color: '#4a5566' }}>{sl ? 'Poslano' : 'Sent'}</span>
              </div>
              <p className="mt-2 text-[13px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>14.457 €</p>
            </div>
          </div>
          <div className="rounded-[24px] p-5" style={{ backgroundColor: '#f4f7fd' }}>
            <div className="flex items-center justify-between px-2 pb-5 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#267a47' }} />
                <p className="text-[15px] font-medium" style={{ color: INK }}>{sl ? 'Potrjeno' : 'Confirmed'}</p>
              </div>
              <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white px-2 text-[12px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>1</span>
            </div>
            <div className="rounded-[18px] bg-white p-5 mb-3" style={{ boxShadow: SHADOW }}>
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium tabular-nums" style={{ color: INK }}>P-2026-0029</p>
                <span className="inline-flex h-6 items-center px-2.5 rounded-full text-[11px] font-medium" style={{ backgroundColor: '#e7f6ed', color: '#267a47' }}>{sl ? 'Potrjeno' : 'Confirmed'}</span>
              </div>
              <p className="mt-2 text-[13px] tabular-nums" style={{ color: 'rgba(4,24,24,0.56)' }}>6.654 €</p>
            </div>
          </div>
        </div>
      </section>

      {/* ══ configurator ══════════════════════════════════════════════ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
          <div className="max-w-[52ch]">
            <h2 className={H2}>{sl ? 'Stranka sestavi okno, vi dobite povpraševanje' : 'The customer builds the window, you get the enquiry'}</h2>
            <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Konfigurator je svoja stran na povezavi, ki jo objavite. Stranka izbere izdelek, število kril, profil, barvo, steklo, mere, odpiranje, okovje in senčila — vse po vašem ceniku in z vašim logotipom.'
                  : 'The configurator is its own page at a link you publish. The customer picks the product, the number of sashes, profile, colour, glass, sizes, opening, hardware and shading — all from your price list, under your logo.'}
            </p>
            <ul className="mt-7 space-y-3">
              {(sl ? ['Korak za korakom, brez obrazcev', 'S cenami ali brez — izberete sami', 'Povpraševanje ali takojšnja ponudba v PDF', 'Deluje na telefonu']
                   : ['Step by step, no forms', 'With or without prices — your choice', 'An enquiry or an instant PDF offer', 'Works on a phone']).map(x => (
                <li key={x} className={`flex items-start gap-3 ${BODY}`}>
                  <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: '#00a35f' }} />{x}
                </li>
              ))}
            </ul>
          </div>
          <Shot src="/slike/konfigurator-izbira.jpg" alt={sl ? 'Izbira izdelka v konfiguratorju' : 'Choosing the product in the configurator'} />
        </div>

        <div className="mt-20 sm:mt-28 grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
          <Reveal className="lg:order-2"><PositionCard /></Reveal>
          <div className="max-w-[52ch] lg:order-1">
            <Tag>{sl ? 'Mere in cena v živo' : 'Sizes and a live price'}</Tag>
            <h2 className={`mt-6 ${H2}`}>{sl ? 'Cena se spreminja, ko stranka izbira' : 'The price moves as the customer chooses'}</h2>
            <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Mere so omejene na to, kar znate izdelati, vsaka izbira pa takoj premakne ceno — iz vašega cenika, z vašo maržo. Stranka vidi, koliko stane, še preden odda povpraševanje.'
                  : 'The sizes are limited to what you can make, and every choice moves the price at once — from your list, with your margin. The customer sees the cost before sending the enquiry.'}
            </p>
          </div>
        </div>
      </section>

      {/* ══ four panels, the reference pattern: the work at the top, the words below ══ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="max-w-[48ch]">
          <Eyebrow>{sl ? 'Delo, ki ga prevzame' : 'The work it takes over'}</Eyebrow>
          <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Štiri stvari, ki jih danes delate ročno' : 'Four things you still do by hand'}</h2>
        </div>
        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          {/* 1 — the calculation */}
          <div className="rounded-[24px] p-7 sm:p-9" style={{ backgroundColor: PANEL }}>
            <div className="rounded-[16px] bg-white p-5 text-[13px] leading-6 tabular-nums" style={{ boxShadow: SHADOW }}>
              {[[sl ? 'Okvir' : 'Frame', '2×(1800+1400) + 6 %', '6,784 m', '105,15 €'],
                [sl ? 'Krila' : 'Sashes', '2×(805+1276)', '4,412 m', '78,31 €'],
                [sl ? 'Steklo' : 'Glass', '675×1146 + 815×1286', '1,822 m²', '58,29 €']].map(([a, b, c, d]) => (
                <div key={a} className="grid grid-cols-[72px_minmax(0,1fr)_64px_64px] gap-x-3 py-1">
                  <span className="font-medium">{a}</span><span className="truncate" style={{ color: MUTED }}>{b}</span>
                  <span className="text-right" style={{ color: MUTED }}>{c}</span><span className="text-right font-medium">{d}</span>
                </div>
              ))}
              <div className="mt-2 pt-2 flex justify-between border-t" style={{ borderColor: HAIR }}>
                <span style={{ color: MUTED }}>{sl ? 'Prodajna cena' : 'Sale price'}</span><span className="font-medium">576,12 €</span>
              </div>
            </div>
            <h3 className={`mt-8 ${H3}`}>{sl ? 'Računanje cene vsakega okna' : 'Pricing every window by hand'}</h3>
            <p className={`mt-3 ${BODY}`} style={{ color: MUTED }}>
              {sl ? 'Dolžine profilov, površina stekla, okovje po krilu in delo — izračunano iz vašega cenika, z vsako vrstico razloženo.'
                  : 'Profile lengths, glass area, hardware per sash and labour — worked out from your price list, with every line explained.'}
            </p>
          </div>

          {/* 2 — the enquiry */}
          <div className="rounded-[24px] p-7 sm:p-9" style={{ backgroundColor: PANEL }}>
            <div className="rounded-[16px] bg-white p-5 flex items-center gap-5" style={{ boxShadow: SHADOW }}>
              <WindowDrawing template="double_mullion" width={1800} height={1400} size={92} />
              <div className="min-w-0 text-[13px]">
                <p className="font-medium text-[14px]">{sl ? 'Dvokrilno okno s stebričkom' : 'Double sash with mullion'}</p>
                <p className="mt-1" style={{ color: MUTED }}>1800 × 1400 mm · PVC 82 mm · Ug 0,7</p>
                <p className="mt-1" style={{ color: MUTED }}>{sl ? 'Kip in odpiranje levo · roleta' : 'Tilt and turn left · roller shutter'}</p>
                <p className="mt-2 font-medium text-[15px]">1.284,00 €</p>
              </div>
            </div>
            <h3 className={`mt-8 ${H3}`}>{sl ? 'Prepisovanje povpraševanj' : 'Retyping the enquiry'}</h3>
            <p className={`mt-3 ${BODY}`} style={{ color: MUTED }}>
              {sl ? 'Povpraševanje pride kot pozicija z risbo, merami in izbirami — odprete jo in uredite, ne tipkate na novo.'
                  : 'The enquiry arrives as a position with a drawing, sizes and choices — you open and adjust it instead of typing it again.'}
            </p>
          </div>

          {/* 3 — where the quote stands */}
          <div className="rounded-[24px] p-7 sm:p-9" style={{ backgroundColor: PANEL }}>
            <div className="rounded-[16px] bg-white p-5" style={{ boxShadow: SHADOW }}>
              <div className="grid grid-cols-3 gap-3">
                {[{ n: sl ? 'Poslano' : 'Sent', c: '#215bcf', bg: '#e5eeff', v: '14.457 €', q: '7' },
                  { n: sl ? 'Izmera' : 'Measurement', c: '#8a6100', bg: '#fef3cd', v: '2.478 €', q: '3' },
                  { n: sl ? 'Pridobljeno' : 'Won', c: '#267a47', bg: '#dbfce7', v: '6.654 €', q: '3' }].map(col => (
                  <div key={col.n} className="rounded-xl p-3" style={{ backgroundColor: '#f7f7f7' }}>
                    <span className="inline-flex items-center h-6 px-2 rounded-md text-[11px] font-medium" style={{ color: col.c, backgroundColor: col.bg }}>{col.n}</span>
                    <p className="mt-2.5 text-[15px] font-medium tabular-nums">{col.v}</p>
                    <p className="text-[12px]" style={{ color: MUTED }}>{col.q} {sl ? 'ponudb' : 'quotes'}</p>
                  </div>
                ))}
              </div>
            </div>
            <h3 className={`mt-8 ${H3}`}>{sl ? 'Iskanje, kje je katera ponudba' : 'Hunting for where a quote stands'}</h3>
            <p className={`mt-3 ${BODY}`} style={{ color: MUTED }}>
              {sl ? 'Vsaka ponudba ima status, vrednost in odgovorno osebo. Vsota po stolpcu pove, koliko je v igri.'
                  : 'Every quote has a status, a value and an assignee, and the sum above each column says how much is in play.'}
            </p>
          </div>

          {/* 4 — where the work comes from */}
          <div className="rounded-[24px] p-7 sm:p-9" style={{ backgroundColor: PANEL }}>
            <div className="rounded-[16px] bg-white p-5" style={{ boxShadow: SHADOW }}>
              {[[sl ? 'Priporočilo' : 'Referral', 100], ['Google', 50], ['Instagram', 33], ['Facebook', 0]].map(([n, v]) => (
                <div key={n as string} className="flex items-center gap-3 py-1.5 text-[13px]">
                  <span className="w-20 shrink-0 truncate font-medium">{n}</span>
                  <span className="flex-1 h-2 rounded-full" style={{ backgroundColor: '#f4f4f5' }}>
                    <span className="block h-2 rounded-full" style={{ width: `${Math.max(Number(v), 2)}%`, backgroundColor: Number(v) === 100 ? BLUE : '#93c5fd' }} />
                  </span>
                  <span className="w-10 text-right tabular-nums">{v} %</span>
                </div>
              ))}
            </div>
            <h3 className={`mt-8 ${H3}`}>{sl ? 'Ugibanje, kateri oglas se izplača' : 'Guessing which advert pays off'}</h3>
            <p className={`mt-3 ${BODY}`} style={{ color: MUTED }}>
              {sl ? 'Vsako povpraševanje nosi svoj kanal, poročilo pa pokaže, kolikšen delež zaključenih ponudb po njem dobite.'
                  : 'Every enquiry carries its channel, and the report shows the share of its decided quotes you actually win.'}
            </p>
          </div>
        </div>
      </section>

      {/* ══ what the configurator comes to, in three numbers ════════ */}
      <section className={`${WRAP} pb-4`}>
        <div className="mx-auto max-w-[1180px] grid gap-10 sm:grid-cols-3 sm:gap-12">
          {([
            { n: '15', l: sl ? 'korakov od izbire izdelka do oddanega povpraševanja' : 'steps from picking the product to sending the enquiry' },
            { n: sl ? '24 ur' : '24 hours', l: sl ? 'na dan sprejema povpraševanja — tudi ponoči in čez vikend' : 'a day taking enquiries — at night and at the weekend too' },
            { n: sl ? '5 minut' : '5 minutes', l: sl ? 'od obiska stranke na vaši spletni strani do ponudbe' : 'from the customer landing on your website to the offer' },
          ] as const).map((x, i) => (
            <Reveal key={x.n} delay={i * 90} className={i > 0 ? 'sm:pl-12 sm:border-l sm:border-[rgba(4,24,24,0.10)]' : ''}>
              <p className="text-[44px] leading-none tracking-[-0.04em] whitespace-nowrap" style={{ color: INK, fontWeight: 400 }}>{x.n}</p>
              <p className="mt-4 text-[15px] leading-[1.5] max-w-[28ch]" style={{ color: MUTED }}>{x.l}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ chapter: the quotes ════════════════════════════════════════════ */}
      <section id="ponudbe" className={`${WRAP} pt-24 sm:pt-32 pb-2 scroll-mt-24`}>
        <h2 className="mx-auto max-w-[24ch] text-center text-[32px] leading-[1.12] sm:text-[42px] sm:leading-[1.1] lg:text-[48px] tracking-[-0.028em]">{sl ? 'Od povpraševanja do izdane ponudbe' : 'From the enquiry to the issued quote'}</h2>
      </section>

      {/* ══ quotes ════════════════════════════════════════════════════ */}
      <section style={{ backgroundColor: PANEL }}>
        <div className={`${WRAP} ${SECTION}`}>
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
            <div className="max-w-[52ch]">
              <h2 className={H2}>{sl ? 'Vidite, kje stoji vsaka ponudba' : 'See where every quote stands'}</h2>
              <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
                {sl ? 'Ponudbo premaknete z vlečenjem iz stolpca v stolpec, vrednost in število pa se seštevata nad vsakim stolpcem. Enako lahko delate v seznamu, če vam je bližje.'
                    : 'Drag a quote from column to column; the value and the count add up above each one. The same work can be done in a list, if that suits you better.'}
              </p>
            </div>
            <Reveal><BoardCard /></Reveal>
          </div>

          <div className="mt-20 sm:mt-28 grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
            <HistoryCard />
            <div className="max-w-[52ch]">
              <Tag>{sl ? 'Zgodovina' : 'History'}</Tag>
              <h2 className={`mt-6 ${H2}`}>{sl ? 'Kdo je kaj spremenil in kdaj' : 'Who changed what, and when'}</h2>
              <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
                {sl ? 'Vsaka ponudba ima svojo časovnico: nastanek, shranjene spremembe z vrednostjo prej in potem, prehode med statusi, priloge in zamenjavo odgovorne osebe. Zapisa ni mogoče urediti ali izbrisati — tudi vam ne.'
                    : 'Every quote keeps its own timeline: when it was made, saved edits with the value before and after, the moves between statuses, attachments and a change of assignee. The record cannot be edited or deleted — not even by you.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ══ statuses ══════════════════════════════════════════════════ */}
      <section style={{ backgroundColor: DARK, color: ON_DARK }}>
        <div className={`${WRAP} py-16 sm:py-20`}>
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-[40ch]">
              <Eyebrow on="dark">{sl ? 'Pot ponudbe' : 'The path of a quote'}</Eyebrow>
              <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Osem statusov, nobenega ugibanja' : 'Eight statuses, no guessing'}</h2>
            </div>
            <p className="text-[15px] leading-6 max-w-[42ch]" style={{ color: ON_DARK_MUTED }}>
              {sl ? 'Vsak status ima svojo barvo in svoje dejanje. Vrednost in število se seštevata nad stolpcem, prehodi pa se zapišejo v zgodovino.'
                  : 'Every status has its own colour and its own action. Value and count add up above the column, and the moves are written into the history.'}
            </p>
          </div>
          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {statuses.map(s => (
              <div key={s.t} className="rounded-2xl px-4 py-5 text-center" style={{ backgroundColor: 'rgba(223,249,249,0.06)', border: `1px solid ${ON_DARK_HAIR}` }}>
                <s.i className="w-5 h-5 mx-auto" style={{ color: LIME }} strokeWidth={1.6} />
                <p className="mt-3 text-[14px] font-medium">{s.t}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ the pdf quote ═════════════════════════════════════════════ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
          <PdfCard />
          <div className="max-w-[52ch]">
            <Tag>{sl ? 'Dokument' : 'The document'}</Tag>
            <h2 className={`mt-6 ${H2}`}>{sl ? 'Ponudba, ki jo stranka razume' : 'A quote the customer understands'}</h2>
            <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Vsaka pozicija ima risbo, mere in izbire, zraven pa ceno. Spodaj popust, DDV in znesek za plačilo, zgoraj pa vaši podatki in številka ponudbe.'
                  : 'Every position carries a drawing, its sizes and choices, with the price beside it. The discount, VAT and the amount due sit at the bottom, your details and the quote number at the top.'}
            </p>
            <ul className="mt-7 space-y-3">
              {(sl ? ['Vaša glava dokumenta in podatki podjetja', 'Plačilni pogoji, rok izvedbe in veljavnost', 'Cena z avansom in brez njega', 'Prenos v PDF z enim klikom']
                   : ['Your letterhead and company details', 'Payment terms, lead time and validity', 'The price with and without an advance', 'Download as PDF in one click']).map(x => (
                <li key={x} className={`flex items-start gap-3 ${BODY}`}>
                  <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: '#00a35f' }} />{x}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ══ reports ═══════════════════════════════════════════════════ */}
      <section id="porocila" className="scroll-mt-24" style={{ backgroundColor: SOFT }}>
        <div className={`${WRAP} ${SECTION}`}>
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
            <div className="max-w-[52ch]">
              <Tag>{sl ? 'Poročila' : 'Reports'}</Tag>
              <h2 className={`mt-6 ${H2}`}>{sl ? 'Kateri kanal vam prinese posle' : 'Which channel brings the jobs'}</h2>
              <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
                {sl ? 'Odprte, dobljene in izgubljene ponudbe s primerjavo s prejšnjim obdobjem, cel lijak po statusih, vrednost po skupinah izdelkov in uspešnost po prodajnih kanalih.'
                    : 'Open, won and lost quotes compared with the period before, the whole funnel by status, value by product group and the win rate per sales channel.'}
              </p>
            </div>
            <Shot src="/slike/porocila-kartice.jpg" alt={sl ? 'Poročila' : 'Reports'} />
          </div>
          <div className="mt-20 sm:mt-28 grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
            <RateCard />
            <div className="max-w-[52ch]">
              <Tag>{sl ? 'Prodajni kanali' : 'Sales channels'}</Tag>
              <h2 className={`mt-6 ${H2}`}>{sl ? 'Koliko prinese in koliko od tega dobite' : 'How much it brings, and how much you win'}</h2>
              <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
                {sl ? 'Vsako povpraševanje nosi kanal, od koder je prišlo. V poročilu vidite, koliko ponudb prinese posamezen kanal in kolikšen delež zaključenih ste po njem dobili — in kam se torej splača vlagati.'
                    : 'Every enquiry carries the channel it came from. The report shows how many quotes each channel brings and the share of its decided quotes you won — so you know where to spend.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ══ chapter: the price list ════════════════════════════════════════════ */}
      <section id="kalkulacija" className={`${WRAP} pt-24 sm:pt-32 pb-2 scroll-mt-24`}>
        <h2 className="mx-auto max-w-[24ch] text-center text-[32px] leading-[1.12] sm:text-[42px] sm:leading-[1.1] lg:text-[48px] tracking-[-0.028em]">{sl ? 'Vaše cene, vaša marža, vsaka številka preverljiva' : 'Your prices, your margin, every number checkable'}</h2>
      </section>

      {/* ══ calculation ═══════════════════════════════════════════════ */}
      <section style={{ backgroundColor: DARKER, color: ON_DARK }}>
        <div className={`${WRAP} ${SECTION}`}>
          <div className="grid gap-12 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-20 lg:items-center">
            <div>
              <h2 className={`${H2} max-w-[22ch]`}>{sl ? 'Vsaka številka pove, od kod je' : 'Every number says where it came from'}</h2>
              <p className={`mt-6 ${LEAD} max-w-[46ch]`} style={{ color: ON_DARK_MUTED }}>
                {sl ? 'Cena okna ni črna skrinjica. Pri vsaki postavki vidite dolžino, površino in ceno, iz katerih je sestavljena: obseg okvirja z odpadkom, obseg kril, letvice, šipe z vstopom v utor, okovje po krilu in delo.'
                    : 'The price of a window is not a black box. Every line shows the length, the area and the price behind it: the frame perimeter with waste, the sash perimeters, the beads, the panes with the rebate, hardware per sash and labour.'}
              </p>
              <ul className="mt-8 space-y-3">
                {(sl ? ['Marža posebej za material in posebej za delo', 'Najnižja cena profila, kadar velja', 'Doplačilo za barvo v ceni profila']
                     : ['Margin split between material and labour', 'The profile’s lowest price, where it applies', 'The colour surcharge inside the profile price']).map(x => (
                  <li key={x} className={`flex items-start gap-3 ${BODY}`} style={{ color: ON_DARK }}>
                    <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: LIME }} />{x}
                  </li>
                ))}
              </ul>
            </div>
            <CalcCard lifted />
          </div>
        </div>
      </section>

      {/* ══ price list ════════════════════════════════════════════════ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
          <Shot className="lg:order-2" src="/slike/cenik.jpg" alt={sl ? 'Cenik v aplikaciji' : 'The price list in the app'} />
          <div className="max-w-[52ch] lg:order-1">
            <Tag>{sl ? 'Vaš cenik' : 'Your price list'}</Tag>
            <h2 className={`mt-6 ${H2}`}>{sl ? 'Nastavite ga enkrat, računa pa vsak dan' : 'Set it once, it prices every day'}</h2>
            <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Skupine izdelkov, profilni sistemi po tekočem metru, barve z doplačilom, paketi stekel, okovje po načinu odpiranja, kljuke, police, senčila, komarniki, strešna okna in storitve.'
                  : 'Product groups, profile systems per metre, colours with a surcharge, glass packages, hardware per opening type, handles, sills, shading, screens, roof windows and services.'}
            </p>
            <p className={`mt-4 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Konfigurator in ponudbe računajo iz istega cenika — spremenite ga enkrat in velja povsod.'
                  : 'The configurator and the quotes price from the same list — change it once and it applies everywhere.'}
            </p>
          </div>
        </div>
      </section>

      {/* ══ who it is for ═════════════════════════════════════════════ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-20">
          <div>
            <Eyebrow>{sl ? 'Za koga je' : 'Who it is for'}</Eyebrow>
            <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Za vse, ki prodajajo okna' : 'For everyone who sells windows'}</h2>
          </div>
          <div className="grid gap-x-14 gap-y-10 sm:grid-cols-3">
            {audience.map(a => (
              <div key={a.t} className="pl-6 border-l" style={{ borderColor: HAIR }}>
                <a.icon className="w-5 h-5" style={{ color: INK }} strokeWidth={1.5} />
                <h3 className="mt-4 text-[17px] leading-6 font-medium tracking-[-0.01em]">{a.t}</h3>
                <p className="mt-2 text-[15px] leading-[1.6]" style={{ color: MUTED }}>{a.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ how it works ══════════════════════════════════════════════ */}
      <section style={{ backgroundColor: PANEL }}>
        <div className={`${WRAP} ${SECTION}`}>
          <div className="max-w-[46ch]">
            <Eyebrow>{sl ? 'Kako deluje' : 'How it works'}</Eyebrow>
            <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Trije koraki do prve ponudbe' : 'Three steps to your first quote'}</h2>
          </div>
          <div className="mt-14 grid gap-10 sm:grid-cols-3 sm:gap-12">
            {steps.map(s => (
              <div key={s.n} className="pt-6 border-t" style={{ borderColor: 'rgba(4,24,24,0.14)' }}>
                <span className="text-[13px] font-medium tabular-nums" style={{ color: MUTED }}>{s.n}</span>
                <h3 className={`mt-3 ${H3}`}>{s.t}</h3>
                <p className={`mt-3 ${BODY}`} style={{ color: MUTED }}>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ everything inside ═════════════════════════════════════════ */}
      <section className={`${WRAP} ${SECTION}`}>
        <div className="max-w-[46ch]">
          <Eyebrow>{sl ? 'Kaj je notri' : 'What is inside'}</Eyebrow>
          <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Vse od povpraševanja do naročila' : 'Everything from the enquiry to the order'}</h2>
        </div>
        <div className="mt-14 grid gap-x-14 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {grid.map((g, i) => (
            <Reveal key={g.t} delay={(i % 3) * 80} className="pl-6 border-l border-[rgba(4,24,24,0.10)]">
              <g.icon className="w-5 h-5" style={{ color: INK }} strokeWidth={1.5} />
              <h3 className="mt-4 text-[17px] leading-6 font-medium tracking-[-0.01em]">{g.t}</h3>
              <p className="mt-2 text-[15px] leading-[1.6]" style={{ color: MUTED }}>{g.d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ══ pricing ═══════════════════════════════════════════════════ */}
      <section id="cena" className={`${WRAP} ${SECTION} scroll-mt-24`}>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20 lg:items-center">
          <div className="max-w-[46ch]">
            <Eyebrow>{sl ? 'Cena' : 'Pricing'}</Eyebrow>
            <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Dogovorimo se za vaše podjetje' : 'Agreed for your company'}</h2>
            <p className={`mt-6 ${LEAD}`} style={{ color: MUTED }}>
              {sl ? 'Ceno postavimo glede na velikost ekipe in obseg cenika, račun prejmete mesečno. Pri vnosu cenika vam pomagamo, da so prve ponudbe takoj prave.'
                  : 'The price follows the size of your team and your price list, and you are invoiced monthly. We help you set the list up so the first quotes are right away correct.'}
            </p>
          </div>
          <div className="rounded-[24px] bg-white p-8 sm:p-10" style={{ boxShadow: SHADOW, border: `1px solid ${HAIR}` }}>
            <ul className="grid gap-3.5 sm:grid-cols-2">
              {(sl ? ['Neomejeno število ponudb', 'Konfigurator na vaši povezavi', 'Neomejeno uporabnikov', 'Pomoč pri vnosu cenika', 'Podatki v EU', 'Nočna varnostna kopija', 'Slovensko in angleško', 'Brez vezave']
                   : ['Unlimited quotes', 'A configurator at your own link', 'Unlimited users', 'Help setting up the price list', 'Data in the EU', 'Nightly backup', 'Slovenian and English', 'No lock-in']
              ).map(x => (
                <li key={x} className="flex items-start gap-2.5 text-[16px] leading-7">
                  <Check className="w-[18px] h-[18px] mt-1 shrink-0" style={{ color: '#00a35f' }} />{x}
                </li>
              ))}
            </ul>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Cta to="/register">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
              <a href="mailto:info@bimetric.si" className="inline-flex h-12 items-center gap-2 rounded-lg px-6 text-[16px] font-medium border transition-colors hover:bg-[#fafafa]"
                style={{ borderColor: 'rgba(4,24,24,0.18)', color: INK }}>{sl ? 'Pišite nam' : 'Talk to us'}</a>
            </div>
          </div>
        </div>
      </section>

      {/* ══ faq ═══════════════════════════════════════════════════════ */}
      <section style={{ backgroundColor: PANEL }}>
        <div className={`${WRAP} ${SECTION}`}>
          <div className="grid gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-20">
            <div>
              <Eyebrow>{sl ? 'Vprašanja' : 'Questions'}</Eyebrow>
              <h2 className={`mt-5 ${H2} max-w-[22ch]`}>{sl ? 'Kar ljudje najprej vprašajo' : 'What people ask first'}</h2>
            </div>
            <div className="grid gap-x-14 gap-y-9 sm:grid-cols-2">
              {faq.map(f => (
                <div key={f.q} className="pt-6 border-t" style={{ borderColor: 'rgba(4,24,24,0.14)' }}>
                  <h3 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">{f.q}</h3>
                  <p className={`mt-2.5 ${BODY}`} style={{ color: MUTED }}>{f.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ══ closing call ══════════════════════════════════════════════ */}
      <section style={{ backgroundColor: DARK, color: ON_DARK }} className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(900px 400px at 50% 0%, rgba(161,237,134,0.18), rgba(7,41,40,0) 70%)' }} />
        <div className={`relative ${WRAP} py-20 sm:py-28 text-center`}>
          <h2 className="text-[32px] leading-[1.12] sm:text-[48px] sm:leading-[1.1] font-medium tracking-[-0.03em] max-w-[22ch] mx-auto">
            {sl ? 'Naj stranke konfigurirajo, vi pa izdajate' : 'Let customers configure, and you issue'}
          </h2>
          <p className={`mt-6 ${LEAD} max-w-[46ch] mx-auto`} style={{ color: ON_DARK_MUTED }}>
            {sl ? 'Postavite cenik, objavite konfigurator in prvo ponudbo izdate še danes.' : 'Set up the price list, publish the configurator and issue your first quote today.'}
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-center">
            <Cta to="/register">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
            <Ghost href="mailto:info@bimetric.si" on="dark">{sl ? 'Pišite nam' : 'Talk to us'}</Ghost>
          </div>
        </div>
      </section>

      {/* ══ footer ════════════════════════════════════════════════════ */}
      <footer style={{ backgroundColor: DARKER, color: ON_DARK }}>
        <div className={`${WRAP} py-16`}>
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <AppLogo size="sm" showName dark />
              <p className="mt-3 text-[15px] leading-6 max-w-[28ch]" style={{ color: ON_DARK_MUTED }}>
                {sl ? 'Spletni konfigurator oken in ponudbe za ponudnike oken.' : 'An online window configurator and quotes for window suppliers.'}
              </p>
            </div>
            <div>
              <p className="text-[13px] font-medium uppercase" style={{ letterSpacing: '0.12em', color: LIME }}>{sl ? 'Izdelek' : 'Product'}</p>
              <div className="mt-4 flex flex-col gap-2.5 text-[15px]">
                <a href="/demo/konfigurator" className="transition-opacity hover:opacity-70">{sl ? 'Konfigurator' : 'Configurator'}</a>
                <a href="#kalkulacija" className="transition-opacity hover:opacity-70">{sl ? 'Kalkulacija' : 'Calculation'}</a>
                <a href="#cena" className="transition-opacity hover:opacity-70">{sl ? 'Cena' : 'Pricing'}</a>
              </div>
            </div>
            <div>
              <p className="text-[13px] font-medium uppercase" style={{ letterSpacing: '0.12em', color: LIME }}>{sl ? 'Pravno' : 'Legal'}</p>
              <div className="mt-4 flex flex-col gap-2.5 text-[15px]">
                <Link to="/terms" className="transition-opacity hover:opacity-70">{sl ? 'Pogoji uporabe' : 'Terms of service'}</Link>
                <Link to="/privacy" className="transition-opacity hover:opacity-70">{sl ? 'Zasebnost' : 'Privacy'}</Link>
              </div>
            </div>
            <div>
              <p className="text-[13px] font-medium uppercase" style={{ letterSpacing: '0.12em', color: LIME }}>{sl ? 'Stik' : 'Contact'}</p>
              <div className="mt-4 flex flex-col gap-2.5 text-[15px]">
                <a href="mailto:info@bimetric.si" className="transition-opacity hover:opacity-70">info@bimetric.si</a>
                <Link to="/login" className="transition-opacity hover:opacity-70">{sl ? 'Prijava' : 'Log in'}</Link>
                <button type="button" onClick={() => setLang(sl ? 'en' : 'sl')} className="text-left transition-opacity hover:opacity-70">{sl ? 'English' : 'Slovensko'}</button>
              </div>
            </div>
          </div>
          <div className="mt-14 pt-6 border-t text-[13px]" style={{ borderColor: ON_DARK_HAIR, color: ON_DARK_MUTED }}>
            {sl ? 'Storitev ponuja Bimetric · © ' : 'A service by Bimetric · © '}{new Date().getFullYear()} Fenestio
          </div>
        </div>
      </footer>
    </div>
  )
}

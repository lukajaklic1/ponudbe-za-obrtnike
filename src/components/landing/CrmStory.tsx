// The app itself, played inside the same frame as the configurator story above it: same width, same
// 2.25 : 1 window, same 1px hairline, same arrival on scroll, the same pointer and the same dashes under it.
// The app is drawn as it looks on a 1680 px wide screen, with the real sidebar, page header, tables and badges,
// and shrunk evenly to the frame's width, like a picture of it. Nothing is squeezed: the pages keep their own
// height, and whatever is taller than the frame is cut off at the bottom.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Upload, House, FileText, ChartColumn, Users, Grid2x2, Globe, Building2, Search, Plus, ChevronDown, ChevronLeft, ChevronRight,
  UserCog, Settings, LogOut, List, Columns3, MoreVertical, PanelLeft, Calculator, Check, LayoutDashboard, Send, Trophy, XCircle, Percent,
} from 'lucide-react'
import AppLogo from '../ui/AppLogo'
import SpecDrawing from '../SpecDrawing'
import RoofWindowDrawing from '../RoofWindowDrawing'
import { makeSpec, makeSlidingSpec } from '../../lib/costing'

const INK = '#041818'
const HAIR = 'rgba(4,24,24,0.10)'
const MUTED = 'rgba(4,24,24,0.66)'
const SHADOW = '0 6px 18px rgba(60,79,109,0.05)'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const APP_INK = '#101112'
/** the colours of the reports page (DashboardPage) */
const D_BLUE = { light: '#bfdbfe', dark: '#3b82f6' }
/** the width of the screen the app is drawn for */
const W = 1680
const NAV_W = 288          // the sidebar, left out of frame on a phone
const PHONE_VIEW = 660     // how much of the app a phone shows, so the text stays legible
const SEL_ON = 'border-[#101112] bg-[#f5f8ff] shadow-[inset_0_0_0_1px_#101112]'
const SEL_OFF = 'border-gray-200 bg-white'

type Page = 'quotes' | 'customers' | 'windows' | 'reports'
interface Beat { at: number; target: string; click?: boolean }
interface Scene { dur: number; page: Page; beats: Beat[] }

const SCENES: Scene[] = [
  { dur: 5600, page: 'quotes', beats: [{ at: 500, target: 'row-quote' }, { at: 1500, target: 'filter-status' }, { at: 2300, target: 'filter-status', click: true }, { at: 3700, target: 'nav-customers' }, { at: 4900, target: 'nav-customers', click: true }] },
  { dur: 4200, page: 'customers', beats: [{ at: 600, target: 'row-customer' }, { at: 2000, target: 'nav-windows' }, { at: 3400, target: 'nav-windows', click: true }] },
  { dur: 5200, page: 'windows', beats: [{ at: 600, target: 'tile-sliding' }, { at: 1700, target: 'tile-sliding', click: true }, { at: 3000, target: 'nav-reports' }, { at: 4400, target: 'nav-reports', click: true }] },
  { dur: 5600, page: 'reports', beats: [{ at: 900, target: 'chart' }, { at: 2200, target: 'bar-hover' }] },
]
const LOOP = SCENES.reduce((a, s) => a + s.dur, 0)
const startOf = (n: number) => SCENES.slice(0, n).reduce((a, s) => a + s.dur, 0)

type StatusKey = 'enquiry' | 'sent' | 'won' | 'draft' | 'issued' | 'downloaded'
const STATUS: Record<StatusKey, { sl: string; en: string; bg: string; fg: string }> = {
  enquiry: { sl: 'Povpraševanje', en: 'Enquiry', bg: '#feeee1', fg: '#9e3f00' },
  sent: { sl: 'Poslano', en: 'Sent', bg: '#fef3cd', fg: '#8a6100' },
  won: { sl: 'Pridobljeno', en: 'Won', bg: '#dbfce7', fg: '#267a47' },
  draft: { sl: 'Osnutek', en: 'Draft', bg: '#eeeff1', fg: '#52525b' },
  issued: { sl: 'Izdano', en: 'Issued', bg: '#f0eafd', fg: '#6b3fc4' },
  downloaded: { sl: 'Preneseno', en: 'Downloaded', bg: '#fde8f3', fg: '#a3195b' },
}
const PEOPLE: Record<string, [string, string]> = { JN: ['Janez Novak', '#dbeafe'], MK: ['Maja Kralj', '#dcfce7'], TP: ['Tomaž Perko', '#fef3c7'] }

export default function CrmStory({ lang }: { lang: 'sl' | 'en' }) {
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
  const [fit, setFit] = useState({ scale: 1, h: 640, off: 0 })
  const [narrow, setNarrow] = useState(typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = () => setNarrow(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // the frame arrives once, and the story only plays while someone can see it
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    if (still) { setHere(true); return }
    const io = new IntersectionObserver(([e]) => { setLive(e.isIntersecting); if (e.isIntersecting) setHere(true) }, { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [still])

  // shrink the whole app evenly to the frame's width; it is as tall as the frame allows, the rest is cut off
  useLayoutEffect(() => {
    const el = surface.current
    if (!el) return
    const measure = () => {
      const view = narrow ? PHONE_VIEW : W
      const scale = el.clientWidth / view
      setFit({ scale, h: el.clientHeight / scale, off: narrow ? NAV_W : 0 })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [narrow])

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

  let at = 0
  let local = still ? 0 : t
  while (at < SCENES.length - 1 && local >= SCENES[at].dur) { local -= SCENES[at].dur; at++ }
  const scene = SCENES[at]
  const beat = [...scene.beats].reverse().find(b => local >= b.at) ?? scene.beats[0]
  const press = scene.beats.find(b => b.click && local >= b.at && local < b.at + 340)
  const pressId = press ? `${at}-${press.at}` : null
  const target = beat?.target

  /** where the thing the pointer is after sits, in the frame's own pixels */
  const spot = (name: string) => {
    const card = surface.current
    const el = card?.querySelector<HTMLElement>(`[data-layer="${at}"] [data-t="${name}"]`) ?? card?.querySelector<HTMLElement>(`[data-nav] [data-t="${name}"]`)
    if (!card || !el) return null
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect()
    return { x: a.left - b.left + Math.min(a.width / 2, 60 * fit.scale), y: a.top - b.top + a.height / 2 }
  }
  useLayoutEffect(() => {
    const p = hand.current, s = target ? spot(target) : null
    if (!p || !s) return
    p.style.left = `${s.x}px`
    p.style.top = `${s.y}px`
  })
  useLayoutEffect(() => {
    const r = ring.current, s = press ? spot(press.target) : null
    if (!r || !s) return
    r.style.left = `${s.x + 2 - 16}px`
    r.style.top = `${s.y + 2 - 16}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressId])

  const hover = (name: string) => target === name && !press

  // On a phone only part of the app fits in the frame, and the sidebar is the part left out. Whenever the
  // pointer goes for a menu item, the frame slides over to the sidebar, so the click is seen rather than
  // happening somewhere past the edge; it slides back for everything else.
  const panOff = narrow && target?.startsWith('nav-') ? 0 : fit.off

  // ───────── the pieces of the app, as the app draws them ─────────
  const Layer = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <div data-layer={n} className="flex flex-col min-w-0 h-full overflow-hidden" style={{ gridArea: '1 / 1', opacity: n === at ? 1 : 0, transition: `opacity 420ms ${EASE}`, pointerEvents: 'none' }} aria-hidden={n !== at}>
      {children}
    </div>
  )

  const PageHeader = ({ icon: Icon, title, count, action, actionIcon: AIcon = Plus }: { icon: typeof House; title: string; count?: number; action?: string; actionIcon?: typeof House }) => (
    <div className="h-[57px] flex items-center justify-between px-4 border-b border-gray-200 bg-white shrink-0">
      <div className="flex items-center gap-2">
        <Icon className="w-4 h-4 text-gray-900 shrink-0" />
        <h3 className="text-sm font-medium text-gray-900">{title}</h3>
        {count !== undefined && <span className="text-xs font-medium text-gray-600 px-1.5 py-0.5 rounded bg-gray-100">{count}</span>}
      </div>
      {action && (
        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: APP_INK }}>
          <AIcon className="w-4 h-4" />{action}
        </span>
      )}
    </div>
  )

  const Badge = ({ s }: { s: StatusKey }) => (
    <span className="inline-flex items-center px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ color: STATUS[s].fg, backgroundColor: STATUS[s].bg }}>
      {sl ? STATUS[s].sl : STATUS[s].en}
    </span>
  )




  const ViewToggle = () => (
    <div className="ml-auto inline-flex h-8 items-stretch gap-0.5 p-[3px] rounded-[11px] bg-[#f1f1f1]">
      <span className="w-8 flex items-center justify-center rounded-[8px] bg-white text-gray-900 shadow-[0_1px_3px_rgba(0,0,0,0.06)]"><List className="w-[15px] h-[15px]" strokeWidth={1.75} /></span>
      <span className="w-8 flex items-center justify-center rounded-[8px] text-[#5e5e5e]"><Columns3 className="w-[15px] h-[15px]" strokeWidth={1.75} /></span>
    </div>
  )

  const Sort = () => (
    <span className="inline-flex flex-col gap-[1px] ml-1 shrink-0" style={{ lineHeight: 1 }}>
      <svg width="7" height="5" viewBox="0 0 7 5" fill="none"><path d="M3.5 0L7 5H0L3.5 0Z" fill="#c8c8c8" /></svg>
      <svg width="7" height="5" viewBox="0 0 7 5" fill="none"><path d="M3.5 5L0 0H7L3.5 5Z" fill="#c8c8c8" /></svg>
    </span>
  )
  const H = ({ children, sort, right, w, pr8 }: { children?: React.ReactNode; sort?: boolean; right?: boolean; w?: string; pr8?: boolean }) => (
    <th className={`${right ? 'text-right' : 'text-left'} px-4 ${pr8 ? '!pr-8' : ''} py-3 text-xs font-medium text-gray-500 whitespace-nowrap`} style={{ width: w }}>
      <span className="inline-flex items-center gap-0.5">{children}{sort && <Sort />}</span>
    </th>
  )
  const Paging = ({ total, pages }: { total: number; pages: number }) => (
    <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 bg-white">
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-2 text-xs font-medium text-gray-500">{sl ? 'Vrstic na stran' : 'Rows per page'}
          <span className="w-16 h-7 pl-2 pr-1.5 flex items-center justify-between rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-900">20<ChevronDown className="w-3.5 h-3.5 text-gray-400" /></span>
        </span>
        <p className="text-xs font-medium text-gray-500">{sl ? 'Prikazano' : 'Showing'} <span className="text-gray-900">1–20</span> {sl ? 'od' : 'of'} <span className="text-gray-900">{total}</span></p>
      </div>
      <div className="flex items-center gap-1">
        <span className="p-1.5 text-gray-400 opacity-30"><ChevronLeft className="w-4 h-4" /></span>
        {Array.from({ length: pages }, (_, i) => <span key={i} className={`w-8 h-8 rounded-lg text-xs font-medium flex items-center justify-center ${i === 0 ? 'bg-gray-900 text-white' : 'text-gray-600'}`}>{i + 1}</span>)}
        <span className="p-1.5 text-gray-400"><ChevronRight className="w-4 h-4" /></span>
      </div>
    </div>
  )


  // ───────── the pages ─────────
  // quotes: number, customer, building site, e-mail, status, days since sent, total excl. VAT, created, assignee
  const quotesRows: [string, string, string, string, StatusKey, string, string, string, string][] = [
    ['PON-2026-0048', 'Kovač d.o.o.', 'Tržaška cesta 12, Ljubljana', 'info@kovac-gradnje.si', 'enquiry', '', '4.860,00 €', '28. 11. 2026', ''],
    ['PON-2026-0047', 'Marija Zupan', 'Gosposvetska 8, Maribor', 'marija.zupan@email.si', 'downloaded', sl ? 'pred 1 dnem' : '1 day ago', '2.105,40 €', '27. 11. 2026', 'Maja Kralj'],
    ['PON-2026-0046', 'Domoplan d.o.o.', 'Cesta krških žrtev 3, Krško', 'nabava@domoplan.si', 'sent', sl ? 'pred 2 dnevi' : '2 days ago', '12.480,00 €', '26. 11. 2026', 'Janez Novak'],
    ['PON-2026-0045', 'Ana Horvat', 'Koroška 21, Kranj', 'ana.horvat@email.si', 'won', '', '3.196,90 €', '24. 11. 2026', 'Tomaž Perko'],
    ['PON-2026-0044', 'Gradnje Lesnik d.o.o.', 'Industrijska 5, Celje', 'pisarna@lesnik.si', 'issued', '', '21.340,00 €', '21. 11. 2026', 'Maja Kralj'],
    ['PON-2026-0043', 'Peter Kos', 'Prešernova 14, Novo mesto', 'peter.kos@email.si', 'draft', '', '1.640,00 €', '20. 11. 2026', 'Tomaž Perko'],
    ['PON-2026-0042', 'Hiša Rožnik', 'Rožna dolina 7, Ljubljana', 'info@hisa-roznik.si', 'sent', sl ? 'pred 6 dnevi' : '6 days ago', '7.915,20 €', '19. 11. 2026', 'Janez Novak'],
    ['PON-2026-0041', 'Tina Golob', 'Celovška 88, Ljubljana', 'tina.golob@email.si', 'won', '', '5.284,60 €', '17. 11. 2026', 'Janez Novak'],
    ['PON-2026-0040', 'Mizarstvo Breznik s.p.', 'Partizanska 31, Velenje', 'info@breznik.si', 'enquiry', '', '9.730,00 €', '15. 11. 2026', ''],
    ['PON-2026-0039', 'Luka Mlakar', 'Ulica heroja Tomšiča 4, Koper', 'luka.mlakar@email.si', 'downloaded', sl ? 'pred 9 dnevi' : '9 days ago', '2.860,00 €', '13. 11. 2026', 'Maja Kralj'],
    ['PON-2026-0038', 'Stanovanja Bežigrad d.o.o.', 'Linhartova 15, Ljubljana', 'uprava@st-bezigrad.si', 'sent', sl ? 'pred 12 dnevi' : '12 days ago', '38.150,00 €', '10. 11. 2026', 'Janez Novak'],
    ['PON-2026-0037', 'Nina Kovačič', 'Trubarjeva 6, Ptuj', 'nina.kovacic@email.si', 'won', '', '4.412,30 €', '8. 11. 2026', 'Tomaž Perko'],
  ]

  // the status filter, opened for a moment
  const statusMenu = at === 0 && local >= 2300 && local < 3700
  const quotesPage = (
    <>
      <PageHeader icon={FileText} title={sl ? 'Ponudbe' : 'Quotes'} count={48} action={sl ? 'Nova ponudba' : 'New quote'} />
      <div className="px-6 py-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="relative shrink-0">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <div className="h-8 w-72 pl-9 pr-3 flex items-center rounded-[10px] border border-gray-200 bg-white text-sm text-gray-400 whitespace-nowrap overflow-hidden"><span className="truncate">{sl ? 'Išči po številki, stranki, e-pošti, telefonu …' : 'Search number, customer, email, phone …'}</span></div>
          </div>
          <div className="relative">
            <span data-t="filter-status" className="flex items-center gap-1.5 px-3 h-8 rounded-[10px] border bg-white text-sm whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
              style={{ borderColor: statusMenu || hover('filter-status') ? '#d4d4d8' : '#eeeff1', transition: 'border-color 200ms' }}>
              <span className="text-gray-500">Status:</span><span className="font-medium text-gray-900">{sl ? 'Vsi' : 'All'}</span><ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" />
            </span>
            <div className="absolute top-full left-0 mt-1 z-50 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-full w-max"
              style={{ opacity: statusMenu ? 1 : 0, transform: statusMenu ? 'none' : 'translateY(-4px)', transition: `opacity 160ms ${EASE}, transform 160ms ${EASE}` }}>
              {(sl ? ['Vsi', 'Osnutki in izdane', 'Poslane in prenesene', 'Povpraševanje', 'Osnutek', 'Izdano', 'Poslano', 'Preneseno', 'Izmera', 'Pridobljeno', 'Izgubljeno']
                : ['All', 'Drafts and issued', 'Sent and downloaded', 'Enquiry', 'Draft', 'Issued', 'Sent', 'Downloaded', 'Measurement', 'Won', 'Lost']).map((x, i) => (
                <div key={x} className={`block w-full text-left px-3 py-1.5 pr-6 text-sm whitespace-nowrap ${i === 0 ? 'text-gray-900 font-medium' : 'text-gray-600'}`}>{x}</div>
              ))}
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-3 h-8 rounded-[10px] border border-gray-200 bg-white text-sm whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.06)]"><span className="text-gray-500">{sl ? 'Izvor' : 'Source'}:</span><span className="font-medium text-gray-900">{sl ? 'Vsi' : 'All'}</span><ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" /></span>
          <span className="flex items-center gap-1.5 px-3 h-8 rounded-[10px] border border-gray-200 bg-white text-sm whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.06)]"><span className="text-gray-500">{sl ? 'Zadolženi' : 'Assignee'}:</span><span className="font-medium text-gray-900">{sl ? 'Vsi' : 'All'}</span><ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" /></span>
          <span className="flex items-center gap-1.5 pl-3 pr-2.5 h-8 rounded-[10px] border border-gray-200 bg-white text-sm whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.06)]"><span className="text-gray-600">{sl ? 'Ustvarjeno' : 'Created'}:</span><span className="font-medium text-gray-900">{sl ? 'Vse' : 'Any time'}</span><ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" /></span>
          <ViewToggle />
        </div>
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <table className="w-full text-sm font-medium">
            <thead className="bg-gray-50 border-b border-gray-200"><tr>
              <H sort w="10%">{sl ? 'Številka' : 'Number'}</H><H sort w="22%">{sl ? 'Stranka' : 'Customer'}</H><H w="20%">{sl ? 'E-pošta' : 'E-mail'}</H>
              <H sort w="14%">Status</H><H sort right pr8 w="11%">{sl ? 'Skupaj brez DDV' : 'Total excl. VAT'}</H><H sort w="10%">{sl ? 'Ustvarjeno' : 'Created'}</H><H sort w="10%">{sl ? 'Zadolženi' : 'Assignee'}</H><H w="3%" />
            </tr></thead>
            <tbody className="divide-y divide-gray-200">
              {quotesRows.map((r, i) => (
                <tr key={r[0]} data-t={i === 1 ? 'row-quote' : undefined} style={{ backgroundColor: i === 1 && hover('row-quote') ? '#fbfbfb' : undefined, transition: 'background-color 200ms' }}>
                  <td className="px-4 py-3"><span className="text-gray-900 whitespace-nowrap">{r[0]}</span></td>
                  <td className="px-4 py-3 max-w-0"><div className="text-gray-900 truncate">{r[1]}</div><div className="text-xs text-gray-600 truncate mt-0.5">{r[2]}</div></td>
                  <td className="px-4 py-3 max-w-0"><div className="text-[#5e5e5e] truncate">{r[3]}</div></td>
                  <td className="px-4 py-3 whitespace-nowrap"><div className="flex items-center gap-2"><Badge s={r[4]} />{r[5] && <span className="text-xs whitespace-nowrap text-[#5e5e5e]">{r[5]}</span>}</div></td>
                  <td className="px-4 !pr-8 py-3 text-right tabular-nums whitespace-nowrap">{r[6]}</td>
                  <td className="px-4 py-3 text-[#5e5e5e] whitespace-nowrap">{r[7]}</td>
                  <td className="px-4 py-3">{r[8] ? <span className="text-sm text-[#5e5e5e] whitespace-nowrap">{r[8]}</span> : <span className="text-gray-500 font-normal">{sl ? 'Nedodeljeno' : 'Unassigned'}</span>}</td>
                  <td className="px-4 py-3"><div className="flex justify-end"><span className="p-1.5 text-gray-400"><MoreVertical className="w-4 h-4" /></span></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Paging total={48} pages={3} />
        </div>
      </div>
    </>
  )

  // customers: name, type, e-mail, phone, town, quotes, status, last change
  const customerRows: [string, boolean, string, string, string, number, string][] = [
    ['Kovač d.o.o.', true, 'info@kovac-gradnje.si', '01 420 31 18', 'Ljubljana', 5, '28. 11. 2026'],
    ['Marija Zupan', false, 'marija.zupan@email.si', '041 318 552', 'Maribor', 2, '27. 11. 2026'],
    ['Domoplan d.o.o.', true, 'nabava@domoplan.si', '07 490 22 10', 'Krško', 7, '26. 11. 2026'],
    ['Ana Horvat', false, 'ana.horvat@email.si', '040 772 019', 'Kranj', 1, '24. 11. 2026'],
    ['Gradnje Lesnik d.o.o.', true, 'pisarna@lesnik.si', '03 548 11 06', 'Celje', 4, '21. 11. 2026'],
    ['Peter Kos', false, 'peter.kos@email.si', '031 205 774', 'Novo mesto', 1, '20. 11. 2026'],
    ['Hiša Rožnik', true, 'info@hisa-roznik.si', '01 256 40 90', 'Ljubljana', 3, '19. 11. 2026'],
    ['Tina Golob', false, 'tina.golob@email.si', '051 664 203', 'Ljubljana', 2, '17. 11. 2026'],
    ['Mizarstvo Breznik s.p.', true, 'info@breznik.si', '03 897 45 12', 'Velenje', 1, '15. 11. 2026'],
    ['Luka Mlakar', false, 'luka.mlakar@email.si', '040 119 870', 'Koper', 1, '13. 11. 2026'],
    ['Stanovanja Bežigrad d.o.o.', true, 'uprava@st-bezigrad.si', '01 434 77 60', 'Ljubljana', 6, '10. 11. 2026'],
    ['Nina Kovačič', false, 'nina.kovacic@email.si', '041 702 335', 'Ptuj', 1, '8. 11. 2026'],
  ]

  const customersPage = (
    <>
      <div className="h-[57px] flex items-center justify-between px-4 border-b border-gray-200 bg-white shrink-0">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-gray-900 shrink-0" />
          <h3 className="text-sm font-medium text-gray-900">{sl ? 'Stranke' : 'Customers'}</h3>
          <span className="text-xs font-medium text-gray-600 px-1.5 py-0.5 rounded bg-gray-100">126</span>
        </div>
        <div className="flex gap-2">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 bg-white border border-gray-200"><Upload className="w-4 h-4" />{sl ? 'Uvozi iz Excela' : 'Import from Excel'}</span>
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: APP_INK }}><Plus className="w-4 h-4" />{sl ? 'Nova stranka' : 'New customer'}</span>
        </div>
      </div>
      <div className="px-6 py-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-gray-900 absolute left-3 top-1/2 -translate-y-1/2" />
            <div className="w-full h-9 pl-9 pr-3 flex items-center rounded-lg border border-gray-200 text-sm text-gray-400">{sl ? 'Iskanje' : 'Search'}</div>
          </div>
          {([[sl ? 'Tip stranke' : 'Customer type', sl ? 'Vsi' : 'All'], ['Status', sl ? 'Vsi' : 'All']] as const).map(([l, v]) => (
            <span key={l} className="flex items-center gap-1.5 px-3 h-9 rounded-lg border border-gray-200 bg-white text-sm whitespace-nowrap"><span className="text-gray-500">{l}:</span><span className="font-medium text-gray-900">{v}</span><ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" /></span>
          ))}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <table className="w-full text-sm font-medium">
            <thead className="bg-gray-50 border-b border-gray-200"><tr>
              <H sort>{sl ? 'Stranka' : 'Customer'}</H><H sort>{sl ? 'Tip stranke' : 'Customer type'}</H><H>{sl ? 'E-pošta' : 'E-mail'}</H><H>{sl ? 'Telefon' : 'Phone'}</H>
              <H sort>{sl ? 'Kraj' : 'Town'}</H><H sort>{sl ? 'Ponudbe' : 'Quotes'}</H><H sort>Status</H><H>{sl ? 'Posodobljeno' : 'Updated'}</H><H />
            </tr></thead>
            <tbody className="divide-y divide-gray-200">
              {customerRows.map((r, i) => (
                <tr key={r[0]} data-t={i === 2 ? 'row-customer' : undefined} style={{ backgroundColor: i === 2 && hover('row-customer') ? '#fbfbfb' : undefined, transition: 'background-color 200ms' }}>
                  <td className="px-4 py-3"><div className="font-medium text-gray-900">{r[0]}</div></td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r[1] ? (sl ? 'Podjetje' : 'Company') : (sl ? 'Fizična oseba' : 'Individual')}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r[2]}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r[3]}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r[4]}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r[5]}</td>
                  <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-lg text-xs font-semibold" style={{ backgroundColor: '#dbfce7', color: '#267a47' }}>{sl ? 'Aktivna' : 'Active'}</span></td>
                  <td className="px-4 py-3"><span className="text-gray-600 whitespace-nowrap">{r[6]}</span></td>
                  <td className="px-4 py-3"><div className="flex justify-end"><span className="p-1.5 text-gray-400"><MoreVertical className="w-4 h-4" /></span></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Paging total={126} pages={7} />
        </div>
      </div>
    </>
  )

  // Konfigurator, as PriceListSetupPage draws it: step 1 (the product groups as picture cards), step 2 (a fold per group)
  const Step = ({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) => (
    <section className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">{n}</span>
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <p className="text-xs font-medium text-[#6b6b6b] mt-1 max-w-3xl">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  )
  const wallsOn = at === 2 && local >= 1700
  const tiles: [string, string, boolean, React.ReactNode][] = [
    ['windows', sl ? 'Okna' : 'Windows', true, <SpecDrawing key="w" spec={{ ...makeSpec(2), main: [{ opening: 'passive', hinge: 'left' }, { opening: 'tilt_turn', hinge: 'right' }] }} width={1300} height={1300} size={122} plain photo />],
    ['slidingWindows', sl ? 'Drsna okna' : 'Sliding windows', true, <SpecDrawing key="sw" spec={makeSlidingSpec()} width={1600} height={1200} size={160} plain photo />],
    ['doors', sl ? 'Balkonska vrata' : 'Balcony doors', true, <SpecDrawing key="d" spec={makeSpec(1, 'none', 'none', 'turn')} width={900} height={2200} size={128} plain photo />],
    ['sliding', sl ? 'Drsne stene' : 'Sliding walls', wallsOn, <SpecDrawing key="s" spec={makeSpec(2, 'none', 'none', 'fixed')} width={1800} height={2200} size={140} plain photo />],
    ['roof', sl ? 'Strešna okna' : 'Roof windows', true, <RoofWindowDrawing key="r" size={132} photo />],
  ]
  const windowsPage = (
    <>
      <PageHeader icon={Calculator} title={sl ? 'Konfigurator' : 'Configurator'} action={sl ? 'Shrani' : 'Save'} actionIcon={Check} />
      <div className="px-6 py-6">
        <div className="space-y-6">
          <Step n={1} title={sl ? 'Kaj ponujate?' : 'What do you offer?'} hint={sl ? 'Izberite skupine izdelkov, ki jih prodajate.' : 'Select the product groups you sell.'}>
            <div className="grid grid-cols-3 gap-3">
              {tiles.map(([k, label, on, pic]) => (
                <div key={k} data-t={k === 'sliding' ? 'tile-sliding' : undefined}
                  className={`relative rounded-xl border px-4 pt-5 pb-4 text-left ${on ? SEL_ON : SEL_OFF}`}
                  style={!on && hover('tile-sliding') ? { borderColor: '#d4d4d8' } : undefined}>
                  {on && <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center shadow-sm"><Check className="w-3 h-3" strokeWidth={3} /></span>}
                  <div className="h-[140px] flex items-end justify-center">{pic}</div>
                  <div className="mt-4 text-sm leading-5 font-medium text-gray-900">{label}</div>
                </div>
              ))}
            </div>
          </Step>
          <Step n={2} title={sl ? 'Katere izvedbe in načine odpiranja ponujate?' : 'Which designs and opening types do you offer?'}
            hint={sl ? 'Za vsako skupino izdelkov nastavite izvedbe, ki jih izdelujete. Kliknite na posamezno skupino, da jo razširite, in izberite vse izdelke, ki jih imate v ponudbi.' : 'For every product group set the variants you make. Click a group to open it and select every product you offer.'}>
            <div className="space-y-3">
              {([
                [sl ? 'Okna' : 'Windows', sl ? '3 od 3 tipov · 14 od 18 načinov odpiranja' : '3 of 3 types · 14 of 18 opening types', <SpecDrawing key="a" spec={makeSpec(2)} width={1200} height={1300} size={64} plain photo />],
                [sl ? 'Drsna okna' : 'Sliding windows', sl ? '2 od 2 tipov · 2 od 2 načinov odpiranja' : '2 of 2 types · 2 of 2 opening types', <SpecDrawing key="b" spec={makeSlidingSpec()} width={1600} height={1200} size={85} plain photo />],
              ] as [string, string, React.ReactNode][]).map(([title, sum, pic]) => (
                <div key={title} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                  <div className="w-full flex items-center gap-4 px-4 py-3 text-left">
                    <div className="w-[120px] h-[72px] flex items-center justify-center shrink-0 [&_svg]:max-w-full [&_svg]:max-h-full [&_svg]:w-auto [&_svg]:h-auto">{pic}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-gray-900">{title}</div>
                      <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{sum}</div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
                  </div>
                </div>
              ))}
            </div>
          </Step>
        </div>
      </div>
    </>
  )

  // Poročila, as DashboardPage draws it: filters, four value cards, the funnel strip, the chart in value
  const on = at === 3
  const Pick = ({ label, value, set }: { label: string; value: string; set?: boolean }) => (
    <span className={`flex items-center gap-1.5 h-8 rounded-[10px] border text-sm whitespace-nowrap ${set ? 'pl-3 pr-2.5 border-[#266df0] bg-[#eaf1fe] shadow-[inset_0_0_0_1px_#266df0]' : 'px-3 border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.06)]'}`}>
      <span className={set ? 'text-gray-600' : 'text-gray-500'}>{label}:</span>
      <span className="font-medium text-gray-900">{value}</span>
      <ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" />
    </span>
  )
  const cards: [typeof Send, 'blue' | 'green', string, string, string][] = [
    [Send, 'blue', sl ? 'Odprta povpraševanja in ponudbe' : 'Open enquiries and quotes', '94.140 €', sl ? '40 ponudb' : '40 quotes'],
    [Trophy, 'green', sl ? 'Dobljene ponudbe' : 'Won quotes', '56.480 €', sl ? '24 ponudb' : '24 quotes'],
    [XCircle, 'blue', sl ? 'Izgubljene ponudbe' : 'Lost quotes', '21.930 €', sl ? '9 ponudb' : '9 quotes'],
    [Percent, 'green', sl ? 'Uspešnost ponudb' : 'Win rate', '72 %', sl ? '73 % po številu · 33 ponudb' : '73 % by count · 33 quotes'],
  ]
  const funnel: [string, number, string][] = [
    [sl ? 'Povpraševanja' : 'Enquiries', 18, '41.230 €'], [sl ? 'Osnutki ponudb' : 'Draft quotes', 6, '9.870 €'], [sl ? 'Izdane ponudbe' : 'Issued quotes', 4, '12.650 €'],
    [sl ? 'Poslane ponudbe' : 'Sent quotes', 22, '50.910 €'], [sl ? 'Prenesene ponudbe' : 'Downloaded quotes', 7, '14.320 €'], [sl ? 'Izmere' : 'Measurements', 3, '8.460 €'],
    [sl ? 'Dobljene ponudbe' : 'Won quotes', 24, '56.480 €'], [sl ? 'Izgubljene ponudbe' : 'Lost quotes', 9, '21.930 €'],
  ]
  // sent and won per week, in thousands of euros
  const weeks: [string, number, number][] = [['1. 9.', 8.4, 3.1], ['8. 9.', 11.2, 4.6], ['15. 9.', 9.6, 5.2], ['22. 9.', 14.8, 6.3], ['29. 9.', 12.1, 4.9], ['6. 10.', 16.4, 7.8], ['13. 10.', 13.5, 6.1], ['20. 10.', 18.9, 9.4], ['27. 10.', 15.2, 8.2], ['3. 11.', 21.6, 10.5], ['10. 11.', 17.8, 9.1], ['17. 11.', 23.4, 12.6]]
  const tip = at === 3 && local >= 3000
  const k = (v: number) => v.toFixed(1).replace('.', ',') + 'k'
  const reportsPage = (
    <>
      <PageHeader icon={LayoutDashboard} title={sl ? 'Poročila' : 'Reports'} />
      <div className="px-6 pt-5 flex flex-wrap items-center gap-2">
        <Pick label={sl ? 'Obdobje' : 'Period'} value={sl ? 'Zadnjih 90 dni' : 'Last 90 days'} set />
        <Pick label="Status" value={sl ? 'Vsi' : 'All'} />
        <Pick label={sl ? 'Izvor' : 'Source'} value={sl ? 'Vsi' : 'All'} />
        <Pick label={sl ? 'Prodajni kanal' : 'Sales channel'} value={sl ? 'Vsi' : 'All'} />
        <Pick label={sl ? 'Kategorija' : 'Category'} value={sl ? 'Vse' : 'All'} />
        <Pick label={sl ? 'Tip stranke' : 'Customer type'} value={sl ? 'Vsi' : 'All'} />
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <div className="h-8 pl-9 pr-8 flex items-center border border-gray-200 rounded-[10px] text-sm bg-white text-gray-400 shadow-[0_1px_2px_rgba(16,24,40,0.06)] w-52">{sl ? 'Stranka: Vse' : 'Customer: All'}</div>
        </div>
      </div>
      <div className="px-6 py-5 space-y-6">
        <div className="grid grid-cols-4 gap-4">
          {cards.map(([Icon, tone, label, value, sub]) => (
            <div key={label} className="bg-white rounded-xl border border-gray-200 p-5 h-full">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-3" style={{ backgroundColor: tone === 'green' ? '#dbfce7' : '#e5eeff' }}>
                <Icon className="w-4 h-4" style={{ color: tone === 'green' ? '#267a47' : '#215bcf' }} />
              </div>
              <p className="text-xs font-medium text-label truncate">{label}</p>
              <p className="text-2xl font-semibold text-gray-900 mt-0.5 tracking-tight whitespace-nowrap">{value}</p>
              <p className="text-xs text-[#6b6b6b] mt-1 truncate">{sub}</p>
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 grid grid-cols-8 divide-x divide-gray-100 overflow-hidden">
          {funnel.map(([label, n, v]) => (
            <div key={label} className="px-4 py-3.5 min-w-0">
              <p className="text-xs font-medium text-label leading-4 min-h-8">{label}</p>
              <p className="text-lg font-semibold mt-0.5 tabular-nums text-gray-900">{n}</p>
              <p className="text-xs text-[#6b6b6b] tabular-nums truncate">{v}</p>
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <h2 data-t="chart" className="text-sm font-semibold text-gray-900">{sl ? 'Vrednost ponudb po času' : 'Quote value over time'}</h2>
            <div className="shrink-0 inline-flex rounded-[10px] border border-gray-200 p-0.5">
              <span className="h-7 px-3 rounded-lg text-xs font-medium inline-flex items-center bg-gray-900 text-white">{sl ? 'Vrednost' : 'Value'}</span>
              <span className="h-7 px-3 rounded-lg text-xs font-medium inline-flex items-center text-[#5e5e5e]">{sl ? 'Število' : 'Count'}</span>
            </div>
          </div>
          <div className="relative h-[300px] pt-6">
            <div className="absolute left-[64px] right-2 top-6 bottom-[52px]">
              {[0, 1, 2, 3, 4].map(i => <div key={i} className="absolute left-0 right-0" style={{ top: `${i * 25}%`, borderTop: '1px dashed #eeeff1' }} />)}
              {['24,0k €', '18,0k €', '12,0k €', '6,0k €', '0 €'].map((l, i) => <span key={l} className="absolute -left-[64px] w-[56px] text-right text-[12px] text-[#5e5e5e] -translate-y-1/2" style={{ top: `${i * 25}%` }}>{l}</span>)}
              <div className="absolute inset-0 flex items-end">
                {weeks.map(([w, s, won], i) => (
                  <div key={w} data-t={i === 9 ? 'bar-hover' : undefined} className="relative flex-1 h-full flex items-end justify-center gap-1 px-[1.5%]"
                    style={{ backgroundColor: i === 9 && tip ? '#f4f4f5' : 'transparent', transition: 'background-color 200ms' }}>
                    {i === 9 && <div className="absolute z-10 left-[calc(100%+8px)] top-[30%] bg-white px-3 py-2.5 whitespace-nowrap text-[13px] font-medium"
                      style={{ borderRadius: 10, border: '1px solid #eeeff1', opacity: tip ? 1 : 0, transition: `opacity 200ms ${EASE}` }}>
                      <p className="text-gray-900">{w}</p>
                      <p className="mt-1" style={{ color: D_BLUE.light === '#bfdbfe' ? '#93b8f5' : D_BLUE.light }}>{sl ? 'Poslano' : 'Sent'} : {(s * 1000).toLocaleString('de-DE')},00 €</p>
                      <p className="mt-0.5" style={{ color: D_BLUE.dark }}>{sl ? 'Dobljeno' : 'Won'} : {(won * 1000).toLocaleString('de-DE')},00 €</p>
                    </div>}
                    {[[s, D_BLUE.light], [won, D_BLUE.dark]].map(([v, c], j) => (
                      <div key={j} className="relative flex-1 max-w-[40px] rounded-t-[6px]"
                        style={{ height: `${((v as number) / 24) * 100}%`, backgroundColor: c as string, transform: on ? 'scaleY(1)' : 'scaleY(0.1)', transformOrigin: 'bottom', transition: `transform 700ms ${EASE} ${i * 40}ms` }}>
                        <span className="absolute -top-[17px] left-1/2 -translate-x-1/2 text-[11px] text-[#5e5e5e] whitespace-nowrap" style={{ opacity: on ? 1 : 0, transition: `opacity 300ms ${EASE} ${500 + i * 40}ms` }}>{k(v as number)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="absolute left-[64px] right-2 bottom-[30px] flex">
              {weeks.map(([w]) => <span key={w} className="flex-1 text-center text-[12px] text-[#5e5e5e]">{w}</span>)}
            </div>
            <div className="absolute left-0 right-0 bottom-0 flex justify-center gap-4 text-[12px] text-[#5e5e5e]">
              <span className="flex items-center gap-1"><span className="w-2 h-2" style={{ backgroundColor: D_BLUE.light }} />{sl ? 'Poslano' : 'Sent'}</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2" style={{ backgroundColor: D_BLUE.dark }} />{sl ? 'Dobljeno' : 'Won'}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  )

  const pages: Record<Page, React.ReactNode> = { quotes: quotesPage, customers: customersPage, windows: windowsPage, reports: reportsPage }

  // ───────── the sidebar, as the app draws it ─────────
  const navItem = (key: string, label: string, Icon: typeof House, count?: number) => (
    <div key={key} data-t={`nav-${key}`}
      className={`flex items-center gap-2.5 px-3 py-1.5 mb-0.5 rounded-lg text-sm font-medium text-gray-900 ${key === scene.page ? 'bg-[#f1f1f1]' : hover(`nav-${key}`) ? 'bg-[#f6f6f6]' : ''}`}
      style={{ transition: `background-color 220ms ${EASE}` }}>
      <Icon className="w-4 h-4 shrink-0 text-gray-500" />
      {label}
      {count !== undefined && <span className="ml-auto inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-md bg-[#e5eeff] text-[#215bcf] text-xs font-medium tabular-nums">{count}</span>}
    </div>
  )

  const names = sl ? ['Ponudbe', 'Stranke', 'Konfigurator', 'Poročila'] : ['Quotes', 'Customers', 'Configurator', 'Reports']

  return (
    <div ref={wrap} className="overflow-hidden">
      <div className="mx-auto" style={{ width: narrow ? 'min(1508px, 94vw)' : 'min(1508px, 86vw)' }}>
        <div className="rounded-[36px] p-2.5 sm:p-3.5"
          style={{
            backgroundColor: '#e1ebfc',
            opacity: here ? 1 : 0,
            transform: here ? 'none' : 'translateY(44px)', // no scaling on the way in: a scaled app canvas is drawn blurred until it settles
            transition: `opacity 900ms ${EASE}, transform 1400ms ${EASE}`,
          }}>
          <div ref={surface} className="relative rounded-[20px] sm:rounded-[28px] bg-white overflow-hidden select-none"
            style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW, aspectRatio: narrow ? '0.9 / 1' : '2.25 / 1' }}>
            {/* the app as on a 1680 px screen, shrunk evenly like a picture; what is taller is cut off */}
            <div className="app-ui absolute top-0 flex bg-white" style={{ left: -(panOff * fit.scale), width: W, height: fit.h, transform: `scale(${fit.scale})`, transformOrigin: 'top left', color: APP_INK, transition: `left 620ms ${EASE}` }}>
              <aside data-nav className="w-72 bg-gray-50 border-r border-gray-200 flex flex-col h-full shrink-0">
                <div className="h-[57px] px-4 border-b border-gray-200 flex items-center justify-between shrink-0">
                  <AppLogo size="sm" />
                  <PanelLeft className="w-[18px] h-[18px] text-gray-400" />
                </div>
                <div className="px-3 pt-3 pb-1">
                  <div className="flex items-center gap-2 px-2.5 py-1 bg-white rounded-md border border-gray-200">
                    <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                    <p className="text-sm font-medium text-gray-900 truncate">Vitrea okna d.o.o.</p>
                  </div>
                </div>
                <nav className="flex-1 py-2 px-2">
                  {navItem('home', sl ? 'Domov' : 'Home', House)}
                  <div className="mt-4">
                    <div className="flex items-center gap-1 w-full px-2 py-1 mb-0.5 text-xs font-medium text-gray-500"><ChevronDown className="w-3 h-3" />{sl ? 'Prodaja' : 'Sales'}</div>
                    {navItem('quotes', sl ? 'Ponudbe' : 'Quotes', FileText, 3)}
                    {navItem('customers', sl ? 'Stranke' : 'Customers', Users)}
                    {navItem('windows', sl ? 'Konfigurator' : 'Configurator', Grid2x2)}
                    {navItem('publishing', sl ? 'Objava' : 'Publishing', Globe)}
                  </div>
                  <div className="mt-4">{navItem('reports', sl ? 'Poročila' : 'Reports', ChartColumn)}</div>
                </nav>
                <div className="border-t border-gray-200 p-2">
                  {navItem('users', sl ? 'Uporabniki' : 'Users', UserCog)}
                  {navItem('settings', sl ? 'Nastavitve' : 'Settings', Settings)}
                  <div className="flex items-center gap-2.5 px-3 py-2 mt-1">
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-gray-700" style={{ backgroundColor: PEOPLE.JN[1] }}>JN</span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium text-gray-900 truncate">Janez Novak</p><p className="text-xs text-gray-500 truncate">janez@vitrea-okna.si</p></div>
                    <LogOut className="w-4 h-4 text-gray-400" />
                  </div>
                </div>
              </aside>
              <main className="flex-1 min-w-0 grid bg-white">
                {SCENES.map((s, i) => <Layer key={i} n={i}>{pages[s.page]}</Layer>)}
              </main>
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
        <div className="mt-10 sm:mt-12 flex flex-col items-center">
          <div className="flex items-center justify-center gap-4">
            <button type="button" onClick={() => jump(at - 1)} aria-label={sl ? 'Nazaj' : 'Back'}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-black/5" style={{ color: MUTED }}>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="flex items-center gap-2">
              {names.map((b, i) => (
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
    </div>
  )
}

// The app itself, played inside one window: home, quotes, reports, customers and then every main section.
// The window arrives once as the reader scrolls to it (the same way the configurator story does), the pages
// cross-fade inside it, and one clock decides which page is on, where the pointer is and when it presses.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { House, FileText, ChartColumn, Users, Grid2x2, Globe, Building2, Search, Plus, ChevronDown, Tags, UserCog, Settings } from 'lucide-react'
import AppLogo from '../ui/AppLogo'

const INK = '#101112'
const BLUE = '#2563eb'
const GREEN = '#267a47'
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const SHADOW = '0 12px 40px rgba(60,79,109,0.10), 0 2px 8px rgba(60,79,109,0.05)'

type Page = 'home' | 'quotes' | 'reports' | 'customers' | 'windows' | 'settings'
interface Beat { at: number; target: string; click?: boolean }
interface Scene { dur: number; page: Page; beats: Beat[] }

const SCENES: Scene[] = [
  { dur: 2200, page: 'home', beats: [{ at: 500, target: 'nav-quotes' }, { at: 1500, target: 'nav-quotes', click: true }] },
  { dur: 3000, page: 'quotes', beats: [{ at: 500, target: 'nav-customers' }, { at: 2300, target: 'nav-customers', click: true }] },
  { dur: 3000, page: 'customers', beats: [{ at: 500, target: 'nav-windows' }, { at: 2300, target: 'nav-windows', click: true }] },
  { dur: 3000, page: 'windows', beats: [{ at: 500, target: 'nav-reports' }, { at: 2300, target: 'nav-reports', click: true }] },
  { dur: 4000, page: 'reports', beats: [] },
]
const LOOP = SCENES.reduce((a, s) => a + s.dur, 0)

// the app's own labels, in both languages
const L = {
  home: ['Domov', 'Home'], reports: ['Poročila', 'Reports'], sales: ['Prodaja', 'Sales'],
  quotes: ['Ponudbe', 'Quotes'], customers: ['Stranke', 'Customers'], windows: ['Konfigurator', 'Configurator'],
  publishing: ['Objava', 'Publishing'], services: ['Storitve', 'Services'], users: ['Uporabniki', 'Users'], settings: ['Nastavitve', 'Settings'],
}

const STATUS: Record<string, { c: string; bg: string; fg: string }> = {
  enquiry: { c: 'Povpraševanje', bg: '#feeee1', fg: '#9e3f00' },
  sent: { c: 'Poslano', bg: '#fef3cd', fg: '#8a6100' },
  won: { c: 'Pridobljeno', bg: '#dbfce7', fg: '#267a47' },
  draft: { c: 'Osnutek', bg: '#eeeff1', fg: '#52525b' },
  issued: { c: 'Izdano', bg: '#f0eafd', fg: '#6b3fc4' },
  downloaded: { c: 'Preneseno', bg: '#fde8f3', fg: '#a3195b' },
}
const STATUS_EN: Record<string, string> = { enquiry: 'Enquiry', sent: 'Sent', won: 'Won', draft: 'Draft', issued: 'Issued', downloaded: 'Downloaded' }

export default function CrmStory({ lang }: { lang: 'sl' | 'en' }) {
  const sl = lang === 'sl'
  const tx = (k: keyof typeof L) => (sl ? L[k][0] : L[k][1])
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

  // the window arrives once, as it scrolls into view, and it only plays while it can be seen
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    if (still) { setHere(true); return }
    const io = new IntersectionObserver(([e]) => { setLive(e.isIntersecting); if (e.isIntersecting) setHere(true) }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [still])

  useEffect(() => {
    if (!live || still) return
    startRef.current = performance.now() - tRef.current
    const id = setInterval(() => { tRef.current = (performance.now() - startRef.current) % LOOP; setT(tRef.current) }, 50)
    return () => clearInterval(id)
  }, [live, still])

  let at = 0
  let local = still ? 0 : t
  while (at < SCENES.length - 1 && local >= SCENES[at].dur) { local -= SCENES[at].dur; at++ }
  const scene = SCENES[at]
  const beat = [...scene.beats].reverse().find(b => local >= b.at) ?? scene.beats[0]
  const press = scene.beats.find(b => b.click && local >= b.at && local < b.at + 340)
  const pressId = press ? `${at}-${press.at}` : null
  const target = beat?.target

  const spot = (name: string) => {
    const card = surface.current
    const el = card?.querySelector<HTMLElement>(`[data-t="${name}"]`)
    if (!card || !el) return null
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect()
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 }
  }

  useLayoutEffect(() => {
    const p = hand.current
    if (!p) return
    const s = target ? spot(target) : null
    if (!s) { p.style.opacity = '0'; return }
    p.style.opacity = '1'
    p.style.left = `${s.x - 4}px`
    p.style.top = `${s.y - 3}px`
  })

  useLayoutEffect(() => {
    const r = ring.current
    const s = press ? spot(press.target) : null
    if (!r || !s) return
    r.style.left = `${s.x - 16}px`
    r.style.top = `${s.y - 16}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressId])

  const activeKey = scene.page === 'home' ? 'home' : scene.page

  // ---- pieces of the app ----
  const Layer = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <div data-layer={n} className="min-w-0" style={{ gridArea: '1 / 1', opacity: n === at ? 1 : 0, transition: `opacity 420ms ${EASE}`, pointerEvents: 'none' }} aria-hidden={n !== at}>
      {children}
    </div>
  )

  const Header = ({ title, count, action }: { title: string; count?: number; action?: string }) => (
    <div className="h-[57px] -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 mb-5 px-4 flex items-center justify-between border-b border-gray-200 bg-white">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium text-gray-900">{title}</h3>
        {count !== undefined && <span className="text-xs font-medium text-gray-600 px-1.5 py-0.5 rounded bg-gray-100">{count}</span>}
      </div>
      {action && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: INK }}><Plus className="w-4 h-4" />{action}</span>}
    </div>
  )

  const Badge = ({ s }: { s: string }) => {
    const st = STATUS[s]
    return <span className="inline-flex items-center px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ color: st.fg, backgroundColor: st.bg }}>{sl ? st.c : STATUS_EN[s]}</span>
  }

  const Table = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <table className="w-full text-sm font-medium">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>{head.map(h => <th key={h} className="px-4 py-2.5 text-left text-xs font-medium text-[#5e5e5e] whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className={`px-4 py-3 whitespace-nowrap ${j === r.length - 1 && typeof c === 'string' && /€/.test(c) ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  const Stat = ({ label, value, badge, badgeTone }: { label: string; value: string; badge?: string; badgeTone?: 'blue' | 'green' }) => (
    <div className="bg-white p-4">
      <p className="text-xs font-medium text-[#5e5e5e]">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="text-2xl font-semibold text-gray-900 tracking-tight tabular-nums">{value}</p>
        {badge && <span className="text-xs font-medium px-1.5 py-0.5 rounded tabular-nums" style={badgeTone === 'green' ? { color: GREEN, backgroundColor: '#dbfce7' } : { color: '#215bcf', backgroundColor: '#e5eeff' }}>{badge}</span>}
      </div>
    </div>
  )

  const pages: Record<Page, React.ReactNode> = {
    home: (
      <>
        <Header title={tx('home')} />
        <div className="rounded-xl border border-gray-200 bg-white grid grid-cols-2 sm:grid-cols-4 divide-x divide-gray-100 overflow-hidden">
          <Stat label={sl ? 'Nova povpraševanja' : 'New enquiries'} value="4" badge="+2" badgeTone="green" />
          <Stat label={sl ? 'Odprte ponudbe' : 'Open quotes'} value="24" />
          <Stat label={sl ? 'Pridobljene' : 'Won'} value="38 %" badge="+6 %" badgeTone="green" />
          <Stat label={sl ? 'Vrednost letos' : 'Value this year'} value="48.250 €" />
        </div>
        <div className="mt-5 rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm font-medium text-gray-900">{sl ? 'Zadnje aktivnosti' : 'Latest activity'}</p>
          <div className="mt-3 divide-y divide-gray-200">
            {[[sl ? 'Kovač d.o.o. je oddal povpraševanje' : 'Kovač d.o.o. sent an enquiry', sl ? 'pred 5 min' : '5 min ago'], [sl ? 'Ponudba PON-2026-041 je pridobljena' : 'Quote PON-2026-041 was won', sl ? 'pred 1 h' : '1 h ago'], [sl ? 'Marija Zupan je prenesla ponudbo' : 'Marija Zupan downloaded a quote', sl ? 'včeraj' : 'yesterday']].map(([a, b]) => (
              <div key={a} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-gray-900">{a}</span><span className="text-xs text-[#7f7f7f]">{b}</span>
              </div>
            ))}
          </div>
        </div>
      </>
    ),
    quotes: (
      <>
        <Header title={tx('quotes')} count={6} action={sl ? 'Nova ponudba' : 'New quote'} />
        <div className="mb-4 flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <div className="h-8 w-64 pl-9 pr-3 flex items-center rounded-[10px] border border-gray-200 bg-white text-sm text-[#7f7f7f]">{sl ? 'Išči ponudbe' : 'Search quotes'}</div>
          </div>
        </div>
        <Table
          head={[sl ? 'Številka' : 'Number', sl ? 'Stranka' : 'Customer', sl ? 'Status' : 'Status', sl ? 'Vrednost' : 'Value']}
          rows={[
            ['PON-2026-041', 'Kovač d.o.o.', <Badge key="a" s="won" />, '1.240,00 €'],
            ['PON-2026-042', 'Marija Zupan', <Badge key="b" s="sent" />, '2.105,00 €'],
            ['PON-2026-043', 'Lesnina Krško', <Badge key="c" s="enquiry" />, '3.480,00 €'],
            ['PON-2026-044', 'Ana Horvat', <Badge key="d" s="downloaded" />, '890,00 €'],
            ['PON-2026-045', 'Gradnja Lesnik', <Badge key="e" s="draft" />, '5.120,00 €'],
          ]}
        />
      </>
    ),
    reports: (
      <>
        <Header title={tx('reports')} />
        <div className="rounded-xl border border-gray-200 bg-white grid grid-cols-2 sm:grid-cols-4 divide-x divide-gray-100 overflow-hidden">
          <Stat label={sl ? 'Ponudbe' : 'Quotes'} value="342" badge="+12 %" badgeTone="green" />
          <Stat label={sl ? 'Potrjeno' : 'Confirmed'} value="38 %" />
          <Stat label={sl ? 'Povprečna vrednost' : 'Average value'} value="1.410 €" />
          <Stat label={sl ? 'Čas do ponudbe' : 'Time to quote'} value="5 min" />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-sm font-medium text-gray-900">{sl ? 'Vrednost ponudb po mesecih' : 'Quote value by month'}</p>
            <div className="mt-4 flex h-[160px] items-end gap-3">
              {[['jan', 38], ['feb', 52], ['mar', 44], ['apr', 66], ['maj', 58], ['jun', 84]].map(([m, h], i) => (
                <div key={m as string} className="flex h-full flex-1 flex-col items-center justify-end">
                  <div className="w-full rounded-t-md" style={{ height: `${h}%`, backgroundColor: i === 5 ? GREEN : BLUE, opacity: i === 5 ? 1 : 0.85 }} />
                  <span className="mt-1.5 text-[11px] text-[#7f7f7f]">{sl ? m : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'][i]}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-sm font-medium text-gray-900">{sl ? 'Viri povpraševanj' : 'Enquiry sources'}</p>
            <div className="mt-4 space-y-4">
              {[[sl ? 'Spletni konfigurator' : 'Website configurator', 46], [sl ? 'Telefon' : 'Phone', 22], [sl ? 'E-pošta' : 'E-mail', 18], [sl ? 'Sejem' : 'Trade fair', 14]].map(([n, p]) => (
                <div key={n as string}>
                  <div className="flex justify-between text-sm"><span className="text-gray-900">{n}</span><span className="tabular-nums text-[#5e5e5e]">{p} %</span></div>
                  <div className="mt-1.5 h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${p}%`, backgroundColor: BLUE }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    ),
    customers: (
      <>
        <Header title={tx('customers')} count={4} action={sl ? 'Nova stranka' : 'New customer'} />
        <Table
          head={[sl ? 'Stranka' : 'Customer', sl ? 'Kraj' : 'City', sl ? 'Ponudbe' : 'Quotes', sl ? 'Skupaj' : 'Total']}
          rows={[
            ['Kovač d.o.o.', 'Ljubljana', '5', '12.480,00 €'],
            ['Marija Zupan', 'Maribor', '2', '1.960,00 €'],
            ['Lesnina Krško', 'Krško', '7', '21.340,00 €'],
            ['Ana Horvat', 'Kranj', '1', '2.150,00 €'],
          ]}
        />
      </>
    ),
    windows: (
      <>
        <Header title={tx('windows')} action={sl ? 'Shrani' : 'Save'} />
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-200">
            {[[sl ? 'Okna' : 'Windows', true], [sl ? 'Drsna okna' : 'Sliding windows', true], [sl ? 'Balkonska vrata' : 'Balcony doors', true], [sl ? 'Drsne stene' : 'Sliding walls', false], [sl ? 'Strešna okna' : 'Roof windows', true]].map(([n, on]) => (
              <div key={n as string} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="text-gray-900">{n as string}</span>
                <span className="relative inline-flex h-5 w-9 rounded-full" style={{ backgroundColor: on ? BLUE : '#e5e7eb' }}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white ${on ? 'right-0.5' : 'left-0.5'}`} /></span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-sm font-medium text-gray-900">{sl ? 'Predogled konfiguratorja' : 'Configurator preview'}</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[0, 1, 2].map(i => (
                <div key={i} className="rounded-lg border p-3" style={{ borderColor: i === 1 ? BLUE : '#e5e7eb' }}>
                  <div className="relative h-14 rounded-[4px] border-2" style={{ borderColor: INK }}><span className="absolute inset-y-0 w-[2px]" style={{ left: '50%', backgroundColor: INK }} /></div>
                  <p className="mt-2 text-xs text-gray-600">{[sl ? 'Krilno' : 'Casement', sl ? 'Vrtljivo' : 'Tilt', sl ? 'Drsno' : 'Sliding'][i]}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2.5 text-sm">
              <span className="text-[#5e5e5e]">{sl ? 'Objavljeno na' : 'Published at'}</span>
              <span className="font-medium text-gray-900">vitrea-demo.si</span>
            </div>
          </div>
        </div>
      </>
    ),
    settings: (
      <>
        <Header title={tx('settings')} action={sl ? 'Shrani' : 'Save'} />
        <div className="grid gap-5 lg:grid-cols-[180px_minmax(0,1fr)]">
          <div className="space-y-1 text-sm">
            {[[sl ? 'Podjetje' : 'Company', true], [sl ? 'Cene in DDV' : 'Prices and VAT', false], [sl ? 'Uporabniki' : 'Users', false], [sl ? 'Obvestila' : 'Notifications', false]].map(([n, on]) => (
              <div key={n as string} className={`rounded-lg px-3 py-2 ${on ? 'bg-[#f1f1f1] font-medium text-gray-900' : 'text-[#5e5e5e]'}`}>{n as string}</div>
            ))}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-200">
            {[[sl ? 'Naziv podjetja' : 'Company name', 'Vitrea okna d.o.o.'], [sl ? 'ID za DDV' : 'VAT ID', 'SI 12345678'], [sl ? 'Stopnja DDV' : 'VAT rate', '22 %'], [sl ? 'E-pošta za ponudbe' : 'E-mail for quotes', 'info@vitrea-demo.si']].map(([k, v]) => (
              <div key={k as string} className="grid grid-cols-[160px_minmax(0,1fr)] items-center gap-3 px-4 py-3 text-sm">
                <span className="text-[#5e5e5e]">{k as string}</span>
                <div className="h-8 flex items-center rounded-[10px] border border-gray-200 px-3 text-gray-900">{v as string}</div>
              </div>
            ))}
          </div>
        </div>
      </>
    ),
  }

  // ---- the sidebar, as in the app ----
  const navItem = (key: string, label: string, Icon: typeof House, count?: number) => {
    const on = key === activeKey
    return (
      <li key={key} data-t={`nav-${key}`} className={`flex items-center gap-2.5 px-3 py-1.5 mb-0.5 rounded-lg text-sm font-medium whitespace-nowrap ${on ? 'bg-[#f1f1f1] text-gray-900' : 'text-gray-900'}`} style={{ transition: `background-color 300ms ${EASE}` }}>
        <Icon className="w-4 h-4 shrink-0 text-gray-500" />
        {label}
        {count !== undefined && <span className="ml-auto inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-md bg-[#e5eeff] text-[#215bcf] text-xs font-medium tabular-nums">{count}</span>}
      </li>
    )
  }

  return (
    <div ref={wrap}>
      <style>{'@keyframes crm-ring{0%{transform:scale(.5);opacity:.9}100%{transform:scale(1.9);opacity:0}}'}</style>
      <div ref={surface} className="relative overflow-hidden rounded-[24px] p-4 sm:p-8" style={{ backgroundColor: '#eef4fd', transform: here ? 'none' : 'translateY(56px) scale(0.97)', opacity: here ? 1 : 0, transition: `transform 1000ms ${EASE}, opacity 900ms ${EASE}` }}>
        <div className="relative grid overflow-hidden rounded-xl bg-white grid-cols-1 lg:grid-cols-[288px_minmax(0,1fr)]" style={{ boxShadow: SHADOW, border: '1px solid #e5e7eb' }}>
          <aside className="bg-gray-50 border-b lg:border-b-0 lg:border-r border-gray-200 flex flex-col">
            <div className="h-[57px] px-4 border-b border-gray-200 flex items-center"><AppLogo size="sm" /></div>
            <div className="px-3 pt-3 pb-1">
              <div className="flex items-center gap-2 px-2.5 py-1 bg-white rounded-md border border-gray-200">
                <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                <p className="text-sm font-medium text-gray-900 truncate">Vitrea okna d.o.o.</p>
              </div>
            </div>
            <nav className="py-2 px-2">
              {navItem('home', tx('home'), House)}
              <div className="mt-4">
                <div className="flex items-center gap-1 w-full px-2 py-1 mb-0.5 text-xs font-medium text-gray-500"><ChevronDown className="w-3 h-3" />{tx('sales')}</div>
                {navItem('quotes', tx('quotes'), FileText, 4)}
                {navItem('customers', tx('customers'), Users)}
                {navItem('windows', tx('windows'), Grid2x2)}
                {navItem('publishing', tx('publishing'), Globe)}
                {navItem('services', tx('services'), Tags)}
              </div>
              <div className="mt-4">{navItem('reports', tx('reports'), ChartColumn)}</div>
            </nav>
            <div className="mt-auto border-t border-gray-200 p-2">
              {navItem('users', tx('users'), UserCog)}
              {navItem('settings', tx('settings'), Settings)}
            </div>
          </aside>
          <main className="min-w-0 grid p-5 sm:p-6 min-h-[440px] sm:min-h-[500px] content-start">
            {SCENES.map((s, i) => <Layer key={i} n={i}>{pages[s.page]}</Layer>)}
          </main>
        </div>
        <div className="relative mt-4 grid grid-cols-4 gap-3">
          {(['quotes', 'customers', 'windows', 'reports'] as const).map(k => {
            const on = k === scene.page
            return (
              <div key={k} className="min-w-0">
                <div className="h-1 rounded-full" style={{ backgroundColor: on ? INK : 'rgba(16,17,18,0.12)', transition: `background-color 300ms ${EASE}` }} />
                <p className="mt-2 truncate text-[12px]" style={{ color: on ? INK : '#5e5e5e', fontWeight: on ? 600 : 400, transition: `color 300ms ${EASE}` }}>{tx(k)}</p>
              </div>
            )
          })}
        </div>
        <span ref={hand} className="pointer-events-none absolute z-20" style={{ transition: `left 620ms ${EASE}, top 620ms ${EASE}, opacity 300ms`, opacity: 0 }}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6 2 4 7-3 1.5-4-7-4 4z" fill={INK} stroke="#ffffff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </span>
        <span ref={ring} key={pressId ?? 'none'} className="pointer-events-none absolute z-10 h-8 w-8 rounded-full" style={{ border: `2px solid ${BLUE}`, animation: pressId ? 'crm-ring 340ms ease-out' : 'none', opacity: 0 }} />
      </div>
    </div>
  )
}


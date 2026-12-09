import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Users, FileText, Activity, TrendingUp, AlertTriangle, ArrowRight, Receipt } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Warning } from '../lib/plans'
import { PlanBadge, companyWarning, WARNING_STYLE } from '../lib/plans'
import type { AdminCompany, Overview, Billing, Invoice, MonthRow } from '../lib/superAdmin'
import { PERIODS, num, money, day, delta, invoiceState, monthlyPrice, dateWindow, inWindow } from '../lib/superAdmin'
import { ComboFilter } from '../components/ui/ComboFilter'
import { DateRangeFilter } from '../components/ui/DateRangeFilter'
import { FilterSelect } from '../components/ui/FilterSelect'
import { BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { PLANS, PLAN_STATUS } from '../lib/plans'

/** The platform at a glance: what came in during the period, how it compares, and what needs looking at. */
export default function SuperAdminDashboardPage() {
  const [days, setDays] = useState<number>(() => {
    const v = Number(localStorage.getItem('sa-days')); return PERIODS.some(([d]) => d === v) ? v : 30
  })
  const [over, setOver] = useState<Overview | null>(null)
  const [companies, setCompanies] = useState<AdminCompany[]>([])
  const [bill, setBill] = useState<Billing | null>(null)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      supabase.rpc('get_platform_overview', { p_days: days }),
      supabase.rpc('get_platform_companies'),
      supabase.rpc('get_billing_overview', { p_days: days }),
      supabase.rpc('get_platform_invoices'),
      // the value of the quotes month by month: the overview counts them, so the sum is made here
      supabase.from('quotes').select('created_at, total_net').gte('created_at', monthsBack(11)).limit(20000),
    ]).then(([o, c, b, i, q]) => {
      if (!alive) return
      const byMonth: Record<string, number> = {}
      for (const r of (q.data as { created_at: string; total_net: number | null }[]) ?? []) {
        const k = String(r.created_at).slice(0, 7)
        byMonth[k] = (byMonth[k] ?? 0) + (Number(r.total_net) || 0)
      }
      const ov = (o.data as Overview) ?? null
      setOver(ov ? { ...ov, months: (ov.months ?? []).map(m => ({ ...m, value: m.value ?? byMonth[m.month] ?? 0 })) } : null)
      setCompanies((c.data as AdminCompany[]) ?? [])
      setBill((b.data as Billing) ?? null)
      setInvoices((i.data as Invoice[]) ?? [])
      setLoading(false)
    })
    return () => { alive = false }
  }, [days])

  // what the pies are drawn from: one company or all of them, and when they registered
  const [pick, setPick] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  function chooseDays(d: number) { setDays(d); try { localStorage.setItem('sa-days', String(d)) } catch { /* ignore */ } }

  const win = dateWindow('', from, to)
  const rows = companies.filter(c => (pick === 'all' || c.id === pick) && inWindow(c.created_at, win))
  const sum = (f: (c: AdminCompany) => number) => rows.reduce((a, c) => a + f(c), 0)
  const planSlices = (f: (c: AdminCompany) => number, only?: (c: AdminCompany) => boolean) =>
    Object.keys(PLANS).map((p, i) => ({
      name: PLANS[p]?.label ?? p,
      value: Math.round(rows.filter(c => (c.plan ?? 'trial') === p && (!only || only(c))).reduce((a, c) => a + f(c), 0)),
      fill: CHART[i % CHART.length],
    }))

  const attention = companies
    .map(c => ({ c, w: companyWarning(c) }))
    .filter((x): x is { c: AdminCompany; w: Warning } => !!x.w)
    .sort((a, b) => ORDER.indexOf(a.w.kind) - ORDER.indexOf(b.w.kind))
  const newest = [...companies].slice(0, 5)
  // unpaid and past its date: the one list that costs money to ignore
  const overdue = invoices.filter(i => invoiceState(i) === 'overdue')
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at))

  // the whole platform in four numbers, whatever period is chosen below
  const kpis = over ? [
    { icon: Building2, tone: 'blue', label: 'Število podjetij', value: num(over.companies) },
    { icon: Users, tone: 'green', label: 'Število uporabnikov', value: num(over.users) },
    { icon: FileText, tone: 'blue', label: 'Število ponudb', value: num(over.quotes) },
    { icon: Activity, tone: 'green', label: 'Skupna vrednost ponudb', value: money(over.quote_value) },
  ] as const : []

  return (
    <div>
      <div className="px-4 lg:px-6 py-4 border-b border-gray-200 bg-white flex flex-wrap items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#e5eeff] flex items-center justify-center shrink-0">
          <TrendingUp className="w-4 h-4 text-[#215bcf]" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-gray-900 leading-tight">Nadzorna plošča</h1>
          <p className="text-xs text-[#6b6b6b]">Pregled platforme</p>
        </div>
      </div>

      <div className="px-4 lg:px-6 pt-5 flex flex-wrap items-center gap-2">
        <FilterSelect compact label="Obdobje" value={String(days)} allLabel="30 dni"
          options={PERIODS.map(([d, label]) => ({ value: String(d), label }))}
          onChange={(v: string) => chooseDays(Number(v) || 30)} />
        <ComboFilter options={companies.map(c => [c.id, c.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], 'sl'))}
          value={pick} onChange={setPick} placeholder="Podjetje" allLabel="Vsa podjetja" />
        <DateRangeFilter label="Registrirano" allLabel="Vse" from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t) }} />
        {(pick !== 'all' || from || to) && <button type="button" onClick={() => { setPick('all'); setFrom(''); setTo('') }}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-[#5e5e5e] hover:text-gray-900 hover:bg-gray-100 transition-colors">Počisti</button>}
      </div>

      <div className="p-4 lg:p-6 space-y-5">
        {loading ? (
          <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
        ) : !over ? (
          <div className="flex items-center justify-center h-64 text-sm text-[#6b6b6b]">Podatkov ni bilo mogoče naložiti.</div>
        ) : (
          <>
            {/* what happened in the period, against the period before it */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {kpis.map(k => (
                <div key={k.label} className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-3 ${k.tone === 'blue' ? 'bg-[#e5eeff]' : 'bg-[#dbfce7]'}`}>
                    <k.icon className={`w-4 h-4 ${k.tone === 'blue' ? 'text-[#215bcf]' : 'text-[#267a47]'}`} />
                  </div>
                  <p className="text-xs font-medium text-[#6b6b6b]">{k.label}</p>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <p className="text-2xl font-semibold text-gray-900 tracking-[-0.02em] tabular-nums">{k.value}</p>
                  </div>

                </div>
              ))}
            </div>

            {/* the twelve months behind us, each number its own chart, so a run of them can be read at a glance */}
            <div className="grid gap-5 lg:grid-cols-2">
              <MonthChart title="Število podjetij" rows={over.months} field="companies" tone="blue" />
              <MonthChart title="Število uporabnikov" rows={over.months} field="users" tone="green" />
              <MonthChart title="Število ponudb" rows={over.months} field="quotes" tone="blue" />
              <MonthChart title="Vrednost ponudb" rows={over.months} field="value" tone="green" money />
            </div>

            {/* what they pay for, whether their configurator is up, and where the quotes come from */}
            <div className="grid gap-5 lg:grid-cols-3">
              <PiePanel title="Podjetja po paketih" total={rows.length} unit="podjetij"
                slices={planSlices(() => 1)} />
              <PiePanel title="Status konfiguratorja po podjetjih" total={rows.length} unit="podjetij"
                slices={[
                  { name: 'Objavljen', value: rows.filter(c => c.published).length, fill: CHART[2] },
                  { name: 'Ni objavljen', value: rows.filter(c => !c.published).length, fill: CHART[3] },
                ]} />
              <PiePanel title="Število ponudb glede na izvor" total={sum(c => c.quotes)} unit="ponudb"
                slices={[
                  { name: 'Prek konfiguratorja', value: sum(c => c.web_quotes), fill: CHART[0] },
                  { name: 'Ročno v aplikaciji', value: Math.max(sum(c => c.quotes) - sum(c => c.web_quotes), 0), fill: CHART[1] },
                ]} />
            </div>

            {/* what the companies are worth and who carries the users */}
            <div className="grid gap-5 lg:grid-cols-3">
              <PiePanel title="Mesečni prihodek po paketih" unit="na mesec" fmt={money}
                total={money(rows.filter(c => c.plan_status === 'active').reduce((a, c) => a + monthlyPrice(c), 0))}
                slices={planSlices(monthlyPrice, c => c.plan_status === 'active')} />
              <PiePanel title="Uporabniki po paketih" unit="uporabnikov" total={sum(c => c.users)}
                slices={planSlices(c => c.users)} />
              <PiePanel title="Podjetja po stanju naročnine" unit="podjetij" total={rows.length}
                slices={Object.keys(PLAN_STATUS).map((st, i) => ({
                  name: PLAN_STATUS[st]?.label ?? st,
                  value: rows.filter(c => c.plan_status === st).length,
                  fill: CHART[i % CHART.length],
                }))} />
            </div>

            {bill && (bill.months ?? []).some(m => m.invoiced > 0 || m.paid > 0) && (
              <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
                <h2 className="text-sm font-semibold text-gray-900">Izdano in plačano po mesecih</h2>
                <div className="mt-4"><ResponsiveContainer width="100%" height={300}>
                  <BarChart data={bill.months} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} barGap={4} barCategoryGap="28%">
                    <CartesianGrid strokeDasharray="3 3" stroke="#eeeff1" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
                    <YAxis width={64} tickFormatter={moneyShort} tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: '#f4f4f5' }} labelFormatter={l => monthLabel(String(l))} formatter={((v: unknown) => money(Number(v))) as never}
                      contentStyle={{ borderRadius: 10, border: '1px solid #eeeff1', fontSize: 13, fontWeight: 500 }} />
                    <Bar isAnimationActive={false} dataKey="invoiced" name="Izdano" fill={CHART[1]} radius={[6, 6, 0, 0]} maxBarSize={40} />
                    <Bar isAnimationActive={false} dataKey="paid" name="Plačano" fill={CHART[2]} radius={[6, 6, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer></div>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                  <span className="inline-flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART[1] }} /><span className="text-[#5e5e5e]">Izdano</span></span>
                  <span className="inline-flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART[2] }} /><span className="text-[#5e5e5e]">Plačano</span></span>
                  <span className="ml-auto text-[#6b6b6b]">Plačano skupaj: <span className="font-medium text-gray-900">{money(bill.paid_total)}</span></span>
                </div>
              </section>
            )}

            {bill && <section>
              <div className="flex items-center gap-2 mb-2.5">
                <Receipt className="w-4 h-4 text-[#5e5e5e]" />
                <h2 className="text-sm font-semibold text-gray-900">Prihodki</h2>
                <Link to="/super-admin/billing" className="inline-flex items-center gap-1 text-xs font-medium text-[#5e5e5e] hover:text-gray-900">
                  Računi<ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="bg-white rounded-xl border border-[#e4e4e7] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-gray-100 overflow-hidden">
                {([
                  ['Mesečno (MRR)', money(bill.mrr), `${num(bill.paying)} plačnikov`, ''],
                  ['Letno (ARR)', money(bill.arr), bill.no_price ? `${num(bill.no_price)} brez cene` : '', ''],
                  [`Izdano (${days} dni)`, money(bill.invoiced), '', delta(bill.invoiced, bill.prev_invoiced)],
                  [`Plačano (${days} dni)`, money(bill.paid), bill.avg_days_to_pay != null ? `povprečno ${bill.avg_days_to_pay} dni` : '', delta(bill.paid, bill.prev_paid)],
                  ['Odprto', money(bill.open_amount), `${num(bill.open_count)} računov`, ''],
                  ['Zapadlo', money(bill.overdue_amount), `${num(bill.overdue_count)} računov`, ''],
                ] as [string, string, string, string][]).map(([label, value, sub, d], i) => (
                  <div key={label} className="px-4 py-3.5 min-w-0">
                    <p className="text-xs font-medium text-[#6b6b6b] leading-4 min-h-8">{label}</p>
                    <p className={`text-lg font-semibold mt-0.5 tabular-nums truncate ${i === 5 && bill.overdue_amount > 0 ? 'text-[#9e3f00]' : 'text-gray-900'}`}>{value}</p>
                    <p className="text-xs text-[#6b6b6b] truncate min-h-4">{d || sub}</p>
                  </div>
                ))}
              </div>
            </section>}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Chart title="Podjetja" rows={over.months} pick={m => m.companies} cumulative color="#266df0" fill="#e5eeff" />
              <Chart title="Uporabniki" rows={over.months} pick={m => m.users} cumulative color="#16a34a" fill="#dbfce7" />
              <Chart title="Ponudbe na mesec" rows={over.months} pick={m => m.quotes} color="#266df0" fill="#e5eeff" />
            </div>

            {bill && bill.months.some(m => m.invoiced > 0 || m.paid > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Chart title="Izdano po mesecih" rows={bill.months} pick={m => Number(m.invoiced)} color="#266df0" fill="#e5eeff" format={money} />
                <Chart title="Plačano po mesecih" rows={bill.months} pick={m => Number(m.paid)} color="#16a34a" fill="#dbfce7" format={money} />
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
              {overdue.length > 0 && (
                <Panel title="Zapadli računi" count={overdue.length} to="/super-admin/billing" linkLabel="Vsi računi">
                  <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
                    <tbody className="divide-y divide-gray-200">
                      {overdue.slice(0, 8).map(i => (
                        <tr key={i.id} className="hover:bg-[#fafafa] transition-colors">
                          <td className="px-5 py-3">
                            <Link to={`/super-admin/companies/${i.company_id}`} className="text-gray-900 hover:underline">{i.company_name}</Link>
                            <div className="text-xs text-[#6b6b6b] mt-0.5">{i.number}</div>
                          </td>
                          <td className="px-2 py-3 text-right tabular-nums text-gray-900 whitespace-nowrap">{money(i.amount_gross)}</td>
                          <td className="px-5 py-3 text-right text-xs text-[#9e3f00] whitespace-nowrap">
                            {Math.floor((Date.now() - Date.parse(i.due_at)) / 86400000)} dni
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                </Panel>
              )}

              {/* what to do something about */}
              <Panel title="Potrebuje pozornost" count={attention.length} to="/super-admin/companies">
                {attention.length === 0
                  ? <Empty text="Nič ne čaka. Vsa podjetja so dejavna in plačana." />
                  : <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
                      <tbody className="divide-y divide-gray-200">
                        {attention.slice(0, 8).map(({ c, w }) => (
                          <tr key={c.id} className="hover:bg-[#fafafa] transition-colors">
                            <td className="px-5 py-3">
                              <Link to={`/super-admin/companies/${c.id}`} className="text-gray-900 hover:underline">{c.name}</Link>
                              <div className="text-xs text-[#6b6b6b] mt-0.5">{c.users} uporabnikov · {c.quotes} ponudb</div>
                            </td>
                            <td className="px-5 py-3 text-right whitespace-nowrap">
                              <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={WARNING_STYLE[w.kind]}>{w.label}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>}
              </Panel>

              {/* who signed up last */}
              <Panel title="Zadnja podjetja" count={companies.length} to="/super-admin/companies">
                {newest.length === 0
                  ? <Empty text="Še ni nobenega podjetja." />
                  : <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
                      <tbody className="divide-y divide-gray-200">
                        {newest.map(c => (
                          <tr key={c.id} className="hover:bg-[#fafafa] transition-colors">
                            <td className="px-5 py-3">
                              <Link to={`/super-admin/companies/${c.id}`} className="text-gray-900 hover:underline">{c.name}</Link>
                              <div className="text-xs text-[#6b6b6b] mt-0.5">{day(c.created_at)} · {c.users} uporabnikov</div>
                            </td>
                            <td className="px-5 py-3 text-right whitespace-nowrap"><PlanBadge plan={c.plan} status={c.plan_status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>}
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** strongest first: money problems, then a trial running out, then companies that have gone quiet */
const ORDER: Warning['kind'][] = ['past_due', 'invoice', 'cancelled', 'ending', 'off', 'idle', 'unpublished']

function Panel({ title, count, to, linkLabel = 'Vsa podjetja', children }: { title: string; count: number; to: string; linkLabel?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-gray-200">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          {title}
          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-[#f1f1f1] text-xs font-semibold text-[#5e5e5e] tabular-nums">{count}</span>
        </h2>
        <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium text-[#5e5e5e] hover:text-gray-900 transition-colors">{linkLabel}<ArrowRight className="w-3.5 h-3.5" /></Link>
      </div>
      {children}
    </section>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-40 text-center px-5">
      <AlertTriangle className="w-8 h-8 text-gray-200 mb-2.5" strokeWidth={1.5} />
      <p className="text-sm text-[#6b6b6b]">{text}</p>
    </div>
  )
}

/** Twelve months in one small picture: a running total for what grows, a monthly count for what repeats. */
function Chart<T extends { month: string }>({ title, rows, pick, color, fill, cumulative = false, format }: {
  title: string; rows: T[]
  pick: (m: T) => number
  color: string; fill: string; cumulative?: boolean
  format?: (v: number) => string
}) {
  let run = 0
  const data = rows.map(m => { const v = pick(m); run += v; return { month: m.month, value: cumulative ? run : v } })
  const last = data[data.length - 1]?.value ?? 0
  const W = 320, H = 110, PX = 6, PY = 12
  const max = Math.max(...data.map(d => d.value), 1)
  const pts = data.map((d, i) => ({
    x: PX + (i / Math.max(data.length - 1, 1)) * (W - PX * 2),
    y: PY + (1 - d.value / max) * (H - PY * 2),
    ...d,
  }))
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = pts.length ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${H} L${pts[0].x.toFixed(1)},${H} Z` : ''
  const label = (ym: string) => { const [y, m] = ym.split('-'); return `${SL_MONTHS[parseInt(m) - 1]} ${y.slice(2)}` }
  return (
    <div className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-semibold text-gray-900">{title}</span>
        <span className="text-lg font-semibold tabular-nums" style={{ color }}>{format ? format(last) : last}</span>
      </div>
      {data.length === 0 ? <div className="h-[110px] flex items-center justify-center text-sm text-[#6b6b6b]">Ni podatkov</div> : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: 100 }}>
            <path d={area} fill={fill} />
            <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.5" fill={color} />)}
          </svg>
          <div className="flex justify-between mt-2 text-xs text-[#6b6b6b]">
            <span>{label(data[0].month)}</span><span>{label(data[data.length - 1].month)}</span>
          </div>
        </>
      )}
    </div>
  )
}

const SL_MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']

/** the first day of the month n months ago, as the database wants it */
function monthsBack(n: number) {
  const d = new Date()
  d.setDate(1); d.setHours(0, 0, 0, 0)
  d.setMonth(d.getMonth() - n)
  return d.toISOString()
}

/** blue and green only, as everywhere else in the app */
const CHART = ['#3b82f6', '#bfdbfe', '#00d17e', '#bbf7d0']
const MONTHS_SL = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']
const monthLabel = (m: string) => {
  const [y, mm] = m.split('-')
  return `${MONTHS_SL[Number(mm) - 1] ?? mm} ${y.slice(2)}`
}
const moneyShort = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k €` : `${Math.round(v)} €`)

/** One pie with its own legend: the slices, and what they add up to in the middle. */
function PiePanel({ title, slices, total, unit, fmt = (n: number) => String(n) }: { title: string; slices: { name: string; value: number; fill: string }[]; total: number | string; unit: string; fmt?: (n: number) => string }) {
  const sum = slices.reduce((a, s) => a + s.value, 0)
  return (
    <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {sum === 0 ? (
        <div className="h-[200px] flex items-center justify-center text-sm font-medium text-gray-400">Ni podatkov</div>
      ) : (
        <>
          <div className="relative mt-2" style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={slices.filter(s => s.value > 0)} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {slices.filter(s => s.value > 0).map(s => <Cell key={s.name} fill={s.fill} />)}
                </Pie>
                <Tooltip formatter={((v: unknown, n: unknown) => [`${fmt(Number(v))} (${Math.round((Number(v) / sum) * 100)} %)`, String(n)]) as never}
                  contentStyle={{ borderRadius: 10, border: '1px solid #eeeff1', fontSize: 13, fontWeight: 500 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-semibold text-gray-900 tabular-nums">{total}</span>
              <span className="text-xs font-medium text-[#6b6b6b]">{unit}</span>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5">
            {slices.map(s => (
              <li key={s.name} className="flex items-center gap-2 text-sm">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.fill }} />
                <span className="text-[#5e5e5e] flex-1 min-w-0 truncate">{s.name}</span>
                <span className="font-medium text-gray-900 tabular-nums">{fmt(s.value)}</span>
                <span className="text-xs text-[#6b6b6b] tabular-nums w-10 text-right">{sum ? Math.round((s.value / sum) * 100) : 0} %</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** One number across the last twelve months: a line with the colour washed out underneath it. */
function MonthChart({ title, rows, field, tone, money: isMoney = false }: {
  title: string
  rows: MonthRow[] | undefined
  field: 'companies' | 'users' | 'quotes' | 'value'
  tone: 'blue' | 'green'
  money?: boolean
}) {
  // month by month, or every month added to the ones before it
  const [cum, setCum] = useState(true)
  const line = tone === 'blue' ? CHART[0] : CHART[2]
  const wash = tone === 'blue' ? CHART[1] : CHART[3]
  const gid = `${field}-${tone}`
  let run = 0
  const data = (rows ?? []).map(m => {
    const v = Number(m[field] ?? 0)
    run += v
    return { month: m.month, v: cum ? run : v }
  })
  const any = data.some(d => d.v > 0)
  return (
    <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        <div className="inline-flex p-0.5 rounded-[10px] bg-[#f1f1f1]">
          {([[true, 'Skupno'], [false, 'Po mesecih']] as [boolean, string][]).map(([v, label]) => (
            <button key={label} type="button" onClick={() => setCum(v)}
              className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors ${cum === v ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900'}`}>{label}</button>
          ))}
        </div>
      </div>
      {!any ? (
        <div className="h-[220px] flex items-center justify-center text-sm font-medium text-gray-400">Ni podatkov</div>
      ) : (
        <div className="mt-4"><ResponsiveContainer width="100%" height={220}>
          <AreaChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={wash} stopOpacity={0.9} />
                <stop offset="100%" stopColor={wash} stopOpacity={0.15} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#eeeff1" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} width={isMoney ? 64 : 36} tickFormatter={(v: number) => (isMoney ? moneyShort(v) : String(v))}
              tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ stroke: '#d4d4d8' }} labelFormatter={l => monthLabel(String(l))}
              formatter={((v: unknown) => [isMoney ? money(Number(v)) : String(v), title]) as never}
              contentStyle={{ borderRadius: 10, border: '1px solid #eeeff1', fontSize: 13, fontWeight: 500 }} />
            <Area isAnimationActive={false} type="monotone" dataKey="v" stroke={line} strokeWidth={2.5}
              fill={`url(#${gid})`} dot={{ r: 2.5, fill: line, strokeWidth: 0 }} activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer></div>
      )}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Users, FileText, Activity, TrendingUp, TrendingDown, AlertTriangle, ArrowRight, Receipt } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Warning } from '../lib/plans'
import { PlanBadge, companyWarning, WARNING_STYLE } from '../lib/plans'
import type { AdminCompany, Overview, Billing, Invoice } from '../lib/superAdmin'
import { PERIODS, num, money, day, delta, invoiceState } from '../lib/superAdmin'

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
    ]).then(([o, c, b, i]) => {
      if (!alive) return
      setOver((o.data as Overview) ?? null)
      setCompanies((c.data as AdminCompany[]) ?? [])
      setBill((b.data as Billing) ?? null)
      setInvoices((i.data as Invoice[]) ?? [])
      setLoading(false)
    })
    return () => { alive = false }
  }, [days])

  function chooseDays(d: number) { setDays(d); try { localStorage.setItem('sa-days', String(d)) } catch { /* ignore */ } }

  const attention = companies
    .map(c => ({ c, w: companyWarning(c) }))
    .filter((x): x is { c: AdminCompany; w: Warning } => !!x.w)
    .sort((a, b) => ORDER.indexOf(a.w.kind) - ORDER.indexOf(b.w.kind))
  const newest = [...companies].slice(0, 5)
  // unpaid and past its date: the one list that costs money to ignore
  const overdue = invoices.filter(i => invoiceState(i) === 'overdue')
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at))

  const kpis = over ? [
    { icon: Building2, tone: 'blue', label: `Nova podjetja (${days} dni)`, value: num(over.new_companies), d: delta(over.new_companies, over.prev_companies), sub: `prejšnjih ${days} dni: ${num(over.prev_companies)}` },
    { icon: Users, tone: 'green', label: `Novi uporabniki (${days} dni)`, value: num(over.new_users), d: delta(over.new_users, over.prev_users), sub: `prejšnjih ${days} dni: ${num(over.prev_users)}` },
    { icon: FileText, tone: 'blue', label: `Nove ponudbe (${days} dni)`, value: num(over.new_quotes), d: delta(over.new_quotes, over.prev_quotes), sub: `${money(over.new_quote_value)} · prejšnjih ${days} dni: ${num(over.prev_quotes)}` },
    // "dejavno" means a company that made or changed a quote in the period, which is not the same as a company that is switched on
    { icon: Activity, tone: 'green', label: `Podjetja s ponudbami (${days} dni)`, value: num(over.active_companies), d: delta(over.active_companies, over.prev_active_companies), sub: `od ${num(over.companies_active)} vklopljenih · prejšnjih ${days} dni: ${num(over.prev_active_companies)}` },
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
        <div className="ml-auto inline-flex rounded-[10px] border border-gray-200 p-0.5 bg-white">
          {PERIODS.map(([d, label]) => (
            <button key={d} type="button" onClick={() => chooseDays(d)}
              className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors ${days === d ? 'bg-gray-900 text-white' : 'text-[#5e5e5e] hover:text-gray-900'}`}>{label}</button>
          ))}
        </div>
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
                    {k.d && <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${k.d.up ? 'text-[#267a47]' : 'text-[#9e3f00]'}`}>
                      {k.d.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}{k.d.pct} %
                    </span>}
                  </div>
                  <p className="text-xs font-medium text-[#6b6b6b] mt-1 min-h-4 leading-4">{'sub' in k ? k.sub : ''}</p>
                </div>
              ))}
            </div>

            {/* the platform as a whole, whatever period is chosen */}
            <div className="bg-white rounded-xl border border-[#e4e4e7] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-gray-100 overflow-hidden">
              {([
                ['Podjetja', num(over.companies), `${num(over.companies_active)} aktivnih`],
                ['Plačniki', num(over.companies_paying), `${num(over.companies_trial)} na preizkusu`],
                ['Zapadlo / preklicano', `${num(over.companies_past_due)} / ${num(over.companies_cancelled)}`, ''],
                ['Uporabniki', num(over.users), ''],
                ['Objavljeni konfiguratorji', num(over.published), `${num(over.web_quotes)} ponudb s spleta`],
                ['Vrednost vseh ponudb', money(over.quote_value), `${num(over.quotes)} ponudb`],
              ] as [string, string, string][]).map(([label, value, sub]) => (
                <div key={label} className="px-4 py-3.5 min-w-0">
                  <p className="text-xs font-medium text-[#6b6b6b] leading-4 min-h-8">{label}</p>
                  <p className="text-lg font-semibold mt-0.5 tabular-nums text-gray-900 truncate">{value}</p>
                  <p className="text-xs text-[#6b6b6b] truncate min-h-4">{sub}</p>
                </div>
              ))}
            </div>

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

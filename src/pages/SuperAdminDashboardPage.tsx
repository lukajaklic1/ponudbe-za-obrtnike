import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Users, FileText, Activity, TrendingUp, ArrowRight, Receipt } from 'lucide-react'
import { supabase } from '../lib/supabase'

import type { AdminCompany, Overview, Billing, Invoice, MonthRow } from '../lib/superAdmin'
import { PERIODS, num, money, delta, invoiceState, monthlyPrice, dateWindow, inWindow } from '../lib/superAdmin'
import { byPlanPerMonth } from '../lib/superAdmin'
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
  const [state, setState] = useState('')
  const [work, setWork] = useState('')
  const [revenue, setRevenue] = useState<'invoiced' | 'paid'>('invoiced')

  function chooseDays(d: number) { setDays(d); try { localStorage.setItem('sa-days', String(d)) } catch { /* ignore */ } }

  const win = dateWindow('', from, to)
  const rows = companies.filter(c =>
    (pick === 'all' || c.id === pick)
    && inWindow(c.created_at, win)
    && (!state
      || (state === 'trial' ? c.plan_status === 'trial' && !expired(c)
        : state === 'expired' ? c.plan_status === 'trial' && expired(c)
        : c.plan_status === state))
    && (!work || (work === 'yes' ? c.quotes_month > 0 : c.quotes_month === 0)))
  const sum = (f: (c: AdminCompany) => number) => rows.reduce((a, c) => a + f(c), 0)
  const planSlices = (f: (c: AdminCompany) => number, only?: (c: AdminCompany) => boolean, palette: string[] = PIE) =>
    Object.keys(PLANS).map((p, i) => ({
      name: PLANS[p]?.label ?? p,
      value: Math.round(rows.filter(c => (c.plan ?? 'trial') === p && (!only || only(c))).reduce((a, c) => a + f(c), 0)),
      fill: palette[i % palette.length],
    }))

  // unpaid and past its date: the one list that costs money to ignore
  const overdue = invoices.filter(i => invoiceState(i) === 'overdue')
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at))

  // the whole platform in four numbers, whatever period is chosen below
  const kpis = over ? [
    { icon: Building2, tone: 'blue', label: 'Število podjetij', value: num(over.companies) },
    { icon: Users, tone: 'green', label: 'Število uporabnikov', value: num(over.users) },
    { icon: FileText, tone: 'blue', label: 'Število ponudb', value: num(over.quotes) },
    { icon: Activity, tone: 'green', label: 'Skupna vrednost ponudb', value: money(over.quote_value) },
    { icon: Receipt, tone: 'green', label: 'Mesečne naročnine', value: money(companies.filter(c => c.plan_status === 'active').reduce((a, c) => a + monthlyPrice(c), 0)) },
  ] as const : []

  return (
    <div>
      <div className="px-4 lg:px-6 py-4 border-b border-gray-200 bg-white flex flex-wrap items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#e5eeff] flex items-center justify-center shrink-0">
          <TrendingUp className="w-4 h-4 text-[#215bcf]" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-gray-900 leading-tight">Nadzorna plošča</h1>
        </div>
      </div>

      <div className="px-4 lg:px-6 pt-5 flex flex-wrap items-center gap-2">
        <FilterSelect compact label="Obdobje" value={String(days)} allLabel="30 dni"
          options={PERIODS.map(([d, label]) => ({ value: String(d), label }))}
          onChange={(v: string) => chooseDays(Number(v) || 30)} />
        <ComboFilter options={companies.map(c => [c.id, c.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], 'sl'))}
          value={pick} onChange={setPick} placeholder="Podjetje" allLabel="Vsa podjetja" />
        <DateRangeFilter label="Registrirano" allLabel="Vse" from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t) }} />
        <FilterSelect compact label="Stanje naročnine" value={state} allLabel="Vsa"
          options={[
            { value: 'trial', label: 'Preizkus teče' },
            { value: 'expired', label: 'Potekel preizkus' },
            { value: 'active', label: 'Plačuje' },
            { value: 'past_due', label: 'Zapadlo' },
            { value: 'cancelled', label: 'Preklicano' },
            { value: 'deleted', label: 'Izbrisano' },
          ]}
          onChange={(v: string) => setState(v)} />
        <FilterSelect compact label="Ponudbe ta mesec" value={work} allLabel="Vsa"
          options={[{ value: 'yes', label: 'S ponudbo ta mesec' }, { value: 'no', label: 'Brez ponudbe ta mesec' }]}
          onChange={(v: string) => setWork(v)} />
        {(pick !== 'all' || from || to || state || work) && <button type="button" onClick={() => { setPick('all'); setFrom(''); setTo(''); setState(''); setWork('') }}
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
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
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
              <MonthChart title="Skupna vrednost ponudb" rows={over.months} field="value" tone="green" money />
            </div>

            {/* what they pay for, whether their configurator is up, and where the quotes come from */}
            <div className="grid gap-5 lg:grid-cols-3">
              <PiePanel title="Podjetja po stanju naročnine" total={rows.length} unit="podjetij"
                slices={[
                  // a trial that has run out is not the same as one still running: those are the ones that tried and did not take it
                  { name: 'Preizkus teče', value: rows.filter(c => c.plan_status === 'trial' && !expired(c)).length, fill: PIE[0] },
                  { name: 'Potekel preizkus', value: rows.filter(c => c.plan_status === 'trial' && expired(c)).length, fill: PIE[1] },
                  { name: PLAN_STATUS.active.label, value: rows.filter(c => c.plan_status === 'active').length, fill: PIE[2] },
                  { name: PLAN_STATUS.past_due.label, value: rows.filter(c => c.plan_status === 'past_due').length, fill: PIE[3] },
                  { name: PLAN_STATUS.cancelled.label, value: rows.filter(c => c.plan_status === 'cancelled').length, fill: PIE[4] },
                  { name: PLAN_STATUS.deleted.label, value: rows.filter(c => c.plan_status === 'deleted').length, fill: '#d4d4d8' },
                ]} />
              <PiePanel title="Status konfiguratorja po podjetjih" total={rows.length} unit="podjetij"
                slices={[
                  { name: 'Objavljen', value: rows.filter(c => c.published).length, fill: PIE_GREEN[0] },
                  { name: 'Ni objavljen', value: rows.filter(c => !c.published).length, fill: PIE_GREEN[2] },
                ]} />
              <PiePanel title="Podjetja s ponudbo v tem mesecu" total={rows.length} unit="podjetij"
                slices={[
                  { name: 'S ponudbo ta mesec', value: rows.filter(c => c.quotes_month > 0).length, fill: PIE_GREEN[0] },
                  { name: 'Brez ponudbe', value: rows.filter(c => c.quotes_month === 0).length, fill: PIE_GREEN[2] },
                ]} />
              <PiePanel title="Število ponudb glede na izvor" total={sum(c => c.quotes)} unit="ponudb"
                slices={[
                  { name: 'Prek konfiguratorja', value: sum(c => c.web_quotes), fill: PIE[0] },
                  { name: 'Ročno v aplikaciji', value: Math.max(sum(c => c.quotes) - sum(c => c.web_quotes), 0), fill: PIE[2] },
                ]} />
            </div>

            {/* what the companies are worth and who carries the users */}
            <div className="grid gap-5 lg:grid-cols-3">
              <PiePanel title="Mesečni prihodek po paketih" unit="na mesec" fmt={money}
                total={money(rows.filter(c => c.plan_status === 'active').reduce((a, c) => a + monthlyPrice(c), 0))}
                slices={planSlices(monthlyPrice, c => c.plan_status === 'active', PIE_GREEN)} />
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

            {/* the platform's own money: what was invoiced and what came in, by the plan it was for */}
            <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-gray-900">Prihodki po mesecih in paketih</h2>
                <div className="inline-flex p-0.5 rounded-[10px] bg-[#f1f1f1]">
                  {([['invoiced', 'Izdano'], ['paid', 'Plačano']] as ['invoiced' | 'paid', string][]).map(([v, label]) => (
                    <button key={v} type="button" onClick={() => setRevenue(v)}
                      className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors ${revenue === v ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900'}`}>{label}</button>
                  ))}
                </div>
              </div>
              {(() => {
                const planOf = new Map(companies.map(c => [c.id, c.plan ?? 'trial']))
                const data = byPlanPerMonth(invoices, planOf, Object.keys(PLANS), revenue)
                const any = data.some(r => Object.keys(PLANS).some(p => Number(r[p] ?? 0) > 0))
                if (!any) return <div className="h-[260px] flex items-center justify-center text-sm font-medium text-gray-400">Ni podatkov</div>
                return <>
                  <div className="mt-4"><ResponsiveContainer width="100%" height={280}>
                    <BarChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
                      <CartesianGrid strokeDasharray="3 3" stroke="#eeeff1" vertical={false} />
                      <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
                      <YAxis width={64} tickFormatter={moneyShort} tick={{ fontSize: 12, fill: '#5e5e5e' }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: '#f4f4f5' }} labelFormatter={l => monthLabel(String(l))}
                        formatter={((v: unknown, n: unknown) => [money(Number(v)), String(n)]) as never}
                        contentStyle={{ borderRadius: 10, border: '1px solid #eeeff1', fontSize: 13, fontWeight: 500 }} />
                      {Object.keys(PLANS).map((p, i) => (
                        <Bar key={p} isAnimationActive={false} stackId="rev" dataKey={p} name={PLANS[p]?.label ?? p}
                          fill={PLAN_COLOURS[i % PLAN_COLOURS.length]} maxBarSize={44}
                          radius={i === Object.keys(PLANS).length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer></div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                    {Object.keys(PLANS).map((p, i) => (
                      <span key={p} className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PLAN_COLOURS[i % PLAN_COLOURS.length] }} />
                        <span className="text-[#5e5e5e]">{PLANS[p]?.label ?? p}</span>
                      </span>
                    ))}
                  </div>

                  {/* the same numbers, to read off rather than measure */}
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-sm font-medium min-w-[520px]">
                      <thead className="bg-gray-50 border-y border-gray-200"><tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-[#6b6b6b]">Mesec</th>
                        {Object.keys(PLANS).map(p => <th key={p} className="px-3 py-2 text-right text-xs font-medium text-[#6b6b6b] whitespace-nowrap">{PLANS[p]?.label ?? p}</th>)}
                        <th className="px-3 py-2 text-right text-xs font-medium text-[#6b6b6b]">Skupaj</th>
                      </tr></thead>
                      <tbody className="divide-y divide-gray-200">
                        {data.map(r => {
                          const total = Object.keys(PLANS).reduce((a, p) => a + Number(r[p] ?? 0), 0)
                          return (
                            <tr key={r.month} className={total ? '' : 'text-[#9a9a9a]'}>
                              <td className="px-3 py-2 whitespace-nowrap text-gray-900">{monthLabel(String(r.month))}</td>
                              {Object.keys(PLANS).map(p => <td key={p} className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{Number(r[p] ?? 0) ? money(Number(r[p])) : '—'}</td>)}
                              <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap font-semibold text-gray-900">{total ? money(total) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              })()}
            </section>

            {/* what is running today, plan by plan */}
            <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
              <h2 className="text-sm font-semibold text-gray-900">Paketi v uporabi danes</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm font-medium min-w-[480px]">
                  <thead className="bg-gray-50 border-y border-gray-200"><tr>
                    {['Paket', 'Podjetja', 'Plačniki', 'Na preizkusu', 'Mesečno'].map((h, i) => (
                      <th key={h} className={`px-3 py-2 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-200">
                    {Object.keys(PLANS).map(p => {
                      const on = rows.filter(c => (c.plan ?? 'trial') === p && c.plan_status !== 'deleted')
                      const paying = on.filter(c => c.plan_status === 'active')
                      const trial = on.filter(c => c.plan_status === 'trial' && !expired(c))
                      return (
                        <tr key={p}>
                          <td className="px-3 py-2 text-gray-900 whitespace-nowrap">{PLANS[p]?.label ?? p}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{on.length}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{paying.length}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{trial.length}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-gray-900">{money(paying.reduce((a, c) => a + monthlyPrice(c), 0))}</td>
                        </tr>
                      )
                    })}
                    <tr className="bg-gray-50">
                      <td className="px-3 py-2 font-semibold text-gray-900">Skupaj</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{rows.filter(c => c.plan_status !== 'deleted').length}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{rows.filter(c => c.plan_status === 'active').length}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{rows.filter(c => c.plan_status === 'trial' && !expired(c)).length}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-gray-900">{money(rows.filter(c => c.plan_status === 'active').reduce((a, c) => a + monthlyPrice(c), 0))}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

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

            </div>
          </>
        )}
      </div>
    </div>
  )
}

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



/** a subscription whose date has passed */
const expired = (c: { plan_until: string | null }) => !!c.plan_until && Date.parse(c.plan_until) < Date.now()

/** the first day of the month n months ago, as the database wants it */
function monthsBack(n: number) {
  const d = new Date()
  d.setDate(1); d.setHours(0, 0, 0, 0)
  d.setMonth(d.getMonth() - n)
  return d.toISOString()
}

/** blue and green only, as everywhere else in the app */
const CHART = ['#3b82f6', '#bfdbfe', '#00d17e', '#bbf7d0']
/** a pie is one colour in four strengths, so a slice is read by how dark it is; the pies alternate */
const PIE = ['#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#e5eeff']
const PIE_GREEN = ['#00d17e', '#4dd99f', '#7ee7b8', '#bbf7d0', '#dbfce7']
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

/** one colour per plan, blue then green, so a stack can be read */
const PLAN_COLOURS = ['#3b82f6', '#93c5fd', '#00d17e', '#7ee7b8']

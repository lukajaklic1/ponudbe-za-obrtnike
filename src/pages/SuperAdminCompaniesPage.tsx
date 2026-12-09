import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Building2, Download, X, MoreVertical } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterSelect } from '../components/ui/FilterSelect'
import { enterCompany } from '../lib/adminView'
import { PLAN_STATUS, PlanBadge, daysOfPlanLeft } from '../lib/plans'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import type { AdminCompany } from '../lib/superAdmin'
import { money, day, dateWindow, inWindow } from '../lib/superAdmin'
import { DateRangeFilter } from '../components/ui/DateRangeFilter'

/** whatever the billing period, what the company is worth in a month */
const monthly = (c: AdminCompany) => (c.plan_price == null ? 0 : c.plan_period === 'yearly' ? c.plan_price / 12 : c.plan_price)

const SORTS: [string, string, (a: AdminCompany, b: AdminCompany) => number][] = [
  ['new', 'Najnovejša', (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)],
  ['activity', 'Zadnja aktivnost', (a, b) => Date.parse(b.last_activity) - Date.parse(a.last_activity)],
  ['signin', 'Zadnja prijava', (a, b) => Date.parse(b.last_sign_in ?? '0') - Date.parse(a.last_sign_in ?? '0')],
  ['price', 'Vrednost naročnine', (a, b) => monthly(b) - monthly(a)],
  ['quotes', 'Največ ponudb', (a, b) => b.quotes - a.quotes],
  ['month', 'Največ ta mesec', (a, b) => b.quotes_month - a.quotes_month],
  ['users', 'Največ uporabnikov', (a, b) => b.users - a.users],
  ['value', 'Največja vrednost', (a, b) => b.quote_value - a.quote_value],
  ['name', 'Ime', (a, b) => a.name.localeCompare(b.name, 'sl')],
]

/** Every company on the platform: what they pay, how much they use the app, and the way into one. */
export default function SuperAdminCompaniesPage() {
  const navigate = useNavigate()
  const [companies, setCompanies] = useState<AdminCompany[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  // switching a company off locks its people out of the app, so it is asked first
  const [toToggle, setToToggle] = useState<AdminCompany | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')
  // when they registered; empty means every company, which is how the page opens
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [cfgFilter, setCfgFilter] = useState('')
  const [useFilter, setUseFilter] = useState('')
  const [sort, setSort] = useState('new')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('sa-companies')

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const { data, error } = await supabase.rpc('get_platform_companies')
    if (error) toast('Podatkov ni bilo mogoče naložiti', 'error')
    setCompanies((data as AdminCompany[]) ?? [])
    setLoading(false)
  }

  async function toggle(c: AdminCompany) {
    setBusy(c.id)
    const { error } = await supabase.rpc('admin_set_company_active', { p_company: c.id, p_active: !c.is_active })
    setBusy(null)
    if (error) { toast('Napaka pri posodobitvi', 'error'); return }
    toast(c.is_active ? 'Podjetje deaktivirano' : 'Podjetje aktivirano', 'success')
    setCompanies(prev => prev.map(x => (x.id === c.id ? { ...x, is_active: !x.is_active } : x)))
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const w = dateWindow('', from, to)
    const list = companies.filter(c =>
      (!search || c.name.toLowerCase().includes(q) || (c.email ?? '').toLowerCase().includes(q)) &&
      (!statusFilter || (statusFilter === 'active' ? c.is_active : !c.is_active)) &&
      (!planFilter || c.plan_status === planFilter) &&
      inWindow(c.created_at, w) &&
      (!cfgFilter || (cfgFilter === 'published' ? c.published : !c.published)) &&
      (!useFilter
        || (useFilter === 'over' && c.over_quota)
        || (useFilter === 'month' && c.quotes_month > 0)
        || (useFilter === 'quiet' && c.quotes_month === 0)
        || (useFilter === 'none' && c.quotes === 0)))
    const cmp = SORTS.find(([k]) => k === sort)?.[2]
    return cmp ? [...list].sort(cmp) : list
  }, [companies, search, statusFilter, planFilter, from, to, cfgFilter, useFilter, sort])

  const filtersOn = !!(search || statusFilter || planFilter || from || to || cfgFilter || useFilter)
  function clearFilters() {
    setSearch(''); setStatusFilter(''); setPlanFilter(''); setFrom(''); setTo('')
    setCfgFilter(''); setUseFilter(''); setPage(1)
  }

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)

  function exportCsv() {
    const head = ['Podjetje', 'E-pošta', 'Registrirano', 'Načrt', 'Stanje', 'Velja do', 'Cena', 'Obračun', 'Izdano', 'Plačano', 'Zapadli računi', 'Uporabniki', 'Ponudbe', 'Vrednost', 'S spleta', 'Zadnja aktivnost', 'Zadnja prijava', 'Objavljen', 'Aktivno']
    const rows = filtered.map(c => [c.name, c.email ?? '', day(c.created_at), c.plan, c.plan_status, day(c.plan_until),
      c.plan_price != null ? Number(c.plan_price).toFixed(2) : '', c.plan_period === 'yearly' ? 'letno' : 'mesečno',
      Number(c.invoiced || 0).toFixed(2), Number(c.paid || 0).toFixed(2), c.overdue,
      c.users, c.quotes, Number(c.quote_value || 0).toFixed(2), c.web_quotes, day(c.last_activity),
      c.last_sign_in ? day(c.last_sign_in) : '', c.published ? 'da' : 'ne', c.is_active ? 'da' : 'ne'])
    const csv = [head, ...rows].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `fenestio-podjetja-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader title="Podjetja" icon={Building2} count={companies.length} />
      <div className="p-4 lg:p-6">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Ime ali e-pošta"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
          </div>
          <FilterSelect label="Status" value={statusFilter} allLabel="Vsi"
            options={[{ value: 'active', label: 'Aktivna' }, { value: 'inactive', label: 'Deaktivirana' }]}
            onChange={v => { setStatusFilter(v); setPage(1) }} />
          <FilterSelect label="Naročnina" value={planFilter} allLabel="Vse"
            options={Object.entries(PLAN_STATUS).map(([value, x]) => ({ value, label: x.label }))}
            onChange={v => { setPlanFilter(v); setPage(1) }} />
          <DateRangeFilter label="Registrirano" allLabel="Vse" from={from} to={to}
            onChange={(f, t) => { setFrom(f); setTo(t); setPage(1) }} />
          <FilterSelect label="Konfigurator" value={cfgFilter} allLabel="Vsi"
            options={[{ value: 'published', label: 'Objavljen' }, { value: 'draft', label: 'Ni objavljen' }]}
            onChange={v => { setCfgFilter(v); setPage(1) }} />
          <FilterSelect label="Uporaba" value={useFilter} allLabel="Vsa"
            options={[{ value: 'over', label: 'Presegajo mejo' }, { value: 'month', label: 'Delajo ta mesec' }, { value: 'quiet', label: 'Ta mesec brez ponudb' }, { value: 'none', label: 'Brez ponudb' }]}
            onChange={v => { setUseFilter(v); setPage(1) }} />
          <FilterSelect label="Razvrsti" value={sort} allLabel="Najnovejša"
            options={SORTS.map(([value, label]) => ({ value, label }))}
            onChange={v => setSort(v || 'new')} />
          {filtersOn && <button type="button" onClick={clearFilters}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-[#5e5e5e] hover:text-gray-900 hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4" />Počisti
          </button>}
          <span className="text-xs font-medium text-[#6b6b6b] tabular-nums">{filtered.length} od {companies.length}</span>
          <button type="button" onClick={exportCsv} disabled={!filtered.length}
            className="ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:border-gray-400 hover:text-gray-900 disabled:opacity-40 transition-colors">
            <Download className="w-4 h-4" />Izvozi CSV
          </button>
        </div>

        <div className="rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center">
              <Building2 className="w-10 h-10 text-gray-200 mb-3" strokeWidth={1.5} />
              <p className="text-sm text-[#6b6b6b]">Ni rezultatov</p>
            </div>
          ) : (
            <>
            <div className="sm:hidden divide-y divide-gray-200">
              {filtered.map(c => {
                const left = daysOfPlanLeft(c)
                return (
                  <div key={c.id} className="px-4 py-3">
                    <div className="flex items-start gap-2">
                      <Link to={`/super-admin/companies/${c.id}`} className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm text-gray-900 truncate">{c.name}</span>
                          {c.published && <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] shrink-0" />}
                        </div>
                        <div className="text-xs text-[#6b6b6b] truncate mt-0.5">{c.email || 'brez e-pošte'}</div>
                      </Link>
                      <RowMenu items={[
                        { label: 'Poglej kot podjetje', onClick: () => enterCompany(c.id) },
                        { label: c.is_active ? 'Deaktiviraj' : 'Aktiviraj', danger: c.is_active, onClick: () => setToToggle(c) },
                      ]} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {c.is_active
                        ? <PlanBadge plan={c.plan} status={c.plan_status} />
                        : <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={{ backgroundColor: '#f4f4f5', color: '#52525b' }}>Deaktivirano</span>}
                      {c.is_active && c.plan_status === 'trial' && left != null && <span className="text-xs font-medium text-[#6b6b6b]">še {Math.max(left, 0)} dni</span>}
                      <span className="ml-auto text-xs text-[#6b6b6b] tabular-nums whitespace-nowrap">
                        {c.users} up. · {c.quotes} pon. · {money(c.quote_value)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm font-medium min-w-[1040px]">
                <thead className="bg-gray-50 border-b border-gray-200"><tr>
                  {['Podjetje', 'Naročnina', 'Cena', 'Uporabniki', 'Ponudbe', 'Vrednost ponudb', 'Ustvarjeno', ''].map((h, i) => (
                    <th key={h || i} className={`px-4 py-3 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${[2, 3, 4, 5].includes(i) ? 'text-right' : 'text-left'}`}>{h}</th>
                  ))}
                </tr></thead>
                <tbody className="divide-y divide-gray-200">
                  {paged.map(c => {
                    const left = daysOfPlanLeft(c)
                    return (
                      <tr key={c.id} className="hover:bg-[#fafafa] transition-colors cursor-pointer" onClick={() => navigate(`/super-admin/companies/${c.id}`)}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-gray-900">{c.name}</span>
                            {c.published && <span title="Konfigurator je objavljen" className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />}
                          </div>
                          <div className="text-xs text-[#6b6b6b] mt-0.5">{c.email || 'brez e-pošte'}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {/* a company that has been switched off says so before anything about its plan */}
                          {!c.is_active
                            ? <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={{ backgroundColor: '#f4f4f5', color: '#52525b' }}>Deaktivirano</span>
                            : <div className="flex items-center gap-2">
                                <PlanBadge plan={c.plan} status={c.plan_status} />
                                {c.plan_status === 'trial' && left != null && (
                                  <span className={`text-xs font-medium ${left <= 3 ? 'text-[#9e3f00]' : 'text-[#6b6b6b]'}`}>
                                    {left > 0 ? `še ${left} dni` : 'potekel'}
                                  </span>
                                )}
                              </div>}
                          {c.overdue > 0 && <div className="text-xs text-[#9e3f00] mt-0.5">{c.overdue} zapadlih računov</div>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          {c.plan_price != null
                            ? <>
                                <div className="text-gray-900">{money(c.plan_price)}</div>
                                <div className="text-xs text-[#6b6b6b]">{c.plan_period === 'yearly' ? 'letno' : 'mesečno'}{c.plan_until ? ` · do ${day(c.plan_until)}` : ''}</div>
                              </>
                            : <span className="text-xs text-[#9a9a9a]">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right text-[#5e5e5e] tabular-nums whitespace-nowrap">
                          {c.users}{c.quota_users != null && <span className="text-xs text-[#6b6b6b]"> / {c.quota_users}</span>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          <div className="text-gray-900">{c.quotes}</div>
                          <div className={`text-xs ${c.over_quota ? 'text-[#215bcf] font-semibold' : 'text-[#6b6b6b]'}`}>
                            {c.quotes_month} ta mesec{c.quotes_prev_month > 0 ? ` · ${c.quotes_prev_month} prejšnji` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-gray-900">{money(c.quote_value)}</td>
                        <td className="px-4 py-3 text-[#5e5e5e] whitespace-nowrap">{day(c.created_at)}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <RowMenu
                            items={[
                              { label: 'Odpri podjetje', onClick: () => navigate(`/super-admin/companies/${c.id}`) },
                              { label: 'Poglej kot podjetje', onClick: () => enterCompany(c.id) },
                              { label: c.is_active ? 'Deaktiviraj' : 'Aktiviraj', danger: c.is_active, onClick: () => setToToggle(c) },
                            ]} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
          <Pagination total={filtered.length} page={page} pageSize={pageSize} onChange={setPage} onPageSizeChange={setPageSize} />
        </div>
      </div>

      <ConfirmDialog
        open={!!toToggle}
        title={toToggle?.is_active ? 'Deaktiviraj podjetje' : 'Aktiviraj podjetje'}
        message={toToggle?.is_active
          ? `Podjetje "${toToggle?.name}" se deaktivira. Njegovi uporabniki se ne bodo mogli več prijaviti, konfigurator pa ne bo dosegljiv. Podatki ostanejo.`
          : `Podjetje "${toToggle?.name}" bo spet dejavno in njegovi uporabniki se bodo lahko prijavili.`}
        confirmLabel={toToggle?.is_active ? 'Deaktiviraj' : 'Aktiviraj'}
        danger={!!toToggle?.is_active}
        loading={busy === toToggle?.id}
        onClose={() => setToToggle(null)}
        onConfirm={() => { const c = toToggle; setToToggle(null); if (c) void toggle(c) }} />
    </div>
  )
}

/** the three dots at the end of a row: everything that can be done to that company */
function RowMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])
  return (
    <div ref={ref} className="relative inline-block text-left">
      <button type="button" onClick={() => setOpen(o => !o)} aria-label="Dejanja"
        className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"><MoreVertical className="w-4 h-4" /></button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 min-w-[190px] rounded-xl border border-[#e4e4e7] bg-white shadow-[0_8px_24px_rgba(16,24,40,0.12)] py-1">
          {items.map(it => (
            <button key={it.label} type="button" onClick={() => { setOpen(false); it.onClick() }}
              className={`w-full text-left px-3.5 py-2 text-sm font-medium transition-colors hover:bg-[#f4f4f5] ${it.danger ? 'text-[#b42318]' : 'text-gray-900'}`}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

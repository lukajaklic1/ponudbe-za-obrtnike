import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ScrollText, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterSelect } from '../components/ui/FilterSelect'
import type { AuditRow } from '../lib/superAdmin'
import { AUDIT_ACTIONS, dayTime } from '../lib/superAdmin'

/**
 * Everything the super admin has done. Reading another company's data is a serious thing, so the record of
 * it is a page of its own: what, which company, who and when. Nothing here can be changed from the app.
 */
export default function SuperAdminLogPage() {
  const [rows, setRows] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('sa-log')

  useEffect(() => {
    supabase.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(2000)
      .then(({ data, error }) => {
        if (error) toast('Dnevnika ni bilo mogoče naložiti', 'error')
        setRows((data as AuditRow[]) ?? [])
        setLoading(false)
      })
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return rows.filter(r =>
      (!action || r.action === action) &&
      (!search || (r.company_name ?? '').toLowerCase().includes(q) || (r.actor_email ?? '').toLowerCase().includes(q)))
  }, [rows, search, action])
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div>
      <PageHeader title="Dnevnik" icon={ScrollText} count={rows.length} />
      <div className="p-4 lg:p-6">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Podjetje ali e-pošta"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
          </div>
          <FilterSelect label="Dejanje" value={action} allLabel="Vsa"
            options={Object.entries(AUDIT_ACTIONS).map(([value, label]) => ({ value, label }))}
            onChange={v => { setAction(v); setPage(1) }} />
        </div>

        <div className="rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center">
              <ScrollText className="w-10 h-10 text-gray-200 mb-3" strokeWidth={1.5} />
              <p className="text-sm text-[#6b6b6b]">Dnevnik je prazen.</p>
            </div>
          ) : (
            <>
            <div className="sm:hidden divide-y divide-gray-200">
              {paged.map(r => (
                <div key={r.id} className="px-4 py-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm text-gray-900 flex-1 min-w-0 truncate">{AUDIT_ACTIONS[r.action] ?? r.action}</span>
                    <span className="text-xs text-[#6b6b6b] whitespace-nowrap shrink-0">{dayTime(r.created_at)}</span>
                  </div>
                  <div className="text-xs text-[#5e5e5e] truncate mt-0.5">
                    {r.company_id
                      ? <Link to={`/super-admin/companies/${r.company_id}`} className="hover:underline">{r.company_name ?? r.company_id}</Link>
                      : '—'} · {r.actor_email ?? '—'}
                  </div>
                  {detailText(r) && <div className="text-xs text-[#6b6b6b] truncate mt-0.5">{detailText(r)}</div>}
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm font-medium min-w-[760px]">
                <thead className="bg-gray-50 border-b border-gray-200"><tr>
                  {['Dejanje', 'Podjetje', 'Kdo', 'Podrobnosti', 'Kdaj'].map((h, i) => (
                    <th key={h} className={`px-4 py-3 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>
                  ))}
                </tr></thead>
                <tbody className="divide-y divide-gray-200">
                  {paged.map(r => (
                    <tr key={r.id} className="hover:bg-[#fafafa] transition-colors">
                      <td className="px-4 py-3 text-gray-900 whitespace-nowrap">{AUDIT_ACTIONS[r.action] ?? r.action}</td>
                      <td className="px-4 py-3">
                        {r.company_id
                          ? <Link to={`/super-admin/companies/${r.company_id}`} className="text-gray-900 hover:underline">{r.company_name ?? r.company_id}</Link>
                          : <span className="text-[#6b6b6b]">—</span>}
                      </td>
                      <td className="px-4 py-3 text-[#5e5e5e]">{r.actor_email ?? '—'}</td>
                      <td className="px-4 py-3 text-xs text-[#6b6b6b] max-w-0"><span className="block truncate">{detailText(r)}</span></td>
                      <td className="px-4 py-3 text-right text-[#5e5e5e] whitespace-nowrap">{dayTime(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          <Pagination total={filtered.length} page={page} pageSize={pageSize} onChange={setPage} onPageSizeChange={setPageSize} />
        </div>
      </div>
    </div>
  )
}

/** the detail column in words, so a plan change reads as a sentence and not as JSON */
function detailText(r: AuditRow): string {
  const d = r.detail as { from?: Record<string, unknown>; to?: Record<string, unknown>; email?: string } | null
  if (!d) return ''
  if (d.email) return String(d.email)
  if (d.from && d.to) return `${d.from.plan} / ${d.from.status} → ${d.to.plan} / ${d.to.status}`
  return JSON.stringify(d)
}

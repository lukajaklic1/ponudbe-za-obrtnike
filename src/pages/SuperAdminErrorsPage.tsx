import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterSelect } from '../components/ui/FilterSelect'

interface ErrorRow {
  id: string
  company_id: string | null
  company_name: string | null
  email: string | null
  path: string | null
  message: string | null
  stack: string | null
  created_at: string
}

/** What broke in somebody's browser, newest first. The app writes these by itself. */
export default function SuperAdminErrorsPage() {
  const [rows, setRows] = useState<ErrorRow[]>([])
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('7')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => { void load() }, [days])

  async function load() {
    setLoading(true)
    const { data } = await supabase.rpc('get_client_errors', { p_days: Number(days) })
    setRows((data as ErrorRow[]) ?? [])
    setLoading(false)
  }

  const q = search.trim().toLowerCase()
  const shown = q
    ? rows.filter(r => [r.message, r.path, r.company_name, r.email].some(v => (v ?? '').toLowerCase().includes(q)))
    : rows
  const when = (iso: string) => new Date(iso).toLocaleString('sl-SI', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  return (
    <div>
      <PageHeader title="Napake" icon={AlertTriangle} count={rows.length} />
      <div className="p-4 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Sporočilo, stran ali podjetje"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
          </div>
          <FilterSelect compact label="Obdobje" value={days} allLabel="7 dni"
            options={[{ value: '1', label: '24 ur' }, { value: '7', label: '7 dni' }, { value: '30', label: '30 dni' }]}
            onChange={v => setDays(v || '7')} />
          <span className="text-xs font-medium text-[#6b6b6b] tabular-nums">{shown.length} od {rows.length}</span>
        </div>

        <div className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
          {loading ? (
            <div className="py-20 flex justify-center"><div className="animate-spin rounded-full h-7 w-7 border-b-2 border-gray-900" /></div>
          ) : shown.length === 0 ? (
            <div className="py-20 text-center">
              <AlertTriangle className="w-8 h-8 text-gray-200 mx-auto mb-2.5" strokeWidth={1.5} />
              <p className="text-sm text-[#6b6b6b]">V tem obdobju ni bilo napak.</p>
            </div>
          ) : (
            <div className="overflow-x-auto"><table className="w-full text-sm font-medium min-w-[760px]">
              <thead className="bg-gray-50 border-b border-gray-200"><tr>
                {['Čas', 'Podjetje', 'Stran', 'Napaka'].map(h => (
                  <th key={h} className="px-4 py-2.5 text-left text-xs font-medium text-[#6b6b6b] whitespace-nowrap">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-gray-200">
                {shown.map(r => (
                  <tr key={r.id} className="hover:bg-[#fafafa] transition-colors cursor-pointer align-top"
                    onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className="px-4 py-3 whitespace-nowrap text-[#5e5e5e]">{when(r.created_at)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.company_id
                        ? <Link to={`/super-admin/companies/${r.company_id}`} onClick={e => e.stopPropagation()} className="text-gray-900 hover:underline">{r.company_name ?? '-'}</Link>
                        : <span className="text-[#6b6b6b]">-</span>}
                      <div className="text-xs text-[#6b6b6b] mt-0.5">{r.email ?? ''}</div>
                    </td>
                    <td className="px-4 py-3 text-[#5e5e5e] max-w-[220px] truncate">{r.path ?? '-'}</td>
                    <td className="px-4 py-3 text-gray-900">
                      <div className={open === r.id ? '' : 'truncate max-w-[380px]'}>{r.message ?? '-'}</div>
                      {open === r.id && r.stack &&
                        <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-[#fafafa] border border-gray-200 p-3 text-[11px] leading-4 font-mono text-[#5e5e5e] whitespace-pre-wrap">{r.stack}</pre>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
      </div>
    </div>
  )
}

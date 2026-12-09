import { useEffect, useRef, useState } from 'react'
import { Power, PowerOff, Search, Users, X, Check } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterSelect } from '../components/ui/FilterSelect'
import { PersonBadge } from '../components/ui/PersonBadge'
import { dateWindow, inWindow } from '../lib/superAdmin'
import { DateRangeFilter } from '../components/ui/DateRangeFilter'

interface UserRow {
  id: string
  first_name: string
  last_name: string
  email: string
  company_id: string
  company_name: string
  is_active: boolean
  is_admin: boolean
  is_super_admin: boolean
  created_at: string
}


export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  // when they joined; empty means every user, which is how the page opens
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('sa-users')

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const [{ data: usrs }, { data: comps }] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: false }),
      supabase.from('companies').select('id, name'),
    ])
    if (usrs && comps) {
      const nameMap: Record<string, string> = {}
      for (const c of comps) nameMap[c.id] = c.name
      setUsers(usrs.map(u => ({ ...u, company_name: nameMap[u.company_id] || '—' })))
    }
    setLoading(false)
  }

  async function toggle(u: UserRow) {
    setToggling(u.id)
    const { error } = await supabase.rpc('admin_set_user_active', { p_user: u.id, p_active: !u.is_active })
    if (error) toast('Napaka pri posodobitvi', 'error')
    else {
      toast(u.is_active ? 'Uporabnik deaktiviran' : 'Uporabnik aktiviran', 'success')
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, is_active: !x.is_active } : x))
    }
    setToggling(null)
  }

  const companyOptions: [string, string][] = Array.from(
    new Map(users.map(u => [u.company_id, u.company_name])).entries()
  ).sort((a, b) => a[1].localeCompare(b[1]))

  const q = search.toLowerCase()
  const w = dateWindow('', from, to)
  const filtered = users.filter(u => {
    const nameMatch = !search || `${u.first_name} ${u.last_name}`.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    const companyMatch = companyFilter === 'all' || u.company_id === companyFilter
    const roleMatch = !roleFilter ||
      (roleFilter === 'super_admin' && u.is_super_admin) ||
      (roleFilter === 'admin' && u.is_admin && !u.is_super_admin) ||
      (roleFilter === 'user' && !u.is_admin && !u.is_super_admin)
    const statusMatch = !statusFilter ||
      (statusFilter === 'active' && u.is_active) ||
      (statusFilter === 'inactive' && !u.is_active)
    return nameMatch && companyMatch && roleMatch && statusMatch && inWindow(u.created_at, w)
  })
  const filtersOn = !!(search || companyFilter !== 'all' || roleFilter || statusFilter || from || to)
  function clearFilters() {
    setSearch(''); setCompanyFilter('all'); setRoleFilter(''); setStatusFilter('')
    setFrom(''); setTo(''); setPage(1)
  }
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)
  const fmt = (s: string) => new Date(s).toLocaleDateString('sl-SI')
  function resetPage() { setPage(1) }

  return (
    <div>
      <PageHeader title="Uporabniki" icon={Users} count={users.length} />
      <div className="p-4">

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={search} onChange={e => { setSearch(e.target.value); resetPage() }} placeholder="Ime, priimek ali e-pošta"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
          </div>
          <ComboFilter options={companyOptions} value={companyFilter} onChange={v => { setCompanyFilter(v); resetPage() }}
            placeholder="Podjetje" allLabel="Vsa podjetja" />
          <FilterSelect label="Vloga" value={roleFilter} allLabel="Vse"
            options={[{ value: 'super_admin', label: 'Super admin' }, { value: 'admin', label: 'Admin' }, { value: 'user', label: 'Uporabnik' }]}
            onChange={v => { setRoleFilter(v); resetPage() }} />
          <FilterSelect label="Status" value={statusFilter} allLabel="Vsi"
            options={[{ value: 'active', label: 'Aktivni' }, { value: 'inactive', label: 'Deaktivirani' }]}
            onChange={v => { setStatusFilter(v); resetPage() }} />
          <DateRangeFilter label="Registriran" allLabel="Vsi" from={from} to={to}
            onChange={(f, t) => { setFrom(f); setTo(t); resetPage() }} />
          {filtersOn && <button type="button" onClick={clearFilters}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-[#5e5e5e] hover:text-gray-900 hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4" />Počisti
          </button>}
          <span className="text-xs font-medium text-[#6b6b6b] tabular-nums">{filtered.length} od {users.length}</span>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center">
              <Users className="w-10 h-10 text-gray-200 mb-3" />
              <p className="text-sm text-gray-400">Ni rezultatov</p>
            </div>
          ) : (
            <>
            <div className="sm:hidden divide-y divide-gray-200">
              {paged.map(u => (
                <div key={u.id} className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 min-w-0"><PersonBadge name={`${u.first_name} ${u.last_name}`} /></span>
                    {!u.is_super_admin && (
                      <button onClick={() => toggle(u)} disabled={toggling === u.id}
                        aria-label={u.is_active ? 'Deaktiviraj' : 'Aktiviraj'}
                        className="p-1.5 -mr-1.5 text-gray-400 hover:text-gray-700 rounded-lg disabled:opacity-40 transition-colors shrink-0">
                        {u.is_active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-[#6b6b6b] truncate mt-1">{u.email}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap"
                      style={u.is_super_admin || u.is_admin ? { backgroundColor: '#dbfce7', color: '#267a47' } : { backgroundColor: '#eeeff1', color: '#52525b' }}>
                      {u.is_super_admin ? 'Super admin' : u.is_admin ? 'Admin' : 'Uporabnik'}
                    </span>
                    {!u.is_active && <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#eeeff1', color: '#52525b' }}>Deaktiviran</span>}
                    <span className="ml-auto text-xs text-[#6b6b6b] truncate">{u.company_name}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm font-[450] min-w-[760px]">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">Uporabnik</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">E-pošta</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">Podjetje</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">Vloga</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">Registriran</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {paged.map(u => (
                    <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <PersonBadge name={`${u.first_name} ${u.last_name}`} />
                      </td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{u.email}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-gray-700 truncate max-w-[160px]">{u.company_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {u.is_super_admin ? (
                          <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#dbfce7', color: '#267a47' }}>Super admin</span>
                        ) : u.is_admin ? (
                          <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#dbfce7', color: '#267a47' }}>Admin</span>
                        ) : (
                          <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#eeeff1', color: '#52525b' }}>Uporabnik</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-gray-600 whitespace-nowrap">{fmt(u.created_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap"
                          style={u.is_active
                            ? { backgroundColor: '#dbfce7', color: '#267a47' }
                            : { backgroundColor: '#eeeff1', color: '#52525b' }}>
                          {u.is_active ? 'Aktiven' : 'Deaktiviran'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!u.is_super_admin && (
                          <button onClick={() => toggle(u)} disabled={toggling === u.id}
                            title={u.is_active ? 'Deaktiviraj' : 'Aktiviraj'}
                            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-40 transition-colors">
                            {u.is_active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                          </button>
                        )}
                      </td>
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

function ComboFilter({ options, value, onChange, placeholder, allLabel }: {
  options: [string, string][]
  value: string
  onChange: (v: string) => void
  placeholder: string
  allLabel: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setQuery('') }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const selectedLabel = value === 'all' ? '' : (options.find(([id]) => id === value)?.[1] ?? '')
  const filteredOpts = options.filter(([, name]) => name.toLowerCase().includes(query.toLowerCase()))
  function pick(v: string) { onChange(v); setOpen(false); setQuery('') }

  return (
    <div className="relative" ref={ref}>
      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        value={open ? query : selectedLabel}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        placeholder={value === 'all' ? `${placeholder}…` : selectedLabel}
        className="h-9 pl-9 pr-8 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] w-48"
      />
      {value !== 'all' && !open && (
        <button onClick={() => pick('all')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {open && (
        <div className="absolute z-20 mt-1 w-60 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          <div className="max-h-60 overflow-y-auto py-1">
            <button onClick={() => pick('all')} className="flex items-center w-full px-3 py-2 text-sm text-left hover:bg-gray-50">
              <span className="flex-1 text-gray-500">{allLabel}</span>
              {value === 'all' && <Check className="w-4 h-4 text-blue-600" />}
            </button>
            {filteredOpts.map(([id, name]) => (
              <button key={id} onClick={() => pick(id)} className="flex items-center w-full px-3 py-2 text-sm text-left hover:bg-gray-50">
                <span className="flex-1 text-gray-900 truncate">{name}</span>
                {value === id && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
              </button>
            ))}
            {filteredOpts.length === 0 && <p className="px-3 py-2 text-sm text-gray-400">Ni rezultatov</p>}
          </div>
        </div>
      )}
    </div>
  )
}

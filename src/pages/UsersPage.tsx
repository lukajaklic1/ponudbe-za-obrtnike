import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Users, Mail, X, UserCog, MoreVertical, Search } from 'lucide-react'
import { SortIcon } from '../components/ui/SortIcon'
import { FilterSelect } from '../components/ui/FilterSelect'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { toast } from '../components/ui/Toast'
import Modal from '../components/ui/Modal'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { PageHeader } from '../components/ui/PageHeader'
import { Avatar } from '../components/ui/PersonBadge'
import type { User as AppUser, UserPermission, UserInvitation } from '../types/database'
import RightsEditor from '../components/users/RightsEditor'
import { DEFAULT_LEVELS, levelsOf, invitePermissions, type Levels } from '../lib/permissions'
import NoAccess from '../components/ui/NoAccess'

// Owner (the person who made the company): everything, untouchable. Admin: everything.
// User: each section on its own, none / view / edit. The database checks the same rights.

export default function UsersPage() {
  const { company, isAdmin, readOnly, loading, profile } = useCompany()
  const { t, lang } = useLanguage()
  const ph = lang === 'en' ? { first: 'John', last: 'Smith', email: 'john.smith@company.com' } : { first: 'Janez', last: 'Novak', email: 'janez.novak@podjetje.si' }
  const s = t.settings
  const [users, setUsers] = useState<AppUser[]>([])
  const [invites, setInvites] = useState<UserInvitation[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('users')
  const [sortKey, setSortKey] = useState<'name' | 'role' | 'status'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'member'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  function handleSort(k: typeof sortKey) { setSortKey(k); setSortDir(d => k === sortKey ? (d === 'asc' ? 'desc' : 'asc') : 'asc'); setPage(1) }

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inv, setInv] = useState({ first_name: '', last_name: '', email: '' })
  const [inviteAsAdmin, setInviteAsAdmin] = useState(false)
  const [invLevels, setInvLevels] = useState<Levels>(DEFAULT_LEVELS)
  const [perms, setPerms] = useState<UserPermission[]>([])
  const [editLevels, setEditLevels] = useState<Levels>(DEFAULT_LEVELS)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)

  // Edit user modal
  const [editUser, setEditUser] = useState<AppUser | null>(null)
  const [editForm, setEditForm] = useState({ first_name: '', last_name: '', phone: '', is_admin: false })
  const [savingPerms, setSavingPerms] = useState(false)

  useEffect(() => { if (company && isAdmin) load() }, [company, isAdmin])

  // "Povabite člane" in the sidebar lands here with the invitation already open
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (params.get('invite') && company && isAdmin && !readOnly) { openInvite(); setParams({}, { replace: true }) }
  }, [params, company, isAdmin, readOnly])

  async function load() {
    if (!company) return
    // spinner only on first load (initial state) — reloads keep the current view on screen
    const [{ data: usersData }, { data: invitesData }, { data: permData }] = await Promise.all([
      supabase.from('users').select('*').eq('company_id', company.id).order('first_name'),
      supabase.from('user_invitations').select('*').eq('company_id', company.id).eq('status', 'pending').order('created_at', { ascending: false }),
      supabase.from('user_permissions').select('*'),
    ])
    setPerms((permData as UserPermission[]) ?? [])
    setUsers((usersData as AppUser[]) ?? [])
    setInvites((invitesData as UserInvitation[]) ?? [])
    setDataLoading(false)
  }

  // the owner: the person who made the company (the oldest admin, until the database marks one)
  const primaryAdminId = users.find(u => u.is_owner)?.id ?? users
    .filter(u => u.is_admin)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.id
  const roleOf = (u: { id?: string; is_admin: boolean }) => (u.id && u.id === primaryAdminId ? 'Lastnik' : u.is_admin ? s.admin : s.member)

  // ── Invite ──
  function openInvite() {
    setInv({ first_name: '', last_name: '', email: '' })
    setInviteAsAdmin(false); setInvLevels(DEFAULT_LEVELS); setSentTo(null); setInviteOpen(true)
  }

  async function sendInvite() {
    if (!company || !inv.email.trim() || !inv.first_name.trim() || !inv.last_name.trim()) return
    setInviting(true)
    const email = inv.email.trim()
    const permissions = invitePermissions(invLevels)
    const { data, error } = await supabase.functions.invoke('invite-user', {
      body: {
        email,
        first_name: inv.first_name.trim(),
        last_name: inv.last_name.trim(),
        department_id: null,
        job_title: null,
        is_admin: inviteAsAdmin,
        permissions,
      },
    })
    setInviting(false)
    if (error || (data as { error?: string })?.error) {
      toast.error(error?.message ?? (data as { error?: string }).error ?? 'Error')
      return
    }
    setSentTo(email)
    toast.success(t.common.saved)
    load()
  }

  async function revokeInvite(invite: UserInvitation) {
    const { error } = await supabase.from('user_invitations').update({ status: 'revoked' }).eq('id', invite.id)
    if (error) { toast.error(error.message); return }
    toast.success(t.common.deleted); load()
  }

  // ── Edit user ──
  function openEdit(u: AppUser) {
    setEditForm({
      first_name: u.first_name ?? '', last_name: u.last_name ?? '', phone: (u as { phone?: string | null }).phone ?? '',
      is_admin: u.is_admin,
    })
    setEditLevels(levelsOf(perms.filter(p => p.user_id === u.id)))
    setEditUser(u)
  }

  async function toggleActive(u: AppUser) {
    const { error } = await supabase.rpc('set_user_active', { p_user_id: u.id, p_active: !u.is_active })
    if (error) { toast.error(error.message); return }
    toast.success(t.common.saved)
    load()
  }

  async function saveUser() {
    if (!editUser) return
    if (!editForm.first_name.trim() || !editForm.last_name.trim()) return
    setSavingPerms(true)
    const { error: uErr } = await supabase.from('users').update({
      first_name: editForm.first_name.trim(),
      last_name: editForm.last_name.trim(),
      phone: editForm.phone.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', editUser.id)
    if (uErr) { setSavingPerms(false); toast.error(uErr.message); return }

    if (editForm.is_admin !== editUser.is_admin) {
      const { error: aErr } = await supabase.rpc('set_user_admin', { p_user_id: editUser.id, p_is_admin: editForm.is_admin })
      if (aErr) { setSavingPerms(false); toast.error(aErr.message); return }
    }

    if (!editForm.is_admin) {
      const { error: pErr } = await supabase.rpc('set_user_permissions', { p_user_id: editUser.id, p_perms: editLevels })
      if (pErr) { setSavingPerms(false); toast.error(pErr.message); return }
    }
    setSavingPerms(false)
    toast.success(t.common.saved)
    setEditUser(null)
    load()
  }

  const filteredUsers = users.filter(u =>
    (!search || `${u.first_name} ${u.last_name} ${u.email ?? ''}`.toLowerCase().includes(search.toLowerCase())) &&
    (roleFilter === 'all' || (roleFilter === 'admin' ? u.is_admin : !u.is_admin)) &&
    (statusFilter === 'all' || (statusFilter === 'active' ? u.is_active : !u.is_active))
  )
  const sortedUsers = [...filteredUsers].sort((a, b) => {
    const mul = sortDir === 'asc' ? 1 : -1
    if (sortKey === 'name') return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`) * mul
    if (sortKey === 'role') return (Number(b.is_admin) - Number(a.is_admin)) * mul
    if (sortKey === 'status') return (Number(b.is_active) - Number(a.is_active)) * mul
    return 0
  })
  const allRows = [...sortedUsers, ...invites]
  const paginated = allRows.slice((page - 1) * pageSize, page * pageSize)

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" /></div>
  if (!loading && !isAdmin) return <NoAccess />

  return (
    <div>
      <PageHeader title={t.nav.users} icon={UserCog} count={users.length + invites.length}
        action={readOnly ? undefined : <Button onClick={openInvite} className="gap-2"><Plus className="w-4 h-4" />{s.addUser}</Button>} />
      <div className="px-4 sm:px-6 py-5">
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-900 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder={t.common.search}
            className="h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] w-56" />
        </div>
        <FilterSelect label={s.role} value={roleFilter === 'all' ? '' : roleFilter} allLabel={t.common.all}
          options={[{ value: 'admin', label: s.admin }, { value: 'member', label: s.member }]}
          onChange={v => { setRoleFilter((v || 'all') as typeof roleFilter); setPage(1) }} />
        <FilterSelect label={t.common.status} value={statusFilter === 'all' ? '' : statusFilter} allLabel={t.common.all}
          options={[{ value: 'active', label: t.common.active }, { value: 'inactive', label: t.common.deactivated }]}
          onChange={v => { setStatusFilter((v || 'all') as typeof statusFilter); setPage(1) }} />
      </div>
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        {dataLoading ? (
          <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" /></div>
        ) : users.length === 0 && invites.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center">
            <Users className="w-10 h-10 text-gray-200 mb-3" />
            <p className="text-sm text-gray-400">{s.noUsers}</p>
          </div>
        ) : (
          <>
          <div className="sm:hidden divide-y divide-gray-200">
            {paginated.map(item => {
              const u = 'is_admin' in item && 'first_name' in item && 'last_name' in item && 'email' in item && 'job_title' in item && !('status' in item) ? (item as AppUser) : null
              const invite = u ? null : (item as UserInvitation)
              const who = u ?? invite
              if (!who) return null
              return (
                <button key={who.id} type="button" onClick={() => u && openEdit(u)} disabled={!u}
                  className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors disabled:cursor-default">
                  <div className="flex items-center gap-2.5">
                    {u
                      ? <Avatar name={`${u.first_name} ${u.last_name}`} />
                      : <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#fef3cd' }}><Mail className="w-3.5 h-3.5" style={{ color: '#8a6100' }} /></span>}
                    <span className={`flex-1 min-w-0 text-sm font-medium truncate ${u ? 'text-gray-900' : 'text-gray-500'}`}>{who.first_name} {who.last_name}</span>
                    <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                      style={!u ? { backgroundColor: '#fef3cd', color: '#8a6100' } : u.is_active ? { backgroundColor: '#dbfce7', color: '#267a47' } : { backgroundColor: '#eeeff1', color: '#52525b' }}>
                      {!u ? s.invited : u.is_active ? t.common.active : s.inactive}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5 pl-[38px]">
                    <span className="text-xs font-medium text-[#6b6b6b] truncate">{who.email}</span>
                    <span className="text-xs font-semibold whitespace-nowrap shrink-0" style={{ color: who.is_admin ? '#267a47' : '#52525b' }}>{u ? roleOf(u) : who.is_admin ? s.admin : s.member}</span>
                  </div>
                </button>
              )
            })}
          </div>
          <div className="hidden sm:block overflow-x-auto"><table className="w-full text-sm font-[450] min-w-[700px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {([['name', t.common.name], ['', t.common.email], ['role', s.role], ['status', t.common.status], ['', '']] as [string, string][]).map(([key, h], i) => (
                  <th key={i} className={`text-left px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap ${key ? 'cursor-pointer select-none hover:text-gray-700' : ''}`}
                    onClick={() => key && handleSort(key as typeof sortKey)}>
                    <span className="inline-flex items-center gap-0.5">{h}{key && <SortIcon active={sortKey === key} dir={sortDir} />}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {paginated.map(item => {
                const u = 'is_admin' in item && 'first_name' in item && 'last_name' in item && 'email' in item && 'job_title' in item && !('status' in item) ? (item as AppUser) : null
                const invite = u ? null : (item as UserInvitation)
                return u ? (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => openEdit(u)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-2.5 font-medium text-gray-900"><Avatar name={`${u.first_name} ${u.last_name}`} />{u.first_name} {u.last_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={u.is_admin ? { backgroundColor: '#dbfce7', color: '#267a47' } : { backgroundColor: '#eeeff1', color: '#52525b' }}>
                        {roleOf(u)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.is_active
                        ? <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#dbfce7', color: '#267a47' }}>{t.common.active}</span>
                        : <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#eeeff1', color: '#52525b' }}>{s.inactive}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <button onClick={() => openEdit(u)} title={s.editPermissions}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"><MoreVertical className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ) : invite ? (
                  <tr key={invite.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#fef3cd' }}>
                          <Mail className="w-3.5 h-3.5" style={{ color: '#8a6100' }} />
                        </div>
                        <span className="text-gray-500">{invite.first_name} {invite.last_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{invite.email}</td>
                    <td className="px-4 py-3">
                      <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={invite.is_admin ? { backgroundColor: '#dbfce7', color: '#267a47' } : { backgroundColor: '#eeeff1', color: '#52525b' }}>
                        {invite.is_admin ? s.admin : s.member}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={{ backgroundColor: '#fef3cd', color: '#8a6100' }}>{s.invited}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <button onClick={() => revokeInvite(invite)} title={s.revoke} hidden={readOnly}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ) : null
              })}
            </tbody>
          </table></div>
          </>
        )}
        <Pagination total={allRows.length} page={page} pageSize={pageSize} onChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      {/* Invite modal */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title={s.addUser} size="lg">
        {sentTo ? (
          <div>
            <p className="text-sm leading-6 text-[#5e5e5e]">{s.inviteSent} <span className="font-medium text-gray-900">{sentTo}</span>.</p>
            <div className="flex justify-end -mx-6 px-6 border-t border-gray-200">
              <Button onClick={() => setInviteOpen(false)}>{t.common.close}</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input id="inv-first" requiredMark placeholder={ph.first} label={s.firstName} value={inv.first_name} onChange={e => setInv(v => ({ ...v, first_name: e.target.value }))} />
              <Input id="inv-last" requiredMark placeholder={ph.last} label={s.lastName} value={inv.last_name} onChange={e => setInv(v => ({ ...v, last_name: e.target.value }))} />
              <div className="col-span-1 sm:col-span-2">
                <Input id="inv-email" requiredMark placeholder={ph.email} label={s.inviteEmail} type="email" value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
              </div>
            </div>

            <RightsEditor admin={inviteAsAdmin} onAdmin={setInviteAsAdmin} levels={invLevels} onLevels={setInvLevels} />
            <p className="text-xs leading-5 text-[#6b6b6b]">Povabljeni prejme e-poštno sporočilo s povezavo, prek katere si nastavi geslo in se pridruži vašemu podjetju. Povezava velja 14 dni.</p>

            <div className="flex gap-3 justify-end -mx-6 px-6 pt-4 border-t border-gray-200">
              <Button variant="secondary" onClick={() => setInviteOpen(false)}>{t.common.cancel}</Button>
              <Button loading={inviting} onClick={sendInvite}
                disabled={!inv.email.trim() || !inv.first_name.trim() || !inv.last_name.trim()}>{s.sendInvite}</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit user modal */}
      <Modal open={!!editUser} onClose={() => setEditUser(null)} title={`${editUser?.first_name ?? ''} ${editUser?.last_name ?? ''}`} size="lg">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input id="edit-first" requiredMark placeholder={ph.first} label={s.firstName} value={editForm.first_name} onChange={e => setEditForm(v => ({ ...v, first_name: e.target.value }))} />
            <Input id="edit-last" requiredMark placeholder={ph.last} label={s.lastName} value={editForm.last_name} onChange={e => setEditForm(v => ({ ...v, last_name: e.target.value }))} />
            <Input id="edit-email" label={t.common.email} value={editUser?.email ?? ''} disabled readOnly />
            <Input id="edit-phone" label={t.common.phone} placeholder="041 123 456" value={editForm.phone} onChange={e => setEditForm(v => ({ ...v, phone: e.target.value }))} />
            <p className="col-span-1 sm:col-span-2 -mt-2 text-xs font-medium text-[#6b6b6b]">{lang === 'en' ? 'The e-mail and phone are printed on the quotes this person is responsible for.' : 'E-pošta in telefon se izpišeta na ponudbah, za katere je ta oseba odgovorna.'}</p>
          </div>

          {editUser?.id !== primaryAdminId ? (
            <RightsEditor admin={editForm.is_admin} onAdmin={v => setEditForm(f => ({ ...f, is_admin: v }))} levels={editLevels} onLevels={setEditLevels}
              disabled={editUser?.id === profile?.id} />
          ) : (
            <div className="rounded-xl bg-[#f6f6f6] px-3.5 py-3">
              <p className="text-sm font-semibold text-gray-900">Lastnik podjetja</p>
              <p className="text-sm leading-5 text-[#5e5e5e] mt-0.5">Lastnik je ustvaril podjetje in ima vse pravice. Njegove vloge ni mogoče spremeniti, uporabnika pa ni mogoče izklopiti.</p>
            </div>
          )}

          <div className="flex items-center justify-between mt-5 pt-4 -mx-6 px-6 border-t border-gray-200">
            {editUser?.id !== primaryAdminId ? (
              <Button variant={editUser?.is_active ? 'danger' : 'secondary'} onClick={() => { toggleActive(editUser!); setEditUser(null) }}>
                {editUser?.is_active ? s.deactivateUser : s.reactivateUser}
              </Button>
            ) : <span />}
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setEditUser(null)}>{t.common.cancel}</Button>
              <Button loading={savingPerms} onClick={saveUser}
                disabled={!editForm.first_name.trim() || !editForm.last_name.trim()}>{t.common.saveChanges}</Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
    </div>
  )
}

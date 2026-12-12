import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, FileText, Search, Check, ChevronDown, MoreVertical, List, Columns3, Lock } from 'lucide-react'
import QuotesKanban from '../components/QuotesKanban'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { toast } from '../components/ui/Toast'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import Button from '../components/ui/Button'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { cn } from '../lib/cn'
import { logQuoteEvent } from '../lib/quoteEvents'
import { PageHeader } from '../components/ui/PageHeader'
import { SortIcon } from '../components/ui/SortIcon'
import { FilterSelect } from '../components/ui/FilterSelect'
import { DateRangeFilter } from '../components/ui/DateRangeFilter'
import { Avatar } from '../components/ui/PersonBadge'
import { QuoteStatusBadge } from '../components/ui/QuoteStatusBadge'
import { isNewEnquiry, markEnquiriesSeen } from '../lib/newEnquiry'
import type { Quote, QuoteStatus } from '../types/database'
import { format } from 'date-fns'
import { isDraftLike, isOpenOffer } from '../lib/quoteStatus'
import { quotaOf, usedThisMonth, lockedQuotes, isLive } from '../lib/plans'
import { openPlanPicker } from '../lib/subscription'
import NoAccess from '../components/ui/NoAccess'

interface CompanyUser { id: string; first_name: string; last_name: string; is_active?: boolean }


const STATUSES: QuoteStatus[] = ['enquiry', 'draft', 'issued', 'sent', 'downloaded', 'measure', 'won', 'lost']

// stages of the Domov cards: in preparation (draft + issued) and with the customer (sent + downloaded); each quote is in exactly one
// the two groups Domov links to: what is still yours to do, and what is out with the customer
const GROUPS: Record<string, QuoteStatus[]> = { prep: ['enquiry', 'draft'], out: ['issued', 'sent', 'downloaded', 'measure'] }

interface Row extends Quote { customers: { name: string; phone?: string | null; email?: string | null; customer_type?: 'person' | 'company' } | null; assignee: { first_name: string; last_name: string } | null }

export default function QuotesPage() {
  const { company, hasPerm, readOnly, loading: permLoading } = useCompany()
  const canEdit = hasPerm('quotes', 'create')
  const { t, lang } = useLanguage()
  const s = t.qp
  const navigate = useNavigate()
  const sl = lang === 'sl'
  // Days an open quote has been in its current status (null = final status: won / lost)
  const waitingDays = (q: Quote) => {
    const from = isDraftLike(q.status) ? q.created_at
      : q.status === 'issued' ? (q.issued_at ?? q.updated_at)
      : q.status === 'sent' || q.status === 'downloaded' || q.status === 'measure' ? (q.sent_at ?? q.issued_at ?? q.updated_at)
      : null
    if (!from) return null
    return Math.max(0, Math.floor((Date.now() - Date.parse(from)) / 86400000))
  }
  /** days since a quote was sent, shown next to its status so old ones stand out and get followed up */
  const sentAgo = (n: number) => {
    if (!sl) return n === 0 ? 'today' : n === 1 ? '1 day' : `${n} days`
    if (n === 0) return 'danes'
    const m = n % 100
    return `${n} ${m === 1 ? 'dan' : m === 2 ? 'dneva' : m === 3 || m === 4 ? 'dnevi' : 'dni'}`
  }
  const [rows, setRows] = useState<Row[]>([])
  const [allUsers, setAllUsers] = useState<CompanyUser[]>([])   // incl. inactive (they may have created quotes)
  const companyUsers = allUsers.filter(u => u.is_active !== false)
  const [loading, setLoading] = useState(true)
  // the links on Domov open the list already filtered: /quotes?status=enquiry
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | 'all' | 'prep' | 'out'>(() => { const s0 = new URLSearchParams(window.location.search).get('status'); return s0 === 'prep' || s0 === 'out' ? s0 : STATUSES.includes(s0 as QuoteStatus) ? s0 as QuoteStatus : 'all' })
  const [sourceFilter, setSourceFilter] = useState<'all' | 'configurator' | 'manual'>('all')   // where the quote came from
  const [assigneeFilter, setAssigneeFilter] = useState(() => new URLSearchParams(window.location.search).get('assignee') ?? 'all')   // user id, 'none' = unassigned; Domov links pass it
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')   // created_at range, yyyy-mm-dd
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('quotes')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<'quote_number' | 'customer' | 'status' | 'waiting' | 'value' | 'created_at' | 'assignee'>('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  function handleSort(k: typeof sortKey) { setSortKey(k); setSortDir(d => k === sortKey ? (d === 'asc' ? 'desc' : 'asc') : 'asc'); setPage(1) }
  // the table is always shown first; the board is one click away
  const [view, setView] = useState<'list' | 'kanban'>('list')
  const changeView = (v: 'list' | 'kanban') => setView(v)
  // seven columns are unusable on a phone, so there the list is the view; the choice is kept for the desktop
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = () => setPhone(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const shownView = phone ? 'list' : view
  const [pendingMove, setPendingMove] = useState<{ quote: Row; to: QuoteStatus } | null>(null)

  useEffect(() => { if (company) { load(); loadUsers() } }, [company])
  // Opening Ponudbe counts as having seen the new enquiries, but only once they are really on screen:
  // the list has to have loaded, and the tab has to stay open for a moment. So passing through /quotes
  // (a redirect, a misclick straight back) does not silently wipe the counter in the menu.
  useEffect(() => {
    if (!company || loading || readOnly) return
    const fresh = rows.filter(isNewEnquiry).map(r => r.id)
    if (!fresh.length) return
    const id = setTimeout(() => { markEnquiriesSeen(supabase, company.id, fresh) }, 1500)
    return () => clearTimeout(id)
  }, [company, loading, rows])
  useEffect(() => {
    if (!openMenu) return
    const close = () => setOpenMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [openMenu])

  async function loadUsers() {
    const { data } = await supabase.from('users').select('id, first_name, last_name, is_active').eq('company_id', company!.id).order('first_name')
    if (data) setAllUsers(data as CompanyUser[])
  }

  async function load() {
    if (!company) return
    // spinner only on first load (initial state) — reloads keep the current view on screen
    const { data: q } = await supabase.from('quotes').select('*, customers(name, phone, email, customer_type), assignee:users!assignee_id(first_name, last_name)').eq('company_id', company.id).order('created_at', { ascending: false })
    setRows((q as Row[]) ?? [])
    setLoading(false)
  }

  // the month's allowance: a new quote cannot be started by hand once it is used up, and the quotes that
  // came in over it (always through the configurator, which never stops) stay locked until the plan is raised
  const quota = quotaOf(company?.plan)
  const used = usedThisMonth(rows)
  // a subscription that has run out stops new quotes just as the month's allowance does
  const live = isLive(company)
  const atLimit = used >= quota || !live
  const locked = lockedQuotes(rows, quota)
  const lockNote = sl
    ? `Ponudba je nad mesečno mejo paketa (${quota} na mesec). Odklenete jo z višjim paketom, sicer se odklene prihodnji mesec.`
    : `This quote is over the plan's monthly allowance (${quota} a month). A higher plan unlocks it; otherwise it opens next month.`
  const openQuote = (q: Quote) => {
    if (locked.has(q.id)) { toast.error(lockNote); return }
    navigate(canEdit && isDraftLike(q.status) ? `/quotes/${q.id}/edit` : `/quotes/${q.id}`)
  }

  const filtered = rows.filter(r => {
    const assigneeName = r.assignee ? `${r.assignee.first_name} ${r.assignee.last_name}`.toLowerCase() : ''
    const q = search.toLowerCase()
    return (
      (statusFilter === 'all' || (statusFilter === 'prep' || statusFilter === 'out' ? GROUPS[statusFilter].includes(r.status) : r.status === statusFilter)) &&
      (sourceFilter === 'all' || (sourceFilter === 'configurator') === (r.source === 'configurator')) &&
      (!dateFrom || format(new Date(r.created_at), 'yyyy-MM-dd') >= dateFrom) &&
      (!dateTo || format(new Date(r.created_at), 'yyyy-MM-dd') <= dateTo) &&
      (assigneeFilter === 'all' || (assigneeFilter === 'none' ? !r.assignee_id : r.assignee_id === assigneeFilter)) &&
      (!search || r.quote_number.toLowerCase().includes(q) ||
        (r.customers?.name ?? '').toLowerCase().includes(q) ||
        (r.contact_person ?? '').toLowerCase().includes(q) ||
        (r.contact_email || r.customers?.email || '').toLowerCase().includes(q) ||
        (r.contact_phone || r.customers?.phone || '').replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        (r.site_address ?? '').toLowerCase().includes(q) ||
        assigneeName.includes(q))
    )
  })

  const sortedFiltered = [...filtered].sort((a, b) => {
    const mul = sortDir === 'asc' ? 1 : -1
    if (sortKey === 'quote_number') return a.quote_number.localeCompare(b.quote_number) * mul
    if (sortKey === 'customer') return (a.customers?.name ?? '').localeCompare(b.customers?.name ?? '') * mul
    if (sortKey === 'status') {
      const d = (STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status)) * mul
      if (d) return d
      return (waitingDays(b) ?? -1) - (waitingDays(a) ?? -1)
    }
    if (sortKey === 'waiting') {
      // quotes that aren't waiting always go last, whatever the direction
      const wa = waitingDays(a), wb = waitingDays(b)
      if (wa == null || wb == null) return wa == null ? (wb == null ? 0 : 1) : -1
      return (wa - wb) * mul
    }
    if (sortKey === 'value') return ((Number(a.total_net) || 0) - (Number(b.total_net) || 0)) * mul
    if (sortKey === 'created_at') return a.created_at.localeCompare(b.created_at) * mul
    if (sortKey === 'assignee') {
      // quotes without anybody assigned always go last
      const na = a.assignee ? `${a.assignee.first_name} ${a.assignee.last_name}` : '', nb = b.assignee ? `${b.assignee.first_name} ${b.assignee.last_name}` : ''
      if (!na || !nb) return !na ? (!nb ? 0 : 1) : -1
      return na.localeCompare(nb, 'sl') * mul
    }
    return 0
  })
  const paged = sortedFiltered.slice((page - 1) * pageSize, page * pageSize)
  const money = (n: number) => (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: company?.currency ?? 'EUR' })


  /**
   * Where a quote goes back to: one that came from the configurator is an enquiry again, one made
   * here is a draft again. Dropping it on either of the first two columns means "start over", and
   * what that means depends on where the quote came from.
   */
  const startStatus = (q: Row): QuoteStatus => (q.source === 'configurator' ? 'enquiry' : 'draft')

  // Dropped on another column: every change of status asks first (issuing then opens the editor, where the offer is made).
  function requestMove(q: Row, to: QuoteStatus) {
    setPendingMove({ quote: q, to: to === 'enquiry' || to === 'draft' ? startStatus(q) : to })
  }

  /** what the question says for the column the card was dropped on */
  function moveText(to: QuoteStatus): { title: string; message: string; confirm: string; danger?: boolean } {
    switch (to) {
      case 'enquiry': return sl
        ? { title: 'Vrni med povpraševanja', message: 'Ponudbo vrnem na začetek, med povpraševanja?', confirm: 'Vrni med povpraševanja' }
        : { title: 'Back to enquiries', message: 'Send this quote back to the enquiries?', confirm: 'Back to enquiries' }
      case 'draft': return sl
        ? { title: 'Vrni med osnutke', message: 'Ponudbo vrnem na začetek, med osnutke?', confirm: 'Vrni med osnutke' }
        : { title: 'Back to drafts', message: 'Send this quote back to the drafts?', confirm: 'Back to drafts' }
      case 'issued': return sl
        ? { title: 'Odpri urejevalnik', message: 'Ponudbo je treba izdati v urejevalniku. Ga odprem?', confirm: 'Odpri urejevalnik' }
        : { title: 'Open the editor', message: 'The offer is issued in the editor. Open it?', confirm: 'Open the editor' }
      case 'sent': return sl
        ? { title: s.markSentLabel, message: 'Ali ste ponudbo poslali stranki?', confirm: s.markSentLabel }
        : { title: s.markSentLabel, message: 'Have you sent the offer to the customer?', confirm: s.markSentLabel }
      case 'downloaded': return sl
        ? { title: 'Označi kot preneseno', message: 'Je stranka ponudbo prenesla?', confirm: 'Označi kot preneseno' }
        : { title: 'Mark as downloaded', message: 'Has the customer downloaded the offer?', confirm: 'Mark as downloaded' }
      case 'measure': return sl
        ? { title: 'Premakni v izmero', message: 'Ali želite ponudbo premakniti v izmero?', confirm: 'Premakni v izmero' }
        : { title: 'Move to measurement', message: 'Move this offer to measurement?', confirm: 'Move to measurement' }
      case 'lost': return { title: s.markRejected, message: s.confirmLost, confirm: s.markRejected, danger: true }
      default: return { title: s.markAccepted, message: s.confirmWon, confirm: s.markAccepted }
    }
  }

  async function moveQuote(q: Row, to: QuoteStatus) {
    const now = new Date().toISOString()
    const patch: Partial<Quote> = { status: to, updated_at: now }
    if (to === 'sent') patch.sent_at = now
    setRows(prev => prev.map(r => r.id === q.id ? { ...r, ...patch } : r))   // optimistic
    const { error } = await supabase.from('quotes').update(patch).eq('id', q.id)
    if (error) { toast.error(error.message); setRows(prev => prev.map(r => r.id === q.id ? q : r)); return }
    toast.success(t.common.saved)
  }

  if (!permLoading && !hasPerm('quotes', 'view')) return <NoAccess />

  const board = shownView === 'kanban'
  return (
    // the board fills the screen: the page itself must not scroll, or a second scrollbar shows up on the right
    <div className={board ? 'h-full flex flex-col overflow-hidden' : undefined}>
      <PageHeader title={s.quotes} icon={FileText} count={filtered.length} action={<>
        {/* the month's allowance, always in sight: how many are used, how many are left */}
        <span title={sl ? 'Ponudbe ta mesec / mesečna omejitev paketa' : 'Quotes this month / monthly allowance'}
          className={cn('inline-flex items-center h-8 px-2.5 rounded-lg text-xs font-semibold tabular-nums whitespace-nowrap', used >= quota ? 'bg-[#fde8e7] text-[#b42318]' : used >= quota * 0.8 ? 'bg-[#feeee1] text-[#9e3f00]' : 'bg-[#f1f1f1] text-[#3f3f46]')}>
          {used} / {quota} {sl ? 'ponudb ta mesec' : 'this month'}
        </span>
        {canEdit && (atLimit
        ? <Button disabled title={sl ? 'Mesečna meja paketa je dosežena' : "The plan's monthly allowance is used up"} className="gap-2"><Plus className="w-4 h-4" />{s.newQuote}</Button>
        : <Button onClick={() => navigate('/quotes/new')} className="gap-2"><Plus className="w-4 h-4" />{s.newQuote}</Button>)}
      </>} />
      <div className={cn('px-4 sm:px-6 py-5', board && 'flex-1 flex flex-col min-h-0')}>

      {atLimit && <div className="mb-4 flex items-start gap-3 rounded-xl border border-[#f3d9a6] bg-[#fef8e9] px-4 py-3">
        <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[#8a6100]" />
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
        <p className="text-sm leading-5 text-[#8a6100] flex-1">
          {!live
            ? (sl ? 'Naročnina je potekla. Svoje ponudbe, stranke in cenik si lahko še naprej ogledujete, novih ponudb pa ni mogoče ustvariti in konfigurator ni objavljen. Za nadaljevanje izberite paket.'
                  : 'Your subscription has ended. You can still read your quotes, customers and price list, but no new quotes can be made and the configurator is offline. Pick a plan to carry on.')
          : sl ? `Ta mesec ste porabili vseh ${quota} ponudb svojega paketa. Konfigurator dela naprej in povpraševanja prihajajo kot prej, nove ponudbe nad mejo pa so zaklenjene, dokler ne nadgradite paketa ali se mesec ne obrne.`
              : `You have used all ${quota} quotes of your plan this month. The configurator keeps working and enquiries keep arriving, but the quotes over the allowance stay locked until you upgrade or the month turns.`}
        </p>
        {canEdit && <button type="button" onClick={openPlanPicker} className="self-start shrink-0 h-8 px-3 rounded-full bg-[#101112] text-white text-xs font-semibold hover:bg-[#2c2d30] transition-colors">{sl ? 'Izberite paket' : 'Choose a plan'}</button>}
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative w-full sm:w-auto">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder={sl ? 'Išči po številki, stranki, e-pošti, telefonu …' : 'Search number, customer, email, phone …'}
            className="h-8 pl-9 pr-3 rounded-[10px] border border-gray-300 bg-white text-sm placeholder-gray-400 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] w-full sm:w-72" />
        </div>
        <FilterSelect compact label={t.common.status} value={statusFilter === 'all' ? '' : statusFilter} allLabel={t.common.all}
          options={[{ value: 'prep', label: sl ? 'Odprta povpraševanja' : 'Open enquiries' }, { value: 'out', label: sl ? 'Odprte ponudbe' : 'Open offers' }, ...STATUSES.map(st => ({ value: st, label: s.status[st] }))]}
          onChange={v => { setStatusFilter((v || 'all') as QuoteStatus | 'all' | 'prep' | 'out'); setPage(1) }} />
        <FilterSelect compact label={sl ? 'Izvor' : 'Source'} value={sourceFilter === 'all' ? '' : sourceFilter} allLabel={t.common.all}
          options={[{ value: 'configurator', label: sl ? 'Prek konfiguratorja' : 'Via configurator' }, { value: 'manual', label: sl ? 'Ročno kreirane' : 'Created manually' }]}
          onChange={v => { setSourceFilter((v || 'all') as 'all' | 'configurator' | 'manual'); setPage(1) }} />
        <FilterSelect compact label={s.assignee} value={assigneeFilter === 'all' ? '' : assigneeFilter} allLabel={t.common.all}
          options={[
            ...allUsers.filter(u => u.is_active !== false || rows.some(r => r.assignee_id === u.id)).map(u => ({ value: u.id, label: `${u.first_name} ${u.last_name}` })),
            { value: 'none', label: s.noAssignee },
          ]}
          onChange={v => { setAssigneeFilter(v || 'all'); setPage(1) }} />
        <DateRangeFilter label={sl ? 'Ustvarjeno' : 'Created'} from={dateFrom} to={dateTo} onChange={(f, t2) => { setDateFrom(f); setDateTo(t2); setPage(1) }} />
        <div className="ml-auto hidden sm:inline-flex h-8 items-stretch gap-0.5 p-[3px] rounded-[11px] bg-[#f1f1f1]">
          {([['list', List, sl ? 'Seznam' : 'List'], ['kanban', Columns3, 'Kanban']] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" title={label} aria-label={label} onClick={() => changeView(v)}
              className={`w-8 flex items-center justify-center rounded-[8px] transition-colors ${view === v ? 'bg-white text-gray-900 shadow-[0_1px_3px_rgba(0,0,0,0.06)]' : 'text-[#5e5e5e] hover:text-gray-900'}`}>
              <Icon className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </button>
          ))}
        </div>
      </div>

      {shownView === 'kanban' && !loading ? (
        <div className="flex-1 min-h-0"><QuotesKanban
          statuses={STATUSES.filter(st => statusFilter === 'all' || (statusFilter === 'prep' || statusFilter === 'out' ? GROUPS[statusFilter].includes(st) : st === statusFilter))}
          quotes={sortedFiltered} canEdit={canEdit} statusLabels={s.status} money={money} waitingDays={waitingDays}
          labels={{
            dropHere: sl ? 'Spusti sem' : 'Drop here', empty: sl ? 'Ni ponudb' : 'No quotes',
            emptyBy: sl
              ? { enquiry: 'Ni povpraševanj', draft: 'Ni osnutkov', issued: 'Ni izdanih ponudb', sent: 'Ni poslanih ponudb', downloaded: 'Ni prenesenih ponudb', measure: 'Ni izmer', won: 'Ni pridobljenih ponudb', lost: 'Ni izgubljenih ponudb' }
              : { enquiry: 'No enquiries', draft: 'No drafts', issued: 'No issued quotes', sent: 'No sent quotes', downloaded: 'No downloaded quotes', measure: 'No measurements', won: 'No won quotes', lost: 'No lost quotes' }, total: sl ? 'Skupaj brez DDV' : 'Total excl. VAT',
            created: t.common.created, validUntil: sl ? 'Velja do' : 'Valid until', value: t.od.totalNet,
            assignee: s.assignee, noAssignee: s.noAssignee, customer: s.customer, site: t.od.siteAddress, phone: t.common.phone, inStatus: sl ? 'Dni v trenutnem statusu' : 'Days in current status',
          }}
          onOpen={openQuote} onMove={requestMove} /></div>
      ) : (<>
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center">
            <FileText className="w-10 h-10 text-gray-200 mb-3" />
            <p className="text-sm text-gray-600">{s.noQuotes}</p>
          </div>
        ) : (
          <>
          {/* phones: one card per quote instead of the wide table */}
          <div className="sm:hidden divide-y divide-gray-200">
            {paged.map(q => (
              <button key={q.id} type="button" onClick={() => openQuote(q)}
                className="w-full text-left px-4 py-3.5 hover:bg-gray-50 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-gray-900">{q.quote_number}</span>
                  <QuoteStatusBadge status={q.status} label={s.status[q.status]} />
                </div>
                <div className="text-sm font-medium text-gray-900 truncate mt-1">{q.customers?.name ?? '-'}</div>
                {q.site_address && <div className="text-xs font-medium text-[#6b6b6b] truncate">{q.site_address}</div>}
                <div className="flex items-center justify-between gap-2 mt-1.5 text-sm font-medium">
                  <span className="text-[#5e5e5e]">{format(new Date(q.created_at), 'd. M. yyyy')}</span>
                  <span className="text-gray-900 tabular-nums">{(Number(q.total_net) || 0).toLocaleString('de-DE', { style: 'currency', currency: company?.currency ?? 'EUR' })}</span>
                </div>
              </button>
            ))}
          </div>
          <div className="hidden sm:block overflow-x-auto"><table className="w-full text-sm font-medium min-w-[720px]">
            <thead className="bg-gray-50 border-b border-gray-200"><tr>
              {([['quote_number', s.quoteNumber], ['customer', s.customer], ['', t.common.email], ['status', t.common.status], ['value', t.od.totalNet], ['created_at', t.common.created], ['assignee', s.assignee], ['', '']] as [string, string][]).map(([key, h], i) => (
                <th key={i} style={{ width: ['10%', '22%', '20%', '14%', '11%', '10%', '10%', '3%'][i], minWidth: key === 'customer' ? 200 : i === 2 ? 180 : undefined }} className={`${key === 'created_at' ? 'hidden 2xl:table-cell ' : ''}${key === 'value' ? 'text-right !pr-8' : 'text-left'} px-4 py-3 text-xs font-medium text-gray-500 whitespace-nowrap ${key ? 'cursor-pointer select-none hover:text-gray-700' : ''}`}
                  onClick={() => key && handleSort(key as typeof sortKey)}>
                  <span className="inline-flex items-center gap-0.5">{h}{key && <SortIcon active={sortKey === key} dir={sortDir} />}</span>
                </th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-gray-200">
              {paged.map(q => (
                <tr key={q.id} className={cn('group transition-colors cursor-pointer', locked.has(q.id) ? 'bg-[#fcfcfd] hover:bg-gray-50' : 'hover:bg-gray-50')} onClick={() => openQuote(q)}>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {locked.has(q.id) && <Lock className="w-3.5 h-3.5 text-[#8a6100]" aria-label={lockNote} />}
                      <span className={locked.has(q.id) ? 'text-[#6b6b6b]' : 'text-gray-900'}>{q.quote_number}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 max-w-0">
                    <div className="text-gray-900 truncate">{q.customers?.name ?? '-'}</div>
                    {q.site_address && <div className="text-xs text-gray-600 truncate mt-0.5">{q.site_address}</div>}
                  </td>
                  <td className="px-4 py-3 max-w-0">
                    <div className="text-[#5e5e5e] truncate">{q.contact_email || q.customers?.email || '-'}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <QuoteStatusBadge status={q.status} label={s.status[q.status]} />
                      {isOpenOffer(q.status) && (() => {
                        const n = waitingDays(q) ?? 0
                        return <span title={sl ? 'Dni od pošiljanja' : 'Days since sent'}
                          className="text-xs whitespace-nowrap" style={{ color: '#5e5e5e' }}>{sentAgo(n)}</span>
                      })()}
                    </div>
                  </td>
                  <td className="px-4 !pr-8 py-3 text-right tabular-nums whitespace-nowrap">{(Number(q.total_net) || 0).toLocaleString('de-DE', { style: 'currency', currency: company?.currency ?? 'EUR' })}</td>
                  <td className="hidden 2xl:table-cell px-4 py-3 !text-[#5e5e5e] whitespace-nowrap">{format(new Date(q.created_at), 'd. M. yyyy')}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <AssigneeCell
                      quoteId={q.id}
                      companyId={company?.id}
                      assigneeId={q.assignee_id}
                      assignee={q.assignee}
                      users={companyUsers}
                      canEdit={canEdit}
                      noAssigneeLabel={s.noAssignee}
                      onChange={(uid) => setRows(prev => prev.map(r => r.id === q.id ? { ...r, assignee_id: uid, assignee: companyUsers.find(u => u.id === uid) ?? null } : r))}
                    />
                  </td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-end">
                      <button onClick={() => openQuote(q)} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          </>
        )}
        <Pagination total={filtered.length} page={page} pageSize={pageSize} onChange={setPage} onPageSizeChange={setPageSize} />
      </div>
      </>)}

      <ConfirmDialog open={!!pendingMove} onClose={() => setPendingMove(null)}
        onConfirm={() => { if (pendingMove) { if (pendingMove.to === 'issued') navigate(`/quotes/${pendingMove.quote.id}/edit`); else moveQuote(pendingMove.quote, pendingMove.to) } setPendingMove(null) }}
        title={pendingMove ? moveText(pendingMove.to).title : ''}
        message={pendingMove ? `${pendingMove.quote.quote_number ?? ''}: ${moveText(pendingMove.to).message}` : ''}
        confirmLabel={pendingMove ? moveText(pendingMove.to).confirm : ''}
        danger={!!pendingMove && !!moveText(pendingMove.to).danger} />
    </div>
    </div>
  )
}

function AssigneeCell({ quoteId, companyId, assigneeId, assignee, users, canEdit, noAssigneeLabel, onChange }: {
  quoteId: string
  companyId: string | undefined
  assigneeId: string | null
  assignee: { first_name: string; last_name: string } | null
  users: CompanyUser[]
  canEdit: boolean
  noAssigneeLabel: string
  onChange: (uid: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  async function pick(uid: string | null) {
    setOpen(false)
    if (uid === assigneeId) return
    setSaving(true)
    // a failed write must not leave the new name on screen as if it had been saved
    const { error } = await supabase.from('quotes').update({ assignee_id: uid }).eq('id', quoteId)
    setSaving(false)
    if (error) { toast.error(error.message); return }
    if (companyId) logQuoteEvent(companyId, quoteId, 'assignee', { to: uid })
    onChange(uid)
  }

  const label = assignee ? `${assignee.first_name} ${assignee.last_name}` : null

  if (!canEdit) {
    return label ? <span className="text-sm text-[#5e5e5e] whitespace-nowrap">{label}</span> : <span className="text-gray-400">-</span>
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        disabled={saving}
        className="inline-flex items-center gap-2 -ml-1.5 pl-1.5 pr-1.5 py-1 rounded-md text-sm text-[#5e5e5e] hover:bg-gray-100 hover:text-gray-900 transition-colors whitespace-nowrap">
        {saving
          ? <span className="w-3 h-3 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin" />
          : label
            ? <>
                <span>{label}</span>
              </>
            : <span className="text-gray-500 font-normal">{noAssigneeLabel}</span>
        }
        <ChevronDown className="w-3 h-3 shrink-0 text-gray-400 ml-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 left-0 w-60 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          <div className="max-h-52 overflow-y-auto py-1">
            <button onClick={() => pick(null)} className="flex items-center w-full px-3 py-1.5 text-sm text-left hover:bg-gray-50 gap-2.5">
              <span className="w-[22px] h-[22px] rounded-full border border-dashed border-gray-300 shrink-0" />
              <span className="flex-1 text-gray-600">{noAssigneeLabel}</span>
              <Check className={`w-3.5 h-3.5 text-gray-900 shrink-0 ${!assigneeId ? '' : 'invisible'}`} />
            </button>
            {users.map(u => (
              <button key={u.id} onClick={() => pick(u.id)} className={`flex items-center w-full px-3 py-1.5 text-sm text-left hover:bg-gray-50 gap-2.5 ${assigneeId === u.id ? 'font-medium text-gray-900' : 'text-gray-800'}`}>
                <Avatar name={`${u.first_name} ${u.last_name}`} />
                <span className="flex-1 truncate">{u.first_name} {u.last_name}</span>
                <Check className={`w-3.5 h-3.5 text-gray-900 shrink-0 ${assigneeId === u.id ? '' : 'invisible'}`} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

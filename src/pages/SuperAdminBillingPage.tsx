import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Receipt, Search, Plus, Send, Check, Pencil, Trash2, Download } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import Pagination, { usePageSize } from '../components/ui/Pagination'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterSelect } from '../components/ui/FilterSelect'
import { ComboFilter } from '../components/ui/ComboFilter'
import { DateRangeFilter } from '../components/ui/DateRangeFilter'
import Modal from '../components/ui/Modal'
import Button from '../components/ui/Button'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import type { AdminCompany, Billing, Invoice, DueRow } from '../lib/superAdmin'
import { INVOICE_STATUS, invoiceState, money, day, num, dateWindow, inWindow } from '../lib/superAdmin'

const field = 'h-9 px-3 rounded-lg border border-gray-300 text-sm bg-white w-full focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]'
const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (d: string, n: number) => iso(new Date(Date.parse(d) + n * 86400000))

interface Form {
  id: string | null; company_id: string; number: string
  issued_at: string; due_at: string; period_from: string; period_to: string
  amount_net: string; vat_rate: string; note: string
}
function emptyForm(): Form {
  const today = iso(new Date())
  const first = new Date(); first.setDate(1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  return {
    id: null, company_id: '', number: '', issued_at: today, due_at: addDays(today, 8),
    period_from: iso(first), period_to: iso(last), amount_net: '', vat_rate: '22', note: '',
  }
}

/**
 * Fenestio's own invoices. Nothing is sent from here and no e-invoice is made: the invoice is written
 * wherever the accounting lives, and recorded here so the panel knows what is out, what is late and what
 * has been paid. That is the whole point of it until there are enough customers for payments to run themselves.
 */
export default function SuperAdminBillingPage() {
  const [rows, setRows] = useState<Invoice[]>([])
  const [companies, setCompanies] = useState<AdminCompany[]>([])
  const [bill, setBill] = useState<Billing | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [companyFilter, setCompanyFilter] = useState('all')
  // when the invoice was issued; empty means every invoice, which is how the page opens
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize('sa-invoices')
  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState<Invoice | null>(null)
  // what the app says falls due next, and which of those is being written right now
  const [due, setDue] = useState<DueRow[]>([])
  const [issuing, setIssuing] = useState<string | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const [i, c, b, d] = await Promise.all([
      supabase.rpc('get_platform_invoices'),
      supabase.rpc('get_platform_companies'),
      supabase.rpc('get_billing_overview', { p_days: 30 }),
      supabase.rpc('get_billing_due'),
    ])
    setDue((d.data as DueRow[]) ?? [])
    if (i.error) toast('Računov ni bilo mogoče naložiti', 'error')
    setRows((i.data as Invoice[]) ?? [])
    setCompanies((c.data as AdminCompany[]) ?? [])
    setBill((b.data as Billing) ?? null)
    setLoading(false)
  }

  /** write the proforma for a company's next period, from what it pays */
  async function issueProforma(companyId: string) {
    setIssuing(companyId)
    const { error } = await supabase.rpc('admin_proforma_create', { p_company: companyId, p_days: 8 })
    setIssuing(null)
    if (error) { toast(error.message.includes('no price') ? 'Podjetje nima določene cene naročnine' : 'Predračuna ni bilo mogoče ustvariti', 'error'); return }
    toast('Predračun ustvarjen', 'success')
    void load()
  }

  async function openNew(companyId = '') {
    const f = emptyForm()
    const { data } = await supabase.rpc('admin_next_invoice_number')
    const c = companies.find(x => x.id === companyId)
    setForm({
      ...f, number: (data as string) ?? '', company_id: companyId,
      amount_net: c?.plan_price != null ? String(c.plan_price) : '',
    })
  }

  function openEdit(r: Invoice) {
    setForm({
      id: r.id, company_id: r.company_id, number: r.number,
      issued_at: r.issued_at, due_at: r.due_at,
      period_from: r.period_from ?? '', period_to: r.period_to ?? '',
      amount_net: String(r.amount_net ?? ''), vat_rate: String(r.vat_rate ?? 22), note: r.note ?? '',
    })
  }

  async function save() {
    if (!form) return
    if (!form.company_id) { toast('Izberite podjetje', 'error'); return }
    setSaving(true)
    const { error } = await supabase.rpc('admin_invoice_save', {
      p_id: form.id, p_company: form.company_id, p_number: form.number,
      p_issued: form.issued_at || null, p_due: form.due_at || null,
      p_from: form.period_from || null, p_to: form.period_to || null,
      p_amount: Number(form.amount_net.replace(',', '.')) || 0,
      p_vat: Number(form.vat_rate.replace(',', '.')) || 0,
      p_note: form.note || null,
    })
    setSaving(false)
    if (error) { toast('Računa ni bilo mogoče shraniti', 'error'); return }
    toast(form.id ? 'Račun shranjen' : 'Račun dodan', 'success')
    setForm(null)
    load()
  }

  async function setStatusOf(r: Invoice, next: string) {
    const { error } = await supabase.rpc('admin_invoice_status', {
      p_id: r.id, p_status: next, p_date: iso(new Date()),
      p_amount: next === 'paid' ? r.amount_gross : null,
    })
    if (error) { toast('Statusa ni bilo mogoče spremeniti', 'error'); return }
    toast(next === 'paid' ? 'Označeno kot plačano' : next === 'sent' ? 'Označeno kot poslano' : 'Spremenjeno', 'success')
    load()
  }

  async function remove() {
    if (!removing) return
    const { error } = await supabase.rpc('admin_invoice_delete', { p_id: removing.id })
    setRemoving(null)
    if (error) { toast('Računa ni bilo mogoče izbrisati', 'error'); return }
    toast('Račun izbrisan', 'success')
    load()
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const w = dateWindow('', from, to)
    return rows.filter(r =>
      (!status || (status === 'overdue' ? invoiceState(r) === 'overdue' : r.status === status)) &&
      (companyFilter === 'all' || r.company_id === companyFilter) &&
      inWindow(r.issued_at, w) &&
      (!search || r.number.toLowerCase().includes(q) || r.company_name.toLowerCase().includes(q)))
  }, [rows, search, status, companyFilter, from, to])

  const filtersOn = !!(search || status || companyFilter !== 'all' || from || to)
  function clearFilters() { setSearch(''); setStatus(''); setCompanyFilter('all'); setFrom(''); setTo(''); setPage(1) }
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)
  const sumNet = filtered.reduce((a, r) => a + Number(r.amount_net || 0), 0)
  const sumGross = filtered.reduce((a, r) => a + Number(r.amount_gross || 0), 0)

  function exportCsv() {
    const head = ['Številka', 'Podjetje', 'Status', 'Izdano', 'Rok', 'Obdobje od', 'Obdobje do', 'Neto', 'DDV %', 'Bruto', 'Plačano', 'Opomba']
    const body = filtered.map(r => [r.number, r.company_name, INVOICE_STATUS[r.status]?.label ?? r.status, r.issued_at, r.due_at,
      r.period_from ?? '', r.period_to ?? '', Number(r.amount_net || 0).toFixed(2), r.vat_rate, Number(r.amount_gross || 0).toFixed(2), r.paid_at ?? '', r.note ?? ''])
    const csv = [head, ...body].map(x => x.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `fenestio-racuni-${iso(new Date())}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader title="Računi" icon={Receipt} count={rows.length}
        action={<Button onClick={() => openNew()} className="gap-1.5"><Plus className="w-4 h-4" />Nov račun</Button>} />

      <div className="p-4 lg:p-6 space-y-5">
        {/* the money in one line: what is running, what is out, what is late, what came in */}
        {bill && <div className="bg-white rounded-xl border border-[#e4e4e7] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-gray-100 overflow-hidden">
          {([
            ['Mesečni prihodek (MRR)', money(bill.mrr), `${num(bill.paying)} plačnikov`],
            ['Letno (ARR)', money(bill.arr), bill.no_price ? `${num(bill.no_price)} brez cene` : ''],
            ['Odprti računi', money(bill.open_amount), `${num(bill.open_count)} računov`],
            ['Zapadlo', money(bill.overdue_amount), `${num(bill.overdue_count)} računov`],
            ['Plačano (30 dni)', money(bill.paid), bill.avg_days_to_pay != null ? `povprečno ${bill.avg_days_to_pay} dni do plačila` : ''],
            ['Plačano skupaj', money(bill.paid_total), ''],
          ] as [string, string, string][]).map(([label, value, sub]) => (
            <div key={label} className="px-4 py-3.5 min-w-0">
              <p className="text-xs font-medium text-[#6b6b6b] leading-4 min-h-8">{label}</p>
              <p className="text-lg font-semibold mt-0.5 tabular-nums text-gray-900 truncate">{value}</p>
              <p className="text-xs text-[#6b6b6b] truncate min-h-4">{sub}</p>
            </div>
          ))}
        </div>}

        {/* what has to be billed next, worked out from what each company pays and until when */}
        {due.length > 0 && <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-3.5 border-b border-gray-200">
            <h2 className="text-sm font-semibold text-gray-900">Za izdajo</h2>
            <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-[#f1f1f1] text-xs font-semibold text-[#5e5e5e] tabular-nums">{due.length}</span>
            <p className="text-xs text-[#6b6b6b]">Naročnine, ki se iztečejo v naslednjih 14 dneh in zanje še ni računa.</p>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm font-medium min-w-[680px]">
            <thead className="bg-gray-50 border-b border-gray-200"><tr>
              {['Podjetje', 'Obdobje', 'Znesek', 'Velja do', ''].map((h, i) => (
                <th key={h || i} className={`px-4 py-2.5 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i === 2 ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-gray-200">
              {due.map(d => (
                <tr key={d.company_id} className="hover:bg-[#fafafa] transition-colors">
                  <td className="px-4 py-3">
                    <Link to={`/super-admin/companies/${d.company_id}`} className="text-gray-900 hover:underline">{d.name}</Link>
                    <div className="text-xs text-[#6b6b6b] mt-0.5">{d.period === 'yearly' ? 'letno' : 'mesečno'}</div>
                  </td>
                  <td className="px-4 py-3 text-[#5e5e5e] whitespace-nowrap">{day(d.period_from)} – {day(d.period_to)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-900 whitespace-nowrap">{money(d.price)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={d.days_left < 0 ? 'text-[#9e3f00] font-semibold' : 'text-[#5e5e5e]'}>
                      {day(d.due_at)}{d.days_left < 0 ? ` · zamuja ${Math.abs(d.days_left)} dni` : ` · čez ${d.days_left} dni`}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button variant="secondary" disabled={issuing === d.company_id} onClick={() => void issueProforma(d.company_id)}>Ustvari predračun</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>}

        <div>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="relative max-w-xs w-full">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Številka ali podjetje"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
            </div>
            <FilterSelect label="Status" value={status} allLabel="Vsi"
              options={[...Object.entries(INVOICE_STATUS).map(([value, x]) => ({ value, label: x.label })), { value: 'overdue', label: 'Zapadlo' }]}
              onChange={v => { setStatus(v); setPage(1) }} />
            <ComboFilter options={companies.map(c => [c.id, c.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], 'sl'))}
              value={companyFilter} onChange={v => { setCompanyFilter(v); setPage(1) }} placeholder="Podjetje" allLabel="Vsa podjetja" />
            <DateRangeFilter label="Izdano" allLabel="Vse" from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); setPage(1) }} />
            {filtersOn && <button type="button" onClick={clearFilters}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium text-[#5e5e5e] hover:text-gray-900 hover:bg-gray-100 transition-colors">Počisti</button>}
            <span className="text-xs font-medium text-[#6b6b6b] tabular-nums">{filtered.length} od {rows.length}</span>
            <button type="button" onClick={exportCsv} disabled={!filtered.length}
              className="ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:border-gray-400 hover:text-gray-900 disabled:opacity-40 transition-colors">
              <Download className="w-4 h-4" />Izvozi CSV
            </button>
          </div>

          <div className="rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center px-6">
                <Receipt className="w-10 h-10 text-gray-200 mb-3" strokeWidth={1.5} />
                <p className="text-sm text-[#6b6b6b]">{rows.length ? 'Ni rezultatov' : 'Še ni nobenega računa. Dodajte prvega z gumbom zgoraj.'}</p>
              </div>
            ) : (
              <>
              <div className="sm:hidden divide-y divide-gray-200">
                {paged.map(r => {
                  const st = invoiceState(r)
                  const late = st === 'overdue' ? Math.floor((Date.now() - Date.parse(r.due_at)) / 86400000) : 0
                  return (
                    <div key={r.id} className="px-4 py-3">
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <Link to={`/super-admin/companies/${r.company_id}`} className="text-sm text-gray-900 truncate block">{r.company_name}</Link>
                          <div className="text-xs text-[#6b6b6b] mt-0.5 truncate">{r.number} · izdano {day(r.issued_at)}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm text-gray-900 tabular-nums">{money(r.amount_gross)}</div>
                          <div className="text-xs text-[#6b6b6b] tabular-nums">neto {money(r.amount_net)}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold shrink-0" style={INVOICE_STATUS[st]?.style ?? INVOICE_STATUS.issued.style}>
                          {INVOICE_STATUS[st]?.label ?? r.status}
                        </span>
                        <span className={`text-xs truncate ${st === 'overdue' ? 'text-[#9e3f00]' : 'text-[#6b6b6b]'}`}>
                          rok {day(r.due_at)}{late > 0 ? ` · zapadlo ${late} dni` : ''}
                        </span>
                        <span className="ml-auto flex items-center shrink-0">
                          {r.status === 'issued' && <button onClick={() => setStatusOf(r, 'sent')} aria-label="Označi kot poslano"
                            className="p-1.5 text-gray-400 hover:text-gray-900 rounded-lg transition-colors"><Send className="w-4 h-4" /></button>}
                          {(r.status === 'issued' || r.status === 'sent') && <button onClick={() => setStatusOf(r, 'paid')} aria-label="Označi kot plačano"
                            className="p-1.5 text-gray-400 hover:text-[#267a47] rounded-lg transition-colors"><Check className="w-4 h-4" /></button>}
                          <button onClick={() => openEdit(r)} aria-label="Uredi"
                            className="p-1.5 text-gray-400 hover:text-gray-900 rounded-lg transition-colors"><Pencil className="w-4 h-4" /></button>
                        </span>
                      </div>
                    </div>
                  )
                })}
                <div className="flex items-center justify-between px-4 py-3 bg-gray-50 text-xs font-medium text-[#6b6b6b]">
                  <span>Izbrano: {filtered.length}</span>
                  <span className="text-gray-900 tabular-nums">{money(sumGross)}</span>
                </div>
              </div>
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm font-medium min-w-[1000px]">
                  <thead className="bg-gray-50 border-b border-gray-200"><tr>
                    {['Številka', 'Podjetje', 'Obdobje', 'Izdano', 'Rok', 'Znesek', 'Status', ''].map((h, i) => (
                      <th key={h || i} className={`px-4 py-3 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i === 5 ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-200">
                    {paged.map(r => {
                      const st = invoiceState(r)
                      const late = st === 'overdue' ? Math.floor((Date.now() - Date.parse(r.due_at)) / 86400000) : 0
                      return (
                        <tr key={r.id} className="hover:bg-[#fafafa] transition-colors">
                          <td className="px-4 py-3 text-gray-900 whitespace-nowrap">{r.number}</td>
                          <td className="px-4 py-3">
                            <Link to={`/super-admin/companies/${r.company_id}`} className="text-gray-900 hover:underline">{r.company_name}</Link>
                            {r.note && <div className="text-xs text-[#6b6b6b] mt-0.5 truncate max-w-[220px]">{r.note}</div>}
                          </td>
                          <td className="px-4 py-3 text-[#5e5e5e] whitespace-nowrap">{r.period_from ? `${day(r.period_from)} – ${day(r.period_to)}` : '—'}</td>
                          <td className="px-4 py-3 text-[#5e5e5e] whitespace-nowrap">{day(r.issued_at)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={st === 'overdue' ? 'text-[#9e3f00]' : 'text-[#5e5e5e]'}>{day(r.due_at)}</span>
                            {late > 0 && <div className="text-xs text-[#9e3f00]">zapadlo {late} dni</div>}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                            <div className="text-gray-900">{money(r.amount_gross)}</div>
                            <div className="text-xs text-[#6b6b6b]">neto {money(r.amount_net)}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={INVOICE_STATUS[st]?.style ?? INVOICE_STATUS.issued.style}>
                              {INVOICE_STATUS[st]?.label ?? r.status}
                            </span>
                            {r.paid_at && <div className="text-xs text-[#6b6b6b] mt-0.5">{day(r.paid_at)}</div>}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {r.status === 'issued' && <button onClick={() => setStatusOf(r, 'sent')} title="Označi kot poslano"
                              className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"><Send className="w-4 h-4" /></button>}
                            {(r.status === 'issued' || r.status === 'sent') && <button onClick={() => setStatusOf(r, 'paid')} title="Označi kot plačano"
                              className="p-1.5 text-gray-400 hover:text-[#267a47] hover:bg-gray-100 rounded-lg transition-colors"><Check className="w-4 h-4" /></button>}
                            <button onClick={() => openEdit(r)} title="Uredi"
                              className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => setRemoving(r)} title="Izbriši"
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-gray-100 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="border-t border-gray-200 bg-gray-50"><tr>
                    <td colSpan={5} className="px-4 py-3 text-xs font-medium text-[#6b6b6b]">Izbrano: {filtered.length}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div className="text-gray-900">{money(sumGross)}</div>
                      <div className="text-xs text-[#6b6b6b]">neto {money(sumNet)}</div>
                    </td>
                    <td colSpan={2} />
                  </tr></tfoot>
                </table>
              </div>
              </>
            )}
            <Pagination total={filtered.length} page={page} pageSize={pageSize} onChange={setPage} onPageSizeChange={setPageSize} />
          </div>
        </div>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Uredi račun' : 'Nov račun'} size="lg">
        {form && <>
          <div className="px-4 sm:px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
            <label className="col-span-2 flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Podjetje</span>
              <select value={form.company_id} className={field}
                onChange={e => {
                  const c = companies.find(x => x.id === e.target.value)
                  setForm(f => f && ({ ...f, company_id: e.target.value, amount_net: f.amount_net || (c?.plan_price != null ? String(c.plan_price) : '') }))
                }}>
                <option value="">Izberite podjetje …</option>
                {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Številka</span>
              <input value={form.number} onChange={e => setForm(f => f && ({ ...f, number: e.target.value }))} className={field} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Datum izdaje</span>
              <input type="date" value={form.issued_at} className={field}
                onChange={e => setForm(f => f && ({ ...f, issued_at: e.target.value, due_at: f.due_at < e.target.value ? addDays(e.target.value, 8) : f.due_at }))} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Rok plačila</span>
              <input type="date" value={form.due_at} onChange={e => setForm(f => f && ({ ...f, due_at: e.target.value }))} className={field} />
            </label>
            <div className="flex items-end gap-1.5">
              {[8, 15, 30].map(n => (
                <button key={n} type="button" onClick={() => setForm(f => f && ({ ...f, due_at: addDays(f.issued_at, n) }))}
                  className="h-9 px-2.5 rounded-lg border border-gray-200 text-xs font-medium text-[#5e5e5e] hover:border-gray-400 hover:text-gray-900 transition-colors">{n} dni</button>
              ))}
            </div>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Obdobje od</span>
              <input type="date" value={form.period_from} onChange={e => setForm(f => f && ({ ...f, period_from: e.target.value }))} className={field} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Obdobje do</span>
              <input type="date" value={form.period_to} onChange={e => setForm(f => f && ({ ...f, period_to: e.target.value }))} className={field} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Znesek brez DDV (€)</span>
              <input value={form.amount_net} onChange={e => setForm(f => f && ({ ...f, amount_net: e.target.value }))} inputMode="decimal" className={field} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">DDV (%)</span>
              <input value={form.vat_rate} onChange={e => setForm(f => f && ({ ...f, vat_rate: e.target.value }))} inputMode="decimal" className={field} />
            </label>
            <label className="col-span-2 flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Opomba</span>
              <input value={form.note} onChange={e => setForm(f => f && ({ ...f, note: e.target.value }))} placeholder="Npr. letna naročnina Pro" className={field} />
            </label>
            <p className="col-span-2 text-sm text-[#5e5e5e]">
              Za plačilo: <span className="font-semibold text-gray-900 tabular-nums">
                {money((Number(form.amount_net.replace(',', '.')) || 0) * (1 + (Number(form.vat_rate.replace(',', '.')) || 0) / 100))}
              </span>
            </p>
          </div>
          <div className="flex justify-end gap-2 px-4 sm:px-6 py-4 border-t border-gray-200">
            <Button variant="secondary" onClick={() => setForm(null)}>Prekliči</Button>
            <Button loading={saving} onClick={save}>{form.id ? 'Shrani' : 'Dodaj račun'}</Button>
          </div>
        </>}
      </Modal>

      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} onConfirm={remove}
        title="Izbris računa" message={`Res želite izbrisati račun ${removing?.number ?? ''}? Tega ni mogoče razveljaviti.`}
        confirmLabel="Izbriši" />
    </div>
  )
}

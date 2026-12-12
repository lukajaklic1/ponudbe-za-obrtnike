import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Building2, ArrowLeft, Eye, Save, Download, ExternalLink, Receipt, Pencil } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import { enterCompany } from '../lib/adminView'
import Button from '../components/ui/Button'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import DangerDelete from '../components/ui/DangerDelete'
import { purgeCompanyFiles } from '../lib/purgeFiles'
import { PLANS, PLAN_STATUS, PlanBadge, companyWarning, WARNING_STYLE, quotaOf, usersQuotaOf, usedThisMonth, usedPrevMonth } from '../lib/plans'
import type { AuditRow, Invoice } from '../lib/superAdmin'
import { AUDIT_ACTIONS, INVOICE_STATUS, invoiceState, money, day, dayTime } from '../lib/superAdmin'

interface Company {
  id: string; name: string; created_at: string; is_active: boolean
  email: string | null; phone: string | null; tax_id: string | null; website: string | null
  address_street: string | null; address_postal_code: string | null; address_city: string | null
  configurator_slug: string | null; configurator_enabled: boolean | null
  plan: string; plan_status: string; plan_until: string | null; plan_note: string | null
  plan_price: number | null; plan_period: string
  /** null = the plan's own number */
  quota_quotes: number | null; quota_users: number | null
}
interface U { id: string; first_name: string; last_name: string; email: string; is_admin: boolean; is_active: boolean; created_at: string }
interface Q { id: string; quote_number: string; status: string; total_net: number | null; created_at: string; source: string | null }

const field = 'h-9 px-3 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]'

/** One company: what they pay, who works there, what they have made, and who from Fenestio has looked in. */
export default function SuperAdminCompanyPage() {
  const { id = '' } = useParams()
  const [company, setCompany] = useState<Company | null>(null)
  const [users, setUsers] = useState<U[]>([])
  const [quotes, setQuotes] = useState<Q[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editPlan, setEditPlan] = useState(false)
  const [askActive, setAskActive] = useState(false)
  const [togglingActive, setTogglingActive] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [plan, setPlan] = useState('trial')
  const [status, setStatus] = useState('trial')
  const [until, setUntil] = useState('')
  const [note, setNote] = useState('')
  const [price, setPrice] = useState('')
  const [period, setPeriod] = useState('monthly')
  const [invoices, setInvoices] = useState<Invoice[]>([])
  // the company's own limits; empty means it runs on the plan's own numbers
  const [qQuotes, setQQuotes] = useState('')
  const [qUsers, setQUsers] = useState('')
  const [savingQuota, setSavingQuota] = useState(false)

  useEffect(() => {
    if (!id) return
    Promise.all([
      supabase.from('companies').select('*').eq('id', id).single(),
      supabase.from('users').select('id, first_name, last_name, email, is_admin, is_active, created_at').eq('company_id', id).order('created_at'),
      supabase.from('quotes').select('id, quote_number, status, total_net, created_at, source').eq('company_id', id).order('created_at', { ascending: false }).limit(1000),
      supabase.from('admin_audit_log').select('*').eq('company_id', id).order('created_at', { ascending: false }).limit(20),
      supabase.from('subscription_invoices').select('*').eq('company_id', id).order('issued_at', { ascending: false }).limit(50),
    ]).then(([c, u, q, a, i]) => {
      const comp = c.data as Company | null
      setCompany(comp)
      if (comp) {
        setPlan(comp.plan ?? 'trial'); setStatus(comp.plan_status ?? 'trial')
        setUntil(comp.plan_until ? comp.plan_until.slice(0, 10) : ''); setNote(comp.plan_note ?? '')
        setPrice(comp.plan_price != null ? String(comp.plan_price) : ''); setPeriod(comp.plan_period ?? 'monthly')
        setQQuotes(comp.quota_quotes != null ? String(comp.quota_quotes) : ''); setQUsers(comp.quota_users != null ? String(comp.quota_users) : '')
      }
      setUsers((u.data as U[]) ?? [])
      setQuotes((q.data as Q[]) ?? [])
      setAudit((a.data as AuditRow[]) ?? [])
      setInvoices(((i.data as Invoice[]) ?? []).map(x => ({ ...x, company_name: comp?.name ?? '' })))
      setLoading(false)
    })
  }, [id])

  async function setActive(next: boolean) {
    setTogglingActive(true)
    const { error } = await supabase.rpc('admin_set_company_active', { p_company: id, p_active: next })
    setTogglingActive(false)
    setAskActive(false)
    if (error) { toast('Stanja ni bilo mogoče spremeniti', 'error'); return }
    toast(next ? 'Podjetje aktivirano' : 'Podjetje deaktivirano', 'success')
    setCompany(c => (c ? { ...c, is_active: next } : c))
  }

  async function savePlan() {
    setSaving(true)
    const { error } = await supabase.rpc('admin_set_plan', {
      p_company: id, p_plan: plan, p_status: status,
      p_until: until ? new Date(until).toISOString() : null, p_note: note || null,
      p_price: price === '' ? null : Number(price.replace(',', '.')) || 0,
      p_period: period,
    })
    setSaving(false)
    if (error) { toast('Naročnine ni bilo mogoče shraniti', 'error'); return }
    toast('Naročnina shranjena', 'success')
    setEditPlan(false)
    setCompany(c => (c ? { ...c, plan, plan_status: status, plan_until: until || null, plan_note: note, plan_price: price === '' ? null : Number(price.replace(',', '.')), plan_period: period } : c))
  }

  async function saveQuota() {
    const q = qQuotes.trim() === '' ? null : Number(qQuotes)
    const u = qUsers.trim() === '' ? null : Number(qUsers)
    if ((q !== null && !(q >= 1)) || (u !== null && !(u >= 1))) { toast('Meja mora biti število, vsaj 1', 'error'); return }
    setSavingQuota(true)
    const { error } = await supabase.rpc('admin_set_quota', { p_company: id, p_quotes: q, p_users: u })
    setSavingQuota(false)
    if (error) { toast('Omejitev ni bilo mogoče shraniti', 'error'); return }
    toast('Omejitve shranjene', 'success')
    setCompany(c => (c ? { ...c, quota_quotes: q, quota_users: u } : c))
  }

  async function exportAll() {
    setExporting(true)
    const { data, error } = await supabase.rpc('admin_export_company', { p_company: id })
    setExporting(false)
    if (error || !data) { toast('Izvoz ni uspel', 'error'); return }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${(company?.name ?? 'podjetje').replace(/[^\w-]+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    URL.revokeObjectURL(url)
    toast('Izvoz pripravljen', 'success')
  }

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
  if (!company) return <div className="p-6 text-sm text-[#6b6b6b]">Podjetja ni mogoče najti.</div>

  const value = quotes.reduce((a, q) => a + (Number(q.total_net) || 0), 0)
  const web = quotes.filter(q => q.source === 'configurator').length
  const lastQuote = quotes[0]?.created_at ?? null
  const warn = companyWarning({
    plan_status: company.plan_status, plan_until: company.plan_until, is_active: company.is_active,
    last_activity: lastQuote ?? company.created_at, created_at: company.created_at,
    published: !!company.configurator_slug && !!company.configurator_enabled,
  })
  // what the company carries and what it has used: the month is what the allowance is about
  const quota = company.quota_quotes ?? quotaOf(company.plan)
  const userQuota = company.quota_users ?? usersQuotaOf(company.plan)
  const month = usedThisMonth(quotes)
  const prevMonth = usedPrevMonth(quotes)
  const activeUsers = users.filter(u => u.is_active).length
  const overQuota = month >= quota
  const overUsers = activeUsers > userQuota
  const stats: [string, string][] = [
    ['Uporabniki', `${activeUsers} / ${userQuota}`],
    ['Ponudbe ta mesec', `${month} / ${quota}`],
    ['Ponudbe skupaj', String(quotes.length)],
    ['Vrednost ponudb', money(value)],
  ]
  const cfgUrl = company.configurator_slug ? `${window.location.origin}/k/${company.configurator_slug}` : null

  return (
    <div>
      <div className="px-4 lg:px-6 py-4 border-b border-gray-200 bg-white flex flex-wrap items-center gap-3">
        <Link to="/super-admin/companies" className="p-1.5 -ml-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"><ArrowLeft className="w-4 h-4" /></Link>
        <div className="w-8 h-8 rounded-lg bg-[#e5eeff] flex items-center justify-center shrink-0"><Building2 className="w-4 h-4 text-[#215bcf]" /></div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-gray-900 leading-tight truncate">{company.name}</h1>
          <p className="text-xs text-[#6b6b6b] truncate">{[company.email, company.phone, company.tax_id].filter(Boolean).join(' · ') || 'Brez kontakta'}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PlanBadge plan={company.plan} status={company.plan_status} />
          <Button variant="secondary" onClick={exportAll} disabled={exporting} className="gap-1.5"><Download className="w-4 h-4" />Izvozi podatke</Button>
          <Button variant="secondary" onClick={() => enterCompany(company.id)} className="gap-1.5"><Eye className="w-4 h-4" />Odpri podjetje</Button>
        </div>
      </div>

      <div className="p-4 lg:p-6 space-y-5">
        {warn && <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-[#e4e4e7] bg-white">
          <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={WARNING_STYLE[warn.kind]}>{warn.label}</span>
          <span className="text-sm text-[#5e5e5e]">Registrirano {day(company.created_at)}{cfgUrl ? '' : ' · konfigurator še ni objavljen'}</span>
        </div>}

        {/* the subscription: what it is, with the fields only while it is being changed */}
        <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-900">Naročnina</h2>
            <PlanBadge plan={company.plan} status={company.plan_status} />
            <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold"
              style={company.is_active ? { backgroundColor: '#dbfce7', color: '#267a47' } : { backgroundColor: '#f4f4f5', color: '#52525b' }}>
              {company.is_active ? 'Dejavno' : 'Deaktivirano'}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="secondary" onClick={() => setAskActive(true)}>{company.is_active ? 'Deaktiviraj' : 'Aktiviraj'}</Button>
              {!editPlan && <Button variant="secondary" onClick={() => setEditPlan(true)} className="gap-1.5"><Pencil className="w-4 h-4" />Uredi</Button>}
            </div>
          </div>

          {!editPlan ? (
            <>
              <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
                {([
                  ['Paket', PLANS[company.plan ?? 'trial']?.label ?? company.plan],
                  ['Cena', company.plan_price != null ? `${money(company.plan_price)} ${company.plan_period === 'yearly' ? 'letno' : 'mesečno'}` : 'ni določena'],
                  ['Velja do', company.plan_until ? day(company.plan_until) : 'brez datuma'],
                  ['Stanje', PLAN_STATUS[company.plan_status ?? 'trial']?.label ?? company.plan_status],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs font-medium text-[#6b6b6b]">{k}</dt>
                    <dd className="text-sm font-semibold text-gray-900 mt-0.5">{v}</dd>
                  </div>
                ))}
              </dl>
              {company.plan_note && <p className="text-xs text-[#6b6b6b] mt-4">{company.plan_note}</p>}
            </>
          ) : (
            <>
              <p className="text-xs text-[#6b6b6b] mt-0.5">Preklicana naročnina zapre aplikacijo, ko mine datum. Zapadlo plačilo samo opozori.</p>
              <div className="flex flex-wrap items-end gap-3 mt-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Paket</span>
                  <select value={plan} onChange={e => setPlan(e.target.value)} className={field}>
                    {Object.entries(PLANS).map(([v, p]) => <option key={v} value={v}>{p.label}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Stanje</span>
                  <select value={status} onChange={e => setStatus(e.target.value)} className={field}>
                    {Object.entries(PLAN_STATUS).map(([v, p]) => <option key={v} value={v}>{p.label}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Velja do</span>
                  <input type="date" value={until} onChange={e => setUntil(e.target.value)} className={field} />
                </label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Cena (€ brez DDV)</span>
                  <input value={price} onChange={e => setPrice(e.target.value)} inputMode="decimal" placeholder="npr. 79" className={`${field} w-28`} />
                </label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Obračun</span>
                  <select value={period} onChange={e => setPeriod(e.target.value)} className={field}>
                    <option value="monthly">Mesečno</option>
                    <option value="yearly">Letno</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 flex-1 min-w-[200px]"><span className="text-xs font-medium text-[#5e5e5e]">Opomba</span>
                  <input value={note} onChange={e => setNote(e.target.value)} placeholder="Dogovor, cena, kontakt …" className={`${field} w-full`} />
                </label>
                <Button onClick={savePlan} disabled={saving} className="gap-1.5"><Save className="w-4 h-4" />Shrani</Button>
                <Button variant="secondary" onClick={() => setEditPlan(false)}>Prekliči</Button>
              </div>
              <p className="text-xs text-[#6b6b6b] mt-3">{PLANS[plan]?.hint}</p>
            </>
          )}
        </section>

        <div className="bg-white rounded-xl border border-[#e4e4e7] grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-gray-100 overflow-hidden">
          {stats.map(([label, v]) => (
            <div key={label} className="px-4 py-3.5 min-w-0">
              <p className="text-xs font-medium text-[#6b6b6b] leading-4 min-h-8">{label}</p>
              <p className="text-lg font-semibold mt-0.5 tabular-nums text-gray-900 truncate">{v}</p>
            </div>
          ))}
        </div>

        {/* the limits: the plan's own numbers unless this company was given its own */}
        <section className="bg-white rounded-xl border border-[#e4e4e7] shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-900">Omejitve</h2>
            {overQuota && <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={{ backgroundColor: '#feeee1', color: '#9e3f00' }}>Mesečna meja dosežena</span>}
            {overUsers && <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={{ backgroundColor: '#fef3cd', color: '#8a6100' }}>Več uporabnikov kot dovoljuje paket</span>}
          </div>
          <p className="text-xs text-[#6b6b6b] mt-0.5">
            Prazno polje pomeni mejo paketa ({quotaOf(plan)} ponudb na mesec, {usersQuotaOf(plan)} uporabnikov). Konfigurator nikoli ne neha delati; ponudbe nad mejo so v aplikaciji zaklenjene.
          </p>
          <div className="flex flex-wrap items-end gap-3 mt-4">
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Ponudbe na mesec</span>
              <input value={qQuotes} onChange={e => setQQuotes(e.target.value)} inputMode="numeric" placeholder={String(quotaOf(plan))} className={`${field} w-36`} />
            </label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-[#5e5e5e]">Uporabniki</span>
              <input value={qUsers} onChange={e => setQUsers(e.target.value)} inputMode="numeric" placeholder={String(usersQuotaOf(plan))} className={`${field} w-36`} />
            </label>
            <Button onClick={saveQuota} disabled={savingQuota} className="gap-1.5"><Save className="w-4 h-4" />Shrani</Button>
            <div className="flex-1 min-w-[220px] text-xs text-[#6b6b6b]">
              Ta mesec: <span className="font-semibold text-gray-900 tabular-nums">{month}</span> od {quota} · pretekli mesec {prevMonth} · skupaj {quotes.length}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          <Card title="Uporabniki" count={users.length}>
            <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
              <tbody className="divide-y divide-gray-200">
                {users.map(u => (
                  <tr key={u.id}>
                    <td className="px-5 py-3">
                      <div className="text-gray-900">{u.first_name} {u.last_name}{u.is_admin && <span className="ml-2 text-xs font-semibold text-[#215bcf]">admin</span>}</div>
                      <div className="text-xs text-[#6b6b6b] mt-0.5">{u.email}</div>
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-[#6b6b6b] whitespace-nowrap">{u.is_active ? day(u.created_at) : 'deaktiviran'}</td>
                  </tr>
                ))}
                {users.length === 0 && <tr><td className="px-5 py-8 text-center text-sm text-[#6b6b6b]">Brez uporabnikov</td></tr>}
              </tbody>
            </table></div>
          </Card>

          <Card title="Konfigurator" count={web}>
            <div className="px-5 py-4 space-y-2 text-sm">
              <Row label="Stanje" value={
                <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold"
                  style={company.configurator_enabled ? { backgroundColor: '#dbfce7', color: '#267a47' }
                    : company.configurator_slug ? { backgroundColor: '#fef3cd', color: '#8a6100' }
                    : { backgroundColor: '#f4f4f5', color: '#52525b' }}>
                  {company.configurator_enabled ? 'Objavljen' : company.configurator_slug ? 'Skrit' : 'Še ni objavljen'}
                </span>} />
              <Row label="Povezava" value={cfgUrl
                ? <a href={cfgUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#215bcf] hover:underline break-all">{cfgUrl}<ExternalLink className="w-3.5 h-3.5 shrink-0" /></a>
                : '-'} />
              <Row label="Ponudbe prek spleta" value={String(web)} />
              <Row label="Naslov" value={[company.address_street, [company.address_postal_code, company.address_city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '-'} />
              <Row label="Spletna stran" value={company.website
                ? <a href={company.website.startsWith('http') ? company.website : `https://${company.website}`} target="_blank" rel="noreferrer" className="text-[#215bcf] hover:underline break-all">{company.website}</a>
                : '-'} />
            </div>
          </Card>

          <Card title="Računi" count={invoices.length} action={<Link to="/super-admin/billing" className="inline-flex items-center gap-1 text-sm font-medium text-[#5e5e5e] hover:text-gray-900"><Receipt className="w-3.5 h-3.5" />Vsi računi</Link>}>
            <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
              <tbody className="divide-y divide-gray-200">
                {invoices.slice(0, 8).map(i => {
                  const st = invoiceState(i)
                  return (
                    <tr key={i.id}>
                      <td className="px-5 py-3 text-gray-900 whitespace-nowrap">{i.number}</td>
                      <td className="px-2 py-3"><span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={INVOICE_STATUS[st]?.style}>{INVOICE_STATUS[st]?.label ?? i.status}</span></td>
                      <td className="px-2 py-3 text-right tabular-nums whitespace-nowrap text-gray-900">{money(i.amount_gross)}</td>
                      <td className="px-5 py-3 text-right text-xs text-[#6b6b6b] whitespace-nowrap">rok {day(i.due_at)}</td>
                    </tr>
                  )
                })}
                {invoices.length === 0 && <tr><td className="px-5 py-8 text-center text-sm text-[#6b6b6b]">Temu podjetju še ni bil izdan račun.</td></tr>}
              </tbody>
            </table></div>
          </Card>

          <Card title="Dnevnik dostopov" count={audit.length}>
            <div className="overflow-x-auto"><table className="w-full min-w-[380px] sm:min-w-0 text-sm font-medium">
              <tbody className="divide-y divide-gray-200">
                {audit.map(a => (
                  <tr key={a.id}>
                    <td className="px-5 py-3">
                      <div className="text-gray-900">{AUDIT_ACTIONS[a.action] ?? a.action}</div>
                      <div className="text-xs text-[#6b6b6b] mt-0.5">{a.actor_email ?? '-'}</div>
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-[#6b6b6b] whitespace-nowrap">{dayTime(a.created_at)}</td>
                  </tr>
                ))}
                {audit.length === 0 && <tr><td className="px-5 py-8 text-center text-sm text-[#6b6b6b]">Nihče še ni vstopil v to podjetje.</td></tr>}
              </tbody>
            </table></div>
          </Card>
        </div>

        {company.plan_status !== 'deleted' && <div className="mt-5 bg-white rounded-xl border border-gray-200 p-5">
          <DangerDelete
            companyName={company.name}
            phrase="Izbriši račun"
            title="Izbris podjetja"
            modalTitle="Izbrišite podjetje"
            intro="Trajno izbrišite podjetje, njegove uporabnike in vse podatke. Izdani računi Fenestia ostanejo."
            warnTitle="Izbris podjetja odstrani tudi vse ponudbe, stranke in uporabnike"
            warnText="Uporabite na zahtevo stranke. Podjetje ostane v seznamu kot izbrisano."
            button="Izbriši podjetje"
            confirmButton="Izbriši podjetje"
            onDelete={async () => {
              await purgeCompanyFiles(company.id)
              const { error } = await supabase.rpc('admin_delete_company', { p_company: company.id, p_company_name: company.name, p_confirm: 'Izbriši račun' })
              if (error) return (error as { message?: string }).message || 'Podjetja ni bilo mogoče izbrisati.'
              toast.success(`Podjetje ${company.name} je izbrisano.`)
              window.location.href = '/super-admin/companies'
              return null
            }}
          />
        </div>}
      </div>

      <ConfirmDialog
        open={askActive}
        title={company.is_active ? 'Deaktiviraj podjetje' : 'Aktiviraj podjetje'}
        message={company.is_active
          ? `Podjetje "${company.name}" se deaktivira. Njegovi uporabniki se ne bodo mogli več prijaviti, konfigurator pa ne bo dosegljiv. Podatki ostanejo.`
          : `Podjetje "${company.name}" bo spet dejavno in njegovi uporabniki se bodo lahko prijavili.`}
        confirmLabel={company.is_active ? 'Deaktiviraj' : 'Aktiviraj'}
        danger={company.is_active}
        loading={togglingActive}
        onClose={() => setAskActive(false)}
        onConfirm={() => void setActive(!company.is_active)} />
    </div>
  )
}

function Card({ title, count, action, children }: { title: string; count: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-gray-200">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          {title}
          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-[#f1f1f1] text-xs font-semibold text-[#5e5e5e] tabular-nums">{count}</span>
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-40 shrink-0 text-[#6b6b6b]">{label}</span>
      <span className="min-w-0 text-gray-900">{value}</span>
    </div>
  )
}

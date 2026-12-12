/**
 * The plans companies have asked for. The way it runs, by hand until payments run themselves:
 *   1. "Izdaj predračun" writes the proforma (list price, a month or a year from today) — send it by e-mail.
 *   2. When it is paid, mark it paid under Računi — the plan switches on by itself.
 *      Or "Potrdi" switches the plan on at once (a deal settled some other way).
 *   3. "Zavrni" closes the request; an unpaid proforma written for it is cancelled with it.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, FileText, Check, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/ui/Toast'
import { PageHeader } from '../components/ui/PageHeader'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { planName, eur, dateSl } from '../lib/subscription'
import { cn } from '../lib/cn'

interface Req {
  id: string; company_id: string; company_name: string; company_plan: string; company_status: string; company_until: string | null
  plan: string; period: 'monthly' | 'yearly'; status: string; price: number | null; note: string | null; admin_note: string | null
  requested_by_name: string | null; requested_by_email: string | null
  invoice_id: string | null; invoice_number: string | null; invoice_status: string | null; invoice_amount: number | null; invoice_due: string | null
  created_at: string; decided_at: string | null
}

const STATE: Record<string, { label: string; bg: string; fg: string }> = {
  pending:   { label: 'Nova',            bg: '#e5eeff', fg: '#215bcf' },
  invoiced:  { label: 'Predračun izdan', bg: '#fef3cd', fg: '#8a6100' },
  approved:  { label: 'Potrjena',        bg: '#dbfce7', fg: '#267a47' },
  rejected:  { label: 'Zavrnjena',       bg: '#fde8e7', fg: '#b42318' },
  cancelled: { label: 'Preklicana',      bg: '#eeeff1', fg: '#52525b' },
}

type Act = { kind: 'invoice' | 'approve' | 'reject'; r: Req }

export default function SuperAdminRequestsPage() {
  const [rows, setRows] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [showAll, setShowAll] = useState(false)
  const [act, setAct] = useState<Act | null>(null)
  const [busy, setBusy] = useState(false)

  const load = () => supabase.rpc('get_plan_requests').then(({ data, error }: { data: unknown; error: unknown }) => {
    if (error) toast.error('Prošenj ni bilo mogoče naložiti.')
    setRows((data as Req[]) ?? []); setLoading(false)
  })
  useEffect(() => { load() }, [])

  async function run() {
    if (!act) return
    setBusy(true)
    const { kind, r } = act
    const { error } = kind === 'invoice'
      ? await supabase.rpc('admin_plan_request_invoice', { p_id: r.id })
      : kind === 'approve'
        ? await supabase.rpc('admin_plan_request_approve', { p_id: r.id })
        : await supabase.rpc('admin_plan_request_reject', { p_id: r.id, p_note: null })
    setBusy(false); setAct(null)
    if (error) { toast.error((error as { message?: string }).message || 'Ni uspelo.'); return }
    toast.success(kind === 'invoice' ? 'Predračun je izdan. Najdete ga pod Računi — pošljite ga po e-pošti.'
      : kind === 'approve' ? `Paket ${planName(r.plan)} je aktiviran za ${r.company_name}.` : 'Prošnja je zavrnjena.')
    load()
  }

  const open = rows.filter(r => r.status === 'pending' || r.status === 'invoiced')
  const list = showAll ? rows : open

  const confirmText = (a: Act) => {
    const what = `${planName(a.r.plan)}, ${a.r.period === 'yearly' ? 'letno' : 'mesečno'}`
    if (a.kind === 'invoice') return `Izda se predračun za ${a.r.company_name}: paket ${what}, ${eur(Number(a.r.price ?? 0))} + DDV, rok plačila 8 dni. Predračun nato pošljete po e-pošti.`
    if (a.kind === 'approve') return `Paket ${what} se takoj aktivira za ${a.r.company_name}${a.r.invoice_number ? ` (predračun ${a.r.invoice_number})` : ''}. Uporabite, ko je plačilo urejeno.`
    return `Prošnja podjetja ${a.r.company_name} za paket ${what} se zavrne.${a.r.invoice_number ? ` Neplačan predračun ${a.r.invoice_number} se prekliče.` : ''}`
  }

  return (
    <div>
      <PageHeader title="Prošnje za paket" icon={Inbox} count={open.length} action={
        <div className="inline-flex p-0.5 rounded-lg bg-[#f1f1f1]">
          {[[false, 'Odprte'], [true, 'Vse']].map(([v, l]) => (
            <button key={String(v)} type="button" onClick={() => setShowAll(v as boolean)}
              className={cn('h-7 px-3 rounded-md text-xs font-semibold', showAll === v ? 'bg-white text-gray-900 shadow-sm' : 'text-[#5e5e5e]')}>{l as string}</button>
          ))}
        </div>} />
      <div className="px-4 sm:px-6 py-5">
        <p className="text-sm text-[#5e5e5e] mb-4 max-w-3xl">
          Postopek: izdajte predračun in ga pošljite po e-pošti. Ko ga pod <Link to="/super-admin/billing" className="text-[#215bcf] hover:underline">Računi</Link> označite kot plačanega, se paket aktivira sam. »Potrdi« aktivira paket takoj.
        </p>

        {loading ? <div className="py-16 flex justify-center"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-gray-900" /></div>
        : list.length === 0 ? <div className="rounded-xl border border-dashed border-gray-300 py-14 text-center text-sm text-[#6b6b6b]">{showAll ? 'Ni še nobene prošnje.' : 'Ni odprtih prošenj.'}</div>
        : <div className="space-y-3">
          {list.map(r => {
            const st = STATE[r.status] ?? STATE.cancelled
            const live = r.status === 'pending' || r.status === 'invoiced'
            return (
              <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/super-admin/companies/${r.company_id}`} className="text-sm font-semibold text-gray-900 hover:underline">{r.company_name}</Link>
                      <span className="px-[6px] py-[2px] rounded-md text-[11px] font-semibold" style={{ backgroundColor: st.bg, color: st.fg }}>{st.label}</span>
                    </div>
                    <p className="text-sm text-gray-900 mt-1">
                      Paket <b>{planName(r.plan)}</b> · {r.period === 'yearly' ? 'letno' : 'mesečno'} · {eur(Number(r.price ?? 0))} + DDV
                    </p>
                    <p className="text-xs text-[#6b6b6b] mt-1">
                      Zdaj: {planName(r.company_plan)} ({r.company_status}{r.company_until ? `, do ${dateSl(r.company_until)}` : ''}) ·
                      Poslal(a) {r.requested_by_name ?? '—'}{r.requested_by_email ? ` · ${r.requested_by_email}` : ''} · {dateSl(r.created_at)}
                    </p>
                    {r.note && <p className="text-sm text-[#3f3f46] mt-2 rounded-lg bg-[#f6f6f6] px-3 py-2">„{r.note}“</p>}
                    {r.invoice_number && <p className="text-xs text-[#6b6b6b] mt-2 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" />
                      Predračun {r.invoice_number} · {eur(Number(r.invoice_amount ?? 0))} z DDV · rok {dateSl(r.invoice_due)} · {r.invoice_status === 'paid' ? 'plačan' : r.invoice_status === 'cancelled' ? 'preklican' : 'neplačan'}</p>}
                  </div>
                  {live && <div className="flex flex-wrap gap-2 max-sm:w-full">
                    {r.status === 'pending' && <button type="button" onClick={() => setAct({ kind: 'invoice', r })}
                      className="h-8 px-3 rounded-lg bg-[#101112] text-white text-xs font-semibold hover:bg-[#2c2d30] inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" />Izdaj predračun</button>}
                    <button type="button" onClick={() => setAct({ kind: 'approve', r })}
                      className="h-8 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-gray-900 hover:bg-[#f6f6f6] inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5" />Potrdi</button>
                    <button type="button" onClick={() => setAct({ kind: 'reject', r })}
                      className="h-8 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-[#b42318] hover:bg-[#fde8e7] inline-flex items-center gap-1.5"><X className="w-3.5 h-3.5" />Zavrni</button>
                  </div>}
                </div>
              </div>
            )
          })}
        </div>}
      </div>

      <ConfirmDialog open={!!act} onClose={() => setAct(null)} onConfirm={run} loading={busy}
        danger={act?.kind === 'reject'}
        title={act?.kind === 'invoice' ? 'Izdam predračun?' : act?.kind === 'approve' ? 'Aktiviram paket?' : 'Zavrnem prošnjo?'}
        message={act ? confirmText(act) : ''}
        confirmLabel={act?.kind === 'invoice' ? 'Izdaj predračun' : act?.kind === 'approve' ? 'Aktiviraj paket' : 'Zavrni'} />
    </div>
  )
}

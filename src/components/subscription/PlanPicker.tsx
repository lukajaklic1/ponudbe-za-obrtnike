/**
 * Choosing a plan. It sends a request and nothing else: Fenestio writes a proforma from it, the
 * company pays it, and the plan switches on with the payment. No card, nothing charged by itself.
 *
 * Opened from anywhere with openPlanPicker(); it lives once, in the app layout.
 */
import { useEffect, useState } from 'react'
import { Check, FileText } from 'lucide-react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import { toast } from '../ui/Toast'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/cn'
import { useCompany } from '../../hooks/useCompany'
import {
  OFFER, OPEN_PICKER, planName, periodPrice, eur, dateSl, notifySubscriptionChanged, useSubscription,
  type PlanKey, type Period,
} from '../../lib/subscription'

export default function PlanPickerHost() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setOpen(true)
    window.addEventListener(OPEN_PICKER, on)
    return () => window.removeEventListener(OPEN_PICKER, on)
  }, [])
  if (!open) return null
  return <PlanPicker onClose={() => setOpen(false)} />
}

function PlanPicker({ onClose }: { onClose: () => void }) {
  const { profile, readOnly } = useCompany()
  const { sub } = useSubscription()
  // the yearly price is the one we want compared first, as on the price list
  const [period, setPeriod] = useState<Period>('yearly')
  const current = sub && sub.status === 'active' ? sub.plan : null
  const [pick, setPick] = useState<PlanKey>(() => (current === 'basic' ? 'pro' : current === 'pro' ? 'enterprise' : 'pro'))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ plan: PlanKey; period: Period } | null>(null)
  const [sure, setSure] = useState(false)
  const admin = !!profile?.is_admin && !readOnly
  const req = sub?.request ?? null

  async function send() {
    setBusy(true)
    const { error } = await supabase.rpc('request_plan', { p_plan: pick, p_period: period, p_note: note || null })
    setBusy(false)
    if (error) { toast.error((error as { hint?: string }).hint || 'Prošnje ni bilo mogoče poslati. Poskusite znova.'); return }
    setSent({ plan: pick, period })
    notifySubscriptionChanged()
  }

  async function cancelRequest() {
    if (!req) return
    setBusy(true)
    const { error } = await supabase.rpc('cancel_plan_request', { p_id: req.id })
    setBusy(false)
    setSure(false)
    if (error) { toast.error('Prošnje ni bilo mogoče preklicati.'); return }
    toast.success('Prošnja je preklicana.')
    notifySubscriptionChanged()
  }

  // ── after sending: what happens next, in plain words ──
  if (sent) {
    const price = periodPrice(sent.plan, sent.period)
    return (
      <Modal open onClose={onClose} title="Prošnja je poslana" size="md">
        <div className="text-center py-2">
          <div className="w-12 h-12 rounded-full bg-[#dbfce7] text-[#267a47] flex items-center justify-center mx-auto"><Check className="w-6 h-6" strokeWidth={2.5} /></div>
          <h3 className="text-lg font-semibold text-gray-900 mt-4">Izbrali ste paket {planName(sent.plan)}</h3>
          <p className="text-sm leading-6 text-[#52525b] mt-2">
            Naša ekipa vas bo kmalu kontaktirala in vam po e-pošti poslala predračun
            za {eur(price)} + DDV ({sent.period === 'yearly' ? 'za eno leto' : 'za en mesec'}).
            Paket aktiviramo takoj, ko je predračun plačan.
          </p>
          <p className="text-sm leading-6 text-[#52525b] mt-2">Do takrat Fenestio uporabljate kot doslej.</p>
          <Button className="mt-6 h-10 px-6" onClick={onClose}>Zapri</Button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} title="Izberite paket" size="lg">
      {/* a request already on its way: say where it stands */}
      {req && <div className="mb-5 rounded-xl border border-[#c9dafc] bg-[#f3f7ff] px-4 py-3">
        {req.status === 'invoiced' ? <>
          <p className="text-sm font-semibold text-[#1d4fb8]">Predračun za paket {planName(req.plan)} je izdan</p>
          <p className="text-sm leading-5 text-[#1d4fb8] mt-0.5">
            {req.invoice ? <>Predračun {req.invoice.number} za {eur(Number(req.invoice.amount))} z rokom plačila {dateSl(req.invoice.due_at)}. </> : null}
            Paket aktiviramo ob plačilu. Za spremembo paketa nam pišite na info@tce.si.
          </p>
          {req.invoice?.file_url && <a href={req.invoice.file_url} target="_blank" rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#1d4fb8] hover:underline"><FileText className="w-4 h-4" />Odpri predračun</a>}
        </> : <>
          <p className="text-sm font-semibold text-[#1d4fb8]">Prošnja za paket {planName(req.plan)} ({req.period === 'yearly' ? 'letno' : 'mesečno'}) je v obdelavi</p>
          <p className="text-sm leading-5 text-[#1d4fb8] mt-0.5">Poslana {dateSl(req.created_at)}. Kmalu vas kontaktiramo. Nova izbira spodaj prejšnjo prošnjo zamenja.</p>
          {admin && (sure
            ? <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm text-[#1d4fb8]">Res prekličem prošnjo?</span>
                <button type="button" disabled={busy} onClick={cancelRequest} className="h-8 px-3 rounded-lg bg-[#101112] text-white text-sm font-medium">Da, prekliči</button>
                <button type="button" onClick={() => setSure(false)} className="h-8 px-3 rounded-lg text-sm font-medium text-[#1d4fb8] hover:bg-[#e5eeff]">Ne</button>
              </div>
            : <button type="button" onClick={() => setSure(true)} className="mt-2 text-sm font-medium text-[#1d4fb8] hover:underline">Prekliči prošnjo</button>)}
        </>}
      </div>}

      <div className="flex justify-center">
        <div className="inline-flex p-1 rounded-[10px] bg-[#f1f1f1]">
          {([['yearly', 'Letno · do 20 % ceneje'], ['monthly', 'Mesečno']] as [Period, string][]).map(([v, label]) => (
            <button key={v} type="button" onClick={() => setPeriod(v)}
              className={cn('h-9 px-4 rounded-lg text-sm font-semibold transition-colors',
                period === v ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {OFFER.map(p => {
          const on = pick === p.key
          const isCurrent = current === p.key
          const perMonth = period === 'yearly' ? p.year : p.month
          return (
            <button key={p.key} type="button" onClick={() => setPick(p.key)} aria-pressed={on}
              className={cn('block h-full w-full text-left align-top rounded-xl border p-4 transition-colors',
                on ? 'border-[#101112] ring-1 ring-[#101112] bg-white' : 'border-gray-200 bg-white hover:border-gray-400')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-gray-900">{p.name}</span>
                {isCurrent
                  ? <span className="px-[6px] py-[2px] rounded-md text-[11px] font-semibold bg-[#eeeff1] text-[#52525b]">Trenutni paket</span>
                  : <span className={cn('w-4 h-4 rounded-full border flex items-center justify-center', on ? 'border-[#101112] bg-[#101112]' : 'border-gray-300')}>
                      {on && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                    </span>}
              </div>
              <p className="text-xs text-[#6b6b6b] mt-1">{p.who}</p>
              <p className="mt-3"><span className="text-2xl font-semibold text-gray-900 tabular-nums">{perMonth} €</span><span className="text-sm text-[#6b6b6b]"> / mesec</span></p>
              <p className="text-xs text-[#6b6b6b] mt-0.5">{period === 'yearly' ? `${eur(p.year * 12)} obračunano letno` : 'mesečno, brez vezave'}</p>
              <ul className="mt-3 space-y-1.5 text-[13px] text-[#3f3f46]">
                <li className="flex gap-2"><Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#1f9d55]" />{p.quotes} ponudb na mesec</li>
                <li className="flex gap-2"><Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#1f9d55]" />{p.users === 1 ? '1 uporabnik' : `${p.users} uporabnikov`}</li>
                {p.items.map(i => <li key={i} className="flex gap-2"><Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#1f9d55]" />{i}</li>)}
              </ul>
            </button>
          )
        })}
      </div>

      {admin && req?.status !== 'invoiced' && <label className="block mt-5">
        <span className="text-sm font-semibold text-gray-900">Sporočilo <span className="font-normal text-[#6b6b6b]">(neobvezno)</span></span>
        <textarea rows={2} value={note} onChange={e => setNote(e.target.value.slice(0, 1000))}
          placeholder="Na primer: predračun pošljite na racunovodstvo@…"
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:border-[#101112]" />
      </label>}

      <div className="mt-5 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs leading-5 text-[#6b6b6b] sm:max-w-[340px]">
          {admin
            ? 'Brez vezave in brez samodejnega plačila. Pošljemo vam predračun, paket aktiviramo, ko je plačan. Cene so brez DDV.'
            : 'Paket lahko izbere samo skrbnik podjetja.'}
        </p>
        {admin && req?.status !== 'invoiced' && (
          <Button loading={busy} onClick={send} className="h-10 px-5 whitespace-nowrap max-sm:w-full">
            Izberite paket {planName(pick)}
          </Button>
        )}
      </div>
    </Modal>
  )
}

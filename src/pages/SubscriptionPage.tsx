/**
 * Naročnina: everything needed to run the subscription in one place. What the company is on and how
 * long, how much of it is used, what the plan includes, how paying works, and the bills.
 * Only admins see it; choosing a plan sends a request (see PlanPicker), nothing is charged by itself.
 */
import { useEffect, useState } from 'react'
import { CreditCard, Check, Mail } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { PageHeader } from '../components/ui/PageHeader'
import NoAccess from '../components/ui/NoAccess'
import { SubscriptionCard } from '../components/subscription/PlanCards'
import { useSubscription, OFFER, planName, openPlanPicker } from '../lib/subscription'
import { ENTITY } from '../lib/legalEntity'
import type { Company } from '../types/database'

export default function SubscriptionPage() {
  const { company, isAdmin, readOnly, adminView, loading } = useCompany()
  const { lang } = useLanguage()
  const sl = lang !== 'en'
  const { sub } = useSubscription(adminView ? company?.id : null)
  const [seats, setSeats] = useState<number | null>(null)
  useEffect(() => {
    if (!company) return
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('company_id', company.id).eq('is_active', true)
      .then(({ count }: { count: number | null }) => setSeats(count ?? null))
  }, [company?.id])

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
  if (!isAdmin || !company) return <NoAccess />

  // during the trial the company works with everything of Professional
  const level = OFFER.find(p => p.key === sub?.plan) ?? OFFER.find(p => p.key === 'pro')!
  const trial = !sub || sub.status === 'trial' || sub.plan === 'trial'

  return (
    <div>
      <PageHeader title={sl ? 'Naročnina' : 'Subscription'} icon={CreditCard} />
      <div className="px-4 sm:px-6 py-5 max-w-[1100px]">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
          {sub ? <SubscriptionCard sub={sub} canChoose={!readOnly} /> : <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-[#6b6b6b]">{sl ? 'Podatkov o naročnini ni bilo mogoče naložiti.' : 'The subscription could not be loaded.'}</div>}

          <div className="space-y-5">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-base font-semibold text-gray-900">{trial ? (sl ? 'Preizkus vključuje' : 'The trial includes') : (sl ? `Paket ${planName(sub?.plan)} vključuje` : `${planName(sub?.plan)} includes`)}</h2>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-[#52525b]">{sl ? 'Ponudbe na mesec' : 'Quotes a month'}</dt><dd className="font-semibold text-gray-900 tabular-nums">{sub ? `${sub.used} / ${sub.quota}` : level.quotes}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[#52525b]">{sl ? 'Uporabniki' : 'Users'}</dt><dd className="font-semibold text-gray-900 tabular-nums">{seats ?? '-'} / {level.users}</dd></div>
              </dl>
              <ul className="mt-4 pt-4 border-t border-gray-100 space-y-1.5 text-sm text-[#3f3f46]">
                {level.items.map(i => <li key={i} className="flex gap-2"><Check className="w-4 h-4 mt-0.5 shrink-0 text-[#1f9d55]" />{i}</li>)}
              </ul>
              {!readOnly && <button type="button" onClick={openPlanPicker} className="mt-4 text-sm font-semibold text-[#215bcf] hover:underline">{sl ? 'Primerjajte pakete' : 'Compare plans'}</button>}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-base font-semibold text-gray-900">{sl ? 'Kako poteka plačilo' : 'How paying works'}</h2>
              <ol className="mt-4 space-y-3 text-sm text-[#3f3f46]">
                {(sl
                  ? ['Izberete paket ter mesečno ali letno plačilo.', 'Po e-pošti prejmete predračun.', 'Ko je predračun plačan, paket aktiviramo. Do takrat aplikacijo uporabljate kot doslej.']
                  : ['Choose a plan and monthly or yearly billing.', 'You receive a proforma invoice by e-mail.', 'Once it is paid, we activate the plan. Until then you use the app as before.']
                ).map((s, i) => (
                  <li key={i} className="flex gap-3"><span className="w-6 h-6 rounded-full bg-[#f1f1f1] text-xs font-semibold text-gray-900 flex items-center justify-center shrink-0">{i + 1}</span><span className="pt-0.5">{s}</span></li>
                ))}
              </ol>
              <p className="mt-4 pt-4 border-t border-gray-100 text-sm text-[#5e5e5e]">
                {sl ? 'Brez vezave in brez samodejnega plačila. Cene so brez DDV. Za spremembo ali preklic naročnine nam pišite.' : 'No commitment and no automatic payment. Prices exclude VAT. To change or cancel, write to us.'}
              </p>
              <a href={`mailto:${ENTITY.email}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#215bcf] hover:underline"><Mail className="w-4 h-4" />{ENTITY.email}</a>
            </div>
          </div>
        </div>

        <div className="mt-5"><Bills company={company} sl={sl} /></div>
      </div>
    </div>
  )
}

/**
 * What the company is on and what it has been billed. Fenestio takes no payments: a proforma says
 * what to pay and by when, and once it is paid the subscription runs to the end of its period.
 */
function Bills({ company, sl }: { company: Company; sl: boolean }) {
  const [bills, setBills] = useState<{ id: string; number: string; kind: string; status: string; issued_at: string; due_at: string; period_from: string | null; period_to: string | null; amount_gross: number; file_url: string | null }[]>([])
  useEffect(() => {
    supabase.from('subscription_invoices').select('id, number, kind, status, issued_at, due_at, period_from, period_to, amount_gross, file_url')
      .eq('company_id', company.id)
      .order('issued_at', { ascending: false }).limit(24)
      .then(({ data }) => setBills((data as typeof bills) ?? []))
  }, [company.id])

  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('sl-SI') : '-')
  const money = (n: number) => `${Number(n || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
  const STATE: Record<string, { label: string; style: React.CSSProperties }> = {
    issued: { label: sl ? 'Za plačilo' : 'To pay', style: { backgroundColor: '#fef3cd', color: '#8a6100' } },
    sent: { label: sl ? 'Poslano' : 'Sent', style: { backgroundColor: '#e5eeff', color: '#215bcf' } },
    paid: { label: sl ? 'Plačano' : 'Paid', style: { backgroundColor: '#dbfce7', color: '#267a47' } },
    cancelled: { label: sl ? 'Preklicano' : 'Cancelled', style: { backgroundColor: '#f4f4f5', color: '#52525b' } },
  }

  return (
    <div>
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="text-base font-semibold text-gray-900">{sl ? 'Predračuni in računi' : 'Proformas and invoices'}</h3>
        {bills.length > 0 && <div className="mt-2 overflow-x-auto"><table className="w-full text-sm font-medium min-w-[520px]">
          <thead className="bg-gray-50 border-y border-gray-200"><tr>
            {[sl ? 'Številka' : 'Number', sl ? 'Obdobje' : 'Period', sl ? 'Rok plačila' : 'Due', sl ? 'Znesek' : 'Amount', ''].map((h, i) => (
              <th key={h || i} className={`px-3 py-2 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i === 3 ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr></thead>
          <tbody className="divide-y divide-gray-200">
            {bills.map(b => (
              <tr key={b.id}>
                <td className="px-3 py-2 whitespace-nowrap text-gray-900">
                  {b.number}
                  <span className="ml-2 text-xs text-[#6b6b6b]">{b.kind === 'proforma' ? (sl ? 'predračun' : 'proforma') : (sl ? 'račun' : 'invoice')}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-[#5e5e5e]">{b.period_from ? `${d(b.period_from)} – ${d(b.period_to)}` : '-'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-[#5e5e5e]">{d(b.due_at)}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-gray-900">{money(b.amount_gross)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-right">
                  <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={STATE[b.status]?.style}>{STATE[b.status]?.label ?? b.status}</span>
                  {b.file_url && <a href={b.file_url} target="_blank" rel="noreferrer" className="ml-2 text-xs font-medium text-[#215bcf] hover:underline">PDF</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>}
        {bills.length === 0 && <p className="mt-2 text-sm text-[#6b6b6b]">{sl ? 'Predračunov in računov še ni.' : 'No proformas or invoices yet.'}</p>}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { House, Plus, UserPlus, Inbox, Send, ArrowRight, Check, Lock } from 'lucide-react'
import { format } from 'date-fns'
import { QuoteStatusBadge } from '../components/ui/QuoteStatusBadge'
import { isDraftLike, isOpenOffer } from '../lib/quoteStatus'
import type { QuoteStatus } from '../types/database'
import { onboardingOf, cfgPriceListDone, cfgPublished, cfgEverPublished } from './OnboardingPage'
import { quotaOf, usedThisMonth, lockedQuotes, isLive } from '../lib/plans'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { PageHeader } from '../components/ui/PageHeader'
import Button from '../components/ui/Button'

interface Row { assignee_id: string | null; id: string; quote_number: string; status: string; total_net: number | null; created_at: string; updated_at: string; sent_at: string | null; site_address: string | null; customers: { name: string; address: string | null } | null }


/**
 * Where a user lands after signing in. Two lists, not a wall of counters: what came in and still has to be
 * turned into an offer, and what is already out with customers. A number alone says nothing you can act on -
 * the row says which customer, how much and how long it has been waiting, and opens the quote.
 */
export default function HomePage() {
  const { company, profile, hasPerm } = useCompany()
  const { t, lang } = useLanguage()
  const navigate = useNavigate()
  const sl = lang !== 'en'
  const [rows, setRows] = useState<Row[] | null>(null)
  const canQuotes = hasPerm('quotes', 'view')

  useEffect(() => {
    if (!company || !canQuotes) { setRows([]); return }
    supabase.from('quotes').select('assignee_id, id, quote_number, status, total_net, created_at, updated_at, sent_at, site_address, customers(name, address)').eq('company_id', company.id).limit(2000)
      .then(({ data }: { data: unknown }) => setRows((data as Row[] | null) ?? []))
  }, [company?.id, canQuotes])

  // by default only what is assigned to the signed-in user (Zadolženi); the switch shows the whole company
  const [mine, setMine] = useState<boolean>(() => { try { return localStorage.getItem('obrtdesk-home-mine') !== '0' } catch { return true } })
  function chooseMine(v: boolean) { setMine(v); try { localStorage.setItem('obrtdesk-home-mine', v ? '1' : '0') } catch { /* ignore */ } }
  const list = (rows ?? []).filter(q => !mine || !profile?.id || q.assignee_id === profile.id)
  const qs = mine && profile?.id ? `&assignee=${profile.id}` : ''
  const newest = (items: Row[], key: (q: Row) => string) => [...items].sort((a, b) => Date.parse(key(b)) - Date.parse(key(a)))

  const hello = sl ? 'Pozdravljeni' : 'Hello'

  // the first steps of a new company: shown until each one is done (only for companies that went through the onboarding)
  // price list finished: edited on the Konfigurator page; published: settings on the Objava page
  const priceDone = cfgPriceListDone(company), published = cfgEverPublished(company) || cfgPublished(company)
  const setup = company && onboardingOf(company) !== null ? [
    { done: true, to: '/settings', label: sl ? 'Podatki podjetja' : 'Company details', hint: sl ? 'Podjetje, naslov, ponudbe, bančni račun in pogoji.' : 'Company, address, quotes, bank account and terms.' },
    { done: priceDone, to: priceDone ? '/configurator' : '/setup/configurator', label: sl ? 'Izdelki in cene' : 'Products and prices', hint: sl ? 'Kaj prodajate, profili, barve, steklo, oprema in montaža.' : 'What you sell, profiles, colours, glass, extras and installation.' },
    { done: published, to: published ? '/publish' : priceDone ? '/setup/configurator?publish=1' : '/setup/configurator', label: sl ? 'Objava konfiguratorja' : 'Publishing the configurator', hint: sl ? 'Kako konfigurator deluje za stranke in kje je dostopen.' : 'How the configurator works for customers and where it is.' },
  ] : []
  const setupDone = setup.filter(x => x.done).length
  const showSetup = setup.length > 0 && rows !== null && setupDone < setup.length

  // the two lists, each in the order that matters: the oldest enquiry first (it has waited longest),
  // the most recently sent offer first (that is the one you are still following)
  const incoming = [...list.filter(q => isDraftLike(q.status))].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
  const outgoing = newest(list.filter(q => q.status === 'issued' || isOpenOffer(q.status)), q => q.sent_at ?? q.updated_at)
  const money = (n: number | null) => (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: company?.currency ?? 'EUR' })
  const day = (d: string) => format(new Date(d), 'd. M. yyyy')

  // six rows is what a glance holds; the rest is one click away in the full list, so Domov never paginates
  const LIMIT = 6
  const quoteHref = (q: Row) => (hasPerm('quotes', 'create') && isDraftLike(q.status) ? `/quotes/${q.id}/edit` : `/quotes/${q.id}`)
  // the month's allowance: the configurator never stops, so what goes over it arrives locked
  const quota = quotaOf(company?.plan)
  const atLimit = usedThisMonth(rows ?? []) >= quota || !isLive(company)
  const lockedIds = lockedQuotes(rows ?? [], quota)
  const table = (filter: 'prep' | 'out', title: string, items: Row[], empty: string, Icon: typeof Inbox, dateLabel: string, dateOf: (q: Row) => string) => (
    <section className="h-full flex flex-col min-w-0">
      {/* the heading stands above its table, not inside the box: the box holds the rows and nothing else.
          Its height is fixed, so an empty table without the Show all button still starts on the same line. */}
      <h3 className="flex items-center gap-2 mb-3 px-0.5 min-h-[38px] text-[15px] font-semibold text-gray-900">
        {title}
        {rows !== null && <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-[#f1f1f1] text-xs font-semibold text-[#5e5e5e] tabular-nums">{items.length}</span>}
        {items.length > 0 && <Link to={`/quotes?status=${filter}${qs}`}
          className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-[#f6f6f6] transition-colors">
          {sl ? 'Prikaži vse' : 'Show all'}
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>}
      </h3>
      {/* both boxes are the same height, so the two columns end on the same line whatever is in them */}
      <div className="flex-1 flex flex-col min-h-[332px] rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] overflow-hidden">
        {rows === null ? (
          <div className="flex-1 flex items-center justify-center"><div className="animate-spin rounded-full h-7 w-7 border-b-2 border-gray-900" /></div>
        ) : items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-5">
            <Icon className="w-8 h-8 text-gray-200 mb-2.5" strokeWidth={1.5} />
            <p className="text-sm text-[#6b6b6b]">{empty}</p>
          </div>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm font-medium">
            <thead className="bg-gray-50 border-b border-gray-200"><tr>
              <th className="w-full px-4 py-3 text-left text-xs font-medium text-gray-500">{sl ? 'Stranka' : 'Customer'}</th>
              <th className="hidden sm:table-cell px-2 py-3 text-left text-xs font-medium text-gray-500 whitespace-nowrap">{t.common.status}</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 whitespace-nowrap">{t.od.totalNet}</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-200">
              {items.slice(0, LIMIT).map(q => (
                <tr key={q.id} className="hover:bg-[#fafafa] transition-colors cursor-pointer" onClick={() => navigate(quoteHref(q))}>
                  {/* the number and the date belong on the customer's line, not in columns of their own:
                      two tables side by side have no room for five, and something was always cut off */}
                  <td className="w-full max-w-0 px-4 py-3">
                    <div className="text-gray-900 truncate">{q.customers?.name ?? '—'}</div>
                    <div className="flex items-center gap-1.5 text-xs text-[#6b6b6b] mt-1">
                      {lockedIds.has(q.id) && <Lock className="w-3 h-3 shrink-0 text-[#8a6100]" />}
                      <span className="sm:hidden shrink-0"><QuoteStatusBadge status={q.status as QuoteStatus} label={t.qp.status[q.status as QuoteStatus]} /></span>
                      <span className="truncate">{q.quote_number} · {dateLabel.toLowerCase()} {day(dateOf(q))}</span>
                    </div>
                  </td>
                  <td className="hidden sm:table-cell px-2 py-3 whitespace-nowrap"><QuoteStatusBadge status={q.status as QuoteStatus} label={t.qp.status[q.status as QuoteStatus]} /></td>
                  <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-gray-900">{money(q.total_net)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </section>
  )

  return (
    <div className="min-h-full bg-white">
      <PageHeader title={t.nav.home} icon={House} />
      <div className="px-4 sm:px-6 py-6 sm:py-10 max-w-[1500px] mx-auto space-y-6 sm:space-y-10">
        <div className="text-center pt-2 pb-2">
<h1 className="text-3xl leading-[1.25] font-bold tracking-[-0.02em] text-gray-900">            {hello}{profile?.first_name ? `, ${profile.first_name}` : ''}!<br />{sl ? 'Kaj želite urediti danes?' : 'What would you like to do today?'}          </h1>
          {hasPerm('quotes', 'create') && <div className="flex flex-wrap justify-center gap-2 mt-5">
            <Button variant="secondary" disabled={atLimit} title={atLimit ? (sl ? 'Mesečna meja paketa je dosežena' : "The plan's monthly allowance is used up") : undefined}
              onClick={() => navigate('/quotes/new')} className="gap-1.5"><Plus className="w-4 h-4" />{sl ? 'Nova ponudba' : 'New quote'}</Button>
            {hasPerm('customers', 'create') && <Button variant="secondary" onClick={() => navigate('/customers?new=1')} className="gap-1.5"><UserPlus className="w-4 h-4" />{sl ? 'Dodaj stranko' : 'Add customer'}</Button>}
          </div>}
        </div>

        {showSetup && <div className="max-w-[640px] mx-auto rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
          <div className="px-6 pt-5 pb-4">
            <h2 className="text-lg font-semibold text-gray-900">{sl ? 'Dobrodošli' : 'Welcome'}{profile?.first_name ? `, ${profile.first_name}` : ''}</h2>
            <p className="text-sm text-[#52525b] mt-0.5">{sl ? 'Še nekaj korakov, pa lahko stranke pripravijo prvo ponudbo v vašem konfiguratorju.' : 'A few more steps and customers can make their first quote in your configurator.'}</p>
            <div className="flex items-center gap-3 mt-4">
              <div className="flex-1 h-[3px] rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-[#101112]" style={{ width: `${(setupDone / setup.length) * 100}%` }} /></div>
              <span className="text-xs font-medium text-[#52525b] tabular-nums">{setupDone} / {setup.length}</span>
            </div>
          </div>
          <div className="border-t border-gray-200">
            {setup.map((x, i) => {
              const next = !x.done && setup.findIndex(y => !y.done) === i
              return <Link key={x.label} to={x.to} className="group flex items-center gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-200 last:border-b-0 hover:bg-[#fafafa] transition-colors">
                <span className={x.done ? 'w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center shrink-0' : 'w-5 h-5 rounded-full border-[1.5px] border-gray-300 shrink-0'}>{x.done && <Check className="w-3 h-3" strokeWidth={3} />}</span>
                <span className="flex-1 min-w-0">
                  <span className={x.done ? 'block text-sm font-medium text-[#6b6b6b] line-through' : 'block text-sm font-semibold text-gray-900'}>{x.label}</span>
                  {!x.done && <span className="block text-xs text-[#52525b] mt-0.5">{x.hint}</span>}
                </span>
                {next ? <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#101112] text-white text-sm font-medium shrink-0">{sl ? 'Nadaljujte' : 'Continue'}<ArrowRight className="w-3.5 h-3.5" /></span>
                  : <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-gray-900 shrink-0" />}
              </Link>
            })}
          </div>
        </div>}

        {canQuotes && <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-3 text-center">{mine ? (sl ? 'Poglejte vaše odprte naloge' : 'Your open tasks') : (sl ? 'Poglejte odprte naloge celotnega podjetja' : 'See the open tasks of the whole company')}</h2>
          <div className="flex justify-center mb-9 sm:mb-12"><div className="inline-flex p-[3px] rounded-[11px] bg-[#f1f1f1]">
            {([[true, sl ? 'Vaše' : 'Yours'], [false, sl ? 'Vse' : 'Everyone']] as const).map(([v, label]) => <button key={label} type="button" onClick={() => chooseMine(v)} className={`h-8 px-4 rounded-lg text-sm font-semibold transition-colors ${mine === v ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900'}`}>{label}</button>)}
          </div></div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 xl:gap-14 xl:grid-cols-2 items-stretch">
            {table('out', sl ? 'Odprte ponudbe' : 'Open offers', outgoing,
              sl ? 'Ni odprtih ponudb.' : 'No open quotes.', Send,
              sl ? 'Spremenjeno' : 'Updated', q => q.sent_at ?? q.updated_at)}
            {table('prep', sl ? 'Odprta povpraševanja' : 'Open enquiries', incoming,
              sl ? 'Ni odprtih povpraševanj.' : 'No open enquiries.', Inbox,
              sl ? 'Prejeto' : 'Received', q => q.created_at)}
          </div>
        </div>}
      </div>
    </div>
  )
}

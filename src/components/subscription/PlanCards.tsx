/**
 * The subscription on screen: the full card in the settings, and the small one that is always in the
 * sidebar. Both read the same server answer (my_subscription) and the same words (viewOf), so they
 * can never say two different things.
 */
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'
import {
  viewOf, planName, eur, dateSl, days, toneStyle, toneInk, openPlanPicker,
  type Subscription,
} from '../../lib/subscription'

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2 rounded-full bg-[#eeeff1] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(3, value * 100)}%`, backgroundColor: color }} />
    </div>
  )
}

/** the full card, in Settings → Naročnina */
export function SubscriptionCard({ sub, canChoose }: { sub: Subscription; canChoose: boolean }) {
  const v = viewOf(sub)
  const left = sub.days_left ?? 0
  const ink = toneInk[v.tone]
  const usedPct = sub.quota > 0 ? Math.min(1, sub.used / sub.quota) : 0

  // expired (a trial or a paid period): one plain card, the user's own words
  if (v.tone === 'red' && sub.status !== 'cancelled') return (
    <div id="narocnina" className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Naročnina je potekla</h2>
        <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={toneStyle('orange')}>Poteklo</span>
      </div>
      <p className="text-sm leading-6 text-[#3f3f46] mt-4">
        Vaša naročnina je potekla. Do svojih ponudb, strank in cenikov lahko še naprej nemoteno dostopate in si jih ogledujete.
        Ustvarjanje novih ponudb in objava konfiguratorja sta začasno onemogočena.
      </p>
      <p className="text-sm leading-6 text-[#3f3f46] mt-3">Za nadaljevanje uporabe vseh funkcionalnosti izberite ustrezen paket.</p>
      {v.pending && <p className="mt-4 rounded-lg border border-[#c9dafc] bg-[#f3f7ff] px-3.5 py-2.5 text-sm leading-5 text-[#1d4fb8]">{v.pending}</p>}
      {canChoose && <button type="button" onClick={openPlanPicker}
        className="mt-4 w-full h-10 rounded-full bg-[#101112] text-white text-sm font-semibold hover:bg-[#2c2d30] transition-colors">
        {sub.request ? 'Ogled prošnje' : 'Oglejte si pakete'}
      </button>}
    </div>
  )

  return (
    <div id="narocnina" className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Naročnina</h2>
        <span className="px-[7px] py-[3px] rounded-lg text-[11px] font-semibold uppercase tracking-[0.02em] whitespace-nowrap"
          style={toneStyle(v.trial ? (v.tone === 'red' ? 'red' : 'green') : v.tone)}>
          {v.trial ? (v.tone === 'red' ? 'Preizkus je potekel' : 'Brezplačni preizkus') : v.badge}
        </span>
      </div>

      {v.trial ? <>
        <p className="text-2xl font-semibold mt-3" style={{ color: v.tone === 'red' ? toneInk.red : toneInk.green }}>
          {v.tone === 'red' ? 'Preizkus je potekel' : '14 dni brezplačno'}
        </p>
        <p className="text-sm text-[#52525b] mt-1">
          {v.tone === 'red'
            ? 'Vaši podatki ostanejo shranjeni. Za nove ponudbe in objavljen konfigurator izberite paket.'
            : 'Preizkusite vse funkcionalnosti programa Fenestio.'}
        </p>
      </> : <>
        <p className="text-2xl font-semibold text-gray-900 mt-3">{planName(sub.plan)}</p>
        <p className="text-sm text-[#52525b] mt-1">
          {sub.price != null ? `${eur(Number(sub.price))} + DDV ${sub.period === 'yearly' ? 'letno' : 'mesečno'}` : 'Plačljivi paket'}
        </p>
      </>}

      <dl className="mt-5 pt-4 border-t border-gray-100 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#52525b]">Status naročnine</dt>
          <dd className="font-semibold text-gray-900 text-right">{v.badge}</dd>
        </div>
        {v.trial && <div className="flex items-center justify-between gap-4">
          <dt className="text-[#52525b]">Začetek preizkusa</dt>
          <dd className="font-semibold text-gray-900 tabular-nums">{dateSl(sub.trial_from)}</dd>
        </div>}
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#52525b]">{v.trial ? 'Preizkus se izteče' : 'Velja do'}</dt>
          <dd className="font-semibold text-gray-900 tabular-nums">{dateSl(sub.until)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#52525b]">Mesečna omejitev</dt>
          <dd className="font-semibold text-gray-900 tabular-nums">{sub.quota} ponudb</dd>
        </div>
      </dl>

      {/* the trial's countdown */}
      {v.trial && <div className="mt-5 pt-4 border-t border-gray-100">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-gray-900">Preostalo časa</span>
          <span className="text-xl font-semibold tabular-nums" style={{ color: ink }}>{left} {days(left)}</span>
        </div>
        <div className="mt-2.5"><Bar value={1 - (v.spent ?? 0)} color={ink} /></div>
        <p className="text-xs mt-2" style={{ color: v.tone === 'green' ? '#6b6b6b' : ink }}>
          {v.tone === 'red' ? `Preizkus se je iztekel ${dateSl(sub.until)}.` : `${v.headline}. Preizkus se izteče ${dateSl(sub.until)}.`}
        </p>
      </div>}

      {/* how much of the month's allowance is used */}
      <div className="mt-5 pt-4 border-t border-gray-100">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-gray-900">Ponudbe ta mesec</span>
          <span className="text-sm font-semibold tabular-nums text-gray-900">{sub.used} / {sub.quota}</span>
        </div>
        <div className="mt-2.5"><Bar value={usedPct} color={usedPct >= 1 ? toneInk.red : usedPct >= 0.8 ? toneInk.orange : '#101112'} /></div>
        <p className="text-xs text-[#6b6b6b] mt-2">
          {usedPct >= 1
            ? 'Mesečna omejitev je dosežena. Konfigurator deluje naprej, nove ponudbe se odklenejo z višjim paketom ali 1. v mesecu.'
            : `Na voljo še ${Math.max(0, sub.quota - sub.used)} ponudb do konca meseca.`}
        </p>
      </div>

      {v.pending && <p className="mt-5 rounded-lg border border-[#c9dafc] bg-[#f3f7ff] px-3.5 py-2.5 text-sm leading-5 text-[#1d4fb8]">{v.pending}</p>}

      {canChoose && <>
        <button type="button" onClick={openPlanPicker}
          className="mt-5 w-full h-10 rounded-full bg-[#101112] text-white text-sm font-semibold hover:bg-[#2c2d30] transition-colors">
          {sub.request ? 'Ogled prošnje' : v.trial && v.tone !== 'red' ? 'Izberite paket' : v.cta}
        </button>
        <p className="text-xs text-center text-[#6b6b6b] mt-2">Brez vezave in brez samodejnega plačila.</p>
      </>}
    </div>
  )
}

/** the small card in the sidebar, above the user: plan, state, the way up — always in sight */
export function SidebarPlanCard({ sub, canChoose }: { sub: Subscription; canChoose: boolean }) {
  const v = viewOf(sub)
  const left = sub.days_left ?? 0
  return (
    <div className="mx-2 mb-2 rounded-xl border border-gray-200 bg-white p-3">
      <Link to="/settings#narocnina" className="block group">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#6b6b6b]">Vaš paket</span>
          <span className="px-[6px] py-[2px] rounded-md text-[11px] font-semibold whitespace-nowrap" style={toneStyle(sub.request ? 'blue' : v.tone)}>
            {sub.request ? 'V obdelavi' : v.badge}
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-gray-900 group-hover:underline truncate">{v.trial ? 'Preizkus' : planName(sub.plan)}</span>
          {v.trial && v.tone !== 'red' && <span className="text-[11px] text-[#6b6b6b] whitespace-nowrap">14 dni brezplačno</span>}
        </div>
        {v.trial && <>
          <div className="mt-2"><Bar value={1 - (v.spent ?? 0)} color={toneInk[v.tone]} /></div>
          <p className="text-[11px] mt-1.5" style={{ color: v.tone === 'green' ? '#6b6b6b' : toneInk[v.tone] }}>
            {v.tone === 'red' ? 'Preizkus je potekel' : `Preostalo ${left} ${days(left)} preizkusa`}
          </p>
        </>}
        {sub.request && <p className="text-[11px] text-[#1d4fb8] mt-1.5">Paket {planName(sub.request.plan)} čaka na potrditev</p>}
      </Link>
      {canChoose && (
        <button type="button" onClick={openPlanPicker}
          className={cn('mt-2.5 w-full h-8 rounded-full text-xs font-semibold transition-colors',
            sub.request ? 'border border-gray-200 text-gray-900 hover:bg-[#f6f6f6]' : 'bg-[#101112] text-white hover:bg-[#2c2d30]')}>
          {sub.request ? 'Ogled prošnje' : v.cta}
        </button>
      )}
    </div>
  )
}

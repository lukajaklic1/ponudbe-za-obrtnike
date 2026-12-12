/**
 * Role and rights of one person, as the invitation and the edit window both show them:
 * Skrbnik (everything) or Uporabnik (each section: no access, view, edit).
 */
import { ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/cn'
import { SECTIONS, type Levels, type Level } from '../../lib/permissions'

export default function RightsEditor({ admin, onAdmin, levels, onLevels, disabled }: {
  admin: boolean; onAdmin: (v: boolean) => void
  levels: Levels; onLevels: (l: Levels) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-gray-900">Vloga</p>
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {([[true, 'Skrbnik', 'Dostop do vsega, tudi do uporabnikov, nastavitev in naročnine.'],
             [false, 'Uporabnik', 'Dostop samo do zavihkov, ki jih izberete spodaj.']] as [boolean, string, string][]).map(([v, label, hint]) => (
            <button key={label} type="button" disabled={disabled} onClick={() => onAdmin(v)} aria-pressed={admin === v}
              className={cn('text-left rounded-xl border px-3.5 py-3 transition-colors disabled:cursor-not-allowed',
                admin === v ? 'border-[#101112] ring-1 ring-[#101112]' : 'border-gray-200 hover:border-gray-400')}>
              <span className="text-sm font-semibold text-gray-900">{label}</span>
              <span className="block text-xs leading-5 text-[#6b6b6b] mt-0.5">{hint}</span>
            </button>
          ))}
        </div>
      </div>

      {admin ? (
        <div className="flex items-start gap-2.5 rounded-xl bg-[#f6f6f6] px-3.5 py-3">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-[#267a47]" />
          <p className="text-sm leading-5 text-[#3f3f46]">Skrbnik ima polne pravice v vseh zavihkih.</p>
        </div>
      ) : (
        <div>
          <p className="text-sm font-semibold text-gray-900">Pravice po zavihkih</p>
          <div className="mt-2 rounded-xl border border-gray-200 overflow-hidden">
            <div className="flex items-center gap-3 px-3.5 py-2 bg-gray-50 border-b border-gray-200 text-xs font-medium text-[#6b6b6b]">
              <span className="flex-1">Zavihek</span>
              <span className="w-[68px] text-center">Ogled</span>
              <span className="w-[68px] text-center">Urejanje</span>
            </div>
            <div className="divide-y divide-gray-200">
              {SECTIONS.map(s => {
                const lvl = levels[s.key]
                // editing needs seeing; switching seeing off takes editing with it
                const set = (view: boolean, edit: boolean) =>
                  onLevels({ ...levels, [s.key]: (edit ? 'edit' : view ? 'view' : 'none') as Level })
                return (
                  <div key={s.key} className="flex items-center gap-3 px-3.5 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900">{s.label}</p>
                      <p className="text-xs text-[#6b6b6b]">{s.hint}</p>
                    </div>
                    <span className="w-[68px] flex justify-center">
                      <Switch on={lvl !== 'none'} disabled={disabled} label={`${s.label}: ogled`} onChange={v => set(v, v && lvl === 'edit')} />
                    </span>
                    <span className="w-[68px] flex justify-center">
                      <Switch on={lvl === 'edit'} disabled={disabled} label={`${s.label}: urejanje`} onChange={v => set(v || lvl !== 'none', v)} />
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
          <p className="text-xs text-[#6b6b6b] mt-2">Urejanje vključuje ogled. Spremembe veljajo takoj, ko jih shranite, tudi če ima uporabnik aplikacijo odprto.</p>
        </div>
      )}
    </div>
  )
}

function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn('relative w-9 h-5 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed', on ? 'bg-[#101112]' : 'bg-[#d4d4d8]')}>
      <span className={cn('absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform', on && 'translate-x-4')} />
    </button>
  )
}

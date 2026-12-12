/**
 * Role and rights of one person, as the invitation and the edit window both show them:
 * Skrbnik (everything) or Uporabnik (each section: no access, view, edit).
 */
import { ShieldCheck } from 'lucide-react'
import { cn } from '../../lib/cn'
import { SECTIONS, LEVELS, type Levels, type Level } from '../../lib/permissions'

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
          <div className="mt-2 rounded-xl border border-gray-200 divide-y divide-gray-200">
            {SECTIONS.map(s => (
              <div key={s.key} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-3.5 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{s.label}</p>
                  <p className="text-xs text-[#6b6b6b]">{s.hint}</p>
                </div>
                <div className="inline-flex p-0.5 rounded-lg bg-[#f1f1f1] self-start sm:self-auto">
                  {LEVELS.map(l => (
                    <button key={l.key} type="button" disabled={disabled}
                      onClick={() => onLevels({ ...levels, [s.key]: l.key as Level })}
                      className={cn('h-7 px-2.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed',
                        levels[s.key] === l.key ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e] hover:text-gray-900')}>
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#6b6b6b] mt-2">Urejanje vključuje ogled. Spremembe veljajo takoj, ko jih shranite, tudi če ima uporabnik aplikacijo odprto.</p>
        </div>
      )}
    </div>
  )
}

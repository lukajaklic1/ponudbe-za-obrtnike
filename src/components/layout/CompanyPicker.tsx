import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { enterCompany, leaveCompany } from '../../lib/adminView'

interface Row { id: string; name: string }

/**
 * Which company the super admin is looking at. Typing filters the list, because once there are more than a
 * handful of customers, scrolling a plain select to find one is the slowest part of answering a support call.
 */
export default function CompanyPicker({ currentId, currentName, ownId }: { currentId?: string; currentName?: string; ownId?: string | null }) {
  const [rows, setRows] = useState<Row[]>([])
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    supabase.rpc('get_platform_companies').then(({ data }) =>
      setRows(((data as Row[]) ?? []).map(c => ({ id: c.id, name: c.name }))))
  }, [])

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? rows.filter(r => r.name.toLowerCase().includes(s)) : rows
  }, [rows, q])

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => { setOpen(o => !o); setQ('') }}
        className="w-full h-9 flex items-center gap-2 pl-2.5 pr-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-left hover:border-gray-400 transition-colors">
        <span className={`flex-1 truncate ${currentName ? 'text-gray-900' : 'text-[#9a9a9a]'}`}>
          {currentName ?? 'Izberite podjetje'}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1 rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
          <div className="relative border-b border-gray-100">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Išči …"
              className="w-full h-8 pl-8 pr-2 text-sm focus:outline-none" />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            <button type="button" onClick={() => leaveCompany()}
              className="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-[#f6f6f6] transition-colors">
              Brez podjetja
            </button>
            <div className="my-1 border-t border-gray-100" />
            {list.length === 0 && <p className="px-3 py-2 text-sm text-[#9a9a9a]">Ni zadetkov</p>}
            {list.map(r => (
              <button key={r.id} type="button" onClick={() => enterCompany(r.id)}
                className={`w-full flex items-center gap-2 text-left px-3 py-1.5 text-sm transition-colors ${
                  r.id === currentId ? 'bg-[#f1f1f1] font-semibold text-gray-900' : 'text-gray-700 hover:bg-[#f6f6f6]'}`}>
                <span className="flex-1 truncate">{r.name}</span>
                {r.id === ownId && <span className="shrink-0 inline-flex items-center px-[6px] py-[2px] rounded-md text-[11px] font-semibold bg-[#e5eeff] text-[#215bcf]">Vaše podjetje</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

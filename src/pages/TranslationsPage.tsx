import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Languages, Check, Lock } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { toast } from '../components/ui/Toast'
import { pricingFrom, type PricingSettings } from '../lib/costing'
import { can, featurePlan } from '../lib/plans'
import type { WindowSystem, WindowType, WindowOption } from '../lib/windows'
import NoAccess from '../components/ui/NoAccess'
import ProfileSection from '../components/ProfileSection'
import WindowDrawing from '../components/WindowDrawing'
import RoofWindowDrawing from '../components/RoofWindowDrawing'
import GlassIcon from '../components/GlassIcon'
import HandleIcon from '../components/HandleIcon'
import SillIcon from '../components/SillIcon'
import ShadingIcon from '../components/ShadingIcon'
import ColorSwatch from '../components/ColorSwatch'
import { parseColor } from '../lib/colors'
import { Tag, Receipt, PanelTop, Palette, Ruler } from 'lucide-react'

/**
 * Everything on a quote that the supplier typed in himself, with room for its English twin.
 * The quote itself is written in both languages when it is made, so what is filled in here is what an
 * English quote will say. Anything left empty keeps the Slovenian name — a quote is never left blank.
 */

type Row = {
  /** where the value is kept, so saving knows what to write */
  where: 'pricing' | 'system' | 'type' | 'option' | 'company'
  /** path inside the price list JSON, or the row id */
  id: string
  field: 'name_en' | 'description_en' | 'color_en' | 'vat_exempt_note_en'
  sl: string
  en: string
}
/** one thing in the price list (a glass, a handle …) with all of its texts and a small picture of it */
type Item = { key: string; pic: ReactNode; rows: Row[] }
type Group = { key: string; title: string; one: string; icon: ReactNode; items: Item[] }

const T = {
  sl: {
    title: 'Prevodi cenika', hint: 'Imena, ki jih vpišete sami, se na angleški ponudbi izpišejo tako, kot jih prevedete tukaj. Kar pustite prazno, ostane v slovenščini.',
    sl: 'Slovensko', en: 'Angleško', save: 'Shrani prevode', saved: 'Prevodi so shranjeni.', done: 'prevedeno', empty: 'Cenik je še prazen. Najprej ga nastavite v Konfiguratorju.',
    g: { systems: 'Profilni sistemi', types: 'Oblike oken', glass: 'Stekla', handles: 'Kljuke', sills: 'Police', shading: 'Senčila in komarniki', spacers: 'Distančniki', trims: 'Zaključne letvice', colors: 'Barve profilov', extras: 'Dodatki', roof: 'Strešna okna', options: 'Storitve in možnosti', company: 'Podjetje' },
    f: { name: 'Ime', desc: 'Opis', color: 'Barva', vat: 'Opomba o neobračunanem DDV' },
    one: { systems: 'Profil', types: 'Oblika', glass: 'Steklo', handles: 'Kljuka', sills: 'Polica', shading: 'Senčilo', spacers: 'Distančnik', trims: 'Letvica', colors: 'Barva', extras: 'Dodatek', roof: 'Strešno okno', options: 'Možnost', company: 'Opomba' },
    base: 'Osnovni jezik cenika je slovenščina. Vpišite angleška imena; kar pustite prazno, ostane v slovenščini.',
  },
  en: {
    title: 'Price list translations', hint: 'The names you type in yourself appear on an English quote exactly as you translate them here. Anything left empty stays in Slovenian.',
    sl: 'Slovenian', en: 'English', save: 'Save translations', saved: 'Translations saved.', done: 'translated', empty: 'The price list is still empty. Set it up in the configurator first.',
    g: { systems: 'Profile systems', types: 'Window shapes', glass: 'Glass', handles: 'Handles', sills: 'Sills', shading: 'Shading and insect screens', spacers: 'Spacers', trims: 'Finishing strips', colors: 'Profile colours', extras: 'Extras', roof: 'Roof windows', options: 'Services and options', company: 'Company' },
    f: { name: 'Name', desc: 'Description', color: 'Colour', vat: 'Note about VAT not being charged' },
    one: { systems: 'Profile', types: 'Shape', glass: 'Glass', handles: 'Handle', sills: 'Sill', shading: 'Shading', spacers: 'Spacer', trims: 'Strip', colors: 'Colour', extras: 'Extra', roof: 'Roof window', options: 'Option', company: 'Note' },
    base: 'The price list is kept in Slovenian. Type the English names; anything left empty stays in Slovenian.',
  },
}

export default function TranslationsPage() {
  const { company, profile, readOnly, loading: permLoading } = useCompany()
  const { lang } = useLanguage()
  const L = T[lang === 'en' ? 'en' : 'sl']
  const isAdmin = !!profile?.is_admin
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pricing, setPricing] = useState<PricingSettings | null>(null)
  const [systems, setSystems] = useState<WindowSystem[]>([])
  const [types, setTypes] = useState<WindowType[]>([])
  const [options, setOptions] = useState<WindowOption[]>([])
  const [vatNote, setVatNote] = useState<{ sl: string; en: string }>({ sl: '', en: '' })
  /** every edit, keyed "<where>:<id>:<field>" */
  const [edits, setEdits] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!company?.id) return
    ;(async () => {
      const [c, sy, ty, op] = await Promise.all([
        supabase.from('companies').select('window_pricing, vat_exempt_note, vat_exempt_note_en').eq('id', company.id).single(),
        supabase.from('window_systems' as never).select('*').eq('company_id', company.id).order('sort_order'),
        supabase.from('window_types' as never).select('*').eq('company_id', company.id).order('sort_order'),
        supabase.from('window_options' as never).select('*').eq('company_id', company.id).eq('is_active', true).order('sort_order'),
      ])
      const row = c.data as { window_pricing?: unknown; vat_exempt_note?: string | null; vat_exempt_note_en?: string | null } | null
      setPricing(pricingFrom(row?.window_pricing ?? null))
      setVatNote({ sl: row?.vat_exempt_note ?? '', en: row?.vat_exempt_note_en ?? '' })
      setSystems((sy.data as WindowSystem[] | null) ?? [])
      setTypes((ty.data as WindowType[] | null) ?? [])
      setOptions((op.data as WindowOption[] | null) ?? [])
      setLoading(false)
    })()
  }, [company?.id])

  const groups: Group[] = useMemo(() => {
    if (!pricing) return []
    const p = pricing as PricingSettings & { colors?: Record<string, { id: string; name: string; name_en?: string }[]>; roof?: { models?: { id: string; name: string; name_en?: string; description?: string; description_en?: string; variants?: { id: string; name: string; name_en?: string }[] }[]; flashings?: { id: string; name: string; name_en?: string }[] } }
    type X = { id: string; name: string; name_en?: string; description?: string; description_en?: string; color?: string; color_en?: string }
    const rowsOf = (where: Row['where'], id: string, x: X, withDesc = false, withColor = false): Row[] => [
      { where, id, field: 'name_en', sl: x.name, en: x.name_en ?? '' },
      ...(withDesc && x.description ? [{ where, id, field: 'description_en' as const, sl: x.description, en: x.description_en ?? '' }] : []),
      ...(withColor && x.color ? [{ where, id, field: 'color_en' as const, sl: x.color, en: x.color_en ?? '' }] : []),
    ]
    const list = <Y extends X>(xs: Y[] | null | undefined, prefix: string, pic: (x: Y) => ReactNode, withDesc = false, withColor = false): Item[] =>
      (xs ?? []).map(x => ({ key: `${prefix}.${x.id}`, pic: pic(x), rows: rowsOf('pricing', `${prefix}.${x.id}`, x, withDesc, withColor) }))
    const swatch = (look?: string) => { const s = parseColor(look); return s ? <ColorSwatch spec={s} size={36} rounded={8} /> : <Palette className="w-5 h-5 text-[#a1a1aa]" /> }
    const ico = (I: typeof Tag) => <I className="w-5 h-5 text-[#a1a1aa]" strokeWidth={1.75} />

    const colourItems: Item[] = Object.entries(p.colors ?? {}).flatMap(([m, cs]) => (cs ?? []).map(x => ({
      key: `colors.${m}.${x.id}`, pic: swatch((x as { look?: string }).look),
      rows: [{ where: 'pricing' as const, id: `colors.${m}.${x.id}`, field: 'name_en' as const, sl: x.name, en: x.name_en ?? '' }],
    })))
    const roofItems: Item[] = [
      ...(p.roof?.models ?? []).map(m => ({
        key: `roof.models.${m.id}`, pic: <RoofWindowDrawing size={40} photo />,
        rows: [
          ...rowsOf('pricing', `roof.models.${m.id}`, m as X, true),
          ...(m.variants ?? []).map(v => ({ where: 'pricing' as const, id: `roof.models.${m.id}.variants.${v.id}`, field: 'name_en' as const, sl: v.name, en: v.name_en ?? '' })),
        ],
      })),
      ...(p.roof?.flashings ?? []).map(fl => ({ key: `roof.flashings.${fl.id}`, pic: ico(PanelTop), rows: rowsOf('pricing', `roof.flashings.${fl.id}`, fl as X) })),
    ]
    const g = (key: keyof typeof L.g, icon: ReactNode, items: Item[]): Group => ({ key, title: L.g[key], one: L.one[key as keyof typeof L.one] ?? '', icon, items })
    const out: Group[] = [
      g('systems', <ProfileSection material="pvc" size={18} />, systems.map(s => ({ key: s.id, pic: s.image_url ? <img src={s.image_url} alt="" className="max-w-full max-h-full object-contain" /> : <ProfileSection material={s.material} size={40} />, rows: rowsOf('system', s.id, s as X, true) }))),
      g('types', <PanelTop className="w-4 h-4" />, types.map(ty => ({ key: ty.id, pic: <WindowDrawing template={ty.template} width={1000} height={1200} size={40} plain />, rows: rowsOf('type', ty.id, ty as X) }))),
      g('glass', <GlassIcon size={18} />, list(pricing.glass, 'glass', x => <GlassIcon layers={(x as { layers?: number }).layers ?? 2} size={40} />, true)),
      g('handles', <HandleIcon size={18} />, list(pricing.handles, 'handles', x => <HandleIcon look={x.look} lockable={x.lockable} shape={x.shape ?? 'square'} size={40} />)),
      g('sills', <SillIcon size={18} />, list(pricing.sills, 'sills', x => <SillIcon material={(x as { material?: string }).material} size={44} />, true)),
      g('shading', <ShadingIcon kind="roller" size={18} />, list(pricing.shading, 'shading', x => <ShadingIcon kind={(x as { icon?: string }).icon ?? (x.kind === 'screen' ? 'screen' : 'roller')} size={44} />, true)),
      g('spacers', <Ruler className="w-4 h-4" />, list(pricing.spacers, 'spacers', () => ico(Ruler), true, true)),
      g('trims', <Ruler className="w-4 h-4" />, list(pricing.trims, 'trims', () => ico(Ruler), true, true)),
      g('colors', <Palette className="w-4 h-4" />, colourItems),
      g('extras', <Tag className="w-4 h-4" />, list(pricing.extras, 'extras', () => ico(Tag), true)),
      g('roof', <RoofWindowDrawing size={18} />, roofItems),
      g('options', <Tag className="w-4 h-4" />, options.map(o => ({ key: o.id, pic: ico(Tag), rows: rowsOf('option', o.id, o as X, true) }))),
      g('company', <Receipt className="w-4 h-4" />, vatNote.sl ? [{ key: 'vat', pic: ico(Receipt), rows: [{ where: 'company' as const, id: 'vat', field: 'vat_exempt_note_en' as const, sl: vatNote.sl, en: vatNote.en }] }] : []),
    ]
    return out.filter(x => x.items.length > 0)
  }, [pricing, systems, types, options, vatNote, L])

  const keyOf = (r: Row) => `${r.where}:${r.id}:${r.field}`
  const valueOf = (r: Row) => edits[keyOf(r)] ?? r.en
  const rowsIn = (g: Group) => g.items.flatMap(i => i.rows)
  const total = groups.reduce((a, g) => a + rowsIn(g).length, 0)
  const filled = groups.reduce((a, g) => a + rowsIn(g).filter(r => valueOf(r).trim()).length, 0)
  const [active, setActive] = useState<string | null>(null)
  const shown = groups.find(g => g.key === active) ?? groups[0]

  async function save() {
    if (!company?.id) return
    setSaving(true)
    try {
      // the price list is one JSON blob: walk every edited path into a copy of it
      const next = JSON.parse(JSON.stringify(pricing)) as Record<string, unknown>
      let pricingTouched = false
      const bySystem: Record<string, Record<string, string>> = {}
      const byType: Record<string, Record<string, string>> = {}
      const byOption: Record<string, Record<string, string>> = {}
      let companyPatch: Record<string, string> | null = null

      for (const [k, raw] of Object.entries(edits)) {
        const v = raw.trim()
        const [where, id, field] = k.split(':')
        if (where === 'pricing') {
          const target = id.split('.').reduce<unknown>((node, step) => {
            if (node == null) return null
            if (Array.isArray(node)) return node.find(x => (x as { id?: string }).id === step) ?? null
            return (node as Record<string, unknown>)[step] ?? null
          }, next)
          if (target) { (target as Record<string, unknown>)[field] = v || undefined; pricingTouched = true }
        } else if (where === 'system') (bySystem[id] ??= {})[field] = v
        else if (where === 'type') (byType[id] ??= {})[field] = v
        else if (where === 'option') (byOption[id] ??= {})[field] = v
        else if (where === 'company') companyPatch = { vat_exempt_note_en: v }
      }

      const jobs: PromiseLike<unknown>[] = []
      if (pricingTouched || companyPatch) {
        jobs.push(supabase.from('companies').update({ ...(pricingTouched ? { window_pricing: next } : {}), ...(companyPatch ?? {}), updated_at: new Date().toISOString() } as never).eq('id', company.id))
      }
      for (const [id, patch] of Object.entries(bySystem)) jobs.push(supabase.from('window_systems' as never).update(patch as never).eq('id', id))
      for (const [id, patch] of Object.entries(byType)) jobs.push(supabase.from('window_types' as never).update(patch as never).eq('id', id))
      for (const [id, patch] of Object.entries(byOption)) jobs.push(supabase.from('window_options' as never).update(patch as never).eq('id', id))
      const res = await Promise.all(jobs)
      const bad = res.find(r => (r as { error?: { message: string } })?.error)
      if (bad) throw new Error((bad as { error: { message: string } }).error.message)
      toast.success(L.saved)
      setEdits({})
      if (pricingTouched) setPricing(pricingFrom(next))
      if (companyPatch) setVatNote(n => ({ ...n, en: companyPatch!.vat_exempt_note_en }))
      for (const [id, patch] of Object.entries(bySystem)) setSystems(xs => xs.map(x => (x.id === id ? { ...x, ...patch } : x)))
      for (const [id, patch] of Object.entries(byType)) setTypes(xs => xs.map(x => (x.id === id ? { ...x, ...patch } : x)))
      for (const [id, patch] of Object.entries(byOption)) setOptions(xs => xs.map(x => (x.id === id ? { ...x, ...patch } : x)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
    setSaving(false)
  }

  if (permLoading || loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
  if (!isAdmin) return <NoAccess />

  // English quotes are sold from Professional up: the page stays reachable and says so
  if (!can(company?.plan, 'languages')) return (
    <div className="px-4 sm:px-6 py-10">
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <div className="w-12 h-12 rounded-full bg-[#fef3cd] text-[#8a6100] flex items-center justify-center mx-auto"><Lock className="w-6 h-6" /></div>
        <h1 className="text-lg font-semibold text-gray-900 mt-5">{L.title}</h1>
        <p className="text-sm leading-6 text-[#5e5e5e] mt-2">
          Ponudbe in konfigurator v dveh jezikih so na voljo od paketa {featurePlan('languages')} naprej.
        </p>
      </div>
    </div>
  )

  return (
    <div className="px-4 sm:px-6 py-6 max-w-[1100px]">
      <div className="flex items-start gap-3 mb-1">
        <Languages className="w-5 h-5 text-[#5e5e5e] mt-1 shrink-0" strokeWidth={1.75} />
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl leading-8 font-bold tracking-[-0.02em] text-gray-900">{L.title}</h1>
          <p className="text-sm text-[#5e5e5e] mt-1">{L.base}</p>
        </div>
        {total > 0 && <span className="shrink-0 mt-1.5 text-xs font-medium text-[#6b6b6b] tabular-nums">{filled} / {total} {L.done}</span>}
      </div>

      {total === 0 ? <p className="text-sm text-[#5e5e5e] mt-6">{L.empty}</p> : <>
        <div className="mt-5 grid gap-5 md:grid-cols-[220px_minmax(0,1fr)] items-start">
          {/* the parts of the price list; on a phone a row that scrolls sideways */}
          <nav className="flex md:flex-col gap-1 overflow-x-auto [scrollbar-width:none] -mx-4 px-4 md:mx-0 md:px-0 md:sticky md:top-4">
            {groups.map(g => {
              const rs = rowsIn(g); const done = rs.filter(r => valueOf(r).trim()).length
              const on = shown?.key === g.key
              return (
                <button key={g.key} type="button" onClick={() => setActive(g.key)}
                  className={`shrink-0 flex items-center gap-2.5 px-3 h-9 rounded-lg text-sm text-left transition-colors ${on ? 'bg-[#f1f1f1] font-semibold text-gray-900' : 'text-[#3f3f46] hover:bg-[#f6f6f6]'}`}>
                  <span className="w-4 h-4 flex items-center justify-center text-gray-500 shrink-0">{g.icon}</span>
                  <span className="md:flex-1 whitespace-nowrap">{g.title}</span>
                  <span className={`text-xs tabular-nums ${done === rs.length ? 'text-[#16a34a]' : 'text-[#8a8a8a]'}`}>{done}/{rs.length}</span>
                </button>
              )
            })}
          </nav>

          {shown && <div className="space-y-3">
            {shown.items.map((it, i) => (
              <div key={it.key} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0">{it.pic}</div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#8a8a8a]">{shown.one} {i + 1}</p>
                    <p className="text-sm font-semibold text-gray-900 truncate">{it.rows[0]?.sl}</p>
                  </div>
                  {it.rows.every(r => valueOf(r).trim()) && <Check className="ml-auto w-4 h-4 text-[#16a34a] shrink-0" />}
                </div>
                <div className="mt-3 rounded-lg border border-gray-200 divide-y divide-gray-100">
                  <div className="hidden sm:grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] gap-4 px-3 py-1.5 bg-gray-50 rounded-t-lg text-xs font-medium text-[#6b6b6b]">
                    <span /><span>{L.sl}</span><span>{L.en}</span>
                  </div>
                  {it.rows.map(r => {
                    const k = keyOf(r)
                    const what = r.field === 'description_en' ? L.f.desc : r.field === 'color_en' ? L.f.color : r.field === 'vat_exempt_note_en' ? L.f.vat : L.f.name
                    return (
                      <div key={k} className="grid grid-cols-1 sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 sm:gap-4 px-3 py-2.5 sm:items-center">
                        <span className="text-xs font-medium text-[#6b6b6b]">{what}</span>
                        <span className="text-sm text-gray-900 break-words">{r.sl}</span>
                        <Input id={k} label="" placeholder={L.en} value={valueOf(r)}
                          onChange={e => setEdits(x => ({ ...x, [k]: e.target.value }))} />
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>}
        </div>
        <div className="sticky bottom-0 mt-5 py-4 bg-gradient-to-t from-white via-white to-transparent flex justify-end">
          <Button loading={saving} disabled={readOnly || !Object.keys(edits).length} onClick={save}>{L.save}</Button>
        </div>
      </>}
    </div>
  )
}

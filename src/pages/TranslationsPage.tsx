import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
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
type Group = { title: string; rows: Row[] }

const T = {
  sl: {
    title: 'Prevodi cenika', hint: 'Imena, ki jih vpišete sami, se na angleški ponudbi izpišejo tako, kot jih prevedete tukaj. Kar pustite prazno, ostane v slovenščini.',
    sl: 'Slovensko', en: 'Angleško', save: 'Shrani prevode', saved: 'Prevodi so shranjeni.', done: 'prevedeno', empty: 'Cenik je še prazen — najprej ga nastavite v Konfiguratorju.',
    g: { systems: 'Profilni sistemi', types: 'Oblike oken', glass: 'Stekla', handles: 'Kljuke', sills: 'Police', shading: 'Senčila in komarniki', spacers: 'Distančniki', trims: 'Zaključne letvice', colors: 'Barve profilov', extras: 'Dodatki', roof: 'Strešna okna', options: 'Storitve in možnosti', company: 'Podjetje' },
    f: { desc: 'opis', color: 'barva', vat: 'Opomba o neobračunanem DDV' },
  },
  en: {
    title: 'Price list translations', hint: 'The names you type in yourself appear on an English quote exactly as you translate them here. Anything left empty stays in Slovenian.',
    sl: 'Slovenian', en: 'English', save: 'Save translations', saved: 'Translations saved.', done: 'translated', empty: 'The price list is still empty — set it up in the configurator first.',
    g: { systems: 'Profile systems', types: 'Window shapes', glass: 'Glass', handles: 'Handles', sills: 'Sills', shading: 'Shading and insect screens', spacers: 'Spacers', trims: 'Finishing strips', colors: 'Profile colours', extras: 'Extras', roof: 'Roof windows', options: 'Services and options', company: 'Company' },
    f: { desc: 'description', color: 'colour', vat: 'Note about VAT not being charged' },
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
    const list = <X extends { id: string; name: string; name_en?: string; description?: string; description_en?: string; color?: string; color_en?: string }>(
      xs: X[] | null | undefined, prefix: string, withDesc = false, withColor = false,
    ): Row[] => (xs ?? []).flatMap(x => [
      { where: 'pricing' as const, id: `${prefix}.${x.id}`, field: 'name_en' as const, sl: x.name, en: x.name_en ?? '' },
      ...(withDesc && x.description ? [{ where: 'pricing' as const, id: `${prefix}.${x.id}`, field: 'description_en' as const, sl: x.description, en: x.description_en ?? '' }] : []),
      ...(withColor && x.color ? [{ where: 'pricing' as const, id: `${prefix}.${x.id}`, field: 'color_en' as const, sl: x.color, en: x.color_en ?? '' }] : []),
    ])
    const colourRows: Row[] = Object.entries(p.colors ?? {}).flatMap(([m, cs]) => (cs ?? []).map(x => ({
      where: 'pricing' as const, id: `colors.${m}.${x.id}`, field: 'name_en' as const, sl: x.name, en: x.name_en ?? '',
    })))
    const roofRows: Row[] = [
      ...(p.roof?.models ?? []).flatMap(m => [
        { where: 'pricing' as const, id: `roof.models.${m.id}`, field: 'name_en' as const, sl: m.name, en: m.name_en ?? '' },
        ...(m.description ? [{ where: 'pricing' as const, id: `roof.models.${m.id}`, field: 'description_en' as const, sl: m.description, en: m.description_en ?? '' }] : []),
        ...(m.variants ?? []).map(v => ({ where: 'pricing' as const, id: `roof.models.${m.id}.variants.${v.id}`, field: 'name_en' as const, sl: v.name, en: v.name_en ?? '' })),
      ]),
      ...(p.roof?.flashings ?? []).map(f => ({ where: 'pricing' as const, id: `roof.flashings.${f.id}`, field: 'name_en' as const, sl: f.name, en: f.name_en ?? '' })),
    ]
    const out: Group[] = [
      { title: L.g.systems, rows: systems.flatMap(s => [
        { where: 'system' as const, id: s.id, field: 'name_en' as const, sl: s.name, en: s.name_en ?? '' },
        ...(s.description ? [{ where: 'system' as const, id: s.id, field: 'description_en' as const, sl: s.description, en: s.description_en ?? '' }] : []),
      ]) },
      { title: L.g.types, rows: types.map(t => ({ where: 'type' as const, id: t.id, field: 'name_en' as const, sl: t.name, en: t.name_en ?? '' })) },
      { title: L.g.glass, rows: list(pricing.glass, 'glass', true) },
      { title: L.g.handles, rows: list(pricing.handles, 'handles') },
      { title: L.g.sills, rows: list(pricing.sills, 'sills', true) },
      { title: L.g.shading, rows: list(pricing.shading, 'shading', true) },
      { title: L.g.spacers, rows: list(pricing.spacers, 'spacers', true, true) },
      { title: L.g.trims, rows: list(pricing.trims, 'trims', true, true) },
      { title: L.g.colors, rows: colourRows },
      { title: L.g.extras, rows: list(pricing.extras, 'extras', true) },
      { title: L.g.roof, rows: roofRows },
      { title: L.g.options, rows: options.flatMap(o => [
        { where: 'option' as const, id: o.id, field: 'name_en' as const, sl: o.name, en: o.name_en ?? '' },
        ...(o.description ? [{ where: 'option' as const, id: o.id, field: 'description_en' as const, sl: o.description, en: o.description_en ?? '' }] : []),
      ]) },
      { title: L.g.company, rows: vatNote.sl ? [{ where: 'company' as const, id: 'vat', field: 'vat_exempt_note_en' as const, sl: vatNote.sl, en: vatNote.en }] : [] },
    ]
    return out.filter(g => g.rows.length > 0)
  }, [pricing, systems, types, options, vatNote, L])

  const keyOf = (r: Row) => `${r.where}:${r.id}:${r.field}`
  const valueOf = (r: Row) => edits[keyOf(r)] ?? r.en
  const total = groups.reduce((a, g) => a + g.rows.length, 0)
  const filled = groups.reduce((a, g) => a + g.rows.filter(r => valueOf(r).trim()).length, 0)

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
  if (!isAdmin) return <Navigate to="/home" replace />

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
    <div className="px-4 sm:px-6 py-6 max-w-[900px]">
      <div className="flex items-start gap-3 mb-1">
        <Languages className="w-5 h-5 text-[#5e5e5e] mt-1 shrink-0" strokeWidth={1.75} />
        <div>
          <h1 className="text-2xl leading-8 font-bold tracking-[-0.02em] text-gray-900">{L.title}</h1>
          <p className="text-sm text-[#5e5e5e] mt-1">{L.hint}</p>
        </div>
      </div>
      {total > 0 && <p className="text-xs font-medium text-[#6b6b6b] mb-5 ml-8 tabular-nums">{filled} / {total} {L.done}</p>}

      {total === 0 ? <p className="text-sm text-[#5e5e5e] mt-6">{L.empty}</p> : <>
        <div className="space-y-4">
          {groups.map(g => (
            <div key={g.title} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-3.5 border-b border-gray-200">
                <h2 className="text-base font-semibold text-gray-900">{g.title}</h2>
                <span className="ml-auto text-xs font-medium text-[#6b6b6b] tabular-nums">{g.rows.filter(r => valueOf(r).trim()).length} / {g.rows.length}</span>
              </div>
              <div className="divide-y divide-gray-100">
                {g.rows.map(r => {
                  const k = keyOf(r)
                  const extra = r.field === 'description_en' ? L.f.desc : r.field === 'color_en' ? L.f.color : ''
                  return (
                    <div key={k} className="px-5 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5 items-center">
                      <div className="min-w-0">
                        <div className="text-sm text-gray-900 break-words">{r.sl}</div>
                        {extra && <div className="text-xs text-[#6b6b6b] mt-0.5">{extra}</div>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input id={k} label="" placeholder={L.en} value={valueOf(r)}
                          onChange={e => setEdits(x => ({ ...x, [k]: e.target.value }))} />
                        {valueOf(r).trim() && <Check className="w-4 h-4 text-[#16a34a] shrink-0" />}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="sticky bottom-0 mt-5 py-4 bg-gradient-to-t from-white via-white to-transparent flex justify-end">
          <Button loading={saving} disabled={readOnly || !Object.keys(edits).length} onClick={save}>{L.save}</Button>
        </div>
      </>}
    </div>
  )
}

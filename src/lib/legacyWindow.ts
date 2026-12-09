import type { ConfigData, ConfigItem } from '../pages/ConfiguratorPage'
import { SHADE_PRESETS, shadeColorsOf } from './shadeColors'
import { isService, type WindowOption } from './windows'
import { nameIn, colorIn, type Lang } from './i18nNames'

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase()
/** an insect screen built into the shutter box is stored as "Rolo komarnik (vgrajen)": its name in the price list is without the note */
export const screenName = (s?: string | null) => (s ?? '').replace(/\s*\((vgrajen|built in)\)\s*$/i, '')

/**
 * A window line that came in through the customer's configurator (an enquiry) is stored with the frozen choices
 * (names), not as a window position of the quote editor. This turns it into a real window position: the choices are
 * matched back to the price list, so "Uredi okno" opens the configurator with exactly this window.
 * Returns null when it is not such a line. A choice that is no longer in the price list (renamed glass, colour
 * dropped) does not stop the window from becoming a position: the frozen names still describe it, and only the
 * editor falls back to the standard choice there.
 */
export function windowFromConfigurator(l: { config: Record<string, unknown> | null; name: string; room: string; quantity: number | null }, cfg: ConfigData, _sl: boolean, newKey: () => string, newUid: () => string): Record<string, unknown> | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = l.config as Record<string, any> | null
  // a line the configurator wrote: the frozen choices, with no `kind` of its own.
  // a window is either built from sashes (spec), picked from the price list (type_id) or a roof window (roof)
  if (!c || c.kind) return null
  if (!(c.spec || c.type_id || c.roof)) return null
  if (!c.roof && !c.system_id) return null
  const b = cfg.builder
  const idOf = (list: { id: string; name: string }[] | null | undefined, name?: string | null): string | null => {
    const n = norm(name)
    if (!n) return null
    return (list ?? []).find(x => norm(x.name) === n)?.id ?? null
  }
  // the colour of the shading is frozen as a name too ("enaka kot okvir" = same as the frame = no choice)
  const shadeColorId = (name?: string | null): string | null => {
    const n = norm(name)
    if (!n || n === 'enaka kot okvir' || n === 'same as the frame') return null
    const hit = (xs: { id: string; name: string; name_en?: string }[]) => xs.find(x => norm(x.name) === n || norm(x.name_en) === n)?.id
    return hit(shadeColorsOf(b?.shade_colors)) ?? hit(SHADE_PRESETS) ?? null
  }
  const material = c.material as string | undefined
  const colorList = (material && b?.colors?.[material]) || []
  const colors = c.colors ? { out: idOf(colorList, c.colors.out), in: idOf(colorList, c.colors.in) } : null
  const shades = (b?.shading ?? []).filter(x => x.kind === 'shade'), screens = (b?.shading ?? []).filter(x => x.kind === 'screen')
  const spec = (c.spec ?? null) as ConfigItem['spec']
  // sashes set by hand keep their widths (the spec carries them as weights)
  const weights = spec && !/sliding|wall/.test(String(spec.kind ?? '')) ? (spec.main ?? []).map(f => (f as { weight?: number }).weight) : []
  const sashWidths = weights.length && weights.every(w => typeof w === 'number' && w > 0) ? weights as number[] : null
  const item: ConfigItem = {
    key: newKey(), type_id: c.type_id ?? '', system_id: c.system_id ?? '', width: c.width ?? null, height: c.height ?? null,
    hinge: c.hinge ?? 'left', quantity: Number(l.quantity ?? 1), label: l.room ?? '', option_ids: Array.isArray(c.option_ids) ? c.option_ids : [],
    spec, colors, sashWidths,
    glass: c.glass?.name ? idOf(b?.glass, c.glass.name) : null,
    handle: c.handle?.name ? idOf(b?.handles, c.handle.name) : null,
    sills: c.sills ? { in: idOf(b?.sills, c.sills.in), out: idOf(b?.sills, c.sills.out) } : null,
    shading: c.shading ? { shade: idOf(shades, c.shading.shade), screen: idOf(screens, screenName(c.shading.screen)), color: shadeColorId(c.shading.color),
      strap: c.shading.strap === 'left' || c.shading.strap === 'right' ? c.shading.strap : null,
      box: c.shading.box === 'bevel' || c.shading.box === 'square' ? c.shading.box : null } : null,
    vent: !!c.vent,
    roof: c.roof ?? null,
  }
  // The enquiry froze every choice as a Slovenian name. Each one was just matched back to the price list, so for
  // English we can print the item's English name and fall back to the frozen one where the supplier gave none.
  const sys = (cfg.systems ?? []).find(x => x.id === item.system_id)
  const typ = (cfg.types ?? []).find(x => x.id === item.type_id)
  const byId = <T extends { id: string; name: string }>(list: T[] | null | undefined, id: string | null | undefined) => (id ? (list ?? []).find(x => x.id === id) : undefined)
  /** the English name of a matched item, or the Slovenian one the enquiry froze */
  const en = (hit: { name: string; name_en?: string | null } | undefined, frozen: unknown, lng: Lang) => (hit ? nameIn(hit, lng) : frozen ? String(frozen) : '')
  const glassHit = byId(b?.glass, item.glass), handleHit = byId(b?.handles, item.handle)
  const sillInHit = byId(b?.sills, item.sills?.in ?? null), sillOutHit = byId(b?.sills, item.sills?.out ?? null)
  const shadeHit = byId(shades, item.shading?.shade ?? null), screenHit = byId(screens, item.shading?.screen ?? null)
  const colOutHit = byId(colorList, colors?.out ?? null), colInHit = byId(colorList, colors?.in ?? null)

  const build = (lng: Lang): [string, string][] => {
    const sl = lng === 'sl'
    const rows: [string, string][] = []
    const add = (k: string, v: unknown) => { if (v) rows.push([k, String(v)]) }
    add(sl ? 'Profilni sistem' : 'Profile', en(sys, c.system_name, lng))
    if (c.width && c.height) add(sl ? 'Mere' : 'Size', `${c.width} × ${c.height} mm`)
    if (c.colors?.out || c.colors?.in) add(sl ? 'Barva' : 'Colour', `${sl ? 'Zunaj' : 'Outside'}: ${en(colOutHit, c.colors.out, lng) || '—'} · ${sl ? 'Znotraj' : 'Inside'}: ${en(colInHit, c.colors.in, lng) || '—'}`)
    if (c.glass?.name) { const g = en(glassHit, c.glass.name, lng); add(sl ? 'Steklo' : 'Glass', c.glass.ug != null ? `${g}, Ug ${Number(c.glass.ug).toFixed(1).replace('.', sl ? ',' : '.')} W/m²K` : g) }
    add(sl ? 'Kljuka' : 'Handle', en(handleHit, c.handle?.name, lng))
    // the colour of the spacer: stored with the enquiry since 20261206000002, before that found by its name (when only one has it)
    if (c.spacer) {
      const same = (b?.spacers ?? []).filter(x => norm(x.name) === norm(c.spacer))
      const one = same.length === 1 ? same[0] : undefined
      const col = one ? colorIn(one, lng) : (c.spacer_color ?? null)
      add(sl ? 'Distančnik med stekli' : 'Glass spacer', col ? `${en(one, c.spacer, lng)}, ${sl ? 'barva' : 'colour'} ${col}` : en(one, c.spacer, lng))
    }
    add(sl ? 'Zaključna letvica' : 'Finishing strip', c.trim)
    add(sl ? 'Notranja polica' : 'Inside sill', en(sillInHit, c.sills?.in, lng))
    add(sl ? 'Zunanja polica' : 'Outside sill', en(sillOutHit, c.sills?.out, lng))
    add(sl ? 'Senčilo' : 'Shading', en(shadeHit, c.shading?.shade, lng))
    if (c.shading?.strap) add(sl ? 'Stran traku' : 'Side of the strap',
      c.shading.strap === 'left' ? (sl ? 'Trak na levi' : 'Strap on the left') : (sl ? 'Trak na desni' : 'Strap on the right'))
    if (c.shading?.box === 'bevel') add(sl ? 'Oblika omarice' : 'Shape of the box', sl ? 'Prisekana' : 'Bevelled')
    if (c.vent) add(sl ? 'Mikroprezračevanje' : 'Micro-ventilation', sl ? 'Da' : 'Yes')
    add(sl ? 'Komarnik' : 'Insect screen', en(screenHit, c.shading?.screen, lng))
    add(sl ? 'Oznaka' : 'Label', l.room)
    return rows
  }
  // the title the server wrote is "<shape> <w> × <h> mm"; in English the shape comes from the price list
  const size = c.width && c.height ? `${c.width} × ${c.height} mm` : ''
  const titleEn = typ && nameIn(typ, 'en') && size ? `${nameIn(typ, 'en')} ${size}` : l.name
  return { kind: 'window', uid: newUid(), item, title: l.name, rows: build('sl'), title_en: titleEn, rows_en: build('en'), template: c.template ?? null }
}

/** a service of an enquiry is written as a plain line; this matches it back to the price list, so the quote
 *  shows it as a chosen service again (ticked, and recounted when the windows change) */
export function serviceFromConfigurator(l: { config: Record<string, unknown> | null; name: string }, options: WindowOption[]): WindowOption | null {
  if (l.config) return null
  const n = norm(l.name)
  if (!n) return null
  return options.find(o => isService(o) && norm(o.name) === n) ?? null
}

/** work that comes with the installation on its own (sills, shading, insect screens): never ticked by hand */
export const isAutoService = (o: WindowOption) => !!o.per_item && o.per_item !== 'window' && o.per_item !== 'roof'

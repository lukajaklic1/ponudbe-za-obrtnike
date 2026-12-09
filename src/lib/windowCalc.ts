// The open calculation of a window in a quote: every cost line, the margin and how the sale price comes out.
// It uses the supplier's own price list (purchase prices and margins), the same costing as the configurator,
// so the figures here add up to the price on the quote line.
import { costWindow, specToLayout, colorPctOf, pricingFrom, roofUnitPrice, shadingOf, shadeBoxH, sillCost, adapterSale, CALC_LABELS, type CutLine, type PricingSettings } from './costing'
import { shadeColorsOf, shadeColorOf, shadeColorName, type ShadeColor } from './shadeColors'
import type { ConfigItem } from '../pages/ConfiguratorPage'
import { nameIn, descIn } from './i18nNames'

/** the profile as stored in the price list (purchase prices per metre, visible widths, lowest price) */
export interface RawSystem {
  id: string; name: string; material: string
  frame_m?: number | null; sash_m?: number | null; mullion_m?: number | null; bead_m?: number | null
  frame_w?: number | null; sash_w?: number | null; mullion_w?: number | null
  overlap_mm?: number | null
  min_price?: number | null
}

export interface WindowCalc {
  kind: 'window' | 'roof'
  /** how the sizes come about (visible profile widths, openings, sashes, panes); none for a roof window */
  dims?: { label: string; how: string }[]
  /** the cost lines: profile, glass, hardware, handles, sills, shading, extras, labour (purchase prices); a roof window: model, variant, flashing */
  lines: CutLine[]
  /** purchase value of material and labour, and together */
  material: number; labour: number; cost: number
  materialMarginPct: number; labourMarginPct: number
  /** margin in money: sale price of the window with everything minus the purchase value */
  margin: number
  /** sale price per piece: the window alone and the additions on top of it (better glass, sills, shading …) */
  windowAlone: number; additions: number; unitPrice: number
  /** the profile's lowest price: set when it is higher than the calculated price of the window alone */
  minPrice: number; minApplied: boolean; calculatedAlone: number
  colorPct: number
  system: string
}

const r2 = (n: number) => Math.round(n * 100) / 100

const LABELS_EN: Record<string, string> = {
  frame: 'Frame', mullion: 'Mullion / transom', sash: 'Sashes', bead: 'Glazing beads', glass: 'Glass', handle: 'Handles', labour: 'Labour',
  sill_inner: 'Inside sill', sill_outer: 'Outside sill', shade_shade: 'Shading', shade_screen: 'Insect screen',
  vent: 'Micro-ventilation', shade_box: 'Bevelled shutter box', spacer: 'Spacer', trim: 'Finishing strip',
  paneEdge: 'pane edges', windowPerimeter: 'window perimeter',
  // the words inside the explanation of a line
  waste: 'waste', colourPrice: 'price with the colour surcharge', rebate: 'the pane reaches ${reb} mm into the rebate on every side',
  glassMin: 'smallest billed pane', perSash: 'sash perimeter', perHandle: 'one handle per opening sash',
  sillWidth: 'window width', shadeMin: 'the lowest price applies', asCost: 'as cost',
  perSashShort: 'per opening sash', glassArea: 'glass area', perWindow: 'per window',
  perTiltSash: 'on every sash that tilts', windowArea: 'of window area', bevelNote: 'surcharge instead of a square box',
  overlapNote: 'the sash is ${ov} mm bigger than the clear opening on every side',
  frameAndBars: 'frame and bars', sashProfile: 'sash profile', perField: 'fixed field', perBar: 'transom / mullion',
}

/** one window (built from sashes): the same numbers as the configurator's price, with the purchase prices opened up */
export function calcWindowItem(item: ConfigItem, rawPricing: unknown, systems: RawSystem[], lang: 'sl' | 'en' = 'sl'): WindowCalc | null {
  const pr: PricingSettings = pricingFrom(rawPricing)
  if (item.roof) return calcRoofItem(item, rawPricing, lang)
  if (!item.spec || !item.width || !item.height) return null
  const sy = systems.find(s => s.id === item.system_id)
  if (!sy) return null
  const prof = {
    frame_m: Number(sy.frame_m ?? 0), sash_m: Number(sy.sash_m ?? 0), mullion_m: Number(sy.mullion_m ?? 0), bead_m: Number(sy.bead_m ?? 0),
    frame_w: sy.frame_w ?? undefined, sash_w: sy.sash_w ?? undefined, mullion_w: sy.mullion_w ?? undefined, overlap_mm: sy.overlap_mm ?? undefined,
  }
  const colors = (pr as unknown as { colors?: Record<string, import('./costing').ProfileColor[]> }).colors
  const colorPct = colorPctOf(colors?.[sy.material], item.colors?.out, item.colors?.in)
  const layout = specToLayout(item.spec)
  const labels = lang === 'en' ? { ...CALC_LABELS.en, ...LABELS_EN } : CALC_LABELS.sl
  const all = costWindow(layout, item.width, item.height, prof, pr, { colorPct, glassId: item.glass, handleId: item.handle, spacerId: item.spacer, trimId: item.trim === undefined ? pr.trims?.[0]?.id ?? null : item.trim, sillIn: item.sills?.in, sillOut: item.sills?.out, sillInDepth: item.sills?.inDepth, sillOutDepth: item.sills?.outDepth, shadeId: item.shading?.shade, screenId: item.shading?.screen, shadeBox: item.shading?.box ?? null, vent: !!item.vent, labels, lang })
  // the window alone: standard glass and handle, nothing on top (the lowest price of the profile is for this)
  const alone = costWindow(layout, item.width, item.height, prof, pr, { colorPct, glassId: pr.glass?.[0]?.id ?? item.glass, handleId: pr.handles?.[0]?.id ?? item.handle, labels, lang })
  const minPrice = Number(sy.min_price ?? 0)
  const windowAlone = Math.max(minPrice, alone.price)
  const additions = all.price - alone.price
  const unitPrice = r2(windowAlone + additions)
  const mm = pr.margin_pct ?? 0, lm = pr.labour_margin_pct ?? mm
  return {
    kind: 'window', dims: all.dims, lines: all.lines, material: all.material, labour: all.labour, cost: all.cost,
    materialMarginPct: mm, labourMarginPct: lm,
    margin: r2(unitPrice - all.cost),
    windowAlone: r2(windowAlone), additions: r2(additions), unitPrice,
    minPrice, minApplied: minPrice > alone.price, calculatedAlone: r2(alone.price),
    colorPct, system: nameIn(sy, lang),
  }
}

/** a roof window: a catalogue price of the model's size, the variant's surcharge and the flashing (sale prices, no margin) */
function calcRoofItem(item: ConfigItem, rawPricing: unknown, lang: 'sl' | 'en' = 'sl'): WindowCalc | null {
  const cat = (rawPricing as { roof?: { models: any[]; flashings: any[] } } | null)?.roof
  if (!cat || !item.roof) return null
  const m = cat.models.find(x => x.id === item.roof!.model)
  const sz = m?.sizes?.find((x: any) => x.id === item.roof!.size)
  if (!sz) return null
  const fl = cat.flashings.find(x => x.id === item.roof!.flashing)
  const v = m?.variants?.find((x: any) => x.id === item.roof!.variant)
  const size = Number(sz.price), pct = Number(v?.pct ?? 0), flash = Number(fl?.price ?? 0)
  const lines: CutLine[] = [{ key: 'size', label: [m?.brand, nameIn(m, lang), sz.label ?? ''].filter(Boolean).join(' '), qty: 1, unit: 'kos', price: r2(size), total: r2(size) }]
  if (pct) lines.push({ key: 'variant', label: `${nameIn(v, lang) || 'Variant'} (+${pct} %)`, qty: 1, unit: 'kos', price: r2(size * pct / 100), total: r2(size * pct / 100) })
  if (flash) lines.push({ key: 'flashing', label: nameIn(fl, lang) || 'Flashing', qty: 1, unit: 'kos', price: r2(flash), total: r2(flash) })
  const unitPrice = roofUnitPrice(size, pct, flash)
  return {
    kind: 'roof', lines, material: unitPrice, labour: 0, cost: unitPrice, materialMarginPct: 0, labourMarginPct: 0, margin: 0,
    windowAlone: unitPrice, additions: 0, unitPrice, minPrice: 0, minApplied: false, calculatedAlone: unitPrice, colorPct: 0, system: [m?.brand, nameIn(m, lang)].filter(Boolean).join(' '),
  }
}

/** What the drawing of a quote line shows of the shading: its kind and the shutter box in the opening. */
export function drawingExtrasOf(item: ConfigItem, rawPricing: unknown) {
  const sh = shadingOf(pricingFrom(rawPricing), 'shade', item.shading?.shade)
  // the extras have pictures of their own: the window shows only the taller profile where the shutter box goes
  return { boxMm: shadeBoxH(sh), boxOnly: true, boxBevel: item.shading?.box === 'bevel' }
}

/**
 * The sills, shading and insect screen of a window as sub-positions of their own, each priced by what it adds
 * (the same split the customer's configurator makes). Used for windows that came in from the public configurator,
 * where they are stored as one line, so the quote and its PDF show them with their pictures like any other window.
 */
export function subsOfItem(item: ConfigItem, rawPricing: unknown, systems: RawSystem[], lang: 'sl' | 'en' = 'sl') {
  if (!item.spec || item.roof || !item.width || !item.height) return []
  const pr: PricingSettings = pricingFrom(rawPricing)
  const sl = lang === 'sl'
  const T = sl
    ? { kind: 'Vrsta', len: 'Dolžina', depth: 'Širina', size: 'Mere', desc: 'Opis', sIn: 'Notranja polica', sOut: 'Zunanja polica', shade: 'Senčilo', screen: 'Komarnik', color: 'Barva senčila in omarice' }
    : { kind: 'Type', len: 'Length', depth: 'Width', size: 'Size', desc: 'Description', sIn: 'Inside sill', sOut: 'Outside sill', shade: 'Shading', screen: 'Insect screen', color: 'Colour of the shading and its box' }
  const pick = { sIn: null as string | null | undefined, sOut: null as string | null | undefined, shade: null as string | null | undefined, screen: null as string | null | undefined }
  const calcAt = () => calcWindowItem({ ...item, sills: { ...item.sills, in: pick.sIn, out: pick.sOut }, shading: { ...item.shading, shade: pick.shade, screen: pick.screen } }, rawPricing, systems, lang)
  const at = () => calcAt()?.unitPrice ?? null
  const first = at()
  if (first == null) return []
  let prev: number = first
  const size = `${item.width} × ${item.height} mm`
  const sillRows = (side: 'inner' | 'outer'): [string, string][] => {
    const s = (pr.sills ?? []).find(x => x.id === (side === 'inner' ? item.sills?.in : item.sills?.out))
    if (!s) return [[T.len, `${item.width} mm`]]
    const sc = sillCost(pr, s, item.width ?? 0, side === 'inner' ? item.sills?.inDepth : item.sills?.outDepth)
    return [[T.len, `${sc.len} mm`], ...(sc.depth ? [[T.depth, `${sc.depth} mm`] as [string, string]] : [])]
  }
  const colors = shadeColorsOf((pr as { shade_colors?: ShadeColor[] }).shade_colors)
  const shadeCol = shadeColorOf(colors, item.shading?.color)
  type Found = { name: string; name_en?: string; description?: string; description_en?: string; image_url?: string | null; material?: string; icon?: string }
  const steps: [keyof typeof pick, string | null | undefined, string, string, Found | undefined, [string, string][]][] = [
    ['sIn', item.sills?.in, 'P1', T.sIn, (pr.sills ?? []).find(x => x.id === item.sills?.in), sillRows('inner')],
    ['sOut', item.sills?.out, 'P2', T.sOut, (pr.sills ?? []).find(x => x.id === item.sills?.out), sillRows('outer')],
    ['shade', item.shading?.shade, 'S', T.shade, (pr.shading ?? []).find(x => x.id === item.shading?.shade), [[T.size, size], [T.color, shadeColorName(shadeCol, lang)]]],
    ['screen', item.shading?.screen, 'K', T.screen, (pr.shading ?? []).find(x => x.id === item.shading?.screen), [[T.size, size]]],
  ]
  const subs: { code: string; title: string; rows: [string, string][]; unitPrice: number; image_url: string | null; sill: string | null; shade: string | null; color: string | null }[] = []
  for (const [k, id, code, kind, o, rows] of steps) {
    if (!id) continue
    pick[k] = id
    const p: number = at() ?? prev
    const isSill = k === 'sIn' || k === 'sOut'
    // the taller profile under the shutter box is part of the window: its price stays with the window, not the shading
    const keep = k === 'shade' ? adapterSale(calcAt(), pr) : 0
    subs.push({
      code, title: o ? nameIn(o, lang) : kind, rows: [[T.kind, kind], ...rows, ...(descIn(o, lang) ? [[T.desc, descIn(o, lang)] as [string, string]] : [])],
      unitPrice: Math.round((p - prev - keep) * 100) / 100,
      image_url: o?.image_url ?? null, sill: isSill ? o?.material ?? null : null, shade: isSill ? null : o?.icon ?? (k === 'screen' ? 'screen_fixed' : 'roller'),
      color: k === 'shade' ? shadeCol.hex : null,
    })
    prev = p
  }
  return subs
}

// Demo data for the public configurator demo (vitrea d.o.o.). It is a made-up company:
// the price list is the app's sample list with the margin folded into the prices, the same
// way the live configurator receives it. Nothing here is read from or written to the database.
import type { ConfigData } from '../pages/ConfiguratorPage'
import {
  DEFAULT_OFFER, DEFAULT_PRICING, SAMPLE_PROFILE_PRICES, sampleColors, sampleGlass, sampleHandles,
  sampleSills, sampleShading, sampleRoofCatalog,
} from './costing'

const MARGIN_PCT = 45
const mf = 1 + MARGIN_PCT / 100
const r2 = (n: number) => Math.round(n * 100) / 100
const scaleObj = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(Number(v) * mf)]))

const COMPANY_ID = 'vitrea-demo'

function system(id: string, name: string, material: 'pvc' | 'alu' | 'wood', description: string, sort: number, minPrice: number, frame: [number, number, number]): any {
  const p = SAMPLE_PROFILE_PRICES[material]
  return {
    id, company_id: COMPANY_ID, name, material, description, sort_order: sort, is_active: true,
    price_per_m2: 0, min_price: minPrice, image_url: null, applies_to: null,
    frame_w: frame[0], sash_w: frame[1], mullion_w: frame[2],
    frame_m: r2(p.frame_m * mf), sash_m: r2(p.sash_m * mf), mullion_m: r2(p.mullion_m * mf), bead_m: r2(p.bead_m * mf),
  }
}

export function vitreaDemoData(): ConfigData {
  const pricing = {
    ...DEFAULT_PRICING,
    hw: scaleObj(DEFAULT_PRICING.hw as any),
    hw_m: DEFAULT_PRICING.hw_m,
    glass_m2: r2(DEFAULT_PRICING.glass_m2 * mf),
    vent_sash: r2(4 * mf),
    labour_window: r2(DEFAULT_PRICING.labour_window * mf),
    labour_sash: r2(DEFAULT_PRICING.labour_sash * mf),
    labour_field: r2((DEFAULT_PRICING.labour_field ?? 12) * mf),
    labour_bar: r2((DEFAULT_PRICING.labour_bar ?? 8) * mf),
    margin_pct: 0,
    labour_margin_pct: 0,
    offer: DEFAULT_OFFER,
  } as any

  const shading = sampleShading().map((x: any) => ({
    ...x, cost: r2(Number(x.cost ?? 0) * mf), fixed: r2(Number(x.fixed ?? 0) * mf), per_w: r2(Number(x.per_w ?? 0) * mf), per_h: r2(Number(x.per_h ?? 0) * mf),
    min: r2(Number(x.min ?? 0)), box_bevel_cost: r2(Number(x.box_bevel_cost ?? 0) * mf), adapter_m: r2(Number(x.adapter_m ?? 0) * mf),
    integrated: x.integrated ? Object.fromEntries(Object.entries(x.integrated).map(([k, v]) => [k, r2(Number(v ?? 0) * mf)])) : undefined,
  }))

  const services = [
    { id: 'vit-opt-1', group_key: 'installation', name: 'Klasična montaža', description: 'Montaža z obdelavo špalet.', pricing: 'perimeter', price: 6, price_piece: 20, per_item: 'window' },
    { id: 'vit-opt-2', group_key: 'installation', name: 'RAL montaža', description: 'Montaža s trakovi po RAL.', pricing: 'perimeter', price: 12, price_piece: 25, per_item: 'window' },
    { id: 'vit-opt-3', group_key: 'removal', name: 'Demontaža starih oken', description: 'Odstranitev obstoječih oken.', pricing: 'perimeter', price: 3, price_piece: 10, per_item: 'window' },
    { id: 'vit-opt-4', group_key: 'transport', name: 'Prevoz in odvoz odpadka', description: 'Prevoz do kupca in odvoz starih oken.', pricing: 'flat', price: 60, price_piece: 0, per_item: 'window' },
  ].map(s => ({ ...s, company_id: COMPANY_ID, is_default: false, sort_order: 0, is_active: true }))

  return {
    company: {
      name: 'Vitrea d.o.o.', logo_url: '/demo/vitrea-logo.svg', email: 'info@vitrea.si', phone: '041 555 XXX', currency: 'EUR', accent: '#266df0',
      intro: null,
      show_prices: true, vat_rate: 22, area: null, price_mode: 'live', end_mode: 'pdf', logo_size: 'm', theme: null,
    },
    systems: [
      system('vit-pvc-82', 'PVC 82 mm Comfort', 'pvc', '7 komor, srednje tesnilo, troslojno steklo. Uw do 0,78 W/m²K.', 1, 190, [70, 78, 86]),
      system('vit-pvc-76', 'PVC 76 mm Classic', 'pvc', '6 komor, 2 tesnili, jekleno ojačanje. Ugodna izbira za prenove.', 2, 150, [70, 78, 86]),
      system('vit-alu-70', 'ALU 70 mm', 'alu', 'Aluminijast profil s termičnim prekinitvijo.', 3, 320, [62, 72, 80]),
      system('vit-wood-78', 'Les 78 mm', 'wood', 'Lepljen les, troslojno steklo.', 4, 300, [78, 78, 90]),
    ] as any,
    types: [] as any,
    prices: [] as any,
    combos: [] as any,
    options: services as any,
    builder: {
      offer: DEFAULT_OFFER,
      pricing,
      roof: sampleRoofCatalog(),
      colors: { pvc: sampleColors(), alu: sampleColors(), wood: sampleColors() } as any,
      glass: sampleGlass().map((g: any) => ({ ...g, cost_m2: r2(Number(g.cost_m2 ?? 0) * mf) })) as any,
      handles: sampleHandles().map((h: any) => ({ ...h, cost: r2(Number(h.cost ?? 0) * mf) })) as any,
      sills: sampleSills().map((x: any) => ({ ...x, cost_m: r2(Number(x.cost_m ?? 0) * mf) })) as any,
      shading: shading as any,
      shade_colors: [] as any,
    },
  } as unknown as ConfigData
}

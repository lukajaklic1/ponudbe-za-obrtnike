import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Select from '../components/ui/Select'
import { Navigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Calculator, Plus, Trash2, Check, Upload, ChevronDown, Pipette, ImagePlus, AlertTriangle, Pencil } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { toast } from '../components/ui/Toast'
import Button from '../components/ui/Button'
import NumberInput from '../components/ui/NumberInput'
import Checkbox from '../components/ui/Checkbox'
import { PageHeader } from '../components/ui/PageHeader'
import ProfileSection from '../components/ProfileSection'
import { costWindow, layoutFor, pricingFrom, makeSpec, makeSlidingSpec, allCombos, comboKey, bandKeysFor, BAND_SHAPE, allVariants, allowedVariants, offerKey, type BuilderKind, allowedCombos, makeWallSpec, applyVariant, SAMPLE_PROFILE_PRICES, type PricingSettings, type ProfilePrices, type Offer, type WindowSpec, type BandKey } from '../lib/costing'
import SpecDrawing from '../components/SpecDrawing'
import RoofWindowDrawing from '../components/RoofWindowDrawing'
import { sampleRoofCatalog, newRoofId, sampleColors, sampleGlass, sampleHandles, sampleSills, sampleSpacers, sampleTrims, STANDARD_SILLS, newSillId, sampleShading, STANDARD_SHADING, HANDLE_COLORS, type RoofCatalog, type RoofOpening, type ProfileColor, type GlassType, type HandleType, type SillType, type ShadingType, type SpacerType, type TrimType } from '../lib/costing'
import GlassIcon from '../components/GlassIcon'
import HandleIcon from '../components/HandleIcon'
import SillIcon, { SILL_MATERIALS, sillMaterialOf } from '../components/SillIcon'
import ShadingIcon, { SHADING_ICONS } from '../components/ShadingIcon'
/** option groups that have their own step in the price list (not the generic name + price rows) */
const OWN_STEP_GROUPS = ['color', 'glass', 'handle', 'sill', 'shading', 'installation', 'removal', 'finishing', 'transport']
import { cn } from '../lib/cn'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import ColorSwatch from '../components/ColorSwatch'
import { WINDOW_COLORS, parseColor, encodeColor } from '../lib/colors'
import { ralHex, ralName, ralCode, ralNearest } from '../lib/ral'
import { SHADE_PRESETS, DEFAULT_SHADE_COLORS, shadeColorName, type ShadeColor } from '../lib/shadeColors'
import BoxArt from '../components/BoxArt'
import {
  TEMPLATES, MATERIALS, STARTER, WL, isDoor, isOnRequest,
  type WindowSystem, type WindowType, type WindowOption, type WindowTemplate, type WindowMaterial,
  type OptionGroup, type OptionPricing,
} from '../lib/windows'

// Guided price list: one page, top to bottom. Shapes → materials (price per m²) → colours,
// glass, handles, sills & shading → services. Saving builds window_prices for every
// material × shape automatically, so nobody has to fill in tables.

interface ShapeRow { id?: string; template: WindowTemplate; on: boolean; name: string; surcharge: number | null; min_width: number; max_width: number; min_height: number; max_height: number }
/** one profile system (window_systems row); a material can have several */
interface ProfileRow {
  key: string; id?: string; material: WindowMaterial; name: string; description: string; min: number | null; image_url: string | null
  /** per-metre prices + visible widths in mm */
  frame_m: number | null; sash_m: number | null; mullion_m: number | null; bead_m: number | null
  frame_w: number; sash_w: number; mullion_w: number
  /** how far the sash covers the frame opening on each side (mm) */
  overlap_mm: number
  /** product groups the profile is used for; null = all */
  applies_to: string[] | null
}
const toPrices = (p: ProfileRow): ProfilePrices => ({ frame_m: p.frame_m ?? 0, sash_m: p.sash_m ?? 0, mullion_m: p.mullion_m ?? 0, bead_m: p.bead_m ?? 0, frame_w: p.frame_w, sash_w: p.sash_w, mullion_w: p.mullion_w, overlap_mm: p.overlap_mm })
// reference window used to compare profiles and to derive the per-m² price for the current configurator
const REF = { template: 'double_mullion' as WindowTemplate, w: 1200, h: 1400 }
interface OptionRow { key: string; id?: string; group_key: OptionGroup; name: string; pricing: OptionPricing; price: number | null; is_default: boolean; swatch?: string; description?: string; price_piece?: number | null; per_item?: PerItem }

type PerItem = 'window' | 'sill' | 'shade' | 'screen' | 'roof'
interface Preset { name: string; pricing: OptionPricing; price: number; swatch?: string; description?: string; price_piece?: number; per_item?: PerItem; /** filled in for a new price list (the rest only under quick add) */ sample?: boolean }
/** roof window work, a price per roof window (quick add in the roof windows group) */
const ROOF_WORK: Record<'sl' | 'en', Preset[]> = {
  sl: [
    { name: 'Montaža strešnega okna', pricing: 'piece', price: 0, price_piece: 180, per_item: 'roof', description: 'Vgradnja strešnega okna v ostrešje z obrobo in tesnjenjem.' },
    { name: 'Notranja obloga špalet', pricing: 'piece', price: 0, price_piece: 140, per_item: 'roof', description: 'Notranje špalete obložimo z mavčnimi ploščami ali obložnim kompletom.' },
    { name: 'Parna zapora in izolacijski komplet', pricing: 'piece', price: 0, price_piece: 75, per_item: 'roof', description: 'Parna zapora in toplotna izolacija okoli okna, brez toplotnih mostov.' },
    { name: 'Zamenjava starega strešnega okna', pricing: 'piece', price: 0, price_piece: 90, per_item: 'roof', description: 'Odstranitev starega strešnega okna in odvoz.' },
  ],
  en: [
    { name: 'Roof window installation', pricing: 'piece', price: 0, price_piece: 180, per_item: 'roof', description: 'Fitting the roof window into the roof with flashing and sealing.' },
    { name: 'Inner reveal lining', pricing: 'piece', price: 0, price_piece: 140, per_item: 'roof', description: 'Inner reveals lined with plasterboard or a lining kit.' },
    { name: 'Vapour barrier and insulation kit', pricing: 'piece', price: 0, price_piece: 75, per_item: 'roof', description: 'Vapour barrier and insulation around the window, no thermal bridges.' },
    { name: 'Replacing an old roof window', pricing: 'piece', price: 0, price_piece: 90, per_item: 'roof', description: 'Removing the old roof window and taking it away.' },
  ],
}
interface Section { group: OptionGroup; title: string; hint: string; units: OptionPricing[]; single: boolean; presets: Preset[] }

function metreOrSample(x: Partial<WindowSystem> & { material: WindowMaterial }) {
  const has = [x.frame_m, x.sash_m, x.mullion_m, x.bead_m].some(v => Number(v ?? 0) > 0)
  const s = SAMPLE_PROFILE_PRICES[x.material] ?? SAMPLE_PROFILE_PRICES.pvc
  return {
    frame_m: has ? Number(x.frame_m ?? 0) : s.frame_m, sash_m: has ? Number(x.sash_m ?? 0) : s.sash_m,
    mullion_m: has ? Number(x.mullion_m ?? 0) : s.mullion_m, bead_m: has ? Number(x.bead_m ?? 0) : s.bead_m,
    frame_w: Number(x.frame_w ?? 70) || 70, sash_w: Number(x.sash_w ?? 78) || 78, mullion_w: Number(x.mullion_w ?? 82) || 82,
    overlap_mm: Number(x.overlap_mm ?? 8),
  }
}
let seq = 0
const nk = () => `o${++seq}`
// money in the price list is shown with a comma, like the inputs
const fmt2 = (x: number | null | undefined) => (Number(x ?? 0)).toFixed(2).replace('.', ',')

/** "od N …": genitive, singular only after 1. */
const ofOpenings = (n: number) => n === 1 ? 'načina odpiranja' : 'načinov odpiranja'

const TXT = {
  sl: {
    title: 'Konfigurator',
    groupWindows: 'Okna', groupDoors: 'Balkonska vrata', onRequest: 'Cena na povpraševanje: stranka pošlje mere, ceno vpišete v ponudbo.',
    catWindows: 'Okna', catSlidingWindows: 'Drsna okna', catDoors: 'Balkonska vrata', catSliding: 'Drsne stene', catSpecial: 'Posebne oblike',
    roofSummary: (m: number, s: number) => `${m} ${m === 1 ? 'model' : m === 2 ? 'modela' : 'modeli'} · ${s} mer`, roofModel: 'Model', roofOpening: 'Način odpiranja',
    roofCenter: 'Vrtljivo (os na sredini)', roofTop: 'Zgornje vrtišče', roofSizes: 'Mere (širina × višina) in prodajna cena brez DDV', roofAddSize: 'Dodaj mero', roofAddModel: 'Dodaj model',
    roofStepTitle: 'Katera strešna okna ponujate?',
    roofStepHint: 'Strešna okna so izdelki iz kataloga proizvajalca. Za vsak model vpišite mere in prodajne cene brez DDV, kot jih stranka vidi v ponudbi. Marža se jim ne prišteva.',
    roofSizesTitle: 'Mere in prodajne cene', roofSizesHint: 'Širina × višina okna v centimetrih in prodajna cena brez DDV za to mero.',
    roofColW: 'Širina', roofColH: 'Višina', roofColPrice: 'Prodajna cena',
    roofVersionsTitle: 'Izvedbe', roofVersionsHint: (a: string, b: string) => `Če model ponujate v več izvedbah (material ali barva), jih dodajte tukaj. Prva izvedba je osnovna in je že vključena v ceno mere. Pri ostalih vpišite doplačilo v odstotkih. Primer: mera stane ${a} €, izvedba z doplačilom 10% stane ${b} €.`,
    roofVersionPh: 'Les, naravni', roofNoVersions: 'Model ima eno samo izvedbo. Dodajte izvedbe, če ga ponujate v več materialih ali barvah.',
    roofAddVersion: 'Dodaj izvedbo',
    roofFlashTitle: 'Obrobe za kritino', roofFlashHint: 'Obroba tesni stik med strešnim oknom in kritino. Stranka v konfiguratorju izbere obrobo glede na vrsto kritine. Cena velja za eno okno.',
    roofFlashPh: 'Obroba za valovito kritino',
    roofWorkTitle: 'Montaža strešnih oken', roofWorkHint: 'Vpišite prodajne cene brez DDV za delo na strešnem oknu. Cena velja za vsako strešno okno. Stranka v konfiguratorju izbere, kaj potrebuje; montaža in dela za navadna okna strešnih oken ne štejejo.',
    roofWorkPrice: 'Cena na strešno okno', roofWorkPh: 'Montaža strešnega okna', roofWorkAdd: 'Dodaj delo',
    roofFlashings: 'Obrobe za kritino (prodajna cena brez DDV)', roofBrand: 'Proizvajalec', roofDescription: 'Opis za stranko', roofDescriptionHint: 'Npr. troslojno steklo, Uw 1,0 W/m²K, les ali PVC …', roofDatasheet: 'Tehnični list (povezava do PDF)', roofVariants: 'Material in barva (doplačilo na ceno mere)', roofVariantHint: 'Npr. les naravni, PVC bel …', roofAddVariant: 'Dodaj material ali barvo', roofAddFlashing: 'Dodaj obrobo', roofHint: 'Strešna okna so izdelki iz kataloga: vpišite prodajne cene brez DDV, kot jih ima stranka v ponudbi. Marža se jim ne prišteva.',
    catEntry: 'Vhodna vrata', catRoof: 'Strešna okna', catGarage: 'Garažna vrata', catShading: 'Senčila', soon: 'Kmalu',
    sashCount: 'Število kril', nWall: (n: number) => `${n === 2 ? 'Dvodelna' : n === 3 ? 'Tridelna' : 'Štiridelna'} drsna stena`, panelCount: 'Število polj',
    wallsSummary: (t: number, l: number, all: number) => `${t} od 3 tipov · ${l} od ${all} ${ofOpenings(all)}`,
    nDoor: (n: number) => n === 1 ? 'Enokrilna balkonska vrata' : n === 2 ? 'Dvokrilna balkonska vrata' : 'Trokrilna balkonska vrata',
    doorsSummary: (t: number, l: number, all: number) => `${t} od 3 tipov · ${l} od ${all} ${ofOpenings(all)}`,
    nSash: (n: number) => n === 1 ? 'Enokrilno okno' : n === 2 ? 'Dvokrilno okno' : n === 3 ? 'Trokrilno okno' : 'Štirikrilno okno',
    bands: 'Nadsvetloba in ločen spodnji del', bandTop: 'Nadsvetloba', bandTopSplit: 'Nadsvetloba, deljena po krilih', bandBottom: 'Ločen spodnji del', bandBottomSplit: 'Ločen spodnji del, deljen po krilih',
    s1b: 'Katere izvedbe in načine odpiranja ponujate?', s1bhint: 'Za vsako skupino izdelkov nastavite izvedbe, ki jih izdelujete. Kliknite na posamezno skupino, da jo razširite, in izberite vse izdelke, ki jih imate v ponudbi.',
    // "od 3 tipov oken", "od 54 načinov odpiranja": after "od" always genitive plural (only "od 1" takes the singular)
    windowsSummary: (t: number, l: number, all: number) => `${t} od 3 tipov · ${l} od ${all} ${ofOpenings(all)}`,
    typesCount: (a: number, b: number) => `${a} od ${b} ${b === 1 ? 'tipa' : 'tipov'}`,
    variantsFor: 'Načini odpiranja, ki jih izdelujete', modeFixed: 'Fiksna', modeTilt: 'Na kip', ofCount: (a: number, b: number) => `${a} od ${b}`, versionsCount: (a: number, b: number) => `${a} od ${b} ${ofOpenings(b)}`, bandsFor: 'Izvedbe', rowSummary: (b: number, o: number, t: number, bt: number) => `${b} od ${bt} izvedb · ${o} od ${t} ${ofOpenings(t)}`,
    bandLabel: { none: 'Brez nadsvetlobe in ločenega spodnjega dela', top: 'Z nadsvetlobo', topSplit: 'Z nadsvetlobo, deljeno po krilih', bottom: 'Z ločenim spodnjim delom', bottomSplit: 'Z ločenim spodnjim delom, deljenim po krilih' } as Record<string, string>,
    combosFor: 'Odpiranja, ki jih izdelujete', combosCount: (a: number, b: number) => `${a} od ${b} ${ofOpenings(b)}`, slidingSummary: (l: number, all: number) => `${l} od ${all} ${all === 1 ? 'tipa' : 'tipov'} · ${l} od ${all} ${ofOpenings(all)}`, showOpenings: 'Odpiranja', showVariants: 'Izvedbe', showVersions: 'Načini odpiranja', allOpenings: 'Vsi načini odpiranja', hideOpenings: 'Skrij', selectAll: 'Izberi vse', clearAll: 'Počisti',
    openings: 'Načini odpiranja', openFixed: 'Fiksno', openingsHint: 'Stranka v konfiguratorju za vsako krilo izbere enega od teh načinov. Cena se izračuna sama iz profila krila in okovja.',
    s1: 'Kaj ponujate?', s1hint: 'Izberite skupine izdelkov, ki jih prodajate.',
    surcharge: 'Doplačilo',
    metrePrices: 'Nabavne cene profila na tekoči meter', frameM: 'Okvir', sashM: 'Krilo', mullionM: 'Steber / prečka', beadM: 'Pritrdilna letvica stekla', spacerTitle: 'Distančniki med stekli', spacerHint: 'Vpišite nabavno ceno distančnika na tekoči meter. Distančnik se računa po robu vsakega stekla, enkrat za vsako režo (pri dvoslojnem steklu enkrat, pri troslojnem dvakrat). Prvi distančnik je vključen v ceno okna, pri ostalih stranka v konfiguratorju vidi doplačilo.', spacerName: 'Distančnik, npr. TGI topli rob', spacerColorPh: 'npr. črna', spacerDescPh: 'npr. Topli rob, manj kondenza ob robu stekla.', spacerCost: 'Nabavna cena', addSpacer: 'Dodajte distančnik', colorLabel: 'Barva', trimTitle: 'Zaključne letvice', trimHint: 'Letvice, ki prekrijejo stik med okvirjem in steno. Cena se računa na tekoči meter po obodu okna (2 × širina + 2 × višina). Ko stranka med dodatnimi storitvami izbere zaključne letvice, je privzeto vključena prva letvica iz tega seznama. Lahko jih zamenjate pri usklajevanju ponudbe.', trimService: 'Letvice se dodajo s storitvijo', trimServiceHint: 'Ko stranka med dodatnimi storitvami izbere to storitev, je privzeto vključena prva letvica iz tega seznama. Lahko jih zamenjate pri usklajevanju ponudbe.', trimServiceNone: 'Brez, letvice dodam sam v ponudbi', trimName: 'Letvica, npr. Ravna letvica 40 mm', trimWidth: 'Širina', trimThick: 'Debelina', trimColorPh: 'npr. bela', trimCost: 'Nabavna cena', addTrim: 'Dodajte letvico',
    widths: 'Pogledne širine profilov', frameW: 'Okvir', sashW: 'Krilo', mullionW: 'Steber',
    s3: 'Delo, odrez in marža', s3hint: '',
    hasStrap: 'Dviguje se s trakom', hasStrapHint: 'Stranka pri vsakem oknu izbere, na kateri strani je trak: levo ali desno. Na ceno ne vpliva.',
    hasBox: 'Ima omarico na steni', hasBoxHint: 'Stranka pri vsakem oknu izbere obliko omarice: oglato ali prisekano.',
    boxSquareLbl: 'Oglata', boxBevelLbl: 'Prisekana',
    bevelCost: 'Doplačilo za prisekano omarico', bevelCostHint: 'Nabavna cena razlike med prisekano in kvadratno omarico. Pustite 0, če doplačila ni.',
    boxH: 'Višina omarice', boxHHint: 'Omarica je v odprtini nad oknom. Stranka vpiše celotno odprtino. Okno je zato nižje za višino omarice. Pustite 0, če je omarica nad odprtino.',
    adapterM: 'Nastavni profil', adapterMHint: 'Profil v višini omarice na vrhu okvirja. Vpišite nabavno ceno na tekoči meter. Dolžina je širina okna.',
    ventSash: 'Mikroprezračevanje', ventHint: 'Nabavna cena zatiča, ki omogoča mikroprezračevanje. Velja za krila, ki se odpirajo na kip. Pustite 0, če tega ne ponujate.',
    overlap: 'Krilo prekriva okvir (na vsako stran)', overlapHint: 'Krilo je na vsaki strani toliko večje od svetle odprtine, običajno 6 do 10 mm. Iz tega se izračunata obseg krila in velikost stekla v krilu.',
    glassRebate: 'Steklo sega v utor profila (na vsako stran)', glassRebateHint: 'Steklo je večje od vidnega dela, ker na vsaki strani sega v utor profila, običajno 12 do 15 mm. Tako aplikacija računa celo steklo, kot ga zaračuna steklar.',
    glassMin: 'Najmanjša obračunska površina na steklo', glassMinHint: 'Steklar vsako steklo zaračuna najmanj za to površino, tudi če je manjše (običajno 0,3 do 0,5 m²). Velja za vsa stekla. Če vam steklar zaračuna dejansko površino, pustite na 0.',
    glassTitle: 'Katere tipe stekla ponujate?', glassHint: 'Vnesite nabavno ceno stekla na m². Prvo steklo je osnovno in je privzeto vključeno v ceno okna, pri ostalih stranka v konfiguratorju vidi doplačilo. Marža se doda na koncu na celotno okno.',
    glassName: 'Steklo', ugLabel: 'Toplotna prehodnost', glassDescLabel: 'Opis za kupca', glassLayers: 'Število stekel', glassCost: 'Nabavna cena', layers2: 'Dvoslojno', layers3: 'Troslojno', baseIncluded: 'Osnovno, vključeno', addGlass: 'Dodaj steklo',
    handleShape: 'Oblika', shapeSquare: 'Oglata', shapeRound: 'Okrogla', handleTitle: 'Katere kljuke ponujate?', handleHint: 'Vnesite nabavno ceno ene kljuke. Okno dobi toliko kljuk, kolikor ima kril, ki se odpirajo s kljuko (pasivno krilo in fiksni del je nimata). Prva kljuka je osnovna in je privzeto vključena v ceno okna, pri ostalih stranka v konfiguratorju vidi doplačilo. Marža se doda na koncu na celotno okno.', handleColor: 'Barva kljuke', customColor: 'Barva po meri …', customShort: 'Po meri', choosePhoto: 'Izberi fotografijo', changePhoto: 'Zamenjaj', handlePhotoRemoveMsg: (n: string) => `Fotografija kljuke »${n}« bo odstranjena, ko naslednjič shranite cenik. Namesto nje se bo prikazala narisana kljuka.`,
    handleName: 'Kljuka', handleKey: 'Ključ', handleKeyYes: 'Zaklepanje s ključem', handleCost: 'Nabavna cena', perHandle: 'kos', addHandle: 'Dodaj kljuko',
    glassDescPh: 'npr. 4/16/4, ekonomično',
    sillTitle: 'Katere police ponujate?', sillHint: 'Za vsako polico vpišite nabavno ceno na tekoči meter ter privzeto širino. Dolžina police je sestavljena iz širine okna in previsa na obeh straneh. Stranka v konfiguratorju izbere samo izgled police, širina je privzeta. Dejansko širino lahko spremenite pri usklajevanju ponudbe. Marža se doda na koncu na celotno okno.',
    sillUnit: 'Obračun', sillPerM: 'Na tekoči meter', sillPerM2: 'Na kvadratni meter', sillDepth: 'Privzeta širina', sillThick: 'Debelina', sillOverhang: 'Stranski previs police',
    sillOverhangHint: 'Določite, za koliko milimetrov polica sega čez širino okna na vsaki strani. Pri širini okna 1300 mm in previsu 30 mm je skupna dolžina police 1360 mm.',
    sillPerMHint: 'Cena na meter velja za privzeto širino. Pri širši ali ožji polici se sorazmerno spremeni.', sillPerM2Hint: 'Cena se izračuna iz dolžine in širine police. Pri širši ali ožji polici se spremeni površina.',
    sillInner: 'Notranje police', sillOuter: 'Zunanje police', sillName: 'Polica', sillCost: 'Nabavna cena', sillDescPh: 'npr. Z zaključnimi kapami, poliran rob.', addSillInner: 'Dodaj notranjo polico', addSillOuter: 'Dodaj zunanjo polico', sillMaterial: 'Material',
    sillMaterials: { none: 'Brez materiala', pvc_white: 'PVC, bela', pvc_oak: 'PVC, dekor hrast', pvc_anthracite: 'PVC, antracit', pvc_marble: 'PVC, imitacija marmorja', hpl_white: 'HPL (Werzalit), bela', hpl_marble: 'HPL (Werzalit), imitacija marmorja', agglo_white: 'Umetni kamen, bel', agglo_beige: 'Umetni kamen, bež', agglo_grey: 'Umetni kamen, siv', wood_oak: 'Les, hrast', wood_walnut: 'Les, oreh', granite: 'Granit, siv', granite_dark: 'Granit, temen', marble: 'Marmor', alu_white: 'Aluminij, bel', alu_silver: 'Aluminij, srebrn', alu_anthracite: 'Aluminij, antracit', alu_brown: 'Aluminij, rjav' } as Record<string, string>, quickAdd: 'Hitro dodaj:', addPicture: 'Dodaj sliko',
    sampleTitle: 'Konfigurator je izpolnjen z vzorčnimi cenami.', sampleText: 'Preverite in popravite jih na svoje nabavne cene, preden objavite konfigurator. To opozorilo bo izginilo, ko boste prvič shranili konfigurator.',
    shadeTitle: 'Katera senčila in komarnike ponujate?', shadeHint: 'Vpišite nabavne cene senčil in komarnikov. Izberite, kako se cena obračuna: na okno ali na vsako krilo, ki se odpira. Cena je seštevek štirih delov. Fiksni znesek pokrije pogon in končne dele. Cena na meter širine pokrije omarico. Cena na meter višine pokrije vodila. Cena na m² pokrije lamele ali mrežo. Pri obračunu na krilo se cena računa za vsako krilo posebej. Kar ne potrebujete, pustite na 0. Najnižja prodajna cena velja za majhna okna. Stranka nikoli ne plača manj od te cene. Komarnik je lahko vgrajen v omarico senčila. Takrat se omarica in vodila ne štejejo dvakrat, velja cena »ko je vgrajen v senčilo«. Stranka v konfiguratorju izbere senčilo in komarnik ali nič. Ob tem vidi doplačilo. Marža se doda na koncu na celotno okno.',
    shadeShades: 'Senčila', shadeScreens: 'Komarniki', shadeNamePh: 'npr. Zunanje žaluzije', screenNamePh: 'npr. Okvirni komarnik', shadeDrawing: 'Slika', shadeUnit: 'Obračun', shadeCostM2: 'Na m²',
    allowsScreen: 'V senčilo se lahko vgradi komarnik', allowsScreenHint: 'Komarnik si deli omarico in vodila s senčilom, zato je cenejši. Velja za komarnike, pri katerih je spodaj označeno »Lahko je vgrajen v senčilo«.', canIntegrate: 'Lahko je vgrajen v senčilo', canIntegrateHint: 'Če stranka izbere senčilo, v katerega se lahko vgradi komarnik, se uporabi nižja cena spodaj. Omarica in vodila sta namreč že plačana pri senčilu.',
    installTitle: 'Katere vrste montaže ponujate?',
    installHint: 'Vpišite prodajne cene brez DDV. Marža se jim ne doda. Cena montaže enega okna ima dva dela: fiksni znesek na okno in znesek, ki je odvisen od velikosti okna. Velikost se lahko meri po obodu, širini ali kvadraturi okna. Primer: okno 1,2 × 1,4 m ima obod 5,2 m. Pri 20 € na okno in 6 € na meter oboda stane montaža 20 + 6 × 5,2 = 51,20 €. Česar ne potrebujete, pustite na 0. Stranka v konfiguratorju izbere eno vrsto montaže. Prva na seznamu je izbrana vnaprej.',
    servicePerWindow: 'Na okno', servicePerMetre: 'Na tekoči meter obsega okna', serviceFlat: 'Pavšal na ponudbo', servicePerPiece: 'Cena na kos',
    serviceBasis: 'Poleg tega še', serviceAmount: 'Znesek',
    serviceBases: { flat: 'Pavšal na ponudbo', perimeter: 'Po obsegu okna', width: 'Po širini okna', m2: 'Po kvadraturi okna' } as Record<string, string>,
    perItemLabel: 'Zaračuna se', perItems: { window: 'Za vsako okno', sill: 'Za vsako izbrano polico', shade: 'Za vsako izbrano senčilo', screen: 'Za vsak izbran komarnik' } as Record<string, string>,
    finishTitle: 'Katera zaključna dela ponujate?',
    finishHint: 'Vpišite prodajne cene brez DDV, marža se jim ne prišteje. Cena se izračuna enako kot pri montaži: znesek na okno + znesek na tekoči meter × obseg okna. Česar ne potrebujete, pustite na 0. Postavke za vsako okno stranka izbere sama. Postavke za vsako izbrano polico, senčilo ali komarnik se dodajo samodejno, ko stranka izbere montažo, in se štejejo samo za kose, ki jih je izbrala.',
    finishNamePh: 'npr. Zidarska obdelava špalet', finishDescPh: 'npr. Špalete po montaži zidarsko obdelamo.', addFinish: 'Dodaj zaključno delo',
    transportTitle: 'Koliko računate za dostavo in odvoz?',
    transportHint: 'Vpišite prodajne cene brez DDV. Marža se jim ne doda. Vsaka postavka ima znesek na okno in še en znesek po izbrani osnovi. Osnova je lahko pavšal, ki se zaračuna enkrat na ponudbo, ali obseg, širina ali kvadratura okna. Česar ne potrebujete, pustite na 0. Stranka v konfiguratorju izbere, kaj potrebuje.',
    transportNamePh: 'npr. Dostava na objekt', transportDescPh: 'npr. Okna pripeljemo na vaš naslov.', addTransport: 'Dodaj prevoz ali odvoz',
    installNamePh: 'npr. Klasična montaža', installPrice: 'Prodajna cena', installUnit: 'Obračun', addInstall: 'Dodaj montažo',
    installUnits: { perimeter: 'Na tekoči meter obsega okna', piece: 'Na okno' } as Record<string, string>,
    installDescPh: 'npr. Okno pritrdimo s sidri, režo zapolnimo s PU peno.', installFirst: 'Izbrana vnaprej',
    removalTitle: 'Katere vrste demontaže ponujate?',
    removalHint: 'Vpišite prodajne cene brez DDV, marža se jim ne prišteje. Cena se izračuna enako kot pri montaži: znesek na okno + znesek na tekoči meter × obseg okna. Česar ne potrebujete, pustite na 0. Stranka v konfiguratorju izbere, ali potrebuje demontažo in katero, vnaprej ni izbrana nobena. Odvoz starih oken na deponijo vpišete v točki 14.',
    removalNamePh: 'npr. Demontaža starih oken', addRemoval: 'Dodaj demontažo', removalDescPh: 'npr. Stara okna previdno odstranimo, da se zid čim manj poškoduje.',
    integratedTitle: 'Nabavna cena za komarnik, ko je vgrajen v senčilo (Upoštevajte samo strošek dodatnih delov, ki jih komarnik doda: mreža, letev …)',
    shadeFixed: 'Fiksni znesek', shadePerW: 'Na meter širine', shadePerH: 'Na meter višine',
    shadeFixedSash: 'Fiksni znesek na krilo', shadePerWSash: 'Na meter širine krila', shadePerHSash: 'Na meter višine krila', shadeCostM2Sash: 'Na m² krila', shadeMin: 'Najnižja prodajna cena na okno',
    shadeUnits: { m2: 'Na okno', sash: 'Na krilo' } as Record<string, string>,
    shadeIcons: { blinds: 'Žaluzije', roller: 'Rolete', pleated: 'Plise senčilo', screen: 'Okvirni komarnik', screen_roll: 'Rolo komarnik', screen_pleated: 'Plise komarnik', none: 'Brez slike' } as Record<string, string>,
    shadeColTitle: 'Barve senčil', shadeColHint: 'Barve, med katerimi izbira stranka. Brez doplačila. Če seznam pustite prazen, so ponujene privzete barve.', shadeColDefault: 'Zdaj so ponujene privzete barve. Dodajte svojo ali eno od predlaganih in seznam postane vaš.', shadeColName: 'Ime barve', shadeColCode: 'RAL oznaka (neobvezno)', shadeColAdd: 'Dodaj barvo', shadeColRemove: 'Odstrani barvo', shadeColNeedName: 'Vpišite ime barve.', shadeColReset: 'Vrni privzete barve',
    shadeDescPh: 'npr. Lamele 80 mm, ročni pogon z jermenom.', addShade: 'Dodaj senčilo', addScreen: 'Dodaj komarnik',
    shadePhotoRemoveMsg: (n: string) => `Fotografija »${n}« bo odstranjena, ko naslednjič shranite cenik. Namesto nje se bo prikazala risba.`,
    sillPhotoRemoveMsg: (n: string) => `Fotografija police »${n}« bo odstranjena, ko naslednjič shranite cenik. Namesto nje se bo prikazala risba.`, customerSeesIncluded: 'Kupec vidi: Vključeno',
    customerSees: (v: string) => `Kupec vidi pri dvokrilnem oknu 1200 × 1400 mm: ${v} (z maržo)`,
    exDataGlass: 'Osnovno steklo', exDataHandle: 'Standardna kljuka', exSrcGlass: 'korak 6, prvo steklo', exSrcHandle: 'korak 7, prva kljuka',
    hwTitle: 'Koliko znašajo dodatni stroški okovja?', exTitle: 'Primer izračuna',
    exIntro: (w: string, h: string, prof: string) => `Dvokrilno okno ${w} × ${h} mm brez stebra: levo pasivno krilo brez kljuke, desno odpiranje in kip, profil ${prof}.`, exNoProfile: '(najprej dodajte profil v koraku 3)',
    exOpening: 'Odprtina za krilo', exWide: 'široka', exHigh: 'visoka', exSashSize: 'Velikost krila', exPerimeterL: 'Obseg krila', exData: 'Uporabljeni podatki', exCalc: 'Izračun', exStepSize: 'Mere krila', exStepPassive: 'Okovje levega krila (pasivno krilo brez kljuke)', exStepTt: 'Okovje desnega krila (odpiranje in kip)', exStepTotal: 'Okovje celega okna',
    exFixedPart: 'Fiksno doplačilo', exOpenW: 'Širina odprtine', exOpenH: 'Višina odprtine', exSashW: 'Širina krila', exSashH: 'Višina krila', exMetrePart: 'Doplačilo za obseg', exSashTotal: 'Okovje krila', exDataWindow: 'Mere okna', exDataFrame: 'Pogledna širina okvirja', exDataOverlap: 'Prekrivanje krila čez okvir (na vsako stran)',
    exDataPassive: 'Okovje pasivnega krila', exDataTt: 'Okovje krila odpiranje in kip', exSrcExample: 'izbrano za primer',
    exDataProfileM: 'Nabavne cene profila', exDataLabour: 'Delo (okvir + 2 krili)', exSrcLast: 'točka 10',
    exStepHw: 'Okovje okna', exStepCost: 'Strošek materiala in dela', exStepPrice: 'Cena okna',
    exWasteNote: (w: string) => `Dolžine profilov vključujejo ${w}% odreza. Barva bela, brez doplačila.`, exNoVat: 'brez DDV',
    exWords3: (per: string, hw: string, cost: string, m: string, price: string, lm: string) => `Iz mer okna aplikacija izračuna dolžine okvirja, kril in letvic ter površino stekla. Vsako krilo ima obseg ${per} m, okovje obeh kril skupaj stane ${hw} €. Profili, steklo, okovje in delo skupaj dajo strošek ${cost} €. Na material se doda marža ${m}%, na delo marža ${lm}%, tako je cena okna ${price} € brez DDV. Tako aplikacija izračuna vsako okno v konfiguratorju.`,
    exSrcProfile: (p: string) => `korak 3, profil ${p}`, exSrcFixed: 'stalna vrednost v izračunu', exSrcTable: (row: string) => `tabela zgoraj, vrstica »${row}«`,
    exWindow: 'Okovje okna', exTiltSash: 'Okovje pasivnega krila', exTtSash: 'Okovje krila odpiranje in kip',
    exWords2: (fw: string, ov: string, per: string, tilt: string, tt: string, tot: string) => `Okno nima stebra, zato se od širine odšteje le okvir na obeh straneh (${fw} mm), preostanek si delita krili; od višine se odšteje okvir zgoraj in spodaj. Krilo je na vsaki strani za ${ov} mm večje od odprtine, ker prekriva okvir, zato ima vsako krilo obseg ${per} m. Levo krilo je pasivno: nima kljuke, zaklene se z zapahi in se odpre šele za desnim. Okovje se izračuna za vsako krilo posebej po cenah njegovega načina odpiranja: pasivno krilo ${tilt} €, krilo odpiranje in kip ${tt} €. Okovje celega okna je vsota obeh, ${tot} €. To je strošek, marža se doda na celotno okno.`, exFormulaL: 'Okovje krila', exPerM: 'doplačilo na meter', exPerimeter: 'obseg krila', exSash: 'Krilo', exHw: 'Okovje krila',
    exWords: (fx: string, pm: string, per: string, tot: string) => `Vsako krilo dobi fiksno doplačilo ${fx} €, nato se za vsak meter obsega krila prišteje še ${pm} €. Krilo z obsegom ${per} m ima tako okovje v vrednosti ${tot} €. Dvokrilno okno ima dve krili, zato se okovje izračuna za vsako krilo posebej in sešteje. Znesek je strošek; marža se doda na celotno okno.`, hwIntro: 'Vnesite dodatne stroške, povezane z okovjem. Nastavite lahko fiksno doplačilo na krilo ter dodatno plačilo na tekoči meter obsega krila. Vnašajte samo stroškovne cene, ki bodo dodane k nabavnim cenam profilov. Marža se doda na koncu na celotno okno.', perSash: 'krilo', hwOpening: 'Način odpiranja', hwFixed: 'Fiksno doplačilo na krilo', hwPerM: 'Doplačilo na tekoči meter obsega krila', hwHint: 'Okovje krila = fiksni znesek + cena × obseg krila. Primer: krilo 130 × 150 cm ima obseg 5,6 m, pri 20 € + 1 €/tm je okovje 25,60 €. Pasivno krilo je drugo krilo dvokrilnega okna brez stebrička (brez kljuke).', hw: { tilt_turn: 'Odpiranje in kip', turn: 'Samo odpiranje', tilt: 'Samo kip', passive: 'Pasivno krilo brez kljuke', slide_window: 'Drsno okno', slide: 'Nagibno-drsna stena', lift_slide: 'Dvižno-drsna stena' },
    glassM2: 'Osnovno steklo', labourWindow: 'Koliko znaša vaš fiksni strošek na okvir?', labPart: 'Del okna', labFixed: 'Fiksni strošek', labPerM: 'Variabilni strošek na tekoči meter', labFrame: 'Okvir', labSash: 'Krilo', labField: 'Fiksno steklo', labFieldHint: 'Strošek dela fiksnega stekla brez krila, vstavljenega direktno v okvir. Vpišite strošek vstavljanja in tesnjenja enega takega stekla.', labBar: 'Prečka ali steber', perFrame: 'okvir', perPiece: 'kos', labourM2Hint: 'Strošek dela, ki je odvisen od velikosti okna. Računa se na kvadratni meter celotnega okna.', labourFrameM: 'Koliko znaša vaš variabilni strošek na tekoči meter okvira?', labourSash: 'Koliko znaša vaš fiksni strošek na posamezno krilo?', labourSashM: 'Koliko znaša vaš strošek na tekoči meter krila?', labourParts: 'Deli', labourField: 'Koliko znaša vaš fiksni strošek za vsako steklo, ki se ne odpira?', labourBar: 'Koliko znaša vaš strošek na prečko ali steber?', labourWhole: 'Okno', labourM2: 'Koliko znašajo vaši dodatni stroški dela na kvadratni meter okna?', labourGroup: 'Stroški dela brez marže', labourExFrame: (f: string, m: string, t: string) => `Primer: Če je fiksni strošek ${f} € in variabilni ${m} € na meter, je pri okvirju dolgem 4 m skupni strošek ${t} €.`, labourHint: 'Vpišite vaše fiksne in variabilne stroške za vsak posamezni del okna. Fiksni stroški se računajo na enoto, variabilni pa po tekočem metru. Če sta nastavljena fiksni in variabilni strošek, se stroška seštejeta, torej vsota fiksnega stroška in variabilnega stroška glede na število tekočih metrov okna.', labourFrame: 'Okvir', labourSashes: 'Krila', marginGroup: 'Izmet in marža', waste: 'Delež izmeta pri odrezu profilov', wasteHint: 'Delež kupljenega profila, ki pri rezanju ostane kot odpadek.', marginHint: 'Dodatek na nabavno ceno profilov, okovja, stekla, kljuk, polic in senčil. Pri 45 % marži in nabavni ceni profila 100 € je prodajna cena 145 €.', labourMarginHint: 'Dodatek na stroške dela iz zgornjih polj. Pri 45 % marži in stroških dela 100 € je prodajna cena 145 €.', margin: 'Marža na material okna', labourMargin: 'Marža na delo', bothSides: 'Barva obojestransko',
    calc: 'Kalkulacija', cost: 'Strošek', marginLine: 'Marža na material', labourMarginLine: 'Marža na delo', windowPrice: 'Cena okna',
    s4: 'V katerih barvah so profili?', s4hint: 'Za vsak material izberite barve, ki jih ponujate. Doplačilo se računa kot odstotek nabavne cene profilov. Če je okno barvno samo na eni strani, velja doplačilo za eno stran, če je barvno na obeh straneh, pa doplačilo za obe strani. Primer: pri 15 % doplačilu in profilih, katerih nabavna cena znaša 100 €, znaša doplačilo 15 €.',
    colorCount: (n: number) => `${n} ${n % 100 === 1 ? 'barva' : n % 100 === 2 ? 'barvi' : n % 100 === 3 || n % 100 === 4 ? 'barve' : 'barv'}`, showColors: 'Barve',
    colorName: 'Barva', colorCode: 'Oznaka', badRal: (c: string) => `Oznaka »${c}« ne predstavlja RAL barve. Preverite kodo ali barvo izberite s klikom na vzorec.`, ralHint: 'Vpišite RAL kodo (npr. RAL 7016) in vzorec se obarva sam. Lahko pa kliknete vzorec in barvo izberete.', colorOne: 'Doplačilo za eno stran', colorBoth: 'Doplačilo za obe strani', addColor: 'Dodaj barvo …', ownColor: 'Lastna barva', colorsNoMaterial: 'Najprej v koraku 3 izberite material.',
    s2: 'Iz katerih materialov so okna, ki jih ponujate?', s2hint: 'Izberite materiale ter pod vsakim kreirajte profile, ki jih ponujate. Za vsak profil vpišite nabavne cene na tekoči meter ter najnižjo ceno okna v primeru manjših oken.',
    matName: 'Naziv profila', matNamePh: 'npr. PVC 82 mm, 7 komor', perM2: 'Cena na m²', minPrice: 'Najnižja cena okna',
    description: 'Opis za stranko', descriptionPh: 'npr. Uw do 0,75 W/m²K, primerno za pasivne hiše', addProfile: 'Dodaj profil', removeProfile: 'Odstrani profil', removeTitle: 'Odstranim profil?', removeItemTitle: 'Res želite odstraniti?', removeItemMsg: (n: string) => n.trim() ? `»${n.trim()}« bo odstranjeno, ko naslednjič shranite konfigurator.` : 'Vrstica bo odstranjena iz cenika, ko naslednjič shranite cenik.', photoRemoveMsg: (n: string) => `Slika profila »${n}« bo takoj odstranjena.`,
    removeMsg: (n: string) => `Profil »${n}« bo dokončno odstranjen iz cenika šele, ko shranite cenik. Poslane ponudbe ostanejo nespremenjene.`, minTitle: 'Najnižja prodajna cena okna brez DDV', minHint: 'Določite najnižjo prodajno ceno okna, ki uporablja ta profil. Če je izračunana končna cena manjšega okna nižja, se upošteva ta cena.',
    metrePricesHint: 'Vpišite nabavne cene profilov na tekoči meter brez DDV.', widthsHint: 'Pogledna širina je širina profila, kot jo vidite na oknu od spredaj, v milimetrih. Iz teh širin aplikacija pri vsakem oknu sama izračuna velikost kril in stekla, zato jih vpišete samo enkrat za vsak profil. Okvir in krilo se odštejeta na vseh štirih straneh, steber pa enkrat za vsak steber.', frameWHint: 'Razdalja od zunanjega roba okvirja do notranje svetle odprtine.', sashWHint: 'Razdalja od zunanjega roba krila do stekla.', mullionWHint: 'Celotna širina stebra ali prečke med dvema kriloma.', showExample: 'Prikaži primer', overlapW: 'Prekrivanje krila', overlapWHint: 'Za koliko krilo na vsaki strani prekrije okvir. Običajno znaša 6 do 10 mm.', exWidthsTitle: (w: number, h: number) => `Primer: okno ${w} × ${h} mm z enim krilom`, exColPart: 'Del okna', exColWidth: 'Širina (mm)', exColHeight: 'Višina (mm)', exArea: (m: string) => `Površina stekla: ${m} m²`, exStep1: 'Svetla odprtina v okvirju', exStep2: (ov: number) => `Krilo (prekrivanje ${ov} mm)`, exStep3: 'Vidni del stekla', exStep4: (r: number) => `Steklo (${r} mm v utor na vsaki strani)`, exWidthsNote: (mw: number) => `Pri oknu z več krili se od svetle odprtine odšteje še ${mw} mm za vsak steber, preostanek se razdeli med krila. Pri fiksnem delu ni krila, zato je steklo enako svetli odprtini, povečani za utor. Utor stekla nastavite v koraku Steklo.`, usedFor: 'Uporablja se za', usedForTitle: 'Pri katerih izdelkih ponujate ta profil?', usedForHint: 'Profil bo stranki na voljo samo pri izbranih skupinah, po navedenih cenah.', colProfile: 'Profil', colFrame: 'Okvir €/m', colSash: 'Krilo €/m', colMullion: 'Steber €/m', colBead: 'Pritrdilna letvica €/m', colUsedFor: 'Uporablja se za', allProducts: 'Vsi izdelki', noProducts: 'Nikjer', editProfile: 'Uredi', showProfiles: 'Profili',
    profileCount: (n: number) => `${n} ${n % 100 === 1 ? 'profil' : n % 100 === 2 ? 'profila' : n % 100 === 3 || n % 100 === 4 ? 'profili' : 'profilov'}`,
    priceLine: (f: string, s2: string, m2: string) => `okvir ${f}/m · krilo ${s2}/m · vmesnik ${m2}/m`,
    profilesLine: (names: string) => `Profili: ${names}`, noProfile: 'Za to skupino ni izbran noben profil. Dodajte ga v koraku 3.', isBase: 'Osnovni profil', moreThan: (pct: number, base: string) => `${pct}% dražji od profila ${base}`, photo: 'Naloži sliko', photoChange: 'Zamenjaj sliko', photoRemove: 'Odstrani sliko', photoHint: 'Prerez ali fotografija profila. Brez slike se prikaže risba.',
    add: 'Dodaj', name: 'Naziv', price: 'Cena', dflt: 'Privzeto', quick: 'Hitro dodaj:', remove: 'Odstrani',
    save: 'Shrani', saved: 'Shranjeno', unsaved: 'Spremembe niso shranjene', saveProfile: 'Shrani profil', nameNeeded: 'Vpišite naziv profila, potem ga lahko shranite.',
    example: 'Primer', exampleText: (shape: string, mat: string, price: string) => `${shape}, ${mat}, 1200 × 1400 mm: ${price}`,
    preview: 'Predogled cene', live: 'v živo', width: 'Širina', height: 'Višina', totalNet: 'Skupaj brez DDV', previewHint: 'Vključene so privzete izbire. Tako bo stranka videla ceno v konfiguratorju.',
  },
  en: {
    title: 'Configurator',
    groupWindows: 'Windows', groupDoors: 'Balcony doors', onRequest: 'Price on request: the customer sends sizes, you price it in the quote.',
    catWindows: 'Windows', catSlidingWindows: 'Sliding windows', catDoors: 'Balcony doors', catSliding: 'Sliding walls', catSpecial: 'Special shapes',
    roofSummary: (m: number, s: number) => `${m} models · ${s} sizes`, roofModel: 'Model', roofOpening: 'Opening',
    roofCenter: 'Centre pivot', roofTop: 'Top hung', roofSizes: 'Sizes (width × height) and sale price excl. VAT', roofAddSize: 'Add size', roofAddModel: 'Add model',
    roofStepTitle: 'Which roof windows do you offer?',
    roofStepHint: 'Roof windows are products from a manufacturer catalogue. For every model enter the sizes and sale prices excl. VAT as the customer sees them in the quote. No margin is added.',
    roofSizesTitle: 'Sizes and sale prices', roofSizesHint: 'Window width × height in centimetres and the sale price excl. VAT for that size.',
    roofColW: 'Width', roofColH: 'Height', roofColPrice: 'Sale price',
    roofVersionsTitle: 'Versions', roofVersionsHint: (a: string, b: string) => `If you offer the model in several versions (material or colour), add them here. The first version is the base one and is already included in the size price. For the others enter the surcharge in percent. Example: the size costs € ${a}, a version with a 10% surcharge costs € ${b}.`,
    roofVersionPh: 'Natural wood', roofNoVersions: 'The model has a single version. Add versions if you offer it in several materials or colours.',
    roofAddVersion: 'Add version',
    roofFlashTitle: 'Roof flashings', roofFlashHint: 'The flashing seals the joint between the roof window and the roofing. The customer picks the flashing for their roof type in the configurator. The price is per window.',
    roofFlashPh: 'Flashing for profiled roofing',
    roofWorkTitle: 'Roof window installation', roofWorkHint: 'Enter sale prices excl. VAT for work on a roof window. The price is per roof window. The customer picks what they need in the configurator; installation and work for normal windows do not count roof windows.',
    roofWorkPrice: 'Price per roof window', roofWorkPh: 'Roof window installation', roofWorkAdd: 'Add work',
    roofFlashings: 'Roof flashings (sale price excl. VAT)', roofBrand: 'Manufacturer', roofDescription: 'Description for the customer', roofDescriptionHint: 'E.g. triple glazing, Uw 1.0 W/m²K, wood or PVC …', roofDatasheet: 'Technical sheet (link to PDF)', roofVariants: 'Material and colour (surcharge on the size price)', roofVariantHint: 'E.g. natural wood, white PVC …', roofAddVariant: 'Add material or colour', roofAddFlashing: 'Add flashing', roofHint: 'Roof windows are catalogue products: enter sale prices excl. VAT as the customer sees them. No margin is added.',
    catEntry: 'Entrance doors', catRoof: 'Roof windows', catGarage: 'Garage doors', catShading: 'Shading', soon: 'Soon',
    sashCount: 'Number of sashes', nWall: (n: number) => `${n}-panel sliding wall`, panelCount: 'Number of panels',
    wallsSummary: (t: number, l: number, all: number) => `${t} of 3 types · ${l} of ${all} opening types`,
    nDoor: (n: number) => n === 1 ? 'Single balcony door' : n === 2 ? 'Double balcony door' : 'Triple balcony door',
    doorsSummary: (t: number, l: number, all: number) => `${t} of 3 types · ${l} of ${all} opening types`,
    nSash: (n: number) => n === 1 ? 'Single sash' : n === 2 ? 'Double sash' : n === 3 ? 'Triple sash' : 'Four sashes',
    bands: 'Top light and bottom panel', bandTop: 'Top light', bandTopSplit: 'Split top light', bandBottom: 'Bottom panel', bandBottomSplit: 'Split bottom panel',
    s1b: 'Which designs and opening types do you offer?', s1bhint: 'For every product group set the variants you make. Click a group to open it and select every product you offer.',
    windowsSummary: (t: number, l: number, all: number) => `${t} of 3 types · ${l} of ${all} opening types`,
    typesCount: (a: number, b: number) => `${a} of ${b} types`,
    variantsFor: 'Opening types you make', modeFixed: 'Fixed', modeTilt: 'Tilt', ofCount: (a: number, b: number) => `${a} of ${b}`, versionsCount: (a: number, b: number) => `${a} of ${b} opening types`, bandsFor: 'Designs', rowSummary: (b: number, o: number, t: number, bt: number) => `${b} of ${bt} designs · ${o} of ${t} opening types`,
    bandLabel: { none: 'No top light or bottom panel', top: 'With top light', topSplit: 'With split top light', bottom: 'With bottom panel', bottomSplit: 'With split bottom panel' } as Record<string, string>,
    combosFor: 'Openings you make', combosCount: (a: number, b: number) => `${a} of ${b} opening types`, slidingSummary: (l: number, all: number) => `${l} of ${all} types · ${l} of ${all} opening types`, showOpenings: 'Openings', showVariants: 'Designs', showVersions: 'Opening types', allOpenings: 'All opening types', hideOpenings: 'Hide', selectAll: 'Select all', clearAll: 'Clear',
    openings: 'Opening types', openFixed: 'Fixed', openingsHint: 'In the configurator the customer picks one of these for every sash. The price follows from the sash profile and hardware.',
    s1: 'What do you offer?', s1hint: 'Select the product groups you sell.',
    surcharge: 'Surcharge',
    metrePrices: 'Purchase price of the profile per metre', frameM: 'Frame', sashM: 'Sash', mullionM: 'Mullion / transom', beadM: 'Glazing bead (holds the glass)', spacerTitle: 'Spacers between the panes', spacerHint: 'Enter the purchase price of the spacer per metre. It is counted along the edge of every pane, once for each gap (once for double glass, twice for triple). The first spacer is included in the window price; for the others the customer sees the surcharge.', spacerName: 'Spacer, e.g. TGI warm edge', spacerColorPh: 'e.g. black', spacerDescPh: 'e.g. Warm edge spacer, less condensation at the glass edge.', spacerCost: 'Purchase price', addSpacer: 'Add spacer', colorLabel: 'Colour', trimTitle: 'Finishing strips', trimHint: 'Strips that cover the joint between the frame and the wall. Priced per metre over the window perimeter (2 × width + 2 × height). When the customer picks the finishing strips service, the first strip of this list is included by default. You can change it when finalising the quote.', trimService: 'The strips come with the service', trimServiceHint: 'When the customer picks this service among the additional services, the first strip of this list is included. You can change it when you finalise the quote.', trimServiceNone: 'None, I add strips in the quote myself', trimName: 'Strip, e.g. Flat strip 40 mm', trimWidth: 'Width', trimThick: 'Thickness', trimColorPh: 'e.g. white', trimCost: 'Purchase price', addTrim: 'Add strip',
    widths: 'Visible widths frame / sash / mullion', frameW: 'Frame', sashW: 'Sash', mullionW: 'Mullion',
    s3: 'Labour, waste and margin', s3hint: '',
    hasStrap: 'Pulled by a strap', hasStrapHint: 'On every window the customer picks the side of the strap: left or right. It does not change the price.',
    hasBox: 'Has a box on the wall', hasBoxHint: 'On every window the customer picks the shape of the box: square or bevelled.',
    boxSquareLbl: 'Square', boxBevelLbl: 'Bevelled',
    bevelCost: 'Surcharge for a bevelled box', bevelCostHint: 'Purchase price of the difference between a bevelled and a square box. Leave it at 0 when there is no surcharge.',
    boxH: 'Box height', boxHHint: 'The box sits in the opening above the window. The customer enters the whole opening, so the window is lower by the box. Leave it at 0 when the box is above the opening.',
    adapterM: 'Adapter profile', adapterMHint: 'A profile as high as the box on top of the frame. Enter the purchase price per metre. Its length is the window width.',
    ventSash: 'Micro-ventilation', ventHint: 'Purchase price of the catch that allows micro-ventilation. Applies to sashes that tilt. Leave it at 0 when you do not offer it.',
    overlap: 'Sash covers the frame (each side)', overlapHint: 'The sash is this much larger than the clear opening on every side, usually 6 to 10 mm. The sash perimeter and the pane in the sash follow from it.',
    glassRebate: 'Glass reaches into the profile rebate (each side)', glassRebateHint: 'The pane is larger than what you see, because on every side it reaches into the profile rebate, usually 12 to 15 mm. This way the app counts the whole pane, as the glazier bills it.',
    glassMin: 'Smallest billed area per pane', glassMinHint: 'The glazier bills every pane at least this area, even when it is smaller (usually 0.3 to 0.5 m²). Applies to all glass. If your glazier bills the real area, leave at 0.',
    glassTitle: 'Which types of glass do you offer?', glassHint: 'Enter the purchase price of the glass per m². The first glass is the base glass and is included in the window price by default; for the others the customer sees the surcharge in the configurator. The margin is added to the whole window at the end.',
    glassName: 'Glass', ugLabel: 'Thermal transmittance', glassDescLabel: 'Description for the customer', glassLayers: 'Number of panes', glassCost: 'Purchase price', layers2: 'Double', layers3: 'Triple', baseIncluded: 'Base, included', addGlass: 'Add glass',
    handleShape: 'Shape', shapeSquare: 'Square', shapeRound: 'Round', handleTitle: 'Which handles do you offer?', handleHint: 'Enter the purchase price of one handle. A window gets one handle per sash that opens with a handle (a passive sash and a fixed field have none). The first handle is the base one and is included in the window price by default; for the others the customer sees the surcharge in the configurator. The margin is added to the whole window at the end.', handleColor: 'Handle colour', customColor: 'Custom colour …', customShort: 'Custom', choosePhoto: 'Choose a photo', changePhoto: 'Replace', handlePhotoRemoveMsg: (n: string) => `The photo of handle "${n}" is removed the next time you save the price list. The drawn handle is shown instead.`,
    handleName: 'Handle', handleKey: 'Key', handleKeyYes: 'Locks with a key', handleCost: 'Purchase price', perHandle: 'pc', addHandle: 'Add handle',
    glassDescPh: 'e.g. 4/16/4, economical',
    sillTitle: 'Which window sills do you offer?', sillHint: 'For every sill enter the purchase price per metre and the standard width. The sill length is made up of the window width and the overhang on both sides. In the configurator the customer only picks the look of the sill; the width is the standard one. You can change the real width when finalising the quote. The margin is added to the whole window at the end.',
    sillUnit: 'Priced', sillPerM: 'Per metre', sillPerM2: 'Per square metre', sillDepth: 'Standard width', sillThick: 'Thickness', sillOverhang: 'Side overhang of the sill',
    sillOverhangHint: 'Set how many millimetres the sill reaches past the window width on each side. With a window 1300 mm wide and a 30 mm overhang, the sill is 1360 mm long in total.',
    sillPerMHint: 'The price per metre is for the standard width. A wider or narrower sill changes it in proportion.', sillPerM2Hint: 'The price comes from the length and width of the sill. A wider or narrower sill changes the area.',
    sillInner: 'Inside sills', sillOuter: 'Outside sills', sillName: 'Sill', sillCost: 'Purchase price', sillDescPh: 'e.g. With end caps, polished edge.', addSillInner: 'Add inside sill', addSillOuter: 'Add outside sill', sillMaterial: 'Material',
    sillMaterials: { none: 'No material', pvc_white: 'PVC, white', pvc_oak: 'PVC, oak decor', pvc_anthracite: 'PVC, anthracite', pvc_marble: 'PVC, marble look', hpl_white: 'HPL (Werzalit), white', hpl_marble: 'HPL (Werzalit), marble look', agglo_white: 'Artificial stone, white', agglo_beige: 'Artificial stone, beige', agglo_grey: 'Artificial stone, grey', wood_oak: 'Wood, oak', wood_walnut: 'Wood, walnut', granite: 'Granite, grey', granite_dark: 'Granite, dark', marble: 'Marble', alu_white: 'Aluminium, white', alu_silver: 'Aluminium, silver', alu_anthracite: 'Aluminium, anthracite', alu_brown: 'Aluminium, brown' } as Record<string, string>, quickAdd: 'Quick add:', addPicture: 'Add a picture',
    sampleTitle: 'The configurator is filled with sample prices.', sampleText: 'Check them and change them to your own purchase prices before you publish the configurator. This notice will disappear once you save the configurator for the first time.',
    shadeTitle: 'Which shading and insect screens do you offer?', shadeHint: 'Enter the purchase prices of shading and insect screens. Choose how the price is counted: per window or per opening sash. The price is the sum of four parts. The fixed amount covers the drive and end parts. The price per metre of width covers the box. The price per metre of height covers the guides. The price per m² covers the slats or the mesh. Per sash, the price is counted for every opening sash. Leave at 0 what you do not need. The lowest sale price is for small windows. The customer never pays less than this price. An insect screen can be built into the box of a shading. Then the box and guides are not counted twice, the "built into a shading" price applies. In the configurator the customer picks a shading and an insect screen or none. They also see the surcharge. The margin is added to the whole window at the end.',
    shadeShades: 'Shading', shadeScreens: 'Insect screens', shadeNamePh: 'e.g. External blinds', screenNamePh: 'e.g. Framed insect screen', shadeDrawing: 'Picture', shadeUnit: 'Counted', shadeCostM2: 'Per m²',
    allowsScreen: 'An insect screen can be built in', allowsScreenHint: 'The screen shares the box and guides with the shading, so it costs less. Applies to screens marked "Can be built into a shading" below.', canIntegrate: 'Can be built into a shading', canIntegrateHint: 'When the customer picks a shading that takes a built-in screen, the lower price below applies, since the box and guides are already paid with the shading.',
    installTitle: 'Which kinds of installation do you offer?',
    installHint: 'Enter sale prices without VAT. No margin is added to them. The installation price of one window has two parts: a fixed amount per window and an amount that depends on the window size. The size can be measured by the perimeter, the width or the area of the window. Example: a 1.2 × 1.4 m window has a perimeter of 5.2 m. At 20 € per window and 6 € per metre of perimeter the installation costs 20 + 6 × 5.2 = 51.20 €. Leave at 0 what you do not need. In the configurator the customer picks one type of installation. The first one in the list is preselected.',
    servicePerWindow: 'Per window', servicePerMetre: 'Per metre of window perimeter', serviceFlat: 'Flat per quote', servicePerPiece: 'Price per piece',
    serviceBasis: 'On top of that', serviceAmount: 'Amount',
    serviceBases: { flat: 'Flat per quote', perimeter: 'Per window perimeter', width: 'Per window width', m2: 'Per window area' } as Record<string, string>,
    perItemLabel: 'Charged', perItems: { window: 'For every window', sill: 'For every chosen sill', shade: 'For every chosen shading', screen: 'For every chosen insect screen' } as Record<string, string>,
    finishTitle: 'Which finishing work do you offer?',
    finishHint: 'Enter sale prices without VAT, no margin is added to them. The price is worked out like installation: the amount per window + the amount per metre × the window perimeter. Leave at 0 what you do not need. The customer picks items charged per window. Items charged for every chosen sill, shading or insect screen are added automatically when the customer picks an installation, and count only the pieces they picked.',
    finishNamePh: 'e.g. Plastering the reveals', finishDescPh: 'e.g. The reveals are plastered after installation.', addFinish: 'Add finishing work',
    transportTitle: 'How much do you charge for delivery and disposal?',
    transportHint: 'Enter sale prices without VAT. No margin is added to them. Every item has an amount per window and one more amount on the basis you pick. The basis can be a flat amount, charged once per quote, or the perimeter, width or area of the window. Leave at 0 what you do not need. The customer picks in the configurator what they need.',
    transportNamePh: 'e.g. Delivery to the site', transportDescPh: 'e.g. We deliver the windows to your address.', addTransport: 'Add transport or disposal',
    installNamePh: 'e.g. Standard installation', installPrice: 'Sale price', installUnit: 'Counted', addInstall: 'Add installation',
    installUnits: { perimeter: 'Per metre of window perimeter', piece: 'Per window' } as Record<string, string>,
    installDescPh: 'e.g. The window is fixed with anchors, the gap is filled with PU foam.', installFirst: 'Picked in advance',
    removalTitle: 'Which kinds of removal do you offer?',
    removalHint: 'Enter sale prices without VAT, no margin is added to them. The price is worked out like installation: the amount per window + the amount per metre × the window perimeter. Leave at 0 what you do not need. The customer picks in the configurator whether they need removal and which, none is picked in advance. Disposal of old windows goes in step 14.',
    removalNamePh: 'e.g. Removing old windows', addRemoval: 'Add removal', removalDescPh: 'e.g. Old windows are taken out carefully so the wall is damaged as little as possible.',
    integratedTitle: 'Purchase price of the screen when built into a shading (count only the extra parts the screen adds: mesh, bar …)',
    shadeFixed: 'Fixed amount', shadePerW: 'Per metre of width', shadePerH: 'Per metre of height',
    shadeFixedSash: 'Fixed amount per sash', shadePerWSash: 'Per metre of sash width', shadePerHSash: 'Per metre of sash height', shadeCostM2Sash: 'Per m² of sash', shadeMin: 'Lowest sale price per window',
    shadeUnits: { m2: 'Per window', sash: 'Per sash' } as Record<string, string>,
    shadeIcons: { blinds: 'Blinds', roller: 'Roller shutter', pleated: 'Pleated blind', screen: 'Framed screen', screen_roll: 'Roll-up screen', screen_pleated: 'Pleated screen', none: 'No picture' } as Record<string, string>,
    shadeColTitle: 'Shading colours', shadeColHint: 'The colours the customer can choose from. No extra charge. If you leave the list empty, the default colours are offered.', shadeColDefault: 'The default colours are offered now. Add your own or one of the suggested ones and the list becomes yours.', shadeColName: 'Colour name', shadeColCode: 'RAL code (optional)', shadeColAdd: 'Add colour', shadeColRemove: 'Remove colour', shadeColNeedName: 'Enter a colour name.', shadeColReset: 'Back to the default colours',
    shadeDescPh: 'e.g. 80 mm slats, manual belt drive.', addShade: 'Add shading', addScreen: 'Add insect screen',
    shadePhotoRemoveMsg: (n: string) => `The photo of "${n}" is removed the next time you save the price list. The drawing is shown instead.`,
    sillPhotoRemoveMsg: (n: string) => `The photo of sill "${n}" is removed the next time you save the price list. The drawing is shown instead.`, customerSeesIncluded: 'Customer sees: Included',
    customerSees: (v: string) => `Customer sees on a double window 1200 × 1400 mm: ${v} (with margin)`,
    exDataGlass: 'Base glass', exDataHandle: 'Standard handle', exSrcGlass: 'step 6, first glass', exSrcHandle: 'step 7, first handle',
    hwTitle: 'What are the additional hardware costs?', exTitle: 'Example',
    exIntro: (w: string, h: string, prof: string) => `Double window ${w} × ${h} mm without a mullion: left passive sash without a handle, right sash tilt & turn, profile ${prof}.`, exNoProfile: '(add a profile in step 3 first)',
    exOpening: 'Opening for a sash', exWide: 'wide', exHigh: 'high', exSashSize: 'Sash size', exPerimeterL: 'Sash perimeter', exData: 'Data used', exCalc: 'Calculation', exStepSize: 'Sash size', exStepPassive: 'Left sash hardware (passive, no handle)', exStepTt: 'Right sash hardware (tilt & turn)', exStepTotal: 'Hardware of the whole window',
    exFixedPart: 'Fixed amount', exOpenW: 'Opening width', exOpenH: 'Opening height', exSashW: 'Sash width', exSashH: 'Sash height', exMetrePart: 'Amount for the perimeter', exSashTotal: 'Sash hardware', exDataWindow: 'Window size', exDataFrame: 'Visible width of the frame', exDataOverlap: 'Sash overlap over the frame (each side)',
    exDataPassive: 'Passive sash hardware', exDataTt: 'Tilt & turn sash hardware', exSrcExample: 'chosen for the example',
    exDataProfileM: 'Purchase prices of the profile', exDataLabour: 'Labour (frame + 2 sashes)', exSrcLast: 'step 10',
    exStepHw: 'Hardware of the window', exStepCost: 'Cost of material and labour', exStepPrice: 'Window price',
    exWasteNote: (w: string) => `Profile lengths include ${w}% waste. Colour white, no surcharge.`, exNoVat: 'excl. VAT',
    exWords3: (per: string, hw: string, cost: string, m: string, price: string, lm: string) => `From the window size the app works out the lengths of the frame, sashes and beads and the glass area. Each sash has a ${per} m perimeter; the hardware of both sashes costs ${hw} €. Profiles, glass, hardware and labour add up to a cost of ${cost} €. A ${m}% margin is added to the material and a ${lm}% margin to the labour, so the window price is ${price} € excl. VAT. This is how the app prices every window in the configurator.`,
    exSrcProfile: (p: string) => `step 3, profile ${p}`, exSrcFixed: 'fixed value of the calculation', exSrcTable: (row: string) => `table above, row "${row}"`,
    exWindow: 'Hardware of the window', exTiltSash: 'Passive sash hardware', exTtSash: 'Tilt & turn sash hardware',
    exWords2: (fw: string, ov: string, per: string, tilt: string, tt: string, tot: string) => `The window has no mullion, so only the frame on both sides (${fw} mm) is taken off the width and the sashes share the rest; the frame top and bottom is taken off the height. A sash is ${ov} mm larger than its opening on every side because it overlaps the frame, so each sash has a ${per} m perimeter. The left sash is passive: no handle, locked with bolts, it opens only after the right one. The hardware is worked out per sash with the prices of its opening: passive sash ${tilt} €, tilt & turn sash ${tt} €. The window's hardware is the sum, ${tot} €. This is a cost; the margin is added to the whole window.`, exFormulaL: 'Sash hardware', exPerM: 'amount per metre', exPerimeter: 'sash perimeter', exSash: 'Sash', exHw: 'Sash hardware',
    exWords: (fx: string, pm: string, per: string, tot: string) => `Every sash gets the fixed amount of ${fx} €, then ${pm} € for every metre of its perimeter. A sash with a ${per} m perimeter therefore has hardware worth ${tot} €. A double window has two sashes, so the hardware is worked out per sash and added up. The amount is a cost; the margin is added to the whole window.`, hwIntro: 'Enter the additional costs of the hardware. You can set a fixed amount per sash and an extra amount per metre of the sash perimeter. Enter cost prices only; they are added to the purchase prices of the profiles. The margin is added to the whole window at the end.', perSash: 'sash', hwOpening: 'Opening', hwFixed: 'Fixed', hwPerM: 'Per metre of sash perimeter', hwHint: 'Sash hardware = fixed amount + price × sash perimeter. Example: a 130 × 150 cm sash has a 5.6 m perimeter; at 20 € + 1 €/m the hardware is 25.60 €. A passive sash is the second sash of a double window without a mullion (no handle).', hw: { tilt_turn: 'Tilt & turn', turn: 'Turn only', tilt: 'Tilt only', passive: 'Passive sash (no handle)', slide_window: 'Sliding window', slide: 'Tilt and slide wall', lift_slide: 'Lift & slide wall' },
    glassM2: 'Base glass', labourWindow: 'How much is your fixed cost per frame?', labPart: 'Part of the window', labFixed: 'Fixed cost', labPerM: 'Variable cost per metre', labFrame: 'Frame', labSash: 'Sash', labField: 'Fixed glass', labFieldHint: 'Glass without a sash, set straight into the frame. Enter the cost of fitting and sealing one such pane.', labBar: 'Transom or mullion', perFrame: 'frame', perPiece: 'piece', labourM2Hint: 'Labour that depends on the size of the window. Counted per square metre of the whole window.', labourFrameM: 'How much is your variable cost per metre of frame?', labourSash: 'How much is your fixed cost per individual sash?', labourSashM: 'How much is your cost per metre of sash?', labourParts: 'Parts', labourField: 'How much is your cost for each pane that does not open?', labourBar: 'How much is your cost per transom or mullion?', labourWhole: 'Window', labourM2: 'How much is your additional labour cost per square metre of the window?', labourGroup: 'Labour costs without margin', labourExFrame: (f: string, m: string, t: string) => `Example: if the fixed cost is ${f} € and the variable cost is ${m} € per metre, a frame 4 m long costs ${t} € in total.`, labourHint: 'Enter your fixed and variable costs for each part of the window. Fixed costs are charged per piece, variable costs per metre. If both are set, they are added together: the fixed cost plus the variable cost for the metres of the window.', labourFrame: 'Frame', labourSashes: 'Sashes', marginGroup: 'Waste and margin', waste: 'Share of profile wasted when cutting', wasteHint: 'The share of the bought profile that is left as offcut when cutting.', marginHint: 'Added on top of the purchase price of profiles, hardware, glass, handles, shelves and shading. At a 45 % margin and a profile purchase price of 100 €, the sale price is 145 €.', labourMarginHint: 'Added on top of the labour costs above. At a 45 % margin and labour costs of 100 €, the sale price is 145 €.', margin: 'Margin on the window material', labourMargin: 'Margin on labour', bothSides: 'Colour both sides',
    calc: 'Costing', cost: 'Cost', marginLine: 'Material margin', labourMarginLine: 'Labour margin', windowPrice: 'Window price',
    s4: 'Which colours are the profiles in?', s4hint: 'Choose the colours you offer for every material. The surcharge is a percentage of the purchase price of the profiles. If the window is coloured on one side only, the one-side surcharge applies; if it is coloured on both sides, the both-sides surcharge applies. Example: a 15 % surcharge on profiles worth 100 € comes to 15 €.',
    colorCount: (n: number) => `${n} ${n === 1 ? 'colour' : 'colours'}`, showColors: 'Colours',
    colorName: 'Colour', colorCode: 'Code', badRal: (c: string) => `"${c}" is not a RAL colour. Check the code or pick the colour by clicking the swatch.`, ralHint: 'Type a RAL code (e.g. RAL 7016) and the swatch takes its colour. Or click the swatch to pick a colour.', colorOne: 'Surcharge, one side', colorBoth: 'Surcharge, both sides', addColor: 'Add colour …', ownColor: 'Own colour', colorsNoMaterial: 'Choose a material in step 3 first.',
    s2: 'Which materials are your windows made of?', s2hint: 'Select the materials and create the profiles you offer under each. For every profile enter the purchase prices per metre and the minimum price of a window for smaller windows.',
    matName: 'Profile name', matNamePh: 'e.g. PVC 82 mm, 7 chambers', perM2: 'Price per m²', minPrice: 'Minimum window price',
    description: 'Description for customers', descriptionPh: 'e.g. Uw up to 0.75 W/m²K, passive-house ready', addProfile: 'Add profile', removeProfile: 'Remove profile', removeTitle: 'Remove the profile?', removeItemTitle: 'Remove it?', removeItemMsg: (n: string) => n.trim() ? `"${n.trim()}" is removed the next time you save the configurator.` : 'The row is removed from the price list the next time you save the price list.', photoRemoveMsg: (n: string) => `The picture of profile "${n}" is removed right away.`,
    removeMsg: (n: string) => `Profile "${n}" is permanently removed from the price list only when you save it. Sent quotes stay as they are.`, minTitle: 'Minimum sale price of a window excl. VAT', minHint: 'Set the lowest sale price of a window that uses this profile. If the calculated final price of a smaller window is lower, this price is used.',
    metrePricesHint: 'Enter the purchase prices of the profiles per metre, excl. VAT.', widthsHint: 'The visible width is how wide the profile looks from the front, in millimetres. From these widths the app works out the sashes and the glass of every window, so you enter them only once per profile. The frame and the sash are taken off on all four sides, the mullion once for every mullion.', frameWHint: 'The distance from the outer edge of the frame to the inner clear opening.', sashWHint: 'The distance from the outer edge of the sash to the glass.', mullionWHint: 'The full width of a mullion or transom between two sashes.', showExample: 'Show example', overlapW: 'Sash overlap', overlapWHint: 'How far the sash covers the frame on each side. Usually 6 to 10 mm.', exWidthsTitle: (w: number, h: number) => `Example: a ${w} × ${h} mm window with one sash`, exColPart: 'Part of the window', exColWidth: 'Width (mm)', exColHeight: 'Height (mm)', exArea: (m: string) => `Glass area: ${m} m²`, exStep1: 'Clear opening in the frame', exStep2: (ov: number) => `Sash (overlap ${ov} mm)`, exStep3: 'Visible glass', exStep4: (r: number) => `Glass (${r} mm into the rebate on each side)`, exWidthsNote: (mw: number) => `In a window with several sashes, ${mw} mm is also taken off the clear opening for every mullion and the rest is split between the sashes. A fixed part has no sash, so its glass is the clear opening plus the rebate. The glass rebate is set in the Glass step.`, usedFor: 'Used for', usedForTitle: 'For which products do you offer this profile?', usedForHint: 'Customers get the profile only for the selected groups, at these prices.', colProfile: 'Profile', colFrame: 'Frame €/m', colSash: 'Sash €/m', colMullion: 'Mullion €/m', colBead: 'Bead €/m', colUsedFor: 'Used for', allProducts: 'All products', noProducts: 'Nowhere', editProfile: 'Edit', showProfiles: 'Profiles',
    profileCount: (n: number) => `${n} ${n === 1 ? 'profile' : 'profiles'}`,
    priceLine: (f: string, s2: string, m2: string) => `frame ${f}/m · sash ${s2}/m · mullion ${m2}/m`,
    profilesLine: (names: string) => `Profiles: ${names}`, noProfile: 'No profile is selected for this group. Add one in step 3.', isBase: 'Base profile', moreThan: (pct: number, base: string) => `${pct}% dearer than profile ${base}`, photo: 'Upload picture', photoChange: 'Replace picture', photoRemove: 'Remove picture', photoHint: 'Cross-section or photo of the profile. Without one a drawing is shown.',
    add: 'Add', name: 'Name', price: 'Price', dflt: 'Default', quick: 'Quick add:', remove: 'Remove',
    save: 'Save', saved: 'Saved', unsaved: 'Unsaved changes', saveProfile: 'Save profile', nameNeeded: 'Enter the profile name, then you can save it.',
    example: 'Example', exampleText: (shape: string, mat: string, price: string) => `${shape}, ${mat}, 1200 × 1400 mm: ${price}`,
    preview: 'Price preview', live: 'live', width: 'Width', height: 'Height', totalNet: 'Total excl. VAT', previewHint: 'Default choices are included. This is the price the customer sees in the configurator.',
  },
}

function sectionsFor(lang: 'sl' | 'en'): Section[] {
  const sl = lang === 'sl'
  return [
    { group: 'color', title: sl ? 'Barve' : 'Colours', hint: sl ? 'Za koliko barva zviša ceno okna na m² (bela je običajno brez doplačila).' : 'How much a colour adds to the window price per m² (white is usually free).',
      units: ['m2', 'percent'], single: true,
      presets: [{ name: 'Bela', pricing: 'm2', price: 0, swatch: '#ffffff' }, { name: 'Antracit', pricing: 'm2', price: 35, swatch: '#383e42' }, { name: 'Zlati hrast', pricing: 'm2', price: 45, swatch: '#b5763a' }, { name: 'Orehov les', pricing: 'm2', price: 45, swatch: '#6b4a2e' }, { name: 'Črna', pricing: 'm2', price: 40, swatch: '#1d1d1d' }] },
    { group: 'glass', title: sl ? 'Steklo' : 'Glass', hint: sl ? 'Doplačilo za steklo na m² okna.' : 'Glass surcharge per m² of window.',
      units: ['m2'], single: true,
      presets: [{ name: 'Dvoslojno Ug 1,1', pricing: 'm2', price: 0 }, { name: 'Troslojno Ug 0,6', pricing: 'm2', price: 45 }, { name: 'Varnostno steklo', pricing: 'm2', price: 85 }] },
    { group: 'handle', title: sl ? 'Kljuke' : 'Handles', hint: sl ? 'Cena na kos okna.' : 'Price per window.',
      units: ['piece'], single: true,
      presets: [{ name: 'Standardna kljuka', pricing: 'piece', price: 0 }, { name: 'Kljuka s ključem', pricing: 'piece', price: 28 }] },
    { group: 'sill', title: sl ? 'Police' : 'Sills', hint: sl ? 'Police se običajno računajo na tekoči meter širine okna.' : 'Sills are usually priced per metre of window width.',
      units: ['width', 'piece'], single: false,
      presets: [{ name: 'Notranja polica PVC', pricing: 'width', price: 38 }, { name: 'Zunanja ALU polica', pricing: 'width', price: 42 }] },
    { group: 'shading', title: sl ? 'Senčila in komarniki' : 'Shading and insect screens', hint: sl ? 'Žaluzije in rolete na m², komarniki na kos.' : 'Blinds per m², insect screens per piece.',
      units: ['m2', 'piece', 'width'], single: false,
      presets: [{ name: 'Zunanje žaluzije', pricing: 'm2', price: 160 }, { name: 'Rolete', pricing: 'm2', price: 120 }, { name: 'Komarnik', pricing: 'piece', price: 65 }] },
    { group: 'installation', title: sl ? 'Montaža' : 'Installation', hint: sl ? 'Montaža na tekoči meter obsega okna 2 × (širina + višina) ali na kos. Stranka izbere eno.' : 'Installation per metre of perimeter 2 × (width + height) or per piece. The customer picks one.',
      units: ['perimeter', 'piece'], single: true,
      presets: [
        { sample: true, name: 'Klasična montaža', pricing: 'perimeter', price: 6, price_piece: 20, description: 'Okno pritrdimo s sidri, režo med oknom in zidom zapolnimo s PU peno.' },
        { sample: true, name: 'RAL montaža', pricing: 'perimeter', price: 12, price_piece: 25, description: 'Montaža po smernicah RAL: notranji parozaporni in zunanji paroprepustni trak. Spoj ostane suh in tesen, primerno za nizkoenergijske hiše.' },
        { name: 'Montaža z ekspandirnim trakom', pricing: 'perimeter', price: 15, price_piece: 25, description: 'Rego zatesnimo z večfunkcijskim trakom, ki se razširi in zatesni vse tri sloje: znotraj, na sredini in zunaj.' },
        { name: 'Montaža v izolacijo (pasivna)', pricing: 'perimeter', price: 20, price_piece: 60, description: 'Okno na konzolah pomaknemo v sloj fasadne izolacije in zatesnimo s trakovi. Za pasivne in nizkoenergijske hiše.' },
      ] },
    { group: 'removal', title: sl ? 'Demontaža' : 'Removal', hint: sl ? 'Demontaža starih oken, na tm obsega ali na kos.' : 'Removing old windows, per metre of perimeter or per piece.',
      units: ['perimeter', 'piece'], single: false,
      presets: [
        { sample: true, name: 'Demontaža starih oken', pricing: 'perimeter', price: 3, price_piece: 10, description: 'Stara okna previdno odstranimo, da se zid in špalete čim manj poškodujejo.' },
        { sample: true, name: 'Demontaža starih senčil', pricing: 'perimeter', price: 2, price_piece: 10, description: 'Odstranimo stare rolete ali žaluzije skupaj z omarico in vodili.' },
      ] },
    { group: 'finishing', title: sl ? 'Zaključna dela' : 'Finishing', hint: sl ? 'Obdelava špalet, montaža polic …' : 'Reveal finishing, fitting sills …',
      units: ['perimeter', 'width', 'piece'], single: false,
      presets: [
        { sample: true, name: 'Montaža zaključnih letvic, silikoniranje, manjše kitanje', pricing: 'perimeter', price: 3.44, description: 'Rego med oknom in zidom zaključimo z letvicami in silikonom, manjše poškodbe zakitamo.' },
        { sample: true, name: 'Kitanje pod polico', pricing: 'perimeter', price: 0, price_piece: 6.58, per_item: 'sill', description: 'Prostor pod polico zapolnimo in zakitamo.' },
        { sample: true, name: 'Montaža polic', pricing: 'perimeter', price: 0, price_piece: 9.16, per_item: 'sill', description: 'Montaža notranje ali zunanje police.' },
        { sample: true, name: 'Montaža predokenskih rolet', pricing: 'perimeter', price: 0, price_piece: 15.74, per_item: 'shade', description: 'Montaža rolete z omarico pred oknom.' },
        { sample: true, name: 'Montaža fiksnih komarnikov', pricing: 'perimeter', price: 0, price_piece: 4.58, per_item: 'screen', description: 'Namestitev fiksnega komarnika na okno.' },
        { name: 'Zidarska obdelava špalet', pricing: 'perimeter', price: 12, description: 'Špalete po montaži zidarsko obdelamo in pripravimo za pleskanje.' },
      ] },
    { group: 'transport', title: sl ? 'Prevoz in odvoz' : 'Transport and disposal', hint: sl ? 'Na okno in še pavšal na ponudbo ali po obsegu, širini ali kvadraturi oken.' : 'Per window plus a flat amount per quote or per perimeter, width or area of the windows.',
      units: ['flat', 'perimeter', 'width', 'm2'], single: false,
      presets: [
        { sample: true, name: 'Dostava na objekt', pricing: 'flat', price: 50, description: 'Okna pripeljemo na vaš naslov.' },
        { sample: true, name: 'Odvoz starih oken na deponijo', pricing: 'perimeter', price: 1.5, price_piece: 10, description: 'Stara okna odpeljemo in oddamo na deponijo.' },
      ] },
  ]
}

/** Used by the onboarding: show only some steps of the price list, without the page header and save bar. */
export interface PriceListEmbed { steps: number[]; saveRef: { current: (() => Promise<boolean>) | null } }
const StepsShown = createContext<number[] | null>(null)

export default function PriceListSetupPage({ embed }: { embed?: PriceListEmbed } = {}) {
  const { company, hasPerm, loading: permLoading } = useCompany()
  const { lang } = useLanguage()
  const T = TXT[lang]
  const L = WL[lang]
  const sections = useMemo(() => sectionsFor(lang), [lang])
  const canEdit = hasPerm('price_list', 'create')
  const cur = company?.currency ?? 'EUR'

  const [shapes, setShapes] = useState<ShapeRow[]>([])
  const [profiles, setProfiles] = useState<ProfileRow[]>([])
  const [matOn, setMatOn] = useState<Record<string, boolean>>({})
  const [removedProfiles, setRemovedProfiles] = useState<string[]>([])
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [options, setOptions] = useState<OptionRow[]>([])
  const [pricing, setPricing] = useState<PricingSettings>(pricingFrom(null))
  // a new shading colour being typed
  const [newShade, setNewShade] = useState<{ name: string; hex: string; code: string }>({ name: '', hex: '#8b9094', code: '' })
  /** the price list was never saved: everything shown is a sample */
  const [isSample, setIsSample] = useState(false)
  const [openSash, setOpenSash] = useState<string | null>(null)
  const [variantTab, setVariantTab] = useState<Record<string, string>>({})
  const [openMat, setOpenMat] = useState<Record<string, boolean>>({})
  // only one profile is ever open, so there is one form on screen and everything else stays a compact row
  const [openProf, setOpenProf] = useState<Record<string, boolean>>({})
  /** the profile just added: marked for a moment so the new row is easy to find */
  const [flashProf, setFlashProf] = useState<string | null>(null)
  // the worked example under the profile widths: shown until the user hides it
  const [hideWidthsEx, setHideWidthsEx] = useState(false)
  const [profileToRemove, setProfileToRemove] = useState<ProfileRow | null>(null)
  /** any other row with a bin: asks first, then removes (saved with the price list) */
  const [pendingRemove, setPendingRemove] = useState<{ name: string; run: () => void; msg?: string } | null>(null)
  const askRemove = (name: string, run: () => void, msg?: string) => setPendingRemove({ name, run, msg })
  const [openColors, setOpenColors] = useState<Record<string, boolean>>({})
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  const toggleFold = (k: string) => setFolds(f => {
    // opening a step shows everything inside it: the materials come back expanded, with their profiles listed
    if (!f[k]) setOpenMat({})
    return { ...f, [k]: !f[k] }
  })
  const [removed, setRemoved] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => { if (company) load() }, [company?.id])
  async function load() {
    if (!company) return
    const [s, t, o, c] = await Promise.all([
      supabase.from('window_systems' as any).select('*').eq('company_id', company.id).order('sort_order'),
      supabase.from('window_types' as any).select('*').eq('company_id', company.id).order('sort_order'),
      supabase.from('window_options' as any).select('*').eq('company_id', company.id).eq('is_active', true).order('sort_order'),
      supabase.from('companies').select('window_pricing').eq('id', company.id).single(),
    ])
    const sys = (s.data ?? []) as unknown as WindowSystem[]
    const typ = (t.data ?? []) as unknown as WindowType[]
    const opt = (o.data ?? []) as unknown as WindowOption[]
    const starterType = (tpl: WindowTemplate) => STARTER.types.find(x => x.template === tpl)
    setShapes(TEMPLATES.map(tpl => {
      const row = typ.find(x => x.template === tpl)
      const st = starterType(tpl)
      return {
        id: row?.id, template: tpl, on: !!row && row.is_active !== false, name: row?.name ?? st?.name ?? L.templates[tpl],
        surcharge: row ? Number(row.surcharge_pct ?? 0) : st ? Math.round((st.factor - 1) * 100) : 0,
        min_width: row?.min_width ?? 400, max_width: row?.max_width ?? st?.max_width ?? (isDoor(tpl) ? 2200 : 2400),
        min_height: row?.min_height ?? 400, max_height: row?.max_height ?? st?.max_height ?? (isDoor(tpl) ? 2500 : 1800),
      }
    }))
    // a profile keeps its key across a reload, so an open editor stays open after "Shrani profil"
    setProfiles(prev => sys.filter(x => (MATERIALS as string[]).includes(x.material)).map(x => ({
      key: prev.find(p => p.id === x.id)?.key ?? nk(), id: x.id, material: x.material, name: x.name, description: x.description ?? '',
      min: Number(x.min_price ?? 0) || null, image_url: x.image_url ?? null, applies_to: x.applies_to ?? null,
      // profiles without metre prices yet start from the sample prices of their material
      ...metreOrSample(x),
    })))
    {
      const rawPricing = (c.data as { window_pricing?: unknown } | null)?.window_pricing ?? company.window_pricing
      setIsSample(!rawPricing || typeof rawPricing !== 'object' || !('offer' in (rawPricing as object)))
      const pr = pricingFrom(rawPricing)
      // roof windows start from a sample range the supplier edits (saved with the price list)
      if (!pr.roof) pr.roof = sampleRoofCatalog()
      // glass packages and handles: start from samples; the base glass keeps the old single glass price
      if (!pr.glass?.length) pr.glass = sampleGlass(pr.glass_m2)
      if (!pr.handles?.length) pr.handles = sampleHandles()
      if (!pr.sills?.length) pr.sills = sampleSills()
      // older sills have no standard width yet: inside 250 mm, outside 180 mm (priced per metre, so the price stays the same)
      else pr.sills = pr.sills.map(x => ({ ...x, depth_mm: x.depth_mm || (x.side === 'inner' ? 250 : 180), thickness_mm: x.thickness_mm || (x.side === 'inner' ? 20 : x.thickness_mm ?? null) }))
      if (!pr.spacers?.length) pr.spacers = sampleSpacers()
      if (!pr.trims) pr.trims = sampleTrims()
      if (!pr.shading?.length) pr.shading = sampleShading()
      // 'per piece' is no longer offered: it is the same as per window with only a fixed amount
      pr.shading = pr.shading.map(x => x.unit === 'piece' ? { ...x, unit: 'm2', fixed: (x.fixed ?? 0) + x.cost, cost: 0 } : x)
      // insect screens drawn with the pleated-blind picture get their own pleated-screen picture
      pr.shading = pr.shading.map(x => x.kind === 'screen' && x.icon === 'pleated' ? { ...x, icon: 'screen_pleated' } : x)
      // per sash used to be one price per sash: it is the fixed amount per sash now
      pr.shading = pr.shading.map(x => x.unit === 'sash' && x.fixed === undefined && x.per_w === undefined ? { ...x, fixed: x.cost, cost: 0 } : x)
      // shadings saved before "built-in screen" existed: roller shutters allow it
      pr.shading = pr.shading.map(x => x.kind === 'shade' && x.allows_screen === undefined ? { ...x, allows_screen: x.icon === 'roller' } : x)
      // a shutter pulled by hand has a strap, and every roller shutter has a box: both were asked for nowhere before
      pr.shading = pr.shading.map(x => x.kind === 'shade' && (x.icon === 'roller' || x.icon === 'blinds') && x.box === undefined
        ? { ...x, strap: /ročn|jermen|trak/i.test(x.name), box: x.icon === 'roller', box_bevel_cost: 0 } : x)
      // the box takes its height from the opening: roller shutters saved before that get the usual box and adapter profile
      pr.shading = pr.shading.map(x => x.kind === 'shade' && x.icon === 'roller' && x.box && x.box_h === undefined ? { ...x, box_h: 165, adapter_m: x.adapter_m ?? 9.5 } : x)
      // built-in screen, strap and box on the wall exist only for roller shutters
      pr.shading = pr.shading.map(x => x.kind === 'shade' && x.icon !== 'roller' && (x.allows_screen || x.strap || x.box) ? { ...x, allows_screen: false, strap: false, box: false } : x)
      // profile colours per material: the usual ones to start with
      pr.colors = { ...(pr.colors ?? {}) }
      for (const m of MATERIALS) if (!pr.colors[m]) pr.colors[m] = sampleColors()
      // the most popular colours first (white, anthracite, oak …); own colours keep their order at the end
      const rank = (c: ProfileColor) => { const i = WINDOW_COLORS.findIndex(p => p.sl.toLowerCase() === c.name.trim().toLowerCase()); return i < 0 ? 999 : i }
      const latin: Record<string, string> = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'н': 'n', 'к': 'k', 'м': 'm', 'т': 't', 'х': 'x', 'у': 'y', 'в': 'v' }
      for (const m of Object.keys(pr.colors)) pr.colors[m] = pr.colors[m].map(c => ({ ...c, name: c.name.replace(/[\u0400-\u04FF]/g, ch => latin[ch] ?? ch) }))
      for (const m of Object.keys(pr.colors)) pr.colors[m] = [...pr.colors[m]].sort((x, y) => rank(x) - rank(y))
      // the finishing service that fits the strips: the one named after them, until the supplier picks another
      if (!pr.trim_service_id) pr.trim_service_id = opt.find(o => o.group_key === 'finishing' && /letv/i.test(o.name))?.id ?? null
      setPricing(pr)
    }
    setMatOn(Object.fromEntries(MATERIALS.map(m => [m, sys.some(x => x.material === m && x.is_active !== false)])))
    setRemovedProfiles([])
    setOptions(opt.map(x => ({ key: nk(), id: x.id, group_key: x.group_key, name: x.name, pricing: x.pricing, price: x.price == null ? null : Number(x.price), is_default: x.is_default, swatch: x.group_key === 'color' && /^#[0-9a-f]{6}$/i.test(x.description ?? '') ? x.description! : undefined, description: x.group_key === 'color' ? undefined : x.description ?? '', price_piece: x.price_piece == null ? 0 : Number(x.price_piece), per_item: (x.per_item ?? 'window') as PerItem }))
      // installation / removal: an amount per window plus per metre of perimeter (older per-window rows move over)
      .map(r => (r.group_key === 'transport' && r.pricing === 'piece') ? { ...r, pricing: 'flat' as OptionPricing, price_piece: (r.price_piece ?? 0) + (r.pricing === 'piece' ? r.price ?? 0 : 0), price: 0 } : r)
      .map(r => (r.group_key === 'installation' || r.group_key === 'removal' || r.group_key === 'finishing') && r.pricing !== 'perimeter'
        ? { ...r, pricing: 'perimeter' as OptionPricing, price_piece: (r.price_piece ?? 0) + (r.pricing === 'piece' ? r.price ?? 0 : 0), price: r.pricing === 'piece' ? 0 : r.price } : r))
    {
      // installation, removal and finishing start with sample kinds until the price list is saved with them once
      // (after that an empty list stays empty, because the supplier removed them on purpose)
      const rawPricing = (c.data as { window_pricing?: unknown } | null)?.window_pricing ?? company.window_pricing
      const seeded = !!rawPricing && typeof rawPricing === 'object' && !!(rawPricing as { services_seeded?: boolean }).services_seeded
      for (const g of ['installation', 'removal', 'finishing', 'transport'] as OptionGroup[]) {
        if (seeded || opt.some(x => x.group_key === g)) continue
        const sec = sections.find(x => x.group === g)!
        setOptions(xs => [...xs, ...sec.presets.filter(pr => pr.sample).map((pr, i) => ({ key: nk(), group_key: g, name: pr.name, pricing: pr.pricing, price: pr.price, price_piece: pr.price_piece ?? 0, ...(pr.per_item ? { per_item: pr.per_item } : {}), is_default: g === 'installation' && i === 0, description: pr.description ?? '' }))])
      }
    }
    setRemoved([]); setDirty(false); setLoading(false)
  }

  const touch = () => setDirty(true)
  const setProfile = (key: string, patch: Partial<ProfileRow>) => { setProfiles(xs => xs.map(x => x.key === key ? { ...x, ...patch } : x)); touch() }
  const newProfile = (m: WindowMaterial): ProfileRow => ({ key: nk(), material: m, name: L.materials[m], description: '', min: null, image_url: null, applies_to: null, ...metreOrSample({ material: m }) })
  // a door / sliding / special shape is offered only while its product group is switched on
  const catOn = (t: WindowTemplate) => !isDoor(t) && t !== 'special' ? true : t === 'special' ? pricing.offer.special : t === 'psk' || t === 'lift_slide' ? pricing.offer.sliding : pricing.offer.doors
  /** Windows and balcony doors in the price list: type (sashes) → top light / bottom part → opening types. */
  function builder(kind?: BuilderKind) {
    const offer = pricing.offer
    const door = kind === 'door'
    const sashList = (door ? offer.doorSashes : offer.sashes) ?? [1, 2, 3]
    const setSashList = (list: number[]) => setOffer(door ? { doorSashes: list } : { sashes: list })
    const rowH = door ? 2200 : 1300
    return (<>
      {groupProfiles(door ? 'doors' : 'windows')}
              <div className="space-y-5">
              {/* every window type is a row; its openings open right underneath it */}
              <div>
                <div className="text-xs font-medium text-[#6b6b6b] mb-2">{T.sashCount}</div>
                <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  {[1, 2, 3].map(n => {
                    const ok = offerKey(n, kind)
                    const on = sashList.includes(n)
                    const variants = allVariants(n, offer, kind)
                    const off = offer.variantsOff?.[ok] ?? []
                    const setOff = (keys: string[]) => setOffer({ variantsOff: { ...(offer.variantsOff ?? {}), [ok]: keys } })
                    const onCount = variants.filter(v => !off.includes(v.key)).length
                    const bandKeys = bandKeysFor(n, kind)
                    const bandsPicked = (offer.bands?.[ok] ?? bandKeys).filter(k => bandKeys.includes(k as BandKey))
                    const setBands = (keys: string[]) => setOffer({ bands: { ...(offer.bands ?? {}), [ok]: keys } })
                    const open = on && openSash === ok
                    const drawW = door ? (n === 1 ? 1000 : 700 * n) : n === 1 ? 1200 : 500 * n + 200
                    return <div key={n} className={cn(on ? 'bg-white' : 'bg-gray-50/60')}>
                      <div className="flex items-center gap-4 px-4 py-3">
                        <button type="button" disabled={!canEdit} onClick={() => setSashList(on ? sashList.filter(x => x !== n) : [...sashList, n].sort())}
                          className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', on ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
                          {on && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                        </button>
                        <RowPic spec={makeSpec(n, 'none', 'none', 'fixed')} width={door ? drawW : n === 1 ? 1200 : 500 * n + 200} height={rowH} />
                        <div className="flex-1 min-w-0">
                          <div className={cn('text-sm font-medium', on ? 'text-gray-900' : 'text-gray-500')}>{door ? T.nDoor(n) : T.nSash(n)}</div>
                          {on && <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{T.rowSummary(bandsPicked.length, onCount, variants.length, bandKeys.length)}</div>}
                        </div>
                        {on && <button type="button" onClick={() => { setOpenSash(open ? null : ok); setVariantTab({}) }}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-gray-900 hover:bg-gray-100 transition-colors">
                          {open ? T.hideOpenings : T.showVariants}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
                        </button>}
                      </div>
                      {open && <div className="px-4 pb-4">
                        <div className="ml-[9px] pl-[25px] border-l-2 border-gray-200 space-y-6">
                          {/* top light / bottom panel: one row each with a tick; its arrow opens the variants of that shape */}
                          <div>
                            <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                              <AllRow all={bandsPicked.length === bandKeys.length} some={bandsPicked.length > 0} disabled={!canEdit}
                                onToggle={() => bandsPicked.length === bandKeys.length ? setBands([]) : (setBands([...bandKeys]), setOff([]))}
                                label={T.bandsFor} count={T.ofCount(bandsPicked.length, bandKeys.length)} />
                              {bandKeys.map(k => {
                                const sel = bandsPicked.includes(k)
                                const list = variants.filter(v => v.band === k)
                                const onN = list.filter(v => !off.includes(v.key)).length
                                const isOpen = sel && variantTab[ok] === k
                                const keys = list.map(v => v.key)
                                return <div key={k} className={cn(sel ? 'bg-white' : 'bg-gray-50/60')}>
                                  <div className="flex items-center gap-4 px-4 py-3">
                                    <button type="button" disabled={!canEdit} onClick={() => setBands(sel ? bandsPicked.filter(x => x !== k) : [...bandsPicked, k])}
                                      className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', sel ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
                                      {sel && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                                    </button>
                                    <RowPic spec={makeSpec(n, BAND_SHAPE[k][0], BAND_SHAPE[k][1], 'fixed')} width={drawW} height={rowH} slim={false} />
                                    <div className="flex-1 min-w-0">
                                      <div className={cn('text-sm font-medium', sel ? 'text-gray-900' : 'text-gray-500')}>{T.bandLabel[k]}</div>
                                      {sel && <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{T.versionsCount(onN, list.length)}</div>}
                                    </div>
                                    {sel && <button type="button" onClick={() => setVariantTab(t => ({ ...t, [ok]: isOpen ? '' : k }))}
                                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-gray-900 hover:bg-gray-100 transition-colors">
                                      {isOpen ? T.hideOpenings : T.showVersions}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isOpen && 'rotate-180')} />
                                    </button>}
                                  </div>
                                  {isOpen && <div className="px-4 pb-4">
                                    <div className="ml-[9px] pl-[25px] border-l-2 border-gray-200 space-y-4">
                                      <AllRow plain all={onN === list.length} some={onN > 0} disabled={!canEdit}
                                        onToggle={() => setOff(onN === list.length ? [...off.filter(x => !keys.includes(x)), ...keys] : off.filter(x => !keys.includes(x)))}
                                        label={T.allOpenings} count={T.ofCount(onN, list.length)} />
                                      {(() => {
                                        // one grid: the same sash opening with a fixed and a tilting top light / bottom part side by side
                                        const order = (v: typeof list[number]) => list.findIndex(x => x.mode === list[0].mode && comboKey(x.combo) === comboKey(v.combo)) * 2 + (v.mode === 'tilt' ? 1 : 0)
                                        const group = [...list].sort((a, b) => order(a) - order(b))
                                        return <div>
                                          <div className="grid grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                                            {group.map(v => {
                                              const vs = !off.includes(v.key)
                                              return <button key={v.key} type="button" disabled={!canEdit} onClick={() => setOff(vs ? [...off, v.key] : off.filter(x => x !== v.key))}
                                                className={cn('relative rounded-lg border p-3 flex items-center justify-center h-[190px] transition-colors', vs ? SEL_ON : SEL_OFF)}>
                                                {vs && <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center"><Check className="w-3 h-3" strokeWidth={3} /></span>}
                                                <span className={cn(!vs && 'opacity-40')}><SpecDrawing spec={applyVariant(makeSpec(n), v)} width={drawW} height={door ? 2300 : 1400} size={door ? 160 : n > 2 ? 170 : 150} photo className="max-w-full h-auto" /></span>
                                              </button>
                                            })}
                                          </div>
                                        </div>
                                      })()}
                                    </div>
                                  </div>}
                                </div>
                              })}
                            </div>
                          </div>
                        </div>
                      </div>}
                    </div>
                  })}
                </div>
              </div>
              </div>
    </>)
  }
  // product groups offered in step 1 that need profiles (roof windows are a catalogue)
  const offeredGroups: string[] = [
    ...(pricing.offer.windows ? ['windows'] : []), ...(pricing.offer.slidingWindows ? ['slidingWindows'] : []),
    ...(pricing.offer.doors ? ['doors'] : []), ...(pricing.offer.sliding ? ['walls'] : []),
  ]
  const groupLabel = (g: string) => g === 'windows' ? T.catWindows : g === 'slidingWindows' ? T.catSlidingWindows : g === 'doors' ? T.catDoors : T.catSliding
  /** active profiles that serve a product group */
  const profilesFor = (g: string) => profiles.filter(p => matOn[p.material] && (!p.applies_to || p.applies_to.includes(g)))
  const money = (n: number | null) => (n ?? 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (cur === 'EUR' ? '€' : cur)
  /** "Profili: PVC 76, PVC 82" at the top of a product group in step 2 (or a warning when none) */
  const groupProfiles = (g: string) => {
    // the guided set-up asks for profiles in the next step, so the line (or warning) would only confuse here
    if (embed) return null
    const list = profilesFor(g)
    return list.length
      ? <p className="text-xs font-medium text-[#6b6b6b] mb-3">{T.profilesLine(list.map(p => p.name || L.materials[p.material]).join(', '))}</p>
      : <p className="text-xs font-medium mb-3 rounded-lg px-2.5 py-1.5 inline-block" style={{ color: '#8a6100', backgroundColor: '#fef3cd' }}>{T.noProfile}</p>
  }
  // short line on a closed fold: how many window types and opening layouts are offered
  const windowsSummary = (() => {
    const o = pricing.offer
    const layouts = o.sashes.reduce((a, n) => {
      const off = o.variantsOff?.[String(n)] ?? []
      return a + allVariants(n, o).filter(v => !off.includes(v.key)).length
    }, 0)
    const all = o.sashes.reduce((a, n) => a + allVariants(n, o).length, 0)
    return T.windowsSummary(o.sashes.length, layouts, all)
  })()
  const doorsSummary = (() => {
    const o = pricing.offer, list = o.doorSashes ?? [1, 2, 3]
    const on = list.reduce((a, n) => a + allowedVariants(n, o, 'door').length, 0)
    const all = list.reduce((a, n) => a + allVariants(n, o, 'door').length, 0)
    return T.doorsSummary(list.length, on, all)
  })()
  const setOffer = (patch: Partial<Offer>) => { setPricing(x => ({ ...x, offer: { ...x.offer, ...patch } })); touch() }
  const setPrice = (patch: Partial<PricingSettings>) => { setPricing(x => ({ ...x, ...patch })); touch() }
  const setHw = (k: keyof PricingSettings['hw'], v: number | null) => { setPricing(x => ({ ...x, hw: { ...x.hw, [k]: v ?? 0 } })); touch() }
  const setHwM = (k: keyof PricingSettings['hw'], v: number | null) => { setPricing(x => ({ ...x, hw_m: { ...x.hw_m, [k]: v ?? 0 } })); touch() }
  const salePrice = (p: ProfileRow, tpl: WindowTemplate, w: number, h: number) => Math.max(p.min ?? 0, costWindow(layoutFor(tpl), w, h, toPrices(p), pricing).price)
  function toggleMaterial(m: WindowMaterial) {
    const on = !matOn[m]
    setMatOn(x => ({ ...x, [m]: on }))
    // switching a material on starts it with one profile (the first time); the profile stays a compact
    // row and is only marked for a moment — it opens when the user presses "Uredi", like every other one
    if (on) {
      let first = profiles.find(p => p.material === m)
      if (!first) { first = newProfile(m); const p = first; setProfiles(xs => [...xs, p]) }
      const key = first.key
      setFlashProf(key)
      setTimeout(() => setFlashProf(k => (k === key ? null : k)), 1800)
    }
    touch()
  }
  /**
   * A new profile is added as a compact row, not as an open form: the whole block of settings does not
   * drop on the user at once. It already carries its name and the starting per-metre prices, so the row
   * reads properly; "Uredi" opens it. The row is scrolled to and marked for a moment, so it is plain that
   * something was added.
   */
  function addProfile(m: WindowMaterial) {
    const p = newProfile(m)
    setProfiles(xs => [...xs, p])
    setFlashProf(p.key)
    setTimeout(() => setFlashProf(k => (k === p.key ? null : k)), 1800)
    setTimeout(() => document.querySelector(`[data-profile="${p.key}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
    touch()
  }
  function removeProfile(p: ProfileRow) {
    if (p.id) setRemovedProfiles(r => [...r, p.id!])
    const rest = profiles.filter(x => x.key !== p.key)
    setProfiles(rest)
    if (!rest.some(x => x.material === p.material)) setMatOn(x => ({ ...x, [p.material]: false }))
    touch()
  }
  // profile picture → public 'logos' bucket, own sub-folder; the previous file is deleted
  const storagePath = (url: string | null) => url && url.includes('/logos/') ? decodeURIComponent(url.split('/logos/')[1].split('?')[0]) : null
  async function uploadPhoto(p: ProfileRow, file: File) {
    if (!company) return
    if (file.size > 2 * 1024 * 1024) { toast.error('Max 2 MB'); return }
    setUploadingKey(p.key)
    const ext = (file.name.split('.').pop() || 'png').toLowerCase()
    const path = `${company.id}/profiles/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('logos').upload(path, file, { upsert: true, contentType: file.type })
    setUploadingKey(null)
    if (error) { toast.error(error.message); return }
    const url = supabase.storage.from('logos').getPublicUrl(path).data.publicUrl
    await setPhoto(p, url)
  }
  async function removePhoto(p: ProfileRow) { await setPhoto(p, null) }
  /** roof window model picture → public 'logos' bucket; kept in the price list (saved with "Shrani cenik") */
  async function uploadRoofPhoto(id: string, file: File, done: (url: string) => void, folder = 'roof') {
    if (!company) return
    if (file.size > 2 * 1024 * 1024) { toast.error('Max 2 MB'); return }
    setUploadingKey(id)
    const ext = (file.name.split('.').pop() || 'png').toLowerCase()
    const path = `${company.id}/${folder}/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('logos').upload(path, file, { upsert: true, contentType: file.type })
    setUploadingKey(null)
    if (error) { toast.error(error.message); return }
    done(supabase.storage.from('logos').getPublicUrl(path).data.publicUrl)
  }
  // The picture is stored right away (like the logo), independent of "Shrani cenik"
  async function setPhoto(p: ProfileRow, url: string | null) {
    if (p.id) {
      const { error } = await supabase.from('window_systems' as any).update({ image_url: url, updated_at: new Date().toISOString() }).eq('id', p.id)
      if (error) { toast.error(error.message); return }
    }
    setProfiles(xs => xs.map(x => x.key === p.key ? { ...x, image_url: url } : x))
    if (p.image_url) await deleteIfUnused(p.image_url, p.key)
  }
  // Quotes keep a frozen copy of the picture URL, so the old file stays while any quote still uses it
  async function deleteIfUnused(url: string, exceptKey: string) {
    const path = storagePath(url)
    if (!path || !company || profiles.some(x => x.key !== exceptKey && x.image_url === url)) return
    try {
      const [l, q] = await Promise.all([
        supabase.from('quote_lines').select('id').eq('company_id', company.id).contains('config', { image_url: url }).limit(1),
        supabase.from('quotes').select('id').eq('company_id', company.id).contains('snapshot', { lines: [{ config: { image_url: url } }] }).limit(1),
      ])
      if (l.error || q.error || (l.data ?? []).length || (q.data ?? []).length) return
      await supabase.storage.from('logos').remove([path])
    } catch { /* when unsure, keep the file */ }
  }
  const setOption = (key: string, patch: Partial<OptionRow>) => { setOptions(xs => xs.map(x => x.key === key ? { ...x, ...patch } : x)); touch() }
  function addOption(sec: Section, preset?: Preset) {
    const first = !options.some(o => o.group_key === sec.group)
    setOptions(xs => [...xs, { key: nk(), group_key: sec.group, name: preset?.name ?? '', pricing: preset?.pricing ?? sec.units[0], price: preset?.price ?? null, is_default: sec.single && first, swatch: sec.group === 'color' ? preset?.swatch ?? '#ffffff' : undefined, description: preset?.description ?? '', price_piece: preset?.price_piece ?? 0, per_item: preset?.per_item ?? 'window' }])
    touch()
  }
  function removeOption(row: OptionRow) {
    if (row.id) setRemoved(r => [...r, row.id!])
    setOptions(xs => xs.filter(x => x.key !== row.key)); touch()
  }
  function setDefault(sec: Section, row: OptionRow) {
    // single-choice groups have exactly one default, add-ons toggle freely
    if (sec.single) setOptions(xs => xs.map(x => x.group_key === sec.group ? { ...x, is_default: x.key === row.key } : x))
    else setOption(row.key, { is_default: !row.is_default })
    touch()
  }

  if (embed) embed.saveRef.current = save
  async function save(quiet = false): Promise<boolean> {
    if (!company) return false
    // the onboarding does not go on without something to sell
    if (embed) {
      const o = pricing.offer, sl = lang !== 'en'
      if (embed.steps.includes(1) && !(o.windows || o.slidingWindows || o.doors || o.sliding || o.roof)) { toast.error(sl ? 'Izberite vsaj en izdelek, ki ga prodajate.' : 'Choose at least one product you sell.'); return false }
      if (embed.steps.includes(3) && (o.windows || o.slidingWindows || o.doors || o.sliding) && !MATERIALS.some(m => matOn[m])) { toast.error(sl ? 'Izberite vsaj en material profila.' : 'Choose at least one profile material.'); return false }
    }
    setSaving(true)
    try {
      const now = new Date().toISOString()
      // offer (types, top lights, opening types …) and price settings first
      { const { error } = await supabase.from('companies').update({ window_pricing: { ...pricing, glass_m2: pricing.glass?.[0]?.cost_m2 ?? pricing.glass_m2, services_seeded: true }, updated_at: now } as any).eq('id', company.id); if (error) throw error }
      // profiles → window_systems (a material that is switched off keeps its profiles, inactive)
      if (removedProfiles.length) {
        const { error } = await supabase.from('window_systems' as any).delete().in('id', removedProfiles); if (error) throw error
      }
      const sysIds: Record<string, string> = {}
      const ordered = MATERIALS.flatMap(m => profiles.filter(p => p.material === m))
      for (const [i, p] of ordered.entries()) {
        const payload = { name: p.name.trim() || L.materials[p.material], material: p.material, description: p.description.trim() || null, image_url: p.image_url, min_price: p.min ?? 0, is_active: !!matOn[p.material], sort_order: i, updated_at: now,
          frame_m: p.frame_m ?? 0, sash_m: p.sash_m ?? 0, mullion_m: p.mullion_m ?? 0, bead_m: p.bead_m ?? 0, frame_w: p.frame_w, sash_w: p.sash_w, mullion_w: p.mullion_w, overlap_mm: p.overlap_mm, applies_to: p.applies_to,
          price_per_m2: Math.round(salePrice(p, REF.template, REF.w, REF.h) / (REF.w * REF.h / 1e6) * 100) / 100 }
        if (p.id) {
          const { error } = await supabase.from('window_systems' as any).update(payload).eq('id', p.id); if (error) throw error
          sysIds[p.key] = p.id
        } else {
          const { data, error } = await supabase.from('window_systems' as any).insert({ ...payload, company_id: company.id }).select('id').single(); if (error) throw error
          sysIds[p.key] = (data as unknown as { id: string }).id
        }
      }
      // shapes → window_types
      const typeIds: Record<string, string> = {}
      for (const [i, s] of shapes.entries()) {
        const payload = { name: s.name.trim() || L.templates[s.template], template: s.template, surcharge_pct: s.surcharge ?? 0, min_width: s.min_width, max_width: s.max_width, min_height: s.min_height, max_height: s.max_height, is_active: s.on && catOn(s.template), sort_order: i, updated_at: now }
        if (s.id) {
          const { error } = await supabase.from('window_types' as any).update(payload).eq('id', s.id); if (error) throw error
          typeIds[s.template] = s.id
        } else if (s.on) {
          const { data, error } = await supabase.from('window_types' as any).insert({ ...payload, company_id: company.id }).select('id').single(); if (error) throw error
          typeIds[s.template] = (data as unknown as { id: string }).id
        }
      }
      // every active material × shape gets a price (matrices from the advanced page stay untouched)
      // the current configurator still prices per m²: derive it per profile × shape from the metre costing
      const priceRows = profiles.filter(m => matOn[m.material] && sysIds[m.key]).flatMap(m => shapes.filter(s => s.on && typeIds[s.template] && !isOnRequest(s.template)).map(s => {
        const w = isDoor(s.template) ? 900 : 1200, h = isDoor(s.template) ? 2100 : 1400
        return {
          company_id: company.id, system_id: sysIds[m.key], type_id: typeIds[s.template],
          price_per_m2: Math.round(salePrice(m, s.template, w, h) / (w * h / 1e6) * 100) / 100,
          min_price: Math.round(salePrice(m, s.template, s.min_width, s.min_height) * 100) / 100, updated_at: now,
        }
      }))
      if (priceRows.length) {
        const { error } = await supabase.from('window_prices' as any).upsert(priceRows, { onConflict: 'system_id,type_id' }); if (error) throw error
      }
      // extras and services
      if (removed.length) {
        const { error } = await supabase.from('window_options' as any).delete().in('id', removed); if (error) throw error
      }
      const firstInstall = options.find(o => o.group_key === 'installation' && o.name.trim())?.key
      for (const [i, o] of options.entries()) {
        if (!o.name.trim()) continue
        const isDefault = o.group_key === 'installation' ? o.key === firstInstall : o.is_default
        const payload = { group_key: o.group_key, name: o.name.trim(), pricing: o.pricing, price: o.price ?? 0, is_default: isDefault, is_active: true, sort_order: i, updated_at: now, description: o.group_key === 'color' ? o.swatch ?? null : o.description?.trim() || null, ...(['installation', 'removal', 'finishing', 'transport'].includes(o.group_key) ? { price_piece: o.price_piece ?? 0 } : {}), ...(o.group_key === 'finishing' ? { per_item: o.per_item ?? 'window' } : {}) }
        const { error } = o.id
          ? await supabase.from('window_options' as any).update(payload).eq('id', o.id)
          : await supabase.from('window_options' as any).insert({ ...payload, company_id: company.id })
        if (error) throw error
      }
      if (!embed && !quiet) toast.success(T.saved)
      setIsSample(false)
      await load()
      return true
    } catch (e) {
      toast.error((e as Error).message)
      return false
    } finally {
      setSaving(false)
    }
  }

  if (!permLoading && !hasPerm('price_list', 'view')) return <Navigate to="/home" replace />
  const offer = pricing.offer

  // live preview (like Fenestro): one example window, base price + every default choice as its own line

  // services entered as sale prices (installation, removal): one card per kind, with a description for the customer
  function serviceCards(group: OptionGroup, firstPicked: boolean, t: { namePh: string; descPh: string; add: string }, flat = false, perItem = false, roofOnly = false) {
              const sec = sections.find(x => x.group === group)!
              // roof window work lives with the roof windows; the other steps never show it
              const rows = options.filter(o => o.group_key === group && (roofOnly ? o.per_item === 'roof' : o.per_item !== 'roof'))
              const presets: Preset[] = roofOnly ? ROOF_WORK[lang === 'en' ? 'en' : 'sl'] : sec.presets
              const unused = presets.filter(pr => !rows.some(r => r.name.trim().toLowerCase() === pr.name.toLowerCase()))
              return <>
                {rows.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden mb-2">
                  {rows.map((r, i) => <div key={r.key} className="px-4 py-4 space-y-2">
                    <div className="flex items-center gap-3">
                      <input value={r.name} onChange={e => setOption(r.key, { name: e.target.value })} disabled={!canEdit} placeholder={t.namePh}
                        className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                      {firstPicked && i === 0 && <span className="shrink-0 text-xs font-medium text-[#6b6b6b]">{T.installFirst}</span>}
                      {canEdit && <button type="button" onClick={() => askRemove(r.name, () => removeOption(r))} title={T.remove}
                        className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                    {perItem && <div className="flex flex-col gap-1 sm:max-w-[calc(50%-6px)]">
                      <label className="text-xs font-medium text-[#6b6b6b]">{T.perItemLabel}</label>
                      <Select value={r.per_item ?? 'window'} disabled={!canEdit} onChange={per => setOption(r.key, per === 'window' ? { per_item: per } : { per_item: per, price: 0 })}
                        options={(['window', 'sill', 'shade', 'screen'] as const).map(k => ({ value: k, label: T.perItems[k] }))} />
                    </div>}
                    {roofOnly
                      ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                          <NumberInput label={T.roofWorkPrice} unit={cur} value={r.price_piece ?? 0} onValue={v => setOption(r.key, { price_piece: v ?? 0 })} decimals={2} />
                        </div>
                      : perItem && (r.per_item ?? 'window') !== 'window'
                      ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                          <NumberInput label={T.servicePerPiece} unit={cur} value={r.price_piece ?? 0} onValue={v => setOption(r.key, { price_piece: v ?? 0 })} decimals={2} />
                        </div>
                      : <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                      <NumberInput label={T.servicePerWindow} unit={cur} value={r.price_piece ?? 0} onValue={v => setOption(r.key, { price_piece: v ?? 0 })} decimals={2} />
                      {(() => {
                          // the second amount is charged on the basis the supplier picks: perimeter, width or area
                          // (transport and disposal can also be a flat amount once per quote)
                          const bases = flat ? ['flat', 'perimeter', 'width', 'm2'] as const : ['perimeter', 'width', 'm2'] as const
                          const basis = r.pricing === 'm2' || r.pricing === 'width' || (flat && r.pricing === 'flat') ? r.pricing : 'perimeter'
                          return <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-3 items-end">
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-medium text-[#6b6b6b]">{T.serviceBasis}</label>
                              <Select value={basis} disabled={!canEdit} onChange={v => setOption(r.key, { pricing: v as OptionPricing })}
                                options={bases.map(k => ({ value: k as string, label: T.serviceBases[k] }))} />
                            </div>
                            <NumberInput label={T.serviceAmount} unit={basis === 'flat' ? cur : basis === 'm2' ? `${cur}/m²` : `${cur}/m`}
                              value={r.price ?? 0} onValue={v => setOption(r.key, { price: v ?? 0, pricing: basis })} decimals={2} />
                          </div>
                        })()}
                    </div>}
                    <div>
                      <label className="block text-xs font-medium text-[#6b6b6b] mb-1">{T.glassDescLabel}</label>
                      <textarea value={r.description ?? ''} onChange={e => setOption(r.key, { description: e.target.value })} disabled={!canEdit} placeholder={t.descPh} rows={2}
                        className="w-full resize-y rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                    </div>
                  </div>)}
                </div>}
                {canEdit && <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => addOption(sec, roofOnly ? { name: '', pricing: 'piece', price: 0, per_item: 'roof' } : undefined)} className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline mr-2"><Plus className="w-4 h-4" />{t.add}</button>
                  {unused.length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                  {unused.map(pr => <button key={pr.name} type="button" onClick={() => addOption(sec, pr)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors">+ {pr.name}</button>)}
                </div>}
              </>
  }

  return (
    <div className="form-scope">
      <ConfirmDialog open={!!profileToRemove} onClose={() => setProfileToRemove(null)} danger
        title={T.removeTitle} message={profileToRemove ? T.removeMsg(profileToRemove.name || L.materials[profileToRemove.material]) : ''} confirmLabel={T.removeProfile}
        onConfirm={() => { if (profileToRemove) removeProfile(profileToRemove); setProfileToRemove(null) }} />
      <ConfirmDialog open={!!pendingRemove} onClose={() => setPendingRemove(null)} danger
        title={T.removeItemTitle} message={pendingRemove ? pendingRemove.msg ?? T.removeItemMsg(pendingRemove.name) : ''} confirmLabel={T.remove}
        onConfirm={() => { pendingRemove?.run(); setPendingRemove(null) }} />
      {!embed && <PageHeader title={T.title} icon={Calculator} action={canEdit && <Button onClick={() => save()} loading={saving} className="gap-2"><Check className="w-4 h-4" />{T.save}</Button>} />}
      <StepsShown.Provider value={embed?.steps ?? null}>
      <div className={embed ? '' : 'px-4 sm:px-6 py-6 pb-28'}>
        <div className="min-w-0">
        {!embed && isSample && !loading && <div className="mb-5 flex items-start gap-3 rounded-xl px-4 py-3 text-sm" style={{ color: '#8a6100', backgroundColor: '#fef3cd' }}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div><div className="font-medium">{T.sampleTitle}</div><div className="mt-0.5">{T.sampleText}</div></div>
        </div>}

        {loading ? <div className="text-sm text-gray-400">…</div> : <div className="space-y-6">
          {/* 1. shapes */}
          <Step n={1} title={T.s1} hint={T.s1hint}
            preview={offeredGroups.map(g => <Chip key={g}>{groupLabel(g)}</Chip>)}>
            {/* product categories, like the start page of a window shop */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {([
                ['windows', T.catWindows, <SpecDrawing key="w" spec={{ ...makeSpec(2), main: [{ opening: 'passive', hinge: 'left' }, { opening: 'tilt_turn', hinge: 'right' }] }} width={1300} height={1300} size={122} plain photo />],
                ['slidingWindows', T.catSlidingWindows, <SpecDrawing key="sw" spec={makeSlidingSpec()} width={1600} height={1200} size={160} plain photo />],
                ['doors', T.catDoors, <SpecDrawing key="d" spec={makeSpec(1, 'none', 'none', 'turn')} width={900} height={2200} size={128} plain photo />],
                ['sliding', T.catSliding, <SpecDrawing key="s" spec={makeSpec(2, 'none', 'none', 'fixed')} width={1800} height={2200} size={140} plain photo />],
                ['roof', T.catRoof, <RoofWindowDrawing key="r" size={132} photo />],
              ] as [keyof Offer, string, React.ReactNode][]).map(([k, label, pic]) => {
                const on = !!offer[k]
                return <button key={k} type="button" disabled={!canEdit} onClick={() => setOffer({ [k]: !on } as Partial<Offer>)}
                  className={cn('relative rounded-xl border px-4 pt-5 pb-4 text-left transition-colors', on ? SEL_ON : SEL_OFF)}>
                  {on && <SelBadge />}
                  <div className="h-[140px] flex items-end justify-center">{pic}</div>
                  <div className="mt-4 text-sm leading-5 font-medium text-gray-900">{label}</div>
                </button>
              })}
            </div>

          </Step>

          {/* 2. settings per product group, each one a fold you open with the arrow */}
          {(offer.windows || offer.slidingWindows || offer.doors || offer.sliding || offer.roof) && <Step n={2} title={T.s1b} hint={T.s1bhint}>
            <div className="space-y-3">
            {/* windows: sashes, top light / bottom panel, openings */}
            {offer.windows && <Fold open={!!folds.windows} onToggle={() => { toggleFold('windows'); setOpenSash(null); setVariantTab({}) }} title={T.catWindows} summary={windowsSummary}
              pic={<SpecDrawing spec={makeSpec(2)} width={1200} height={1300} size={64} plain photo />}>
              {builder()}
            </Fold>}

            {offer.slidingWindows && (() => {
              const all = allCombos(2, offer, 'sliding')
              const picked = (offer.combos?.s2 ?? all.map(comboKey)).filter(k => all.some(c => comboKey(c) === k))
              const setPicked = (keys: string[]) => setOffer({ combos: { ...(offer.combos ?? {}), s2: keys } })
              return <Fold open={!!folds.slidingWindows} onToggle={() => toggleFold('slidingWindows')} title={T.catSlidingWindows} summary={T.slidingSummary(picked.length, all.length)}
                pic={<SpecDrawing spec={makeSlidingSpec()} width={1600} height={1200} size={85} plain photo />}>
                <div>
                {groupProfiles('slidingWindows')}
                <div className="text-xs font-medium text-[#6b6b6b] mb-3">{T.combosFor}</div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                  {all.map(c => {
                    const k = comboKey(c), sel = picked.includes(k)
                    return <button key={k} type="button" disabled={!canEdit} onClick={() => setPicked(sel ? picked.filter(x => x !== k) : [...picked, k])}
                      className={cn('relative rounded-lg border p-2 flex items-center justify-center h-[170px] transition-colors', sel ? SEL_ON : SEL_OFF)}>
                      {sel && <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center"><Check className="w-3 h-3" strokeWidth={3} /></span>}
                      <SpecDrawing spec={{ ...makeSlidingSpec(), main: c }} width={1600} height={1200} size={150} photo className="max-w-full h-auto" />
                    </button>
                  })}
                </div>
                </div>
              </Fold>
            })()}

            {/* balcony doors: built like windows */}
            {offer.doors && <Fold open={!!folds.doors} onToggle={() => { toggleFold('doors'); setOpenSash(null); setVariantTab({}) }} title={T.catDoors} summary={doorsSummary}
              pic={<SpecDrawing spec={makeSpec(1)} width={1000} height={2200} size={64} plain photo />}>
              {builder('door')}
            </Fold>}

            {/* sliding walls (PSK): 2, 3 or 4 panels, each with the panel layouts to tick */}
            {offer.sliding && (() => {
              const list = offer.wallSashes ?? [2, 3, 4]
              const sum = list.reduce((x, n) => ({ on: x.on + allowedCombos(n, offer, 'wall').length, all: x.all + allCombos(n, offer, 'wall').length }), { on: 0, all: 0 })
              const wW = (n: number) => n * 1000
              return <Fold open={!!folds.walls} onToggle={() => { toggleFold('walls'); setOpenSash(null) }} title={T.catSliding} summary={T.wallsSummary(list.length, sum.on, sum.all)}
                pic={<SpecDrawing spec={makeWallSpec(2)} width={2000} height={2200} size={64} plain photo />}>
                {groupProfiles('walls')}
                <div className="text-xs font-medium text-[#6b6b6b] mb-2">{T.panelCount}</div>
                <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  {[2, 3, 4].map(n => {
                    const key = 'w' + n
                    const on = list.includes(n)
                    const all = allCombos(n, offer, 'wall')
                    const picked = (offer.combos?.[key] ?? all.map(comboKey)).filter(k => all.some(c => comboKey(c) === k))
                    const setPicked = (keys: string[]) => setOffer({ combos: { ...(offer.combos ?? {}), [key]: keys } })
                    const open = on && openSash === key
                    return <div key={n} className={cn(on ? 'bg-white' : 'bg-gray-50/60')}>
                      <div className="flex items-center gap-4 px-4 py-3">
                        <button type="button" disabled={!canEdit} onClick={() => setOffer({ wallSashes: on ? list.filter(x => x !== n) : [...list, n].sort() })}
                          className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', on ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
                          {on && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                        </button>
                        <RowPic spec={makeSpec(n, 'none', 'none', 'fixed')} width={wW(n)} height={2200} />
                        <div className="flex-1 min-w-0">
                          <div className={cn('text-sm font-medium', on ? 'text-gray-900' : 'text-gray-500')}>{T.nWall(n)}</div>
                          {on && <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{T.versionsCount(picked.length, all.length)}</div>}
                        </div>
                        {on && <button type="button" onClick={() => setOpenSash(open ? null : key)}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-gray-900 hover:bg-gray-100 transition-colors">
                          {open ? T.hideOpenings : T.showVersions}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
                        </button>}
                      </div>
                      {open && <div className="px-4 pb-4">
                        <div className="ml-[9px] pl-[25px] border-l-2 border-gray-200">
                          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                            {all.map(c => {
                              const k = comboKey(c), sel = picked.includes(k)
                              return <button key={k} type="button" disabled={!canEdit} onClick={() => setPicked(sel ? picked.filter(x => x !== k) : [...picked, k])}
                                className={cn('relative rounded-lg border p-3 flex items-center justify-center h-[190px] transition-colors', sel ? SEL_ON : SEL_OFF)}>
                                {sel && <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center"><Check className="w-3 h-3" strokeWidth={3} /></span>}
                                <span className={cn(!sel && 'opacity-40')}><SpecDrawing spec={{ ...makeWallSpec(n), main: c }} width={wW(n)} height={2200} size={170} photo className="max-w-full h-auto" /></span>
                              </button>
                            })}
                          </div>
                        </div>
                      </div>}
                    </div>
                  })}
                </div>
              </Fold>
            })()}

            {/* roof windows: a catalogue of models (sizes with sale prices, versions), roof flashings */}
            {offer.roof && (() => {
              const roof: RoofCatalog = pricing.roof ?? { models: [], flashings: [] }
              const setRoof = (r: RoofCatalog) => { setPricing(x => ({ ...x, roof: r })); touch() }
              const setModel = (id: string, patch: Partial<RoofCatalog['models'][number]>) => setRoof({ ...roof, models: roof.models.map(m => m.id === id ? { ...m, ...patch } : m) })
              const inputCls = 'w-full rounded-lg border border-gray-300 hover:border-gray-400 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]'
              const chip = 'inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors'
              const addBtn = 'inline-flex items-center gap-1.5 text-sm font-medium text-gray-900 hover:underline'
              const trash = 'shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50'
              const STD_SIZES: [number, number][] = [[55, 78], [66, 118], [78, 98], [78, 118], [78, 140], [94, 118], [94, 140], [114, 118], [114, 140]]
              const STD_VERSIONS: [string, string, number][] = [['Les, naravni', 'Natural wood', 0], ['Les, belo lakiran', 'White lacquered wood', 10], ['PVC, bel', 'White PVC', 15], ['Poliuretan, bel', 'White polyurethane', 20]]
              const STD_FLASHINGS: [string, string, number][] = [['Obroba za valovito kritino (opečna, betonska)', 'Flashing for profiled roofing (clay, concrete tiles)', 95], ['Obroba za ravno kritino (skodle, ploščice)', 'Flashing for flat roofing (shingles, slates)', 80], ['Obroba za pločevinasto kritino', 'Flashing for metal roofing', 90]]
              const n2 = (v: number) => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              return <Fold open={!!folds.roof} onToggle={() => toggleFold('roof')} title={T.catRoof}
                summary={T.roofSummary(roof.models.length, roof.models.reduce((a, m) => a + m.sizes.length, 0))} pic={<RoofWindowDrawing size={72} photo />}>
                <p className="text-xs leading-5 text-[#6b6b6b] -mt-1 mb-4 max-w-3xl">{T.roofStepHint}</p>
                <div className="space-y-4">
                  {roof.models.map(m => {
                    const versions = m.variants ?? []
                    const setVersions = (v: NonNullable<typeof m.variants>) => setModel(m.id, { variants: v })
                    const exPrice = m.sizes[0]?.price ? Number(m.sizes[0].price) : 465
                    const freeSizes = STD_SIZES.filter(([w, h]) => !m.sizes.some(x => x.w === w && x.h === h))
                    const freeVersions = STD_VERSIONS.filter(([a, b]) => !versions.some(x => [a, b].includes(x.name.trim())))
                    return <div key={m.id} className="rounded-xl border border-gray-200 bg-white">
                      {/* the model: picture, manufacturer, name, opening, description, technical sheet */}
                      <div className="p-4 flex gap-4">
                        <label className={cn('relative w-[104px] h-[104px] shrink-0 rounded-lg border border-gray-200 bg-[#fbfbfb] flex items-center justify-center overflow-hidden', canEdit && 'cursor-pointer hover:border-gray-400')}
                          title={m.image_url ? T.photoChange : T.photo}>
                          {m.image_url ? <img src={m.image_url} alt="" className="max-w-full max-h-full object-contain" /> : <RoofWindowDrawing size={72} opening={m.opening} photo />}
                          {canEdit && <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-white border border-gray-200 flex items-center justify-center text-gray-600">
                            {uploadingKey === m.id ? '…' : <Upload className="w-3.5 h-3.5" />}</span>}
                          {canEdit && <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadRoofPhoto(m.id, f, url => setModel(m.id, { image_url: url })) }} />}
                        </label>
                        <div className="flex-1 min-w-0 space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="flex-1 grid grid-cols-1 md:grid-cols-[180px_minmax(0,1fr)_220px] gap-3">
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.roofBrand}</label>
                                <input value={m.brand ?? ''} onChange={e => setModel(m.id, { brand: e.target.value })} disabled={!canEdit} placeholder="Velux, Fakro, Roto" className={inputCls} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.roofModel}</label>
                                <input value={m.name} onChange={e => setModel(m.id, { name: e.target.value })} disabled={!canEdit} placeholder="GGL" className={inputCls} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.roofOpening}</label>
                                <Select value={m.opening} onChange={v => setModel(m.id, { opening: v as RoofOpening })} disabled={!canEdit}
                                  options={[{ value: 'center', label: T.roofCenter }, { value: 'top', label: T.roofTop }]} />
                              </div>
                            </div>
                            {canEdit && <button type="button" onClick={() => askRemove(m.name || T.catRoof, () => setRoof({ ...roof, models: roof.models.filter(x => x.id !== m.id) }))} title={T.remove}
                              className={cn(trash, 'mt-[30px]')}><Trash2 className="w-4 h-4" /></button>}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] gap-3 pr-0 md:pr-[44px]">
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-medium text-[#6b6b6b]">{T.roofDescription}</label>
                              <textarea value={m.description ?? ''} onChange={e => setModel(m.id, { description: e.target.value })} disabled={!canEdit} rows={2}
                                placeholder={lang === 'en' ? 'Triple glazing, Uw 1.0 W/m²K, wood or PVC' : 'Troslojno steklo, Uw 1,0 W/m²K, les ali PVC'} className={cn(inputCls, 'resize-y')} />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-medium text-[#6b6b6b]">{T.roofDatasheet}</label>
                              <input value={m.datasheet_url ?? ''} onChange={e => setModel(m.id, { datasheet_url: e.target.value })} disabled={!canEdit} placeholder="https://" className={inputCls} />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* sizes with sale prices, as a small table */}
                      <div className="border-t border-gray-100 p-4">
                        <div className="field-label text-xs">{T.roofSizesTitle}</div>
                        <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3">{T.roofSizesHint}</p>
                        {m.sizes.length > 0 && <div className="max-w-[560px] rounded-[10px] border border-gray-200 overflow-hidden">
                          <div className="grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)_minmax(0,1.2fr)_36px] items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5 bg-[#fbfbfb] border-b border-gray-200 text-sm font-medium text-[#5e5e5e]">
                            <span>{T.roofColW}</span><span /><span>{T.roofColH}</span><span>{T.roofColPrice}</span><span />
                          </div>
                          <div className="divide-y divide-gray-100">
                            {m.sizes.map(sz => (
                              <div key={sz.id} className="grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)_minmax(0,1.2fr)_36px] items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2">
                                <NumberInput value={sz.w} unit="cm" decimals={0} onValue={v => setModel(m.id, { sizes: m.sizes.map(x => x.id === sz.id ? { ...x, w: v ?? 0 } : x) })} />
                                <span className="text-center text-sm text-gray-400">×</span>
                                <NumberInput value={sz.h} unit="cm" decimals={0} onValue={v => setModel(m.id, { sizes: m.sizes.map(x => x.id === sz.id ? { ...x, h: v ?? 0 } : x) })} />
                                <NumberInput value={sz.price} unit={cur} decimals={2} onValue={v => setModel(m.id, { sizes: m.sizes.map(x => x.id === sz.id ? { ...x, price: v ?? 0 } : x) })} />
                                {canEdit ? <button type="button" onClick={() => askRemove(`${sz.w} × ${sz.h} cm`, () => setModel(m.id, { sizes: m.sizes.filter(x => x.id !== sz.id) }))} className={trash}><Trash2 className="w-4 h-4" /></button> : <span />}
                              </div>
                            ))}
                          </div>
                        </div>}
                        {canEdit && <div className="flex flex-wrap items-center gap-2 mt-3">
                          <button type="button" onClick={() => setModel(m.id, { sizes: [...m.sizes, { id: newRoofId(), w: 78, h: 118, price: 0 }] })} className={cn(addBtn, 'mr-2')}><Plus className="w-4 h-4" />{T.roofAddSize}</button>
                          {freeSizes.length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                          {freeSizes.map(([w, h]) => <button key={`${w}x${h}`} type="button" className={chip}
                            onClick={() => setModel(m.id, { sizes: [...m.sizes, { id: newRoofId(), w, h, price: 0 }].sort((a, b) => a.w - b.w || a.h - b.h) })}>+ {w} × {h}</button>)}
                        </div>}
                      </div>

                      {/* versions: the first is the base one, the others carry a surcharge in % on the size price */}
                      <div className="border-t border-gray-100 p-4">
                        <div className="field-label text-xs">{T.roofVersionsTitle}</div>
                        <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3 max-w-3xl">{T.roofVersionsHint(n2(exPrice), n2(exPrice * 1.1))}</p>
                        {versions.length > 0 ? <div className="max-w-[560px] space-y-2">
                          {versions.map((v, i) => (
                            <div key={v.id} className="flex items-center gap-2">
                              <input value={v.name} onChange={e => setVersions(versions.map(x => x.id === v.id ? { ...x, name: e.target.value } : x))} disabled={!canEdit}
                                placeholder={T.roofVersionPh} className={cn(inputCls, 'flex-1')} />
                              <div className="w-[104px] sm:w-[150px] shrink-0">
                                {i === 0
                                  ? <span className="inline-flex text-xs font-semibold rounded-lg px-[7px] py-[3px]" style={{ color: '#267a47', backgroundColor: '#dbfce7' }}>{T.baseIncluded}</span>
                                  : <NumberInput value={v.pct} unit="%" decimals={0} onValue={p => setVersions(versions.map(x => x.id === v.id ? { ...x, pct: p ?? 0 } : x))} />}
                              </div>
                              {canEdit ? <button type="button" onClick={() => askRemove(v.name, () => {
                                const rest = versions.filter(x => x.id !== v.id)
                                // the new first one becomes the base version
                                setVersions(rest.map((x, j) => (j === 0 ? { ...x, pct: 0 } : x)))
                              })} className={trash}><Trash2 className="w-4 h-4" /></button> : <span className="w-8" />}
                            </div>
                          ))}
                        </div> : <p className="text-xs text-[#6b6b6b]">{T.roofNoVersions}</p>}
                        {canEdit && <div className="flex flex-wrap items-center gap-2 mt-3">
                          <button type="button" onClick={() => setVersions([...versions, { id: newRoofId(), name: '', pct: versions.length ? 10 : 0 }])} className={cn(addBtn, 'mr-2')}><Plus className="w-4 h-4" />{T.roofAddVersion}</button>
                          {freeVersions.length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                          {freeVersions.map(([a, b, pct]) => <button key={a} type="button" className={chip}
                            onClick={() => setVersions([...versions, { id: newRoofId(), name: lang === 'en' ? b : a, pct: versions.length ? pct || 10 : 0 }])}>+ {lang === 'en' ? b : a}</button>)}
                        </div>}
                      </div>
                    </div>
                  })}
                  {canEdit && <button type="button" onClick={() => setRoof({ ...roof, models: [...roof.models, { id: newRoofId(), name: '', opening: 'center', sizes: [] }] })} className={addBtn}>
                    <Plus className="w-4 h-4" />{T.roofAddModel}</button>}

                  {/* roof window work: a price per roof window, the customer picks it */}
                  <div className="pt-5 mt-1 border-t border-gray-100">
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.roofWorkTitle}</div>
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3 max-w-3xl">{T.roofWorkHint}</p>
                    {serviceCards('finishing', false, { namePh: T.roofWorkPh, descPh: T.finishDescPh, add: T.roofWorkAdd }, false, false, true)}
                  </div>

                  {/* roof flashings: one price per window */}
                  <div className="pt-5 mt-1 border-t border-gray-100">
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.roofFlashTitle}</div>
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3 max-w-3xl">{T.roofFlashHint}</p>
                    {roof.flashings.length > 0 && <div className="max-w-[720px] space-y-2">
                      {roof.flashings.map(f => (
                        <div key={f.id} className="flex items-center gap-2">
                          <input value={f.name} onChange={e => setRoof({ ...roof, flashings: roof.flashings.map(x => x.id === f.id ? { ...x, name: e.target.value } : x) })} disabled={!canEdit}
                            placeholder={T.roofFlashPh} className={cn(inputCls, 'flex-1')} />
                          <div className="w-[104px] sm:w-[150px] shrink-0"><NumberInput value={f.price} unit={cur} decimals={2} onValue={v => setRoof({ ...roof, flashings: roof.flashings.map(x => x.id === f.id ? { ...x, price: v ?? 0 } : x) })} /></div>
                          {canEdit && <button type="button" onClick={() => askRemove(f.name, () => setRoof({ ...roof, flashings: roof.flashings.filter(x => x.id !== f.id) }))} className={trash}><Trash2 className="w-4 h-4" /></button>}
                        </div>
                      ))}
                    </div>}
                    {canEdit && <div className="flex flex-wrap items-center gap-2 mt-3">
                      <button type="button" onClick={() => setRoof({ ...roof, flashings: [...roof.flashings, { id: newRoofId(), name: '', price: 0 }] })} className={cn(addBtn, 'mr-2')}><Plus className="w-4 h-4" />{T.roofAddFlashing}</button>
                      {STD_FLASHINGS.filter(([a, b]) => !roof.flashings.some(x => [a, b].includes(x.name.trim()))).length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                      {STD_FLASHINGS.filter(([a, b]) => !roof.flashings.some(x => [a, b].includes(x.name.trim()))).map(([a, b, price]) => <button key={a} type="button" className={chip}
                        onClick={() => setRoof({ ...roof, flashings: [...roof.flashings, { id: newRoofId(), name: lang === 'en' ? b : a, price }] })}>+ {lang === 'en' ? b : a}</button>)}
                    </div>}
                  </div>
                </div>
              </Fold>
            })()}
            </div>
          </Step>}

          {/* 2. materials */}
          <Step n={3} title={T.s2} hint={T.s2hint}
            preview={MATERIALS.filter(m => matOn[m]).map(m => (
              <Chip key={m}><ProfileSection material={m} size={16} />{L.materials[m]}
                <span className="text-[#9a9a9a]">{profiles.filter(p => p.material === m).length}</span></Chip>
            ))}>
            <div className="space-y-2">
              {MATERIALS.map(m => {
                const on = !!matOn[m]
                const list = profiles.filter(p => p.material === m)
                const open = on && openMat[m] !== false
                return (
                <div key={m} className={cn('rounded-xl border bg-white overflow-hidden transition-colors', on ? 'border-gray-300' : 'border-gray-200')}>
                  <div className={cn('flex items-center gap-4 px-4 py-3', !on && 'bg-gray-50/60')}>
                    <button type="button" disabled={!canEdit} onClick={() => { toggleMaterial(m); setOpenMat(o => ({ ...o, [m]: true })) }}
                      className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', on ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
                      {on && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                    </button>
                    <ProfileSection material={m} size={44} />
                    <div className="flex-1 min-w-0">
                      <div className={cn('text-sm font-semibold', on ? 'text-gray-900' : 'text-gray-500')}>{L.materials[m]}</div>
                      {on && <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{T.profileCount(list.length)}</div>}
                    </div>
                    {on && <button type="button" onClick={() => setOpenMat(o => ({ ...o, [m]: !open }))}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-gray-900 hover:bg-gray-100 transition-colors">
                      {open ? T.hideOpenings : T.showProfiles}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
                    </button>}
                  </div>
                  {open && <div className="px-4 pb-4">
                    <div className="ml-[9px] pl-[25px] border-l-2 border-gray-200 space-y-3">
                    {list.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                    {/* one row per profile: name, the per-metre prices and where it is used, wrapping onto a second line when narrow */}
                    {list.map(p => {
                      const pOpen = !!openProf[p.key]
                      const groups = offeredGroups
                      const serves = (g: string) => !p.applies_to || p.applies_to.includes(g)
                      const toggleGroup = (g: string) => {
                        const cur = p.applies_to ?? [...groups]
                        const next = cur.includes(g) ? cur.filter(x => x !== g) : [...cur, g]
                        setProfile(p.key, { applies_to: groups.every(x => next.includes(x)) ? null : next })
                      }
                      const usedText = !p.applies_to || groups.every(g => p.applies_to!.includes(g)) ? T.allProducts
                        : groups.filter(g => p.applies_to!.includes(g)).map(groupLabel).join(', ') || T.noProducts
                      return <div key={p.key} data-profile={p.key} className={cn('bg-white transition-colors', flashProf === p.key && 'bg-[#eef4ff]')}>
                        <div className="flex items-start gap-4 px-4 py-3">
                          <div className="w-12 h-12 rounded-md border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0">
                            {p.image_url ? <img src={p.image_url} alt="" className="max-w-full max-h-full object-contain" /> : <ProfileSection material={m} size={40} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-gray-900 truncate">{p.name || L.materials[m]}</div>
                            {p.description && <div className="text-xs font-medium text-[#6b6b6b] mt-0.5 truncate">{p.description}</div>}
                            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-[#52525b]">
                              {([[T.colFrame, p.frame_m], [T.colSash, p.sash_m], [T.colMullion, p.mullion_m], [T.colBead, p.bead_m]] as [string, number | null][]).map(([label, v]) =>
                                <span key={label} className="whitespace-nowrap">{label.replace(' €/m', '')} <span className="font-semibold text-gray-900 tabular-nums">{money(v)}</span>/m</span>)}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-2" title={usedText}>
                              {/* every offered group: green where the profile is used, grey where not */}
                              {groups.map(g => <span key={g} className="inline-flex items-center px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap"
                                style={serves(g) ? { color: '#267a47', backgroundColor: '#dbfce7' } : { color: '#6b6b6b', backgroundColor: '#f4f4f5' }}>{groupLabel(g)}</span>)}
                            </div>
                          </div>
                          <button type="button" onClick={() => setOpenProf(pOpen ? {} : { [p.key]: true })} aria-expanded={pOpen}
                            className={cn('shrink-0 inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border text-sm font-medium transition-colors',
                              pOpen ? 'border-[#101112] bg-[#101112] text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-400')}>
                            {pOpen ? T.hideOpenings : <><Pencil className="w-3.5 h-3.5" />{T.editProfile}</>}{pOpen && <ChevronDown className="w-3.5 h-3.5 rotate-180" />}
                          </button>
                        </div>
                        {pOpen && <div className="px-4 py-5 border-t border-gray-100 bg-gray-50/50">
                        <div className="flex flex-col md:flex-row gap-6">
                          {/* picture: uploaded photo or the schematic cross-section */}
                          <div className="md:w-40 shrink-0">
                            <label className={cn('relative block w-full h-48 rounded-lg border border-dashed bg-white flex items-center justify-center overflow-hidden', canEdit ? 'cursor-pointer border-gray-300 hover:border-gray-400' : 'border-gray-200')}>
                              {p.image_url ? <img src={p.image_url} alt="" className="max-w-full max-h-full object-contain p-1" /> : <ProfileSection material={m} className="w-full h-full p-3" />}
                              {canEdit && <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadPhoto(p, f); e.target.value = '' }} />}
                            </label>
                            {canEdit && <div className="flex items-center justify-between mt-2 text-xs font-medium text-[#6b6b6b]">
                              <span className="inline-flex items-center gap-1"><Upload className="w-3 h-3" />{uploadingKey === p.key ? '…' : p.image_url ? T.photoChange : T.photo}</span>
                              {p.image_url && <button type="button" onClick={() => askRemove('', () => removePhoto(p), T.photoRemoveMsg(p.name || L.materials[p.material]))} className="hover:text-red-600" title={T.photoRemove}><Trash2 className="w-3.5 h-3.5" /></button>}
                            </div>}
                          </div>
                          <div className="flex-1 min-w-0 divide-y divide-gray-200/70">
                            {/* name and description */}
                            <div className="pb-5 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-3">
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.matName}</label>
                                <input value={p.name} placeholder={T.matNamePh} onChange={e => setProfile(p.key, { name: e.target.value })} disabled={!canEdit} className="w-full rounded-lg border border-gray-300 hover:border-gray-400 bg-white px-3 py-2 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.description}</label>
                                <input value={p.description} placeholder={T.descriptionPh} onChange={e => setProfile(p.key, { description: e.target.value })} disabled={!canEdit} className="w-full rounded-lg border border-gray-300 hover:border-gray-400 bg-white px-3 py-2 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                              </div>
                            </div>
                            {/* purchase prices per metre */}
                            <div className="py-5">
                              <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.metrePrices}</div>
                              <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3">{T.metrePricesHint}</p>
                              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <NumberInput label={T.frameM} unit={`${cur}/m`} value={p.frame_m} onValue={v => setProfile(p.key, { frame_m: v })} decimals={2} />
                                <NumberInput label={T.sashM} unit={`${cur}/m`} value={p.sash_m} onValue={v => setProfile(p.key, { sash_m: v })} decimals={2} />
                                <NumberInput label={T.mullionM} unit={`${cur}/m`} value={p.mullion_m} onValue={v => setProfile(p.key, { mullion_m: v })} decimals={2} />
                                <NumberInput label={T.beadM} unit={`${cur}/m`} value={p.bead_m} onValue={v => setProfile(p.key, { bead_m: v })} decimals={2} />
                              </div>
                            </div>
                            {/* visible widths + minimum price */}
                            <div className="py-5">
                              <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.widths}</div>
                              <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3">{T.widthsHint}</p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                                {([['frame_w', T.frameW, T.frameWHint, 70], ['sash_w', T.sashW, T.sashWHint, 78], ['mullion_w', T.mullionW, T.mullionWHint, 82], ['overlap_mm', T.overlapW, T.overlapWHint, 8]] as const).map(([k, label, hint, def]) => (
                                  <div key={k}>
                                    <NumberInput label={label} unit="mm" value={p[k]} onValue={v => setProfile(p.key, { [k]: v ?? def })} decimals={0} />
                                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{hint}</p>
                                  </div>
                                ))}
                              </div>
                              {/* worked example: how the widths turn into the sash and the glass the glazier bills */}
                              {(() => {
                                const W = 1200, H = 1400
                                const fw = p.frame_w ?? 70, sw = p.sash_w ?? 78, mw = p.mullion_w ?? 82
                                const ov = p.overlap_mm ?? 8, reb = pricing.glass_rebate_mm ?? 13
                                const ow = W - 2 * fw, oh = H - 2 * fw
                                const kw = ow + 2 * ov, kh = oh + 2 * ov
                                const vw = kw - 2 * sw, vh = kh - 2 * sw
                                const gw = vw + 2 * reb, gh = vh + 2 * reb
                                const m2 = (gw * gh / 1e6).toLocaleString(lang === 'sl' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 2 })
                                // each cell shows the whole sum, so the result can be checked by hand
                                const rows: [string, string, number, string, number][] = [
                                  [T.exStep1, `${W} − 2 × ${fw}`, ow, `${H} − 2 × ${fw}`, oh],
                                  [T.exStep2(ov), `${ow} + 2 × ${ov}`, kw, `${oh} + 2 × ${ov}`, kh],
                                  [T.exStep3, `${kw} − 2 × ${sw}`, vw, `${kh} − 2 × ${sw}`, vh],
                                  [T.exStep4(reb), `${vw} + 2 × ${reb}`, gw, `${vh} + 2 × ${reb}`, gh],
                                ]
                                return <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="text-sm font-semibold text-gray-900">{T.exWidthsTitle(W, H)}</div>
                                    <button type="button" onClick={() => setHideWidthsEx(x => !x)} className="shrink-0 inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline">
                                      {hideWidthsEx ? T.showExample : T.hideOpenings}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', !hideWidthsEx && 'rotate-180')} />
                                    </button>
                                  </div>
                                  {!hideWidthsEx && <>
                                  <div className="mt-3 overflow-x-auto">
                                    <table className="w-full text-sm tabular-nums">
                                      <thead>
                                        <tr className="text-xs font-medium text-gray-500 border-b border-gray-200">
                                          <th className="text-left font-medium pb-2 pr-3">{T.exColPart}</th>
                                          <th className="text-left font-medium pb-2 pr-3">{T.exColWidth}</th>
                                          <th className="text-left font-medium pb-2">{T.exColHeight}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {rows.map(([label, wCalc, wRes, hCalc, hRes], i) => (
                                          <tr key={i} className={cn('border-b border-gray-100 last:border-0 align-top', i === rows.length - 1 && 'bg-gray-50')}>
                                            <td className="py-3 pr-3 text-gray-900"><span className="text-gray-400 tabular-nums mr-2">{i + 1}</span>{label}</td>
                                            <td className="py-3 pr-3 text-gray-500 whitespace-nowrap">{wCalc} = <span className="font-semibold text-gray-900">{wRes}</span></td>
                                            <td className="py-3 text-gray-500 whitespace-nowrap">{hCalc} = <span className="font-semibold text-gray-900">{hRes}</span></td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                  <p className="text-sm font-semibold text-gray-900 mt-3">{T.exArea(m2)}</p>
                                  <p className="text-xs leading-5 text-gray-500 mt-3">{T.exWidthsNote(mw)}</p>
                                  </>}
                                </div>
                              })()}
                            </div>
                            <div className="py-5">
                              <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.minTitle}</div>
                              <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3">{T.minHint}</p>
                              <div className="max-w-[240px]"><NumberInput unit={cur} value={p.min} onValue={v => setProfile(p.key, { min: v })} decimals={2} /></div>
                            </div>
                            {/* where the profile is used: the product groups offered in step 1 */}
                            {groups.length > 0 && <div className="py-5">
                              <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.usedForTitle}</div>
                              <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5 mb-3">{T.usedForHint}</p>
                              <div className="flex flex-wrap gap-x-6 gap-y-2">
                                {groups.map(g => {
                                  const sel = serves(g)
                                  return <button key={g} type="button" disabled={!canEdit} onClick={() => toggleGroup(g)} className="inline-flex items-center gap-2 text-sm text-gray-900">
                                    <span className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', sel ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
                                      {sel && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                                    </span>{groupLabel(g)}
                                  </button>
                                })}
                              </div>
                            </div>}
                            {/* comparison with the cheapest profile of the material + remove */}
                            <div className="pt-5 flex flex-wrap items-center justify-between gap-3">
                              <div>{(() => {
                                const ref = (x: ProfileRow) => salePrice(x, REF.template, REF.w, REF.h)
                                const priced = list.filter(x => ref(x) > 0)
                                if (priced.length < 2 || !ref(p)) return null
                                const cheapest = priced.reduce((a, x) => (ref(x) < ref(a) ? x : a))
                                const pct = Math.round((ref(p) / ref(cheapest) - 1) * 100)
                                const isBase = p.key === cheapest.key || pct === 0
                                // only the dearer profiles say how much more a window costs; the cheapest needs no label
                                return isBase ? null
                                  : <span className="inline-flex items-center gap-1.5 rounded-lg px-[7px] py-[3px] text-xs font-semibold" style={{ color: '#52525b', backgroundColor: '#eeeff1' }}>
                                      {T.moreThan(pct, cheapest.name || L.materials[m])}
                                    </span>
                              })()}</div>
                              {canEdit && <div className="flex items-center gap-2">
                                <button type="button" onClick={() => setProfileToRemove(p)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" />{T.removeProfile}</button>
                                {/* saves the whole price list, so the profile is kept even if the page is left a moment later */}
                                <button type="button" disabled={saving} onClick={() => { if (!p.name.trim()) { toast.error(T.nameNeeded); return } save(true).then(ok => { if (ok) { setOpenProf(o => ({ ...o, [p.key]: false })); toast.success(T.saved) } }) }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#101112] hover:bg-[#2a2b2e] disabled:opacity-50"><Check className="w-3.5 h-3.5" />{T.saveProfile}</button>
                              </div>}
                            </div>
                          </div>
                        </div>
                        </div>}
                      </div>
                    })}
                    </div>}
                    {canEdit && <button type="button" onClick={() => addProfile(m)}
                      className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-white text-sm font-semibold text-gray-900 hover:border-gray-400 hover:bg-gray-50 transition-colors"><Plus className="w-4 h-4" />{T.addProfile}</button>}
                    <p className="text-xs leading-5 text-[#6b6b6b]">{T.photoHint}</p>
                    </div>
                  </div>}
                </div>
              )})}
            </div>
          </Step>

          {/* 3. hardware, glass, labour, margin */}
          {/* 4. colours of the profiles, per material */}
          <Step n={4} title={T.s4} hint={T.s4hint}
            preview={(() => {
              const all = MATERIALS.filter(m => matOn[m]).flatMap(m => (pricing.colors?.[m] ?? []).map(c => {
                const spec = parseColor(c.look)
                return spec ? <ColorSwatch key={m + c.id} spec={spec} size={20} rounded={6} /> : null
              })).filter(Boolean)
              const shown = all.slice(0, 12)
              return all.length > shown.length ? [...shown, <Chip key="more">+{all.length - shown.length}</Chip>] : shown
            })()}>
            <div className="space-y-2">
              {MATERIALS.filter(m => matOn[m]).map(m => {
                const list = pricing.colors?.[m] ?? []
                const setList = (next: ProfileColor[]) => { setPricing(x => ({ ...x, colors: { ...(x.colors ?? {}), [m]: next } })); touch() }
                const setColor = (id: string, patch: Partial<ProfileColor>) => setList(list.map(c => c.id === id ? { ...c, ...patch } : c))
                const open = !!openColors[m]
                const unused = WINDOW_COLORS.filter(p => !list.some(c => c.name.trim().toLowerCase() === p.sl.toLowerCase()
                  || (c.look === encodeColor(p.spec) && (c.code ?? '') === (p.code ?? ''))))
                return (
                <div key={m} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                  <div className="flex items-center gap-4 px-4 py-3">
                    <ProfileSection material={m} size={44} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-gray-900">{L.materials[m]}</div>
                      <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{T.colorCount(list.length)}</div>
                    </div>
                    {/* the first colours as a preview */}
                    <div className="hidden sm:flex items-center gap-1">
                      {list.slice(0, 10).map(c => { const spec = parseColor(c.look); return spec ? <ColorSwatch key={c.id} spec={spec} size={22} rounded={6} /> : null })}
                      {list.length > 10 && <span className="text-xs font-medium text-[#6b6b6b] ml-1">+{list.length - 10}</span>}
                    </div>
                    <button type="button" onClick={() => setOpenColors(o => ({ ...o, [m]: !open }))}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium text-gray-900 hover:bg-gray-100 transition-colors">
                      {open ? T.hideOpenings : T.showColors}<ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
                    </button>
                  </div>
                  {open && <div className="px-4 pb-4">
                    <div className="ml-[9px] pl-[25px] border-l-2 border-gray-200 space-y-3">
                      <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                        <div className="hidden md:grid grid-cols-[36px_minmax(0,1fr)_120px_180px_180px_36px] items-center gap-3 px-4 py-2 bg-gray-50 text-xs font-medium text-[#6b6b6b]">
                          <span /><span>{T.colorName}</span><span>{T.colorCode}</span><span className="text-right">{T.colorOne}</span><span className="text-right">{T.colorBoth}</span><span />
                        </div>
                        {list.map(c => {
                          const spec = parseColor(c.look)
                          // a code that says RAL (or is four digits) but is not a RAL colour
                          const code = (c.code ?? '').trim()
                          const badRal = !!code && (/ral/i.test(code) || /^\d{4}$/.test(code)) && !ralCode(code)
                          return <div key={c.id} className="grid grid-cols-[36px_minmax(0,1fr)_36px] md:grid-cols-[36px_minmax(0,1fr)_120px_180px_180px_36px] items-center gap-3 px-4 py-2">
                            {/* the swatch; solid colours can be changed with the colour picker */}
                            <label className={cn('relative w-8 h-8', canEdit && spec?.finish !== 'wood' && 'cursor-pointer')} title={c.look}>
                              {spec && <ColorSwatch spec={spec} size={32} rounded={8} />}
                              {canEdit && spec && spec.finish !== 'wood' && <input type="color" value={spec.hex}
                                onChange={e => {
                                  // a picked colour snaps to the closest RAL colour, so the code and the swatch always match
                                  const near = ralNearest(e.target.value)
                                  const autoName = !c.name.trim() || c.name === ralName(c.code)
                                  setColor(c.id, { look: encodeColor({ ...spec, hex: near.hex }), code: `RAL ${near.code}`, ...(autoName ? { name: ralName(near.code) ?? '' } : {}) })
                                }} className="absolute inset-0 opacity-0 cursor-pointer" />}
                            </label>
                            <input value={c.name} onChange={e => setColor(c.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.colorName}
                              className="w-full rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                            <input value={c.code ?? ''} disabled={!canEdit} placeholder="RAL …" title={T.ralHint}
                              onChange={e => {
                                // a RAL code colours the swatch and names an unnamed colour
                                const code = e.target.value, hex = ralHex(code)
                                setColor(c.id, { code, ...(hex ? { look: encodeColor({ hex, finish: spec && spec.finish !== 'wood' ? spec.finish : 'smooth' }) } : {}), ...(hex && !c.name.trim() ? { name: ralName(code) ?? '' } : {}) })
                              }}
                              className="hidden md:block w-full rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                            <div className="hidden md:block"><NumberInput unit="%" value={c.one} onValue={v => setColor(c.id, { one: v ?? 0 })} decimals={0} /></div>
                            <div className="hidden md:block"><NumberInput unit="%" value={c.both} onValue={v => setColor(c.id, { both: v ?? 0 })} decimals={0} /></div>
                            {canEdit ? <button type="button" onClick={() => askRemove(c.name, () => setList(list.filter(x => x.id !== c.id)))} title={T.remove}
                              className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button> : <span />}
                            {badRal && <p className="col-span-full -mt-1 md:pl-[48px] text-xs font-medium" style={{ color: '#8a6100' }}>{T.badRal(code)}</p>}
                          </div>
                        })}
                      </div>
                      {canEdit && <div className="flex flex-wrap items-center gap-3">
                        <span className="block w-64"><Select value="" placeholder={T.addColor} onChange={v => {
                          if (v === '__own') setList([...list, { id: newRoofId(), name: '', look: '#ffffff', one: 0, both: 0 }])
                          else { const p = WINDOW_COLORS.find(x => x.sl === v); if (p) setList([...list, { id: newRoofId(), name: p.sl, code: p.code, look: encodeColor(p.spec), one: p.pct * 2, both: p.pct * 3 }]) }
                        }} options={[...unused.map(p => ({ value: p.sl, label: p.sl, hint: p.code ?? undefined })), { value: '__own', label: T.ownColor }]} /></span>
                      </div>}
                    </div>
                  </div>}
                </div>
              )})}
              {!MATERIALS.some(m => matOn[m]) && <p className="text-sm text-[#5e5e5e]">{T.colorsNoMaterial}</p>}
            </div>
          </Step>

          <Step n={5} title={T.hwTitle} hint={T.hwIntro}>
            <div className="space-y-5">
              <div>
                <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  {/* column names once, like a table head (on phones every field keeps its own label) */}
                  <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_240px_240px] gap-3 px-3 py-2.5 bg-[#fbfbfb] border-b border-gray-200 text-sm font-medium text-[#5e5e5e]">
                    <div>{T.hwOpening}</div><div>{T.hwFixed}</div><div>{T.hwPerM}</div>
                  </div>
                  {(['tilt_turn', 'turn', 'tilt', 'passive', 'slide_window', 'slide', 'lift_slide'] as const).map(k => (
                    <div key={k} className="grid grid-cols-2 lg:grid-cols-[minmax(0,1fr)_240px_240px] gap-3 items-center px-3 py-2.5 lg:[&_label]:hidden">
                      <div className="col-span-2 lg:col-span-1 text-sm text-gray-900">{T.hw[k]}</div>
                      <NumberInput label={T.hwFixed} unit={`${cur}/${T.perSash}`} value={pricing.hw[k]} onValue={v => setHw(k, v)} decimals={2} />
                      <NumberInput label={T.hwPerM} unit={`${cur}/m`} value={pricing.hw_m[k]} onValue={v => setHwM(k, v)} decimals={2} />
                    </div>
                  ))}
                  {/* micro-ventilation: an option the customer picks, per sash that also tilts */}
                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(0,1fr)_240px_240px] gap-3 items-center px-3 py-2.5 lg:[&_label]:hidden">
                    <div className="col-span-2 lg:col-span-1"><div className="text-sm text-gray-900">{T.ventSash}</div><p className="text-xs leading-5 text-[#6b6b6b] mt-0.5">{T.ventHint}</p></div>
                    <NumberInput label={T.hwFixed} unit={`${cur}/${T.perSash}`} value={pricing.vent_sash ?? 0} onValue={v => setPrice({ vent_sash: v ?? 0 })} decimals={2} />
                    <div className="hidden lg:block text-sm text-[#a1a1aa] px-3">-</div>
                  </div>
                </div>
              </div>
            </div>
          </Step>

          {/* 6. glass packages: purchase price per m² of glass, the first one is the base glass */}
          <Step n={6} title={T.glassTitle} hint={T.glassHint}
            preview={(pricing.glass ?? []).map(g => <Chip key={g.id}><GlassIcon layers={g.layers ?? 2} size={16} />{g.name}</Chip>)}>
            {(() => {
              const list = pricing.glass ?? []
              const setList = (next: GlassType[]) => { setPricing(x => ({ ...x, glass: next })); touch() }
              const set = (id: string, patch: Partial<GlassType>) => setList(list.map(g => g.id === id ? { ...g, ...patch } : g))
              return <div className="space-y-3">
                <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  {list.map((g, i) => <div key={g.id} className="px-4 py-4 flex gap-4">
                    {/* the picture on the left, over the whole row */}
                    <div className="shrink-0 hidden sm:flex w-[84px] justify-center rounded-lg bg-gray-50 border border-gray-100 py-2 self-start"><GlassIcon layers={g.layers ?? 2} size={64} /></div>
                    <div className="flex-1 min-w-0 space-y-2">
                    {/* line 1: name, base badge, remove */}
                    <div className="flex items-center gap-3">
                      <input value={g.name} onChange={e => set(g.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.glassName}
                        className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                      {i === 0 && <span className="shrink-0 text-xs font-semibold rounded-lg px-[7px] py-[3px]" style={{ color: '#267a47', backgroundColor: '#dbfce7' }}>{T.baseIncluded}</span>}
                      {canEdit && list.length > 1 && <button type="button" onClick={() => askRemove(g.name, () => setList(list.filter(x => x.id !== g.id)))} title={T.remove}
                        className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                    {/* line 2: Ug, panes, purchase price */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <NumberInput label={T.ugLabel} unit="W/m²K" value={g.ug ?? null} onValue={v => set(g.id, { ug: v })} decimals={1} />
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium text-[#6b6b6b]">{T.glassLayers}</label>
                        <Select value={g.layers ?? 2} disabled={!canEdit} onChange={v => set(g.id, { layers: Number(v) })}
                          options={[{ value: 2, label: T.layers2 }, { value: 3, label: T.layers3 }]} />
                      </div>
                      <NumberInput label={T.glassCost} unit={`${cur}/m²`} value={g.cost_m2} onValue={v => set(g.id, { cost_m2: v ?? 0 })} decimals={2} />
                    </div>
                    {/* line 3: description on the customer's card */}
                    <div>
                      <label className="block text-xs font-medium text-[#6b6b6b] mb-1">{T.glassDescLabel}</label>
                      <textarea value={g.description ?? ''} onChange={e => set(g.id, { description: e.target.value })} disabled={!canEdit} placeholder={T.glassDescPh} rows={2}
                        className="w-full resize-y rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                    </div>
                    </div>
                  </div>)}
                </div>
                {canEdit && <button type="button" onClick={() => setList([...list, { id: newRoofId(), name: '', ug: null, layers: 2, cost_m2: 0 }])}
                  className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.addGlass}</button>}
                {/* the glazier's smallest billed area, for all glass */}
                <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-4">
                  <div>
                    <NumberInput label={T.glassRebate} unit="mm" value={pricing.glass_rebate_mm ?? 13} onValue={v => setPrice({ glass_rebate_mm: v ?? 0 })} decimals={0} />
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{T.glassRebateHint}</p>
                  </div>
                  <div>
                    <NumberInput label={T.glassMin} unit="m²" value={pricing.glass_min_m2 ?? 0} onValue={v => setPrice({ glass_min_m2: v ?? 0 })} decimals={2} />
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{T.glassMinHint}</p>
                  </div>
                </div>

                {/* spacers between the panes: the first one is in the base price, the others are surcharges */}
                {(() => {
                  const sp = pricing.spacers ?? []
                  const setSp = (next: SpacerType[]) => { setPricing(x => ({ ...x, spacers: next })); touch() }
                  const setOne = (id: string, patch: Partial<SpacerType>) => setSp(sp.map(x => x.id === id ? { ...x, ...patch } : x))
                  return <div className="mt-6 pt-5 border-t border-gray-100">
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.spacerTitle}</div>
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 mb-3">{T.spacerHint}</p>
                    {sp.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden mb-2">
                      {sp.map((x, i) => <div key={x.id} className="px-4 py-4 space-y-2">
                        <div className="flex items-center gap-3">
                          <input value={x.name} onChange={e => setOne(x.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.spacerName}
                            className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          {i === 0 && <span className="shrink-0 text-xs font-semibold rounded-lg px-[7px] py-[3px]" style={{ color: '#267a47', backgroundColor: '#dbfce7' }}>{T.baseIncluded}</span>}
                          {canEdit && sp.length > 1 && <button type="button" onClick={() => askRemove(x.name, () => setSp(sp.filter(y => y.id !== x.id)))} title={T.remove}
                            className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-[#6b6b6b]">{T.colorLabel}</label>
                            <input value={x.color ?? ''} onChange={e => setOne(x.id, { color: e.target.value })} disabled={!canEdit} placeholder={T.spacerColorPh} className="w-full rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          </div>
                          <NumberInput label={T.spacerCost} unit={`${cur}/m`} value={x.cost_m} onValue={v => setOne(x.id, { cost_m: v ?? 0 })} decimals={2} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#6b6b6b] mb-1">{T.glassDescLabel}</label>
                          <textarea value={x.description ?? ''} onChange={e => setOne(x.id, { description: e.target.value })} disabled={!canEdit} placeholder={T.spacerDescPh} rows={2}
                            className="w-full resize-y rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                        </div>
                      </div>)}
                    </div>}
                    {canEdit && <button type="button" onClick={() => setSp([...sp, { id: newRoofId(), name: '', color: '', cost_m: 0 }])}
                      className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.addSpacer}</button>}
                  </div>
                })()}
              </div>
            })()}
          </Step>

          {/* 7. handles: purchase price per handle, one per sash that opens with a handle */}
          <Step n={7} title={T.handleTitle} hint={T.handleHint}
            preview={(pricing.handles ?? []).map(h => <Chip key={h.id}>{h.name}</Chip>)}>
            {(() => {
              const list = pricing.handles ?? []
              const setList = (next: HandleType[]) => { setPricing(x => ({ ...x, handles: next })); touch() }
              const set = (id: string, patch: Partial<HandleType>) => setList(list.map(h => h.id === id ? { ...h, ...patch } : h))
              return <div className="space-y-3">
                <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                  {list.map((h, i) => {
                    return <div key={h.id} className="px-4 py-4 flex gap-4">
                      {/* the handle picture on the left: the supplier's photo, or the drawn handle in its colour */}
                      <div className="shrink-0 hidden sm:flex flex-col items-center gap-1.5 w-[104px] self-start">
                        <div className="w-full h-[92px] flex items-center justify-center rounded-lg bg-gray-50 border border-gray-100 overflow-hidden">
                          {uploadingKey === h.id ? <span className="text-xs text-[#6b6b6b]">…</span>
                            : h.image_url ? <img src={h.image_url} alt={h.name} className="max-w-full max-h-full object-contain p-1" />
                            : <HandleIcon look={h.look} lockable={h.lockable} shape={h.shape} size={64} />}
                        </div>
                        {canEdit && <div className="flex items-center gap-1">
                          <label className="inline-flex items-center justify-center text-center gap-1 px-1.5 py-1 leading-4 rounded-md text-xs font-medium text-[#6b6b6b] hover:text-gray-900 hover:bg-gray-100 cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" />{h.image_url ? T.changePhoto : T.choosePhoto}
                            <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadRoofPhoto(h.id, f, url => set(h.id, { image_url: url }), 'handles') }} />
                          </label>
                          {h.image_url && <button type="button" title={T.remove} onClick={() => askRemove('', () => set(h.id, { image_url: null }), T.handlePhotoRemoveMsg(h.name))}
                            className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        {/* line 1: name, base badge, remove */}
                        <div className="flex items-center gap-3">
                          <input value={h.name} onChange={e => set(h.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.handleName}
                            className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          {i === 0 && <span className="shrink-0 text-xs font-semibold rounded-lg px-[7px] py-[3px]" style={{ color: '#267a47', backgroundColor: '#dbfce7' }}>{T.baseIncluded}</span>}
                          {canEdit && list.length > 1 && <button type="button" onClick={() => askRemove(h.name, () => setList(list.filter(x => x.id !== h.id)))} title={T.remove}
                            className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                        </div>
                        {/* line 2: colour, purchase price, with a key */}
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 items-start">
                          <HandleColorPicker label={T.handleColor} look={h.look} code={h.code} disabled={!canEdit} customLabel={T.customColor} customShort={T.customShort} lang={lang}
                            onChange={(look, code) => set(h.id, { look, code })} />
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-[#6b6b6b]">{T.handleShape}</label>
                            <Select value={h.shape ?? 'square'} disabled={!canEdit} onChange={v => set(h.id, { shape: v as 'square' | 'round' })}
                              options={[{ value: 'square', label: T.shapeSquare }, { value: 'round', label: T.shapeRound }]} />
                          </div>
                          <NumberInput label={T.handleCost} unit={`${cur}/${T.perHandle}`} value={h.cost} onValue={v => set(h.id, { cost: v ?? 0 })} decimals={2} />
                        </div>
                        <Checkbox checked={!!h.lockable} onChange={v => { if (canEdit) set(h.id, { lockable: v }) }} label={T.handleKeyYes} />
                      </div>
                    </div>
                  })}
                </div>
                {canEdit && <button type="button" onClick={() => setList([...list, { id: newRoofId(), name: '', look: '#ffffff', cost: 0 }])}
                  className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.addHandle}</button>}
              </div>
            })()}
          </Step>

          {/* 8. window sills: inside and outside, purchase price per metre of the window width */}
          <Step n={8} title={T.sillTitle} hint={T.sillHint}
            preview={(pricing.sills ?? []).map(s => <Chip key={s.id}>{s.name}</Chip>)}>
            {(() => {
              const all = pricing.sills ?? []
              const setAll = (next: SillType[]) => { setPricing(x => ({ ...x, sills: next })); touch() }
              const set = (id: string, patch: Partial<SillType>) => setAll(all.map(x => x.id === id ? { ...x, ...patch } : x))
              return <div className="space-y-5">
                {(['inner', 'outer'] as const).map(side => {
                  const list = all.filter(x => x.side === side)
                  return <div key={side}>
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900 mb-3">{side === 'inner' ? T.sillInner : T.sillOuter}</div>
                    {/* the sill reaches into the reveal: longer than the window on both sides (one row, the explanation beside the field) */}
                    <div className="rounded-lg border border-gray-200 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_240px] gap-x-6 gap-y-2 items-center px-3 py-3 mb-3 sm:[&_label]:hidden">
                      <div>
                        <div className="text-sm text-gray-900">{T.sillOverhang}</div>
                        <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5">{T.sillOverhangHint}</p>
                      </div>
                      <NumberInput label={T.sillOverhang} unit="mm" value={(side === 'inner' ? pricing.sill_overhang_in : pricing.sill_overhang_out) ?? 0}
                        onValue={v => setPrice(side === 'inner' ? { sill_overhang_in: v ?? 0 } : { sill_overhang_out: v ?? 0 })} decimals={0} />
                    </div>
                    {list.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden mb-2">
                      {list.map(x => <div key={x.id} className="px-4 py-4 flex gap-4">
                        {/* picture: the supplier's photo, or the drawing of the material */}
                        <div className="shrink-0 hidden sm:flex flex-col items-center gap-1.5 w-[104px] self-start">
                          {!x.image_url && sillMaterialOf(x.material) === 'none' && uploadingKey !== x.id
                            // no material and no photo: the box itself asks for a picture
                            ? <label className={cn('w-full h-[80px] flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-gray-300 bg-white text-xs font-medium text-gray-500', canEdit && 'cursor-pointer hover:border-gray-400 hover:text-gray-700')}>
                                <ImagePlus className="w-5 h-5" />{T.addPicture}
                                {canEdit && <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadRoofPhoto(x.id, f, url => set(x.id, { image_url: url }), 'sills') }} />}
                              </label>
                            : <div className="w-full h-[80px] flex items-center justify-center rounded-lg bg-gray-50 border border-gray-100 overflow-hidden">
                                {uploadingKey === x.id ? <span className="text-xs text-[#6b6b6b]">…</span>
                                  : x.image_url ? <img src={x.image_url} alt={x.name} className="max-w-full max-h-full object-contain p-1" />
                                  : <SillIcon material={x.material} size={64} />}
                              </div>}
                          {canEdit && (x.image_url || sillMaterialOf(x.material) !== 'none') && <div className="flex items-center gap-1">
                            <label className="inline-flex items-center justify-center text-center gap-1 px-1.5 py-1 leading-4 rounded-md text-xs font-medium text-[#6b6b6b] hover:text-gray-900 hover:bg-gray-100 cursor-pointer transition-colors">
                              <Upload className="w-3.5 h-3.5" />{x.image_url ? T.changePhoto : T.choosePhoto}
                              <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadRoofPhoto(x.id, f, url => set(x.id, { image_url: url }), 'sills') }} />
                            </label>
                            {x.image_url && <button type="button" title={T.remove} onClick={() => askRemove('', () => set(x.id, { image_url: null }), T.sillPhotoRemoveMsg(x.name))}
                              className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>}
                          </div>}
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-3">
                            <input value={x.name} onChange={e => set(x.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.sillName}
                              className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                            {canEdit && <button type="button" onClick={() => askRemove(x.name, () => setAll(all.filter(y => y.id !== x.id)))} title={T.remove}
                              className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-medium text-[#6b6b6b]">{T.sillMaterial}</label>
                              <Select value={sillMaterialOf(x.material)} disabled={!canEdit} onChange={v => set(x.id, { material: v })}
                                options={SILL_MATERIALS.map(mt => ({ value: mt, label: T.sillMaterials[mt] }))} />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-medium text-[#6b6b6b]">{T.sillUnit}</label>
                              <Select value={x.unit ?? 'm'} disabled={!canEdit} onChange={v => set(x.id, { unit: v as 'm' | 'm2' })}
                                options={[{ value: 'm', label: T.sillPerM }, { value: 'm2', label: T.sillPerM2 }]} />
                            </div>
                            {x.unit === 'm2'
                              ? <NumberInput label={T.sillCost} unit={`${cur}/m²`} value={x.cost_m2 ?? 0} onValue={v => set(x.id, { cost_m2: v ?? 0 })} decimals={2} />
                              : <NumberInput label={T.sillCost} unit={`${cur}/m`} value={x.cost_m} onValue={v => set(x.id, { cost_m: v ?? 0 })} decimals={2} />}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                            <NumberInput label={T.sillDepth} unit="mm" value={x.depth_mm ?? null} onValue={v => set(x.id, { depth_mm: v })} decimals={0} />
                            <NumberInput label={T.sillThick} unit="mm" value={x.thickness_mm ?? null} onValue={v => set(x.id, { thickness_mm: v })} decimals={0} />
                            <p className="text-xs leading-5 text-[#6b6b6b] sm:pt-6">{x.unit === 'm2' ? T.sillPerM2Hint : T.sillPerMHint}</p>
                          </div>
                          <div>
                              <label className="block text-xs font-medium text-[#6b6b6b] mb-1">{T.glassDescLabel}</label>
                              <textarea value={x.description ?? ''} onChange={e => set(x.id, { description: e.target.value })} disabled={!canEdit} placeholder={T.sillDescPh} rows={2}
                                className="w-full resize-y rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          </div>
                        </div>
                      </div>)}
                    </div>}
                    {canEdit && (() => {
                      // standard sills that are not in the list (by name) can be added back with one click
                      const unused = STANDARD_SILLS.filter(st => st.side === side && !list.some(x => x.name.trim().toLowerCase() === st.name.toLowerCase()))
                      return <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => setAll([...all, { id: newSillId(), side, name: '', material: 'none', unit: 'm', cost_m: 0, depth_mm: side === 'inner' ? 250 : 180 }])}
                          className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline mr-2"><Plus className="w-4 h-4" />{side === 'inner' ? T.addSillInner : T.addSillOuter}</button>
                        {unused.length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                        {unused.map(st => <button key={st.name} type="button" onClick={() => setAll([...all, { ...st, id: newSillId() }])}
                          className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors">
                          <SillIcon material={st.material} size={16} />+ {st.name}</button>)}
                      </div>
                    })()}
                  </div>
                })}

                {/* finishing strips around the window: not in the base price, the customer adds them */}
                {(() => {
                  const tr = pricing.trims ?? []
                  const setTr = (next: TrimType[]) => { setPricing(x => ({ ...x, trims: next })); touch() }
                  const setOne = (id: string, patch: Partial<TrimType>) => setTr(tr.map(x => x.id === id ? { ...x, ...patch } : x))
                  return <div className="pt-5 border-t border-gray-100">
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.trimTitle}</div>
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 mb-3">{T.trimHint}</p>
                    {tr.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden mb-2">
                      {tr.map(x => <div key={x.id} className="px-4 py-4 space-y-2">
                        <div className="flex items-center gap-3">
                          <input value={x.name} onChange={e => setOne(x.id, { name: e.target.value })} disabled={!canEdit} placeholder={T.trimName}
                            className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          {canEdit && <button type="button" onClick={() => askRemove(x.name, () => setTr(tr.filter(y => y.id !== x.id)))} title={T.remove}
                            className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                          <NumberInput label={T.trimWidth} unit="mm" value={x.width_mm ?? null} onValue={v => setOne(x.id, { width_mm: v })} decimals={0} />
                          <NumberInput label={T.trimThick} unit="mm" value={x.thickness_mm ?? null} onValue={v => setOne(x.id, { thickness_mm: v })} decimals={0} />
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-[#6b6b6b]">{T.colorLabel}</label>
                            <input value={x.color ?? ''} onChange={e => setOne(x.id, { color: e.target.value })} disabled={!canEdit} placeholder={T.trimColorPh} className="w-full rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                          </div>
                          <NumberInput label={T.trimCost} unit={`${cur}/m`} value={x.cost_m} onValue={v => setOne(x.id, { cost_m: v ?? 0 })} decimals={2} />
                        </div>
                      </div>)}
                    </div>}
                    {canEdit && <button type="button" onClick={() => setTr([...tr, { id: newRoofId(), name: '', width_mm: null, thickness_mm: null, color: '', cost_m: 0 }])}
                      className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.addTrim}</button>}
                  </div>
                })()}
              </div>
            })()}
          </Step>

          {/* 9. shading and insect screens: purchase price per m² of the window, per opening sash or per piece */}
          <Step n={9} title={T.shadeTitle} hint={T.shadeHint}>
            {(() => {
              const all = pricing.shading ?? []
              const setAll = (next: ShadingType[]) => { setPricing(x => ({ ...x, shading: next })); touch() }
              const set = (id: string, patch: Partial<ShadingType>) => setAll(all.map(x => x.id === id ? { ...x, ...patch } : x))
              const upload = (id: string, f: File) => uploadRoofPhoto(id, f, url => set(id, { image_url: url }), 'shading')
              return <div className="space-y-5">
                {(['shade', 'screen'] as const).map(kind => {
                  const list = all.filter(x => x.kind === kind)
                  return <div key={kind}>
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900 mb-3">{kind === 'shade' ? T.shadeShades : T.shadeScreens}</div>
                    {list.length > 0 && <div className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden mb-2">
                      {list.map(x => {
                        const noPic = !x.image_url && (x.icon ?? 'none') === 'none'
                        return <div key={x.id} className="px-4 py-4 flex gap-4">
                          {/* picture: photo, drawing, or an empty box that asks for a picture */}
                          <div className="shrink-0 hidden sm:flex flex-col items-center gap-1.5 w-[104px] self-start">
                            {noPic && uploadingKey !== x.id
                              ? <label className={cn('w-full h-[80px] flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-gray-300 bg-white text-xs font-medium text-gray-500', canEdit && 'cursor-pointer hover:border-gray-400 hover:text-gray-700')}>
                                  <ImagePlus className="w-5 h-5" />{T.addPicture}
                                  {canEdit && <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(x.id, f) }} />}
                                </label>
                              : <div className="w-full h-[80px] flex items-center justify-center rounded-lg bg-gray-50 border border-gray-100 overflow-hidden">
                                  {uploadingKey === x.id ? <span className="text-xs text-[#6b6b6b]">…</span>
                                    : x.image_url ? <img src={x.image_url} alt={x.name} className="max-w-full max-h-full object-contain p-1" />
                                    : <ShadingIcon kind={x.icon} size={64} />}
                                </div>}
                            {canEdit && !noPic && <div className="flex items-center gap-1">
                              <label className="inline-flex items-center justify-center text-center gap-1 px-1.5 py-1 leading-4 rounded-md text-xs font-medium text-[#6b6b6b] hover:text-gray-900 hover:bg-gray-100 cursor-pointer transition-colors">
                                <Upload className="w-3.5 h-3.5" />{x.image_url ? T.changePhoto : T.choosePhoto}
                                <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(x.id, f) }} />
                              </label>
                              {x.image_url && <button type="button" title={T.remove} onClick={() => askRemove('', () => set(x.id, { image_url: null }), T.shadePhotoRemoveMsg(x.name))}
                                className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>}
                            </div>}
                          </div>
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-3">
                              <input value={x.name} onChange={e => set(x.id, { name: e.target.value })} disabled={!canEdit} placeholder={kind === 'shade' ? T.shadeNamePh : T.screenNamePh}
                                className="flex-1 min-w-0 rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                              {canEdit && <button type="button" onClick={() => askRemove(x.name, () => setAll(all.filter(y => y.id !== x.id)))} title={T.remove}
                                className="shrink-0 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.shadeDrawing}</label>
                                <Select value={x.icon ?? 'none'} disabled={!canEdit} onChange={v => { const icon = v as ShadingType['icon']; set(x.id, { icon, ...(icon === 'roller' ? {} : { allows_screen: false, strap: false, box: false }) }) }}
                                  options={SHADING_ICONS.filter(k => kind === 'shade' ? ['blinds', 'roller', 'pleated', 'none'].includes(k) : ['screen', 'screen_roll', 'screen_pleated', 'none'].includes(k)).map(k => ({ value: k as string, label: T.shadeIcons[k] }))} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[#6b6b6b]">{T.shadeUnit}</label>
                                <Select value={x.unit} disabled={!canEdit} onChange={v => set(x.id, { unit: v as ShadingType['unit'] })}
                                  options={(['m2', 'sash'] as const).map(u => ({ value: u as string, label: T.shadeUnits[u] }))} />
                              </div>
                              <NumberInput label={T.shadeMin} unit={cur} value={x.min ?? 0} onValue={v => set(x.id, { min: v ?? 0 })} decimals={2} />
                            </div>
                            {/* purchase prices, all four added up: for the whole window, or for every opening sash */}
                            <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3 items-start">
                              <NumberInput label={x.unit === 'sash' ? T.shadeFixedSash : T.shadeFixed} unit={cur} value={x.fixed ?? 0} onValue={v => set(x.id, { fixed: v ?? 0 })} decimals={2} />
                              <NumberInput label={x.unit === 'sash' ? T.shadePerWSash : T.shadePerW} unit={`${cur}/m`} value={x.per_w ?? 0} onValue={v => set(x.id, { per_w: v ?? 0 })} decimals={2} />
                              <NumberInput label={x.unit === 'sash' ? T.shadePerHSash : T.shadePerH} unit={`${cur}/m`} value={x.per_h ?? 0} onValue={v => set(x.id, { per_h: v ?? 0 })} decimals={2} />
                              <NumberInput label={x.unit === 'sash' ? T.shadeCostM2Sash : T.shadeCostM2} unit={`${cur}/m²`} value={x.cost} onValue={v => set(x.id, { cost: v ?? 0 })} decimals={2} />
                            </div>
                            {/* built-in insect screen: the shading allows it, the screen has its own (lower) prices for it */}
                            {kind === 'shade'
                              ? x.icon === 'roller' && <div className="rounded-lg border border-gray-200 divide-y divide-gray-100">
                                  {/* each option with a short explanation of what the customer then sees */}
                                  <div className="px-3 py-2.5">
                                    <Checkbox checked={!!x.allows_screen} onChange={v => { if (canEdit) set(x.id, { allows_screen: v }) }} label={T.allowsScreen} />
                                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 pl-[28px]">{T.allowsScreenHint}</p>
                                  </div>
                                  <div className="px-3 py-2.5">
                                    <Checkbox checked={!!x.strap} onChange={v => { if (canEdit) set(x.id, { strap: v }) }} label={T.hasStrap} />
                                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 pl-[28px]">{T.hasStrapHint}</p>
                                  </div>
                                  <div className="px-3 py-2.5">
                                    <Checkbox checked={!!x.box} onChange={v => { if (canEdit) set(x.id, { box: v, box_bevel_cost: x.box_bevel_cost ?? 0 }) }} label={T.hasBox} />
                                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 pl-[28px]">{T.hasBoxHint}</p>
                                    {x.box && <div className="mt-3 ml-[28px] flex flex-wrap items-start gap-4">
                                      {/* the two shapes the customer picks from, so it is clear what "bevelled" means */}
                                      <div className="flex gap-2">
                                        {(['square', 'bevel'] as const).map(k => <div key={k} className="flex flex-col items-center gap-1 rounded-lg border border-gray-200 bg-[#fbfbfb] px-2 pt-2 pb-1.5">
                                          <BoxArt shape={k} size={64} />
                                          <span className="text-xs font-medium text-[#6b6b6b]">{k === 'square' ? T.boxSquareLbl : T.boxBevelLbl}</span>
                                        </div>)}
                                      </div>
                                      <div className="flex-1 min-w-[200px] max-w-[320px]">
                                        <NumberInput label={T.bevelCost} unit={cur} value={x.box_bevel_cost ?? 0} onValue={v => set(x.id, { box_bevel_cost: v ?? 0 })} decimals={2} />
                                        <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{T.bevelCostHint}</p>
                                      </div>
                                    </div>}
                                    {x.box && <div className="mt-3 ml-[28px] grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[660px]">
                                      <div>
                                        <NumberInput label={T.boxH} unit="mm" value={x.box_h ?? 0} onValue={v => set(x.id, { box_h: v ?? 0 })} />
                                        <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{T.boxHHint}</p>
                                      </div>
                                      <div>
                                        <NumberInput label={T.adapterM} unit={`${cur}/m`} value={x.adapter_m ?? 0} onValue={v => set(x.id, { adapter_m: v ?? 0 })} decimals={2} />
                                        <p className="text-xs leading-5 text-[#6b6b6b] mt-1.5">{T.adapterMHint}</p>
                                      </div>
                                    </div>}
                                  </div>
                                </div>
                              : <div className="space-y-2">
                                  <div className="rounded-lg border border-gray-200 px-3 py-2.5">
                                    <Checkbox checked={!!x.can_integrate} onChange={v => { if (canEdit) set(x.id, { can_integrate: v, integrated: x.integrated ?? {} }) }} label={T.canIntegrate} />
                                    <p className="text-xs leading-5 text-[#6b6b6b] mt-1 pl-[28px]">{T.canIntegrateHint}</p>
                                  </div>
                                  {x.can_integrate && <div className="rounded-lg bg-[#fbfbfb] border border-gray-200 p-3">
                                    <div className="text-xs leading-5 text-[#6b6b6b] mb-4">{T.integratedTitle}</div>
                                    <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3 items-start">
                                      {(['fixed', 'per_w', 'per_h', 'cost'] as const).map(f => (
                                        <NumberInput key={f} label={f === 'fixed' ? T.shadeFixed : f === 'per_w' ? T.shadePerW : f === 'per_h' ? T.shadePerH : T.shadeCostM2}
                                          unit={f === 'fixed' ? cur : f === 'cost' ? `${cur}/m²` : `${cur}/m`}
                                          value={x.integrated?.[f] ?? 0} onValue={v => set(x.id, { integrated: { ...(x.integrated ?? {}), [f]: v ?? 0 } })} decimals={2} />
                                      ))}
                                    </div>
                                  </div>}
                                </div>}
                            <div>
                              <label className="block text-xs font-medium text-[#6b6b6b] mb-1">{T.glassDescLabel}</label>
                              <textarea value={x.description ?? ''} onChange={e => set(x.id, { description: e.target.value })} disabled={!canEdit} placeholder={T.shadeDescPh} rows={2}
                                className="w-full resize-y rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                            </div>
                          </div>
                        </div>
                      })}
                    </div>}
                    {canEdit && (() => {
                      const unused = STANDARD_SHADING.filter(st => st.kind === kind && !list.some(x => x.name.trim().toLowerCase() === st.name.toLowerCase()))
                      return <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => setAll([...all, { id: newSillId(), kind, name: '', unit: kind === 'shade' ? 'm2' : 'sash', icon: 'none', cost: 0 }])}
                          className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline mr-2"><Plus className="w-4 h-4" />{kind === 'shade' ? T.addShade : T.addScreen}</button>
                        {unused.length > 0 && <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>}
                        {unused.map(st => <button key={st.name} type="button" onClick={() => setAll([...all, { ...st, id: newSillId() }])}
                          className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors">
                          <ShadingIcon kind={st.icon} size={16} />+ {st.name}</button>)}
                      </div>
                    })()}
                  </div>
                })}
                {/* colours of the shading: the customer picks one of these; no surcharge */}
                {(() => {
                  const own = pricing.shade_colors ?? []
                  const setOwn = (next: ShadeColor[]) => { setPricing(x => ({ ...x, shade_colors: next })); touch() }
                  const shown = own.length ? own : DEFAULT_SHADE_COLORS
                  const unusedPresets = SHADE_PRESETS.filter(p => !own.some(c => c.id === p.id))
                  // the first change turns the default list into the supplier's own list
                  const base = own.length ? own : DEFAULT_SHADE_COLORS
                  const ralFill = (code: string) => { const hex = ralHex(code); setNewShade(v => ({ ...v, code, ...(hex ? { hex, name: v.name.trim() ? v.name : (ralName(code) ?? v.name) } : {}) })) }
                  return <div className="pt-5 border-t border-gray-100">
                    <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.shadeColTitle}</div>
                    <div className="text-sm text-[#5e5e5e] mt-1 mb-3 max-w-[640px]">{T.shadeColHint}</div>
                    <div className="flex flex-wrap gap-2">
                      {shown.map(c => <span key={c.id} className="inline-flex items-center gap-2 h-10 pl-2 pr-2 rounded-[10px] border border-gray-200 bg-white text-sm font-medium text-gray-900">
                        <span className="w-[22px] h-[22px] rounded-md border border-black/10" style={{ background: c.hex }} />{shadeColorName(c, lang)}
                        <button type="button" aria-label={T.shadeColRemove} title={T.shadeColRemove} onClick={() => setOwn(base.filter(x => x.id !== c.id))} className="p-1 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100"><Trash2 className="w-3.5 h-3.5" /></button>
                      </span>)}
                    </div>
                    {!own.length && <div className="text-xs text-[#6b6b6b] mt-2">{T.shadeColDefault}</div>}
                    {unusedPresets.length > 0 && <div className="flex flex-wrap items-center gap-2 mt-3">
                      <span className="text-xs font-medium text-[#6b6b6b]">{T.quickAdd}</span>
                      {unusedPresets.map(p => <button key={p.id} type="button" onClick={() => setOwn([...base, p])}
                        className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors">
                        <span className="w-4 h-4 rounded border border-black/10" style={{ background: p.hex }} />+ {shadeColorName(p, lang)}</button>)}
                    </div>}
                    <div className="flex flex-wrap items-end gap-3 mt-4">
                      <label className="flex flex-col gap-1 text-sm font-semibold text-gray-900">{T.shadeColName}
                        <input value={newShade.name} onChange={e => setNewShade(v => ({ ...v, name: e.target.value.slice(0, 40) }))} className="h-10 w-full sm:w-[200px] rounded-lg border border-gray-300 hover:border-gray-400 bg-white px-3 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                      </label>
                      <label className="flex flex-col gap-1 text-sm font-semibold text-gray-900">{T.shadeColCode}
                        <input value={newShade.code} onChange={e => ralFill(e.target.value)} placeholder="RAL 7016" className="h-10 w-[140px] rounded-lg border border-gray-300 hover:border-gray-400 bg-white px-3 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                      </label>
                      <input type="color" value={newShade.hex} onChange={e => setNewShade(v => ({ ...v, hex: e.target.value }))} aria-label={T.shadeColName} className="h-10 w-12 rounded border border-gray-200 bg-white p-1" />
                      <button type="button" onClick={() => {
                        const name = newShade.name.trim()
                        if (!name) { toast.error(T.shadeColNeedName); return }
                        setOwn([...base, { id: 'c' + Math.random().toString(36).slice(2, 9), name, hex: newShade.hex }])
                        setNewShade({ name: '', hex: '#8b9094', code: '' })
                      }} className="inline-flex items-center gap-1 h-10 px-3 rounded-[10px] text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.shadeColAdd}</button>
                      {own.length > 0 && <button type="button" onClick={() => setOwn([])} className="h-10 px-2 text-xs font-medium text-[#6b6b6b] hover:text-gray-900 hover:underline">{T.shadeColReset}</button>}
                    </div>
                  </div>
                })()}
              </div>
            })()}
          </Step>

          {/* 10. labour, waste and margin: closes the window itself (the margin goes on the whole window, not on the services below) */}
          <Step n={10} title={T.s3} hint={T.s3hint}>
            <div className="text-base font-semibold tracking-[-0.01em] text-gray-900">{T.labourGroup}</div>
            <p className="text-xs leading-5 text-[#52525b] mt-1.5 mb-5 tabular-nums">{T.labourHint} {T.labourExFrame(fmt2(pricing.labour_window), fmt2(pricing.labour_frame_m ?? 0), fmt2((pricing.labour_window ?? 0) + 4 * (pricing.labour_frame_m ?? 0)))}</p>
            {/* labour per part of the window, like a table: fixed cost and cost per metre (on phones every field keeps its own label) */}
            <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 overflow-hidden">
              <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_240px_240px] gap-3 px-3 py-2.5 bg-[#fbfbfb] border-b border-gray-200 text-sm font-medium text-[#5e5e5e]">
                <div>{T.labPart}</div><div>{T.labFixed}</div><div>{T.labPerM}</div>
              </div>
              {([
                [T.labFrame, 'labour_window', 30, T.perFrame, 'labour_frame_m'],
                [T.labSash, 'labour_sash', 22, T.perSash, 'labour_sash_m'],
                [T.labField, 'labour_field', 12, T.perPiece, null, T.labFieldHint],
                [T.labBar, 'labour_bar', 8, T.perPiece, null],
              ] as const).map(([label, fk, fd, per, mk, hint]) => (
                <div key={fk} className="grid grid-cols-2 lg:grid-cols-[minmax(0,1fr)_240px_240px] gap-3 items-center px-3 py-2.5 lg:[&_label]:hidden">
                  <div className="col-span-2 lg:col-span-1"><div className="text-sm text-gray-900">{label}</div>{hint && <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5">{hint}</p>}</div>
                  <NumberInput label={T.labFixed} unit={`${cur}/${per}`} value={(pricing as any)[fk] ?? fd} onValue={v => setPrice({ [fk]: v ?? 0 } as any)} decimals={2} />
                  {mk ? <NumberInput label={T.labPerM} unit={`${cur}/m`} value={(pricing as any)[mk] ?? 0} onValue={v => setPrice({ [mk]: v ?? 0 } as any)} decimals={2} />
                    : <div className="hidden lg:block text-sm text-[#a1a1aa] px-3">-</div>}
                </div>
              ))}
            </div>
            <div className="mt-6 sm:max-w-[420px]">
              <NumberInput label={T.labourM2} unit={`${cur}/m²`} value={pricing.labour_m2 ?? 0} onValue={v => setPrice({ labour_m2: v ?? 0 })} decimals={2} />
            </div>

            {/* waste and margins: one row each, the explanation beside the field */}
            <div className="text-base font-semibold tracking-[-0.01em] text-gray-900 mt-10 mb-3">{T.marginGroup}</div>
            <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 overflow-hidden">
              {([
                [T.waste, T.wasteHint, pricing.waste_pct, (v: number | null) => setPrice({ waste_pct: v ?? 0 })],
                [T.margin, T.marginHint, pricing.margin_pct, (v: number | null) => setPrice({ margin_pct: v ?? 0 })],
                [T.labourMargin, T.labourMarginHint, pricing.labour_margin_pct ?? pricing.margin_pct, (v: number | null) => setPrice({ labour_margin_pct: v ?? 0 })],
              ] as const).map(([label, hint, value, onValue]) => (
                <div key={label} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_240px] gap-x-6 gap-y-2 items-center px-3 py-3 sm:[&_label]:hidden">
                  <div>
                    <div className="text-sm text-gray-900">{label}</div>
                    <p className="text-xs leading-5 text-[#6b6b6b] mt-0.5">{hint}</p>
                  </div>
                  <NumberInput label={label} unit="%" value={value} onValue={onValue} decimals={0} />
                </div>
              ))}
            </div>
          </Step>

          {/* 11. kinds of installation: the customer picks one, the first is picked in advance */}
          <Step n={11} title={T.installTitle} hint={T.installHint}>
            {serviceCards('installation', true, { namePh: T.installNamePh, descPh: T.installDescPh, add: T.addInstall })}
          </Step>

          {/* 12. kinds of removal: the customer picks one or none, nothing picked in advance */}
          <Step n={12} title={T.removalTitle} hint={T.removalHint}>
            {serviceCards('removal', false, { namePh: T.removalNamePh, descPh: T.removalDescPh, add: T.addRemoval })}
          </Step>

          {/* 13. finishing work: the customer picks what they need */}
          <Step n={13} title={T.finishTitle} hint={T.finishHint}>
            {serviceCards('finishing', false, { namePh: T.finishNamePh, descPh: T.finishDescPh, add: T.addFinish }, false, true)}
          </Step>

          {/* 14. transport and disposal: a flat amount per quote plus an amount per window */}
          <Step n={14} title={T.transportTitle} hint={T.transportHint}>
            {serviceCards('transport', false, { namePh: T.transportNamePh, descPh: T.transportDescPh, add: T.addTransport }, true)}
          </Step>

          {/* 11+. extras and services (colour, glass and handles of built windows have their own steps) */}
          {sections.filter(sec => !OWN_STEP_GROUPS.includes(sec.group)).map((sec, i) => {
            const rows = options.filter(o => o.group_key === sec.group)
            const unused = sec.presets.filter(p => !rows.some(r => r.name.trim().toLowerCase() === p.name.toLowerCase()))
            return (
              <Step key={sec.group} n={i + 15} title={sec.title} hint={sec.hint}>
                <div className="space-y-2">
                  {rows.map(r => (
                    <div key={r.key} className="flex flex-wrap items-center gap-2">
                      {sec.group === 'color' && <label className="relative w-9 h-9 rounded-full border border-gray-300 shrink-0 cursor-pointer overflow-hidden" style={{ backgroundColor: r.swatch ?? '#ffffff' }} title={r.swatch}>
                        <input type="color" value={r.swatch ?? '#ffffff'} disabled={!canEdit} onChange={e => setOption(r.key, { swatch: e.target.value })} className="absolute inset-0 opacity-0 cursor-pointer" />
                      </label>}
                      <input value={r.name} onChange={e => setOption(r.key, { name: e.target.value })} placeholder={T.name} disabled={!canEdit}
                        className="flex-1 min-w-[200px] rounded-lg border border-gray-300 hover:border-gray-400 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
                      <div className="w-32"><NumberInput value={r.price} onValue={v => setOption(r.key, { price: v })} unit={r.pricing === 'percent' ? '%' : cur} decimals={2} /></div>
                      {sec.units.length > 1
                        ? <span className="block w-48"><Select value={r.pricing} disabled={!canEdit} onChange={v => setOption(r.key, { pricing: v as OptionPricing })}
                            options={sec.units.map(u => ({ value: u as string, label: L.pricing[u] }))} /></span>
                        : <span className="text-sm text-gray-500 px-1">{L.pricing[r.pricing]}</span>}
                      <button type="button" disabled={!canEdit} onClick={() => setDefault(sec, r)} title={T.dflt}
                        className={cn('inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border text-xs font-medium transition-colors', r.is_default ? 'border-[#101112] bg-white text-gray-900' : 'border-gray-200 text-[#5e5e5e] hover:text-gray-900 hover:border-gray-400')}>
                        {r.is_default && <Check className="w-3 h-3" />}{T.dflt}
                      </button>
                      {canEdit && <button type="button" onClick={() => askRemove(r.name, () => removeOption(r))} title={T.remove} className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  ))}
                </div>
                {canEdit && <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button type="button" onClick={() => addOption(sec)} className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 hover:underline"><Plus className="w-4 h-4" />{T.add}</button>
                  {unused.length > 0 && <>
                    <span className="text-xs font-medium text-[#6b6b6b] ml-2">{T.quick}</span>
                    {unused.map(p => <button key={p.name} type="button" onClick={() => addOption(sec, p)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border border-gray-200 bg-white text-xs font-medium text-gray-900 hover:bg-[#fbfbfb] hover:border-gray-300 transition-colors">{p.swatch && <span className="w-3 h-3 rounded-full border border-gray-300" style={{ backgroundColor: p.swatch }} />}+ {p.name}</button>)}
                  </>}
                </div>}
              </Step>
            )
          })}



        </div>}
        </div>

      </div>

      </StepsShown.Provider>
      {/* sticky save bar */}
      {!embed && canEdit && dirty && <div className="fixed bottom-0 right-0 left-0 lg:left-72 z-30 bg-white border-t border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-end gap-3">
        <span className="text-sm font-medium text-[#5e5e5e]">{T.unsaved}</span>
        <Button onClick={() => save()} loading={saving} className="gap-2"><Check className="w-4 h-4" />{T.save}</Button>
      </div>}
    </div>
  )
}

/** Row picture: drawn directly 64 px high, the same on every level (product groups, window types, top lights). */
function RowPic({ spec, width, height = 1300, slim = true }: { spec: WindowSpec; width: number; height?: number; slim?: boolean }) {
  return (
    <div className="w-[120px] h-[64px] flex items-center justify-center shrink-0">
      <SpecDrawing spec={spec} width={width} height={height} size={Math.round(64 * Math.max(width, height) / height)} plain photo slim={slim} />
    </div>
  )
}

/** "Select all" of a list: one tick with three states (all / some / none) at the top, in line with the ticks below. */
function AllRow({ all, some, onToggle, label, count, disabled, plain }: { all: boolean; some: boolean; onToggle: () => void; label: string; count: string; disabled?: boolean; plain?: boolean }) {
  return (
    <div className={cn('flex items-center gap-4', plain ? 'pb-1' : 'px-4 py-2.5 bg-[#fbfbfb]')}>
      <button type="button" disabled={disabled} onClick={onToggle} title={all ? 'Počisti vse' : 'Izberi vse'}
        className={cn('w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0 border', some ? 'bg-[#101112] border-[#101112]' : 'border-gray-300 bg-white')}>
        {all ? <Check className="w-3 h-3 text-white" strokeWidth={3} /> : some ? <span className="w-2 h-0.5 rounded bg-white" /> : null}
      </button>
      <span className="text-xs font-medium text-gray-900">{label}</span>
      <span className="text-xs font-medium text-[#6b6b6b]">{count}</span>
    </div>
  )
}


/** A product group in the price list: one row you open with the arrow. */
/** one product group of step 2: a plain row (title and short summary) that opens with the arrow */
function Fold({ open, onToggle, title, summary, pic, children }: { open: boolean; onToggle: () => void; title: string; summary: string; pic?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={cn('rounded-xl border bg-white overflow-hidden transition-colors', open ? 'border-gray-300' : 'border-gray-200')}>
      <button type="button" onClick={onToggle} className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-gray-50">
        {pic && <div className="w-[120px] h-[72px] flex items-center justify-center shrink-0 [&_svg]:max-w-full [&_svg]:max-h-full [&_svg]:w-auto [&_svg]:h-auto">{pic}</div>}
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-gray-900">{title}</div>
          <div className="text-xs font-medium text-[#6b6b6b] mt-0.5">{summary}</div>
        </div>
        <ChevronDown className={cn('w-4 h-4 text-gray-500 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="border-t border-gray-100 p-4">{children}</div>}
    </div>
  )
}

// Selected card: black outline, light blue tint and a check badge in the corner (same everywhere)
const SEL_ON = 'border-[#101112] bg-[#f5f8ff] shadow-[inset_0_0_0_1px_#101112]'
const SEL_OFF = 'border-gray-200 bg-white hover:border-gray-300'
function SelBadge() {
  return <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#101112] text-white flex items-center justify-center shadow-sm"><Check className="w-3 h-3" strokeWidth={3} /></span>
}

function Step({ n, title, hint, preview, children }: { n: number; title: string; hint: string; preview?: React.ReactNode; children: React.ReactNode }) {
  const shown = useContext(StepsShown)
  if (shown && !shown.includes(Math.min(n, 15))) return null
  // in the guided set-up with one topic per step the page heading already says what to do; the card keeps the text
  // only where it explains how the price is worked out (the first steps would just repeat the heading)
  if (shown && shown.length === 1 && n < 15) return (
    <section className="bg-white rounded-xl border border-gray-200 p-5">
      {hint && ![1, 2, 3, 4].includes(n) && <p className="text-sm leading-5 text-[#52525b] mb-5">{hint}</p>}
      {children}
    </section>
  )
  if (shown) return (
    <section className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-start gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <p className="text-xs font-medium text-[#6b6b6b] mt-1 max-w-3xl">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  )
  return <CollapsibleStep n={n} title={title} hint={hint} preview={preview}>{children}</CollapsibleStep>
}

/**
 * On the whole page the fourteen sections would drop hundreds of fields on the user at once, so each one
 * starts closed: the card shows its number, title and what it covers, and opens on "Uredi".
 */
/** one small piece of what a step holds, shown on the closed card */
function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#e4e4e7] bg-white text-[12.5px] font-medium text-[#52525b] whitespace-nowrap max-w-full overflow-hidden text-ellipsis">
      {children}
    </span>
  )
}

function CollapsibleStep({ n, title, hint, preview, children }: { n: number; title: string; hint: string; preview?: React.ReactNode; children: React.ReactNode }) {
  const { lang } = useLanguage()
  const sl = lang === 'sl'
  const [open, setOpen] = useState(false)
  return (
    <section className={cn('bg-white rounded-xl border transition-colors', open ? 'border-gray-300' : 'border-gray-200')}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full flex items-start gap-4 p-5 sm:p-6 text-left">
        <span className="w-7 h-7 rounded-full bg-gray-900 text-white text-[12px] font-semibold flex items-center justify-center shrink-0 mt-px">{n}</span>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-semibold text-gray-900 leading-6">{title}</h2>
          {/* open, the step explains itself; closed, it shows what is set up inside it */}
          {open
            ? <p className="text-[13px] leading-[1.6] text-[#6b6b6b] mt-1.5 max-w-[68ch]">{hint}</p>
            : preview && <div className="mt-3.5 flex flex-wrap items-center gap-2">{preview}</div>}
        </div>
        <span className={cn('shrink-0 inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border text-sm font-medium transition-colors',
          open ? 'border-[#101112] bg-[#101112] text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-400')}>
          {open ? (sl ? 'Skrij' : 'Hide') : <><Pencil className="w-3.5 h-3.5" /><span className="hidden sm:inline">{sl ? 'Uredi' : 'Edit'}</span></>}
          <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && <div className="px-5 sm:px-6 pb-6 border-t border-gray-100 pt-5">{children}</div>}
    </section>
  )
}


/** Handle colour: a dropdown (like the filters) with a colour circle per common colour; the last entry opens
 *  the colour picker, and a picked colour snaps to the nearest RAL. */
function HandleColorPicker({ label, look, code, disabled, onChange, customLabel, customShort, lang }: {
  label: string; look?: string; code?: string; disabled?: boolean; onChange: (look: string, code: string | undefined) => void
  customLabel: string; customShort: string; lang: string
}) {
  const [open, setOpen] = useState(false)
  // the menu is drawn over the whole page (portal), so no card or list can cut it off;
  // it opens upwards when there is not enough room below the field
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number }>({ left: 0, width: 0 })
  const ref = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const [ralIn, setRalIn] = useState('')
  const ralNum = ralIn.replace(/[^0-9]/g, '')
  const ralFound = ralNum.length === 4 ? ralHex(`RAL ${ralNum}`) : null
  const applyRal = () => { if (!ralFound) return; onChange(encodeColor({ ...(spec ?? { finish: 'smooth' }), hex: ralFound } as any), `RAL ${ralNum}`); setRalIn(''); setOpen(false) }
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false)
    }
    const shut = () => setOpen(false)
    document.addEventListener('mousedown', close)
    window.addEventListener('scroll', shut, true)
    window.addEventListener('resize', shut)
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut) }
  }, [open])
  function toggle() {
    if (open) { setOpen(false); return }
    const b = btnRef.current?.getBoundingClientRect()
    if (!b) return
    const MENU_H = 360, below = window.innerHeight - b.bottom
    setPos(below < MENU_H && b.top > below
      ? { left: b.left, width: b.width, bottom: window.innerHeight - b.top + 4 }
      : { left: b.left, width: b.width, top: b.bottom + 4 })
    setOpen(true)
  }
  const spec = parseColor(look ?? '#ffffff')
  const preset = HANDLE_COLORS.find(c => c.look.toLowerCase() === (look ?? '').toLowerCase())
  const nameOf = (c: typeof HANDLE_COLORS[number]) => (lang === 'en' ? c.en : c.sl)
  const customCode = code || (spec ? `RAL ${ralNearest(spec.hex).code}` : '')
  const circle = (lk: string, size = 20) => { const sp = parseColor(lk); return sp ? <ColorSwatch spec={sp} size={size} rounded={size / 2} /> : null }
  return <div className="flex flex-col gap-1" ref={ref}>
    <span className="field-label text-xs">{label}</span>
    <div className="relative">
      <button ref={btnRef} type="button" disabled={disabled} onClick={toggle}
        className="w-full flex items-center gap-2 h-10 rounded-lg border border-gray-300 hover:border-gray-400 bg-white pl-2.5 pr-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] disabled:hover:border-gray-300">
        {circle(look ?? '#ffffff')}
        <span className="flex-1 min-w-0 truncate">
          <span className="text-gray-900">{preset ? nameOf(preset) : customShort}</span>
          <span className="text-[#5e5e5e]"> {preset ? preset.code ?? '' : customCode}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
      </button>
      {open && createPortal(<div ref={menuRef} className="fixed z-[100] bg-white border border-gray-200 rounded-lg shadow-lg py-1 w-max max-h-[80vh] overflow-y-auto"
        style={{ left: pos.left, minWidth: pos.width, top: pos.top, bottom: pos.bottom }}>
        {HANDLE_COLORS.map(c => {
          const on = preset?.look === c.look
          return <button key={c.look} type="button" onClick={() => { onChange(c.look, c.code); setOpen(false) }}
            className={cn('flex w-full items-center gap-2.5 px-3 py-1.5 text-sm whitespace-nowrap hover:bg-[#f4f4f5] transition-colors', on ? 'text-gray-900 font-medium' : 'text-gray-700')}>
            {circle(c.look)}
            <span className="flex-1 text-left">{nameOf(c)}</span>
            {c.code && <span className="text-xs text-[#6b6b6b]">{c.code}</span>}
            <Check className={cn('w-3.5 h-3.5', on ? 'text-gray-900' : 'invisible')} />
          </button>
        })}
        <div className="my-1 border-t border-gray-100" />
        {/* own colour: opens the colour picker */}
        <button type="button" onClick={() => { setOpen(false); pickRef.current?.click() }}
          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-sm whitespace-nowrap text-gray-700 hover:bg-[#f4f4f5] transition-colors">
          <span className="w-5 h-5 rounded-full shrink-0 border border-dashed border-gray-300 bg-white flex items-center justify-center"><Pipette className="w-3 h-3 text-gray-500" /></span>
          <span className="flex-1 text-left">{customLabel}</span>
          {!preset && <span className="text-xs text-[#6b6b6b]">{customCode}</span>}
          <Check className={cn('w-3.5 h-3.5', !preset ? 'text-gray-900' : 'invisible')} />
        </button>
        {/* or type the RAL code straight in */}
        <div className="flex items-center gap-2 px-3 pt-1.5 pb-2">
          <span className="w-5 h-5 shrink-0 rounded-full border border-gray-200" style={{ background: ralFound ?? '#fff' }} />
          <input value={ralIn} onChange={e => setRalIn(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyRal() } }}
            placeholder={lang === 'en' ? 'e.g. RAL 7016' : 'npr. RAL 7016'}
            className="w-[150px] rounded-md border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112]" />
          <button type="button" disabled={!ralFound} onClick={applyRal}
            className="px-2 py-1 rounded-md text-sm font-medium text-white bg-[#101112] disabled:opacity-30">{lang === 'en' ? 'Use' : 'Uporabi'}</button>
        </div>
      </div>, document.body)}
      <input ref={pickRef} type="color" value={spec?.hex ?? '#ffffff'} tabIndex={-1} aria-hidden className="absolute left-2 bottom-0 w-6 h-0 opacity-0 pointer-events-none"
        onChange={e => { const near = ralNearest(e.target.value); onChange(encodeColor({ ...(spec ?? { finish: 'smooth' }), hex: near.hex } as any), `RAL ${near.code}`) }} />
    </div>
  </div>
}

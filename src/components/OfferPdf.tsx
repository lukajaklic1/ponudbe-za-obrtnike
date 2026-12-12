import { Document, Page, Text, View, StyleSheet, Font, Image } from '@react-pdf/renderer'
import { Fragment } from 'react'
import { parseTerms, type TermsInline } from '../lib/richTerms'
import type { OfferSnapshot, OfferSnapshotLine } from '../types/database'
import FontRegular from '../assets/Arial.ttf?url'
import FontBold from '../assets/Arial-Bold.ttf?url'

Font.register({
  family: 'Roboto',
  fonts: [
    { src: FontRegular, fontWeight: 400 },
    { src: FontBold, fontWeight: 700 },
  ],
})

// the same quiet palette as the app: near-black text, grey labels, no colour.
// the rules are black and crisp, like a printed offer: weight tells them apart, never a washed-out grey
const c = {
  text: '#101112',
  muted: '#101112',
  faint: '#101112',
  border: '#101112',
  white: '#ffffff',
}
/** the three rules the document is drawn with */
const RULE = 1.4   // the document's own divisions: the title, the total
const LINE = 0.8   // a section or a table heading
const HAIR = 0.4   // between the lines of a list

const s = StyleSheet.create({
  page: { fontFamily: 'Roboto', fontSize: 9, color: c.text, paddingHorizontal: 42, paddingTop: 32, paddingBottom: 80, backgroundColor: c.white, lineHeight: 1.35 },

  // ── header: logo, customer | supplier + salesperson, then the document ──
  logo: { maxWidth: 160, maxHeight: 44, objectFit: 'contain', marginBottom: 14 },
  parties: { flexDirection: 'row', marginBottom: 14 },
  partyLeft: { flex: 1.1, paddingRight: 24 },
  partyRight: { flex: 1 },
  custName: { fontSize: 11, fontWeight: 700, lineHeight: 1.3 },
  custAddr: { fontSize: 9.5, lineHeight: 1.4 },
  compName: { fontSize: 10, fontWeight: 700, marginBottom: 1 },
  // the parties are introduced the way the rest of the document labels things: small, spaced, quiet
  partyLabel: { fontSize: 6.8, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
  k: { fontWeight: 700 },
  kv: { fontSize: 8, lineHeight: 1.35 },
  docRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: 6, marginBottom: 10, borderBottomWidth: RULE, borderBottomColor: c.text },
  docTitle: { fontSize: 17, fontWeight: 700, letterSpacing: 0.5 },
  docNumber: { fontWeight: 400 },
  docDate: { fontSize: 10 },
  docDateValue: { fontSize: 12 },
  label: { fontSize: 7, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 5 },

  // validity, execution time and payment terms: a quiet strip of label over value between two hairlines.
  // a framed row of rounded boxes reads as a web app; a document carries its terms as type, not as furniture
  terms: { flexDirection: 'row', borderTopWidth: LINE, borderTopColor: c.border, borderBottomWidth: LINE, borderBottomColor: c.border, paddingVertical: 8, marginTop: 2, marginBottom: 18 },
  term: { flex: 1, paddingRight: 16 },
  termLabel: { fontSize: 6.8, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 2.5 },
  termValue: { fontSize: 8.5, fontWeight: 700, lineHeight: 1.3 },

  // ── a section: windows, services, other items ──
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: 5, marginBottom: 2, borderBottomWidth: LINE, borderBottomColor: c.text },
  sectionName: { fontSize: 7.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.2 },
  sectionSum: { fontSize: 7.5, fontWeight: 700, letterSpacing: 0.3 },

  winPos: { fontSize: 6.8, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 2 },
  winTitle: { fontSize: 10.5, fontWeight: 700 },
  specRow: { flexDirection: 'row', paddingVertical: 1.6 },
  specLabel: { width: 92, fontSize: 8, color: c.muted },
  specValue: { flex: 1, fontSize: 8.5, fontWeight: 700 },

  subDetail: { fontSize: 7.5, color: c.muted, marginTop: 1.5, lineHeight: 1.4 },

  winFootLabel: { fontSize: 7, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.7, marginRight: 12 },

  // the position is drawn in pieces, so it can go on over a page break; the pieces are held together
  // by one money column on the right and by the rule under the position total, not by a box around them
  segTop: { paddingTop: 10 },
  segMid: {},
  segFoot: { marginBottom: 16 },
  cardTop: { flexDirection: 'row', paddingBottom: 2 },
  cardPicBox: { width: 116, height: 116, marginRight: 18, alignItems: 'center', justifyContent: 'center' },
  cardPic: { width: 116, height: 116, objectFit: 'contain' },
  cardPrice: { fontSize: 10, fontWeight: 700 },
  extrasLabel: { fontSize: 6.8, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.7, marginTop: 9, marginBottom: 1 },
  extra: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: HAIR, borderTopColor: c.border },
  extraPicBox: { width: 26, height: 26, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
  extraPic: { width: 26, height: 26, objectFit: 'contain' },
  extraName: { fontSize: 8.5, fontWeight: 700 },
  extraPrice: { fontSize: 8.5, fontWeight: 700 },
  // the money column: every amount on the page ends at the same right margin
  money: { width: 96, alignItems: 'flex-end' },
  cardFoot: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', paddingTop: 6, marginTop: 6, borderTopWidth: LINE, borderTopColor: c.text },
  cardTotal: { fontSize: 11, fontWeight: 700, width: 96, textAlign: 'right' },

  amountSub: { fontSize: 7.5, color: c.muted, marginTop: 1 },

  // ── table for services and other items ──
  th: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 6, borderTopWidth: LINE, borderTopColor: c.border, borderBottomWidth: LINE, borderBottomColor: c.border },
  thText: { fontSize: 7, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 700 },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6, paddingHorizontal: 6, borderBottomWidth: HAIR, borderBottomColor: c.border },
  colPos: { width: 26 },
  colName: { flex: 1, paddingRight: 8 },
  colQty: { width: 44, textAlign: 'right' },
  colUnit: { width: 30, textAlign: 'center' },
  colPrice: { width: 62, textAlign: 'right' },
  colDisc: { width: 34, textAlign: 'right' },
  colVat: { width: 34, textAlign: 'right' },
  colTotal: { width: 66, textAlign: 'right' },
  cell: { fontSize: 8.5 },
  itemName: { fontSize: 8.5 },
  itemDesc: { fontSize: 7.5, color: c.muted, marginTop: 1.5, lineHeight: 1.4 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, paddingHorizontal: 6, marginTop: 6, borderBottomWidth: HAIR, borderBottomColor: c.border },
  groupName: { fontSize: 7.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 },

  // ── totals ──
  totals: { marginTop: 20, alignSelf: 'flex-end', width: 276 },
  totLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3.5, borderBottomWidth: HAIR, borderBottomColor: c.border },
  totLabel: { fontSize: 8.5, color: c.muted },
  totValue: { fontSize: 8.5, fontWeight: 700 },
  grand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderTopWidth: RULE, borderTopColor: c.text, borderBottomWidth: RULE, borderBottomColor: c.text, marginTop: 4, paddingTop: 7, paddingBottom: 7 },
  grandLabel: { fontSize: 9.5, fontWeight: 700, letterSpacing: 0.4 },
  grandValue: { fontSize: 15, fontWeight: 700 },

  notesBox: { marginTop: 22, borderTopWidth: LINE, borderTopColor: c.border, paddingTop: 10 },
  notesText: { fontSize: 8.5, lineHeight: 1.6 },
  termsBox: { marginTop: 18 },
  termsText: { fontSize: 7.5, color: c.muted, lineHeight: 1.55 },
  termsHeading: { fontSize: 8, fontWeight: 700, color: c.text, marginTop: 6, marginBottom: 1 },
  termsBullet: { flexDirection: 'row', paddingLeft: 2 },
  termsDot: { width: 9, fontSize: 7.5, color: c.muted, lineHeight: 1.55 },

  footer: { position: 'absolute', bottom: 22, left: 42, right: 42, borderTopWidth: LINE, borderTopColor: c.border, paddingTop: 7, paddingRight: 70 },
  footerText: { fontSize: 6.8, color: c.faint, marginBottom: 2 },
  footerPage: { position: 'absolute', top: 7, right: 0, width: 170, textAlign: 'right', fontSize: 6.8, color: c.faint },
})

function fmtNum(n: number, decimals = 2) {
  const neg = n < 0
  const parts = Math.abs(n).toFixed(decimals).split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (neg ? '−' : '') + (decimals > 0 ? parts[0] + ',' + parts[1] : parts[0])
}
// numbers follow the language of the quote: 1.234,56 € in Slovenian, 1,234.56 € in English
function fmtNumIn(n: number, decimals: number, lang: 'sl' | 'en') {
  const s = fmtNum(n, decimals)
  return lang === 'sl' ? s : s.replace(/[.,]/g, c => (c === '.' ? ',' : '.'))
}
function fmtDate(d: string | null | undefined, lang: 'sl' | 'en' = 'sl') {
  if (!d) return '-'
  try { return new Date(d).toLocaleDateString(lang === 'sl' ? 'sl-SI' : 'en-GB') } catch { return String(d) }
}

const UNIT = {
  sl: { m2: 'm²', m: 'm', pcs: 'kos', h: 'h', lump: 'pavš.', l: 'l', kg: 'kg' } as Record<string, string>,
  en: { m2: 'm²', m: 'm', pcs: 'pc', h: 'h', lump: 'lump', l: 'l', kg: 'kg' } as Record<string, string>,
}

const L = {
  sl: {
    title: 'PONUDBA', number: 'Številka', date: 'Datum', offerDate: 'Datum ponudbe', customerLabel: 'Stranka', supplierLabel: 'Ponudnik', home: 'Slovenija', seller: 'Vaš svetovalec', contact: 'Kontaktna oseba', phone: 'Telefon', email: 'E-pošta', web: 'Spletna stran', customer: 'Naročnik', site: 'Naslov dostave',
    vatId: 'ID za DDV', taxNo: 'Davčna št.', regNo: 'Matična št.', registry: 'Registrsko sodišče', shareCapital: 'Osnovni kapital', unpaid: 'nevplačani', validity: 'Veljavnost ponudbe', execution: 'Rok izvedbe', paymentTerms: 'Plačilni pogoji', parity: 'Pariteta',
    pos: 'Poz.', item: 'Opis', qty: 'Kol.', unit: 'EM', price: 'Cena/EM', disc: 'Pop.', vat: 'DDV', total: 'Vrednost',
    extras: 'Dodatna oprema pozicije', windows: 'Okna in vrata', services: 'Storitve', others: 'Ostale postavke', position: 'Pozicija', positionTotal: 'Cena pozicije', discountShort: 'popust',
    general: 'Splošno', subtotal: 'Skupaj postavke', discount: 'Popust', advance: (p: string) => `Ob plačilu 100% avansa (popust ${p})`, net: 'Skupaj brez DDV', vatLine: (r: string) => `DDV ${r}`, reverseNote: 'Obrnjena davčna obveznost: DDV obračuna prejemnik storitve (94. člen ZDDV-1).',
    gross: 'ZA PLAČILO', notes: 'Opombe', terms: 'Pogoji',
    page: (n: number, t: number) => `Stran ${n} / ${t}`,
  },
  en: {
    title: 'QUOTATION', number: 'Number', date: 'Date', offerDate: 'Quote date', customerLabel: 'Customer', supplierLabel: 'Supplier', home: 'Slovenia', seller: 'Your adviser', contact: 'Contact person', phone: 'Phone', email: 'E-mail', web: 'Web', customer: 'Client', site: 'Delivery address',
    vatId: 'VAT ID', taxNo: 'Tax no.', regNo: 'Reg. no.', registry: 'Registry court', shareCapital: 'Share capital', unpaid: 'unpaid', validity: 'Valid until', execution: 'Execution time', paymentTerms: 'Payment terms', parity: 'Incoterms',
    pos: 'Pos.', item: 'Description', qty: 'Qty', unit: 'Unit', price: 'Unit price', disc: 'Disc.', vat: 'VAT', total: 'Amount',
    extras: 'Extras of this position', windows: 'Windows and doors', services: 'Services', others: 'Other items', position: 'Position', positionTotal: 'Position total', discountShort: 'discount',
    general: 'General', subtotal: 'Items total', discount: 'Discount', advance: (p: string) => `With 100% advance payment (${p} off)`, net: 'Total excl. VAT', vatLine: (r: string) => `VAT ${r}`, reverseNote: 'Reverse charge: the recipient of the service accounts for the VAT (Art. 94 ZDDV-1).',
    gross: 'TOTAL DUE', notes: 'Notes', terms: 'Terms',
    page: (n: number, t: number) => `Page ${n} / ${t}`,
  },
}

type WinCfg = { kind: 'window'; uid?: string; title?: string; rows?: [string, string][]; title_en?: string; rows_en?: [string, string][] }
type SubCfg = { kind: 'sub'; parent: string; code: string; title?: string; rows?: [string, string][]; title_en?: string; rows_en?: [string, string][]; color?: string | null }
const kindOf = (l: OfferSnapshotLine) => ((l.config as { kind?: string } | null | undefined)?.kind ?? null)

export default function OfferPdf({ snap, lang = 'sl', drawings = {} }: { snap: OfferSnapshot; lang?: 'sl' | 'en'; drawings?: Record<number, string> }) {
  if (!snap?.lines) return <Document><Page><Text>No data</Text></Page></Document>

  const { offer, company, customer, lines } = snap
  const seller = snap.seller ?? null
  // an address in lines: street, postal code and town, country (Slovenia when the customer's address has none)
  const addressLines = (a: string | null | undefined, addCountry: boolean) => {
    const parts = (a ?? '').split(',').map(x => x.trim()).filter(Boolean)
    if (!parts.length) return []
    const lines = parts.length > 2 ? [parts[0], parts[1], parts.slice(2).join(', ')] : [...parts]
    if (addCountry && parts.length === 2) lines.push(T.home)
    return lines
  }
  const T = L[lang]
  const U = UNIT[lang]
  // money, percentages, quantities and dates all follow the language of the quote
  const eur = (n: number) => fmtNumIn(n, 2, lang) + ' €'
  const pct = (n: number) => fmtNumIn(n, n % 1 ? 1 : 0, lang) + ' %'
  const qtyTxt = (n: number) => fmtNumIn(n, n % 1 ? 2 : 0, lang)
  const dt = (d: string | null | undefined) => fmtDate(d, lang)
  // every line was written out in both languages when the quote was made: pick the one being issued
  const nm = (l: OfferSnapshotLine) => (lang === 'en' ? l.name_en || l.name : l.name)
  const dsc = (l: OfferSnapshotLine) => (lang === 'en' ? l.description_en || l.description : l.description)
  const cTitle = (c: { title?: string; title_en?: string }) => (lang === 'en' ? c.title_en || c.title : c.title)
  const cRows = (c: { rows?: [string, string][]; rows_en?: [string, string][] }) => ((lang === 'en' ? c.rows_en ?? c.rows : c.rows) ?? [])
  const hasDisc = lines.some(l => l.discount_pct > 0)

  const winLines = lines.filter(l => kindOf(l) === 'window')
  const subLines = lines.filter(l => kindOf(l) === 'sub')
  const svcLines = lines.filter(l => kindOf(l) === 'service')
  const free = lines.filter(l => !kindOf(l))
  const subsOf = (w: WinCfg) => subLines.filter(x => (x.config as unknown as SubCfg).parent === w.uid)
  // free lines grouped by room, keeping first-appearance order
  const groups: { room: string | null; lines: OfferSnapshotLine[] }[] = []
  for (const l of free) {
    const g = groups.find(x => x.room === l.room)
    if (g) g.lines.push(l); else groups.push({ room: l.room, lines: [l] })
  }
  const configured = winLines.length > 0 || svcLines.length > 0
  const showGroups = groups.length > 1 || !!groups[0]?.room

  // how many parts the offer has: windows, work, anything else. With a single position in a single
  // part its total is already under it and again in the summary, so the heading leaves the sum out.
  const partCount = [winLines.length > 0, svcLines.length > 0, free.length > 0].filter(Boolean).length
  const section = (name: string, sum: number, rows = 2) => (
    <View style={s.sectionHead} wrap={false} minPresenceAhead={260}>
      <Text style={s.sectionName}>{name}</Text>
      {partCount > 1 || rows > 1 ? <Text style={s.sectionSum}>{eur(sum)}</Text> : null}
    </View>
  )
  const tableHead = (
    <View style={s.th} wrap={false}>
      <Text style={[s.thText, s.colPos]}>{T.pos}</Text>
      <Text style={[s.thText, s.colName]}>{T.item}</Text>
      <Text style={[s.thText, s.colQty]}>{T.qty}</Text>
      <Text style={[s.thText, s.colUnit]}>{T.unit}</Text>
      <Text style={[s.thText, s.colPrice]}>{T.price}</Text>
      {hasDisc && <Text style={[s.thText, s.colDisc]}>{T.disc}</Text>}
      <Text style={[s.thText, s.colVat]}>{T.vat}</Text>
      <Text style={[s.thText, s.colTotal]}>{T.total}</Text>
    </View>
  )
  const tableRow = (l: OfferSnapshotLine, posTxt: string, key: number) => (
    <View key={key} style={s.row} wrap={false}>
      <Text style={[s.cell, s.colPos, { color: c.muted }]}>{posTxt}</Text>
      <View style={s.colName}>
        <Text style={s.itemName}>{nm(l)}</Text>
        {dsc(l) ? <Text style={s.itemDesc}>{dsc(l)}</Text> : null}
      </View>
      <Text style={[s.cell, s.colQty]}>{qtyTxt(l.quantity)}</Text>
      <Text style={[s.cell, s.colUnit, { color: c.muted }]}>{U[l.unit] ?? l.unit}</Text>
      <Text style={[s.cell, s.colPrice]}>{eur(l.unit_price)}</Text>
      {hasDisc && <Text style={[s.cell, s.colDisc]}>{l.discount_pct ? pct(l.discount_pct) : ''}</Text>}
      <Text style={[s.cell, s.colVat, { color: c.muted }]}>{pct(l.vat_rate)}</Text>
      <Text style={[s.cell, s.colTotal, { fontWeight: 700 }]}>{eur(l.total)}</Text>
    </View>
  )

  const taxLabel = company.vat_payer === false ? T.taxNo : T.vatId
  const bankLine = [company.bank_iban && `IBAN: ${company.bank_iban}`, company.bank_bic && `BIC: ${company.bank_bic}`, company.bank_name].filter(Boolean).join(' · ')
  // Legally required company details (ZGD-1): firma, sedež, matična št.; d.o.o./d.d. also registry + share capital
  const footerLeft = [company.name, company.address].filter(Boolean).join(' · ')
  const idLine = [company.registration_number && `${T.regNo}: ${company.registration_number}`, company.tax_id && `${taxLabel}: ${company.tax_id}`].filter(Boolean).join(' · ')
  const isCapitalCompany = company.legal_form === 'doo' || company.legal_form === 'dd'
  const legalLine = isCapitalCompany ? [
    company.registry_authority && `${T.registry}: ${company.registry_authority}`,
    company.share_capital != null && `${T.shareCapital}: ${eur(company.share_capital)}` + (company.unpaid_capital ? ` (${T.unpaid}: ${eur(company.unpaid_capital)})` : ''),
  ].filter(Boolean).join(' · ') : ''
  const terms = lang === 'en' ? company.quote_terms_en : company.quote_terms
  const termCells = ([[T.validity, dt(offer.valid_until)], [T.execution, offer.lead_time], [T.paymentTerms, offer.payment_terms], ...(offer.parity ? [[T.parity, offer.parity]] : [])] as [string, string | null][])
    .filter(([, v]) => !!v && v !== '-' && v !== '\u2014') as [string, string][]
  let pos = 0

  return (
    <Document>
      <Page size="A4" style={s.page}>
        {/* ── header: the logo, then the customer on the left and the supplier with the salesperson on the right ── */}
        {company.logo_url ? <Image src={company.logo_url} style={s.logo} /> : null}
        <View style={s.parties}>
          <View style={s.partyLeft}>
            <Text style={s.partyLabel}>{T.customerLabel}</Text>
            <Text style={s.custName}>{customer.name}</Text>
            {addressLines(customer.address, true).map((x, i) => <Text key={i} style={s.custAddr}>{x}</Text>)}
            <View style={{ marginTop: 5 }}>
              {customer.vat_number ? <Text style={s.kv}><Text style={s.k}>{T.vatId}: </Text>{customer.vat_number}</Text> : null}
              {customer.contact_person && customer.contact_person !== customer.name ? <Text style={s.kv}><Text style={s.k}>{T.contact}: </Text>{customer.contact_person}</Text> : null}
              {customer.contact_phone ? <Text style={s.kv}><Text style={s.k}>{T.phone}: </Text>{customer.contact_phone}</Text> : null}
              {customer.contact_email ? <Text style={s.kv}><Text style={s.k}>{T.email}: </Text>{customer.contact_email}</Text> : null}
            </View>
            {/* where the windows go: the customer's address unless another one is set on the quote */}
            {addressLines(offer.site_address || customer.address, true).length ? <View style={{ marginTop: 8 }}>
              <Text style={[s.kv, s.k]}>{T.site}:</Text>
              {addressLines(offer.site_address || customer.address, true).map((x, i) => <Text key={i} style={s.kv}>{x}</Text>)}
            </View> : null}
          </View>
          <View style={s.partyRight}>
            <Text style={s.partyLabel}>{T.supplierLabel}</Text>
            <Text style={s.compName}>{company.name}</Text>
            {addressLines(company.address, false).map((x, i) => <Text key={i} style={s.kv}>{x}</Text>)}
            <View style={{ marginTop: 4 }}>
              {company.email ? <Text style={s.kv}><Text style={s.k}>{T.email}: </Text>{company.email}</Text> : null}
              {company.website ? <Text style={s.kv}><Text style={s.k}>{T.web}: </Text>{company.website}</Text> : null}
              {company.phone ? <Text style={s.kv}><Text style={s.k}>{T.phone}: </Text>{company.phone}</Text> : null}
              {company.tax_id ? <Text style={s.kv}><Text style={s.k}>{taxLabel}: </Text>{company.tax_id}</Text> : null}
            </View>
            {seller ? <View style={{ marginTop: 6 }}>
              <Text style={s.k}>{T.seller}:</Text>
              <Text style={s.kv}>{seller.name}</Text>
              {seller.phone ? <Text style={s.kv}><Text style={s.k}>{T.phone}: </Text>{seller.phone}</Text> : null}
              {seller.email ? <Text style={s.kv}><Text style={s.k}>{T.email}: </Text>{seller.email}</Text> : null}
            </View> : null}
          </View>
        </View>

        {/* ── the document: number on the left, date on the right ── */}
        <View style={s.docRow}>
          <Text style={s.docTitle}>{T.title} <Text style={s.docNumber}>{offer.number}</Text></Text>
          <Text style={s.docDate}>{T.offerDate}: <Text style={s.docDateValue}>{dt(offer.issued_at)}</Text></Text>
        </View>
        {offer.title ? <Text style={[s.kv, { marginBottom: 10 }]}>{offer.title}</Text> : null}

        {termCells.length > 0 && <View style={s.terms}>
          {termCells.map(([lbl, val]) => (
            <View key={lbl} style={[s.term, { flex: lbl === T.paymentTerms ? 1.7 : 1 }]}>
              <Text style={s.termLabel}>{lbl}</Text>
              <Text style={s.termValue}>{val}</Text>
            </View>
          ))}
        </View>}

        {/* ── windows: one block each, drawing + every choice + its extras ── */}
        {winLines.length > 0 && <View>
          {winLines.map((l, i) => {
            const w = l.config as unknown as WinCfg
            const pic = drawings[lines.indexOf(l)]
            const subs = subsOf(w)
            const posTotal = l.total + subs.reduce((a, x) => a + x.total, 0)
            // what has a line of its own below (sill, shading, insect screen, the colour of the shading) is not repeated here
            const kinds = new Set(subs.map(x => cRows(x.config as unknown as SubCfg).find(([k]) => /^(vrsta|kind|type)$/i.test(k))?.[1]).filter(Boolean))
            const shadeColour = subs.some(x => (x.config as unknown as SubCfg).color)
            const rows = cRows(w).filter(([k]) => !/^(oznaka|label)$/i.test(k) && !kinds.has(k) && !(shadeColour && /^(barva senčila|colour of the shading)/i.test(k)))
            // like the window card of the configurator: drawing, every choice, then the extras with their pictures, then the price of the position.
            // the price of the position never stands alone at the top of a page: it goes with the last extra
            const foot = (
              <View style={s.segFoot}>
                <View style={s.cardFoot}>
                  <Text style={s.winFootLabel}>{T.positionTotal}</Text>
                  <Text style={s.cardTotal}>{eur(posTotal)}</Text>
                </View>
              </View>
            )
            // a position may continue on the next page, but its top, every extra and the total each stay whole
            return (
              <Fragment key={i}>
                {i === 0 && section(T.windows, [...winLines, ...subLines].reduce((a, l) => a + l.total, 0), winLines.length)}
                <>
                  <View wrap={false}>
                  <View style={s.segTop}>
                  <View style={s.cardTop}>
                    {pic ? <View style={s.cardPicBox}><Image src={pic} style={s.cardPic} /></View> : null}
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={s.winPos}>{T.position} {i + 1}{l.room ? ` · ${l.room}` : ''}</Text>
                          <Text style={s.winTitle}>{cTitle(w) || nm(l)}</Text>
                        </View>
                        <View style={s.money}>
                          <Text style={s.cardPrice}>{eur(l.total)}</Text>
                          {(l.quantity !== 1 || l.discount_pct) ? <Text style={s.amountSub}>{qtyTxt(l.quantity)} {U[l.unit] ?? l.unit} × {eur(l.unit_price)}{l.discount_pct ? ` · ${T.discountShort} ${pct(l.discount_pct)}` : ''}</Text> : null}
                        </View>
                      </View>
                      {rows.map(([k, v], j) => (
                        <View key={j} style={s.specRow}>
                          <Text style={s.specLabel}>{k}</Text><Text style={s.specValue}>{v}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  </View>
                  {subs.length === 0 && foot}
                  </View>
                  {/* sills, shading and the insect screen: each a line of its own with its picture and price */}
                  {subs.length > 0 && <>
                    {subs.map((x, j) => {
                      const sc = x.config as unknown as SubCfg
                      const img = drawings[lines.indexOf(x)]
                      const scRows = cRows(sc)
                      const kind = scRows.find(([k]) => /^(vrsta|kind|type)$/i.test(k))?.[1]
                      const detail = scRows.filter(([k]) => !/^(vrsta|kind|type)$/i.test(k) && !(sc.color && /barva|colour/i.test(k)))
                      const colour = scRows.find(([k]) => /barva|colour/i.test(k))?.[1]
                      return (
                        <View key={j} wrap={false}>
                        <View style={s.segMid}>
                        {j === 0 && <Text style={s.extrasLabel}>{T.extras}</Text>}
                        <View style={s.extra}>
                          <View style={s.extraPicBox}>{img ? <Image src={img} style={s.extraPic} /> : null}</View>
                          <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={s.extraName}>{kind ? `${kind}: ` : ''}{cTitle(sc) || nm(x)}</Text>
                            {sc.color ? <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: sc.color, borderWidth: 0.5, borderColor: c.faint, marginRight: 4 }} />
                              <Text style={[s.subDetail, { marginTop: 0 }]}>{colour}</Text>
                            </View> : null}
                            {detail.length ? <Text style={s.subDetail}>{detail.map(([k, v]) => `${k}: ${v}`).join(' · ')}</Text> : null}
                          </View>
                          <View style={s.money}>
                            <Text style={s.extraPrice}>+ {eur(x.total)}</Text>
                            {(x.quantity !== 1 || x.discount_pct) ? <Text style={s.amountSub}>{qtyTxt(x.quantity)} × {eur(x.unit_price)}{x.discount_pct ? ` · ${T.discountShort} ${pct(x.discount_pct)}` : ''}</Text> : null}
                          </View>
                        </View>
                        </View>
                        {j === subs.length - 1 && foot}
                        </View>
                      )
                    })}
                  </>}
                </>
              </Fragment>
            )
          })}
        </View>}

        {/* ── services computed from the windows: M1, M2 … ── */}
        {svcLines.length > 0 && <View style={{ marginTop: winLines.length ? 10 : 0 }}>
          {section(T.services, svcLines.reduce((a, l) => a + l.total, 0), svcLines.length)}
          {tableHead}
          {svcLines.map((l, i) => tableRow(l, `M${i + 1}`, i))}
        </View>}

        {/* ── other items, by room ── */}
        {groups.length > 0 && <View style={{ marginTop: configured ? 16 : 0 }}>
          {configured && section(T.others, free.reduce((a, l) => a + l.total, 0), free.length)}
          {tableHead}
          {groups.map((g, gi) => (
            <View key={gi}>
              {showGroups && (
                <View style={s.groupHead} wrap={false}>
                  <Text style={s.groupName}>{g.room || (configured ? T.others : T.general)}</Text>
                  <Text style={[s.groupName, { textTransform: 'none' }]}>{eur(g.lines.reduce((a, l) => a + l.total, 0))}</Text>
                </View>
              )}
              {g.lines.map((l, li) => { pos++; return tableRow(l, String(pos), li) })}
            </View>
          ))}
        </View>}

        {/* ── totals ── */}
        <View style={s.totals} wrap={false}>
          {snap.discount_amount > 0 && <>
            <View style={s.totLine}><Text style={s.totLabel}>{T.subtotal}</Text><Text style={s.totValue}>{eur(snap.subtotal)}</Text></View>
            <View style={s.totLine}><Text style={s.totLabel}>{T.discount} {pct(offer.discount_pct ?? 0)}</Text><Text style={s.totValue}>{eur(-snap.discount_amount)}</Text></View>
          </>}
          <View style={s.totLine}><Text style={[s.totLabel, { color: c.text, fontWeight: 700 }]}>{T.net}</Text><Text style={[s.totValue, { fontWeight: 700 }]}>{eur(snap.total_net)}</Text></View>
          {snap.vat.map(v => (
            <View key={v.rate} style={s.totLine}><Text style={s.totLabel}>{T.vatLine(pct(v.rate))} ({eur(v.base)})</Text><Text style={s.totValue}>{eur(v.amount)}</Text></View>
          ))}
          <View style={s.grand}>
            <Text style={s.grandLabel}>{T.gross}</Text>
            <Text style={s.grandValue}>{eur(snap.total_gross)}</Text>
          </View>
          {snap.advance_total_gross != null && (
            <View style={[s.totLine, { marginTop: 6 }]}>
              <Text style={[s.totLabel, { color: c.text, fontWeight: 700 }]}>{T.advance(pct(offer.advance_discount_pct ?? 0))}</Text>
              <Text style={[s.totValue, { fontWeight: 700 }]}>{eur(snap.advance_total_gross)}</Text>
            </View>
          )}
          {company.vat_exempt_note ? <Text style={[s.totLabel, { marginTop: 6, textAlign: 'right' }]}>{(lang === 'en' ? company.vat_exempt_note_en : null) || company.vat_exempt_note}</Text> : null}
          {offer.reverse_charge ? <Text style={[s.totLabel, { marginTop: 6, textAlign: 'right' }]}>{T.reverseNote}</Text> : null}
        </View>

        {offer.notes && (
          <View style={s.notesBox} wrap={false}>
            <Text style={s.label}>{T.notes}</Text>
            <Text style={s.notesText}>{(lang === 'en' ? offer.notes_en : null) || offer.notes}</Text>
          </View>
        )}

        {terms && (
          <View style={s.termsBox}>
            <Text style={s.label}>{T.terms}</Text>
            <TermsPdf src={terms} />
          </View>
        )}

        <View style={s.footer} fixed>
          {seller ? <Text style={[s.footerText, { marginBottom: 4 }]}><Text style={{ fontWeight: 700 }}>{T.seller}: {seller.name}</Text>{seller.phone ? ` · ${T.phone}: ${seller.phone}` : ''}{seller.email ? ` · ${T.email}: ${seller.email}` : ''}</Text> : null}
          <Text style={s.footerText}>{footerLeft}</Text>
          {idLine ? <Text style={s.footerText}>{idLine}</Text> : null}
          {legalLine ? <Text style={s.footerText}>{legalLine}</Text> : null}
          {bankLine ? <Text style={s.footerText}>{bankLine}</Text> : null}
          <Text style={s.footerPage} render={({ pageNumber, totalPages }) => `${offer.number} · ${T.page(pageNumber, totalPages)}`} />
        </View>
      </Page>
    </Document>
  )
}

/** the terms with their three kinds of formatting: headings, bold and bullets (see lib/richTerms) */
function TermsPdf({ src }: { src: string }) {
  const runs = (parts: TermsInline) => parts.map((x, i) => x.bold ? <Text key={i} style={{ fontWeight: 700, color: c.text }}>{x.text}</Text> : x.text)
  return <View>
    {parseTerms(src).map((b, i) => {
      if (b.kind === 'gap') return <View key={i} style={{ height: 5 }} />
      if (b.kind === 'heading') return <Text key={i} style={[s.termsHeading, i === 0 ? { marginTop: 0 } : {}]}>{b.parts.map(x => x.text).join('')}</Text>
      if (b.kind === 'bullet') return <View key={i} style={s.termsBullet}><Text style={s.termsDot}>•</Text><Text style={[s.termsText, { flex: 1 }]}>{runs(b.parts)}</Text></View>
      return <Text key={i} style={s.termsText}>{runs(b.parts)}</Text>
    })}
  </View>
}

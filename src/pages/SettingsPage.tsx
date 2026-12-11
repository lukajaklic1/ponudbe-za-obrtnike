import { useEffect, useRef, useState } from 'react'
import Select from '../components/ui/Select'
import { Building2, Receipt, CreditCard, Settings, Plus, X, Wallet, Check, Upload, AlertCircle, Image as ImageIcon, Languages, Trash2, Download } from 'lucide-react'
import { Navigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cn } from '../lib/cn'
import { useCompany } from '../hooks/useCompany'
import { useLanguage } from '../hooks/useLanguage'
import { toast } from '../components/ui/Toast'
import Button from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import Input from '../components/ui/Input'
import NumberInput from '../components/ui/NumberInput'
import Checkbox from '../components/ui/Checkbox'
import { currencySymbol } from '../lib/currency'
import { INCOTERMS } from '../lib/incoterms'
import type { Company } from '../types/database'
import { trimImage } from '../lib/trimImage'
import TermsEditor from '../components/ui/TermsEditor'
import { PLANS, PlanBadge, quotaOf, daysOfPlanLeft, isLive } from '../lib/plans'

const LBL = {
  sl: {
    logo: 'Logotip', logoHint: 'Kliknite ali povlecite sliko sem. PNG, JPG, SVG ali WEBP, največ 2 MB.', uploadLogo: 'Naloži logotip', replaceLogo: 'Zamenjaj logotip', uploading: 'Nalagam…', removeLogo: 'Odstrani',
    taxId: 'Davčna številka / ID za DDV',
    website: 'Spletna stran',
    vatNote: 'Opomba za nezavezance za DDV', vatNoteHint: 'Izpiše se na ponudbi, če niste zavezanec za DDV (94. člen ZDDV-1).',
    bic: 'BIC / SWIFT',
    missing: 'Manjkajo obvezni podatki za ponudbe', missingHint: 'Brez teh podatkov ponudbe niso skladne z zakonom (ZGD-1):',
    complete: 'Vsi obvezni podatki za ponudbe so izpolnjeni.',
  },
  en: {
    logo: 'Logo', logoHint: 'Click or drop an image here. PNG, JPG, SVG or WEBP, max 2 MB.', uploadLogo: 'Upload logo', replaceLogo: 'Replace logo', uploading: 'Uploading…', removeLogo: 'Remove',
    taxId: 'Tax number / VAT ID',
    website: 'Website',
    vatNote: 'Note for non-VAT payers', vatNoteHint: 'Required on invoices if you are not VAT registered.',
    bic: 'BIC / SWIFT',
    missing: 'Required data for quotes is missing', missingHint: 'Without it your documents are not legally complete:',
    complete: 'All required quote data is filled in.',
  },
}

// Same look as the Input component, so every field on the page matches the rest of the app
const LABEL = 'block text-xs font-medium text-[#52525b] mb-1'

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HRK']

export default function SettingsPage() {
  const { company, loading, refetch, isAdmin, readOnly } = useCompany()
  const { t, lang } = useLanguage()
  const s = t.qp
  const o = t.od
  const [form, setForm] = useState<Partial<Company>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)
  const x = LBL[lang === 'en' ? 'en' : 'sl']

  useEffect(() => { if (company) setForm(company) }, [company])
  // the people who can be the default salesperson
  const [people, setPeople] = useState<{ id: string; first_name: string; last_name: string; is_active: boolean }[]>([])
  useEffect(() => {
    if (!company) return
    supabase.from('users').select('id, first_name, last_name, is_active').eq('company_id', company.id).order('first_name')
      .then(({ data }) => setPeople((data as typeof people) ?? []))
  }, [company?.id])

  function field(key: keyof Company) {
    return {
      value: (form[key] as string) ?? '',
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value })),
    }
  }

  // Payment terms list editor (stored as JSON array on the company)
  const terms = (form.payment_terms_list ?? []) as string[]
  const setTerms = (list: string[]) => setForm(f => ({ ...f, payment_terms_list: list }))
  const [termsSaved, setTermsSaved] = useState(false)

  // Autosave: the list is small and edited row by row, so every change is written right away
  // (no refetch — that would reset unsaved edits in the other sections).
  async function saveTerms(list: string[], def: string | null | undefined) {
    if (!company) return
    const clean = list.map(x => x.trim()).filter(Boolean)
    const defaultTerm = def && clean.includes(def.trim()) ? def.trim() : null
    const { error } = await supabase.from('companies').update({ payment_terms_list: clean, default_payment_terms: defaultTerm, updated_at: new Date().toISOString() }).eq('id', company.id)
    if (error) { toast.error(error.message); return }
    setTermsSaved(true)
    setTimeout(() => setTermsSaved(false), 1800)
  }

  async function save(section: string, fields: (keyof Company)[]) {
    if (!company) return
    setSaving(section)
    const patch = Object.fromEntries(fields.map(k => [k, form[k] ?? null]))
    const { error } = await supabase.from('companies').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', company.id)
    setSaving(null)
    if (error) { toast.error(error.message); return }
    toast.success(t.common.saved); refetch()
  }

  async function uploadLogo(original: File) {
    if (!company) return
    if (original.size > 2 * 1024 * 1024) { toast.error('Max 2 MB'); return }
    setUploading(true)
    // the empty margin around the logo is cut away, so it shows as big as it can
    const file = await trimImage(original)
    const ext = (file.name.split('.').pop() || 'png').toLowerCase()
    const path = `${company.id}/logo-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('logos').upload(path, file, { upsert: true, contentType: file.type })
    if (upErr) { setUploading(false); toast.error(upErr.message); return }
    const url = supabase.storage.from('logos').getPublicUrl(path).data.publicUrl
    const { error } = await supabase.from('companies').update({ logo_url: url, updated_at: new Date().toISOString() }).eq('id', company.id)
    setUploading(false)
    if (error) { toast.error(error.message); return }
    setForm(f => ({ ...f, logo_url: url })); toast.success(t.common.saved)
    await deleteLogoFiles(path)
  }

  // Only the current logo is kept; PDFs always use the company's current logo, so old files are never needed
  async function deleteLogoFiles(keep?: string) {
    if (!company) return
    const { data } = await supabase.storage.from('logos').list(company.id)
    const old = (data ?? []).filter((f: { name: string }) => f.name.startsWith('logo-')).map((f: { name: string }) => `${company.id}/${f.name}`).filter((p: string) => p !== keep)
    if (old.length) await supabase.storage.from('logos').remove(old)
  }

  async function removeLogo() {
    if (!company) return
    const { error } = await supabase.from('companies').update({ logo_url: null, updated_at: new Date().toISOString() }).eq('id', company.id)
    if (error) { toast.error(error.message); return }
    setForm(f => ({ ...f, logo_url: null }))
    await deleteLogoFiles()
  }

  // Data the law requires on business documents (ZDDV-1 82. člen, ZGD-1 30. člen) — checked on the saved company
  const isCapital = company?.legal_form === 'doo' || company?.legal_form === 'dd'
  const missing = company ? ([
    [!company.name, s.companyName],
    [!company.legal_form, o.legalForm],
    [!company.address_street || !company.address_city || !company.address_postal_code, t.common.streetAddress],
    [!company.registration_number, o.registrationNumber],
    [!company.tax_id, x.taxId],
    [!company.bank_iban, 'IBAN'],
    [isCapital && !company.registry_authority, o.registryAuthority],
    [isCapital && company.share_capital == null, o.shareCapital],
  ] as [boolean, string][]).filter(([m]) => m).map(([, label]) => label) : []

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>
  if (!isAdmin) return <Navigate to="/home" replace />

  const prefix = form.quote_prefix || 'P'
  const nextNum = (form.quote_counter ?? 0) + 1
  const year = new Date().getFullYear()
  const preview = `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`

  return (
    <div>
      <PageHeader title={t.nav.settings} icon={Settings} />
      <div className="px-4 sm:px-6 py-6 max-w-3xl mx-auto">
      <div className="flex flex-col gap-6">
      {isAdmin && company && <Subscription company={company} sl={lang !== 'en'} />}
      <fieldset disabled={!isAdmin || readOnly} className="contents">
        {/* only a warning when something is missing; nothing to show when all is filled in */}
        {missing.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex gap-3">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div><div className="font-medium">{x.missing}</div><div className="text-amber-800 mt-0.5">{x.missingHint} {missing.join(', ')}.</div></div>
        </div>}

        {/* Company profile */}
        <Section icon={Building2} title={s.companyProfile}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><Input id="name" label={s.companyName} requiredMark {...field('name')} /></div>
            <div>
              <label className={LABEL}>{o.legalForm}</label>
              <Select className="h-[37.6px]" value={form.legal_form ?? ''} placeholder={t.common.select} onChange={v => setForm(f => ({ ...f, legal_form: (v || null) as Company['legal_form'] }))}
                options={[{ value: 'sp', label: 's.p.' }, { value: 'doo', label: 'd.o.o.' }, { value: 'dd', label: 'd.d.' }, { value: 'other', label: o.legalFormOther }]} />
            </div>
            <Input id="registration_number" label={o.registrationNumber} {...field('registration_number')} />
            <Input id="tax_id" label={x.taxId} placeholder="SI12345678" {...field('tax_id')} />
            <Input id="phone" label={t.common.phone} {...field('phone')} />
            <Input id="email" label={t.common.email} type="email" {...field('email')} />
            <Input id="website" label={x.website} placeholder="www.podjetje.si" {...field('website')} />
            <Input id="address_street" label={t.common.streetAddress} {...field('address_street')} />
            <Input id="address_city" label={t.common.city} {...field('address_city')} />
            <Input id="address_postal_code" label={t.common.postalCode} {...field('address_postal_code')} />
            <Input id="address_country" label={t.common.country} {...field('address_country')} />
            {/* Companies (d.o.o., d.d.) must also state the registry and share capital on business documents */}
            {(form.legal_form === 'doo' || form.legal_form === 'dd') && <>
              <div className="sm:col-span-2"><Input id="registry_authority" label={o.registryAuthority} placeholder={o.registryAuthorityHint} {...field('registry_authority')} /></div>
              <NumberInput label={o.shareCapital} unit="€" value={form.share_capital ?? null} decimals={2} onValue={v => setForm(f => ({ ...f, share_capital: v }))} />
              <NumberInput label={o.unpaidCapital} unit="€" value={form.unpaid_capital ?? null} decimals={2} onValue={v => setForm(f => ({ ...f, unpaid_capital: v }))} />
            </>}
          </div>
          <p className="text-xs font-medium text-[#6b6b6b] mt-3">{o.legalHint}</p>
          <div className="mt-5">
            <span className={LABEL}>{x.logo}</span>
            <div role="button" tabIndex={0}
              onClick={() => !uploading && logoInput.current?.click()}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') logoInput.current?.click() }}
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) uploadLogo(f) }}
              className={cn('flex items-center gap-5 rounded-lg border border-dashed px-5 py-6 cursor-pointer transition-colors', dragOver ? 'border-gray-900 bg-gray-50' : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50/60')}>
              <div className="w-36 h-20 rounded-md border border-gray-200 bg-white flex items-center justify-center overflow-hidden shrink-0"
                style={form.logo_url ? undefined : { backgroundImage: 'linear-gradient(45deg,#f4f4f5 25%,transparent 25%,transparent 75%,#f4f4f5 75%),linear-gradient(45deg,#f4f4f5 25%,transparent 25%,transparent 75%,#f4f4f5 75%)', backgroundSize: '12px 12px', backgroundPosition: '0 0,6px 6px' }}>
                {form.logo_url ? <img src={form.logo_url} alt="" className="max-w-full max-h-full object-contain p-2" /> : <ImageIcon className="w-5 h-5 text-gray-300" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
                  <Upload className="w-3.5 h-3.5 text-gray-500" />
                  {uploading ? x.uploading : form.logo_url ? x.replaceLogo : x.uploadLogo}
                </div>
                <p className="text-xs font-medium text-[#6b6b6b] mt-0.5">{x.logoHint}</p>
              </div>
              {form.logo_url && <button type="button" onClick={e => { e.stopPropagation(); removeLogo() }}
                className="shrink-0 px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50">{x.removeLogo}</button>}
            </div>
            <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) uploadLogo(f); e.target.value = '' }} />
          </div>
          {isAdmin && !readOnly && <SaveRow loading={saving === 'profile'} onClick={() => save('profile', ['name', 'email', 'phone', 'tax_id', 'address_street', 'address_city', 'address_postal_code', 'address_country', 'legal_form', 'registration_number', 'registry_authority', 'share_capital', 'unpaid_capital', 'website'])} label={t.common.save} />}
        </Section>

        {/* Quote settings */}
        <Section icon={Receipt} title={s.quoteSettings}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={LABEL}>{t.settings.currency}</label>
              <Select className="h-[37.6px]" value={form.currency ?? 'EUR'} onChange={v => setForm(f => ({ ...f, currency: v }))}
                options={CURRENCIES.map(c => ({ value: c, label: `${currencySymbol(c)} · ${c}` }))} />
            </div>
            <Input id="quote_prefix" label={s.quotePrefix} {...field('quote_prefix')} />
            <Input id="next_num" label={s.nextQuoteNumber} type="number" value={String(nextNum)}
              onChange={e => setForm(f => ({ ...f, quote_counter: Math.max(0, (parseInt(e.target.value) || 1) - 1) }))} />
          </div>
          <p className="text-xs font-medium text-[#6b6b6b] mt-2">{s.nextQuoteWillBe}: <span className="text-gray-600">{preview}</span></p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
            <Input id="valid_days" label={o.validDays} type="number" min={1} value={String(form.default_valid_days ?? 30)}
              onChange={e => setForm(f => ({ ...f, default_valid_days: Math.max(1, parseInt(e.target.value) || 30) }))} />
            <div className="sm:col-span-2">
              <label className={LABEL}>{o.defaultParity}</label>
              <Select className="h-[37.6px]" value={form.default_parity ?? ''} onChange={v => setForm(f => ({ ...f, default_parity: v || null }))}
                options={[{ value: '', label: o.none }, ...INCOTERMS.map(i => ({ value: i.code, label: i.code, hint: i.name }))]} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
            <Input id="advance_pct" label={lang === 'sl' ? 'Popust ob plačilu 100% avansa (%)' : 'Discount for 100% advance payment (%)'} type="number" min={0} step="0.5"
              value={String(form.advance_discount_pct ?? 3)}
              onChange={e => setForm(f => ({ ...f, advance_discount_pct: Math.max(0, Number(e.target.value.replace(',', '.')) || 0) }))} />
            <p className="sm:col-span-2 self-end text-sm font-medium text-[#5e5e5e] pb-2">{lang === 'sl' ? 'Ponudba pokaže ceno brez avansa in ceno ob plačilu 100% avansa. Na posamezni ponudbi ga lahko spremenite, 0 pomeni brez te cene.' : 'The quote shows the price without and with 100% advance payment. You can change it on each quote, 0 means no advance price.'}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
            <div>
              <label className={LABEL}>{lang === 'sl' ? 'Privzeti prodajnik' : 'Default salesperson'}</label>
              <Select className="h-[37.6px]" value={form.default_seller_id ?? ''} onChange={v => setForm(f => ({ ...f, default_seller_id: v || null }))}
                options={[{ value: '', label: lang === 'sl' ? 'Prvi administrator' : 'The first admin' }, ...people.filter(p => p.is_active !== false || p.id === form.default_seller_id).map(p => ({ value: p.id, label: `${p.first_name} ${p.last_name}` }))]} />
            </div>
            <p className="sm:col-span-2 self-end text-sm font-medium text-[#5e5e5e] pb-2">{lang === 'sl' ? 'Povpraševanja iz konfiguratorja dobi privzeti prodajnik, njegovo ime, telefon in e-pošta so na ponudbi. Pri ponudbi, narejeni v aplikaciji, so na njej podatki osebe, ki je za ponudbo odgovorna.' : 'Enquiries from the configurator go to the default salesperson, and his name, phone and e-mail are on the quote. A quote made in the app shows the person responsible for it.'}</p>
          </div>

          <div className="mt-5">
            <Checkbox checked={form.vat_payer === false} onChange={v => setForm(f => ({ ...f, vat_payer: !v, vat_exempt_note: v && !f.vat_exempt_note ? 'DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.' : f.vat_exempt_note }))}
              label={lang === 'sl' ? 'Nisem zavezanec za DDV (cene v ponudbah in konfiguratorju so brez DDV)' : 'Not VAT registered (quote and configurator prices without VAT)'} />
            {form.vat_payer === false && <div className="mt-3">
              <Input id="vat_exempt_note" label={x.vatNote} {...field('vat_exempt_note')} />
              <p className="text-xs font-medium text-[#6b6b6b] mt-1">{x.vatNoteHint}</p>
            </div>}
          </div>

          {isAdmin && !readOnly && <SaveRow loading={saving === 'quote'} onClick={() => save('quote', ['currency', 'quote_prefix', 'quote_counter', 'default_valid_days', 'default_parity', 'advance_discount_pct', 'vat_payer', 'vat_exempt_note', 'default_seller_id'])} label={t.common.save} />}
        </Section>

        {/* Payment terms — the company's list; one is preselected on new quotes */}
        <Section icon={Wallet} title={s.paymentTerms}
          aside={termsSaved && <span className="inline-flex items-center gap-1 text-xs text-gray-400"><Check className="w-3.5 h-3.5" />{t.common.saved}</span>}>
          <div>
            <p className="text-xs font-medium text-[#6b6b6b] mb-4">{o.paymentTermsHint}</p>
            <div className="flex flex-col gap-2">
              {terms.map((term, i) => (
                <div key={i} className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-gray-500 shrink-0 cursor-pointer" title={o.defaultTerm}>
                    <input type="radio" name="default_term" checked={!!term && form.default_payment_terms === term}
                      onChange={() => { setForm(f => ({ ...f, default_payment_terms: term })); saveTerms(terms, term) }} className="accent-gray-900" />
                    {o.defaultShort}
                  </label>
                  <div className="flex-1"><Input id={"term-" + i} value={term} placeholder={o.paymentHint}
                    onChange={e => {
                      const v = e.target.value
                      const wasDefault = form.default_payment_terms === term
                      setTerms(terms.map((x, j) => j === i ? v : x))
                      if (wasDefault) setForm(f => ({ ...f, default_payment_terms: v }))
                    }}
                    onBlur={() => saveTerms(terms, form.default_payment_terms)} /></div>
                  <button type="button" onClick={() => {
                    const next = terms.filter((_, j) => j !== i)
                    const def = form.default_payment_terms === term ? null : form.default_payment_terms
                    setForm(f => ({ ...f, payment_terms_list: next, default_payment_terms: def }))
                    saveTerms(next, def)
                  }} className="p-1.5 text-gray-400 hover:text-red-500"><X className="w-4 h-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => setTerms([...terms, ''])}
                className="inline-flex items-center gap-1.5 text-sm text-gray-700 hover:text-gray-900 font-medium self-start mt-3"><Plus className="w-4 h-4" />{o.addPaymentTerm}</button>
            </div>
          </div>
        </Section>

        {/* Bank details */}
        <Section icon={CreditCard} title={s.bankDetails}>
          <p className="text-xs font-medium text-[#6b6b6b] mb-4">{s.bankHint}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input id="bank_name" label={s.bankName} {...field('bank_name')} />
            <Input id="bank_iban" label="IBAN" {...field('bank_iban')} />
            <Input id="bank_bic" label={x.bic} {...field('bank_bic')} />
          </div>
          {isAdmin && !readOnly && <SaveRow loading={saving === 'bank'} onClick={() => save('bank', ['bank_name', 'bank_iban', 'bank_bic'])} label={t.common.save} />}
        </Section>

        {/* General terms */}
        <Section icon={Receipt} title={s.quoteTerms}>
          <p className="text-xs font-medium text-[#6b6b6b] mb-4">{s.quoteTermsHint}</p>
          <div className="flex flex-col gap-4">
            <div>
              <label className={LABEL}>{s.quoteTermsSl}</label>
              <TermsEditor lang={lang === 'en' ? 'en' : 'sl'} disabled={!isAdmin || readOnly} value={form.quote_terms ?? ''}
                onChange={v => setForm(f => ({ ...f, quote_terms: v }))} />
            </div>
            <div>
              <label className={LABEL}>{s.quoteTermsEn}</label>
              <TermsEditor lang={lang === 'en' ? 'en' : 'sl'} disabled={!isAdmin || readOnly} value={form.quote_terms_en ?? ''}
                onChange={v => setForm(f => ({ ...f, quote_terms_en: v }))} />
            </div>
          </div>
          {isAdmin && !readOnly && <SaveRow loading={saving === 'terms'} onClick={() => save('terms', ['quote_terms', 'quote_terms_en'])} label={t.common.save} />}
        </Section>

        {/* English names of everything in the price list (what an English quote will say) */}
        {isAdmin && <Section icon={Languages} title={lang === 'en' ? 'Price list translations' : 'Prevodi cenika'}>
          <p className="text-xs font-medium text-[#6b6b6b] mb-4">{lang === 'en'
            ? 'Profiles, glass, handles, sills, shading and services are named in Slovenian in your price list. Give them English names and an English quote reads fully in English.'
            : 'Profili, stekla, kljuke, police, senčila in storitve imajo v ceniku slovenska imena. Vpišite še angleška in angleška ponudba je v celoti v angleščini.'}</p>
          <Link to="/settings/translations" className="inline-flex"><Button variant="secondary">{lang === 'en' ? 'Open the translations' : 'Odprite prevode'}</Button></Link>
        </Section>}
      </fieldset>

      {/* outside the fieldset: this one is not a setting, and read-only access must not reach it */}
      {isAdmin && !readOnly && <ExportData sl={lang !== 'en'} />}
      {isAdmin && !readOnly && <DeleteAccount sl={lang !== 'en'} />}
      </div>
    </div>
    </div>
  )
}

function Section({ icon: Icon, title, aside, children }: { icon: React.ElementType; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200">
        <Icon className="w-[18px] h-[18px] text-[#5e5e5e] shrink-0" strokeWidth={1.75} />
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

function SaveRow({ loading, onClick, label }: { loading: boolean; onClick: () => void; label: string }) {
  return <div className="mt-5 flex justify-end"><Button loading={loading} onClick={onClick}>{label}</Button></div>
}

/**
 * Deleting the account: the words have to be typed out, and then asked once more, because nothing of
 * it can be brought back. The database does the deleting; this only asks.
 */
function DeleteAccount({ sl }: { sl: boolean }) {
  const PHRASE = 'delete my account'
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const ready = typed.trim().toLowerCase() === PHRASE

  async function remove() {
    setBusy(true)
    const { error } = await supabase.rpc('delete_my_company', { p_confirm: PHRASE })
    if (error) {
      setBusy(false)
      toast(sl ? 'Računa ni bilo mogoče izbrisati' : 'The account could not be deleted', 'error')
      return
    }
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  return (
    <div className="bg-white rounded-xl border border-[#f1c9c9] overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[#f6e0e0] bg-[#fdf6f6]">
        <Trash2 className="w-[18px] h-[18px] text-[#b42318] shrink-0" strokeWidth={1.75} />
        <h2 className="text-base font-semibold text-[#b42318]">{sl ? 'Izbris računa' : 'Delete account'}</h2>
      </div>
      <div className="p-5">
        <p className="text-sm leading-6 text-[#5e5e5e] max-w-[70ch]">
          {sl
            ? 'Izbris odstrani vaše podjetje in vse njegove podatke: ponudbe, povpraševanja, stranke, cenike, priloge in uporabniške račune. Konfigurator preneha delovati, prijava ni več mogoča. Tega dejanja ni mogoče razveljaviti in podatkov ni mogoče obnoviti.'
            : 'Deleting removes your company and all of its data: quotes, enquiries, customers, price lists, attachments and user accounts. The configurator stops working and nobody can sign in again. This cannot be undone and the data cannot be restored.'}
        </p>
        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-900">
            {sl ? <>Za nadaljevanje v polje natipkajte <span className="font-semibold">delete my account</span></> : <>To continue, type <span className="font-semibold">delete my account</span> in the field</>}
          </label>
          <input value={typed} onChange={e => setTyped(e.target.value)} placeholder="delete my account" autoComplete="off"
            className="mt-2 h-10 w-full max-w-sm px-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#f1c9c9] focus:border-[#b42318]" />
        </div>
        <button type="button" disabled={!ready} onClick={() => { setSure(false); setOpen(true) }}
          className="mt-4 h-10 px-4 rounded-lg bg-[#b42318] text-white text-sm font-semibold hover:bg-[#9a1d14] disabled:opacity-40 disabled:hover:bg-[#b42318] transition-colors">
          {sl ? 'Izbriši račun in vse podatke' : 'Delete the account and all data'}
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">{sl ? 'Ste popolnoma prepričani?' : 'Are you absolutely sure?'}</h3>
            <p className="mt-2 text-sm leading-6 text-[#5e5e5e]">
              {sl
                ? 'Tega dejanja ni mogoče razveljaviti, vaših podatkov pa ni mogoče obnoviti.'
                : 'This action is not reversible, and your data cannot be restored.'}
            </p>
            <label className="mt-4 flex items-start gap-2.5 text-sm text-gray-900">
              <input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300" />
              <span>{sl ? 'Razumem, da bodo podjetje in vsi podatki trajno izbrisani.' : 'I understand that the company and all of its data will be permanently deleted.'}</span>
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>{sl ? 'Prekliči' : 'Cancel'}</Button>
              <button type="button" disabled={!sure || busy} onClick={remove}
                className="h-10 px-4 rounded-lg bg-[#b42318] text-white text-sm font-semibold hover:bg-[#9a1d14] disabled:opacity-40 transition-colors">
                {busy ? (sl ? 'Brišem …' : 'Deleting …') : (sl ? 'Da, izbriši vse' : 'Yes, delete everything')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}


/**
 * What the company is on and what it has been billed. Fenestio takes no payments: a proforma says
 * what to pay and by when, and once it is paid the subscription runs to the end of its period.
 */
function Subscription({ company, sl }: { company: Company; sl: boolean }) {
  const [bills, setBills] = useState<{ id: string; number: string; kind: string; status: string; issued_at: string; due_at: string; period_from: string | null; period_to: string | null; amount_gross: number; file_url: string | null }[]>([])
  useEffect(() => {
    supabase.from('subscription_invoices').select('id, number, kind, status, issued_at, due_at, period_from, period_to, amount_gross, file_url')
      .order('issued_at', { ascending: false }).limit(24)
      .then(({ data }) => setBills((data as typeof bills) ?? []))
  }, [company.id])

  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('sl-SI') : '—')
  const money = (n: number) => `${Number(n || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
  const left = daysOfPlanLeft(company)
  const live = isLive(company)
  const STATE: Record<string, { label: string; style: React.CSSProperties }> = {
    issued: { label: sl ? 'Za plačilo' : 'To pay', style: { backgroundColor: '#fef3cd', color: '#8a6100' } },
    sent: { label: sl ? 'Poslano' : 'Sent', style: { backgroundColor: '#e5eeff', color: '#215bcf' } },
    paid: { label: sl ? 'Plačano' : 'Paid', style: { backgroundColor: '#dbfce7', color: '#267a47' } },
    cancelled: { label: sl ? 'Preklicano' : 'Cancelled', style: { backgroundColor: '#f4f4f5', color: '#52525b' } },
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-gray-900">{sl ? 'Naročnina' : 'Subscription'}</h2>
        <PlanBadge plan={company.plan ?? 'trial'} status={company.plan_status ?? 'trial'} />
        {company.plan_status === 'trial' && live && left != null &&
          <span className="text-xs font-medium text-[#6b6b6b]">{sl ? `še ${Math.max(left, 0)} dni` : `${Math.max(left, 0)} days left`}</span>}
      </div>

      <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4">
        {([
          [sl ? 'Paket' : 'Plan', PLANS[company.plan ?? 'trial']?.label ?? (company.plan ?? '')],
          [sl ? 'Cena' : 'Price', company.plan_price != null
            ? `${money(company.plan_price)} ${company.plan_period === 'yearly' ? (sl ? 'letno' : 'a year') : (sl ? 'mesečno' : 'a month')}`
            : (sl ? 'brezplačni preizkus' : 'free trial')],
          [sl ? 'Velja do' : 'Valid until', company.plan_until ? d(company.plan_until) : '—'],
          [sl ? 'Ponudb na mesec' : 'Quotes a month', String(quotaOf(company.plan))],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-medium text-[#6b6b6b]">{k}</dt>
            <dd className="text-sm font-semibold text-gray-900 mt-0.5">{v}</dd>
          </div>
        ))}
      </dl>

      {!live && <p className="mt-4 rounded-lg border border-[#f3d9a6] bg-[#fef8e9] px-4 py-3 text-sm leading-5 text-[#8a6100]">
        {sl ? 'Naročnina je potekla. Ponudbe, stranke in cenik ostanejo dostopni, novih ponudb pa ni mogoče ustvariti in konfigurator ni objavljen.'
            : 'Your subscription has ended. Quotes, customers and the price list stay available, but no new quotes can be made and the configurator is offline.'}
      </p>}

      {bills.length > 0 && <div className="mt-5">
        <h3 className="text-sm font-semibold text-gray-900">{sl ? 'Predračuni in računi' : 'Proformas and invoices'}</h3>
        <div className="mt-2 overflow-x-auto"><table className="w-full text-sm font-medium min-w-[520px]">
          <thead className="bg-gray-50 border-y border-gray-200"><tr>
            {[sl ? 'Številka' : 'Number', sl ? 'Obdobje' : 'Period', sl ? 'Rok plačila' : 'Due', sl ? 'Znesek' : 'Amount', ''].map((h, i) => (
              <th key={h || i} className={`px-3 py-2 text-xs font-medium text-[#6b6b6b] whitespace-nowrap ${i === 3 ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr></thead>
          <tbody className="divide-y divide-gray-200">
            {bills.map(b => (
              <tr key={b.id}>
                <td className="px-3 py-2 whitespace-nowrap text-gray-900">
                  {b.number}
                  <span className="ml-2 text-xs text-[#6b6b6b]">{b.kind === 'proforma' ? (sl ? 'predračun' : 'proforma') : (sl ? 'račun' : 'invoice')}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-[#5e5e5e]">{b.period_from ? `${d(b.period_from)} – ${d(b.period_to)}` : '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-[#5e5e5e]">{d(b.due_at)}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-gray-900">{money(b.amount_gross)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-right">
                  <span className="px-[7px] py-[3px] rounded-lg text-xs font-semibold" style={STATE[b.status]?.style}>{STATE[b.status]?.label ?? b.status}</span>
                  {b.file_url && <a href={b.file_url} target="_blank" rel="noreferrer" className="ml-2 text-xs font-medium text-[#215bcf] hover:underline">PDF</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>}
    </div>
  )
}


/**
 * The company's own data in one file, on the spot. It is theirs: the law gives them the right to
 * take it with them (GDPR, article 20), and it is the honest answer to "what happens if we leave".
 */
function ExportData({ sl }: { sl: boolean }) {
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    const { data, error } = await supabase.rpc('export_my_company')
    setBusy(false)
    if (error || !data) { toast(sl ? 'Izvoza ni bilo mogoče pripraviti' : 'The export could not be prepared', 'error'); return }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fenestio-podatki-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h2 className="text-base font-semibold text-gray-900">{sl ? 'Izvoz podatkov' : 'Export your data'}</h2>
      <p className="mt-1.5 text-sm leading-6 text-[#5e5e5e]">
        {sl ? 'Prenesite vse podatke svojega podjetja v eni datoteki: podjetje, uporabniki, stranke, ponudbe s postavkami, cenik in računi.'
            : 'Download everything your company has in one file: the company, its users, customers, quotes with their lines, the price list and the invoices.'}
      </p>
      <button type="button" onClick={() => void download()} disabled={busy}
        className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:border-gray-400 hover:text-gray-900 disabled:opacity-50 transition-colors">
        <Download className="w-4 h-4" />
        {busy ? (sl ? 'Pripravljam…' : 'Preparing…') : (sl ? 'Prenesi podatke' : 'Download data')}
      </button>
    </div>
  )
}

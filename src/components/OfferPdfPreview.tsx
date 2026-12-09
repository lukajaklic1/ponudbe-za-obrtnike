import { useEffect, useRef, useState } from 'react'
import { pdf } from '@react-pdf/renderer'
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import OfferPdf from './OfferPdf'
import { windowDrawings } from '../lib/pdfDrawings'
import type { OfferSnapshot } from '../types/database'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

// Build the offer PDF as a Blob (same document for preview and download).
export async function offerPdfBlob(snap: OfferSnapshot, lang: 'sl' | 'en'): Promise<Blob> {
  // pictures of the windows (with sizes) for the positions from the configurator
  const drawings = await windowDrawings(snap.lines ?? []).catch(() => ({}))
  const logo = await pdfLogo(snap.company?.logo_url ?? null)
  const s = logo === (snap.company?.logo_url ?? null) ? snap : { ...snap, company: { ...snap.company, logo_url: logo } }
  return pdf(<OfferPdf snap={s} lang={lang} drawings={drawings} />).toBlob()
}

// react-pdf can't draw SVG files: turn an SVG logo into a PNG data URL first.
async function pdfLogo(url: string | null): Promise<string | null> {
  if (!url || !/\.svg(\?|$)/i.test(url)) return url
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('logo')); img.src = url })
    const w = img.naturalWidth || 300, h = img.naturalHeight || 100
    const scale = Math.max(1, 600 / w)
    const c = document.createElement('canvas')
    c.width = Math.round(w * scale); c.height = Math.round(h * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } catch { return null }
}

/** "Ponudba_2026-001.pdf" in Slovenian, "Quote_2026-001.pdf" in English. */
export const offerPdfName = (number: string, lang: 'sl' | 'en') => `${lang === 'en' ? 'Quote' : 'Ponudba'}_${number}.pdf`

export async function downloadOfferPdf(snap: OfferSnapshot, lang: 'sl' | 'en', fileName: string) {
  const blob = await offerPdfBlob(snap, lang)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Preview rendered page-by-page to canvases with pdf.js — doesn't depend on the
// browser's built-in PDF viewer (which is missing in some browsers / embedded views).
export default function OfferPdfPreview({ snap, lang, errorLabel }: { snap: OfferSnapshot; lang: 'sl' | 'en'; errorLabel: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setState('loading')
    ;(async () => {
      try {
        const blob = await offerPdfBlob(snap, lang)
        // never spin forever: if pdf.js stalls (e.g. worker blocked), show the error instead
        const doc = await Promise.race([
          pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise,
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('PDF preview timed out')), 20000)),
        ])
        const el = host.current
        if (!el || cancelled) return
        el.innerHTML = ''
        const width = Math.min(el.clientWidth || 800, 900)
        // drawn at least 3× the shown size, so the text stays sharp on any screen and when zoomed in
        const ratio = Math.max(3, (window.devicePixelRatio || 1) * 2)
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n)
          const base = page.getViewport({ scale: 1 })
          const viewport = page.getViewport({ scale: (width / base.width) * ratio })
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width)
          canvas.height = Math.ceil(viewport.height)
          canvas.style.width = `${width}px`
          canvas.className = 'block mx-auto bg-white shadow-sm border border-gray-200 rounded mb-4 max-w-full'
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
          if (cancelled) return
          el.appendChild(canvas)
        }
        if (!cancelled) setState('ready')
      } catch (e) {
        console.error('offer pdf preview', e)
        if (!cancelled) { setError(e instanceof Error ? e.message : String(e)); setState('error') }
      }
    })()
    return () => { cancelled = true }
  }, [snap, lang])

  return (
    <div className="bg-gray-50 rounded-xl border border-gray-200 p-4 sm:p-6 min-h-[400px]">
      {state === 'loading' && <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" /></div>}
      {state === 'error' && <div className="text-center text-sm text-red-600 py-16">{errorLabel}<div className="text-xs text-gray-400 mt-1">{error}</div></div>}
      <div ref={host} />
    </div>
  )
}

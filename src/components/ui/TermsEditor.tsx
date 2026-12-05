import { useEffect, useRef, useState } from 'react'
import { Bold, Heading, List } from 'lucide-react'
import { cn } from '../../lib/cn'
import { htmlToTerms, termsToHtml } from '../../lib/richTerms'

/**
 * The terms on a quote with three kinds of formatting only: a heading, bold and bullets.
 * Pasting from Word or a web page keeps those three and drops fonts, sizes and colours,
 * so every quote keeps the same look. The value is stored as text with simple marks (see richTerms).
 */
export default function TermsEditor({ id, value, onChange, lang = 'sl', minRows = 6, disabled }: {
  id?: string; value: string; onChange: (v: string) => void; lang?: 'sl' | 'en'; minRows?: number; disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)
  const [active, setActive] = useState({ h: false, b: false, ul: false })
  const L = lang === 'en'
    ? { heading: 'Heading', bold: 'Bold', list: 'Bullet list' }
    : { heading: 'Naslov', bold: 'Krepko', list: 'Alineje' }

  // load the value into the editor, but not back over what the user is typing
  useEffect(() => {
    if (!ref.current || value === last.current) return
    ref.current.innerHTML = termsToHtml(value)
    last.current = value
  }, [value])

  function emit() {
    if (!ref.current) return
    const v = htmlToTerms(ref.current)
    last.current = v
    onChange(v)
    readState()
  }
  function readState() {
    const sel = window.getSelection()
    let n: Node | null = sel?.anchorNode ?? null
    let h = false, ul = false
    while (n && n !== ref.current) {
      if (n instanceof HTMLElement) { if (/^H[1-6]$/.test(n.tagName)) h = true; if (n.tagName === 'UL' || n.tagName === 'OL') ul = true }
      n = n.parentNode
    }
    setActive({ h, ul, b: document.queryCommandState('bold') })
  }
  function cmd(name: 'heading' | 'bold' | 'list') {
    ref.current?.focus()
    document.execCommand('defaultParagraphSeparator', false, 'p')
    if (name === 'bold') document.execCommand('bold')
    if (name === 'list') document.execCommand('insertUnorderedList')
    if (name === 'heading') document.execCommand('formatBlock', false, active.h ? 'p' : 'h3')
    emit()
  }
  // keep only headings, bold, lists and line breaks from whatever is pasted
  function paste(e: React.ClipboardEvent) {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const box = document.createElement('div')
    if (html) box.innerHTML = html
    else box.innerText = e.clipboardData.getData('text/plain')
    box.querySelectorAll('style,script,meta,link,title,xml').forEach(x => x.remove())
    document.execCommand('insertHTML', false, termsToHtml(htmlToTerms(box)))
    emit()
  }

  const btn = (name: 'heading' | 'bold' | 'list', on: boolean, Icon: typeof Bold, label: string) => (
    <button type="button" disabled={disabled} title={label} aria-label={label} aria-pressed={on}
      onMouseDown={e => e.preventDefault()} onClick={() => cmd(name)}
      className={cn('inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs font-medium transition-colors disabled:opacity-50',
        on ? 'bg-[#101112] text-white' : 'text-gray-700 hover:bg-[#f1f1f1]')}>
      <Icon className="w-3.5 h-3.5" />{label}
    </button>
  )

  return (
    <div className={cn('rounded-lg border border-gray-300 bg-white transition-colors focus-within:border-[#101112] focus-within:ring-2 focus-within:ring-gray-200', disabled ? 'bg-gray-50' : 'hover:border-gray-400')}>
      <div className="flex items-center gap-1 px-1.5 py-1 border-b border-gray-200">
        {btn('heading', active.h, Heading, L.heading)}
        {btn('bold', active.b, Bold, L.bold)}
        {btn('list', active.ul, List, L.list)}
      </div>
      <div id={id} ref={ref} contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline
        onInput={emit} onPaste={paste} onKeyUp={readState} onMouseUp={readState} onFocus={readState}
        style={{ minHeight: `${minRows * 1.5 + 1}rem` }}
        className="terms-editor px-3 py-2 text-sm text-gray-900 outline-none overflow-y-auto max-h-[420px]" />
    </div>
  )
}

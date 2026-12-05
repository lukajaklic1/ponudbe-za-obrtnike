/**
 * Terms on a quote with a little formatting, stored as plain text with three marks:
 *   "## Plačilo"   a heading line
 *   "- 50 % avans" a bullet line
 *   "**10 let**"   bold inside a line
 * Old terms without marks read exactly as before (one paragraph per line).
 */

export type TermsInline = { text: string; bold: boolean }[]
export type TermsBlock =
  | { kind: 'heading'; parts: TermsInline }
  | { kind: 'bullet'; parts: TermsInline }
  | { kind: 'para'; parts: TermsInline }
  | { kind: 'gap' }

export function parseInline(line: string): TermsInline {
  const out: TermsInline = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0, m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), bold: false })
    out.push({ text: m[1], bold: true })
    last = m.index + m[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last), bold: false })
  return out
}

export function parseTerms(src: string | null | undefined): TermsBlock[] {
  return (src ?? '').replace(/\r\n?/g, '\n').split('\n').map(raw => {
    const line = raw.trimEnd()
    if (!line.trim()) return { kind: 'gap' } as const
    if (/^#{1,6}\s+/.test(line)) return { kind: 'heading', parts: parseInline(line.replace(/^#{1,6}\s+/, '')) } as const
    if (/^\s*[-•*]\s+/.test(line)) return { kind: 'bullet', parts: parseInline(line.replace(/^\s*[-•*]\s+/, '')) } as const
    return { kind: 'para', parts: parseInline(line) } as const
  })
}

const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inlineHtml = (p: TermsInline) => p.map(x => x.bold ? `<strong>${esc(x.text)}</strong>` : esc(x.text)).join('')

/** stored text → the editor's HTML */
export function termsToHtml(src: string | null | undefined): string {
  const blocks = parseTerms(src)
  let html = '', inList = false
  for (const b of blocks) {
    if (b.kind !== 'bullet' && inList) { html += '</ul>'; inList = false }
    if (b.kind === 'bullet') { if (!inList) { html += '<ul>'; inList = true } html += `<li>${inlineHtml(b.parts)}</li>` }
    else if (b.kind === 'heading') html += `<h3>${inlineHtml(b.parts)}</h3>`
    else if (b.kind === 'para') html += `<p>${inlineHtml(b.parts)}</p>`
    else html += '<p><br></p>'
  }
  if (inList) html += '</ul>'
  return html || '<p><br></p>'
}

function isBold(el: HTMLElement) {
  if (el.tagName === 'B' || el.tagName === 'STRONG') return true
  const w = el.style?.fontWeight
  return w === 'bold' || (!!w && Number(w) >= 600)
}

/** the inline text of a node, with ** around bold runs; line breaks become \n */
function inlineMd(node: Node, bold = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node.textContent ?? '').replace(/ /g, ' ').replace(/\s*\n\s*/g, ' ')
    return bold && t.trim() ? `**${t}**` : t
  }
  if (!(node instanceof HTMLElement)) return ''
  if (node.tagName === 'BR') return '\n'
  const b = !bold && isBold(node)
  const inner = Array.from(node.childNodes).map(c => inlineMd(c, bold || b)).join('')
  return inner
}

const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|SECTION|ARTICLE|TABLE|TR)$/

/** the editor's HTML (or anything pasted) → stored text with the three marks */
export function htmlToTerms(root: HTMLElement): string {
  const lines: string[] = []
  const tidy = (x: string) => x.replace(/\*\*\s*\*\*/g, '').replace(/[ \t]+/g, ' ').trim()
  const pushInline = (text: string) => { text.split('\n').forEach(l => lines.push(tidy(l))) }
  const walk = (parent: Node) => {
    let run = ''
    const flush = () => { if (run.trim()) pushInline(run); run = '' }
    for (const n of Array.from(parent.childNodes)) {
      if (n instanceof HTMLElement && BLOCK.test(n.tagName)) {
        flush()
        if (/^H[1-6]$/.test(n.tagName)) { const t = tidy(inlineMd(n).replace(/\*\*/g, '').replace(/\n/g, ' ')); if (t) lines.push('## ' + t) }
        else if (n.tagName === 'UL' || n.tagName === 'OL') {
          for (const li of Array.from(n.children)) { const t = tidy(inlineMd(li).replace(/\n/g, ' ')); if (t) lines.push('- ' + t) }
        } else if (n.tagName === 'LI') { const t = tidy(inlineMd(n).replace(/\n/g, ' ')); if (t) lines.push('- ' + t) }
        else if (Array.from(n.children).some(c => BLOCK.test(c.tagName))) walk(n)
        else { const t = inlineMd(n); if (!t.replace(/\n/g, '').trim()) lines.push(''); else pushInline(t) }
      } else run += inlineMd(n)
    }
    flush()
  }
  walk(root)
  // no more than one empty line in a row, none at the ends
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** plain text of the terms, without the marks (for places that cannot show formatting) */
export function termsPlain(src: string | null | undefined): string {
  return parseTerms(src).map(b => b.kind === 'gap' ? '' : (b.kind === 'bullet' ? '• ' : '') + b.parts.map(p => p.text).join('')).join('\n')
}

/**
 * Names the supplier typed in (profiles, glass, handles, sills, shading, colours, services …) live in the
 * price list in Slovenian. For an English quote every one of them can have an English twin: `name_en`,
 * `description_en`, `color_en`. Nothing is translated automatically — what the supplier has not filled in
 * falls back to the Slovenian name, so a quote is never left with an empty line.
 */
export type Lang = 'sl' | 'en'

type WithEn = { name?: string | null; name_en?: string | null; description?: string | null; description_en?: string | null; color?: string | null; color_en?: string | null }

/** The name of a catalogue item in the given language (Slovenian when there is no English one). */
export function nameIn(x: WithEn | null | undefined, lang: Lang): string {
  if (!x) return ''
  return (lang === 'en' ? (x.name_en || '').trim() : '') || (x.name ?? '')
}

/** The description of a catalogue item in the given language. */
export function descIn(x: WithEn | null | undefined, lang: Lang): string {
  if (!x) return ''
  return (lang === 'en' ? (x.description_en || '').trim() : '') || (x.description ?? '')
}

/** A colour written as free text on spacers and trims ("črna" → "black"). */
export function colorIn(x: WithEn | null | undefined, lang: Lang): string {
  if (!x) return ''
  return (lang === 'en' ? (x.color_en || '').trim() : '') || (x.color ?? '')
}

/** true when this item still needs an English name — used by the translations page in Settings. */
export const needsEn = (x: WithEn | null | undefined) => !!x?.name && !(x.name_en || '').trim()

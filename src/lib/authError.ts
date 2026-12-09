/**
 * Supabase answers in English. These are the ones a person actually meets while signing in, signing up
 * or setting a new password, said plainly in their own language; anything else falls back to a line
 * that admits we do not know, rather than showing them English.
 */
const SL: [RegExp, string][] = [
  [/invalid login credentials/i, 'Napačna e-pošta ali geslo.'],
  [/email not confirmed/i, 'E-pošta še ni potrjena. Preverite nabiralnik.'],
  [/user already registered|already been registered/i, 'Uporabnik s tem e-naslovom že obstaja. Prijavite se.'],
  [/password should be at least (\d+)/i, 'Geslo mora imeti vsaj $1 znakov.'],
  [/password.*at least.*characters/i, 'Geslo je prekratko.'],
  [/new password should be different/i, 'Novo geslo mora biti drugačno od starega.'],
  [/for security purposes.*after (\d+) seconds/i, 'Zaradi varnosti poskusite znova čez $1 sekund.'],
  [/email rate limit exceeded|over_email_send_rate_limit/i, 'Preveč poskusov. Poskusite znova čez nekaj minut.'],
  [/token has expired or is invalid|invalid.*token/i, 'Povezava je potekla ali ni veljavna. Zahtevajte novo.'],
  [/unable to validate email address|invalid email/i, 'E-naslov ni veljaven.'],
  [/signups not allowed|signup is disabled/i, 'Registracija trenutno ni mogoča.'],
  [/user not found/i, 'Uporabnika s tem e-naslovom ni.'],
  [/failed to fetch|network/i, 'Povezava s strežnikom ni uspela. Preverite internet.'],
]

const EN_FALLBACK = 'Something went wrong. Please try again.'
const SL_FALLBACK = 'Nekaj je šlo narobe. Poskusite znova.'

export function authError(message: string | null | undefined, sl: boolean): string {
  const raw = (message ?? '').trim()
  if (!raw) return sl ? SL_FALLBACK : EN_FALLBACK
  if (!sl) return raw
  for (const [re, out] of SL) {
    const m = raw.match(re)
    if (m) return out.replace('$1', m[1] ?? '')
  }
  return SL_FALLBACK
}

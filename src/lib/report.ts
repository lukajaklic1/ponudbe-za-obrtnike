import { supabase } from './supabase'

/**
 * What breaks in a browser is written to the database, so the platform owner sees it without the
 * customer having to report it. Only a signed-in person's error is kept (the row is tied to them),
 * the text is trimmed by the database, and twenty an hour per person is the ceiling. A failure to
 * report is swallowed: an error about an error helps nobody.
 */
let last = ''
let lastAt = 0

export async function reportError(message: string, stack?: string) {
  try {
    const key = `${message}|${stack?.slice(0, 120) ?? ''}`
    const now = Date.now()
    if (key === last && now - lastAt < 60_000) return   // the same thing twice in a minute is once
    last = key; lastAt = now

    const { data } = await supabase.auth.getSession()
    const uid = data.session?.user?.id
    if (!uid) return

    await supabase.from('client_errors').insert({
      user_id: uid,
      path: window.location.pathname + window.location.search,
      message: String(message ?? '').slice(0, 1000),
      stack: stack?.slice(0, 4000) ?? null,
      agent: navigator.userAgent,
    })
  } catch { /* ignore */ }
}

/** Catches what React does not: a throw outside rendering and a promise nobody awaited. */
export function watchForErrors() {
  window.addEventListener('error', e => {
    void reportError(e.message || 'error', e.error instanceof Error ? e.error.stack : undefined)
  })
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason
    void reportError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined)
  })
}

import { useEffect, useRef } from 'react'

/**
 * Cloudflare Turnstile, drawn only when a site key is configured.
 *
 * Supabase does the checking: once a captcha provider is switched on there, every sign-up, sign-in
 * and password reset has to carry a token, so the three forms all show this. With no key set the
 * component draws nothing and the forms work exactly as they did.
 */
export const CAPTCHA_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id: string) => void
}
declare global {
  interface Window { turnstile?: Turnstile }
}

let loading: Promise<void> | null = null
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('turnstile'))
      document.head.appendChild(s)
    })
  }
  return loading
}

export default function Captcha({ onToken, resetKey = 0 }: { onToken: (t: string) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)

  useEffect(() => {
    if (!CAPTCHA_KEY || !box.current) return
    let dead = false
    loadScript().then(() => {
      if (dead || !box.current || !window.turnstile) return
      if (widget.current) { window.turnstile.reset(widget.current); return }
      widget.current = window.turnstile.render(box.current, {
        sitekey: CAPTCHA_KEY,
        callback: (token: string) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      })
    }).catch(() => { /* no captcha available: the form still submits and Supabase decides */ })
    return () => { dead = true }
  }, [resetKey])

  if (!CAPTCHA_KEY) return null
  return <div ref={box} className="flex justify-center" />
}

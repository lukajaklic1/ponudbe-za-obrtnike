import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase, isDemo } from '../lib/supabase'
import { DEMO_EMAIL, DEMO_PASSWORD, resetDemo } from '../lib/demoClient'
import { useLanguage } from '../hooks/useLanguage'
import { authError } from '../lib/authError'
import Captcha, { CAPTCHA_KEY } from '../components/ui/Captcha'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'

export default function LoginPage() {
  const navigate = useNavigate()
  const { t, lang, setLang } = useLanguage()
  const a = t.auth
  const [email, setEmail] = useState(isDemo ? DEMO_EMAIL : '')
  const [password, setPassword] = useState(isDemo ? DEMO_PASSWORD : '')
  const [error, setError] = useState(
    new URLSearchParams(window.location.search).has('deactivated')
      ? 'Vaše podjetje je bilo deaktivirano. Za ponovni dostop se obrnite na podporo.'
      : '')
  const [loading, setLoading] = useState(false)
  const [captcha, setCaptcha] = useState('')
  const [captchaRound, setCaptchaRound] = useState(0)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    if (CAPTCHA_KEY && !captcha) { setError(lang === 'sl' ? 'Potrdite, da niste robot' : 'Confirm that you are not a robot'); setLoading(false); return }
    const { error } = await supabase.auth.signInWithPassword({
      email, password, ...(captcha ? { options: { captchaToken: captcha } } : {}),
    })
    if (error) {
      setError(authError(error.message, lang === 'sl'))
      setCaptcha(''); setCaptchaRound(n => n + 1)
      setLoading(false); return
    }
    const { data: isSuperAdmin } = await supabase.rpc('is_super_admin')
    if (!isSuperAdmin) {
      // a company that has been switched off lets nobody in, and says why rather than bouncing them
      const { data: me } = await supabase.from('users').select('company_id').eq('id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle()
      const cid = (me as { company_id: string } | null)?.company_id
      const { data: comp } = cid
        ? await supabase.from('companies').select('is_active').eq('id', cid).maybeSingle()
        : { data: null }
      if (comp && (comp as { is_active: boolean }).is_active === false) {
        await supabase.auth.signOut()
        setError(lang === 'sl'
          ? 'Vaše podjetje je bilo deaktivirano. Za ponovni dostop se obrnite na podporo.'
          : 'Your company has been deactivated. Please contact support to restore access.')
        setLoading(false)
        return
      }
    }
    navigate(isSuperAdmin ? '/super-admin' : '/home')
  }

  return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      {/* Logo top center */}
      <div className="flex justify-center pt-10 pb-0">
        <AppLogo size="md" showName={true} />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-10">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold text-gray-900 text-center mb-8">{a.signIn}</h1>
          {isDemo && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              {lang === 'sl'
                ? 'Demo način — baza še ni povezana. Podatki se shranjujejo samo v tem brskalniku. Prijava je že izpolnjena.'
                : 'Demo mode — no database connected yet. Data is stored in this browser only. Sign-in is prefilled.'}
              <button type="button" onClick={resetDemo} className="block mt-1 underline">{lang === 'sl' ? 'Ponastavi demo podatke' : 'Reset demo data'}</button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-label">{a.email}</label>
              <input
                type="email" required autoComplete="email"
                value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-label">{a.password}</label>
              <input
                type="password" required autoComplete="current-password"
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
              />
            </div>

            <div className="flex justify-end -mt-1">
              <Link to="/forgot-password" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">{a.forgotPassword}</Link>
            </div>

            {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

            <Captcha onToken={setCaptcha} resetKey={captchaRound} />
            <button type="submit" disabled={loading}
              className="w-full bg-[#101112] text-white rounded-lg py-2.5 text-sm font-medium hover:bg-[#2c2d30] disabled:opacity-60 disabled:cursor-not-allowed transition-colors mt-1">
              {loading ? a.signingIn : a.signIn}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            {a.noAccount}{' '}
            <Link to="/register" className="text-blue-600 hover:underline font-medium">{a.createOne}</Link>
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-col items-center gap-3 px-8 py-5">
        <p className="text-xs text-gray-400 text-center max-w-sm">
          {lang === 'sl'
            ? <>Z nadaljevanjem potrjujete, da ste prebrali in se strinjate z našimi <Link to="/terms" className="underline hover:text-gray-600">pogoji uporabe</Link> in <Link to="/privacy" className="underline hover:text-gray-600">politiko zasebnosti</Link>.</>
            : <>By proceeding you acknowledge that you have read and agree to our <Link to="/terms" className="underline hover:text-gray-600">Terms of Service</Link> and <Link to="/privacy" className="underline hover:text-gray-600">Privacy Policy</Link>.</>}
        </p>
        <div className="flex items-center gap-4">
          <p className="text-xs text-gray-400">© {new Date().getFullYear()} Fenestio</p>
          <div className="flex gap-1">
            {(['en', 'sl'] as const).map(l => (
              <button key={l} onClick={() => setLang(l)}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${lang === l ? 'bg-[#101112] text-white' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'}`}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

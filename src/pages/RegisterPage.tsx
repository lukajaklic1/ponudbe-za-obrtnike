import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLanguage } from '../hooks/useLanguage'
import { authError } from '../lib/authError'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'
import { Check, Mail } from 'lucide-react'
import { termsConsent } from '../lib/terms'
import Captcha, { CAPTCHA_KEY } from '../components/ui/Captcha'

export default function RegisterPage() {
  const navigate = useNavigate()
  const { t, lang, setLang } = useLanguage()
  const a = t.auth
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  // the captcha, when one is configured, and the screen that says to go and read the e-mail
  const [captcha, setCaptcha] = useState('')
  const [captchaRound, setCaptchaRound] = useState(0)
  const [confirmSent, setConfirmSent] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError(lang === 'sl' ? 'Gesli se ne ujemata' : 'Passwords do not match'); return }
    if (password.length < 8) { setError(lang === 'sl' ? 'Geslo mora imeti vsaj 8 znakov' : 'Password must be at least 8 characters'); return }
    if (!agreed) { setError(lang === 'sl' ? 'Za nadaljevanje morate sprejeti pogoje uporabe in politiko zasebnosti' : 'You have to accept the terms of service and the privacy policy to continue'); return }
    setError('')
    setLoading(true)
    // what was accepted travels with the account from the first moment; it is written to the person's
    // own row as soon as that row exists (the first step of the onboarding)
    if (CAPTCHA_KEY && !captcha) { setError(lang === 'sl' ? 'Potrdite, da niste robot' : 'Confirm that you are not a robot'); setLoading(false); return }
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: termsConsent(), ...(captcha ? { captchaToken: captcha } : {}) },
    })
    if (error) {
      setError(authError(error.message, lang === 'sl'))
      setCaptcha(''); setCaptchaRound(n => n + 1)
      setLoading(false); return
    }
    // the e-mail has to be confirmed first: there is no session yet, so there is nowhere to go
    if (!data.session) { setConfirmSent(true); setLoading(false); return }
    navigate('/onboarding')
  }

  // Supabase is set to confirm the address: the account exists but cannot be used until they click
  if (confirmSent) return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      <div className="flex justify-center pt-10"><AppLogo size="md" showName /></div>
      <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-10">
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto w-11 h-11 rounded-full bg-[#f1f1f1] flex items-center justify-center">
            <Mail className="w-5 h-5 text-[#3f3f46]" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-gray-900">
            {lang === 'sl' ? 'Preverite e-pošto' : 'Check your e-mail'}
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-[#3f3f46]">
            {lang === 'sl'
              ? `Na ${email} smo poslali povezavo za potrditev. Ko jo potrdite, nadaljujete z nastavitvijo podjetja.`
              : `We sent a confirmation link to ${email}. Once you confirm it, you carry on setting up your company.`}
          </p>
          <Link to="/login" className="mt-7 inline-flex h-10 items-center rounded-lg bg-[#101112] px-5 text-sm font-medium text-white hover:bg-[#2c2d30] transition-colors">
            {lang === 'sl' ? 'Na prijavo' : 'To the login'}
          </Link>
        </div>
      </div>
    </div>
  )

  return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      {/* Logo top center */}
      <div className="flex justify-center pt-10">
        <AppLogo size="md" showName={true} />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-10">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold text-gray-900 text-center mb-2">{a.createAccount}</h1>
          <p className="text-[15px] leading-6 text-[#3f3f46] text-center mb-8">{a.getStarted}</p>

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
                type="password" required autoComplete="new-password"
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder={lang === 'sl' ? 'Vsaj 8 znakov' : 'Min. 8 characters'}
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-label">{a.confirmPassword}</label>
              <input
                type="password" required autoComplete="new-password"
                value={confirm} onChange={e => setConfirm(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
              />
            </div>

            {/* the agreement is given here, with a tick, not by reading a line under the button */}
            <label className="flex items-start gap-2.5 cursor-pointer select-none group mt-1">
              <input type="checkbox" checked={agreed} onChange={e => { setAgreed(e.target.checked); if (e.target.checked) setError('') }} className="sr-only peer" />
              <span className={`mt-[1px] flex items-center justify-center w-[18px] h-[18px] rounded-[5px] border shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-gray-400 peer-focus-visible:ring-offset-1 ${agreed ? 'bg-[#101112] border-[#101112]' : 'bg-white border-gray-300 group-hover:border-gray-400'}`}>
                {agreed && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
              </span>
              <span className="text-[13px] leading-5 text-[#3f3f46]">
                {lang === 'sl'
                  ? <>Sprejemam <Link to="/terms" target="_blank" className="underline hover:text-gray-900">pogoje uporabe</Link> in <Link to="/privacy" target="_blank" className="underline hover:text-gray-900">politiko zasebnosti</Link>.</>
                  : <>I accept the <Link to="/terms" target="_blank" className="underline hover:text-gray-900">terms of service</Link> and the <Link to="/privacy" target="_blank" className="underline hover:text-gray-900">privacy policy</Link>.</>}
              </span>
            </label>

            {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

            <Captcha onToken={setCaptcha} resetKey={captchaRound} />

            <button type="submit" disabled={loading || !agreed}
              className="w-full bg-[#101112] text-white rounded-lg py-2.5 text-sm font-medium hover:bg-[#2c2d30] disabled:opacity-60 disabled:cursor-not-allowed transition-colors mt-1">
              {loading ? a.creatingAccount : a.createAccount}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            {a.alreadyHaveAccount}{' '}
            <Link to="/login" className="text-blue-600 hover:underline font-medium">{a.signIn}</Link>
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-col items-center gap-3 px-8 py-5">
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

import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useLanguage } from '../hooks/useLanguage'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'

export default function AcceptInvitePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session, loading } = useAuth()
  const { t, lang, setLang } = useLanguage()
  const a = t.acceptInvite
  // the company the invitation came from, carried in the invited account's metadata
  const inviteCompany = (session?.user.user_metadata as { company_name?: string } | undefined)?.company_name || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError(lang === 'sl' ? 'Geslo mora imeti vsaj 8 znakov' : 'Password must be at least 8 characters'); return }
    if (password !== confirm) { setError(a.passwordMismatch); return }
    setError(''); setSubmitting(true)

    const { error: pwErr } = await supabase.auth.updateUser({ password })
    if (pwErr) { setError(pwErr.message); setSubmitting(false); return }

    const token = searchParams.get('token')
    if (!token) { setError(lang === 'sl' ? 'Manjka žeton za povabilo. Prosimo, odprite originalno e-poštno povabilo' : 'Missing invitation token. Please open the original invite email'); setSubmitting(false); return }

    const { error: rpcErr } = await supabase.rpc('accept_invitation', { p_token: token })
    if (rpcErr) { setError(rpcErr.message); setSubmitting(false); return }

    navigate('/home')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      <div className="flex justify-center pt-10">
        <AppLogo size="md" showName={true} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-10">
        <div className="w-full max-w-sm">
          {!session ? (
            <div className="text-center">
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-3 mb-4">{a.invalidLink}</p>
              <button onClick={() => navigate('/login')} className="text-sm text-gray-900 hover:underline font-medium">
                {t.auth.signIn}
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-semibold text-gray-900 text-center mb-2">{a.title}</h1>
              <p className="text-[15px] leading-6 text-[#3f3f46] text-center mb-8">
                {inviteCompany
                  ? (lang === 'sl' ? <>Pridružujete se podjetju <b className="text-gray-900">{inviteCompany}</b> v aplikaciji Fenestio. Nastavite geslo, s katerim se boste prijavljali.</> : <>You are joining <b className="text-gray-900">{inviteCompany}</b> on Fenestio. Set the password you will sign in with.</>)
                  : (lang === 'sl' ? 'Povabljeni ste v Fenestio. Nastavite geslo, s katerim se boste prijavljali.' : 'You have been invited to Fenestio. Set the password you will sign in with.')}
              </p>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-900">{lang === 'sl' ? 'Geslo' : 'Password'}</label>
                  <input type="password" required autoComplete="new-password"
                    value={password} onChange={e => setPassword(e.target.value)}
                    placeholder={lang === 'sl' ? 'Vsaj 8 znakov' : 'Min. 8 characters'}
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-900">{a.confirmPassword}</label>
                  <input type="password" required autoComplete="new-password"
                    value={confirm} onChange={e => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] hover:border-gray-300 transition-colors"
                  />
                </div>

                {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

                <button type="submit" disabled={submitting}
                  className="w-full bg-[#101112] text-white rounded-lg py-2.5 text-sm font-medium hover:bg-[#2c2d30] disabled:opacity-60 disabled:cursor-not-allowed transition-colors mt-1">
                  {submitting ? a.joining : a.join}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 px-8 py-5">
        <p className="text-xs text-gray-400 text-center max-w-sm">
          {lang === 'sl'
            ? 'Z nadaljevanjem se strinjate z našimi pogoji uporabe in politiko zasebnosti.'
            : 'By continuing you agree to our Terms of Service and Privacy Policy.'}
        </p>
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
  )
}

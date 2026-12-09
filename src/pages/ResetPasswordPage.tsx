import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLanguage } from '../hooks/useLanguage'
import { authError } from '../lib/authError'
import AppLogo from '../components/ui/AppLogo'
import AuthGradient from '../components/ui/AuthGradient'

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const { t, lang, setLang } = useLanguage()
  const a = t.auth
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true)
    })
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!ready) setError(a.resetLinkInvalid)
    }, 3000)
    return () => clearTimeout(timer)
  }, [ready, a.resetLinkInvalid])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError(a.passwordMismatch); return }
    if (password.length < 8) { setError(a.passwordTooShort); return }
    setError('')
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) { setError(authError(error.message, lang === 'sl')); return }
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="relative isolate min-h-screen bg-white flex flex-col">
      <AuthGradient />
      <div className="flex justify-center pt-10">
        <AppLogo size="md" showName={true} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 -mt-10">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold text-gray-900 text-center mb-2">{a.setNewPassword}</h1>
          <p className="text-[15px] leading-6 text-[#3f3f46] text-center mb-8">{a.setNewPasswordDesc}</p>

          {!ready && error ? (
            <div className="text-center">
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-4">{error}</p>
              <button onClick={() => navigate('/forgot-password')} className="text-sm text-gray-900 hover:underline font-medium">
                {a.sendResetLink}
              </button>
            </div>
          ) : !ready ? (
            <div className="flex justify-center py-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-gray-900">{lang === 'sl' ? 'Novo geslo' : 'New password'}</label>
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

              <button type="submit" disabled={loading}
                className="w-full bg-[#101112] text-white rounded-lg py-2.5 text-sm font-medium hover:bg-[#2c2d30] disabled:opacity-60 disabled:cursor-not-allowed transition-colors mt-1">
                {loading ? a.savingPassword : a.saveNewPassword}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="flex justify-center pb-5">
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

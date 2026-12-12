import { useState, useEffect, createContext, useContext } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Menu, Eye, Lock, AlertTriangle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { useCompany } from '../../hooks/useCompany'
import { onboardingOf, needsCfgSetup } from '../../pages/OnboardingPage'
import { adminViewId } from '../../lib/adminView'
import { planBlocked } from '../../lib/plans'
import { useSubscription, viewOf, days, openPlanPicker } from '../../lib/subscription'
import PlanPickerHost from '../subscription/PlanPicker'
import Sidebar from './Sidebar'
import { cn } from '../../lib/cn'
import AppLogo from '../ui/AppLogo'

interface SidebarContextValue {
  collapsed: boolean
  toggle: () => void
}
const SidebarContext = createContext<SidebarContextValue>({ collapsed: false, toggle: () => {} })
export const useSidebarCollapse = () => useContext(SidebarContext)

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, isPasswordRecovery, signOut } = useAuth()
  const { company, loading: companyLoading, readOnly, adminView } = useCompany()
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    if (session) {
      supabase.rpc('is_super_admin').then(({ data }) => setIsSuperAdmin(!!data))
    } else {
      setIsSuperAdmin(null)
    }
  }, [session])

  if (loading || (session && (isSuperAdmin === null || companyLoading))) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
      </div>
    )
  }

  if (!session || isPasswordRecovery) return <Navigate to={isPasswordRecovery ? '/reset-password' : '/'} replace />

  // the super admin's own place is the panel - unless they opened a company there to look around in it
  if (isSuperAdmin && !adminViewId()) return <Navigate to="/super-admin" replace />

  // a cancelled subscription whose date has passed: the app closes, the data stays where it is
  if (company && !adminView && planBlocked(company)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f5f6] px-4">
        <div className="max-w-[460px] w-full rounded-xl border border-[#e4e4e7] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] p-8 text-center">
          <div className="w-10 h-10 rounded-lg bg-[#f1f1f1] flex items-center justify-center mx-auto mb-4"><Lock className="w-5 h-5 text-[#52525b]" /></div>
          <h1 className="text-lg font-semibold text-gray-900">Naročnina je potekla</h1>
          <p className="text-sm text-[#5e5e5e] mt-2">Dostop do aplikacije za <span className="font-medium text-gray-900">{company.name}</span> je zaprt. Vaši podatki so shranjeni in jih ne brišemo — ko naročnino obnovite, so spet tu.</p>
          <p className="text-sm text-[#5e5e5e] mt-3">Za obnovo se obrnite na Fenestio.</p>
          <button onClick={() => signOut()} className="mt-6 h-9 px-4 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:border-gray-400 hover:text-gray-900 transition-colors">Odjava</button>
        </div>
      </div>
    )
  }

  // a new company first goes through the guided set-up (the super admin looks at what is there instead)
  if (!company || (!adminView && onboardingOf(company)?.done === false)) return <Navigate to="/onboarding" replace />
  // the first time, the configurator is set up step by step; afterwards its pages show everything at once
  if (needsCfgSetup(company) && ['/configurator', '/publish'].some(p => pathname === p || pathname.startsWith(p + '/'))) return <Navigate to="/setup/configurator" replace />

  return (
    <SidebarContext.Provider value={{ collapsed, toggle: () => setCollapsed(c => !c) }}>
      <div className="robust flex h-screen bg-white overflow-hidden">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <div className={`
          fixed inset-y-0 left-0 z-50 lg:static lg:z-auto
          transform transition-transform duration-200 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          ${collapsed ? 'lg:hidden' : ''}
        `}>
          <Sidebar onClose={() => setSidebarOpen(false)} />
        </div>

        {/* hidden sidebar: a slim rail with the icons, so you can still move between pages */}
        {collapsed && <div className="hidden lg:flex"><Sidebar rail /></div>}

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* looking into a company from the admin panel: say so on every screen, and offer the way out */}
          {adminView && <div className="shrink-0 flex items-center gap-2.5 px-4 py-2 bg-[#fef3cd] border-b border-[#f0dfa0] text-[#8a6100]">
            <Eye className="w-4 h-4 shrink-0" />
            <span className="text-sm font-medium truncate min-w-0">
              Predogled podjetja <span className="font-semibold">{company.name}</span>{readOnly ? ' · samo za branje' : ' · vaše podjetje'}
            </span>
          </div>}
          {!adminView && company && <SubscriptionLine />}
          <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-200 shrink-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg text-gray-500 hover:bg-[#f4f4f5] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <AppLogo size="sm" />
          </header>

          <PlanPickerHost />
          <main className={cn('flex-1 overflow-y-auto', readOnly && 'view-only')}>
            {children}
          </main>
        </div>
      </div>
    </SidebarContext.Provider>
  )
}

/**
 * One line at the top when the subscription needs a word: 7 and 3 days before a trial ends, on the day
 * it ends and after, and while a payment is late. It never blocks anything; the button opens the plans.
 */
function SubscriptionLine() {
  const { isAdmin } = useCompany()
  const { sub } = useSubscription()
  if (!sub) return null
  const v = viewOf(sub)
  const left = sub.days_left ?? null
  let text: string | null = null
  if (v.trial) {
    if (v.tone === 'red') text = 'Vaš brezplačni preizkus se je iztekel. Podatki ostanejo shranjeni — izberite paket za nadaljevanje uporabe.'
    else if (left !== null && left <= 3) text = `Do konca preizkusa imate še ${left} ${days(left)}. Izberite paket in nadaljujte z uporabo Fenestia.`
    else if (left !== null && left <= 7) text = `Vaš brezplačni preizkus se izteče čez ${left} ${days(left)}.`
  } else if (v.tone === 'red') text = 'Naročnina je potekla. Podatki ostanejo shranjeni — novih ponudb in objave konfiguratorja ni do aktivacije paketa.'
  else if (sub.status === 'past_due') text = 'Plačilo naročnine je zapadlo. Aplikacija deluje naprej, prosimo pa, da poravnate predračun.'
  if (!text) return null
  const red = v.tone === 'red'
  return (
    <div className={cn('shrink-0 flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1.5 px-4 py-2 border-b',
      red ? 'bg-[#fde8e7] border-[#f6c9c5] text-[#b42318]' : 'bg-[#fef3cd] border-[#f0dfa0] text-[#8a6100]')}>
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span className="text-sm font-medium min-w-0 flex-1">{sub.request ? `${text} ${v.pending}` : text}</span>
      {isAdmin && !sub.request && <button type="button" onClick={openPlanPicker}
        className="shrink-0 h-7 px-3 rounded-full bg-[#101112] text-white text-xs font-semibold hover:bg-[#2c2d30] transition-colors">{v.cta}</button>}
    </div>
  )
}

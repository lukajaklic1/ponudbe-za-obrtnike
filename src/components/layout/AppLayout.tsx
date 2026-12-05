import { useState, useEffect, createContext, useContext } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { useCompany } from '../../hooks/useCompany'
import { onboardingOf, needsCfgSetup } from '../../pages/OnboardingPage'
import Sidebar from './Sidebar'
import AppLogo from '../ui/AppLogo'

interface SidebarContextValue {
  collapsed: boolean
  toggle: () => void
}
const SidebarContext = createContext<SidebarContextValue>({ collapsed: false, toggle: () => {} })
export const useSidebarCollapse = () => useContext(SidebarContext)

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, isPasswordRecovery } = useAuth()
  const { company, loading: companyLoading } = useCompany()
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

  if (isSuperAdmin) return <Navigate to="/super-admin" replace />

  // a new company first goes through the guided set-up
  if (!company || onboardingOf(company)?.done === false) return <Navigate to="/onboarding" replace />
  // the first time, the configurator is set up step by step; afterwards its pages show everything at once
  if (needsCfgSetup(company) && ['/windows', '/configurator'].some(p => pathname === p || pathname.startsWith(p + '/'))) return <Navigate to="/setup/configurator" replace />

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
          <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-200 shrink-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg text-gray-500 hover:bg-[#f4f4f5] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <AppLogo size="sm" />
          </header>

          <main className="flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    </SidebarContext.Provider>
  )
}

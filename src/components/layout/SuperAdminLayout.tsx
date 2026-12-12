import { useState, useEffect } from 'react'
import { NavLink, Navigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, Building2, Users, Receipt, Inbox, AlertTriangle, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import AppLogo from '../ui/AppLogo'
import CompanyPicker from './CompanyPicker'

const NAV = [
  { to: '/super-admin', icon: LayoutDashboard, label: 'Nadzorna plošča', end: true },
  { to: '/super-admin/companies', icon: Building2, label: 'Podjetja' },
  { to: '/super-admin/users', icon: Users, label: 'Uporabniki' },
  { to: '/super-admin/requests', icon: Inbox, label: 'Prošnje za paket' },
  { to: '/super-admin/billing', icon: Receipt, label: 'Računi' },
  { to: '/super-admin/errors', icon: AlertTriangle, label: 'Napake' },
]

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, signOut } = useAuth()
  // on a phone the menu slides over the page instead of taking a quarter of it
  const [open, setOpen] = useState(false)
  const path = useLocation().pathname
  useEffect(() => { setOpen(false) }, [path])
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null)

  useEffect(() => {
    if (session) {
      supabase.rpc('is_super_admin').then(({ data }) => setIsSuperAdmin(!!data))
    } else {
      setIsSuperAdmin(null)
    }
  }, [session])

  if (loading || (session && isSuperAdmin === null)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
      </div>
    )
  }

  if (!session) return <Navigate to="/login" replace />
  if (!isSuperAdmin) return <Navigate to="/dashboard" replace />

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {open && <div className="lg:hidden fixed inset-0 z-40 bg-black/30" onClick={() => setOpen(false)} />}
      <aside className={`w-56 shrink-0 flex flex-col bg-white border-r border-gray-200 fixed inset-y-0 left-0 z-50 lg:static lg:z-auto transform transition-transform duration-200 ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="px-5 py-5 border-b border-gray-200 flex items-start justify-between gap-2">
          <div>
            <AppLogo size="sm" />
            <span className="mt-2 inline-flex px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap bg-[#e5eeff] text-[#215bcf]">
              Super Admin
            </span>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Zapri meni"
            className="lg:hidden p-1.5 -mr-1.5 text-gray-400 hover:text-gray-900 rounded-lg transition-colors"><X className="w-4 h-4" /></button>
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5">
          {NAV.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#f1f1f1] text-gray-900'
                    : 'text-gray-600 hover:bg-[#f6f6f6] hover:text-gray-900'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}

          <div className="mt-3"><CompanyPicker /></div>
        </nav>

        <div className="px-3 py-4 border-t border-gray-200">
          <button
            onClick={signOut}
            className="flex items-center gap-2.5 px-3 py-2 w-full rounded-lg text-sm font-medium text-gray-500 hover:bg-[#f4f4f5] hover:text-gray-900 transition-colors"
          >
            <LogOut size={16} />
            Odjava
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-200 shrink-0">
          <button type="button" onClick={() => setOpen(true)} aria-label="Meni"
            className="p-2 -ml-2 rounded-lg text-gray-500 hover:bg-[#f4f4f5] transition-colors"><Menu className="w-5 h-5" /></button>
          <AppLogo size="sm" />
        </header>
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { QUOTES_CHANGED, NEW_ENQUIRY_STATUSES, markEnquiriesSeen } from '../../lib/newEnquiry'
import {
  LayoutDashboard, House, ChartColumn, FileText, Users, UserCog, Settings, LogOut, X, Grid2x2, Globe, Building2, PanelLeft, ChevronDown,
  Receipt, Inbox, UserPlus, CreditCard, ChevronsUpDown,
} from 'lucide-react'
import { useSidebarCollapse } from './AppLayout'
import { useAuth } from '../../hooks/useAuth'
import { useCompany } from '../../hooks/useCompany'
import { useLanguage } from '../../hooks/useLanguage'
import { LANGUAGES, type Language } from '../../i18n/translations'
import { cn } from '../../lib/cn'
import AppLogo from '../ui/AppLogo'
import { Avatar } from '../ui/PersonBadge'
import { needsCfgSetup, cfgPublished } from '../../pages/OnboardingPage'
import { GREY } from '../ui/QuoteStatusBadge'

/** the same blue as the enquiry counter below it */
const LIVE_BLUE = { backgroundColor: '#e5eeff', color: '#215bcf' }
import { leaveCompany } from '../../lib/adminView'
import CompanyPicker from './CompanyPicker'
import { useSubscription, viewOf, planName, days, toneInk, openPlanPicker } from '../../lib/subscription'


/** the super admin's own pages, kept above the company's while they look into one */
const SA_NAV = [
  { to: '/super-admin', icon: LayoutDashboard, label: 'Nadzorna plošča' },
  { to: '/super-admin/companies', icon: Building2, label: 'Podjetja' },
  { to: '/super-admin/users', icon: Users, label: 'Uporabniki' },
  { to: '/super-admin/requests', icon: Inbox, label: 'Prošnje za paket' },
  { to: '/super-admin/billing', icon: Receipt, label: 'Računi' },
]

type NavKey = 'home' | 'dashboard' | 'windows' | 'configurator' | 'quotes' | 'customers'
type PermModule = 'quotes' | 'customers' | 'price_list' | 'publish' | 'dashboard'
interface NavItem { to: string; icon: typeof LayoutDashboard; key: NavKey; mod?: PermModule }

// Top-level items, then named sections (Attio-style small labels, collapsible)
const TOP: NavItem[] = [
  { to: '/home', icon: House, key: 'home' },
]
// Poročila come after the work the user does every day
const AFTER: NavItem[] = [
  { to: '/dashboard', icon: ChartColumn, key: 'dashboard', mod: 'dashboard' },
]
const SECTIONS: { id: 'sales'; items: NavItem[] }[] = [
  { id: 'sales', items: [
    { to: '/quotes',     icon: FileText, key: 'quotes',    mod: 'quotes' },
    { to: '/customers',  icon: Users,    key: 'customers', mod: 'customers' },
    { to: '/configurator', icon: Grid2x2,      key: 'windows',  mod: 'price_list' },
    { to: '/publish',  icon: Globe,          key: 'configurator', mod: 'publish' },
  ] },
]

const COLLAPSED_KEY = 'obrtdesk-sidebar-collapsed'
function readCollapsed(): string[] {
  try { return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]') } catch { return [] }
}

interface SidebarProps {
  onClose?: () => void
  /** the hidden sidebar: a slim rail with icons only (the name shows on hover) */
  rail?: boolean
}

export default function Sidebar({ onClose, rail = false }: SidebarProps) {
  const { toggle } = useSidebarCollapse()
  const { signOut } = useAuth()
  const { company, profile, hasPerm, readOnly, adminView } = useCompany()
  const { sub } = useSubscription(adminView ? company?.id : null, !rail)
  const { lang, setLang, t } = useLanguage()
  // the line under the name: what the company is on, in a word or two
  const plan = (() => {
    if (!sub) return null
    const en = lang === 'en'
    const v = viewOf(sub)
    const left = sub.days_left ?? 0
    const free = en ? 'Free trial' : 'Brezplačno'
    if (v.tone === 'red') return { label: en ? 'Expired' : 'Poteklo', color: '#b42318', upgrade: true }
    if (sub.request) return { label: `${v.trial ? free : planName(sub.plan)} · ${en ? 'plan pending' : 'paket v obdelavi'}`, color: '#1d4fb8', upgrade: false }
    if (v.trial) return left <= 7
      ? { label: en ? `${free} · ${left} days left` : `${free} · še ${left} ${days(left)}`, color: toneInk[v.tone], upgrade: true }
      : { label: free, color: '#6b6b6b', upgrade: true }
    // a paid plan: its name; the top plan has nothing to upgrade to
    return { label: planName(sub.plan), color: '#6b6b6b', upgrade: sub.plan !== 'enterprise' }
  })()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState<string[]>(readCollapsed)
  const location = useLocation()
  // new enquiries from the online configurator that nobody has opened yet
  const [newQuotes, setNewQuotes] = useState(0)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const on = () => setTick(x => x + 1)
    // a customer sends an enquiry in their own browser, so nothing here changes: ask again whenever the user
    // comes back to this window or this tab, otherwise the number only appears after moving to another page
    const onFocus = () => { if (document.visibilityState === 'visible') on() }
    window.addEventListener(QUOTES_CHANGED, on)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener(QUOTES_CHANGED, on)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])
  useEffect(() => {
    if (!company?.id) return
    supabase.from('quotes').select('id', { count: 'exact', head: true }).eq('company_id', company.id).eq('source', 'configurator').in('status', NEW_ENQUIRY_STATUSES).is('viewed_at', null)
      .then(({ count, error }) => { if (error) console.warn('[sidebar] new enquiries could not be counted:', error.message); setNewQuotes(count ?? 0) })
  }, [company?.id, location.pathname, tick])

  function toggleSection(id: string) {
    setCollapsed(c => {
      const next = c.includes(id) ? c.filter(x => x !== id) : [...c, id]
      try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }

  const visible = (item: NavItem) => !item.mod || hasPerm(item.mod, 'view')
  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }
  function handleNavClick() {
    onClose?.()
  }
  const setupLabel = lang === 'sl' ? 'Konfigurator še ni nastavljen' : 'The configurator is not set up yet'
  const newLabel = lang === 'sl' ? `Nova povpraševanja iz spletnega konfiguratorja: ${newQuotes} · klikni številko, da jih označiš kot videne` : `New enquiries from the online configurator: ${newQuotes} · click the number to mark them as seen`
  // clicking the number itself clears it without opening anything (the link underneath must not fire)
  const clearNew = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault(); e.stopPropagation()
    if (readOnly) return
    if (company?.id) { setNewQuotes(0); markEnquiriesSeen(supabase, company.id) }
  }
  // Objava shows at a glance whether customers can open the configurator
  const live = cfgPublished(company)
  const liveLabel = lang === 'sl' ? (live ? 'Konfigurator je objavljen' : 'Konfigurator ni objavljen') : (live ? 'The configurator is published' : 'The configurator is not published')
  const linkTo = (to: string, Icon: typeof LayoutDashboard, label: string, count = 0, countTitle = '', fresh = 0, status = false) => (
    <NavLink
      key={to}
      to={to}
      onClick={handleNavClick}
      title={rail ? [label, fresh ? setupLabel : '', count ? countTitle : '', status ? liveLabel : ''].filter(Boolean).join(' · ') : undefined}
      aria-label={label}
      className={({ isActive }) => cn(
        'group flex items-center rounded-lg mb-0.5 text-sm font-medium transition-colors',
        rail ? 'relative justify-center w-10 h-9 mx-auto' : 'gap-2.5 px-3 py-1.5',
        isActive ? 'nav-active bg-[#f1f1f1] text-gray-900' : 'text-gray-900 hover:bg-[#f6f6f6]',
      )}
    >
      <Icon className="w-4 h-4 shrink-0 text-gray-500" />
      {!rail && label}
      {rail && status && <span aria-label={liveLabel} className={cn('absolute top-1 right-1.5 w-2 h-2 rounded-full ring-2 ring-[#fbfbfb]', live ? 'bg-[#266df0]' : 'bg-gray-300')} />}
      {rail && fresh > 0 && <span aria-label={setupLabel} className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-[#266df0] ring-2 ring-[#fbfbfb]" />}
      {rail
        ? count > 0 && <span role="button" tabIndex={0} onClick={clearNew} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') clearNew(e) }}
            className={cn('absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-semibold flex items-center justify-center tabular-nums cursor-pointer', 'bg-blue-600 text-white')}>{count}</span>
        : <span className="ml-auto flex items-center gap-1.5">
            {status && <span title={liveLabel} aria-label={liveLabel} className="inline-flex items-center px-[7px] py-[3px] rounded-lg text-xs font-semibold whitespace-nowrap" style={live ? LIVE_BLUE : GREY}>
              {lang === 'sl' ? (live ? 'Objavljen' : 'Skrit') : (live ? 'Live' : 'Hidden')}
            </span>}
            {fresh > 0 && <span title={setupLabel} aria-label={setupLabel} className="w-2 h-2 rounded-full bg-[#266df0]" />}
            {count > 0 && <span title={countTitle} role="button" tabIndex={0} onClick={clearNew} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') clearNew(e) }}
              className="inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-md bg-[#e5eeff] text-[#215bcf] text-xs font-medium tabular-nums cursor-pointer hover:bg-[#d7e4ff]">{count}</span>}
          </span>}
    </NavLink>
  )
  // the number next to Ponudbe = new enquiries not seen yet (opening the tab sets it back to zero)
  const cfgTodo = needsCfgSetup(company)
  const navLink = ({ to, icon, key }: NavItem) => linkTo(to, icon, t.nav[key], key === 'quotes' ? newQuotes : 0, newLabel, key === 'windows' && cfgTodo ? 1 : 0, key === 'configurator' && !cfgTodo)

  if (rail) return (
    <aside className="w-14 bg-[#fbfbfb] border-r border-gray-200 flex flex-col h-screen shrink-0">
      <div className="h-14 border-b border-gray-200 flex items-center justify-center shrink-0">
        <button onClick={toggle} title={lang === 'sl' ? 'Prikaži meni' : 'Show menu'} aria-label={lang === 'sl' ? 'Prikaži meni' : 'Show menu'}
          className="p-2 rounded-lg text-[#101112] hover:bg-[#eeeff1] transition-colors">
          <PanelLeft className="w-[18px] h-[18px]" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto py-3">
        {TOP.filter(visible).map(navLink)}
        {SECTIONS.map(sec => {
          const items = sec.items.filter(visible)
          if (!items.length) return null
          return <div key={sec.id} className="mt-3 pt-3 border-t border-gray-200 mx-2">{items.map(navLink)}</div>
        })}
        {AFTER.filter(visible).length > 0 && <div className="mt-4">{AFTER.filter(visible).map(navLink)}</div>}
      </nav>
      <div className="border-t border-gray-200 py-3 flex flex-col items-center gap-1">
        {profile?.is_admin && linkTo('/users', UserCog, t.nav.users)}
        {profile?.is_admin && linkTo('/settings', Settings, t.nav.settings)}
        <div className="mt-1" title={[profile ? `${profile.first_name} ${profile.last_name}` : '', ''].filter(Boolean).join(' · ')}>
          <Avatar tone="brand" name={profile ? `${profile.first_name} ${profile.last_name}` : '?'} size={28} />
        </div>
        <button onClick={handleSignOut} className="p-2 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-[#eeeff1] transition-colors" title={t.nav.signOut} aria-label={t.nav.signOut}>
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  )

  return (
    <aside className="w-72 bg-gray-50 border-r border-gray-200 flex flex-col h-screen shrink-0">
      {/* App logo — same height as PageHeader (h-[57px]) */}
      <div className="h-[57px] px-4 border-b border-gray-200 flex items-center justify-between shrink-0">
        <AppLogo size="sm" />
        <div className="flex items-center gap-1">
          <button onClick={toggle} className="hidden lg:flex p-1.5 text-gray-400 hover:text-gray-700 hover:bg-[#f4f4f5] rounded-md transition-colors" title="Hide sidebar">
            <PanelLeft className="w-[18px] h-[18px]" />
          </button>
          {onClose && (
            <button onClick={onClose} className="lg:hidden p-1.5 text-gray-500 hover:text-gray-900 hover:bg-[#f4f4f5] rounded-lg transition-colors shrink-0">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* A super admin keeps their own pages above, and picks whose app they are looking at */}
      {adminView && (
        <>
          <nav className="px-2 pt-2 flex flex-col gap-0.5">
            {SA_NAV.map(({ to, icon: Icon, label }) => (
              <button key={to} type="button" onClick={() => leaveCompany(to)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-[#f1f1f1] hover:text-gray-900 transition-colors text-left">
                <Icon size={16} />{label}
              </button>
            ))}
          </nav>
          <div className="px-2 pt-3">
            <CompanyPicker currentId={company?.id} currentName={company?.name} ownId={profile?.company_id} />
          </div>
        </>
      )}

      {/* Company pill: in a view from the admin panel the picker above already names the company */}
      {company && !adminView && (
        <div className="px-3 pt-3 pb-1">
          <div className="flex items-center gap-2 px-2.5 py-1 bg-white rounded-md border border-gray-200">
            <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
            <p className="text-sm font-medium text-gray-900 truncate">{company.name}</p>
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-2 px-2">
        {TOP.filter(visible).map(navLink)}

        {SECTIONS.map(sec => {
          const items = sec.items.filter(visible)
          if (!items.length) return null
          const open = !collapsed.includes(sec.id)
          return (
            <div key={sec.id} className="mt-4">
              <button type="button" onClick={() => toggleSection(sec.id)}
                className="flex items-center gap-1 w-full px-2 py-1 mb-0.5 text-xs font-medium text-gray-500 hover:text-gray-700 rounded-md">
                <ChevronDown className={cn('w-3 h-3 transition-transform', !open && '-rotate-90')} />
                {t.nav.sections[sec.id]}
              </button>
              {open && items.map(navLink)}
            </div>
          )
        })}
        {AFTER.filter(visible).length > 0 && <div className="mt-4">{AFTER.filter(visible).map(navLink)}</div>}
      </nav>

      {/* Bottom: inviting people stays in sight for admins; the rest sits in the menu behind the name */}
      {profile?.is_admin && !readOnly && (
        <div className="px-2 pb-2">
          <button type="button" onClick={() => { navigate('/users?invite=1'); onClose?.() }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-900 hover:bg-[#f6f6f6] transition-colors">
            <UserPlus className="w-4 h-4 shrink-0 text-gray-500" />{lang === 'sl' ? 'Povabite člane' : 'Invite members'}
          </button>
        </div>
      )}
      <div className="border-t border-gray-200 p-2">
        <UserMenu
          name={profile ? `${profile.first_name} ${profile.last_name}` : '-'}
          email={profile?.email ?? ''}
          planLabel={plan?.label ?? (profile?.is_admin ? (lang === 'en' ? 'Admin' : 'Skrbnik') : (lang === 'en' ? 'User' : 'Uporabnik'))}
          planColor={plan?.color ?? '#6b6b6b'}
          admin={!!profile?.is_admin}
          upgrade={!!plan?.upgrade && !!profile?.is_admin && !readOnly}
          lang={lang} setLang={setLang}
          labels={{ settings: t.nav.settings, users: t.nav.users, signOut: t.nav.signOut, language: t.language.label }}
          onGo={to => { navigate(to); onClose?.() }}
          onSignOut={handleSignOut}
        />
      </div>
    </aside>
  )
}

/**
 * The person at the bottom of the sidebar. A click opens a small menu above it, in plain groups:
 * where to go (settings, subscription, users), the language, and signing out.
 */
function UserMenu({ name, email, planLabel, planColor, admin, upgrade, lang, setLang, labels, onGo, onSignOut }: {
  name: string; email: string; planLabel: string; planColor: string; admin: boolean; upgrade: boolean
  lang: Language; setLang: (l: Language) => void
  labels: { settings: string; users: string; signOut: string; language: string }
  onGo: (to: string) => void; onSignOut: () => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  const sl = lang === 'sl'
  const item = 'w-full flex items-center gap-2.5 px-2.5 h-8 rounded-md text-sm text-gray-900 hover:bg-[#f6f6f6] transition-colors'
  const go = (to: string) => { setOpen(false); onGo(to) }

  return (
    <div ref={box} className="relative">
      {open && (
        <div role="menu" className="absolute bottom-full left-0 right-0 mb-1.5 z-30 rounded-xl border border-gray-200 bg-white p-1.5 shadow-[0_8px_24px_rgba(16,17,18,0.12)]">
          {email && <p className="px-2.5 pt-1 pb-1.5 text-xs text-[#6b6b6b] truncate">{email}</p>}
          {admin && <>
            <button type="button" role="menuitem" className={item} onClick={() => go('/settings')}><Settings className="w-4 h-4 text-gray-500" />{labels.settings}</button>
            <button type="button" role="menuitem" className={item} onClick={() => go('/subscription')}><CreditCard className="w-4 h-4 text-gray-500" />{sl ? 'Naročnina' : 'Subscription'}</button>
            <button type="button" role="menuitem" className={item} onClick={() => go('/users')}><UserCog className="w-4 h-4 text-gray-500" />{labels.users}</button>
            <div className="my-1.5 border-t border-gray-100" />
          </>}
          <div className="flex items-center justify-between gap-2 px-2.5 h-8">
            <span className="flex items-center gap-2.5 text-sm text-gray-900"><Globe className="w-4 h-4 text-gray-500" />{labels.language}</span>
            <span className="inline-flex p-0.5 rounded-md bg-[#f1f1f1]">
              {LANGUAGES.map(l => (
                <button key={l.code} type="button" onClick={() => setLang(l.code)} title={l.name}
                  className={cn('h-6 px-2 rounded text-xs font-semibold', lang === l.code ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.1)]' : 'text-[#5e5e5e]')}>
                  {l.short}
                </button>
              ))}
            </span>
          </div>
          <div className="my-1.5 border-t border-gray-100" />
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onSignOut() }}><LogOut className="w-4 h-4 text-gray-500" />{labels.signOut}</button>
        </div>
      )}
      <div onClick={() => setOpen(o => !o)}
        className={cn('flex items-center gap-2 pr-2 rounded-lg cursor-pointer transition-colors', open ? 'bg-[#f1f1f1]' : 'hover:bg-[#f6f6f6]')}>
        <button type="button" aria-expanded={open} aria-haspopup="menu"
          className="flex-1 min-w-0 flex items-center gap-2.5 px-2 py-2 rounded-lg text-left">
          <Avatar tone="brand" name={name} size={28} />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-gray-900 truncate">{name}</span>
            <span className="block text-xs font-medium truncate" style={{ color: planColor }}>{planLabel}</span>
          </span>
          {!upgrade && <ChevronsUpDown className="w-4 h-4 shrink-0 text-gray-400" />}
        </button>
        {upgrade && (
          <button type="button" onClick={e => { e.stopPropagation(); setOpen(false); openPlanPicker() }}
            className="shrink-0 h-7 px-3 rounded-full border border-gray-300 bg-white text-xs font-semibold text-gray-900 hover:border-gray-400 transition-colors">
            {sl ? 'Nadgradite' : 'Upgrade'}
          </button>
        )}
      </div>
    </div>
  )
}

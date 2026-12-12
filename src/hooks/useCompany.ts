import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Company, User as AppUser, UserPermission } from '../types/database'
import { useAuth } from './useAuth'
import { adminViewId } from '../lib/adminView'

type PermAction = 'view' | 'create' | 'approve' | 'pay'
type PermColumn = `can_${PermAction}`

interface CompanyState {
  company: Company | null
  profile: AppUser | null
  loading: boolean
  isAdmin: boolean
  /** a super admin is looking into a company that is not theirs: everything is read-only */
  readOnly: boolean
  /** a super admin has a company open from the panel (their own included): the way back must stay in sight */
  adminView: boolean
  hasPerm: (module: UserPermission['module'], action: PermAction) => boolean
  refetch: () => void
}

/**
 * Every screen keeps its own copy of the company, so a change saved on one of them (publishing the
 * configurator, the logo, the settings) has to reach the others at once — the sidebar reads the publish
 * state from it. A refetch is therefore broadcast: every useCompany in the window reloads the company.
 */
export const COMPANY_CHANGED = 'fenestio-company-changed'
export const notifyCompanyChanged = () => window.dispatchEvent(new Event(COMPANY_CHANGED))

export function useCompany(): CompanyState {
  const { session } = useAuth()
  const [company, setCompany] = useState<Company | null>(null)
  const [profile, setProfile] = useState<AppUser | null>(null)
  const [permissions, setPermissions] = useState<UserPermission[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [readOnly, setReadOnly] = useState(false)
  const [adminView, setAdminView] = useState(false)

  useEffect(() => {
    const on = () => setTick(t => t + 1)
    window.addEventListener(COMPANY_CHANGED, on)
    return () => window.removeEventListener(COMPANY_CHANGED, on)
  }, [])

  // rights changed by an admin reach this window at once: no refresh, no new sign-in
  const myId = session?.user.id
  useEffect(() => {
    if (!myId || typeof (supabase as { channel?: unknown }).channel !== 'function') return
    const reload = () => setTick(t => t + 1)
    const ch = supabase.channel(`rights-${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_permissions', filter: `user_id=eq.${myId}` }, reload)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users', filter: `id=eq.${myId}` }, reload)
      .subscribe()
    // and when the tab comes back to the front, in case the connection slept
    const onVisible = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVisible) }
  }, [myId])

  useEffect(() => {
    if (!session) { setLoading(false); return }

    // Only show the spinner on first load — a refetch (e.g. after saving settings) keeps the page on screen
    if (tick === 0) setLoading(true)
    supabase
      .from('users')
      .select('*')
      .eq('id', session.user.id)
      .single()
      .then(async ({ data }) => {
        const prof = data as AppUser | null
        if (prof && !prof.is_active) {
          await supabase.auth.signOut()
          setLoading(false)
          return
        }
        setProfile(prof)
        if (prof) {
          // a super admin may be looking into another company: load that one instead, for reading only
          const viewId = adminViewId()
          const viewing = !!prof.is_super_admin && !!viewId && viewId !== prof.company_id
          setReadOnly(viewing)
          // their own company is theirs to change; it is still a visit from the panel, and it says so
          setAdminView(!!prof.is_super_admin && !!viewId)
          const [{ data: compData }, { data: permData }] = await Promise.all([
            supabase.from('companies').select('*').eq('id', viewing ? viewId : prof.company_id).single(),
            supabase.from('user_permissions').select('*').eq('user_id', prof.id),
          ])
          let comp = compData as Company | null
          // a trial that has run out becomes a cancelled subscription, and its configurator comes down
          if (comp && !viewing && (comp.plan_status === 'trial' || comp.plan_status === 'past_due')
              && comp.plan_until && Date.parse(comp.plan_until) < Date.now()) {
            await supabase.rpc('expire_lapsed_subscriptions')
            const { data: again } = await supabase.from('companies').select('*').eq('id', prof.company_id).single()
            comp = (again as Company | null) ?? comp
          }
          // a company switched off is still worth looking at from the admin panel; its own people are signed out
          if (comp && !comp.is_active && !viewing) {
            // switched off while they were working: out, and the login page says what happened
            await supabase.auth.signOut()
            setLoading(false)
            window.location.replace('/login?deactivated=1')
            return
          }
          setCompany(comp)
          setPermissions((permData as UserPermission[]) ?? [])
        }
        setLoading(false)
      })
  }, [session, tick])

  const isAdmin = !!profile?.is_admin

  function hasPerm(module: UserPermission['module'], action: PermAction): boolean {
    // looking into someone else's company: every screen opens, no screen offers an action
    if (readOnly) return action === 'view'
    if (isAdmin) return true
    const perm = permissions.find(p => p.module === module)
    if (!perm) return false
    return !!perm[`can_${action}` as PermColumn]
  }

  // while looking into a company, count as its admin so every screen opens; the actions are taken away
  // one by one (readOnly below, and hasPerm above), and the database refuses a write in any case
  return { company, profile, loading, isAdmin: isAdmin || readOnly, readOnly, adminView, hasPerm, refetch: notifyCompanyChanged }
}

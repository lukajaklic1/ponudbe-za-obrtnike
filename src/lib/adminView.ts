import { supabase } from './supabase'

/**
 * A super admin may open any company and walk through the app exactly as that company sees it.
 *
 * The choice is kept in the browser, because every screen reads the company through its own useCompany();
 * entering or leaving reloads the page, so no screen is left holding the previous company's data.
 * Looking is all a super admin can do: the database gives them SELECT on other companies and nothing else
 * (see the super_admin_read policies), the interface hides every action on top of that, and every entry
 * is written to admin_audit_log before it happens.
 */
const KEY = 'fenestio-admin-view'

export const adminViewId = (): string | null => {
  try { return localStorage.getItem(KEY) } catch { return null }
}

export async function enterCompany(id: string, to = '/home') {
  // the log is written first: an entry that was not recorded must not happen
  await supabase.rpc('admin_log', { p_action: 'enter_company', p_company: id, p_detail: null })
  try { localStorage.setItem(KEY, id) } catch { /* ignore */ }
  window.location.assign(to)
}

export function leaveCompany(to = '/super-admin/companies') {
  const id = adminViewId()
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  if (id) supabase.rpc('admin_log', { p_action: 'leave_company', p_company: id, p_detail: null })
  window.location.assign(to)
}

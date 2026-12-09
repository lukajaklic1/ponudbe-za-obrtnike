/**
 * What the configurator leaves behind, by the mode it runs in: an enquiry to be confirmed ('enquiry'),
 * a quote the customer downloaded straight away ('downloaded'), or a draft from an older version.
 * All three are new work from the web, so all three are counted until someone opens them.
 */
export const NEW_ENQUIRY_STATUSES = ['enquiry', 'draft', 'downloaded']

// An enquiry from the online configurator counts as new until someone opens it in the app.
export const isNewEnquiry = (q: { source?: string | null; viewed_at?: string | null; status?: string }) =>
  q.source === 'configurator' && !q.viewed_at && NEW_ENQUIRY_STATUSES.includes(q.status ?? '')
/** the menu's counters listen to this, so they update right after a quote changes */
export const QUOTES_CHANGED = 'fenestio-quotes-changed'
export const notifyQuotesChanged = () => window.dispatchEvent(new Event(QUOTES_CHANGED))

/**
 * Mark enquiries as seen. With `ids` only those (the ones that were really on screen), otherwise every
 * unseen enquiry of the company. `viewed_at` is what the counter in the menu counts, so this empties it.
 */
export async function markEnquiriesSeen(supabase: { from: (t: string) => any }, companyId: string, ids?: string[]) {
  if (ids && !ids.length) return
  let q = supabase.from('quotes').update({ viewed_at: new Date().toISOString() })
    .eq('company_id', companyId).eq('source', 'configurator').is('viewed_at', null).in('status', NEW_ENQUIRY_STATUSES)
  if (ids) q = q.in('id', ids)
  const { error } = await q
  if (error) console.warn('[enquiries] could not be marked as seen:', error.message)
  notifyQuotesChanged()
}

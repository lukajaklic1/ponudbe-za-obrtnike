/**
 * The sections a person can be given, and the three levels of each. Admins and the owner have all of
 * them; the database checks the same rights (has_perm), the screen only follows.
 */
import type { PermModule, UserPermission } from '../types/database'

export type Level = 'none' | 'view' | 'edit'
export type Levels = Record<PermModule, Level>

export const SECTIONS: { key: PermModule; label: string; hint: string }[] = [
  { key: 'quotes', label: 'Ponudbe', hint: 'Povpraševanja in ponudbe strankam' },
  { key: 'customers', label: 'Stranke', hint: 'Seznam strank in njihovi podatki' },
  { key: 'price_list', label: 'Konfigurator', hint: 'Cenik oken, sistemi in kalkulacije' },
  { key: 'publish', label: 'Objava', hint: 'Spletni konfigurator za vaše stranke' },
  { key: 'dashboard', label: 'Poročila', hint: 'Analitika prodaje in prihodkov' },
]
export const LEVELS: { key: Level; label: string }[] = [
  { key: 'none', label: 'Brez dostopa' },
  { key: 'view', label: 'Ogled' },
  { key: 'edit', label: 'Urejanje' },
]

/** a new colleague: works on quotes and customers, sees the price list, nothing else */
export const DEFAULT_LEVELS: Levels = { quotes: 'edit', customers: 'edit', price_list: 'view', publish: 'none', dashboard: 'none' }

export function levelsOf(rows: Pick<UserPermission, 'module' | 'can_view' | 'can_create'>[]): Levels {
  const out = { quotes: 'none', customers: 'none', price_list: 'none', publish: 'none', dashboard: 'none' } as Levels
  for (const r of rows) if (r.module in out) out[r.module] = r.can_create ? 'edit' : r.can_view ? 'view' : 'none'
  return out
}
/** the shape an invitation carries until it is accepted */
export const invitePermissions = (l: Levels) =>
  SECTIONS.map(s => ({ module: s.key, can_view: l[s.key] !== 'none', can_create: l[s.key] === 'edit', can_approve: false, can_pay: false }))

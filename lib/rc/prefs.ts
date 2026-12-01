// Role preferences: what a performer wants to see under "My roles" on Find.
// Stored on profiles.role_prefs; playing age and gender come from the profile itself.
import { supabase } from '@/lib/supabase'
import { ROLE_TYPES } from './jobFilters'
import type { Job } from './jobs'

export type RolePrefs = {
  types: string[]      // production types (Theatre, Film, Commercial…); empty = any
  roleTypes: string[]  // ROLE_TYPES values; empty = any
  places: string[]     // towns / regions; empty = anywhere. "Tour" also matches touring roles
  paidOnly: boolean
}
export const NO_PREFS: RolePrefs = { types: [], roleTypes: [], places: [], paidOnly: false }

export type PrefsProfile = { role_prefs: Partial<RolePrefs> | null; minimum_age: number | null; maximum_age: number | null; gender_id: number | null; height: string | null; location: string | null }
export const PREFS_COLS = 'role_prefs, minimum_age, maximum_age, gender_id, height, location'

export const prefsOf = (p: Pick<PrefsProfile, 'role_prefs'> | null | undefined): RolePrefs => ({ ...NO_PREFS, ...(p?.role_prefs || {}) })
export const hasPrefs = (p: RolePrefs) => p.types.length + p.roleTypes.length + p.places.length > 0 || p.paidOnly

export async function loadPrefsProfile(uid: string) {
  const { data } = await supabase.from('profiles').select(PREFS_COLS).eq('id', uid).maybeSingle()
  return data as PrefsProfile | null
}
export async function savePrefs(uid: string, prefs: RolePrefs) {
  return supabase.from('profiles').update({ role_prefs: prefs }).eq('id', uid)
}

// Job "Women"/"Men"/"Non-binary" vs the profile's gender (ids as in GENDER_NAMES)
const GENDER_GROUP: Record<string, number[]> = { women: [7, 3], men: [6, 4], 'non-binary': [2, 5] }

function ageRange(j: Job) {
  const m = (j.age_range || '').match(/(\d+)\D+(\d+)/)
  return m ? [Number(m[1]), Number(m[2])] as const : null
}

// Does this role fit the performer's preferences and profile? Missing information never rules a role out.
export function matchesPrefs(j: Job, prefs: RolePrefs, p: PrefsProfile | null) {
  const type = (j.production_types?.name || '').toLowerCase()
  if (prefs.types.length && !prefs.types.some(t => t.toLowerCase() === type)) return false
  if (prefs.roleTypes.length) {
    const text = [j.project_role, j.job_title, j.short_summary].filter(Boolean).join(' ')
    if (!ROLE_TYPES.some(r => prefs.roleTypes.includes(r.value) && r.re.test(text))) return false
  }
  if (prefs.places.length) {
    const loc = (j.location || '').toLowerCase()
    const touring = /tour|uk[- ]wide|nationwide|remote|self[- ]tape/.test(loc)
    if (loc && !touring && !prefs.places.some(pl => loc.includes(pl.toLowerCase()))) return false
  }
  if (prefs.paidOnly && (j.is_paid === false || (j.pay_amount == null && !j.salary))) return false
  const ages = ageRange(j)
  if (ages && p?.minimum_age != null && p.maximum_age != null && (p.maximum_age < ages[0] || p.minimum_age > ages[1])) return false
  const g = GENDER_GROUP[(j.gender_requirement || '').toLowerCase()]
  if (g && p?.gender_id != null && !g.includes(p.gender_id)) return false
  return true
}

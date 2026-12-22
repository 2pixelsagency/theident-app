// Server-only: uses the service role key. Never import this from a client component.
import { NextRequest } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Shared by the account export and delete routes: who is asking, and a service-role client (server only).
export async function accountFromRequest(req: NextRequest): Promise<{ uid: string; email: string | null; admin: SupabaseClient } | null> {
  const jwt = (req.headers.get('authorization') || '').replace('Bearer ', '').trim()
  if (!jwt) return null
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const { data: { user } } = await anon.auth.getUser(jwt)
  if (!user) return null
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  return { uid: user.id, email: user.email ?? null, admin }
}

// Every bucket where members upload into a folder named after their id
export const MEMBER_BUCKETS = ['headshots', 'reels', 'gallery', 'cvs', 'applications'] as const

// Tables holding a member's own rows (by profile_id). Left out on purpose: secrets and tokens
// (push keys, calendar-feed tokens, email codes) and staff-only records.
export const MEMBER_TABLES = [
  'applications', 'blocks', 'boost_payments', 'calendar_events', 'cast_chat_members', 'cast_chat_rsvps', 'cast_chat_votes',
  'community_members', 'community_post_likes', 'credits', 'cv_imports', 'daily_activity', 'digs_enquiries', 'dismissed_cards',
  'event_rsvps', 'expenses', 'faqs', 'gallery_images', 'goal_logs', 'goals', 'invoices', 'job_claims', 'notes', 'notifications',
  'payments', 'profile_access', 'profile_agents', 'profile_brands', 'profile_skills', 'profile_training', 'reels', 'removed_jobs',
  'saved_jobs', 'testimonials', 'todos', 'verification_checks',
] as const

// All files under a member's folder (one level of sub-folders deep, which is all the app creates)
export async function memberFiles(admin: SupabaseClient, uid: string) {
  const out: { bucket: string; path: string }[] = []
  for (const bucket of MEMBER_BUCKETS) {
    const walk = async (dir: string, depth: number) => {
      const { data } = await admin.storage.from(bucket).list(dir, { limit: 1000 })
      for (const f of data || []) {
        const path = dir + '/' + f.name
        if (f.id) out.push({ bucket, path })
        else if (depth < 2) await walk(path, depth + 1)
      }
    }
    await walk(uid, 0)
  }
  return out
}

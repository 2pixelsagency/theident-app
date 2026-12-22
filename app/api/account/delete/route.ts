import { NextRequest, NextResponse } from 'next/server'
import { accountFromRequest, memberFiles } from '@/lib/server/account'

export const runtime = 'nodejs'

// Delete my account (App Store 5.1.1(v), UK GDPR erasure): cancel any membership, remove uploaded files,
// then delete the login — the database cascades every row that belongs to the member.
export async function POST(req: NextRequest) {
  const me = await accountFromRequest(req)
  if (!me) return NextResponse.json({ error: 'not signed in' }, { status: 401 })
  const { admin, uid } = me
  let body: { confirm?: string } = {}
  try { body = await req.json() } catch { /* */ }
  if (body.confirm !== 'DELETE') return NextResponse.json({ error: 'confirm' }, { status: 400 })

  // 1. Stop billing straight away
  const { data: p } = await admin.from('profiles').select('stripe_subscription_id').eq('id', uid).maybeSingle()
  if (p?.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
    const r = await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(p.stripe_subscription_id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY } })
    const j = await r.json().catch(() => ({}))
    // Already gone (or made under other keys) is fine; anything else, stop before deleting so they aren't charged with no account
    if (!r.ok && j?.error?.code !== 'resource_missing') return NextResponse.json({ error: 'billing', message: 'Couldn’t cancel your membership — try again, or cancel it in Settings → Membership first.' }, { status: 502 })
  }

  // 2. Uploaded files (headshots, reels, CVs, gallery, self-tapes)
  const files = await memberFiles(admin, uid)
  for (const bucket of new Set(files.map(f => f.bucket))) {
    const paths = files.filter(f => f.bucket === bucket).map(f => f.path)
    for (let i = 0; i < paths.length; i += 100) await admin.storage.from(bucket).remove(paths.slice(i, i + 100))
  }

  // 3. Rows that point at the member without cascading: their posted roles go (with applicants), staff records keep the history
  await admin.from('jobs').delete().eq('created_by', uid)
  await Promise.all([
    admin.from('reports').update({ resolved_by: null }).eq('resolved_by', uid),
    admin.from('moderation_flags').update({ resolved_by: null }).eq('resolved_by', uid),
  ])

  // 4. The login itself; profiles and everything keyed to it cascade
  const { error } = await admin.auth.admin.deleteUser(uid)
  if (error) return NextResponse.json({ error: 'delete', message: 'Couldn’t delete your account. Please try again or contact support.' }, { status: 500 })
  return NextResponse.json({ deleted: true })
}

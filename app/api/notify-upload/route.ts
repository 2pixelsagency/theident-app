import { NextRequest, NextResponse } from 'next/server'
import { accountFromRequest } from '@/lib/server/account'

export const runtime = 'nodejs'

// "Your upload finished" note in the member's own notifications (and so a push to their phone).
// Notifications are server-written only, so the app asks here; it can only ever notify the signed-in member.
export async function POST(req: NextRequest) {
  const acct = await accountFromRequest(req)
  if (!acct) return NextResponse.json({ error: 'no auth' }, { status: 401 })
  let b: { title?: unknown; body?: unknown; url?: unknown; read?: unknown }
  try { b = await req.json() } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }) }
  const title = String(b.title || '').slice(0, 80), body = String(b.body || '').slice(0, 200)
  const url = typeof b.url === 'string' && b.url.startsWith('/') && !b.url.startsWith('//') ? b.url.slice(0, 200) : '/me'
  if (!title) return NextResponse.json({ error: 'title' }, { status: 400 })
  const { error } = await acct.admin.from('notifications').insert({ profile_id: acct.uid, type: 'upload', title, body, data: { url }, read: b.read === true })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

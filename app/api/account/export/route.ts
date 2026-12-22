import { NextRequest, NextResponse } from 'next/server'
import { MEMBER_TABLES, accountFromRequest, memberFiles } from '@/lib/server/account'

export const runtime = 'nodejs'

// "Download my data": everything we hold about the signed-in member, as one JSON file (UK GDPR right of access/portability)
export async function POST(req: NextRequest) {
  const me = await accountFromRequest(req)
  if (!me) return NextResponse.json({ error: 'not signed in' }, { status: 401 })
  const { admin, uid } = me

  const { data: profile } = await admin.from('profiles').select('*').eq('id', uid).maybeSingle()
  // Payment and system identifiers aren't personal data the member needs, and shouldn't travel in a download
  if (profile) for (const k of ['stripe_customer_id', 'stripe_subscription_id']) delete (profile as Record<string, unknown>)[k]

  const tables: Record<string, unknown[]> = {}
  await Promise.all(MEMBER_TABLES.map(async t => {
    const { data } = await admin.from(t).select('*').eq('profile_id', uid).limit(5000)
    if (data?.length) tables[t] = data
  }))
  const [jobs, sent, convos, chats] = await Promise.all([
    admin.from('jobs').select('*').eq('created_by', uid),
    admin.from('messages').select('*').eq('sender_id', uid).limit(5000),
    admin.from('conversations').select('*').or(`user_a.eq.${uid},user_b.eq.${uid}`),
    admin.from('cast_chat_messages').select('*').eq('sender_id', uid).limit(5000),
  ])
  if (jobs.data?.length) tables.jobs_posted = jobs.data
  if (sent.data?.length) tables.messages_sent = sent.data
  if (convos.data?.length) tables.conversations = convos.data
  if (chats.data?.length) tables.cast_chat_messages_sent = chats.data

  const files = (await memberFiles(admin, uid)).map(f => f.bucket + '/' + f.path)

  const body = JSON.stringify({ exported_at: new Date().toISOString(), account: { id: uid, email: me.email }, profile, ...tables, files }, null, 2)
  return new NextResponse(body, {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="the-ident-my-data.json"', 'Cache-Control': 'no-store' },
  })
}

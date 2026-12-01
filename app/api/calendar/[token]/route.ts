import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// A private iCal feed (the token in the URL is the secret). Phone calendars, Google, Outlook and agency
// software that can subscribe to a calendar link poll this. Performers and casting get their own diary
// and castings; agents get every client on their list, with the client's name on each entry.

type Cal = { id: string; profile_id: string; title: string; description: string | null; start_date: string; end_date: string | null; start_time: string | null; end_time: string | null; location: string | null }
type Job = { project_role: string | null; project_in: string | null; job_title: string | null; production_company: string | null; location: string | null; start_date: string | null; end_date: string | null } | null
type App = { id: string; profile_id: string; status: string; outcome: string | null; due_at: string | null; held_from: string | null; held_to: string | null; recall_kind: string | null; jobs: Job }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
const day = (d: string) => d.replace(/-/g, '')
const nextDay = (d: string) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10).replace(/-/g, '') }
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const title = (j: Job) => [j?.project_in || j?.production_company, j?.project_role || j?.job_title].filter(Boolean).join(' — ') || 'Casting'
// Lines over 75 octets are folded (RFC 5545)
const fold = (line: string) => line.length <= 74 ? line : line.match(/.{1,73}/g)!.join('\r\n ')

function event(uid: string, summary: string, when: { date: string; end?: string | null } | { at: string; minutes: number } | { local: string; minutes: number }, extra: { location?: string | null; description?: string | null; url?: string }) {
  const lines = ['BEGIN:VEVENT', 'UID:' + uid + '@theident.me', 'DTSTAMP:' + stamp(new Date().toISOString()), 'SUMMARY:' + esc(summary)]
  if ('date' in when) lines.push('DTSTART;VALUE=DATE:' + day(when.date), 'DTEND;VALUE=DATE:' + nextDay(when.end || when.date))
  else if ('local' in when) {
    // Diary times are UK wall-clock times: sent as floating times so they aren't shifted by a time zone
    const start = new Date(when.local + ':00Z'), end = new Date(start.getTime() + when.minutes * 60_000)
    const f = (d: Date) => d.toISOString().slice(0, 19).replace(/[-:]/g, '')
    lines.push('DTSTART:' + f(start), 'DTEND:' + f(end))
  } else lines.push('DTSTART:' + stamp(when.at), 'DTEND:' + stamp(new Date(new Date(when.at).getTime() + when.minutes * 60_000).toISOString()))
  if (extra.location) lines.push('LOCATION:' + esc(extra.location))
  if (extra.description) lines.push('DESCRIPTION:' + esc(extra.description))
  if (extra.url) lines.push('URL:' + extra.url)
  lines.push('END:VEVENT')
  return lines.map(fold).join('\r\n')
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, '')
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('Not found', { status: 404 })
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

  const { data: feed } = await db.from('calendar_feeds').select('profile_id').eq('token', token).maybeSingle()
  if (!feed) return new Response('Not found', { status: 404 })
  const { data: me } = await db.from('profiles').select('id, account_role, company_name, first_name').eq('id', feed.profile_id).maybeSingle()
  if (!me) return new Response('Not found', { status: 404 })

  const agent = me.account_role === 'agent'
  let ids = [me.id as string]
  const names = new Map<string, string>()
  if (agent) {
    const { data: links } = await db.from('agent_clients').select('client_id, client:profiles!agent_clients_client_id_fkey(first_name, last_name)').eq('agent_id', me.id).eq('status', 'active')
    ids = (links || []).map(l => l.client_id as string)
    for (const l of (links || []) as unknown as { client_id: string; client: { first_name: string | null; last_name: string | null } | null }[]) names.set(l.client_id, [l.client?.first_name, l.client?.last_name].filter(Boolean).join(' ') || 'Client')
  }

  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)
  const [{ data: cal }, { data: apps }] = ids.length ? await Promise.all([
    db.from('calendar_events').select('id, profile_id, title, description, start_date, end_date, start_time, end_time, location').in('profile_id', ids).gte('start_date', since).limit(2000),
    db.from('applications').select('id, profile_id, status, outcome, due_at, held_from, held_to, recall_kind, jobs(project_role, project_in, job_title, production_company, location, start_date, end_date)').in('profile_id', ids).is('outcome', null).limit(2000),
  ]) : [{ data: [] }, { data: [] }]

  const who = (pid: string) => (agent ? names.get(pid) + ' · ' : '')
  const out: string[] = []
  for (const e of (cal || []) as Cal[]) {
    const timed = e.start_time && !e.end_date
    out.push(event('cal-' + e.id, who(e.profile_id) + e.title, timed ? { local: e.start_date + 'T' + e.start_time!.slice(0, 5), minutes: 60 } : { date: e.start_date, end: e.end_date }, { location: e.location, description: e.description }))
  }
  for (const a of (apps || []) as unknown as App[]) {
    const t = title(a.jobs), url = 'https://app.theident.me/' + (agent ? 'clients/' + a.profile_id : 'castings?focus=' + a.id), loc = a.jobs?.location
    if (a.status === 'audition' && a.due_at) out.push(event('tape-' + a.id, who(a.profile_id) + 'Self-tape due — ' + t, { date: a.due_at.slice(0, 10) }, { url, location: loc }))
    if (a.status === 'callback' && a.due_at) out.push(event('recall-' + a.id, who(a.profile_id) + 'Recall — ' + t, a.recall_kind === 'self_tape' ? { date: a.due_at.slice(0, 10) } : { at: a.due_at, minutes: 60 }, { url, location: loc }))
    if (a.status === 'offer' && a.held_from) out.push(event('pencil-' + a.id, who(a.profile_id) + 'Pencilled — ' + t, { date: a.held_from, end: a.held_to }, { url, location: loc }))
    if (a.status === 'booked' && a.jobs?.start_date) out.push(event('booked-' + a.id, who(a.profile_id) + 'Booked — ' + t, { date: a.jobs.start_date, end: a.jobs.end_date }, { url, location: loc }))
  }

  const name = agent ? (me.company_name || 'Agency') + ' — The Ident' : 'The Ident — ' + (me.first_name || 'My diary')
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Ident//Diary//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(name), 'X-WR-TIMEZONE:Europe/London', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...out, 'END:VCALENDAR'].join('\r\n') + '\r\n'
  return new Response(body, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900', 'content-disposition': 'inline; filename="the-ident.ics"' } })
}

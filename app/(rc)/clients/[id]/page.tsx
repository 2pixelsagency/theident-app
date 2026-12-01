'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import Icon from '@/components/rc/Icon'
import { Avatar, BackHeader, Button, Card, Empty, PageLoading, Pill, TextArea, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { messageOrConnect } from '@/lib/rc/talent'
import { fmtDate, fmtRange } from '@/lib/rc/format'
import { playingAge } from '@/lib/rc/talent'
import { STAGE_META, jobTitle, stageOf } from '@/lib/rc/pipeline'
import { CLIENT_COLS, clientName, loadClientApps, type Client } from '@/lib/rc/agency'

// One client, from the agent's side: their live castings (with what's next), a private note, and quick actions
export default function ClientPage() {
  const { id: clientId } = useParams<{ id: string }>()
  const me = useMe()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const { data, loading, mutate } = useAsync(async () => {
    const [{ data: link }, { data: client }, apps, { data: note }] = await Promise.all([
      supabase.from('agent_clients').select('status').eq('agent_id', me.id).eq('client_id', clientId).maybeSingle(),
      supabase.from('profiles').select(CLIENT_COLS + ', height').eq('id', clientId).maybeSingle(),
      loadClientApps([clientId]),
      supabase.from('agent_notes').select('body').eq('agent_id', me.id).eq('client_id', clientId).maybeSingle(),
    ])
    return { active: link?.status === 'active', client: client as (Client & { height: string | null }) | null, apps, note: (note?.body as string | null) ?? '' }
  }, [clientId, me.id])
  const [draft, setDraft] = useState<string | null>(null)

  if (loading || !data) return <><BackHeader title="Client" back="/clients" /><PageLoading /></>
  if (!data.active || !data.client) return <><BackHeader title="Client" back="/clients" /><div className="pt-10"><Empty icon="lock" title="Not on your list" sub="Once they accept your request you’ll see their castings here." /></div></>
  const c = data.client
  const live = data.apps.filter(a => !a.outcome)
  const past = data.apps.filter(a => a.outcome)
  const note = draft ?? data.note

  const saveNote = async () => {
    if (draft == null || draft === data.note) return
    const { error } = await supabase.from('agent_notes').upsert({ agent_id: me.id, client_id: clientId, body: draft, updated_at: new Date().toISOString() })
    if (error) toast('Couldn’t save your note'); else { mutate(d => d && { ...d, note: draft }); setDraft(null) }
  }
  const message = async () => {
    setBusy(true)
    const res = await messageOrConnect(me.id, clientId)
    setBusy(false)
    if (res.conversationId) router.push('/chats/' + res.conversationId)
    else if (res.requested) toast('Connection request sent — you can message once they accept')
    else toast('Couldn’t start a chat')
  }
  const remove = async () => {
    if (!confirm('Remove ' + clientName(c) + ' from your list?')) return
    const { error } = await supabase.from('agent_clients').delete().eq('agent_id', me.id).eq('client_id', clientId)
    if (error) { toast('Couldn’t remove them'); return }
    toast('Removed'); router.replace('/clients')
  }

  return (
    <>
      <BackHeader title={clientName(c)} back="/clients" />
      <div className="space-y-4 px-4 pb-16">
        <Card className="flex items-center gap-4 p-4">
          <Avatar src={c.picture_url} name={clientName(c)} size={64} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">{clientName(c)}</p>
            <p className="truncate text-[13px] text-muted">{[c.what_i_do, c.location?.split(',')[0]].filter(Boolean).join(' · ')}</p>
            <p className="mt-0.5 text-[13px] text-muted">{[playingAge(c) && 'Playing ' + playingAge(c), c.height].filter(Boolean).join(' · ')}</p>
          </div>
          {c.availability_status === 'available' ? <Pill tone="green">Available</Pill> : null}
        </Card>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="outline" icon="chat" onClick={message} disabled={busy}>Message</Button>
          <Button variant="outline" icon="user" href={'/talent/' + c.id}>Profile</Button>
          <Button variant="outline" icon="search" href="/find">Submit</Button>
        </div>

        <section>
          <h2 className="mb-2 text-[18px]">Live castings</h2>
          {live.length === 0 ? <Card className="p-5 text-center text-sm text-muted">Nothing live. Open a role on Roles and tap <span className="font-semibold text-ink">Submit clients</span>.</Card> : (
            <Card className="divide-y divide-line overflow-hidden">
              {live.map(a => {
                const s = stageOf(a)
                const when = a.due_at ? fmtDate(a.due_at, { weekday: 'short', day: 'numeric', month: 'short' }) : a.held_from ? fmtRange(a.held_from, a.held_to) : a.jobs?.start_date ? 'Starts ' + fmtDate(a.jobs.start_date) : null
                return (
                  <Link key={a.id} href={'/find/' + a.job_id} className="flex items-center gap-3 px-4 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{jobTitle(a.jobs)}</span>
                      <span className="block truncate text-[13px] text-muted">{[when, a.submitted_by === me.id ? 'Submitted by you' : 'Applied themselves'].filter(Boolean).join(' · ')}</span>
                    </span>
                    <Pill tone={STAGE_META[s].tone}>{STAGE_META[s].label}</Pill>
                  </Link>
                )
              })}
            </Card>
          )}
          {past.length > 0 && <p className="mt-2 text-[13px] text-muted">{past.length} finished casting{past.length === 1 ? '' : 's'}.</p>}
        </section>

        <section>
          <h2 className="mb-2 flex items-center gap-2 text-[18px]">Notes <span className="inline-flex items-center gap-1 text-[12px] font-normal text-muted"><Icon name="lock" className="size-3.5" />only you</span></h2>
          <TextArea value={note} onChange={e => setDraft(e.target.value)} onBlur={saveNote} rows={4} placeholder="Availability, conflicts, what they’re looking for…" aria-label="Notes about this client" />
        </section>

        <button type="button" onClick={remove} className="text-[14px] font-semibold text-red">Remove from my list</button>
      </div>
    </>
  )
}

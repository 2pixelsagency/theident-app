'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import Icon from '@/components/rc/Icon'
import { Avatar, Button, Card, Chip, Empty, PageHeader, PageLoading, Pill, SearchField, Sheet, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate } from '@/lib/rc/format'
import { STAGE_META, jobTitle, stageOf } from '@/lib/rc/pipeline'
import { CLIENT_COLS, clientName, loadClientApps, loadClientLinks, requestClient, type Client } from '@/lib/rc/agency'

type Filter = 'all' | 'available' | 'busy' | 'pending'

// The agent's list: everyone they represent, what each is up to, and people waiting to accept
export default function ClientsPage() {
  const me = useMe()
  const params = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const { data, loading, mutate } = useAsync(async () => {
    const links = await loadClientLinks(me.id)
    const apps = await loadClientApps(links.filter(l => l.status === 'active').map(l => l.client_id))
    return { links, apps }
  }, [me.id])

  const rows = useMemo(() => (data?.links || []).map(l => {
    const live = (data?.apps || []).filter(a => a.profile_id === l.client_id && !a.outcome)
    const booked = live.some(a => stageOf(a) === 'booked')
    const next = live.filter(a => a.due_at && a.due_at >= new Date().toISOString()).sort((a, b) => a.due_at!.localeCompare(b.due_at!))[0]
    return { ...l, live, booked, next }
  }), [data])

  if (loading || !data) return <><PageHeader title="Clients" /><PageLoading /></>
  const needle = q.trim().toLowerCase()
  const shown = rows.filter(r => !needle || [clientName(r.client), r.client?.what_i_do, r.client?.location].join(' ').toLowerCase().includes(needle))
    .filter(r => filter === 'all' ? true : filter === 'pending' ? r.status === 'pending' : r.status === 'active' && (filter === 'busy' ? r.booked : !r.booked))
  const active = rows.filter(r => r.status === 'active')
  const pending = rows.length - active.length

  return (
    <>
      <PageHeader title="Clients" right={<Button size="sm" icon="plus" onClick={() => setAdding(true)}>Add</Button>} />
      <div className="px-4 pb-24">
        <div className="grid grid-cols-3 gap-2.5">
          {[[active.length, 'on your list'], [active.filter(r => r.booked).length, 'booked now'], [active.reduce((n, r) => n + r.live.filter(a => !['booked', 'closed'].includes(stageOf(a))).length, 0), 'live castings']].map(([n, l]) => (
            <Card key={l} className="p-3.5"><p className="text-[22px] font-semibold leading-none">{n}</p><p className="mt-1.5 text-[12px] text-muted">{l}</p></Card>
          ))}
        </div>

        <div className="mt-4"><SearchField value={q} onChange={setQ} placeholder="Search your clients" /></div>
        <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {([['all', 'Everyone'], ['available', 'Free'], ['busy', 'Booked'], ['pending', 'Waiting to accept' + (pending ? ' · ' + pending : '')]] as const).map(([v, l]) => <Chip key={v} selected={filter === v} onClick={() => setFilter(v)}>{l}</Chip>)}
        </div>

        {rows.length === 0 ? (
          <Card className="mt-4"><Empty icon="users" title="Add your first client" sub="Search for performers on The Ident. They accept on their side, then you can submit them for roles and see their castings and diary." action={<Button icon="plus" onClick={() => setAdding(true)}>Add a client</Button>} /></Card>
        ) : shown.length === 0 ? <p className="mt-8 text-center text-sm text-muted">No one matches.</p> : (
          <Card className="mt-3 divide-y divide-line overflow-hidden">
            {shown.map(r => (
              <Link key={r.client_id} href={r.status === 'active' ? '/clients/' + r.client_id : '#'} onClick={e => { if (r.status !== 'active') e.preventDefault() }} className="flex items-center gap-3 px-4 py-3.5">
                <Avatar src={r.client?.picture_url} name={clientName(r.client)} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{clientName(r.client)}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {r.status === 'pending' ? (r.invited_by === 'agent' ? 'Waiting for them to accept' : 'Asked to join your list')
                      : r.next ? STAGE_META[stageOf(r.next)].label + ' · ' + jobTitle(r.next.jobs) + ' · ' + fmtDate(r.next.due_at!, { day: 'numeric', month: 'short' })
                      : r.live.length ? r.live.length + ' live casting' + (r.live.length === 1 ? '' : 's')
                      : [r.client?.what_i_do, r.client?.location?.split(',')[0]].filter(Boolean).join(' · ') || 'No live castings'}
                  </span>
                </span>
                {r.status === 'pending' ? <Pill tone="neutral">Pending</Pill> : r.booked ? <Pill tone="green">Booked</Pill> : <Icon name="chevron-right" className="size-4 text-faint" />}
              </Link>
            ))}
          </Card>
        )}
      </div>

      <AddClient demo={!!me.profile?.is_demo} open={adding} onClose={() => setAdding(false)} agent={{ id: me.id, agency: me.profile?.company_name || me.name }}
        existing={new Set(rows.map(r => r.client_id))}
        onAdded={c => mutate(d => d && { ...d, links: [{ client_id: c.id, status: 'pending', invited_by: 'agent', created_at: new Date().toISOString(), client: c }, ...d.links] })} />
    </>
  )
}

function AddClient({ open, onClose, agent, existing, onAdded, demo }: { open: boolean; onClose: () => void; agent: { id: string; agency: string }; existing: Set<string>; onAdded: (c: Client) => void; demo?: boolean }) {
  const [q, setQ] = useState('')
  const term = q.trim()
  const { data: results } = useAsync(async () => {
    if (term.length < 2) return [] as Client[]
    const like = '%' + term.replace(/[%_,()]/g, '') + '%'
    let q = supabase.from('profiles').select(CLIENT_COLS).eq('account_role', 'performer').not('slug', 'is', null)
    if (!demo) q = q.eq('is_demo', false) // test profiles only show to test accounts
    const { data } = await q.or(`first_name.ilike.${like},last_name.ilike.${like}`).limit(8)
    return (data || []) as Client[]
  }, [term, demo])

  const add = async (c: Client) => {
    const r = await requestClient(agent, c)
    if (r === 'error') { toast('Couldn’t send that — try again'); return }
    onAdded(c)
    toast(r === 'already' ? 'Already on your list' : 'Request sent to ' + (c.first_name || 'them'))
  }
  const invite = async () => {
    const url = 'https://www.theident.me/welcome?mode=signup'
    const text = 'I’d like to manage your castings on The Ident. Join here, then accept my request: ' + url
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Invite copied') } } catch { /* dismissed */ }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add a client">
      <div className="space-y-3">
        <SearchField value={q} onChange={setQ} placeholder="Search performers by name" />
        {(results || []).length > 0 && (
          <Card className="divide-y divide-line overflow-hidden">
            {results!.map(c => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar src={c.picture_url} name={clientName(c)} size={40} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{clientName(c)}</span><span className="block truncate text-[13px] text-muted">{[c.what_i_do, c.location?.split(',')[0]].filter(Boolean).join(' · ')}</span></span>
                {existing.has(c.id) ? <span className="text-[13px] text-muted">Added</span> : <Button size="sm" onClick={() => add(c)}>Add</Button>}
              </div>
            ))}
          </Card>
        )}
        {term.length >= 2 && results && results.length === 0 && <p className="text-center text-sm text-muted">No performers called that yet.</p>}
        <p className="text-[13px] leading-relaxed text-muted">They get a request in their notifications. Once they accept, you can submit them for roles and see their castings and diary.</p>
        <button type="button" onClick={invite} className="flex w-full items-center gap-3 rounded-[var(--radius)] border border-line bg-surface px-4 py-3.5 text-left">
          <Icon name="share" className="size-5 text-muted" />
          <span className="flex-1"><span className="block text-[15px] font-medium">Not on The Ident yet?</span><span className="block text-[13px] text-muted">Send them an invite to join</span></span>
          <Icon name="chevron-right" className="size-4 text-faint" />
        </button>
      </div>
    </Sheet>
  )
}

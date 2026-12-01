'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { Avatar, cx } from './ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate, toISODate } from '@/lib/rc/format'
import { loadDiary, KIND_COLOUR, KIND_LABEL } from '@/lib/rc/diary'
import { JOB_SELECT, type Job } from '@/lib/rc/jobs'
import { jobTitle, stageOf, type Stage } from '@/lib/rc/pipeline'
import { clientName, loadClientApps, loadClientLinks, type Client } from '@/lib/rc/agency'

// The agent's desktop Home: headline numbers, the whole list with each client's castings by stage,
// a stage chart, and a side column with the week ahead and agents-only roles.
const STAGES: { key: Exclude<Stage, 'closed'>; label: string; bar: string; dot: string }[] = [
  { key: 'applied', label: 'Submitted', bar: 'bg-line-strong', dot: 'bg-line-strong' },
  { key: 'self_tape', label: 'Self-tape', bar: 'bg-amber', dot: 'bg-amber' },
  { key: 'recall', label: 'Recall', bar: 'bg-green', dot: 'bg-green' },
  { key: 'pencilled', label: 'Pencilled', bar: 'bg-pencil', dot: 'bg-pencil' },
  { key: 'booked', label: 'Booked', bar: 'bg-lime', dot: 'bg-lime' },
]
const card = 'rounded-[24px] border border-line-soft bg-surface shadow-[0_1px_0_rgb(0_0_0/0.02),0_20px_40px_-32px_rgb(0_0_0/0.25)]'

export default function AgentDashboard() {
  const { id, profile, name } = useMe()
  const [q, setQ] = useState('')
  const [view, setView] = useState<'all' | 'action' | 'job' | 'free'>('all')
  const [all, setAll] = useState(false)
  const { data } = useAsync(async () => {
    const links = await loadClientLinks(id)
    const clients = links.filter(l => l.status === 'active').map(l => l.client!)
    const from = new Date(), to = new Date(Date.now() + 7 * 864e5)
    const [apps, soon, { data: roles }] = await Promise.all([
      loadClientApps(clients.map(c => c.id)),
      loadDiary(clients.map(c => c.id), from, to).then(items => { const by = new Map(clients.map(c => [c.id, c])); return items.filter(i => by.has(i.pid!)).map(i => ({ ...i, id: i.pid + i.id, client: by.get(i.pid!)! })) }),
      supabase.from('jobs').select(JOB_SELECT).eq('is_published', true).eq('visibility', 'agents').or('application_deadline.is.null,application_deadline.gte.' + toISODate(new Date())).order('created_at', { ascending: false }).limit(6),
    ])
    return { clients, pending: links.length - clients.length, apps, soon: soon.sort((a, b) => a.date.localeCompare(b.date)), roles: (roles || []) as unknown as Job[] }
  }, [id])

  const rows = useMemo(() => (data?.clients || []).map(c => {
    const live = (data?.apps || []).filter(a => a.profile_id === c.id && !a.outcome)
    const counts = Object.fromEntries(STAGES.map(s => [s.key, live.filter(a => stageOf(a) === s.key).length])) as Record<string, number>
    const next = (data?.soon || []).find(i => i.client.id === c.id)
    return { c, live, counts, next }
  }).sort((a, b) => b.live.length - a.live.length || clientName(a.c).localeCompare(clientName(b.c))), [data])

  const totals = Object.fromEntries(STAGES.map(s => [s.key, rows.reduce((n, r) => n + r.counts[s.key], 0)])) as Record<string, number>
  const live = STAGES.reduce((n, s) => n + totals[s.key], 0)
  const needle = q.trim().toLowerCase()
  const filtered = rows.filter(r => !needle || [clientName(r.c), r.c.what_i_do, r.c.location].join(' ').toLowerCase().includes(needle))
    .filter(r => view === 'all' || (view === 'action' ? r.counts.self_tape + r.counts.recall > 0 : view === 'job' ? r.counts.booked > 0 : r.c.availability_status === 'available' && !r.counts.booked))
  const shown = all || needle ? filtered : filtered.slice(0, 12)
  const hour = new Date().getHours()
  const kpis = [
    { label: 'Clients', value: data?.clients.length, note: data?.pending ? data.pending + ' waiting to accept' : 'On your list', icon: 'users', href: '/clients' },
    { label: 'Live castings', value: data ? live : undefined, note: totals.self_tape + totals.recall ? (totals.self_tape + totals.recall) + ' need action' : 'Across your list', icon: 'briefcase', href: '/clients' },
    { label: 'This week', value: data?.soon.length, note: 'Tapes, recalls & bookings', icon: 'calendar', href: '/clients/diary' },
    { label: 'Booked now', value: data ? rows.filter(r => r.counts.booked > 0).length : undefined, note: 'Clients on a job', icon: 'check-circle', href: '/clients' },
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-6 pb-12 pt-6">
      <div className="min-w-0 space-y-6">
        {/* Greeting + quick actions */}
        <div className={cx(card, 'flex items-center justify-between gap-6 px-7 py-6')}>
          <div>
            <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {name}</h1>
            <p className="mt-1 text-[15px] text-muted">{[profile?.company_name, fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex gap-2">
            <Link href="/clients?add=1" className="inline-flex h-11 items-center gap-2 rounded-full bg-forest px-5 text-[14px] font-semibold text-bg"><Icon name="user-plus" className="size-4" />Add a client</Link>
            <Link href="/find" className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[14px] font-semibold"><Icon name="search" className="size-4" />Find roles</Link>
          </div>
        </div>

        {/* Headline numbers */}
        <div className="grid grid-cols-4 gap-4">
          {kpis.map(k => (
            <Link key={k.label} href={k.href} className={cx(card, 'group p-5 transition hover:-translate-y-0.5')}>
              <div className="flex items-start justify-between">
                <span className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{k.value ?? '–'}</span>
                <span className="flex size-10 items-center justify-center rounded-[12px] bg-sand text-forest"><Icon name={k.icon} className="size-5" /></span>
              </div>
              <p className="mt-3 text-[14px] font-semibold">{k.label}</p>
              <p className="text-[12px] text-muted">{k.note}</p>
            </Link>
          ))}
        </div>

        {/* Castings by stage */}
        <section className={cx(card, 'p-6')}>
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">Castings by stage</h2>
            <span className="text-[13px] text-muted">{live} live across {data?.clients.length ?? 0} client{data?.clients.length === 1 ? '' : 's'}</span>
          </div>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-chip">
            {live > 0 && STAGES.map(s => totals[s.key] > 0 && <span key={s.key} className={cx('h-full', s.bar)} style={{ width: (totals[s.key] / live) * 100 + '%' }} />)}
          </div>
          <div className="mt-4 grid grid-cols-5 gap-3">
            {STAGES.map(s => (
              <div key={s.key}>
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><span className={cx('size-2 rounded-full', s.dot)} />{s.label}</p>
                <p className="mt-1 text-[22px] font-semibold">{totals[s.key]}</p>
              </div>
            ))}
          </div>
        </section>

        {/* The list */}
        <section className={card}>
          <div className="flex items-center justify-between gap-4 px-6 pb-3 pt-5">
            <div className="flex items-center gap-4">
              <h2 className="text-[18px] font-semibold">Your list</h2>
              <div className="flex gap-1 rounded-full bg-sand p-1">
                {([['all', 'Everyone'], ['action', 'Needs action'], ['job', 'On a job'], ['free', 'Available']] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => { setView(v); setAll(false) }} className={cx('h-8 rounded-full px-3 text-[13px] font-semibold transition', view === v ? 'bg-surface text-ink shadow-card' : 'text-muted-strong hover:text-ink')}>{l}</button>
                ))}
              </div>
            </div>
            <label className="relative w-[240px]">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search clients" aria-label="Search clients" className="h-10 w-full rounded-full border border-line bg-field pl-9 pr-3 text-[14px] outline-none focus:border-green" />
            </label>
          </div>
          {!data ? <div className="mx-6 mb-6 h-40 animate-pulse rounded-[16px] bg-chip" /> : rows.length === 0 ? (
            <div className="px-6 pb-8 pt-4 text-center text-[14px] text-muted">No clients yet. <Link href="/clients?add=1" className="font-semibold text-green-ink">Add your first client</Link> — they accept on their side.</div>
          ) : (
            <table className="w-full text-left text-[14px]">
              <thead className="border-y border-line-soft bg-sand/40 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                <tr><th className="px-6 py-2.5">Client</th><th className="px-3">Castings</th><th className="px-3">Next</th><th className="px-3">Status</th><th className="w-10" /></tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {shown.map(({ c, live, counts, next }) => (
                  <tr key={c.id} className="hover:bg-sand/40">
                    <td className="px-6 py-3">
                      <Link href={'/clients/' + c.id} className="flex items-center gap-3">
                        <Avatar src={c.picture_url} name={clientName(c)} size={38} />
                        <span className="min-w-0"><span className="block truncate font-semibold">{clientName(c)}</span><span className="block truncate text-[12px] text-muted">{[c.what_i_do, c.location?.split(',')[0]].filter(Boolean).join(' · ')}</span></span>
                      </Link>
                    </td>
                    <td className="px-3">
                      {live.length === 0 ? <span className="text-muted">—</span> : (
                        <span className="flex flex-wrap gap-1.5">
                          {STAGES.filter(s => counts[s.key]).map(s => <span key={s.key} className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[12px] font-medium"><span className={cx('size-1.5 rounded-full', s.dot)} />{counts[s.key]} {s.label.toLowerCase()}</span>)}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 text-[13px]">{next ? <><span className="font-medium">{KIND_LABEL[next.kind]}</span><span className="block text-muted">{fmtDate(next.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span></> : <span className="text-muted">—</span>}</td>
                    <td className="px-3">{counts.booked ? <Badge tone="forest">On a job</Badge> : c.availability_status === 'available' ? <Badge tone="green">Available</Badge> : <Badge>—</Badge>}</td>
                    <td className="pr-4"><Link href={'/clients/' + c.id} aria-label={'Open ' + clientName(c)} className="flex size-8 items-center justify-center rounded-full text-faint hover:bg-chip hover:text-ink"><Icon name="chevron-right" className="size-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data && filtered.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} className="w-full border-t border-line-soft py-3.5 text-[14px] font-semibold text-green-ink hover:bg-sand/40">Show all {filtered.length}</button>
          )}
          {data && rows.length > 0 && filtered.length === 0 && <p className="px-6 pb-6 pt-2 text-center text-[14px] text-muted">No one here.</p>}
        </section>
      </div>

      {/* Side column */}
      <aside className="space-y-5 self-start lg:sticky lg:top-6">
        <div className={cx(card, 'p-5 text-center')}>
          <div className="mx-auto w-fit"><Avatar src={profile?.picture_url} name={profile?.company_name || name} size={72} /></div>
          <p className="mt-3 text-[17px] font-semibold">{profile?.company_name || name}</p>
          <p className="text-[13px] text-muted">{[profile?.first_name, profile?.location].filter(Boolean).join(' · ')}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/clients/diary" className="rounded-[14px] bg-sand py-2.5 text-[13px] font-semibold">Agency diary</Link>
            <Link href="/me" className="rounded-[14px] bg-sand py-2.5 text-[13px] font-semibold">Agency profile</Link>
          </div>
        </div>

        <div className={cx(card, 'p-5')}>
          <div className="flex items-center justify-between"><h2 className="text-[16px] font-semibold">Coming up this week</h2><Link href="/clients/diary" className="text-[13px] font-semibold text-green-ink">Diary</Link></div>
          {!data ? <div className="mt-3 h-24 animate-pulse rounded-[14px] bg-chip" /> : data.soon.length === 0 ? <p className="mt-3 text-[13px] text-muted">Nothing in the diary this week.</p> : (
            <ul className="mt-3 space-y-3">
              {data.soon.slice(0, 6).map(i => (
                <li key={i.id}>
                  <Link href={'/clients/' + i.client.id} className="flex gap-3">
                    <span className="flex w-11 shrink-0 flex-col items-center rounded-[10px] bg-sand py-1.5 leading-none">
                      <span className="text-[10px] font-semibold uppercase text-muted">{fmtDate(i.date, { weekday: 'short' })}</span>
                      <span className="mt-0.5 text-[17px] font-semibold">{fmtDate(i.date, { day: 'numeric' })}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[13px] font-semibold"><span className={cx('size-2 shrink-0 rounded-full', KIND_COLOUR[i.kind])} /><span className="truncate">{clientName(i.client as Client)}</span></span>
                      <span className="block truncate text-[12px] text-muted">{i.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cx(card, 'p-5')}>
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-1.5 text-[16px] font-semibold"><Icon name="lock" className="size-4" />Agents-only roles</h2><Link href="/find" className="text-[13px] font-semibold text-green-ink">All roles</Link></div>
          {!data ? <div className="mt-3 h-24 animate-pulse rounded-[14px] bg-chip" /> : data.roles.length === 0 ? <p className="mt-3 text-[13px] text-muted">None open right now.</p> : (
            <ul className="mt-2 divide-y divide-line-soft">
              {data.roles.map(j => (
                <li key={j.id}><Link href={'/find/' + j.id} className="block py-2.5"><span className="block truncate text-[14px] font-medium">{jobTitle(j)}</span><span className="block truncate text-[12px] text-muted">{[j.production_types?.name, j.location].filter(Boolean).join(' · ')}</span></Link></li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}

function Badge({ tone, children }: { tone?: 'green' | 'forest'; children: React.ReactNode }) {
  return <span className={cx('rounded-full px-2.5 py-1 text-[12px] font-semibold', tone === 'forest' ? 'bg-forest text-bg' : tone === 'green' ? 'bg-green-tint text-green-ink' : 'text-muted')}>{children}</span>
}

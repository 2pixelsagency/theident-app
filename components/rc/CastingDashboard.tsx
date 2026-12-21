'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { Avatar, cx } from './ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate, fullName, toISODate } from '@/lib/rc/format'
import { jobTitle } from '@/lib/rc/pipeline'
import { CASTER_APP_SELECT, casterStage, type CasterApp, type CasterStage } from '@/lib/rc/casting'

// The casting director's desktop Home: headline numbers, applicants by stage, every role as a row
// (with its stage counts), and a side column with this week's recalls and the newest applicants.
type Posting = { id: string; project_role: string | null; project_in: string | null; job_title: string | null; production_company: string | null; is_side_hustle: boolean; is_published: boolean; application_deadline: string | null; created_at: string; visibility?: string | null }
type App = CasterApp & { profiles: { first_name: string | null; last_name: string | null; picture_url: string | null } | null }

const STAGES: { key: CasterStage; label: string; bar: string }[] = [
  { key: 'review', label: 'To review', bar: 'bg-line-strong' },
  { key: 'shortlist', label: 'Shortlist', bar: 'bg-amber' },
  { key: 'recall', label: 'Recall', bar: 'bg-green' },
  { key: 'booked', label: 'Booked', bar: 'bg-lime' },
]
const card = 'rounded-[24px] border border-line-soft bg-surface shadow-[0_1px_0_rgb(0_0_0/0.02),0_20px_40px_-32px_rgb(0_0_0/0.25)]'

export default function CastingDashboard() {
  const { id, profile, name } = useMe()
  const [view, setView] = useState<'open' | 'closed'>('open')
  const { data } = useAsync(async () => {
    const { data: jobs } = await supabase.from('jobs').select('id, project_role, project_in, job_title, production_company, is_side_hustle, is_published, application_deadline, created_at, visibility').eq('created_by', id).order('created_at', { ascending: false })
    const postings = (jobs || []) as Posting[]
    const { data: apps } = postings.length
      ? await supabase.from('applications').select(CASTER_APP_SELECT + ', profiles!applications_profile_id_fkey(first_name, last_name, picture_url)').in('job_id', postings.map(p => p.id)).order('created_at', { ascending: false })
      : { data: [] }
    // Times are taken once per load (not during render)
    const now = new Date()
    return { postings, apps: (apps || []) as unknown as App[], today: toISODate(now), nowIso: now.toISOString(), weekIso: new Date(now.getTime() + 7 * 864e5).toISOString(), hour: now.getHours() }
  }, [id])

  const isOpen = (p: Posting) => p.is_published && (!p.application_deadline || p.application_deadline >= (data?.today || ''))
  const rows = useMemo(() => (data?.postings || []).map(p => {
    const apps = (data?.apps || []).filter(a => a.job_id === p.id)
    const counts = Object.fromEntries(STAGES.map(s => [s.key, apps.filter(a => casterStage(a) === s.key).length])) as Record<CasterStage, number>
    return { p, apps, counts, open: isOpen(p) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data])
  const totals = Object.fromEntries(STAGES.map(s => [s.key, rows.filter(r => r.open).reduce((n, r) => n + r.counts[s.key], 0)])) as Record<CasterStage, number>
  const live = STAGES.reduce((n, s) => n + totals[s.key], 0)
  const soon = (data?.apps || []).filter(a => !a.outcome && a.due_at && a.due_at >= data!.nowIso && a.due_at <= data!.weekIso).sort((a, b) => a.due_at!.localeCompare(b.due_at!))
  const newest = (data?.apps || []).filter(a => casterStage(a) === 'review').slice(0, 6)
  const shown = rows.filter(r => (view === 'open') === r.open)
  const titleOf = (jobId: string) => { const p = data?.postings.find(x => x.id === jobId); return p ? jobTitle(p) : '' }
  const hour = data?.hour ?? 12
  const kpis = [
    { label: 'Open roles', value: data ? rows.filter(r => r.open).length : undefined, note: data ? rows.length + ' posted in total' : '', icon: 'megaphone', href: '/postings' },
    { label: 'To review', value: data ? totals.review : undefined, note: 'New submissions', icon: 'users', href: '/postings' },
    { label: 'This week', value: data ? soon.length : undefined, note: 'Tapes & recalls due', icon: 'calendar', href: '/diary' },
    { label: 'Booked', value: data ? totals.booked : undefined, note: 'Offers and bookings', icon: 'check-circle', href: '/postings' },
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-6 pb-12 pt-6">
      <div className="min-w-0 space-y-6">
        <div className={cx(card, 'flex items-center justify-between gap-6 px-7 py-6')}>
          <div>
            <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {name}</h1>
            <p className="mt-1 text-[15px] text-muted">{[profile?.company_name, data && fmtDate(data.today, { weekday: 'long', day: 'numeric', month: 'long' })].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex gap-2">
            <Link href="/postings/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-forest px-5 text-[14px] font-semibold text-bg"><Icon name="plus" className="size-4" />Post a role</Link>
            <Link href="/talent" className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[14px] font-semibold"><Icon name="search" className="size-4" />Find talent</Link>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4">
          {kpis.map(k => (
            <Link key={k.label} href={k.href} className={cx(card, 'p-5 transition hover:-translate-y-0.5')}>
              <div className="flex items-start justify-between">
                <span className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{k.value ?? '–'}</span>
                <span className="flex size-10 items-center justify-center rounded-[12px] bg-sand text-forest"><Icon name={k.icon} className="size-5" /></span>
              </div>
              <p className="mt-3 text-[14px] font-semibold">{k.label}</p>
              <p className="text-[12px] text-muted">{k.note}</p>
            </Link>
          ))}
        </div>

        <section className={cx(card, 'p-6')}>
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">Applicants by stage</h2>
            <span className="text-[13px] text-muted">{live} across your open roles</span>
          </div>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-chip">
            {live > 0 && STAGES.map(s => totals[s.key] > 0 && <span key={s.key} className={cx('h-full', s.bar)} style={{ width: (totals[s.key] / live) * 100 + '%' }} />)}
          </div>
          <div className="mt-4 grid grid-cols-4 gap-3">
            {STAGES.map(s => (
              <div key={s.key}>
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><span className={cx('size-2 rounded-full', s.bar)} />{s.label}</p>
                <p className="mt-1 text-[22px] font-semibold">{totals[s.key]}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={card}>
          <div className="flex items-center justify-between gap-4 px-6 pb-3 pt-5">
            <div className="flex items-center gap-4">
              <h2 className="text-[18px] font-semibold">Your roles</h2>
              <div className="flex gap-1 rounded-full bg-sand p-1">
                {([['open', 'Open'], ['closed', 'Closed']] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setView(v)} className={cx('h-8 rounded-full px-3 text-[13px] font-semibold transition', view === v ? 'bg-surface text-ink shadow-card' : 'text-muted-strong hover:text-ink')}>{l}</button>
                ))}
              </div>
            </div>
            <Link href="/postings/new" className="text-[14px] font-semibold text-green-ink">+ Post a role</Link>
          </div>
          {!data ? <div className="mx-6 mb-6 h-40 animate-pulse rounded-[16px] bg-chip" /> : shown.length === 0 ? (
            <div className="px-6 pb-8 pt-4 text-center text-[14px] text-muted">{view === 'open' ? <>No open roles. <Link href="/postings/new" className="font-semibold text-green-ink">Post a role</Link> and submissions land here.</> : 'Nothing closed yet.'}</div>
          ) : (
            <table className="w-full text-left text-[14px]">
              <thead className="border-y border-line-soft bg-sand/40 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                <tr><th className="px-6 py-2.5">Role</th><th className="px-2 text-center">All</th>{STAGES.map(s => <th key={s.key} className="whitespace-nowrap px-2 text-center">{s.label}</th>)}<th className="px-2">Closes</th><th className="w-10" /></tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {shown.map(({ p, apps, counts }) => (
                  <tr key={p.id} className="hover:bg-sand/40">
                    <td className="max-w-[260px] px-6 py-3.5">
                      <Link href={'/postings/' + p.id} className="block">
                        <span className="block truncate font-semibold">{jobTitle(p)}</span>
                        <span className="flex items-center gap-1.5 text-[12px] text-muted">{p.is_side_hustle ? 'Side hustle' : 'Casting role'}{p.visibility === 'agents' && <><span>·</span><Icon name="lock" className="size-3" />Agents only</>}</span>
                      </Link>
                    </td>
                    <td className="px-2 text-center font-semibold">{apps.length}</td>
                    {STAGES.map(s => <td key={s.key} className={cx('px-2 text-center', counts[s.key] ? 'font-semibold' : 'text-faint')}>{counts[s.key] || '–'}</td>)}
                    <td className="whitespace-nowrap px-2 text-[13px] text-muted">{p.application_deadline ? fmtDate(p.application_deadline, { day: 'numeric', month: 'short' }) : 'Open'}</td>
                    <td className="pr-3"><Link href={'/postings/' + p.id} aria-label={'Review ' + jobTitle(p)} className="flex size-8 items-center justify-center rounded-full text-faint hover:bg-chip hover:text-ink"><Icon name="chevron-right" className="size-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <aside className="space-y-5 self-start lg:sticky lg:top-6">
        <div className={cx(card, 'p-5 text-center')}>
          <div className="mx-auto w-fit"><Avatar src={profile?.picture_url} name={profile?.company_name || name} size={72} /></div>
          <p className="mt-3 text-[17px] font-semibold">{profile?.company_name || name}</p>
          <p className="text-[13px] text-muted">{[fullName(profile), profile?.location].filter(Boolean).join(' · ')}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/postings" className="rounded-[14px] bg-sand py-2.5 text-[13px] font-semibold">All postings</Link>
            <Link href="/me" className="rounded-[14px] bg-sand py-2.5 text-[13px] font-semibold">Company profile</Link>
          </div>
        </div>

        <div className={cx(card, 'p-5')}>
          <div className="flex items-center justify-between"><h2 className="text-[16px] font-semibold">Tapes & recalls this week</h2><Link href="/diary" className="text-[13px] font-semibold text-green-ink">Diary</Link></div>
          {!data ? <div className="mt-3 h-24 animate-pulse rounded-[14px] bg-chip" /> : soon.length === 0 ? <p className="mt-3 text-[13px] text-muted">Nothing due this week.</p> : (
            <ul className="mt-3 space-y-3">
              {soon.slice(0, 6).map(a => (
                <li key={a.id}>
                  <Link href={'/postings/' + a.job_id} className="flex gap-3">
                    <span className="flex w-11 shrink-0 flex-col items-center rounded-[10px] bg-sand py-1.5 leading-none">
                      <span className="text-[10px] font-semibold uppercase text-muted">{fmtDate(a.due_at!, { weekday: 'short' })}</span>
                      <span className="mt-0.5 text-[17px] font-semibold">{fmtDate(a.due_at!, { day: 'numeric' })}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{fullName(a.profiles) || 'Applicant'} · {a.status === 'callback' ? 'Recall' : 'Self-tape'}</span>
                      <span className="block truncate text-[12px] text-muted">{titleOf(a.job_id)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cx(card, 'p-5')}>
          <div className="flex items-center justify-between"><h2 className="text-[16px] font-semibold">New applicants</h2><Link href="/postings" className="text-[13px] font-semibold text-green-ink">Review</Link></div>
          {!data ? <div className="mt-3 h-24 animate-pulse rounded-[14px] bg-chip" /> : newest.length === 0 ? <p className="mt-3 text-[13px] text-muted">You’re all caught up.</p> : (
            <ul className="mt-3 space-y-2.5">
              {newest.map(a => (
                <li key={a.id}>
                  <Link href={'/postings/' + a.job_id} className="flex items-center gap-3">
                    <Avatar src={a.profiles?.picture_url} name={fullName(a.profiles)} size={36} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{fullName(a.profiles) || 'Applicant'}</span><span className="block truncate text-[12px] text-muted">{titleOf(a.job_id)}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}

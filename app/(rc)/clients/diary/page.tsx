'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Avatar, BackHeader, Card, Chip, Empty, PageLoading, cx } from '@/components/rc/ui'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate, toISODate } from '@/lib/rc/format'
import { KIND_COLOUR, KIND_LABEL, loadDiary, type DiaryItem, type DiaryKind } from '@/lib/rc/diary'
import { clientName, loadClientLinks, type Client } from '@/lib/rc/agency'
import CalendarSync from '@/components/rc/CalendarSync'

type Row = DiaryItem & { client: Client }
const WEEKS = 8

// The agency diary: who's doing what across the whole list — self-tapes due, recalls, pencils and bookings
export default function AgencyDiaryPage() {
  const { id } = useMe()
  const [who, setWho] = useState<string | null>(null)
  const [kind, setKind] = useState<DiaryKind | null>(null)
  const { data, loading } = useAsync(async () => {
    const clients = (await loadClientLinks(id)).filter(l => l.status === 'active').map(l => l.client!)
    const from = new Date(), to = new Date(Date.now() + WEEKS * 7 * 864e5)
    const by = new Map(clients.map(c => [c.id, c]))
    const items = (await loadDiary(clients.map(c => c.id), from, to)).filter(i => by.has(i.pid!)).map(i => ({ ...i, id: i.pid + i.id, client: by.get(i.pid!)!, href: '/clients/' + i.pid }))
    return { clients, items: items.sort((a, b) => a.date.localeCompare(b.date)) as Row[] }
  }, [id])

  const days = useMemo(() => {
    const today = toISODate(new Date())
    const shown = (data?.items || []).filter(i => (!who || i.client.id === who) && (!kind || i.kind === kind))
    const map = new Map<string, Row[]>()
    for (const i of shown) { const d = i.date < today ? today : i.date; map.set(d, [...(map.get(d) || []), i]) }
    return Array.from(map.entries())
  }, [data, who, kind])

  if (loading || !data) return <><BackHeader title="Agency diary" back="/clients" /><PageLoading /></>

  return (
    <>
      <BackHeader title="Agency diary" back="/clients" />
      <div className="px-4 pb-16">
        <p className="text-[14px] text-muted">The next {WEEKS} weeks across your list.</p>
        <div className="mt-3"><CalendarSync uid={id} agent /></div>
        {data.clients.length > 1 && (
          <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            <Chip selected={!who} onClick={() => setWho(null)}>Everyone</Chip>
            {data.clients.map(c => <Chip key={c.id} selected={who === c.id} onClick={() => setWho(w => (w === c.id ? null : c.id))}>{c.first_name || clientName(c)}</Chip>)}
          </div>
        )}
        <div className="scrollbar-none -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
          {(['self_tape', 'recall', 'pencil', 'booked', 'other'] as DiaryKind[]).map(k => (
            <Chip key={k} selected={kind === k} onClick={() => setKind(x => (x === k ? null : k))}><span className={cx('size-2 rounded-full', KIND_COLOUR[k])} />{KIND_LABEL[k]}</Chip>
          ))}
        </div>

        {data.clients.length === 0 ? (
          <Card className="mt-4"><Empty icon="calendar" title="No clients yet" sub="Add clients and their self-tapes, recalls, pencils and bookings show up here." /></Card>
        ) : days.length === 0 ? (
          <Card className="mt-4"><Empty icon="calendar" title="Nothing coming up" sub="Dates appear as soon as casting gets in touch with your clients." /></Card>
        ) : (
          <div className="mt-4 space-y-5">
            {days.map(([date, items]) => (
              <section key={date}>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{date === toISODate(new Date()) ? 'Today' : fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
                <Card className="divide-y divide-line overflow-hidden">
                  {items.map(i => (
                    <Link key={i.id} href={i.href!} className="flex items-center gap-3 px-4 py-3">
                      <Avatar src={i.client.picture_url} name={clientName(i.client)} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{i.title}</span>
                        <span className="block truncate text-[13px] text-muted">{clientName(i.client)} · {i.sub}</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-strong"><span className={cx('size-2 rounded-full', KIND_COLOUR[i.kind])} />{KIND_LABEL[i.kind]}</span>
                    </Link>
                  ))}
                </Card>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

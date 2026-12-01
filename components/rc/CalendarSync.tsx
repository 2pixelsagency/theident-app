'use client'

import { useState } from 'react'
import Icon from './Icon'
import { Button, Card, Sheet, toast } from './ui'
import { supabase } from '@/lib/supabase'

// "Sync to your calendar": a private iCal link that keeps a phone calendar (or Google, Outlook,
// or agency software that subscribes to calendar links) up to date with The Ident diary.
export default function CalendarSync({ uid, agent }: { uid: string; agent?: boolean }) {
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setOpen(true)
    if (token) return
    setBusy(true)
    const { data } = await supabase.from('calendar_feeds').select('token').eq('profile_id', uid).maybeSingle()
    if (data) setToken(data.token)
    else {
      const { data: made, error } = await supabase.from('calendar_feeds').insert({ profile_id: uid }).select('token').single()
      if (error || !made) toast('Couldn’t make your calendar link — try again')
      else setToken(made.token)
    }
    setBusy(false)
  }
  const reset = async () => {
    if (!confirm('Make a new link? Calendars using the old link stop updating.')) return
    setBusy(true)
    await supabase.from('calendar_feeds').delete().eq('profile_id', uid)
    const { data } = await supabase.from('calendar_feeds').insert({ profile_id: uid }).select('token').single()
    setToken(data?.token ?? null); setBusy(false)
    toast('New link made')
  }

  const https = token ? 'https://app.theident.me/api/calendar/' + token + '.ics' : ''
  const webcal = https.replace(/^https:/, 'webcal:')
  const copy = async () => { try { await navigator.clipboard.writeText(https); toast('Link copied') } catch { toast('Couldn’t copy — press and hold to copy') } }

  return (
    <>
      <button type="button" onClick={load} className="flex w-full items-center gap-3 rounded-[var(--radius)] border border-line bg-surface px-4 py-3.5 text-left">
        <Icon name="calendar" className="size-5 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">Sync to your calendar</span>
          <span className="block text-[13px] text-muted">{agent ? 'Your whole list in your phone, Google or agency software' : 'See castings and your diary in your phone’s calendar'}</span>
        </span>
        <Icon name="chevron-right" className="size-4 text-faint" />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Sync to your calendar">
        {busy && !token ? <div className="h-40 animate-pulse rounded-[var(--radius)] bg-chip" /> : token ? (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-muted-strong">
              {agent ? 'Self-tapes, recalls, pencils and bookings for every client — with their name on each — ' : 'Self-tapes, recalls, pencils, bookings and your diary entries '}
              appear in your calendar and stay up to date. It only reads from The Ident; nothing you change there comes back.
            </p>
            <div className="grid gap-2.5">
              <Button full icon="calendar" href={webcal}>iPhone, iPad or Mac</Button>
              <Button full variant="outline" href={'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(webcal)}>Google Calendar</Button>
            </div>
            <Card className="p-4">
              <p className="text-[13px] font-semibold">{agent ? 'Outlook or agency software' : 'Outlook and other apps'}</p>
              <p className="mt-1 text-[13px] text-muted">Copy this link and add it as a calendar subscription (“Subscribe from web” / “Add calendar from URL”).</p>
              <div className="mt-3 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-field px-3 py-2 text-[12px]">{https}</code>
                <Button size="sm" variant="outline" onClick={copy}>Copy</Button>
              </div>
            </Card>
            <p className="flex items-start gap-2 text-[12px] text-muted"><Icon name="lock" className="mt-0.5 size-3.5 shrink-0" />Anyone with this link can see these dates, so keep it private. <button type="button" onClick={reset} className="font-semibold text-green-ink">Make a new link</button></p>
          </div>
        ) : <p className="text-sm text-muted">Couldn’t load your link.</p>}
      </Sheet>
    </>
  )
}

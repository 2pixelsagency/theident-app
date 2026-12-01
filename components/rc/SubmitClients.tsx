'use client'

import { useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { Avatar, Button, Card, Sheet, TextArea, cx, toast } from './ui'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/rc/useAsync'
import { jobTitle } from '@/lib/rc/pipeline'
import { clientName, loadClientLinks } from '@/lib/rc/agency'
import type { Job } from '@/lib/rc/jobs'

// Agent → submit one or more clients for a role. Each client is told in their notifications.
export default function SubmitClients({ open, onClose, job, agent }: { open: boolean; onClose: () => void; job: Job; agent: { id: string; agency: string } }) {
  const [picked, setPicked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const { data, mutate } = useAsync(async () => {
    if (!open) return null
    const clients = (await loadClientLinks(agent.id)).filter(l => l.status === 'active').map(l => l.client!)
    const { data: apps } = clients.length ? await supabase.from('applications').select('profile_id').eq('job_id', job.id).in('profile_id', clients.map(c => c.id)) : { data: [] }
    return { clients, already: new Set((apps || []).map(a => a.profile_id as string)) }
  }, [open, agent.id, job.id])

  const submit = async () => {
    if (!picked.length) return
    setBusy(true)
    const title = jobTitle(job)
    const rows = picked.map(id => ({ job_id: job.id, profile_id: id, submitted_by: agent.id, status: 'submitted', cover_note: note.trim() || null }))
    const { error } = await supabase.from('applications').insert(rows)
    if (error) { setBusy(false); toast(/row-level|policy/i.test(error.message) ? 'Couldn’t submit — check your email is verified' : 'Couldn’t submit — try again'); return }
    await supabase.from('notifications').insert(picked.map(id => ({
      profile_id: id, type: 'application', title: agent.agency + ' submitted you', body: title, data: { url: '/find/' + job.id }, read: false,
    })))
    setBusy(false)
    mutate(d => d && { ...d, already: new Set([...d.already, ...picked]) })
    toast(picked.length === 1 ? 'Submitted' : picked.length + ' clients submitted')
    setPicked([]); setNote(''); onClose()
  }

  const external = job.application_method === 'email' || job.application_method === 'link'
  return (
    <Sheet open={open} onClose={onClose} title="Submit clients" footer={!external && data && data.clients.length > 0 ? (
      <Button full size="lg" onClick={submit} disabled={busy || !picked.length}>{busy ? 'Submitting…' : picked.length ? 'Submit ' + picked.length + ' client' + (picked.length === 1 ? '' : 's') : 'Choose clients'}</Button>
    ) : undefined}>
      {external ? (
        <p className="text-[15px] leading-relaxed text-muted-strong">This role takes submissions {job.application_method === 'email' ? <>by email to <a className="font-semibold text-green-ink" href={'mailto:' + job.application_email}>{job.application_email}</a></> : <>on <a className="font-semibold text-green-ink" href={job.submission_link || '#'} target="_blank" rel="noopener noreferrer">the casting team’s site</a></>}.</p>
      ) : !data ? <div className="h-32 animate-pulse rounded-[var(--radius)] bg-chip" /> : data.clients.length === 0 ? (
        <div className="text-center"><p className="text-[15px] text-muted-strong">No clients on your list yet.</p><Button className="mt-4" href="/clients?add=1" icon="plus">Add a client</Button></div>
      ) : (
        <div className="space-y-4">
          <Card className="divide-y divide-line overflow-hidden">
            {data.clients.map(c => {
              const done = data.already.has(c.id), on = picked.includes(c.id)
              return (
                <button key={c.id} type="button" disabled={done} aria-pressed={on} onClick={() => setPicked(p => (on ? p.filter(x => x !== c.id) : [...p, c.id]))}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-60">
                  <Avatar src={c.picture_url} name={clientName(c)} size={40} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{clientName(c)}</span><span className="block truncate text-[13px] text-muted">{done ? 'Already in for this role' : [c.what_i_do, c.location?.split(',')[0]].filter(Boolean).join(' · ')}</span></span>
                  {!done && <span className={cx('flex size-6 items-center justify-center rounded-md border-2', on ? 'border-forest bg-forest text-bg' : 'border-line-strong')}>{on && <Icon name="check" className="size-4" strokeWidth={2.6} />}</span>}
                </button>
              )
            })}
          </Card>
          <TextArea label="Note to casting (optional)" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Why they’re right for it, availability, conflicts…" />
          <p className="text-[12px] text-muted">Casting sees each client’s profile, reels and your agency. Your clients are notified.{job.requires_nda ? ' This role needs an NDA — check your clients are happy to sign one.' : ''} <Link href="/clients" className="font-semibold text-green-ink">Manage clients</Link></p>
        </div>
      )}
    </Sheet>
  )
}

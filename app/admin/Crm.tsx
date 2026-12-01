'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Icon from '@/components/rc/Icon'
import { Button, PageLoading, Sheet, cx, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { fullName } from '@/lib/rc/format'

// Admin CRM: everyone on The Ident with role, plan, agent links and activity, filters, a detail panel,
// private team notes and a CSV export.
export type CrmRow = {
  id: string; email: string | null; first_name: string | null; last_name: string | null; company_name: string | null; account_role: string
  slug: string | null; location: string | null; created_at: string; last_active: string | null; last_sign_in: string | null
  plan_status: string | null; plan_kind: string | null; plan_period_end: string | null; email_verified: boolean; is_demo: boolean; suspended: boolean
  clients: number; agents: number; applications: number; postings: number; note: string | null
}
type Link_ = { agent_id: string; client_id: string; status: string; name: string; company_name: string | null }

const ROLE: Record<string, { label: string; cls: string }> = {
  performer: { label: 'Performer', cls: 'bg-green-tint text-green-ink' },
  caster: { label: 'Casting', cls: 'bg-blossom text-ink' },
  agent: { label: 'Agent', cls: 'bg-purple-tint text-purple-ink' },
}
const PLAN: Record<string, string> = { active: 'Paying', trialing: 'Trial', past_due: 'Payment failed', canceled: 'Cancelled' }
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }) : '—')
const ago = (iso: string | null) => {
  if (!iso) return 'never'
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? d + ' days ago' : day(iso)
}
export const roleLabel = (r: string | null) => ROLE[r || 'performer']?.label || 'Performer'
const nameOf = (m: CrmRow) => (m.account_role !== 'performer' && m.company_name ? m.company_name + (fullName(m) ? ' · ' + fullName(m) : '') : fullName(m)) || m.email || '—'

export default function Crm({ suspend, unsuspend }: { suspend: (id: string, label: string) => Promise<boolean>; unsuspend: (id: string) => Promise<boolean> }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [plan, setPlan] = useState('')
  const [rows, setRows] = useState<CrmRow[] | null>(null)
  const [open, setOpen] = useState<CrmRow | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_crm', { q: q.trim(), role, plan, lim: 300 })
    if (error) { toast('Couldn’t load members'); setRows([]); return }
    setRows((data || []) as CrmRow[])
  }, [q, role, plan])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])

  const exportCsv = () => {
    const head = ['Name', 'Company', 'Email', 'Role', 'Plan', 'Location', 'Joined', 'Last active', 'Clients', 'Agents', 'Applications', 'Postings', 'Note']
    const cell = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
    const lines = (rows || []).map(m => [fullName(m), m.company_name, m.email, roleLabel(m.account_role), m.is_demo ? 'Demo' : PLAN[m.plan_status || ''] || 'No plan', m.location, day(m.created_at), day(m.last_active), m.clients, m.agents, m.applications, m.postings, m.note].map(cell).join(','))
    const url = URL.createObjectURL(new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'the-ident-members.csv'; a.click(); URL.revokeObjectURL(url)
  }

  const chip = (on: boolean) => cx('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition', on ? 'bg-ink text-white' : 'bg-surface text-ink ring-1 ring-line hover:ring-ink/30')
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email or company…" aria-label="Search members" className="h-11 min-w-[220px] flex-1 rounded-xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-green" />
        <Button size="sm" variant="outline" icon="download" onClick={exportCsv} disabled={!rows?.length}>Export CSV</Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[['', 'Everyone'], ['performer', 'Performers'], ['caster', 'Casting'], ['agent', 'Agents']].map(([v, l]) => <button key={v} type="button" className={chip(role === v)} onClick={() => setRole(v)}>{l}</button>)}
        <span className="mx-1 w-px self-stretch bg-line" />
        {[['', 'Any plan'], ['paying', 'Paying'], ['trial', 'Trial'], ['past_due', 'Payment failed'], ['none', 'No plan'], ['demo', 'Demo']].map(([v, l]) => <button key={v} type="button" className={chip(plan === v)} onClick={() => setPlan(v)}>{l}</button>)}
      </div>

      {!rows ? <PageLoading /> : (
        <>
          <p className="mb-2 mt-4 text-[13px] text-muted">{rows.length}{rows.length === 300 ? '+' : ''} member{rows.length === 1 ? '' : 's'}</p>
          <div className="overflow-x-auto rounded-[var(--radius)] border border-line bg-surface">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-chip/50 text-[12px] uppercase tracking-[0.06em] text-muted"><tr><th className="px-4 py-2.5">Member</th><th className="px-3">Type</th><th className="px-3">Plan</th><th className="px-3">Activity</th><th className="px-3">Links</th><th className="px-3">Joined</th><th className="px-3" /></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map(m => (
                  <tr key={m.id} onClick={() => setOpen(m)} className="cursor-pointer hover:bg-chip/30">
                    <td className="px-4 py-2.5"><span className="font-medium">{nameOf(m)}</span><span className="block text-xs text-muted">{m.email}</span></td>
                    <td className="px-3"><span className={cx('rounded-full px-2 py-0.5 text-[11px] font-semibold', ROLE[m.account_role]?.cls)}>{roleLabel(m.account_role)}</span></td>
                    <td className="px-3">{m.is_demo ? <span className="rounded-full bg-mint px-2 py-0.5 text-[11px] font-semibold">Demo</span> : <span className={cx('text-[13px]', m.plan_status === 'past_due' ? 'font-semibold text-red' : m.plan_status === 'active' ? 'font-semibold' : 'text-muted')}>{PLAN[m.plan_status || ''] || 'No plan'}</span>}</td>
                    <td className="px-3 text-[13px] text-muted">{ago(m.last_active || m.last_sign_in)}</td>
                    <td className="px-3 text-[13px] text-muted">{m.account_role === 'agent' ? m.clients + ' client' + (m.clients === 1 ? '' : 's') : m.account_role === 'caster' ? m.postings + ' posting' + (m.postings === 1 ? '' : 's') : [m.applications + ' applied', m.agents ? 'has agent' : null].filter(Boolean).join(' · ')}</td>
                    <td className="px-3 text-[13px] text-muted">{day(m.created_at)}</td>
                    <td className="px-3 text-right">
                      <span className="flex items-center justify-end gap-1.5">
                        {m.note && <Icon name="pen" className="size-3.5 text-faint" />}
                        {m.suspended && <span className="rounded-full bg-red px-2 py-0.5 text-[11px] font-semibold text-white">Suspended</span>}
                        {!m.email_verified && <span className="rounded-full bg-chip px-2 py-0.5 text-[11px]">Unverified</span>}
                        <Icon name="chevron-right" className="size-4 text-faint" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Detail row={open} onClose={() => setOpen(null)} onChanged={load} suspend={suspend} unsuspend={unsuspend} />
    </div>
  )
}

function Detail({ row, onClose, onChanged, suspend, unsuspend }: { row: CrmRow | null; onClose: () => void; onChanged: () => void; suspend: (id: string, label: string) => Promise<boolean>; unsuspend: (id: string) => Promise<boolean> }) {
  const [links, setLinks] = useState<Link_[] | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!row) return
    let live = true
    supabase.rpc('admin_agent_links', { p: row.id }).then(({ data }) => { if (live) { setLinks((data || []) as Link_[]); setNote(row.note || '') } })
    return () => { live = false }
  }, [row])
  if (!row) return null
  const saveNote = async () => {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('admin_notes').upsert({ profile_id: row.id, body: note.trim() || null, updated_by: user?.id, updated_at: new Date().toISOString() })
    setSaving(false)
    if (error) { toast('Couldn’t save the note'); return }
    toast('Note saved'); onChanged()
  }
  const profileHref = row.slug ? (row.account_role === 'performer' ? 'https://www.theident.me/performers/' + row.slug : 'https://www.theident.me/' + row.slug) : null
  const facts: [string, string][] = ([
    ['Type', roleLabel(row.account_role)], ['Email', row.email || '—'], ['Company', row.company_name], ['Based in', row.location],
    ['Plan', row.is_demo ? 'Demo' : (PLAN[row.plan_status || ''] || 'No plan') + (row.plan_kind ? ' · ' + row.plan_kind : '') + (row.plan_period_end ? ' · until ' + day(row.plan_period_end) : '')],
    ['Joined', day(row.created_at)], ['Last active', ago(row.last_active || row.last_sign_in)],
    ['Applications', String(row.applications)], ['Postings', String(row.postings)],
  ] as [string, string | null][]).filter(([, v]) => !!v) as [string, string][]
  const asAgent = (links || []).filter(l => l.agent_id === row.id), asClient = (links || []).filter(l => l.client_id === row.id)

  return (
    <Sheet open onClose={onClose} title={nameOf(row)}>
      <div className="space-y-4">
        <dl className="divide-y divide-line rounded-[var(--radius)] border border-line bg-surface text-[14px]">
          {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
        </dl>
        {(asAgent.length > 0 || asClient.length > 0) && (
          <div className="rounded-[var(--radius)] border border-line bg-surface p-4">
            <p className="text-[13px] font-semibold">{asAgent.length ? 'Clients' : 'Agents'}</p>
            <ul className="mt-2 space-y-1.5 text-[14px]">
              {(asAgent.length ? asAgent : asClient).map(l => <li key={l.agent_id + l.client_id} className="flex justify-between gap-3"><span>{l.company_name || l.name || '—'}</span><span className="text-muted">{l.status === 'active' ? 'Active' : 'Pending'}</span></li>)}
            </ul>
          </div>
        )}
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium"><Icon name="lock" className="size-3.5" />Team notes <span className="font-normal text-muted">only admins see these</span></span>
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={4} placeholder="Calls, follow-ups, what they need…" className="w-full rounded-xl border border-line bg-field p-3 text-[15px] outline-none focus:border-green" />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={saveNote} disabled={saving}>{saving ? 'Saving…' : 'Save note'}</Button>
          {row.email && <Button size="sm" variant="outline" icon="mail" href={'mailto:' + row.email}>Email</Button>}
          {profileHref && <Button size="sm" variant="outline" href={profileHref}>Public profile</Button>}
          <Link href={'/talent/' + row.id} className="inline-flex h-9 items-center rounded-full border border-line px-3.5 text-[13px] font-semibold">In-app profile</Link>
          {row.suspended
            ? <button type="button" className="ml-auto text-sm font-semibold text-green-ink" onClick={async () => { if (await unsuspend(row.id)) { onChanged(); onClose() } }}>Lift suspension</button>
            : <button type="button" className="ml-auto text-sm font-semibold text-red" onClick={async () => { if (await suspend(row.id, nameOf(row))) { onChanged(); onClose() } }}>Suspend</button>}
        </div>
      </div>
    </Sheet>
  )
}

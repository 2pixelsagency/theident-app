'use client'

import { useState } from 'react'
import { Card, ListRow, Sheet, toast } from './ui'
import { supabase } from '@/lib/supabase'
import { signOutAndReset } from '@/lib/rc/onboarding'

const authHeaders = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') }
}

// Settings → Privacy: download everything we hold, or delete the account for good
export default function AccountData() {
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')

  const download = async () => {
    setBusy('export')
    try {
      const res = await fetch('/api/account/export', { method: 'POST', headers: await authHeaders() })
      if (!res.ok) throw new Error()
      const url = URL.createObjectURL(await res.blob())
      const a = Object.assign(document.createElement('a'), { href: url, download: 'the-ident-my-data.json' })
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast('Your data is downloading')
    } catch { toast('Couldn’t prepare your data. Please try again.') }
    setBusy(null)
  }

  const remove = async () => {
    setBusy('delete')
    const res = await fetch('/api/account/delete', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ confirm: 'DELETE' }) })
    const j = await res.json().catch(() => ({}))
    if (res.ok && j.deleted) {
      await signOutAndReset().catch(() => {})
      window.location.href = '/welcome?deleted=1'
      return
    }
    setBusy(null)
    toast(j.message || 'Couldn’t delete your account. Please try again.')
  }

  return (
    <>
      <Card className="divide-y divide-line overflow-hidden">
        <ListRow icon="download" title={busy === 'export' ? 'Preparing your data…' : 'Download my data'} sub="Everything we hold about you, in one file" onClick={busy ? undefined : download} chevron={false} />
        <ListRow icon="trash" title="Delete account" sub="Permanently remove your profile and data" onClick={() => { setTyped(''); setOpen(true) }} danger />
      </Card>

      <Sheet open={open} onClose={() => busy !== 'delete' && setOpen(false)} title="Delete your account?"
        footer={<button type="button" disabled={typed.trim().toUpperCase() !== 'DELETE' || busy === 'delete'} onClick={remove} className="h-[52px] w-full rounded-full bg-red text-[16px] font-semibold text-white transition-opacity disabled:opacity-40">{busy === 'delete' ? 'Deleting…' : 'Delete my account'}</button>}>
        <div className="space-y-3 text-[15px] leading-relaxed text-muted-strong">
          <p>This can’t be undone. We’ll permanently delete:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>your profile, headshots, showreels and CV</li>
            <li>your applications, castings, diary and messages</li>
            <li>any roles you’ve posted and their applicants</li>
          </ul>
          <p>Any membership is cancelled straight away. Want a copy first? Use <b className="text-ink">Download my data</b>.</p>
          <label className="block pt-2">
            <span className="text-[13px] font-semibold text-ink">Type DELETE to confirm</span>
            <input value={typed} onChange={e => setTyped(e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              className="mt-1.5 h-12 w-full rounded-[12px] border border-line bg-surface px-4 text-[16px] tracking-[0.06em] outline-none focus:border-red" />
          </label>
        </div>
      </Sheet>
    </>
  )
}

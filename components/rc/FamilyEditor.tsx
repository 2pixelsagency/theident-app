'use client'

import { useState } from 'react'
import Icon from './Icon'
import { Avatar, Card, Field, toast } from './ui'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/rc/useAsync'
import { fullName } from '@/lib/rc/format'
import type { Person } from '@/lib/rc/profile'

const COLS = 'id, first_name, last_name, slug, picture_url, what_i_do'

// "Family on The Ident": people you choose to show beside your public profile (siblings, parents, partners in the business)
export default function FamilyEditor({ uid }: { uid: string }) {
  const [q, setQ] = useState('')
  const { data: family, mutate } = useAsync(async () => {
    const { data } = await supabase.from('profile_links').select('other:profiles!profile_links_other_id_fkey(' + COLS + ')').eq('profile_id', uid).order('created_at')
    return ((data || []) as unknown as { other: Person | null }[]).map(f => f.other).filter((x): x is Person => !!x)
  }, [uid])
  const term = q.trim()
  const { data: results } = useAsync(async () => {
    if (term.length < 2) return []
    const like = '%' + term.replace(/[%_,()]/g, '') + '%'
    const { data } = await supabase.from('profiles').select(COLS).neq('id', uid).not('slug', 'is', null)
      .or(`first_name.ilike.${like},last_name.ilike.${like}`).limit(6)
    return (data || []) as Person[]
  }, [term, uid])

  const add = async (p: Person) => {
    const { error } = await supabase.from('profile_links').insert({ profile_id: uid, other_id: p.id, relation: 'family' })
    if (error && error.code !== '23505') { toast('Couldn’t add ' + (p.first_name || 'them')); return }
    mutate(f => [...(f || []).filter(x => x.id !== p.id), p]); setQ('')
  }
  const remove = async (p: Person) => {
    const { error } = await supabase.from('profile_links').delete().eq('profile_id', uid).eq('other_id', p.id)
    if (error) { toast('Couldn’t remove that'); return }
    mutate(f => (f || []).filter(x => x.id !== p.id))
  }

  return (
    <section id="family" className="scroll-mt-4">
      <h2 className="text-[18px]">Family on The Ident</h2>
      <p className="mb-3 mt-0.5 text-[13px] text-muted">Shown beside your public profile. People you’ve shared a stage with are added for you from matching credits.</p>
      {(family || []).length > 0 && (
        <Card className="mb-3 divide-y divide-line overflow-hidden">
          {family!.map(p => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar src={p.picture_url} name={fullName(p)} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{fullName(p)}</span>{p.what_i_do && <span className="block truncate text-[13px] text-muted">{p.what_i_do}</span>}</span>
              <button type="button" onClick={() => remove(p)} aria-label={'Remove ' + fullName(p)} className="inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-chip"><Icon name="x" className="size-4" /></button>
            </div>
          ))}
        </Card>
      )}
      <Field icon="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name to add family" aria-label="Search people" />
      {(results || []).filter(r => !(family || []).some(f => f.id === r.id)).length > 0 && (
        <Card className="mt-2 divide-y divide-line overflow-hidden">
          {results!.filter(r => !(family || []).some(f => f.id === r.id)).map(p => (
            <button key={p.id} type="button" onClick={() => add(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <Avatar src={p.picture_url} name={fullName(p)} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{fullName(p)}</span>{p.what_i_do && <span className="block truncate text-[13px] text-muted">{p.what_i_do}</span>}</span>
              <span className="text-[13px] font-semibold text-green-ink">Add</span>
            </button>
          ))}
        </Card>
      )}
    </section>
  )
}

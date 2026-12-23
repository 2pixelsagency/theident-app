'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Icon from '@/components/rc/Icon'
import VideoEditor from '@/components/rc/VideoEditor'
import { BackHeader, Button, PageLoading, Sheet, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { uploadDone } from '@/lib/rc/uploadDone'
import type { Reel } from '@/lib/rc/profile'

// Your Ident: a short hello to camera — the first thing casting watches on your profile.
const TIPS = [
  ['Say who you are', 'Your name, where you’re based, your playing range — and your agent, if you have one.'],
  ['Talk, don’t perform', 'Speak the way you would walking into the room. No monologue, no script.'],
  ['Frame it simply', 'Chest up, camera at eye level, facing a window for soft light. Plain wall behind you.'],
  ['Keep it short', '30 to 60 seconds. Record in landscape somewhere quiet.'],
  ['Leave them wanting more', 'Something you love about the work, or what you’re up to right now.'],
] as const

export default function IdentPage() {
  const { id: uid } = useMe()
  const router = useRouter()
  const record = useRef<HTMLInputElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const { data, loading, mutate } = useAsync(async () => {
    const { data } = await supabase.from('reels').select('id, label, url, sort_order, poster_url, duration_s, kind').eq('profile_id', uid).eq('kind', 'ident').maybeSingle()
    return { ident: data as Reel | null }
  }, [uid])

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('video/')) { toast('Choose a video'); return }
    setFile(f)
  }

  // Save as the member's Ident (replacing any earlier one)
  const saveRow = async (v: { url?: string; poster_url: string | null; duration_s: number }) => {
    if (!v.url) return false
    await supabase.from('reels').update({ kind: null }).eq('profile_id', uid).eq('kind', 'ident')
    const { data: row, error } = await supabase.from('reels').insert({ profile_id: uid, label: 'My Ident', url: v.url, poster_url: v.poster_url, duration_s: v.duration_s, kind: 'ident', sort_order: -1 })
      .select('id, label, url, sort_order, poster_url, duration_s, kind').single()
    if (error || !row) return false
    mutate(() => ({ ident: row as Reel }))
    return true
  }
  const save = async (v: { url?: string; poster_url: string | null; duration_s: number }) => {
    const ok = await saveRow(v)
    setFile(null)
    if (!ok) { toast('Couldn’t save your Ident — try again'); return }
    uploadDone(uid, 'Your Ident is live', 'Casting will see it first on your profile.', '/me')
  }

  if (loading || !data) return <><BackHeader title="Your Ident" /><PageLoading /></>
  const { ident } = data

  return (
    <>
      <BackHeader title="Your Ident" />
      <div className="space-y-4 px-4 pb-12">
        <section className="overflow-hidden rounded-[24px] bg-forest text-bg">
          {ident ? (
            <video src={ident.url} poster={ident.poster_url || undefined} controls playsInline preload="metadata" className="aspect-video w-full bg-dark object-cover" />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-forest-raised"><Icon name="video" className="size-6" /></span>
              <p className="text-[15px] text-on-dark-muted">No Ident yet</p>
            </div>
          )}
          <div className="p-5">
            <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.02em] text-bg">{ident ? 'Your Ident is live' : 'Introduce yourself to casting'}</h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-on-dark-muted">An Ident is a short hello to camera — just you, being you. It plays first on your profile, before your showreel.</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => record.current?.click()} className="flex h-12 items-center justify-center gap-2 rounded-full bg-bg text-[15px] font-semibold text-ink"><Icon name="video" className="size-[18px]" />{ident ? 'Record again' : 'Record now'}</button>
              <button type="button" onClick={() => upload.current?.click()} className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/25 text-[15px] font-semibold text-bg"><Icon name="upload" className="size-[18px]" />Upload</button>
            </div>
            <input ref={record} type="file" accept="video/*" capture="user" className="hidden" onChange={pick} />
            <input ref={upload} type="file" accept="video/*" className="hidden" onChange={pick} />
          </div>
        </section>

        <section className="rounded-[24px] border border-line-soft bg-surface p-5">
          <h2 className="text-[18px]">Tips for a great Ident</h2>
          <ol className="mt-4 space-y-4">
            {TIPS.map(([title, body], k) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sand text-[13px] font-semibold">{k + 1}</span>
                <span><span className="block text-[15px] font-semibold">{title}</span><span className="block text-[14px] leading-relaxed text-muted-strong">{body}</span></span>
              </li>
            ))}
          </ol>
        </section>

        {/* From the casting side — the video goes here when it's recorded */}
        <section className="flex items-center gap-4 rounded-[24px] border border-line-soft bg-surface p-5">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-[16px] bg-sand"><Icon name="play" className="size-5 fill-current" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">Coming soon</span>
            <span className="block text-[15px] font-semibold">Stuart Burt on what casting wants to hear</span>
          </span>
        </section>

        {ident && <Button full variant="outline" onClick={() => router.push('/me')}>See it on your profile</Button>}
      </div>

      <Sheet open={!!file} onClose={() => setFile(null)} title="Trim your Ident">
        {file && <VideoEditor key={file.name + file.size} uid={uid} source={file} onCancel={() => setFile(null)} onDone={save}
          background={{ label: 'Your Ident', kind: 'ident', finish: saveRow, onQueued: () => setFile(null), done: { title: 'Your Ident is live', body: 'Casting will see it first on your profile.', url: '/me' } }} />}
      </Sheet>
    </>
  )
}

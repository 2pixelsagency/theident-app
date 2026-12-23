'use client'

import { useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'
import { uploadDone } from './uploadDone'
import { REEL_UPLOAD_MAX, fileExt, recorderType, transcode } from './media'

// Big videos are prepared and uploaded in the background so the member can carry on (finish sign-up,
// keep editing their profile). The work runs in this browser tab, so it survives moving around the app
// but not closing the tab — we warn before that. When it's done: in-app toast + notification (push) + email.
export type SavedVideo = { url?: string; poster_url: string | null; duration_s: number }
export type VideoJob = { id: string; label: string; stage: 'optimising' | 'uploading' | 'done' | 'error'; progress: number; error?: string }

let jobs: VideoJob[] = []
const listeners = new Set<() => void>()
const emit = () => { jobs = [...jobs]; listeners.forEach(l => l()) }
const patch = (id: string, p: Partial<VideoJob>) => { jobs = jobs.map(j => (j.id === id ? { ...j, ...p } : j)); emit() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const EMPTY: VideoJob[] = []

export const useVideoJobs = () => useSyncExternalStore(subscribe, () => jobs, () => EMPTY)
export const dismissVideoJob = (id: string) => { jobs = jobs.filter(j => j.id !== id); emit() }
const running = () => jobs.some(j => j.stage === 'optimising' || j.stage === 'uploading')

// Resolves once nothing is uploading (e.g. before leaving for Stripe checkout)
export function waitForVideoJobs() {
  return new Promise<void>(res => {
    if (!running()) return res()
    const off = subscribe(() => { if (!running()) { off(); res() } })
  })
}

// "Leave this page?" while a video is still on its way
const guard = (e: BeforeUnloadEvent) => { if (running()) { e.preventDefault(); e.returnValue = '' } }

// Upload with progress (supabase-js has no upload progress)
async function put(bucket: string, path: string, file: Blob, onProgress: (p: number) => void) {
  const { data: { session } } = await supabase.auth.getSession()
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', process.env.NEXT_PUBLIC_SUPABASE_URL + '/storage/v1/object/' + bucket + '/' + path)
    xhr.setRequestHeader('Authorization', 'Bearer ' + (session?.access_token || ''))
    xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4')
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total) }
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(Object.assign(new Error('upload ' + xhr.status), { status: xhr.status, body: xhr.responseText })))
    xhr.onerror = () => reject(new Error('network'))
    xhr.send(file)
  })
}
const tooBig = (e: unknown) => { const x = e as { status?: number; body?: string }; return x.status === 413 || /exceeded|too large|maximum allowed size/i.test(x.body || '') }

export function startVideoJob(o: {
  uid: string; label: string; file: File; src: string; start: number; end: number; duration: number; posterUrl: string | null
  kind: 'showreel' | 'ident'
  finish: (v: SavedVideo) => Promise<boolean> // save the row; false = couldn't
  done: { title: string; body: string; url: string }
}) {
  const id = Math.random().toString(36).slice(2)
  const whole = o.start <= 0.25 && o.end >= o.duration - 0.25
  const direct = whole && o.file.size <= REEL_UPLOAD_MAX && /^video\/(mp4|webm|quicktime)$/.test(o.file.type)
  jobs = [...jobs, { id, label: o.label, stage: direct ? 'uploading' : 'optimising', progress: 0 }]; emit()
  if (typeof window !== 'undefined' && jobs.length === 1) window.addEventListener('beforeunload', guard)

  const optimise = async () => {
    if (!recorderType()) throw new Error('This browser can’t optimise video — try Chrome or Safari, or upload a shorter clip')
    patch(id, { stage: 'optimising', progress: 0 })
    let out = await transcode(o.src, o.start, o.end, p => patch(id, { progress: p }))
    if (out.size > REEL_UPLOAD_MAX) out = await transcode(o.src, o.start, o.end, p => patch(id, { progress: p }), undefined, 0.8)
    return out
  }

  ;(async () => {
    try {
      let file: File = direct ? o.file : await optimise()
      const up = async (f: File) => {
        patch(id, { stage: 'uploading', progress: 0 })
        const path = o.uid + '/reel-' + Date.now() + '.' + fileExt(f)
        await put('reels', path, f, p => patch(id, { progress: p }))
        return supabase.storage.from('reels').getPublicUrl(path).data.publicUrl
      }
      let url: string
      try { url = await up(file) } catch (e) {
        // Storage limit lower than expected: optimise it down and try once more
        if (!direct || !tooBig(e)) throw e
        file = await optimise(); url = await up(file)
      }
      const saved = await o.finish({ url, poster_url: o.posterUrl, duration_s: Math.round(o.end - o.start) })
      if (!saved) throw new Error('Uploaded, but couldn’t add it to your profile — try again')
      patch(id, { stage: 'done', progress: 1 })
      uploadDone(o.uid, o.done.title, o.done.body, o.done.url).catch(() => {})
      // Email too, in case they've left the app
      const { data: { session } } = await supabase.auth.getSession()
      fetch('/api/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') }, body: JSON.stringify({ type: 'video_ready', kind: o.kind }) }).catch(() => {})
      setTimeout(() => dismissVideoJob(id), 8000)
    } catch (e) {
      patch(id, { stage: 'error', error: (e as Error).message?.startsWith('upload') || (e as Error).message === 'network' ? 'Upload failed — check your connection and add it again' : (e as Error).message || 'Something went wrong' })
    } finally {
      if (!running() && typeof window !== 'undefined') window.removeEventListener('beforeunload', guard)
      if (o.src.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(o.src), 1000)
    }
  })()
  return id
}

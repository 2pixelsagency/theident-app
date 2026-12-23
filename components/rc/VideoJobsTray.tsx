'use client'

import { useState } from 'react'
import Icon from './Icon'
import { cx } from './ui'
import { dismissVideoJob, useVideoJobs, type VideoJob } from '@/lib/rc/videoJobs'

// Bottom-right badge while a video is being prepared or uploaded in the background. A ring fills as it
// goes; tap for details. Sits above the phone tab bar; on desktop it's in the corner.
const R = 15, C = 2 * Math.PI * R

function Ring({ job }: { job: VideoJob }) {
  const p = job.stage === 'done' ? 1 : job.progress
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-10 -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={R} fill="none" strokeWidth="3" className="stroke-forest-raised" />
        {job.stage !== 'error' && <circle cx="18" cy="18" r={R} fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-lime transition-[stroke-dashoffset] duration-500" strokeDasharray={C} strokeDashoffset={C * (1 - p)} />}
      </svg>
      <Icon name={job.stage === 'done' ? 'check' : job.stage === 'error' ? 'alert' : 'download'} className={cx('size-4', job.stage === 'error' ? 'text-blossom' : 'text-lime', job.stage !== 'done' && job.stage !== 'error' && 'animate-pulse')} />
    </span>
  )
}

const line = (j: VideoJob) => j.stage === 'done' ? 'Ready — it’s on your profile'
  : j.stage === 'error' ? j.error || 'Something went wrong'
  : (j.stage === 'optimising' ? 'Optimising' : 'Uploading') + ' · ' + Math.round(j.progress * 100) + '%'

export default function VideoJobsTray() {
  const jobs = useVideoJobs()
  const [open, setOpen] = useState(false)
  if (!jobs.length) return null
  const lead = jobs.find(j => j.stage === 'optimising' || j.stage === 'uploading') || jobs[jobs.length - 1]
  const active = jobs.some(j => j.stage === 'optimising' || j.stage === 'uploading')

  return (
    <div className="pointer-events-none fixed bottom-[calc(96px+env(safe-area-inset-bottom))] right-4 z-[310] flex flex-col items-end gap-2 lg:bottom-6 lg:right-6">
      {open && (
        <div role="dialog" aria-label="Video uploads" className="pointer-events-auto w-[300px] rounded-[20px] bg-forest p-4 text-bg shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]">
          <ul className="space-y-3">
            {jobs.map(j => (
              <li key={j.id} className="flex items-center gap-3">
                <Ring job={j} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{j.label}</span><span className="block text-[12px] text-on-dark-muted">{line(j)}</span></span>
                {(j.stage === 'done' || j.stage === 'error') && <button type="button" onClick={() => dismissVideoJob(j.id)} aria-label="Dismiss" className="text-on-dark-muted hover:text-bg"><Icon name="x" className="size-4" /></button>}
              </li>
            ))}
          </ul>
          {active && <p className="mt-3 border-t border-forest-raised pt-3 text-[12px] leading-relaxed text-on-dark-muted">Carry on using The Ident — keep this tab open until it’s done. We’ll email you when it’s ready.</p>}
        </div>
      )}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={lead.label + ': ' + line(lead)}
        className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-forest py-1.5 pl-1.5 pr-4 text-bg shadow-[0_16px_40px_-16px_rgb(0_0_0/0.6)] animate-[rc-step-in_.3s_ease-out]">
        <Ring job={lead} />
        <span className="text-left leading-tight"><span className="block text-[13px] font-semibold">{lead.stage === 'done' ? 'Video ready' : lead.stage === 'error' ? 'Video didn’t upload' : lead.stage === 'optimising' ? 'Optimising video' : 'Uploading video'}</span>
          <span className="block text-[11px] text-on-dark-muted">{lead.stage === 'optimising' || lead.stage === 'uploading' ? Math.round(lead.progress * 100) + '%' + (jobs.length > 1 ? ' · ' + jobs.length + ' videos' : '') : 'Tap for details'}</span></span>
      </button>
    </div>
  )
}

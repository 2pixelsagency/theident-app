'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Icon from './Icon'
import LogoMark from '@/components/LogoMark'
import { toast } from './ui'
import { enablePush, pushState, type PushState } from '@/lib/rc/push'
import { biometry, bioOn, setBioOn, unlock, type Bio } from '@/lib/rc/biometric'
import { TOUR_KEY, startTour } from './Tour'

// First time in the app on this device: a short full-screen setup before the tour —
// 1) turn on notifications, 2) (performers) set role preferences so "My roles" is right from day one.
export const SETUP_KEY = 'ident.setup-v1'
type Step = 'push' | 'ios' | 'bio' | 'prefs'

const seen = () => { try { return !!localStorage.getItem(SETUP_KEY) } catch { return true } }

export default function SetupFlow({ caster }: { caster: boolean }) {
  const router = useRouter()
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const [bioLabel, setBioLabel] = useState('Face ID')

  useEffect(() => {
    if (seen()) return
    let live = true
    Promise.all([pushState(), biometry()]).then(([s, bio]: [PushState, Bio]) => {
      if (!live) return
      const list: Step[] = []
      if (s === 'off') list.push('push')
      else if (s === 'ios-install') list.push('ios')
      // In the App Store / Play app: offer Face ID (or fingerprint) to open The Ident
      if (bio.available && !bioOn()) { list.push('bio'); setBioLabel(bio.label) }
      if (!caster) list.push('prefs')
      if (list.length) setSteps(list)
      else finish()
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caster])

  function finish(go?: string) {
    try { localStorage.setItem(SETUP_KEY, '1') } catch { /* private mode */ }
    setSteps(null)
    if (go) router.push(go)
    else { let tour = true; try { tour = !localStorage.getItem(TOUR_KEY) } catch { /* */ } if (tour) setTimeout(startTour, 300) }
  }
  const next = () => (steps && i < steps.length - 1 ? setI(i + 1) : finish())

  if (!steps) return null
  const step = steps[i]

  const useBio = async () => {
    setBusy(true)
    if (await unlock('Use ' + bioLabel + ' to open The Ident')) { setBioOn(true); toast(bioLabel + ' is on') }
    setBusy(false); next()
  }
  const allow = async () => {
    setBusy(true)
    try {
      const s = await enablePush()
      if (s === 'on') toast('Notifications on')
      else if (s === 'denied') toast('Blocked — you can allow notifications in your phone settings')
    } catch { toast('Couldn’t turn on notifications') }
    setBusy(false); next()
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="setup-title" className="fixed inset-0 z-[320] flex h-dvh flex-col bg-forest text-bg">
      <div className="flex items-center justify-between px-6 pt-[max(20px,env(safe-area-inset-top))]">
        <LogoMark className="size-6 text-bg" />
        <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-on-dark-muted">Setup · {i + 1} of {steps.length}</span>
      </div>

      <div key={step} className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col overflow-y-auto overscroll-contain px-6 pb-6 pt-8 animate-[rc-step-in_.35s_ease-out]">
        {step === 'bio' ? (
          <>
            <h1 id="setup-title" className="text-center font-display text-[30px] font-bold leading-tight tracking-[-0.03em] text-bg">Open with {bioLabel}</h1>
            <p className="mt-3 text-center text-[16px] leading-relaxed text-on-dark-muted">Keep your castings, messages and earnings private. The Ident asks for {bioLabel} when you open it — no password to type.</p>
            <div className="mx-auto mt-12 flex size-28 items-center justify-center rounded-[32px] bg-forest-raised"><Icon name="lock" className="size-12" /></div>
          </>
        ) : step === 'prefs' ? (
          <>
            <h1 id="setup-title" className="text-center font-display text-[30px] font-bold leading-tight tracking-[-0.03em] text-bg">Your role preferences</h1>
            <p className="mt-3 text-center text-[16px] leading-relaxed text-on-dark-muted">Tell us the work you want — theatre, screen, dance, where you’ll travel — and <span className="font-semibold text-bg">My roles</span> only shows roles that fit you.</p>
            <ul className="mt-10 space-y-2.5">
              {[['sliders', 'Type of work and roles'], ['pin', 'Where you’ll work'], ['card', 'Paid work only, if you like'], ['user', 'Playing age and gender from your profile']].map(([icon, label]) => (
                <li key={label} className="flex items-center gap-3 rounded-[16px] bg-forest-raised px-4 py-3.5 text-[15px] font-medium">
                  <Icon name={icon} className="size-5 text-on-dark-muted" />{label}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h1 id="setup-title" className="text-center font-display text-[30px] font-bold leading-tight tracking-[-0.03em] text-bg">{caster ? 'Never miss an applicant' : 'Don’t miss a casting'}</h1>
            <p className="mt-3 text-center text-[16px] leading-relaxed text-on-dark-muted">
              {caster ? 'Get an alert the moment someone applies or replies.' : 'Turn on notifications for new roles that match you, self-tape requests, recalls and bookings — the moment they happen.'}
            </p>
            {/* What they'll look like */}
            <div className="mt-10 space-y-2.5" aria-hidden="true">
              {(caster
                ? [['New applicant', 'Maya C. applied for Ensemble'], ['Self-tape received', 'A tape is ready to review'], ['Message', 'Thanks — free for the recall Thursday']]
                : [['New role for you', 'Ensemble · Theatre · London'], ['Self-tape request', 'Send your tape by Thursday'], ['You’re pencilled', 'Held for 20–24 December']]
              ).map(([title, body], k) => (
                <div key={title} className="flex items-center gap-3 rounded-[18px] bg-white/90 px-3.5 py-3 text-ink shadow-[0_10px_30px_-14px_rgb(0_0_0/0.5)]" style={{ opacity: 1 - k * 0.18, transform: `scale(${1 - k * 0.03})` }}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-forest text-bg"><LogoMark className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between text-[13px]"><span className="font-semibold">The Ident</span><span className="text-muted">now</span></span>
                    <span className="block truncate text-[14px] font-medium">{title}</span>
                    <span className="block truncate text-[13px] text-muted-strong">{body}</span>
                  </span>
                </div>
              ))}
            </div>
            {step === 'ios' && (
              <p className="mt-6 rounded-[16px] bg-forest-raised px-4 py-3 text-[14px] leading-relaxed text-on-dark-muted">On iPhone, add The Ident to your Home Screen first: tap <Icon name="share" className="inline size-4 align-[-2px]" /> <b className="text-bg">Share</b> in Safari, then <b className="text-bg">Add to Home Screen</b>, and open it from there.</p>
            )}
          </>
        )}
      </div>

      <div className="mx-auto w-full max-w-[420px] shrink-0 space-y-3 px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-3">
        {step === 'push' && <button type="button" onClick={allow} disabled={busy} className="h-[54px] w-full rounded-full bg-bg text-[16px] font-semibold text-ink disabled:opacity-60">{busy ? 'Turning on…' : 'Allow notifications'}</button>}
        {step === 'ios' && <button type="button" onClick={next} className="h-[54px] w-full rounded-full bg-bg text-[16px] font-semibold text-ink">Got it</button>}
        {step === 'bio' && <button type="button" onClick={useBio} disabled={busy} className="h-[54px] w-full rounded-full bg-bg text-[16px] font-semibold text-ink disabled:opacity-60">Use {bioLabel}</button>}
        {step === 'prefs' && <button type="button" onClick={() => finish('/preferences?next=/find?view=mine')} className="h-[54px] w-full rounded-full bg-bg text-[16px] font-semibold text-ink">Set my preferences</button>}
        {step !== 'ios' && <button type="button" onClick={next} className="h-12 w-full rounded-full text-[15px] font-semibold text-on-dark-muted">{step === 'prefs' ? 'Update later' : step === 'bio' ? 'Not now' : 'Maybe later'}</button>}
      </div>
    </div>
  )
}

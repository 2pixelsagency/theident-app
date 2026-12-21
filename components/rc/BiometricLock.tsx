'use client'

import { useEffect, useRef, useState } from 'react'
import LogoMark from '@/components/LogoMark'
import { bioOn, biometry, isNativeApp, setBioOn, unlock } from '@/lib/rc/biometric'
import { Toggle } from './ui'
import { signOutAndReset } from '@/lib/rc/onboarding'

// In the app only, when the member has turned it on: Face ID (or fingerprint) to open The Ident,
// and again after it's been in the background for a couple of minutes.
const AWAY_MS = 2 * 60_000

export default function BiometricLock() {
  const [locked, setLocked] = useState(false)
  const [label, setLabel] = useState('Face ID')
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    if (!isNativeApp() || !bioOn()) return
    let live = true
    const ask = async () => {
      if (!live) return
      setLocked(true)
      if (await unlock()) { if (live) setLocked(false) }
    }
    biometry().then(b => { if (!live) return; setLabel(b.label); if (b.available) ask() })
    let remove: (() => void) | undefined
    import('@capacitor/app').then(({ App }) => {
      App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) { hiddenAt.current = Date.now(); return }
        if (hiddenAt.current && Date.now() - hiddenAt.current > AWAY_MS && bioOn()) ask()
        hiddenAt.current = null
      }).then(h => { remove = () => h.remove() })
    })
    return () => { live = false; remove?.() }
  }, [])

  if (!locked) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="Locked" className="fixed inset-0 z-[400] flex flex-col items-center justify-center bg-forest px-8 text-center text-bg">
      <LogoMark className="size-12 text-bg" />
      <p className="mt-6 font-display text-[24px] font-bold tracking-[-0.02em] text-bg">The Ident is locked</p>
      <button type="button" onClick={async () => { if (await unlock()) setLocked(false) }} className="mt-8 h-[52px] w-full max-w-[320px] rounded-full bg-bg text-[16px] font-semibold text-ink">Unlock with {label}</button>
      <button type="button" onClick={() => signOutAndReset()} className="mt-4 h-11 text-[15px] font-semibold text-on-dark-muted">Log out</button>
    </div>
  )
}

// Settings → Security (app only): turn the Face ID / fingerprint lock on or off
export function BiometricSetting() {
  const [bio, setBio] = useState<{ available: boolean; label: string; on: boolean } | null>(null)
  useEffect(() => { let live = true; biometry().then(b => { if (live && b.available) setBio({ ...b, on: bioOn() }) }); return () => { live = false } }, [])
  if (!bio) return null
  const toggle = async (on: boolean) => {
    if (on && !(await unlock('Use ' + bio.label + ' to open The Ident'))) return
    setBioOn(on); setBio({ ...bio, on })
  }
  return (
    <>
      <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Security</p>
      <div className="flex items-center gap-3 rounded-[var(--radius)] border border-line bg-surface px-4 py-3.5 shadow-card">
        <div className="flex-1"><p className="text-[15px] font-medium">Open with {bio.label}</p><p className="text-[13px] text-muted">Ask for {bio.label} when you open the app</p></div>
        <Toggle checked={bio.on} onChange={toggle} label={'Open with ' + bio.label} />
      </div>
    </>
  )
}

'use client'

import { Capacitor } from '@capacitor/core'

// Face ID / Touch ID / fingerprint lock for the App Store and Play Store app (inert on the web).
// The native plugin is loaded only inside the app, so the website bundle never pulls it in.
export const BIO_KEY = 'ident.biometric'
export type Bio = { available: boolean; label: string }

const plugin = async () => (await import('@aparajita/capacitor-biometric-auth')).BiometricAuth

export const isNativeApp = () => typeof window !== 'undefined' && Capacitor.isNativePlatform()

export async function biometry(): Promise<Bio> {
  if (!isNativeApp()) return { available: false, label: 'Face ID' }
  try {
    const { BiometryType } = await import('@aparajita/capacitor-biometric-auth')
    const r = await (await plugin()).checkBiometry()
    const label = r.biometryType === BiometryType.faceId ? 'Face ID' : r.biometryType === BiometryType.touchId ? 'Touch ID'
      : r.biometryType === BiometryType.faceAuthentication ? 'face unlock' : 'fingerprint'
    return { available: r.isAvailable, label }
  } catch { return { available: false, label: 'Face ID' } }
}

export async function unlock(reason = 'Open The Ident'): Promise<boolean> {
  try {
    await (await plugin()).authenticate({ reason, cancelTitle: 'Cancel', allowDeviceCredential: true, androidTitle: 'The Ident', androidSubtitle: reason })
    return true
  } catch { return false }
}

export const bioOn = () => { try { return localStorage.getItem(BIO_KEY) === '1' } catch { return false } }
export const setBioOn = (on: boolean) => { try { if (on) localStorage.setItem(BIO_KEY, '1'); else localStorage.removeItem(BIO_KEY) } catch { /* private mode */ } }

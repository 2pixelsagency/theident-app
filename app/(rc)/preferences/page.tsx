'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Icon from '@/components/rc/Icon'
import { GENDER_NAMES } from '@/components/rc/ProfileView'
import { BackHeader, Button, Chip, Field, PageLoading, StickyActions, Toggle, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { ROLE_TYPES } from '@/lib/rc/jobFilters'
import { loadPrefsProfile, prefsOf, savePrefs, type PrefsProfile, type RolePrefs } from '@/lib/rc/prefs'

// Role preferences: decides what "My roles" on Find shows (and keeps it in sync on every device).
export default function PreferencesPage() {
  const { id } = useMe()
  const { data, loading } = useAsync(async () => {
    const [profile, { data: types }] = await Promise.all([
      loadPrefsProfile(id),
      supabase.from('production_types').select('name').order('name'),
    ])
    return { profile, types: (types || []).map(t => t.name as string) }
  }, [id])
  if (loading || !data) return <><BackHeader title="Role preferences" /><PageLoading /></>
  return <Editor uid={id} profile={data.profile} types={data.types} />
}

function Editor({ uid, profile, types }: { uid: string; profile: PrefsProfile | null; types: string[] }) {
  const router = useRouter()
  const next = useSearchParams().get('next')
  const [p, setP] = useState<RolePrefs>(() => prefsOf(profile))
  const [place, setPlace] = useState('')
  const [saving, setSaving] = useState(false)
  const toggle = (k: 'types' | 'roleTypes' | 'places', v: string) => setP(x => ({ ...x, [k]: x[k].includes(v) ? x[k].filter(y => y !== v) : [...x[k], v] }))
  const addPlace = (v: string) => { const t = v.trim(); if (t && !p.places.some(x => x.toLowerCase() === t.toLowerCase())) setP(x => ({ ...x, places: [...x.places, t] })); setPlace('') }
  const home = profile?.location?.split(',')[0].trim()
  const suggestions = [home, 'London', 'Manchester', 'Leeds', 'Glasgow', 'Bristol', 'Tour'].filter((x, i, a): x is string => !!x && a.indexOf(x) === i && !p.places.includes(x))

  const save = async () => {
    setSaving(true)
    const { error } = await savePrefs(uid, p)
    setSaving(false)
    if (error) { toast('Couldn’t save your preferences'); return }
    toast('Preferences saved')
    router.replace(next || '/find?view=mine')
  }

  const fromProfile = [
    ['Gender', GENDER_NAMES[profile?.gender_id ?? 0]],
    ['Playing age', profile?.minimum_age != null && profile.maximum_age != null ? `${profile.minimum_age}–${profile.maximum_age}` : null],
    ['Height', profile?.height],
    ['Based in', profile?.location],
  ] as const
  const section = 'rounded-[20px] border border-line-soft bg-surface p-4'

  return (
    <>
      <BackHeader title="Role preferences" />
      <div className="space-y-4 px-4">
        <p className="text-[15px] text-muted-strong">Choose the work you want. <span className="font-semibold text-ink">My roles</span> on Find shows only roles that fit.</p>

        <section className={section}>
          <div className="flex items-center justify-between">
            <h2 className="text-[16px]">From your profile</h2>
            <Link href="/me/edit" className="text-[13px] font-semibold text-green-ink">Edit</Link>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[14px]">
            {fromProfile.map(([k, v]) => (
              <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium">{v || <span className="text-faint">Not set</span>}</dd></div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] text-muted">Roles outside your playing age or gender are left out of My roles.</p>
        </section>

        <section className={section}>
          <h2 className="text-[16px]">Type of work</h2>
          <p className="mt-0.5 text-[13px] text-muted">Leave empty for everything.</p>
          <div className="mt-3 flex flex-wrap gap-2">{types.map(t => <Chip key={t} selected={p.types.includes(t)} onClick={() => toggle('types', t)}>{t}</Chip>)}</div>
        </section>

        <section className={section}>
          <h2 className="text-[16px]">Roles</h2>
          <div className="mt-3 flex flex-wrap gap-2">{ROLE_TYPES.map(r => <Chip key={r.value} selected={p.roleTypes.includes(r.value)} onClick={() => toggle('roleTypes', r.value)}>{r.label}</Chip>)}</div>
        </section>

        <section className={section}>
          <h2 className="text-[16px]">Where</h2>
          <p className="mt-0.5 text-[13px] text-muted">Touring and self-tape roles always show.</p>
          {p.places.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{p.places.map(pl => <Chip key={pl} selected onClick={() => toggle('places', pl)}>{pl} <Icon name="x" className="size-3.5" /></Chip>)}</div>}
          <form className="mt-3" onSubmit={e => { e.preventDefault(); addPlace(place) }}>
            <Field icon="pin" value={place} onChange={e => setPlace(e.target.value)} placeholder="Add a town or region" aria-label="Add a place" />
          </form>
          {suggestions.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{suggestions.map(s => <Chip key={s} onClick={() => addPlace(s)}>+ {s}</Chip>)}</div>}
        </section>

        <section className={section + ' flex items-center gap-3'}>
          <div className="flex-1"><h2 className="text-[16px]">Paid work only</h2><p className="text-[13px] text-muted">Hide unpaid and expenses-only roles</p></div>
          <Toggle checked={p.paidOnly} onChange={v => setP(x => ({ ...x, paidOnly: v }))} label="Paid work only" />
        </section>

        <StickyActions>
          <Button full size="lg" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save preferences'}</Button>
        </StickyActions>
      </div>
    </>
  )
}

'use client'

import Link from 'next/link'
import Icon from '@/components/rc/Icon'
import { Avatar, Card, ListRow, Pill } from '@/components/rc/ui'
import { startTour } from '@/components/rc/Tour'
import { useMe } from '@/lib/rc/me'
import { signOutAndReset } from '@/lib/rc/onboarding'
import { fullName } from '@/lib/rc/format'
import { craftTag } from '@/lib/rc/talent'

// App hub: your profile, a grid of everything that isn't a tab, then account bits
export default function MenuPage() {
  const { profile, role } = useMe()
  const caster = role === 'caster'

  const logout = signOutAndReset

  // Everything that isn't a tab, as one compact grid of shortcuts
  // Everything that isn't a tab, grouped so it's quick to scan
  type Tile = { href: string; label: string; icon: string }
  const groups: { title: string; tiles: Tile[] }[] = role === 'agent'
    ? [
        { title: 'Your agency', tiles: [{ href: '/clients', label: 'Clients', icon: 'users' }, { href: '/clients/diary', label: 'Agency diary', icon: 'calendar' }, { href: '/find', label: 'Roles', icon: 'search' }] },
        { title: 'Explore', tiles: [{ href: '/talent', label: 'Find talent', icon: 'user-plus' }, { href: '/whats-on', label: 'What’s on', icon: 'ticket' }, { href: '/classes', label: 'Classes', icon: 'sparkle' }] },
      ]
    : caster
    ? [
        { title: 'Your work', tiles: [{ href: '/diary', label: 'Diary', icon: 'calendar' }, { href: '/postings', label: 'Postings', icon: 'megaphone' }, { href: '/talent', label: 'Talent', icon: 'users' }] },
        { title: 'Explore', tiles: [{ href: '/whats-on', label: 'What’s on', icon: 'ticket' }, { href: '/classes', label: 'Classes', icon: 'sparkle' }, { href: '/digs', label: 'Theatre digs', icon: 'house' }] },
      ]
    : [
        { title: 'Your work', tiles: [{ href: '/preferences', label: 'Role preferences', icon: 'sliders' }, { href: '/diary', label: 'Diary', icon: 'calendar' }, { href: '/money', label: 'Earnings', icon: 'pound' }] },
        { title: 'Grow', tiles: [{ href: '/blocks', label: 'Goals', icon: 'target' }, { href: '/todo', label: 'To do', icon: 'check-square' }, { href: '/classes', label: 'Classes', icon: 'sparkle' }] },
        { title: 'Out and about', tiles: [{ href: '/whats-on', label: 'What’s on', icon: 'ticket' }, { href: '/digs', label: 'Theatre digs', icon: 'house' }, { href: '/talent', label: 'People', icon: 'users' }] },
      ]
  const extras: Tile[] = role === 'performer' ? [{ href: '/postings', label: 'Side hustles you’ve posted', icon: 'megaphone' }, { href: '/agent', label: 'Your agent', icon: 'users' }] : []

  return (
    <div className="px-4 pb-8 pt-[max(12px,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[24px] font-bold tracking-[-0.03em]">More</h1>
        <Link href="/settings" aria-label="Settings" className="inline-flex size-10 items-center justify-center rounded-full text-ink active:opacity-60"><Icon name="settings" className="size-[22px]" /></Link>
      </div>

      <Link href="/me" data-tour="more-profile" className="mt-3 flex items-center gap-3 rounded-[var(--radius)] bg-dark p-3.5 text-white">
        <Avatar src={profile?.picture_url} name={fullName(profile)} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{profile?.first_name || 'Your profile'}</span>
          <span className="block truncate text-[13px] text-white/60">{caster ? profile?.company_name || 'Casting' : [profile && craftTag(profile), profile?.location?.split(',')[0]].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="text-[13px] font-semibold text-lime">View profile ›</span>
      </Link>

      <div data-tour="more-grid" className="mt-2">
        {groups.map(g => (
          <section key={g.title} className="mt-5">
            <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">{g.title}</h2>
            <ul className="grid grid-cols-3 gap-2.5">
              {g.tiles.map(t => (
                <li key={t.href}>
                  <Link href={t.href} className="flex h-[84px] flex-col items-center justify-center gap-2 rounded-[16px] border border-line-soft bg-surface px-1 text-center text-[12.5px] font-semibold leading-tight shadow-card transition-transform active:scale-[.97]">
                    <span className="flex size-9 items-center justify-center rounded-full bg-mint text-forest"><Icon name={t.icon} className="size-[19px]" strokeWidth={1.8} /></span>
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {extras.length > 0 && (
          <ul className="mt-5 divide-y divide-line-soft overflow-hidden rounded-[16px] border border-line-soft bg-surface">
            {extras.map(t => (
              <li key={t.href}><Link href={t.href} className="flex items-center gap-3 px-4 py-3.5 text-[15px] font-medium"><Icon name={t.icon} className="size-5 text-muted" /><span className="flex-1">{t.label}</span><Icon name="chevron-right" className="size-4 text-faint" /></Link></li>
            ))}
          </ul>
        )}
      </div>

      <Card className="mt-5 divide-y divide-line overflow-hidden">
        <ListRow icon="shield-check" title="ID verification" right={profile?.is_verified ? <Pill tone="green">Verified</Pill> : <span className="text-sm text-muted">Get verified</span>} href={profile?.is_verified ? undefined : '/help'} />
        <ListRow icon="sparkle" title="Take the tour" onClick={startTour} />
        <ListRow icon="help" title="Help & support" href="/help" />
      </Card>

      <button type="button" onClick={logout} className="mt-5 w-full text-center text-[15px] font-medium text-red">Log out</button>
    </div>
  )
}

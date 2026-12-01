'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import AgentDock from './AgentDock'
import { VerifiedTick } from './JobCard'
import { Avatar, cx, toast } from './ui'
import { GENDER_NAMES, HeroMedia, SkillGroups } from './ProfileView'
import { fullName } from '@/lib/rc/format'
import { craftTag, graduateLabel, playingAge } from '@/lib/rc/talent'
import type { Credit, FullProfileData, Person, Reel } from '@/lib/rc/profile'

// The public profile on the website (theident.me/performers/<slug>). Built like a working actor's page,
// not a landing page: a photo-led card on the left, their Ident (a hello to camera) in the middle with
// the work underneath, and the people around them on the right. White cards on paper, one green, no effects.
export default function PortfolioProfile({ data, onShare }: { data: FullProfileData; onShare: () => void }) {
  const p = data.profile!
  const { reels, skills, credits, brands, testimonials, gallery, training, hair, eyes, connected, shared } = data
  const name = fullName(p) || 'Performer'
  const first = p.first_name || name.split(' ')[0]
  const craft = craftTag(p)
  const grad = graduateLabel(p)
  const ident = reels.find(r => r.kind === 'ident') || null
  const lead = ident || reels[0] || null
  const otherReels = reels.filter(r => r.id !== lead?.id)
  const [busy, setBusy] = useState(false)

  const downloadCv = async () => {
    setBusy(true)
    try { const { downloadCv } = await import('@/lib/rc/cv'); await downloadCv(data) } catch { toast('Couldn’t create the CV — try again') }
    setBusy(false)
  }

  const years = credits.map(c => Number(c.year)).filter(y => y > 1950)
  const since = years.length ? Math.min(...years) : null
  const facts = ([
    ['Playing age', playingAge(p)], ['Height', p.height], ['Based in', p.location], ['Also works from', p.extra_locations?.join(', ')],
    ['Gender', GENDER_NAMES[p.gender_id ?? 0]], ['Eyes', eyes.find(e => e.id === p.eye_colour_id)?.name],
    ['Hair', [hair.find(h => h.id === p.hair_colour_id)?.name, p.hair_length].filter(Boolean).join(' · ')],
    ['Vocal range', p.vocal_range], ['Nationality', p.nationalities?.join(', ')], ['Age', data.age != null && p.show_age ? String(data.age) : null],
  ] as const).filter(([, v]) => !!v) as [string, string][]

  const people = (connected.length > 0 || shared.length > 0) && (
    <>
      {connected.length > 0 && <PeopleCard title={first + '’s connections'} people={connected} />}
      {shared.length > 0 && <PeopleCard title="Shared the stage with" people={shared} withProduction />}
    </>
  )

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-[92px] md:px-6 md:pt-[108px]">
      <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)_280px] lg:gap-6">
        {/* ---------- Left: who they are ---------- */}
        <aside className="space-y-5 lg:sticky lg:top-24">
          <div className={card + ' p-2.5'}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] bg-sand">
              {p.picture_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={p.picture_url} alt={name + ' headshot'} className="size-full object-cover" />
                : <div className="flex size-full items-center justify-center"><Avatar name={name} size={120} /></div>}
              {p.availability_status === 'available' && (
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-ink backdrop-blur"><span className="size-1.5 rounded-full bg-green" />Available</span>
              )}
            </div>
            <div className="px-3 pb-3 pt-4">
              <h1 className="flex items-center gap-1.5 text-[26px] font-semibold leading-tight tracking-[-0.02em]">{name}{p.is_verified && <VerifiedTick className="size-5" />}</h1>
              <p className="mt-1 text-[15px] text-muted-strong">{[craft, p.location?.split(',')[0]].filter(Boolean).join(' · ')}{p.pronouns ? ' · ' + p.pronouns : ''}</p>
              {(p.pro_verified || grad) && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.pro_verified && <span title={p.pro_verified_via || undefined} className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-[12px] font-medium"><Icon name="shield-check" className="size-3.5" />Verified professional</span>}
                  {grad && <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-[12px] font-medium"><Icon name="graduation-cap" className="size-3.5" />{grad}</span>}
                </div>
              )}
              {(credits.length > 0 || since) && (
                <div className="mt-4 flex gap-5 border-t border-line-soft pt-4 text-[13px] text-muted-strong">
                  {credits.length > 0 && <span><span className="block text-[20px] font-semibold text-ink">{credits.length}</span>credit{credits.length === 1 ? '' : 's'}</span>}
                  {since && new Date().getFullYear() - since > 0 && <span><span className="block text-[20px] font-semibold text-ink">{new Date().getFullYear() - since}+</span>years working</span>}
                  {skills.length > 0 && <span><span className="block text-[20px] font-semibold text-ink">{skills.length}</span>skills</span>}
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <Link href="/welcome" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-forest text-[14px] font-semibold text-bg transition hover:bg-forest-raised"><Icon name="chat" className="size-4" />Message</Link>
                <button type="button" onClick={downloadCv} disabled={busy} aria-label="Download CV" title="Download CV" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line-strong px-4 text-[14px] font-semibold transition hover:border-forest disabled:opacity-60"><Icon name="download" className="size-4" />CV</button>
                <button type="button" onClick={onShare} aria-label="Share profile" className="inline-flex size-11 items-center justify-center rounded-full border border-line-strong transition hover:border-forest"><Icon name="share" className="size-4" /></button>
              </div>
            </div>
          </div>

          {facts.length > 0 && (
            <div className={card + ' p-5'}>
              <h2 className={h2}>Details</h2>
              <dl className="mt-3 divide-y divide-line-soft text-[14px]">
                {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
              </dl>
            </div>
          )}
        </aside>

        {/* ---------- Middle: their Ident, then the work ---------- */}
        <main className="min-w-0 space-y-5">
          {lead ? <IdentCard reel={lead} isIdent={!!ident} first={first} name={name} picture={p.picture_url} cover={p.banner_url} />
            : null}

          {(p.summary || p.bio) && (
            <section className={card + ' p-6'}>
              <h2 className={h2}>About</h2>
              {p.summary && <p className="mt-3 text-[17px] font-medium leading-relaxed">{p.summary}</p>}
              {p.bio && <p className="mt-3 whitespace-pre-line text-[15px] leading-[1.75] text-ink/80">{p.bio}</p>}
            </section>
          )}

          {people && <div className="space-y-5 lg:hidden">{people}</div>}

          {credits.length > 0 && <Credits credits={credits} />}

          {otherReels.length > 0 && (
            <section className={card + ' p-6'}>
              <h2 className={h2}>Showreels &amp; tapes</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {otherReels.map(r => (
                  <li key={r.id}>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="group block">
                      <span className="relative block aspect-video overflow-hidden rounded-[16px] bg-dark bg-cover bg-center" style={r.poster_url || p.picture_url ? { backgroundImage: `url(${r.poster_url || p.picture_url})` } : undefined}>
                        <span className="absolute inset-0 bg-dark/15 transition group-hover:bg-dark/5" />
                        <span className="absolute bottom-3 left-3 flex size-10 items-center justify-center rounded-full bg-white text-ink"><Icon name="play" className="size-4 fill-current" /></span>
                      </span>
                      <span className="mt-2 block truncate text-[14px] font-medium">{r.label || 'Showreel'}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(training.length > 0 || skills.length > 0 || (p.is_graduate && p.graduate_school)) && (
            <section className={card + ' grid gap-8 p-6 md:grid-cols-2'}>
              {(training.length > 0 || p.graduate_school) && (
                <div>
                  <h2 className={h2}>Training</h2>
                  <ul className="mt-3 divide-y divide-line-soft">
                    {(training.length ? training : [{ id: 'g', school: p.graduate_school!, course: null, years: p.graduate_year ? String(p.graduate_year) : null }]).map(t => (
                      <li key={t.id} className="py-2.5">
                        <p className="text-[15px] font-medium">{t.school}</p>
                        <p className="text-[13px] text-muted">{[t.course, t.years].filter(Boolean).join(' · ')}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {skills.length > 0 && <div><h2 className={h2}>Skills</h2><div className="mt-3"><SkillGroups skills={skills} plain /></div></div>}
            </section>
          )}

          {gallery.length > 0 && (
            <section className={card + ' p-6'}>
              <h2 className={h2}>Photos</h2>
              <div className="mt-4 columns-2 gap-3 md:columns-3">
                {gallery.map(g => (
                  <a key={g.id} href={g.url} target="_blank" rel="noopener noreferrer" className="mb-3 block overflow-hidden rounded-[14px]" aria-label={'Open photo of ' + name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.url} alt={name + ' — production still or photo'} loading="lazy" className="w-full" />
                  </a>
                ))}
              </div>
            </section>
          )}

          {testimonials.length > 0 && (
            <section className={card + ' p-6'}>
              <h2 className={h2}>What people say</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {testimonials.map(t => (
                  <figure key={t.id} className="rounded-[16px] bg-sand p-5">
                    <blockquote className="text-[15px] leading-relaxed">“{t.quote}”</blockquote>
                    <figcaption className="mt-3 text-[13px] font-semibold">{t.author_name}{t.author_title && <span className="font-normal text-muted"> · {t.author_title}</span>}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {brands.length > 0 && (
            <section className={card + ' p-6'}>
              <h2 className={h2}>Worked with</h2>
              <ul className="mt-3 flex flex-wrap gap-2">{brands.map(b => <li key={b.id} className="rounded-full border border-line-soft px-3.5 py-1.5 text-[14px] font-medium">{b.brand_name}</li>)}</ul>
            </section>
          )}
        </main>

        {/* ---------- Right: the people around them ---------- */}
        <aside className="hidden space-y-5 lg:sticky lg:top-24 lg:block">
          {people}
          <div className="rounded-[24px] bg-forest p-5 text-bg">
            <p className="text-[17px] font-semibold leading-snug">Casting {first}?</p>
            <p className="mt-1 text-[14px] text-on-dark-muted">Message, invite to audition or book through The Ident.</p>
            <Link href="/start?role=caster" className="mt-4 inline-flex h-10 items-center rounded-full bg-bg px-4 text-[14px] font-semibold text-ink">I’m casting</Link>
          </div>
        </aside>
      </div>

      <AgentDock p={p} agents={data.agents} />
    </div>
  )
}

const card = 'rounded-[28px] border border-line-soft bg-surface shadow-[0_1px_0_rgb(0_0_0/0.02),0_20px_40px_-32px_rgb(0_0_0/0.25)]'
const h2 = 'text-[18px] font-semibold tracking-[-0.01em]'

// Their Ident (a hello to camera) plays with sound and controls; without one, the main reel plays muted
function IdentCard({ reel, isIdent, first, name, picture, cover }: { reel: Reel; isIdent: boolean; first: string; name: string; picture: string | null; cover: string | null }) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const file = /\/storage\/v1\/object\/public\/reels\/|\.(mp4|mov|webm|m4v)(\?|$)/i.test(reel.url)
  return (
    <section className={card + ' p-2.5'}>
      <div className="relative aspect-video overflow-hidden rounded-[22px] bg-dark">
        {isIdent && file ? (
          <>
            <video ref={video} src={reel.url} poster={reel.poster_url || picture || undefined} controls={playing} playsInline preload="metadata" className="absolute inset-0 size-full object-cover"
              onPlay={() => setPlaying(true)} aria-label={'Ident — ' + name} />
            {!playing && (
              <button type="button" onClick={() => video.current?.play()} aria-label={'Play ' + first + '’s Ident'}
                className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-dark/50 via-transparent to-transparent">
                <span className="flex size-16 items-center justify-center rounded-full bg-white text-ink shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)] transition hover:scale-105"><Icon name="play" className="ml-0.5 size-6 fill-current" /></span>
              </button>
            )}
          </>
        ) : <HeroMedia reel={reel} cover={cover} headshot={picture} name={name} />}
      </div>
      <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-3.5">
        <p className="text-[15px] font-semibold">{isIdent ? 'Meet ' + first : reel.label || 'Showreel'}</p>
        {isIdent && <span className="text-[13px] text-muted">Ident{reel.duration_s ? ' · ' + Math.round(Number(reel.duration_s)) + 's' : ''}</span>}
      </div>
    </section>
  )
}

function PeopleCard({ title, people, withProduction }: { title: string; people: Person[]; withProduction?: boolean }) {
  const [all, setAll] = useState(false)
  const shown = all ? people : people.slice(0, 5)
  return (
    <section className={card + ' p-5'}>
      <h2 className={h2}>{title}</h2>
      <ul className="mt-3 space-y-1">
        {shown.map(x => (
          <li key={x.id}>
            <Link href={!x.slug ? '#' : x.account_role === 'caster' || x.account_role === 'agent' ? '/' + x.slug : '/performers/' + x.slug} className="-mx-2 flex items-center gap-3 rounded-[14px] px-2 py-2 transition hover:bg-sand">
              <Avatar src={x.picture_url} name={fullName(x)} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{(x.account_role === 'caster' || x.account_role === 'agent') && x.company_name ? x.company_name : fullName(x)}</span>
                <span className="block truncate text-[12px] text-muted">{withProduction && x.production ? x.production : x.what_i_do || 'Performer'}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {people.length > 5 && <button type="button" onClick={() => setAll(a => !a)} className="mt-2 text-[13px] font-semibold text-green-ink">{all ? 'Show fewer' : 'Show all ' + people.length}</button>}
    </section>
  )
}

// Credits as clean rows, one production type at a time (opens on the biggest)
function Credits({ credits }: { credits: Credit[] }) {
  const groups = useMemo(() => credits.reduce<Record<string, Credit[]>>((acc, c) => { const k = c.production_types?.name || 'Other'; (acc[k] ||= []).push(c); return acc }, {}), [credits])
  const names = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length)
  const [tab, setTab] = useState(names[0])
  const [all, setAll] = useState(false)
  const list = groups[tab] || []
  const shown = all ? list : list.slice(0, 8)
  return (
    <section className={card + ' p-6'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={h2}>Credits</h2>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Credit types">
          {names.map(n => (
            <button key={n} type="button" role="tab" aria-selected={tab === n} onClick={() => { setTab(n); setAll(false) }}
              className={cx('rounded-full px-3 py-1.5 text-[13px] font-medium transition', tab === n ? 'bg-ink text-bg' : 'bg-sand text-ink hover:bg-sand-2')}>
              {n} <span className="opacity-60">{groups[n].length}</span>
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-3 divide-y divide-line-soft">
        {shown.map(c => (
          <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3">
            <p className="truncate text-[15px] font-medium">{c.title}</p>
            <p className="text-[13px] tabular-nums text-muted">{c.year || ''}</p>
            <p className="col-span-2 truncate text-[13px] text-muted-strong">{[c.role, c.production_company, c.director && 'dir. ' + c.director].filter(Boolean).join(' · ')}</p>
          </li>
        ))}
      </ul>
      {list.length > 8 && <button type="button" onClick={() => setAll(a => !a)} className="mt-2 text-[14px] font-semibold text-green-ink">{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </section>
  )
}

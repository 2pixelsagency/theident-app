// Branded one-click CV (PDF) built from a profile: headshot, stats, credits, skills, training, reels.
import { clip, endPath, popGraphicsState, pushGraphicsState, rectangle } from 'pdf-lib'
import { PdfWriter, A4, downloadBytes, fileSafe } from './pdf'
import { fullName } from './format'
import { craftTag, playingAge } from './talent'
import { supabase } from '@/lib/supabase'
import type { Credit, FullProfileData } from './profile'

export async function buildCv(data: FullProfileData) {
  const p = data.profile!
  const w = await PdfWriter.create()
  const name = fullName(p) || 'The Ident member'

  // ---- Header: headshot left, name + facts right, a rule under (neutral ink: the CV carries no Ident branding) ----
  const top = w.y
  const photo = await w.image(p.picture_url)
  const photoW = 118, photoH = 148
  let textX = w.margin
  if (photo) {
    const s = Math.max(photoW / photo.width, photoH / photo.height) // cover-crop into the frame
    const dw = photo.width * s, dh = photo.height * s
    // clip to the frame so a landscape/portrait photo is cover-cropped, not squashed
    w.page.pushOperators(pushGraphicsState(), rectangle(w.margin, top - photoH, photoW, photoH), clip(), endPath())
    w.page.drawImage(photo, { x: w.margin + (photoW - dw) / 2, y: top - photoH + (photoH - dh) / 2, width: dw, height: dh })
    w.page.pushOperators(popGraphicsState())
    textX = w.margin + photoW + 22
  }
  const colW = A4.w - w.margin - textX
  w.y = top + 4
  w.text(name, { font: w.display, size: 26, x: textX, maxWidth: colW, gap: 1.1 })
  const craft = p.account_role === 'caster' || p.account_role === 'agent' ? p.company_name : craftTag(p)
  if (craft) { w.space(4); w.text(craft.toUpperCase(), { font: w.bold, size: 8.5, color: w.c.ink, x: textX, maxWidth: colW }) }
  w.space(8)
  const eyes = data.eyes.find(e => e.id === p.eye_colour_id)?.name
  const hair = data.hair.find(h => h.id === p.hair_colour_id)?.name
  const facts: [string, string | null | undefined][] = [
    ['Playing age', playingAge(p)], ['Actual age', data.age != null && p.show_age ? String(data.age) : null], ['Height', p.height], ['Weight', p.weight],
    ['Base', [p.location, ...(p.extra_locations || [])].filter(Boolean).join(', ')], ['Eyes', eyes],
    ['Hair', [hair, p.hair_length].filter(Boolean).join(', ')], ['Vocal range', p.vocal_range], ['Nationality', p.nationalities?.join(', ')],
  ]
  for (const [k, v] of facts.filter(([, v]) => !!v)) {
    w.ensure(14); w.y -= 14
    w.at(k, textX, w.y + 3, { size: 9, color: w.c.muted })
    w.at(String(v), textX + 70, w.y + 3, { size: 9.5 })
  }
  if (p.agency_name || p.agent_name) {
    w.space(8)
    w.text('Represented by ' + [p.agency_name, p.agent_name && p.agent_name !== p.agency_name ? p.agent_name : null].filter(Boolean).join(' — '), { font: w.bold, size: 9.5, x: textX, maxWidth: colW })
    const contact = [p.agent_address, p.agent_email, p.agent_phone].filter(Boolean).join('  ·  ')
    if (contact) w.text(contact, { size: 9, color: w.c.muted, x: textX, maxWidth: colW })
  }
  for (const a of data.agents) {
    w.space(5)
    w.text((a.kind ? a.kind + ': ' : '') + a.agency_name, { font: w.bold, size: 9.5, x: textX, maxWidth: colW })
    const contact = [a.address, a.email, a.phone].filter(Boolean).join('  ·  ')
    if (contact) w.text(contact, { size: 9, color: w.c.muted, x: textX, maxWidth: colW })
  }
  w.y = Math.min(w.y, top - (photo ? photoH : 0)) - 18
  w.rule(w.c.ink, 2)
  w.space(6)

  const section = (title: string) => {
    w.ensure(40)
    w.space(16)
    w.text(title, { font: w.display, size: 13 })
    w.space(5)
    w.rule()
    w.space(4)
  }

  if (p.bio || p.summary) {
    section('About')
    w.text((p.bio || p.summary)!, { size: 10, gap: 1.45 })
  }

  if (data.credits.length) {
    section('Credits')
    const groups = data.credits.reduce<Record<string, Credit[]>>((acc, c) => { const k = c.production_types?.name || 'Other'; (acc[k] ||= []).push(c); return acc }, {})
    for (const [group, list] of Object.entries(groups)) {
      w.ensure(30)
      w.space(6)
      w.text(group.toUpperCase(), { font: w.bold, size: 8, color: w.c.muted })
      for (const c of list) {
        w.ensure(28)
        const yTop = w.y
        w.text([c.title, c.role].filter(Boolean).join(' — ') || 'Untitled', { font: w.bold, size: 10, maxWidth: w.width - 50 })
        const sub = [c.production_company, c.director && 'dir. ' + c.director].filter(Boolean).join(' · ')
        if (sub) w.text(sub, { size: 9, color: w.c.muted, maxWidth: w.width - 50 })
        if (c.year) w.at(String(c.year), A4.w - w.margin, yTop - 10 + 2.8, { size: 9.5, color: w.c.muted, align: 'right' })
        w.space(4)
      }
    }
  }

  if (data.skills.length) {
    section('Skills')
    // Grouped by category, with levels — as on a Spotlight CV
    const groups = data.skills.reduce<Record<string, typeof data.skills>>((acc, s) => { (acc[s.category || 'Other skills'] ||= []).push(s); return acc }, {})
    for (const [cat, list] of Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))) {
      w.ensure(24)
      w.text(cat.toUpperCase(), { font: w.bold, size: 8, color: w.c.muted })
      const byLevel = list.reduce<Record<string, string[]>>((acc, s) => { (acc[s.level || ''] ||= []).push(s.name); return acc }, {})
      for (const lvl of ['Native', 'Highly skilled', 'High standard', 'Skilled', '']) {
        if (!byLevel[lvl]) continue
        w.text((lvl ? lvl + ': ' : '') + byLevel[lvl].join(', '), { size: 10, gap: 1.4 })
      }
      w.space(4)
    }
  }

  if (data.training.length || (p.is_graduate && p.graduate_school)) {
    section('Training')
    if (data.training.length) {
      for (const t of data.training) w.text([t.school, t.course, t.years].filter(Boolean).join(', '), { size: 10, gap: 1.4 })
    } else w.text(p.graduate_school + (p.graduate_year ? '  —  ' + p.graduate_year : ''), { size: 10 })
  }

  if (data.reels.length) {
    section('Showreels')
    for (const r of data.reels) {
      w.text(r.label || 'Showreel', { font: w.bold, size: 10 })
      w.text(r.url, { size: 8.5, color: w.c.ink })
      w.space(3)
    }
  }

  if (data.brands.length) {
    section('Worked with')
    w.text(data.brands.map(b => b.brand_name).join('  ·  '), { size: 10, gap: 1.5 })
  }

  if (p.headshot_credit) { w.space(10); w.text('Headshot © ' + p.headshot_credit, { size: 8, color: w.c.muted }) }

  // Unbranded: a clean CV casting can file or forward as their own (no The Ident link or credit)
  w.footer(name)
  return w.bytes()
}

export async function downloadCv(data: FullProfileData) {
  const bytes = await buildCv(data)
  downloadBytes(bytes, fileSafe(fullName(data.profile) || 'CV') + '-CV.pdf')
}

// The member's own uploaded CV file (private bucket, signed link)
export async function openUploadedCv(path: string) {
  const { data } = await supabase.storage.from('cvs').createSignedUrl(path, 300, { download: true })
  if (!data?.signedUrl) return false
  window.location.assign(data.signedUrl)
  return true
}

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { PLANS, TRIAL_DAYS, planForProfile } from '@/lib/rc/plans'

export const runtime = 'nodejs'

// Starts a Stripe Checkout subscription for the member's plan (performer, graduate or casting — prices in lib/rc/plans.ts)
export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: 'payments not configured' }, { status: 503 })
  const jwt = (req.headers.get('authorization') || '').replace('Bearer ', '').trim()
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const { data: { user } } = await anon.auth.getUser(jwt)
  if (!user) return NextResponse.json({ error: 'not signed in' }, { status: 401 })
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const { data: p } = await admin.from('profiles').select('account_role, stripe_customer_id, plan_status, is_graduate, graduate_year, graduate_verified').eq('id', user.id).maybeSingle()
  const kind = planForProfile(p?.account_role, p), plan = PLANS[kind]
  const origin = req.headers.get('origin') || 'https://app.theident.me'
  let next = '/home', code = ''
  try {
    const b = await req.json()
    if (typeof b?.next === 'string' && b.next.startsWith('/') && !b.next.startsWith('//')) next = b.next
    if (typeof b?.code === 'string') code = b.code.trim().slice(0, 64)
  } catch { /* */ }
  const stripe = (path: string) => fetch('https://api.stripe.com/v1/' + path, { headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY } }).then(r => r.json()).catch(() => ({}))

  // A code typed on our membership screen: look it up so we can say exactly why it doesn't work,
  // and so a code that makes the membership free forever skips the card step.
  let promo: { id: string; free: boolean } | null = null
  if (code) {
    const list = await stripe('promotion_codes?limit=1&active=true&code=' + encodeURIComponent(code))
    // Stripe refused the lookup itself (e.g. a restricted key without promotion-code access): say so
    if (list?.error) return NextResponse.json({ error: 'code_lookup', message: 'Couldn’t check that code (' + (list.error.message || 'Stripe error') + ').' }, { status: 400 })
    const pc = list?.data?.[0]
    // Not found in the live account: the most common cause is a code made in Test mode / a Sandbox
    if (!pc) return NextResponse.json({ error: 'code_invalid', message: 'That code isn’t valid or has expired.' }, { status: 400 })
    if (pc.restrictions?.first_time_transaction && p?.stripe_customer_id) return NextResponse.json({ error: 'code_first_time', message: 'That code is for new members only.' }, { status: 400 })
    let coupon = pc.coupon ?? pc.promotion?.coupon
    if (typeof coupon === 'string') coupon = await stripe('coupons/' + encodeURIComponent(coupon))
    if (coupon && coupon.valid === false) return NextResponse.json({ error: 'code_invalid', message: 'That code has expired.' }, { status: 400 })
    promo = { id: pc.id, free: coupon?.percent_off === 100 && coupon?.duration === 'forever' }
  }

  const form = new URLSearchParams({
    mode: 'subscription',
    success_url: origin + '/plan?success=1&next=' + encodeURIComponent(next),
    cancel_url: origin + '/plan?cancelled=1',
    client_reference_id: user.id,
    'metadata[profile_id]': user.id, 'metadata[kind]': kind,
    'subscription_data[metadata][profile_id]': user.id, 'subscription_data[metadata][kind]': kind,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'gbp',
    'line_items[0][price_data][unit_amount]': String(plan.pence),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': 'The Ident · ' + plan.name + ' membership',
  })
  // Stripe allows either a pre-applied code or its own code box, not both
  if (promo) form.set('discounts[0][promotion_code]', promo.id); else form.set('allow_promotion_codes', 'true')
  // Free forever: no trial needed and no card asked for
  if (promo?.free) form.set('payment_method_collection', 'if_required')
  // One free trial per member
  else if (TRIAL_DAYS > 0 && !p?.plan_status) form.set('subscription_data[trial_period_days]', String(TRIAL_DAYS))
  if (p?.stripe_customer_id) form.set('customer', p.stripe_customer_id); else if (user.email) form.set('customer_email', user.email)

  const create = () => fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
  let res = await create()
  let session = await res.json().catch(() => ({}))
  // A customer saved under other keys (e.g. from Test mode before going live) doesn't exist here:
  // forget it and start them as a new customer
  if (!res.ok && session?.error?.code === 'resource_missing' && session?.error?.param === 'customer') {
    await admin.from('profiles').update({ stripe_customer_id: null }).eq('id', user.id)
    form.delete('customer'); if (user.email) form.set('customer_email', user.email)
    res = await create(); session = await res.json().catch(() => ({}))
  }
  if (!res.ok || !session.url) return NextResponse.json({ error: session?.error?.message || 'checkout failed' }, { status: 502 })
  return NextResponse.json({ url: session.url })
}

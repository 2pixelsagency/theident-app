'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import Icon from '@/components/rc/Icon'
import LogMoneySheet from '@/components/rc/LogMoneySheet'
import { BackHeader, Button, PageLoading, Segmented, Sheet, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { signStorageUrls } from '@/lib/storage'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate, money } from '@/lib/rc/format'
import { jobTitle } from '@/lib/rc/pipeline'
import { SET_ASIDE_RATE, categoryMeta, estimateTaxAndNI, exportLedger, taxYear, type Expense, type Payment } from '@/lib/rc/money'

// Money, kept simple: what came in, what went out, and roughly what to put by for tax.
// Two plain lists (Income / Expenses); invoices and the accountant export are one tap away.
type Tab = 'income' | 'expenses'
type Invoice = { id: string; number: string | null; client_name: string | null; total: number; issue_date: string | null; due_date: string | null; status: string }

const yearsBack = (n: number) => Array.from({ length: n }, (_, i) => taxYear(new Date(new Date().getFullYear() - i, new Date().getMonth(), new Date().getDate())))

export default function MoneyPage() {
  const { id } = useMe()
  const q = useSearchParams()
  const years = yearsBack(4)
  const [ty, setTy] = useState(years[0])
  const [tab, setTab] = useState<Tab>(() => (q.get('tab') === 'expenses' ? 'expenses' : 'income'))
  const [adding, setAdding] = useState<'payment' | 'expense' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<string | null>(null)
  const [howTax, setHowTax] = useState(false)

  const { data, loading, mutate } = useAsync(async () => {
    const [{ data: payments }, { data: expenses }, { data: invoices }, { data: booked }] = await Promise.all([
      supabase.from('payments').select('*').eq('profile_id', id).gte('paid_on', ty.start).lte('paid_on', ty.end).order('paid_on', { ascending: false }),
      supabase.from('expenses').select('*').eq('profile_id', id).gte('expense_date', ty.start).lte('expense_date', ty.end).order('expense_date', { ascending: false }),
      supabase.from('invoices').select('id, number, client_name, total, issue_date, due_date, status').eq('profile_id', id).eq('status', 'sent').order('issue_date', { ascending: false }),
      supabase.from('applications').select('jobs(id, project_in, project_role, job_title, is_side_hustle, production_company)').eq('profile_id', id).eq('status', 'booked'),
    ])
    const jobs = ((booked || []) as unknown as { jobs: (Parameters<typeof jobTitle>[0] & { id: string }) | null }[])
      .filter(b => b.jobs).map(b => ({ id: b.jobs!.id, title: jobTitle(b.jobs) }))
    return { payments: (payments || []) as Payment[], expenses: (expenses || []) as Expense[], owed: (invoices || []) as Invoice[], jobs }
  }, [id, ty.start, ty.end])

  if (loading || !data) return <><BackHeader title="Earnings" /><PageLoading /></>
  const { payments, expenses, owed, jobs } = data
  const income = payments.reduce((s, p) => s + Number(p.amount), 0)
  const spent = expenses.reduce((s, e) => s + Number(e.amount), 0)
  const profit = Math.max(0, income - spent)
  const estimate = estimateTaxAndNI(profit)
  const putBy = Math.round(profit * SET_ASIDE_RATE)
  const owedTotal = owed.reduce((s, i) => s + Number(i.total), 0)

  // Income: money received, plus invoices still waiting to be paid
  const incomeRows = [
    ...payments.map(p => ({ key: 'p' + p.id, date: p.paid_on, who: p.payer || p.description || 'Payment', amount: Number(p.amount), owed: false, payment: p as Payment | null, invoice: null as Invoice | null })),
    ...owed.map(i => ({ key: 'i' + i.id, date: i.issue_date || '', who: i.client_name || 'Invoice ' + (i.number || ''), amount: Number(i.total), owed: true, payment: null, invoice: i })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const removeExpense = async (e: Expense) => {
    if (!confirm('Delete this expense?')) return
    const { error } = await supabase.from('expenses').delete().eq('id', e.id)
    if (error) { toast('Couldn’t delete'); return }
    mutate(d => d && { ...d, expenses: d.expenses.filter(x => x.id !== e.id) }); setOpen(null)
  }
  const removePayment = async (p: Payment) => {
    if (!confirm('Delete this payment?')) return
    const { error } = await supabase.from('payments').delete().eq('id', p.id)
    if (error) { toast('Couldn’t delete'); return }
    mutate(d => d && { ...d, payments: d.payments.filter(x => x.id !== p.id) }); setOpen(null)
  }
  const toggleExpense = async (e: Expense) => {
    const key = 'e' + e.id
    setReceipt(null)
    setOpen(o => (o === key ? null : key))
    if (e.receipt_url && open !== key) {
      const signed = await signStorageUrls('receipts', [e.receipt_url])
      setReceipt(signed.get(e.receipt_url) || (/^https?:/.test(e.receipt_url) ? e.receipt_url : null))
    }
  }

  return (
    <>
      <BackHeader title="Earnings" right={<YearPicker years={years} value={ty} onChange={setTy} />} />
      <div className="px-4 pb-12 print:px-0">
        {/* Totals */}
        <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface shadow-card">
          <div className="grid grid-cols-2 divide-x divide-line-soft">
            <Total label="In" value={money(income)} />
            <Total label="Out" value={money(spent)} />
          </div>
          <button type="button" onClick={() => setHowTax(true)} className="flex w-full items-center gap-3 border-t border-line-soft px-4 py-3.5 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-muted">Estimated tax for {ty.label}</span>
              <span className="block font-display text-[22px] font-bold leading-tight">{money(estimate)}</span>
            </span>
            <span className="text-right text-[13px] text-muted">Put by<span className="block text-[15px] font-semibold text-ink">~{money(putBy)}</span></span>
            <Icon name="chevron-right" className="size-4 text-faint" />
          </button>
        </div>

        {owed.length > 0 && (
          <Link href="/pay/invoices" className="mt-3 flex items-center gap-3 rounded-[16px] border border-line-soft bg-surface px-4 py-3 text-[14px]">
            <Icon name="clock" className="size-4 text-muted" />
            <span className="flex-1">{owed.length} unpaid invoice{owed.length === 1 ? '' : 's'}</span>
            <span className="font-semibold">{money(owedTotal)}</span>
            <Icon name="chevron-right" className="size-4 text-faint" />
          </Link>
        )}

        {/* Income | Expenses */}
        <div className="mt-5 flex items-center gap-3">
          <Segmented className="flex-1" value={tab} onChange={t => { setTab(t); setOpen(null) }} options={[{ value: 'income', label: 'Income' }, { value: 'expenses', label: 'Expenses' }]} />
          <Button size="sm" icon="plus" onClick={() => setAdding(tab === 'income' ? 'payment' : 'expense')}>Add</Button>
        </div>

        {tab === 'income' ? (
          <List empty={'No income logged for ' + ty.label + ' yet.'}>
            {incomeRows.map(r => (
              <Row key={r.key} open={open === r.key} onToggle={() => setOpen(o => (o === r.key ? null : r.key))}
                date={r.date} who={r.who} amount={money(r.amount, { pence: true })} note={r.owed ? 'Unpaid' : undefined}>
                {r.payment && <>
                  <Detail k="Note" v={r.payment.description} />
                  <button type="button" onClick={() => removePayment(r.payment!)} className="mt-1 text-[13px] font-semibold text-red">Delete</button>
                </>}
                {r.invoice && <>
                  <Detail k="Invoice" v={r.invoice.number} />
                  <Detail k="Due" v={r.invoice.due_date ? fmtDate(r.invoice.due_date) : null} />
                  <Link href={'/pay/invoices/' + r.invoice.id} className="mt-1 inline-block text-[13px] font-semibold text-green-ink">Open invoice →</Link>
                </>}
              </Row>
            ))}
          </List>
        ) : (
          <List empty={'No expenses for ' + ty.label + ' yet. Travel, digs, classes, headshots and kit all count.'}>
            {expenses.map(e => (
              <Row key={e.id} open={open === 'e' + e.id} onToggle={() => toggleExpense(e)}
                date={e.expense_date} who={e.description || categoryMeta(e.category).label} amount={money(Number(e.amount), { pence: true })}>
                <Detail k="Category" v={categoryMeta(e.category).label} />
                {receipt ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={receipt} target="_blank" rel="noopener noreferrer"><img src={receipt} alt="Receipt" className="mt-2 h-24 rounded-[10px] object-cover" /></a>
                ) : <Detail k="Receipt" v={e.receipt_url ? 'Loading…' : 'None'} />}
                <button type="button" onClick={() => removeExpense(e)} className="mt-1 text-[13px] font-semibold text-red">Delete</button>
              </Row>
            ))}
          </List>
        )}

        {/* The two other things you need */}
        <div className="mt-5 overflow-hidden rounded-[20px] border border-line-soft bg-surface">
          <LinkRow icon="receipt" label="Invoices" href="/pay/invoices" />
          <LinkRow icon="download" label={'Export ' + ty.label + ' for your accountant'} onClick={() => exportLedger(payments, expenses, ty.label)} />
        </div>

        <p className="mt-6 text-center text-xs text-faint">Estimates only — not tax advice.</p>
      </div>

      {adding && <LogMoneySheet key={adding} open onClose={() => setAdding(null)} uid={id} initial={adding} jobs={jobs}
        onSaved={r => mutate(d => d && (r.kind === 'payment' ? { ...d, payments: [r.row, ...d.payments] } : { ...d, expenses: [r.row, ...d.expenses] }))} />}

      <Sheet open={howTax} onClose={() => setHowTax(false)} title={'Tax · ' + ty.label}>
        <div className="divide-y divide-line-soft text-[15px]">
          {[['Income', money(income, { pence: true })], ['Less expenses', '− ' + money(spent, { pence: true })], ['Profit', money(profit, { pence: true })], ['Income Tax + NI (estimate)', money(estimate)]].map(([k, v]) => (
            <p key={k} className="flex justify-between gap-3 py-3"><span className="text-muted-strong">{k}</span><span className="font-semibold tabular-nums">{v}</span></p>
          ))}
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-muted-strong">Putting about {Math.round(SET_ASIDE_RATE * 100)}% of your profit aside (~{money(putBy)}) keeps you covered. Your Self Assessment return and any tax owed are due by 31 January after the tax year ends.</p>
        <a href="https://www.gov.uk/check-if-you-need-tax-return" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-green-ink">Do I need to file? Check on GOV.UK <Icon name="arrow-right" className="size-4" /></a>
      </Sheet>
    </>
  )
}

function Total({ label, value }: { label: string; value: string }) {
  return <div className="px-4 py-3.5"><p className="text-[13px] text-muted">{label}</p><p className="mt-0.5 font-display text-[22px] font-bold leading-tight tabular-nums">{value}</p></div>
}

function YearPicker({ years, value, onChange }: { years: ReturnType<typeof taxYear>[]; value: ReturnType<typeof taxYear>; onChange: (y: ReturnType<typeof taxYear>) => void }) {
  return (
    <label className="relative inline-flex items-center rounded-full border border-line bg-surface py-1.5 pl-3 pr-7 text-[13px] font-semibold">
      <select aria-label="Tax year" value={value.start} onChange={e => onChange(years.find(y => y.start === e.target.value)!)} className="appearance-none bg-transparent outline-none">
        {years.map(y => <option key={y.start} value={y.start}>{y.label}</option>)}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute right-2.5 size-3.5" />
    </label>
  )
}

function List({ empty, children }: { empty: string; children: React.ReactNode[] }) {
  return (
    <div className="mt-3 overflow-hidden rounded-[20px] border border-line-soft bg-surface">
      {children.length === 0 ? <p className="px-4 py-8 text-center text-[14px] text-muted">{empty}</p> : <ul className="divide-y divide-line-soft">{children}</ul>}
    </div>
  )
}

function Row({ date, who, amount, note, open, onToggle, children }: { date: string; who: string; amount: string; note?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{who}</span>
          <span className="block text-[13px] text-muted">{date ? fmtDate(date, { day: 'numeric', month: 'short' }) : '—'}{note && <span className="font-semibold text-red"> · {note}</span>}</span>
        </span>
        <span className="text-[15px] font-semibold tabular-nums">{amount}</span>
      </button>
      {open && <div className="space-y-1 bg-sand px-4 py-3">{children}</div>}
    </li>
  )
}

function Detail({ k, v }: { k: string; v: string | null | undefined }) {
  if (!v) return null
  return <p className="text-[13px]"><span className="text-muted">{k}: </span><span className="font-medium">{v}</span></p>
}

function LinkRow({ icon, label, href, onClick }: { icon: string; label: string; href?: string; onClick?: () => void }) {
  const cls = 'flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] font-medium [&+*]:border-t [&+*]:border-line-soft'
  const inner = <><Icon name={icon} className="size-5 text-muted" /><span className="flex-1">{label}</span><Icon name="chevron-right" className="size-4 text-faint" /></>
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>
}

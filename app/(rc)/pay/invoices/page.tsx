'use client'

import Link from 'next/link'
import { BackHeader, Button, Card, Empty, PageLoading, Pill } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fmtDate, money } from '@/lib/rc/format'
import { STATUS_META, isOverdue, type Invoice } from '@/lib/rc/invoices'

export default function InvoicesPage() {
  const { id } = useMe()
  const { data, loading } = useAsync(async () => {
    const { data } = await supabase.from('invoices').select('*').eq('profile_id', id).order('created_at', { ascending: false })
    return (data || []) as Invoice[]
  }, [id])

  if (loading || !data) return <><BackHeader title="Invoices" back="/money" /><PageLoading /></>
  const unpaid = data.filter(i => i.status === 'sent')
  const outstanding = unpaid.reduce((s, i) => s + Number(i.total), 0)
  const overdue = unpaid.filter(isOverdue)
  const shown = data

  return (
    <>
      <BackHeader title="Invoices" back="/money" right={<Button size="sm" icon="plus" href="/pay/invoices/new">New</Button>} />
      <div className="px-4 pb-10">
        {outstanding > 0 && <p className="mb-3 text-[14px] text-muted"><span className="font-semibold text-ink">{money(outstanding)}</span> waiting to be paid{overdue.length ? ' · ' + overdue.length + ' overdue' : ''}</p>}

        {shown.length === 0 ? (
          <Card><Empty icon="receipt" title="No invoices yet" sub="Make one in a minute, then email it or download the PDF." action={<Button href="/pay/invoices/new" icon="plus">New invoice</Button>} /></Card>
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {shown.map(i => {
              const late = isOverdue(i)
              return (
                <Link key={i.id} href={'/pay/invoices/' + i.id} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{i.client_name || 'No client yet'}</span>
                    <span className="block text-[13px] text-muted">{i.number} · {i.due_date ? 'Due ' + fmtDate(i.due_date, { day: 'numeric', month: 'short' }) : fmtDate(i.issue_date, { day: 'numeric', month: 'short' })}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[15px] font-medium">{money(Number(i.total), { pence: true })}</span>
                    {late ? <Pill tone="amber">Overdue</Pill> : <Pill tone={STATUS_META[i.status].tone}>{STATUS_META[i.status].label}</Pill>}
                  </span>
                </Link>
              )
            })}
          </Card>
        )}
      </div>
    </>
  )
}

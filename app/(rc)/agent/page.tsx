'use client'

import { Avatar, BackHeader, Button, Card, Empty, PageLoading, toast } from '@/components/rc/ui'
import { supabase } from '@/lib/supabase'
import { useMe } from '@/lib/rc/me'
import { useAsync } from '@/lib/rc/useAsync'
import { fullName } from '@/lib/rc/format'
import { answerAgent } from '@/lib/rc/agency'

type AgentRow = { agent_id: string; status: 'pending' | 'active'; invited_by: string; agent: { id: string; first_name: string | null; last_name: string | null; company_name: string | null; picture_url: string | null; location: string | null } | null }

// Performer side: agents who want to add you, and the agents you've accepted
export default function YourAgentPage() {
  const me = useMe()
  const { data, loading, mutate } = useAsync(async () => {
    const { data } = await supabase.from('agent_clients').select('agent_id, status, invited_by, agent:profiles!agent_clients_agent_id_fkey(id, first_name, last_name, company_name, picture_url, location)').eq('client_id', me.id)
    return ((data || []) as unknown as AgentRow[]).filter(r => r.agent)
  }, [me.id])

  if (loading || !data) return <><BackHeader title="Your agent" /><PageLoading /></>
  const requests = data.filter(r => r.status === 'pending' && r.invited_by === 'agent')
  const active = data.filter(r => r.status === 'active')
  const agencyOf = (r: AgentRow) => r.agent!.company_name || fullName(r.agent)

  const answer = async (r: AgentRow, accept: boolean) => {
    const ok = await answerAgent(me.id, r.agent_id, accept, fullName(me.profile) || me.name)
    if (!ok) { toast('Couldn’t update that'); return }
    mutate(d => (d || []).flatMap(x => x.agent_id !== r.agent_id ? [x] : accept ? [{ ...x, status: 'active' as const }] : []))
    toast(accept ? agencyOf(r) + ' is now your agent on The Ident' : 'Declined')
  }
  const leave = async (r: AgentRow) => {
    if (!confirm('Stop ' + agencyOf(r) + ' managing your castings on The Ident?')) return
    const { error } = await supabase.from('agent_clients').delete().eq('agent_id', r.agent_id).eq('client_id', me.id)
    if (error) { toast('Couldn’t update that'); return }
    mutate(d => (d || []).filter(x => x.agent_id !== r.agent_id))
  }

  const row = (r: AgentRow, actions: React.ReactNode) => (
    <div key={r.agent_id} className="flex items-center gap-3 px-4 py-3.5">
      <Avatar src={r.agent!.picture_url} name={agencyOf(r)} size={44} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{agencyOf(r)}</span><span className="block truncate text-[13px] text-muted">{[r.agent!.company_name && fullName(r.agent), r.agent!.location].filter(Boolean).join(' · ') || 'Agency'}</span></span>
      {actions}
    </div>
  )

  return (
    <>
      <BackHeader title="Your agent" />
      <div className="space-y-5 px-4 pb-16">
        <p className="text-[14px] leading-relaxed text-muted-strong">When you accept an agent, they can submit you for roles (including agents-only roles) and see your castings and diary. They can’t change your profile or apply as you without telling you — you’ll get a notification each time.</p>
        {requests.length > 0 && (
          <section>
            <h2 className="mb-2 text-[18px]">Requests</h2>
            <Card className="divide-y divide-line overflow-hidden">
              {requests.map(r => row(r, <span className="flex gap-2"><Button size="sm" variant="outline" onClick={() => answer(r, false)}>Decline</Button><Button size="sm" onClick={() => answer(r, true)}>Accept</Button></span>))}
            </Card>
          </section>
        )}
        <section>
          <h2 className="mb-2 text-[18px]">Your agents</h2>
          {active.length === 0 ? <Card><Empty icon="users" title="No agent on The Ident yet" sub="If your agent joins, they can add you from their account and you’ll get a request here." /></Card> : (
            <Card className="divide-y divide-line overflow-hidden">
              {active.map(r => row(r, <button type="button" onClick={() => leave(r)} className="text-[13px] font-semibold text-red">Remove</button>))}
            </Card>
          )}
        </section>
      </div>
    </>
  )
}

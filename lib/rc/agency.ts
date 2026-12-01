import { supabase } from '@/lib/supabase'
import { fullName } from './format'
import { PIPELINE_SELECT, type PipelineApp } from './pipeline'

// Agency accounts: an agent's list of clients (performers who accepted), their castings and their diary.
export type Client = {
  id: string; first_name: string | null; last_name: string | null; picture_url: string | null; what_i_do: string | null
  location: string | null; slug: string | null; availability_status: string | null; minimum_age: number | null; maximum_age: number | null
}
export type ClientLink = { client_id: string; status: 'pending' | 'active'; invited_by: 'agent' | 'client'; created_at: string; client: Client | null }
export type ClientApp = PipelineApp & { profile_id: string; submitted_by: string | null }

export const CLIENT_COLS = 'id, first_name, last_name, picture_url, what_i_do, location, slug, availability_status, minimum_age, maximum_age'

export async function loadClientLinks(agentId: string) {
  const { data } = await supabase.from('agent_clients').select('client_id, status, invited_by, created_at, client:profiles!agent_clients_client_id_fkey(' + CLIENT_COLS + ')')
    .eq('agent_id', agentId).order('created_at', { ascending: false })
  return ((data || []) as unknown as ClientLink[]).filter(l => l.client)
}

// Every live application across the list (the agent can read them once the client has accepted)
export async function loadClientApps(clientIds: string[]) {
  if (!clientIds.length) return [] as ClientApp[]
  const { data } = await supabase.from('applications').select(PIPELINE_SELECT + ', profile_id, submitted_by').in('profile_id', clientIds).order('updated_at', { ascending: false })
  return (data || []) as unknown as ClientApp[]
}

export async function requestClient(agent: { id: string; agency: string }, client: Client) {
  const { error } = await supabase.from('agent_clients').insert({ agent_id: agent.id, client_id: client.id, status: 'pending', invited_by: 'agent' })
  if (error) return error.code === '23505' ? 'already' : 'error'
  await supabase.from('notifications').insert({
    profile_id: client.id, type: 'agent', title: agent.agency + ' wants to add you as a client',
    body: 'Accept to let them submit you for roles and see your castings and diary.', data: { url: '/agent' }, read: false,
  })
  return 'sent'
}

// Client side: accept or decline an agent's request, or leave an agent
export async function answerAgent(clientId: string, agentId: string, accept: boolean, clientName: string) {
  const q = accept
    ? supabase.from('agent_clients').update({ status: 'active', accepted_at: new Date().toISOString() }).eq('agent_id', agentId).eq('client_id', clientId)
    : supabase.from('agent_clients').delete().eq('agent_id', agentId).eq('client_id', clientId)
  const { error } = await q
  if (!error && accept) await supabase.from('notifications').insert({ profile_id: agentId, type: 'agent', title: clientName + ' accepted', body: 'They’re on your list — you can submit them for roles now.', data: { url: '/clients/' + clientId }, read: false })
  return !error
}

export const clientName = (c: Pick<Client, 'first_name' | 'last_name'> | null) => fullName(c) || 'Client'

// A soft, stable colour per client for the agency diary (from the brand tints)
const TINTS = ['bg-green-tint text-green-ink', 'bg-purple-tint text-purple-ink', 'bg-amber-tint text-amber', 'bg-pencil-tint text-pencil', 'bg-sand text-ink', 'bg-butter text-ink']
export function clientTint(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}

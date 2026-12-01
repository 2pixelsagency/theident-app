import FeaturePage from '@/components/site/FeaturePage'
import { PLANS, TRIAL_DAYS, price } from '@/lib/rc/plans'

export const metadata = {
  alternates: { canonical: '/agents' },
  title: 'For agents · The Ident',
  description: 'See agents-only roles, submit your clients in a couple of taps, and see every self-tape, recall, pencil and booking across your list in one diary.',
}

export default function AgentsPage() {
  return (
    <FeaturePage eyebrow="For agents" title="Your whole list, in one place."
      intro={`Agents use The Ident to see roles first, submit clients and keep track of who’s doing what. ${TRIAL_DAYS} days free, then ${price(PLANS.casting.pence)} a month.`}
      cta={{ href: '/start?role=agent', label: 'Create an agency account' }}
      plan={{ dark: true, badge: `${TRIAL_DAYS} days free`, label: 'For talent agents and managers', name: 'Agency membership', line: 'Agents-only roles, client submissions and one diary for your list.',
        value: price(PLANS.casting.pence), unit: '/month', small: `${TRIAL_DAYS} days free, then billed monthly`,
        cta: { href: '/start?role=agent', label: 'Create an agency account' }, note: 'Cancel anytime',
        included: ['Agents-only roles that the public can’t see', 'Submit one client or many to a role', 'Agency diary for your whole list', 'Sync the diary to your phone or calendar app', 'Private notes on every client', 'Message clients and casting'] }}
      groups={[
        { title: 'Roles and submissions', features: [
          { icon: 'lock', title: 'Agents-only roles', body: 'Casting can post a role for agents only. You see it; performers without representation don’t.' },
          { icon: 'users', title: 'Submit clients in two taps', body: 'Open a role, tick the clients who fit, add a note to casting. Each client is told straight away.' },
          { icon: 'search', title: 'Every open role too', body: 'The full board of castings, auditions and paid work, with pay and dates up front.' },
        ] },
        { title: 'Your list', features: [
          { icon: 'user-plus', title: 'Add your clients', body: 'Find them on The Ident and send a request — they accept on their side. Invite anyone who isn’t on yet.' },
          { icon: 'calendar', title: 'One agency diary', body: 'Self-tapes due, recalls, pencils and bookings for everyone you represent, filtered by client.' },
          { icon: 'pen', title: 'Private client notes', body: 'Availability, conflicts and what they’re after — only you can see them.' },
          { icon: 'briefcase', title: 'Every casting, every stage', body: 'See each client’s live castings, whether you submitted them or they applied themselves.' },
          { icon: 'share', title: 'Sync to your calendar', body: 'A private calendar link for your phone, Google, Outlook or agency software that subscribes to calendar links.' },
          { icon: 'chat', title: 'Message in one place', body: 'Talk to clients and casting without another email chain.' },
        ] },
      ]}
      closing="Bring your list to The Ident." />
  )
}

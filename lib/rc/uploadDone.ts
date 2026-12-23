import { supabase } from '@/lib/supabase'
import { toast } from '@/components/rc/ui'

// Long uploads (reels, self-tapes, applications) can take a while, so when one finishes we say so in the app
// and drop a note in your notifications — which also reaches your phone as a push if you've left the app.
export async function uploadDone(_uid: string, title: string, body: string, url: string) {
  toast(title)
  const { data: { session } } = await supabase.auth.getSession()
  await fetch('/api/notify-upload', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') }, body: JSON.stringify({ title, body, url, read: document.visibilityState === 'visible' }) }).catch(() => {})
}

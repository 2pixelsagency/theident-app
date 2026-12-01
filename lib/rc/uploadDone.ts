import { supabase } from '@/lib/supabase'
import { toast } from '@/components/rc/ui'

// Long uploads (reels, self-tapes, applications) can take a while, so when one finishes we say so in the app
// and drop a note in your notifications — which also reaches your phone as a push if you've left the app.
export async function uploadDone(uid: string, title: string, body: string, url: string) {
  toast(title)
  await supabase.from('notifications').insert({ profile_id: uid, type: 'upload', title, body, data: { url }, read: document.visibilityState === 'visible' })
}

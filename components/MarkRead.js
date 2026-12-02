'use client';
import { createClient } from '@/lib/supabase/client';

export default function MarkRead() {
  async function go() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', user.id).is('read_at', null);
    window.location.reload();
  }
  return <p><button className="btn ghost sm" onClick={go}>Mark all as read</button></p>;
}

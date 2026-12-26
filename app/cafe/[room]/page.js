import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import CafeRoom from '@/components/CafeRoom';

export const dynamic = 'force-dynamic';

export default async function Room({ params }) {
  const { room: id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/cafe/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: room } = await supabase.from('cafe_rooms').select('*').eq('id', id).maybeSingle();
  if (!room || !room.active) notFound();
  const [{ data: host }, { data: v }] = await Promise.all([
    supabase.rpc('cafe_host', { p_room: id }), supabase.from('cvn_settings').select('value').eq('key', 'video').maybeSingle(),
  ]);
  const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const turn = String(v?.value?.turn_url || '').split(/[\s,]+/).filter(Boolean);
  if (turn.length) ice.push({ urls: turn, username: v.value.turn_username || undefined, credential: v.value.turn_credential || undefined });
  return <CafeRoom room={{ id: room.id, name: room.name, topic: room.topic, openMic: room.open_mic }} me={{ id: user.id, name: profile.professional_name || 'Member' }} isHost={!!host} iceServers={ice} hasRelay={turn.length > 0} />;
}

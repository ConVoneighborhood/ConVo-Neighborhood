import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import VideoRoom from '@/components/VideoRoom';

export const dynamic = 'force-dynamic';

export default async function Meet({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/meet/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: meeting } = await supabase.from('meetings').select('*').eq('id', id).maybeSingle();
  if (!meeting) notFound();
  if (meeting.status === 'cancelled') return <div className="card"><h1>{meeting.title}</h1><p>This meeting was cancelled.</p><p><a className="btn" href="/meetings">Back to meetings</a></p></div>;
  const { data: v } = await supabase.from('cvn_settings').select('value').eq('key', 'video').maybeSingle();
  const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const turnUrls = String(v?.value?.turn_url || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  if (turnUrls.length) ice.push({ urls: turnUrls, username: v.value.turn_username || undefined, credential: v.value.turn_credential || undefined });
  return (
    <VideoRoom meeting={{ id: meeting.id, title: meeting.title, kind: meeting.kind, status: meeting.status, webinar: !!meeting.webinar }} me={{ id: user.id, name: profile.professional_name || 'Member' }}
      iceServers={ice} isHost={meeting.host_id === user.id || isDesk(profile)} chatHref={meeting.conversation_id ? `/messages?c=${meeting.conversation_id}` : null} hasRelay={turnUrls.length > 0} />
  );
}

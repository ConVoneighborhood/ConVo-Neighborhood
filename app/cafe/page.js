import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import StudyHall from '@/components/StudyHall';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Study Hall Café | Neighborhood Portal' };

// Study Hall Café: every CVN book on the shelves (from Google Docs), live voice rooms and a group room + board for each department.
export default async function Cafe({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/cafe');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const sp = await searchParams;
  const [{ data: team }, { data: books, error }, { data: manage }] = await Promise.all([
    supabase.rpc('cafe_team'), supabase.rpc('cafe_books'), supabase.rpc('book_can_manage', { p_book: null }),
  ]);
  if (!team && !(books || []).length) {
    return <div className="card"><h1>☕ Study Hall Café</h1><p>The café is for our contractors, partners and team, and for people invited to read a book. When a book is opened for you, it will be waiting here.</p></div>;
  }
  const { data: rooms } = team ? await supabase.from('cafe_rooms').select('*').eq('active', true).order('position').order('created_at') : { data: [] };
  const { data: videos } = team ? await supabase.from('meeting_recordings').select('id,title,notes,mime,parts,started_at,ended_at').eq('status', 'cafe').order('released_at', { ascending: false }) : { data: [] };
  let requests = [], people = [];
  if (manage) {
    const [{ data: r }, { data: p }] = await Promise.all([
      supabase.from('book_access').select('*').eq('status', 'requested').order('created_at'),
      supabase.from('profiles').select('id,professional_name,email,account_type').eq('status', 'approved').order('professional_name'),
    ]);
    requests = r || []; people = p || [];
  }
  return <StudyHall books={books || []} rooms={rooms || []} requests={requests} people={people} manage={!!manage} team={!!team} openId={sp?.book || null} failed={!!error} videos={videos || []} />;
}

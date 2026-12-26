// The files and departments the Google desk needs (row security decides which files each person sees).
export async function deskData(supabase) {
  const [{ data: files }, { data: deps }] = await Promise.all([
    supabase.from('cvn_files').select('*').order('department').order('title'), supabase.from('cvn_departments').select('name').eq('active', true).order('position'),
  ]);
  return { files: files || [], departments: (deps || []).map((d) => d.name) };
}

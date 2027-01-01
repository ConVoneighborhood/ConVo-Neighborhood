// On a project or book: the name of the person it was handed over to, and the Handover button for whoever has it.
export default async function WhoHasIt({ supabase, project = null, book = null, canStart }) {
  const { data } = await supabase.rpc('ho_who', { p_project: project, p_book: book });
  const w = data?.[0];
  if (!w) return canStart ? <p className="who-line"><a className="btn gold" href={`/handover/new?${project ? `project=${project}` : `book=${book}`}`}>Handover</a></p> : null;
  return (
    <div className="who-line">
      <span className="who-plate"><small>Handed over to</small><b>{w.name}</b><em>{w.role}</em></span>
      {w.can_open && <a className="btn gold" href={`/handover/${w.id}${w.mine ? '?pass=1' : ''}`}>{w.mine ? 'Handover' : 'See the progress'}</a>}
    </div>
  );
}

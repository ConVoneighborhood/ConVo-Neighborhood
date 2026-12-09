import { isDesk } from '@/lib/roles';
import { BALANCE_PILL, BADGE_ICON, TOOLKIT, claudeLink } from '@/lib/se';
import { TaskBoard, CheckinForm, MentorNote, ProofForm, ReviewProof, Coursework, RosterControls } from '@/components/HQTools';

const d = (x) => (x ? new Date(String(x).length === 10 ? x + 'T12:00:00' : x).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const monday = () => { const n = new Date(); const k = (n.getUTCDay() + 6) % 7; n.setUTCDate(n.getUTCDate() - k); return n.toISOString().slice(0, 10); };

export default async function HeroHQ({ supabase, userId, viewer }) {
  const { data: rv } = await supabase.rpc('se_roster_view');
  const r = (rv || []).find((x) => x.user_id === userId);
  if (!r) return null;
  const [{ data: chapters }, { data: progress }, { data: tasks }, { data: courses }, { data: checkins }, { data: people }] = await Promise.all([
    supabase.from('se_chapters').select('*').order('num'),
    supabase.from('se_chapter_progress').select('*').eq('user_id', userId),
    supabase.from('se_tasks').select('*').eq('user_id', userId).order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('se_coursework').select('*').eq('user_id', userId).order('chapter'),
    supabase.from('se_checkins').select('*').eq('user_id', userId).order('week_of', { ascending: false }).limit(8),
    supabase.rpc('se_people', { p_user: userId }),
  ]);
  const isSelf = viewer.id === userId;
  const desk = isDesk(viewer);
  const canApprove = desk || (viewer.account_type === 'c_suite' && viewer.status === 'approved');
  const manage = desk || canApprove || r.mentor_id === viewer.id || r.upline_id === viewer.id;
  const names = Object.fromEntries((people || []).map((p) => [p.id, p.name]));
  const prog = Object.fromEntries((progress || []).map((p) => [p.chapter, p]));
  const T = tasks || [];
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const deadlines = [
    ...T.filter((t) => t.status !== 'done' && t.due_date && t.due_date <= soon).map((t) => ({ when: t.due_date, what: t.title, kind: 'Task', late: t.due_date < today })),
    ...(courses || []).filter((c) => c.status !== 'done' && c.target_date && c.target_date <= soon).map((c) => ({ when: c.target_date, what: c.course, kind: 'Course', late: c.target_date < today })),
    ...(r.training_ends && r.phase === 'training' && r.training_ends <= soon ? [{ when: r.training_ends, what: 'Training phase ends', kind: 'Milestone', late: false }] : []),
  ].sort((a, b) => a.when.localeCompare(b.when));
  const thisWeek = (checkins || []).find((c) => c.week_of === monday());
  const cur = (chapters || []).find((c) => c.num === r.current_chapter) || (chapters || [])[0];

  let mentors = [], uplines = [], projects = [];
  if (manage) {
    const [{ data: ppl }, { data: pr }] = await Promise.all([
      desk || canApprove ? supabase.from('profiles').select('id,professional_name,account_type').eq('status', 'approved').not('account_type', 'in', '(neighbor,job_seeker,resident)').order('professional_name') : Promise.resolve({ data: [] }),
      supabase.from('projects').select('id,title').not('status', 'in', '(delivered,cancelled)').order('title'),
    ]);
    mentors = (ppl || []).filter((p) => ['owner', 'admin', 'part_owner', 'c_suite', 'mentor', 'supervisor'].includes(p.account_type));
    uplines = (ppl || []).filter((p) => ['owner', 'part_owner', 'c_suite', 'admin', 'supervisor'].includes(p.account_type));
    projects = pr || [];
  }

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #2f6fd1, #101d3a)' }}>
        <p className="pill">Hero headquarters · {r.se_no}{r.role_track ? ` · ${r.role_track}` : ''}</p>
        <h1>{isSelf ? `Suit up, ${r.name}` : `${r.name}'s HQ`}</h1>
        <p style={{ margin: 0, opacity: .92 }}>
          Chapter {r.current_chapter}: <b>{cur?.title}</b> · {r.hero_level} · {r.phase === 'working' ? 'Approved to work ✓' : r.phase === 'paused' ? 'Paused' : `Training until ${d(r.training_ends)}`}
        </p>
        <p style={{ margin: '6px 0 0', opacity: .92 }}>Supervisor: {r.mentor || 'being assigned'}{r.upline ? ` · Upline: ${r.upline}` : ''}</p>
        <div className="badges" aria-label="Badges">
          {(chapters || []).map((c) => <span key={c.num} className={`badge-coin ${prog[c.num]?.status === 'passed' ? 'on' : ''}`} title={`${c.badge}: Chapter ${c.num} ${c.title}`}>{BADGE_ICON[c.badge]}</span>)}
        </div>
      </section>

      <div className="grid">
        <div className="card"><p className="stat">{r.badges}/8</p><p className="muted">badges</p></div>
        <div className="card"><p className="stat">{r.coursework_pct ?? 0}%</p><p className="muted">coursework progress</p></div>
        <div className="card"><p className="stat">{r.on_time_rate ?? '—'}{r.on_time_rate != null ? '%' : ''}</p><p className="muted">on-time rate</p></div>
        <div className="card"><p className="stat">{r.open_tasks}</p><p className="muted">open tasks{r.overdue ? ` · ${r.overdue} overdue` : ''}</p></div>
        <div className="card"><p style={{ margin: 0 }}><span className={`pill ${BALANCE_PILL[r.balance_status] || 'lock'}`}>{r.balance_status || 'No check-in yet'}</span></p><p className="muted">latest balance{r.escalation ? ` · ${r.escalation}` : ''}</p></div>
      </div>

      {manage && !isSelf && <RosterControls r={r} mentors={mentors} uplines={uplines} desk={desk} canApprove={canApprove} />}

      <div className="card" id="deadlines">
        <h2>Deadlines · next 2 weeks</h2>
        {!deadlines.length && <p className="muted">Nothing due in the next two weeks.</p>}
        {deadlines.map((x, i) => (
          <div key={i} className="file-row" style={{ alignItems: 'center' }}>
            <span><span className="pill">{x.kind}</span> {x.what}</span>
            <span style={{ color: x.late ? 'var(--bad)' : undefined, fontWeight: x.late ? 700 : 400 }}>{x.late ? '⚠ ' : ''}{d(x.when)}</span>
          </div>
        ))}
      </div>

      <div className="card" id="tasks">
        <h2>Task board</h2>
        <TaskBoard userId={userId} tasks={T} manage={manage} isSelf={isSelf} names={names} projects={projects} />
      </div>

      <div className="split">
        <div>
          <div className="card" id="chapters">
            <h2>SE Training Hub · chapters</h2>
            {(chapters || []).map((c) => {
              const p = prog[c.num];
              const locked = c.num > r.current_chapter;
              return (
                <div key={c.num} className={`chapter ${p?.status === 'passed' ? 'passed' : c.num === r.current_chapter ? 'current' : ''} ${locked ? 'locked' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div><b>{BADGE_ICON[c.badge]} Issue #{c.num}: {c.title}</b><div className="muted" style={{ fontSize: '.85rem' }}>{c.skill} · {c.hero_level} · tools: {c.tools}</div></div>
                    <span className={`pill ${p?.status === 'passed' ? 'ok' : p?.status === 'submitted' ? 'wait' : p?.status === 'redo' ? 'bad' : locked ? 'lock' : ''}`}>
                      {p?.status === 'passed' ? `${c.badge} badge ✓` : p?.status === 'submitted' ? 'Proof submitted' : p?.status === 'redo' ? 'Needs another pass' : locked ? 'Locked' : 'In progress'}
                    </span>
                  </div>
                  {!locked && <p style={{ margin: '6px 0 0', fontSize: '.9rem' }}><b>Proof of mastery:</b> {c.proof}</p>}
                  {p?.proof_url && <p style={{ margin: '4px 0 0', fontSize: '.9rem' }}><a href={p.proof_url} target="_blank" rel="noopener noreferrer">Submitted proof ↗</a>{p.proof_note ? ` · ${p.proof_note}` : ''}</p>}
                  {p?.feedback && <p style={{ margin: '4px 0 0', fontSize: '.9rem' }}><b>Supervisor:</b> {p.feedback}</p>}
                  {isSelf && !locked && p?.status !== 'passed' && p?.status !== 'submitted' && <ProofForm chapter={c.num} existing={p} />}
                  {isSelf && !locked && p?.status !== 'passed' && <p style={{ margin: '6px 0 0' }}><a className="btn ghost sm" href={claudeLink(c)} target="_blank" rel="noopener noreferrer">✨ Study with the Claude coach</a></p>}
                  {manage && !isSelf && p?.status === 'submitted' && <ReviewProof userId={userId} chapter={c.num} />}
                </div>
              );
            })}
          </div>

          <div className="card" id="coursework">
            <h2>Coursework</h2>
            <Coursework userId={userId} rows={courses || []} canEdit={isSelf || manage} />
          </div>
        </div>

        <div>
          <div className="card" id="checkins">
            <h2>Weekly check-in</h2>
            {isSelf ? <CheckinForm current={thisWeek} /> : !thisWeek && <p className="muted">No check-in this week yet.</p>}
            {(checkins || []).map((c) => (
              <div key={c.id} className="timeline" style={{ marginTop: 10 }}>
                <div><b>Week of {d(c.week_of)}</b> <span className={`pill ${BALANCE_PILL[c.balance_status] || ''}`}>{c.balance_status}</span>{c.escalation ? <span className="muted"> · {c.escalation}</span> : null}</div>
                <div className="muted" style={{ fontSize: '.85rem' }}>
                  {Number(c.coursework_hours)}h coursework · {Number(c.assignment_hours)}h assignments · {Number(c.coursework_share)}% coursework · confidence {c.confidence ?? '—'}/5 · {c.claude_sessions} Claude sessions{c.deadlines_missed ? ` · ${c.deadlines_missed} missed` : ''}{c.needs_help ? ' · asked for help' : ''}
                </div>
                {c.recommended_action && c.balance_status !== 'Balanced' && <div style={{ fontSize: '.9rem' }}>→ {c.recommended_action}</div>}
                {c.wins && <div style={{ fontSize: '.9rem' }}>🏆 {c.wins}</div>}
                {c.blockers && <div style={{ fontSize: '.9rem' }}>🧱 {c.blockers}</div>}
                {c.mentor_note && <div style={{ fontSize: '.9rem' }}><b>Supervisor:</b> {c.mentor_note}</div>}
                {manage && !isSelf && <MentorNote id={c.id} note={c.mentor_note} />}
              </div>
            ))}
          </div>

          <div className="card">
            <h2>Claude coach</h2>
            <p className="muted" style={{ marginTop: 0 }}>Use Claude to learn faster: explanations, practice and quizzes for your chapter. Be ready to explain any code you submit.</p>
            {cur && <a className="btn" href={claudeLink(cur)} target="_blank" rel="noopener noreferrer">✨ Open a session for Chapter {cur.num}</a>}
          </div>

          {isSelf && <div className="card"><h2>📚 Ghostwriting</h2><p className="muted" style={{ marginTop: 0 }}>Books you are assigned to write show up under 📚 Books in the menu.</p><a className="btn ghost" href="/books">Open Books</a></div>}
          {isSelf && <div className="card"><h2>🏪 Business Packaging</h2><p className="muted" style={{ marginTop: 0 }}>Think for the future: build your own business or side hustle with CVN, only if you choose.</p><a className="btn ghost" href="/business">Open Business Packaging</a></div>}

          <div className="card" id="toolkit">
            <h2>Toolkit</h2>
            {TOOLKIT.filter(([, ch]) => ch <= r.current_chapter + 1).map(([tool, ch, use, note]) => (
              <div key={tool} className="file-row"><div><b>{tool}</b> <span className="muted">· Ch. {ch}</span><div style={{ fontSize: '.9rem' }}>{use}</div><div className="muted" style={{ fontSize: '.8rem' }}>{note}</div></div></div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

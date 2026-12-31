'use client';
// The firm's line of work: start up to the weekly limit, time each project, finish it. Rules live in the database (work_* functions).
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const wk = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const PRIORITY = ['Waiting list', 'Priority spot', 'Paid in full'];
const LONG = 4 * 60; // a timer over four hours may have been left on

export default function Workload({ jobs, rhythm: r, desk }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);

  async function call(fn, args, ok = '') {
    if (busy) return false;
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    setMsg(error ? error.message : ok);
    if (!error) router.refresh();
    return !error;
  }
  const act = (j, action, value = null, ok = '') => call('work_act', { p_job: j.id, p_action: action, p_value: value }, ok);
  function stop(j) {
    const ran = Math.round((Date.now() - new Date(j.running_since)) / 60000);
    if (ran <= LONG) return act(j, 'timer_off', null, 'Time saved.');
    const said = window.prompt(`Your timer ran ${Math.floor(ran / 60)} hours. How many hours did you really work?`, (ran / 60).toFixed(1));
    if (said === null) return;
    const h = Number(said);
    if (!(h >= 0)) return setMsg('Enter the hours as a number, like 2.5.');
    act(j, 'timer_off', Math.round(h * 60), 'Time saved.');
  }
  function addTime(j) {
    const said = window.prompt('How many minutes should we add to this project?');
    if (said === null) return;
    const m = Math.round(Number(said));
    if (!(m >= 1 && m <= 1440)) return setMsg('Enter 1 to 1440 minutes.');
    act(j, 'add_minutes', m, 'Time added.');
  }

  const active = jobs.filter((j) => j.status === 'active'), waiting = jobs.filter((j) => j.status === 'waiting'), done = jobs.filter((j) => j.status === 'done');
  const full = r.used >= r.limit;
  const contact = (j) => (j.email || j.phone) && <p className="muted">{j.email && <a href={`mailto:${j.email}`}>{j.email}</a>}{j.email && j.phone && ' · '}{j.phone && <a href={`tel:${j.phone}`}>{j.phone}</a>}</p>;
  const reply = (j) => (j.replied ? <span className="pill ok">Replied</span> : j.reply_by && <span className={`pill ${j.reply_by < today() ? 'bad' : 'wait'}`}>{j.reply_by < today() ? 'Reply overdue' : `Reply by ${day(j.reply_by)}`}</span>);

  return (
    <>
      <p role="status" className="work-msg">{msg}</p>
      <div className="grid">
        <div className="card"><h3>This week</h3><p className="stat">{r.used} of {r.limit}</p><p className="muted">{full ? 'Full. Finish one or wait for Monday.' : `Room for ${r.limit - r.used} more.`}</p></div>
        <div className="card"><h3>In line</h3><p className="stat">{r.waiting}</p><p className="muted">{r.waiting ? 'Each one has a reply date.' : 'New orders land here.'}</p></div>
        <div className="card"><h3>Usual project</h3><p className="stat">{r.usual_hours ? `${r.usual_hours} h` : '—'}</p><p className="muted">{r.usual_hours ? 'From finished, timed projects.' : 'Time your projects to fill this in.'}</p></div>
      </div>

      <section className="card">
        <h2>Our rhythm</h2>
        <p><b>{r.why}</b></p>
        {desk && r.suggest && <p><button className="btn" disabled={busy} onClick={() => call('work_set_limit', { p_limit: r.suggest }, `The limit is now ${r.suggest} projects a week.`)}>Set the limit to {r.suggest} a week</button></p>}
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Week of</th><th>Started</th><th>Finished</th><th>Project hours</th><th>Clocked hours</th></tr></thead>
            <tbody>{r.weeks.map((w) => <tr key={w.week}><td>{wk(w.week)}</td><td>{w.started}</td><td>{w.finished}</td><td>{w.project_hours}</td><td>{w.clocked_hours}</td></tr>)}</tbody>
          </table>
        </div>
        {r.services.length > 0 && <>
          <h3>How long each service takes</h3>
          <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>Service</th><th>Finished</th><th>Usual hours</th><th>Usual days</th></tr></thead>
            <tbody>{r.services.map((s) => <tr key={s.service}><td>{s.service}</td><td>{s.finished}</td><td>{s.hours}</td><td>{s.days}</td></tr>)}</tbody>
          </table></div>
        </>}
        {desk && <form className="work-limit" onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('n')); call('work_set_limit', { p_limit: n }, `The limit is now ${n} projects a week.`); }}>
          <label htmlFor="wl">Projects a week</label><input id="wl" name="n" type="number" min="1" max="200" defaultValue={r.limit} key={r.limit} /><button className="btn ghost sm" disabled={busy}>Change</button>
        </form>}
      </section>

      <section>
        <h2>Working on now</h2>
        {!active.length && <p className="muted">Nothing started yet. Pick the next project from the line below.</p>}
        {active.map((j) => {
          const live = j.running_since && now ? Math.max(0, Math.round((now - new Date(j.running_since)) / 60000)) : 0;
          const over = j.usual_hours && Number(j.hours) > Number(j.usual_hours) * 1.25;
          return (
            <div className="card work-job" key={j.id}>
              <div className="work-top"><h3>{j.service}</h3>{reply(j)}</div>
              <p>{j.customer}{j.lead && <> · led by <b>{j.lead}</b></>}</p>
              {j.detail && <p className="muted">{j.detail}</p>}
              {contact(j)}
              <p><b>{j.hours} h</b> so far{j.usual_hours && <> · usually {j.usual_hours} h</>}{over && <> <span className="pill bad">Over the usual time</span></>}{j.running_since && <> <span className="pill ok">Your timer: {Math.floor(live / 60)}h {live % 60}m</span></>}</p>
              <div className="work-acts">
                {j.running_since ? <button className="btn" disabled={busy} onClick={() => stop(j)}>Stop my timer</button> : <button className="btn" disabled={busy} onClick={() => act(j, 'timer_on', null, 'Timer started.')}>Start my timer</button>}
                <button className="btn ghost sm" disabled={busy} onClick={() => addTime(j)}>Add missed time</button>
                {(desk || j.mine) && !j.replied && <button className="btn ghost sm" disabled={busy} onClick={() => act(j, 'replied', null, 'Marked as replied.')}>We replied</button>}
                {(desk || j.mine) && <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Finish ${j.service} for ${j.customer}?`) && act(j, 'finish', null, 'Finished. Nice work.')}>Finish project</button>}
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <div className="work-top"><h2>In line</h2>{desk && <button className="btn sm" onClick={() => setAdding(!adding)} aria-expanded={adding}>Add a project</button>}</div>
        {adding && <form className="card" onSubmit={async (e) => {
          e.preventDefault(); const f = e.currentTarget, d = new FormData(f);
          if (await call('work_add', { p_service: d.get('service'), p_customer: d.get('customer'), p_email: d.get('email'), p_phone: d.get('phone'), p_detail: d.get('detail'), p_priority: Number(d.get('priority')) }, 'Added to the line.')) { f.reset(); setAdding(false); }
        }}>
          <div className="fields">
            <div><label htmlFor="ws">Service</label><input id="ws" name="service" maxLength={120} required /></div>
            <div><label htmlFor="wc">Customer</label><input id="wc" name="customer" maxLength={200} required /></div>
            <div><label htmlFor="we">Email</label><input id="we" name="email" type="email" /></div>
            <div><label htmlFor="wp">Phone</label><input id="wp" name="phone" type="tel" maxLength={60} /></div>
            <div><label htmlFor="wr">Place in line</label><select id="wr" name="priority">{PRIORITY.map((p, i) => <option key={p} value={i}>{p}</option>)}</select></div>
          </div>
          <label htmlFor="wd">Details</label><input id="wd" name="detail" maxLength={1000} />
          <p><button className="btn" disabled={busy}>Add to the line</button></p>
        </form>}
        {!waiting.length && <p className="muted">No one is waiting.</p>}
        {waiting.map((j, i) => (
          <div className="card work-job" key={j.id}>
            <div className="work-top"><h3>{i + 1}. {j.service}</h3>{reply(j)}</div>
            <p>{j.customer} · {PRIORITY[j.priority]}{j.code && <> · {j.code}</>}</p>
            {j.detail && <p className="muted">{j.detail}</p>}
            {contact(j)}
            <p className="muted">Can start the week of {wk(j.week)}{j.promised_week && j.week > j.promised_week && <> <span className="pill bad">We told them {wk(j.promised_week)}</span></>}</p>
            <div className="work-acts">
              <button className="btn" disabled={busy || full} onClick={() => act(j, 'start', null, 'Started. It is in Working on now.')}>{full ? 'This week is full' : 'Start this project'}</button>
              {desk && !j.replied && <button className="btn ghost sm" disabled={busy} onClick={() => act(j, 'replied', null, 'Marked as replied.')}>We replied</button>}
              {desk && <label className="work-pri">Place in line <select value={j.priority} disabled={busy} onChange={(e) => act(j, 'priority', Number(e.target.value), 'Place in line changed.')}>{PRIORITY.map((p, n) => <option key={p} value={n}>{p}</option>)}</select></label>}
              {desk && <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Cancel ${j.service} for ${j.customer}?`) && act(j, 'cancel', null, 'Cancelled.')}>Cancel</button>}
            </div>
          </div>
        ))}
      </section>

      {done.length > 0 && <section className="card"><h2>Finished in the last two weeks</h2>
        <ul>{done.map((j) => <li key={j.id}><b>{j.service}</b> for {j.customer}: {j.hours} h{j.lead && `, ${j.lead}`}</li>)}</ul></section>}
    </>
  );
}

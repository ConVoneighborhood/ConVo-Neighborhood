'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PARTNER_TYPES, RAPPORT, POST_KINDS, REFERRAL_STATUS, MEETING_TYPES } from '@/lib/kinfolk';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const { error } = await fn(supabase);
    setBusy(false);
    if (error) { setMsg(error.message); return false; }
    setMsg(ok || ''); router.refresh(); return true;
  }
  return { act, busy, msg };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);
const Warn = ({ text }) => (text ? <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{text}</p> : null);
const httpsOk = (u) => !u || /^https:\/\//i.test(u.trim());
const clean = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]));

export function PartnerProfileForm({ k }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ partner_type: k.partner_type, organization: k.organization || '', offer: k.offer || '', website: k.website || '' });
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  return (
    <div>
      <div className="fields">
        <div><label>I am a…</label><select value={f.partner_type} onChange={set('partner_type')}>{Object.entries(PARTNER_TYPES).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
        <div><label>Organization</label><input value={f.organization} onChange={set('organization')} /></div>
      </div>
      <label>What I bring to the Neighborhood</label><textarea rows={3} value={f.offer} onChange={set('offer')} placeholder="Services, audience, expertise, introductions…" />
      <label>Website</label><input value={f.website} onChange={set('website')} placeholder="https://" />
      <p><button className="btn" disabled={busy} onClick={() => {
        if (!httpsOk(f.website)) return setWarn('The website must start with https://');
        setWarn(''); act((s) => s.from('kinfolk_profiles').update(clean(f)).eq('user_id', k.user_id), 'Saved.');
      }}>Save</button></p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function PostForm({ firm }) {
  const { act, busy, msg } = useAct();
  const kinds = firm ? Object.keys(POST_KINDS) : ['offer', 'request'];
  const blank = { kind: kinds[0], title: '', body: '', url: '', pinned: false };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>+ Post to the board</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="row-actions">{kinds.map((k) => <button key={k} className={`btn sm ${f.kind === k ? '' : 'ghost'}`} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{POST_KINDS[k]}</button>)}</div>
      <label>Title *</label><input value={f.title} onChange={set('title')} placeholder={f.kind === 'request' ? 'e.g. Looking for a photographer in Accra' : 'e.g. 20% off brand photography for CVN clients'} />
      <label>Details</label><textarea rows={3} value={f.body} onChange={set('body')} />
      <label>Link</label><input value={f.url} onChange={set('url')} placeholder="https:// (optional)" />
      {firm && <label className="choice" style={{ marginTop: 10 }}><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /><span>Pin to the top</span></label>}
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.title.trim()) return setWarn('Add a title.');
          if (!httpsOk(f.url)) return setWarn('The link must start with https://');
          setWarn('');
          if (await act((s) => s.from('partner_posts').insert(clean(f)), firm ? 'Posted. Kinfolks were notified.' : 'Posted. The firm was notified.')) { setF(blank); setOpen(false); }
        }}>Post</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function PostActions({ post, me, firm }) {
  const { act, busy, msg } = useAct();
  const mine = post.author_id === me;
  return (
    <span className="row-actions">
      {!mine && post.open && (post.mine_interested
        ? <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('partner_interest').delete().eq('post_id', post.id).eq('user_id', me))}>✓ Interested</button>
        : <button className="btn sm" disabled={busy} onClick={() => act((s) => s.from('partner_interest').insert({ post_id: post.id }), `${post.author} was notified.`)}>I’m interested</button>)}
      {(mine || firm) && <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('partner_posts').update({ open: !post.open }).eq('id', post.id))}>{post.open ? 'Close' : 'Reopen'}</button>}
      {firm && <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('partner_posts').update({ pinned: !post.pinned }).eq('id', post.id))}>{post.pinned ? 'Unpin' : 'Pin'}</button>}
      {(mine || firm) && <button className="btn ghost sm" aria-label="Delete post" disabled={busy} onClick={() => { if (window.confirm('Delete this post?')) act((s) => s.from('partner_posts').delete().eq('id', post.id)); }}>✕</button>}
      <Note msg={msg} />
    </span>
  );
}

export function ReferForm() {
  const { act, busy, msg } = useAct();
  const blank = { name: '', email: '', phone: '', organization: '', need: '', note: '' };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ Refer a Neighbor</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <p className="muted" style={{ marginTop: 0 }}>Only refer people who agreed to be contacted by ConVo Neighborhood.</p>
      <div className="fields">
        <div><label>Name *</label><input value={f.name} onChange={set('name')} /></div>
        <div><label>Organization</label><input value={f.organization} onChange={set('organization')} /></div>
      </div>
      <div className="fields">
        <div><label>Email</label><input type="email" value={f.email} onChange={set('email')} /></div>
        <div><label>Phone</label><input type="tel" value={f.phone} onChange={set('phone')} /></div>
      </div>
      <label>What do they need?</label>
      <select value={f.need} onChange={set('need')}>
        <option value="">Choose…</option>
        {['Branding', 'Website or app', 'Business consulting', 'Job consulting', 'Software engineering', 'Books / ghostwriting', 'Other'].map((x) => <option key={x}>{x}</option>)}
      </select>
      <label>Notes for the firm</label><textarea rows={3} value={f.note} onChange={set('note')} placeholder="How you know them, timing, budget…" />
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.name.trim()) return setWarn('Add their name.');
          if (!f.email.trim() && !f.phone.trim()) return setWarn('Add an email or a phone number so the firm can reach them.');
          setWarn('');
          if (await act((s) => s.from('referrals').insert(clean(f)), 'Referral sent. The firm will reach out.')) { setF(blank); setOpen(false); }
        }}>Send referral</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function ReferralManage({ r, staff, members, canAssign }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ status: r.status, owner: r.owner_id || '', converted: r.converted_user_id || '', note: r.staff_note || '' });
  return (
    <details style={{ marginTop: 6 }}>
      <summary className="btn ghost sm">Update</summary>
      <div style={{ marginTop: 8 }}>
        <div className="fields">
          <div><label>Status</label><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{Object.entries(REFERRAL_STATUS).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
          {canAssign && <div><label>Firm owner</label><select value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}><option value="">Nobody yet</option>{staff.map((x) => <option key={x.id} value={x.id}>{x.professional_name}</option>)}</select></div>}
        </div>
        {f.status === 'won' && <><label>Their member account (if they joined)</label><select value={f.converted} onChange={(e) => setF({ ...f, converted: e.target.value })}><option value="">Not linked</option>{members.map((x) => <option key={x.id} value={x.id}>{x.professional_name} · {x.member_id}</option>)}</select></>}
        <label>Firm note (the referrer can see this)</label><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <p><button className="btn sm" disabled={busy} onClick={() => act((s) => s.rpc('kin_update_referral', { p_id: r.id, p_status: f.status, p_owner: f.owner || null, p_converted: f.converted || null, p_note: f.note }), 'Saved. The referrer was notified of any status change.')}>Save</button></p>
        <Note msg={msg} />
      </div>
    </details>
  );
}

export function MeetingForm({ partners, mentees, me }) {
  const { act, busy, msg } = useAct();
  const blank = { meeting_date: new Date().toISOString().slice(0, 10), meeting_type: 'Partnership', partner_id: '', mentee_id: '', contact_name: '', attendees: '', topic: '', rapport_rating: '', outcome: '', follow_up: '', follow_up_owner: '', follow_up_due: '', transcript_required: true, transcript_url: '' };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>+ Log a meeting</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="fields">
        <div><label>Date</label><input type="date" value={f.meeting_date} onChange={set('meeting_date')} /></div>
        <div><label>Type</label><select value={f.meeting_type} onChange={set('meeting_type')}>{MEETING_TYPES.map((x) => <option key={x}>{x}</option>)}</select></div>
      </div>
      <div className="fields">
        {partners.length > 0 && <div><label>Partner</label><select value={f.partner_id} onChange={set('partner_id')}><option value="">—</option>{partners.map((x) => <option key={x.id} value={x.id}>{x.id === me ? 'Me' : x.name}</option>)}</select></div>}
        {mentees.length > 0 && <div><label>SE or job seeker</label><select value={f.mentee_id} onChange={set('mentee_id')}><option value="">—</option>{mentees.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
        <div><label>Other contact</label><input value={f.contact_name} onChange={set('contact_name')} placeholder="Name, if not a member" /></div>
      </div>
      <label>Topic or project *</label><input value={f.topic} onChange={set('topic')} />
      <label>Attendees</label><input value={f.attendees} onChange={set('attendees')} placeholder="Names, separated by ;" />
      <label>Rapport (1–5)</label>
      <div className="row-actions" role="radiogroup" aria-label="Rapport rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`btn sm ${String(f.rapport_rating) === String(n) ? '' : 'ghost'}`} aria-pressed={String(f.rapport_rating) === String(n)} onClick={() => setF({ ...f, rapport_rating: n })}>{'★'.repeat(n)}</button>)}</div>
      <label>Outcome</label><textarea rows={2} value={f.outcome} onChange={set('outcome')} />
      <div className="fields">
        <div><label>Follow-up action</label><input value={f.follow_up} onChange={set('follow_up')} /></div>
        <div><label>Owner</label><input value={f.follow_up_owner} onChange={set('follow_up_owner')} /></div>
        <div><label>Due</label><input type="date" value={f.follow_up_due} onChange={set('follow_up_due')} /></div>
      </div>
      <label className="choice" style={{ marginTop: 10 }}><input type="checkbox" checked={f.transcript_required} onChange={(e) => setF({ ...f, transcript_required: e.target.checked })} /><span>Transcript required</span></label>
      {f.transcript_required && <><label>Transcript link</label><input value={f.transcript_url} onChange={set('transcript_url')} placeholder="https:// (you can add it later)" /></>}
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.topic.trim()) return setWarn('Add the topic.');
          if (!httpsOk(f.transcript_url)) return setWarn('The transcript link must start with https://');
          setWarn('');
          const row = clean({ ...f, rapport_rating: f.rapport_rating === '' ? null : Number(f.rapport_rating) });
          if (await act((s) => s.from('kin_meetings').insert(row), 'Meeting logged.')) { setF(blank); setOpen(false); }
        }}>Save meeting</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function TranscriptLink({ id }) {
  const { act, busy, msg } = useAct();
  const [url, setUrl] = useState('');
  return (
    <span className="row-actions" style={{ alignItems: 'center' }}>
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Transcript https://" style={{ width: 200, padding: '4px 8px' }} aria-label="Transcript link" />
      <button className="btn sm" disabled={busy || !/^https:\/\//i.test(url.trim())} onClick={() => act((s) => s.from('kin_meetings').update({ transcript_url: url.trim() }).eq('id', id), 'Added.')}>Add</button>
      <Note msg={msg} />
    </span>
  );
}

export function PartnerManage({ p, staff }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ rapport_stage: p.rapport_stage, relationship_owner_id: p.relationship_owner_id || '', next_touchpoint: p.next_touchpoint || '' });
  return (
    <details style={{ marginTop: 6 }}>
      <summary className="btn ghost sm">Manage</summary>
      <div className="fields" style={{ marginTop: 8 }}>
        <div><label>Rapport stage</label><select value={f.rapport_stage} onChange={(e) => setF({ ...f, rapport_stage: e.target.value })}>{Object.entries(RAPPORT).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
        <div><label>Relationship owner</label><select value={f.relationship_owner_id} onChange={(e) => setF({ ...f, relationship_owner_id: e.target.value })}><option value="">—</option>{staff.map((x) => <option key={x.id} value={x.id}>{x.professional_name}</option>)}</select></div>
        <div><label>Next touchpoint</label><input type="date" value={f.next_touchpoint} onChange={(e) => setF({ ...f, next_touchpoint: e.target.value })} /></div>
      </div>
      <p><button className="btn sm" disabled={busy} onClick={() => act((s) => s.from('kinfolk_profiles').update(clean(f)).eq('user_id', p.user_id), 'Saved.')}>Save</button></p>
      <Note msg={msg} />
    </details>
  );
}

export function PairMentor({ mentors, mentees }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ mentor: '', mentee: '', focus: '' });
  const [warn, setWarn] = useState('');
  return (
    <div>
      <div className="fields">
        <div><label>Kinfolk or supervisor</label><select value={f.mentor} onChange={(e) => setF({ ...f, mentor: e.target.value })}><option value="">Choose…</option>{mentors.map((x) => <option key={x.id} value={x.id}>{x.professional_name}</option>)}</select></div>
        <div><label>SE or job seeker</label><select value={f.mentee} onChange={(e) => setF({ ...f, mentee: e.target.value })}><option value="">Choose…</option>{mentees.map((x) => <option key={x.id} value={x.id}>{x.professional_name} · {x.member_id}</option>)}</select></div>
      </div>
      <label>Focus</label><input value={f.focus} onChange={(e) => setF({ ...f, focus: e.target.value })} placeholder="e.g. Full-stack track, interview prep" />
      <p><button className="btn sm" disabled={busy} onClick={async () => {
        if (!f.mentor || !f.mentee) return setWarn('Choose both people to pair.');
        setWarn('');
        if (await act((s) => s.rpc('kin_set_mentorship', { p_mentor: f.mentor, p_mentee: f.mentee, p_focus: f.focus, p_active: true }), 'Paired. Both were notified.')) setF({ mentor: '', mentee: '', focus: '' });
      }}>Pair them</button></p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function EndMentorship({ mentor, mentee, name }) {
  const { act, busy } = useAct();
  return <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm(`End the pairing with ${name}?`)) act((s) => s.rpc('kin_set_mentorship', { p_mentor: mentor, p_mentee: mentee, p_focus: null, p_active: false })); }}>End</button>;
}

export function ProjectPartners({ projectId, partners, candidates }) {
  const { act, busy, msg } = useAct();
  const [pick, setPick] = useState('');
  const on = new Set(partners.map((p) => p.id));
  return (
    <div>
      {partners.map((p) => (
        <div key={p.id} className="file-row" style={{ alignItems: 'center' }}>
          <span>🤝 {p.name}</span>
          <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.rpc('prj_set_member', { p_project: projectId, p_user: p.id, p_on: false }))}>Remove</button>
        </div>
      ))}
      <div className="row-actions" style={{ marginTop: 8 }}>
        <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ flex: 1, minWidth: 160 }} aria-label="Add a partner">
          <option value="">Add a Kinfolk or Resident…</option>
          {candidates.filter((c) => !on.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.professional_name}</option>)}
        </select>
        <button className="btn sm" disabled={busy || !pick} onClick={async () => { if (await act((s) => s.rpc('prj_set_member', { p_project: projectId, p_user: pick, p_on: true }), 'Added and notified.')) setPick(''); }}>Add</button>
      </div>
      <Note msg={msg} />
    </div>
  );
}

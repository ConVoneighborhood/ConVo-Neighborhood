// Platform logins vault. Each person's usernames and passwords for back-office platforms are encrypted here
// (AES-256-GCM, key from the CVN_VAULT_KEY environment variable) before they reach the database, and only
// the signed-in person can read their own rows (row level security on public.platform_logins).
import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getSession } from '@/lib/supabase/server';
import { hasWorkstation } from '@/lib/workstation';

export const dynamic = 'force-dynamic';

const key = () => {
  const k = process.env.CVN_VAULT_KEY;
  return k && k.length >= 16 ? crypto.createHash('sha256').update(k).digest() : null;
};
const seal = (obj, k) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
};
const open = (s, k) => {
  const b = Buffer.from(s, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
};
const clean = (v) => String(v ?? '').slice(0, 500);
const okKey = (p) => typeof p === 'string' && /^[a-z0-9:_-]{1,80}$/i.test(p);

async function who() {
  const s = await getSession();
  if (!s.user || !hasWorkstation(s.profile)) return { err: NextResponse.json({ error: 'Not allowed' }, { status: 403 }) };
  const k = key();
  if (!k) return { err: NextResponse.json({ error: 'The vault is not switched on yet. Add CVN_VAULT_KEY in Vercel.' }, { status: 503 }) };
  return { ...s, k };
}

// GET /api/vault → which platforms have a saved login. GET /api/vault?platform=x → that login, unlocked.
export async function GET(req) {
  const w = await who();
  if (w.err) return w.err;
  const platform = new URL(req.url).searchParams.get('platform');
  if (!platform) {
    const { data, error } = await w.supabase.from('platform_logins').select('platform, updated_at').eq('user_id', w.user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ saved: (data || []).map((r) => r.platform) });
  }
  if (!okKey(platform)) return NextResponse.json({ error: 'Unknown platform' }, { status: 400 });
  const { data, error } = await w.supabase.from('platform_logins').select('secret').eq('user_id', w.user.id).eq('platform', platform).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ username: '', password: '' });
  try {
    const v = open(data.secret, w.k);
    return NextResponse.json({ username: v.u || '', password: v.p || '' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'This login was saved with a different vault key. Save it again.' }, { status: 409 });
  }
}

export async function POST(req) {
  const w = await who();
  if (w.err) return w.err;
  const b = await req.json().catch(() => ({}));
  if (!okKey(b.platform)) return NextResponse.json({ error: 'Unknown platform' }, { status: 400 });
  const row = { user_id: w.user.id, platform: b.platform, secret: seal({ u: clean(b.username), p: clean(b.password) }, w.k), updated_at: new Date().toISOString() };
  const { error } = await w.supabase.from('platform_logins').upsert(row, { onConflict: 'user_id,platform' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req) {
  const w = await who();
  if (w.err) return w.err;
  const platform = new URL(req.url).searchParams.get('platform');
  if (!okKey(platform)) return NextResponse.json({ error: 'Unknown platform' }, { status: 400 });
  const { error } = await w.supabase.from('platform_logins').delete().eq('user_id', w.user.id).eq('platform', platform);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

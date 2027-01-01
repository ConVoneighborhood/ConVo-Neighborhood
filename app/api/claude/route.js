// Sends a portal conversation to Claude and streams the answer back as plain text.
// The key stays on the server (ANTHROPIC_API_KEY in Vercel). Daily limits are kept in the database.
import { getSession } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-6';
const say = (error, status) => Response.json({ error }, { status });
const SYSTEM = (p) => `You are Claude, working inside the ConVo Neighborhood (CVN) portal with ${p.professional_name || 'a team member'}.
CVN is a branding, consulting and software engineering firm in Austin, Texas. Its words for people: Kinfolks are partners, brand ambassadors and mentors; Neighbors are clients, customers and prospects; Residents are independent contractors.
Help with handbooks, business writing, marketing, websites and code. Keep answers short and in plain language. When asked for a document, write it so it can be pasted straight into Google Docs.
You cannot open or change Google files, the portal database or the website from here. If a task needs one, ask the person to paste the text, or give them text to paste. Never ask for passwords, card numbers or ID numbers. Say so when you are unsure, and do not invent CVN prices, policies or facts.`;

export async function POST(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return say('Bad request.', 415);
  const { supabase, user, profile } = await getSession();
  if (!user) return say('Sign in again to keep going.', 401);
  if (!process.env.ANTHROPIC_API_KEY) return say('Claude is not connected yet. The Owner adds the key in Vercel.', 503);
  let body;
  try { body = await request.json(); } catch { return say('Bad request.', 400); }
  const all = Array.isArray(body?.messages) ? body.messages : [];
  if (!all.length || all.some((m) => !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' || !m.content.trim())) return say('Write a message first.', 400);
  // Keep the newest messages that fit, starting with one from the person.
  const messages = [];
  let size = 0;
  for (const m of all.slice(-30).reverse()) { size += m.content.length; if (messages.length && size > 80000) break; messages.unshift({ role: m.role, content: m.content }); }
  while (messages[0]?.role !== 'user') { if (!messages.length) return say('Write a message first.', 400); messages.shift(); }
  if (messages.at(-1).role !== 'user') return say('Write a message first.', 400);
  if (messages.at(-1).content.length > 60000) return say('That message is too long. Send it in parts.', 413);

  const { data: left, error } = await supabase.rpc('claude_take');
  if (error) return say(/limit/.test(error.message) ? error.message : 'Claude is for the approved CVN team.', /limit/.test(error.message) ? 429 : 403);

  let upstream;
  try {
    upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: request.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 6000, stream: true, system: SYSTEM(profile), messages }),
    });
  } catch { return say('Claude could not be reached. Try again.', 502); }
  if (!upstream.ok) {
    console.error('claude', upstream.status, (await upstream.text()).slice(0, 500));
    return say(upstream.status === 401 ? 'The Claude key is not working. The Owner can check it in Vercel.' : 'Claude is busy or out of credit. Try again in a minute.', 502);
  }

  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = '';
  const stream = upstream.body.pipeThrough(new TransformStream({
    transform(chunk, out) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        let e; try { e = JSON.parse(line.slice(5)); } catch { continue; }
        if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') out.enqueue(enc.encode(e.delta.text));
        else if (e.type === 'message_delta' && e.delta?.stop_reason === 'max_tokens') out.enqueue(enc.encode('\n\n(This answer reached its length limit. Say “continue” for the rest.)'));
        else if (e.type === 'message_delta' && e.delta?.stop_reason === 'refusal') out.enqueue(enc.encode('\n\n(Claude could not help with that one.)'));
        else if (e.type === 'error') out.enqueue(enc.encode('\n\n(The answer was cut off. Try again.)'));
      }
    },
  }));
  return new Response(stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-left-today': String(left ?? '') } });
}

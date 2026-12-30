import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '@/lib/supabase/env';
// The unsubscribe link in marketing email. Opening it only shows a button, because some inboxes open links by themselves.
// Pressing the button, or the inbox's own Unsubscribe button (a POST), takes the person off the list right away.
const page = (title, text, button = '') => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;background:#fff4e6;font:18px/1.6 Arial,sans-serif;color:#2f2219"><main style="max-width:480px;margin:12vh auto;padding:28px;text-align:center;background:#fff;border-radius:18px"><img src="/images/cvn-coin-256.png" width="72" height="72" alt="ConVo Neighborhood"><h1 style="font-size:26px">${title}</h1><p>${text}</p>${button}</main></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
export async function GET() {
  return page('Stop our news?', 'You will not get marketing email from ConVo Neighborhood any more.', '<form method="post"><button style="padding:14px 26px;font:700 18px Arial;color:#fff;background:#b5461a;border:0;border-radius:99px;cursor:pointer">Unsubscribe me</button></form>');
}
export async function POST(_, { params }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return page('That link is not complete', 'Reply to the email with the word STOP and we will take you off.');
  const { data, error } = await createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } }).rpc('mail_unsubscribe', { p_token: token });
  if (error) return new Response('Please try again.', { status: 503 });
  return data ? page('Done. You are off the list.', 'Thank you for the time you spent with us. The door stays open.') : page('We could not find that link', 'Reply to the email with the word STOP and we will take you off.');
}

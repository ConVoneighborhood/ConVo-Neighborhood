import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SITE_URL } from '@/lib/site';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const origin = SITE_URL;
  const code = searchParams.get('code');
  const next = searchParams.get('next') || '/dashboard';
  const providerError = searchParams.get('error_description') || searchParams.get('error');
  const fail = (why) => NextResponse.redirect(`${origin}/login?message=${encodeURIComponent('Sign-in did not finish: ' + why)}`);

  if (providerError) return fail(providerError);
  if (!code) return fail('no sign-in code came back. Please try again.');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(error.message);

  // While accounts are in testing, only the team's accounts may sign in.
  const { data: open } = await supabase.rpc('cvn_login_open', { p_email: data.user.email });
  if (!open) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?message=${encodeURIComponent('Accounts are coming soon. Join the waiting list and we will reach out.')}`);
  }
  return NextResponse.redirect(`${origin}${next.startsWith('/') ? next : '/dashboard'}`);
}

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { typeMatches, wrongTypeMessage } from '@/lib/roles';
import { SITE_URL } from '@/lib/site';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const origin = SITE_URL;
  const code = searchParams.get('code');
  const next = searchParams.get('next') || '/dashboard';
  const type = searchParams.get('type');
  const providerError = searchParams.get('error_description') || searchParams.get('error');
  const fail = (why) => NextResponse.redirect(`${origin}/login?message=${encodeURIComponent('Sign-in did not finish: ' + why)}`);

  if (providerError) return fail(providerError);
  if (!code) return fail('no sign-in code came back. Please try again.');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(error.message);

  // Google sign-in from the login page carries the chosen "I am a…": block the wrong account type.
  if (type) {
    const { data: profile } = await supabase.from('profiles').select('account_type').eq('id', data.user.id).maybeSingle();
    if (!typeMatches(profile, type)) {
      await supabase.auth.signOut();
      const q = new URLSearchParams({ message: wrongTypeMessage(type), type });
      return NextResponse.redirect(`${origin}/login?${q}`);
    }
  }
  return NextResponse.redirect(`${origin}${next.startsWith('/') ? next : '/dashboard'}`);
}

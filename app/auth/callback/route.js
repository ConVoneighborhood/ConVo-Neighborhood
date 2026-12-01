import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') || '/dashboard';
  const providerError = searchParams.get('error_description') || searchParams.get('error');
  const fail = (why) => NextResponse.redirect(`${origin}/login?message=${encodeURIComponent('Sign-in did not finish: ' + why)}`);

  if (providerError) return fail(providerError);
  if (!code) return fail('no sign-in code came back. Please try again.');

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(error.message);
  return NextResponse.redirect(`${origin}${next.startsWith('/') ? next : '/dashboard'}`);
}

import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { SUPABASE_URL, SUPABASE_KEY } from './lib/supabase/env';
import { SITE_URL } from './lib/site';

export async function middleware(request) {
  let response = NextResponse.next({ request });
  if (!SUPABASE_URL || !SUPABASE_KEY) return response;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const p = request.nextUrl.pathname;
  const protectedPath = ['/dashboard', '/onboarding', '/mentor', '/reviews', '/admin', '/notifications', '/projects', '/invoices', '/career', '/kinfolk', '/hq', '/business', '/configure', '/shop', '/messages', '/meet', '/meetings', '/books', '/station', '/referrals', '/releases', '/mail', '/metrics', '/event-checklist', '/workload', '/checklists', '/typing', '/claude', '/goals', '/pathways', '/handover', '/fiverr', '/cafe', '/workspace'].some((x) => p.startsWith(x));
  if (protectedPath && !user) {
    const url = new URL('/login', SITE_URL);
    url.searchParams.set('next', p);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};

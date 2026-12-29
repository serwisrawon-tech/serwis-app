import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';

const PUBLIC = ['/login', '/setup', '/klient'];
const HOMES = { tech: '/t', owner: '/o', manager: '/m' };

export async function middleware(request) {
  const path = request.nextUrl.pathname;
  const go = (to) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    return NextResponse.redirect(url);
  };
  const signedIn = request.cookies.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name) && c.value);

  // Pages hold no data (the database checks every request), so opening one
  // needs no trip to the login server: a cookie check is enough.
  if (request.method === 'GET') {
    if (path !== '/') return signedIn || PUBLIC.some((p) => path.startsWith(p)) ? NextResponse.next() : go('/login');
    const home = HOMES[request.cookies.get('serwis-role')?.value];
    if (signedIn && home) return go(home);
  }

  // server actions and the first visit do need a verified, refreshed session
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico|icon.svg|icon-192.png|icon-512.png|icon-maskable-512.png|apple-touch-icon.png|manifest.webmanifest|sw.js).*)'],
};

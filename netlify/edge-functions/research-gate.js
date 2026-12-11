/*
  Password gate for /research/ (pages, PDFs, fonts, everything under it).

  One password entry gives access for 24 hours from sign-in, then asks again.
  Netlify environment variables (Site configuration > Environment variables):
    RESEARCH_ACCESS  the password people type
    RESEARCH_CHAVI   64 hex characters; signs the access cookie (and decrypts the bundle at build)
  Changing either one signs everyone out.
*/
import { COOKIE, env, validCookie } from './lib/research.js';

export default async (req, context) => {
  const url = new URL(req.url);
  const p = url.pathname;

  if (!env('RESEARCH_ACCESS') || !/^[0-9a-f]{64}$/i.test(env('RESEARCH_CHAVI'))) {
    return new Response('Research is not configured.', { status: 503, headers: { 'cache-control': 'no-store' } });
  }

  if (p === '/research/logout') {
    return new Response(null, { status: 303, headers: { location: '/research/login', 'set-cookie': `${COOKIE}=; Path=/research; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
  }

  if (!(await validCookie(req))) {
    const next = p === '/research' ? '/research/' : p + url.search;
    return new Response(null, { status: 303, headers: { location: `/research/login?next=${encodeURIComponent(next)}`, 'cache-control': 'no-store' } });
  }

  if (p === '/research') return Response.redirect(new URL('/research/', url), 301);

  const res = await context.next();
  const out = new Response(res.body, res);
  out.headers.set('cache-control', 'private, no-store');
  out.headers.set('x-robots-tag', 'noindex, nofollow');
  return out;
};

export const config = { path: ['/research', '/research/*'], excludedPath: ['/research/login', '/research/login/'] };

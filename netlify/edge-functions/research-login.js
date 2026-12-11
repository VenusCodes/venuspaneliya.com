/*
  Sign-in handler for /research/login (GET shows the form, POST checks the password).
  Kept separate from research-gate.js so it can be rate limited without
  limiting page and PDF requests. The gate excludes this path.
  Shared logic lives in lib/research.js.
*/
import { COOKIE, TTL, env, hmac, sha, same, validCookie, safeNext, loginPage } from './lib/research.js';

export default async (req) => {
  const url = new URL(req.url);
  const p = url.pathname;

  if (!env('RESEARCH_ACCESS') || !/^[0-9a-f]{64}$/i.test(env('RESEARCH_CHAVI'))) {
    return new Response('Research is not configured.', { status: 503, headers: { 'cache-control': 'no-store' } });
  }

  if (p === '/research/login' || p === '/research/login/') {
    if (req.method === 'POST') {
      const form = await req.formData().catch(() => null);
      const pw = String(form?.get('password') || '');
      const next = safeNext(String(form?.get('next') || ''));
      if (same(await sha(pw), await sha(env('RESEARCH_ACCESS')))) {
        const exp = Math.floor(Date.now() / 1000) + TTL;
        const value = `${exp}.${await hmac(String(exp))}`;
        return new Response(null, { status: 303, headers: { location: next, 'set-cookie': `${COOKIE}=${value}; Path=/research; Max-Age=${TTL}; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
      }
      await new Promise((r) => setTimeout(r, 800));
      return loginPage(next, 'That password is not right.', 401);
    }
    if (await validCookie(req)) return Response.redirect(new URL(safeNext(url.searchParams.get('next')), url), 303);
    return loginPage(safeNext(url.searchParams.get('next')), '');
  }

  return new Response('Not found', { status: 404 });
};

// 10 requests per 60 seconds per IP, on this path only. Over the limit Netlify answers 429.
export const config = {
  path: ['/research/login', '/research/login/'],
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

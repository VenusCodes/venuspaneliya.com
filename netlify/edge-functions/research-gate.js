/*
  Password gate for /research/ (pages, PDFs, fonts, everything under it).

  One password entry gives access for 24 hours from sign-in, then asks again.
  Netlify environment variables (Site configuration > Environment variables):
    RESEARCH_ACCESS  the password people type
    RESEARCH_CHAVI   64 hex characters; signs the access cookie (and decrypts the bundle at build)
  Changing either one signs everyone out.
*/
const COOKIE = 'vp_research';
const TTL = 24 * 60 * 60; // seconds
const enc = new TextEncoder();

const env = (k) => (globalThis.Netlify?.env?.get(k)) ?? Deno.env.get(k) ?? '';
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(msg) {
  const pwHex = Array.from(await sha(env('RESEARCH_ACCESS')), (b) => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', enc.encode('vp-research:' + env('RESEARCH_CHAVI') + ':' + pwHex),{ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
async function sha(s) { return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function same(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }

async function validCookie(req) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return same(enc.encode(sig), enc.encode(await hmac(exp)));
}

const safeNext = (n) => (typeof n === 'string' && /^\/research(\/[^\s]*)?$/.test(n) && !n.startsWith('/research/login') && !n.startsWith('/research/logout')) ? n : '/research/';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function loginPage(next, error, status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Research, venuspaneliya.com</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f5f1;color:#111317;font-family:Geist,system-ui,sans-serif;padding:24px}
main{width:100%;max-width:400px}img{height:26px;display:block;margin-bottom:48px}h1{font-size:40px;letter-spacing:-.03em;line-height:1;margin:0 0 12px;font-weight:600}
h1 span{display:inline-block;width:.2em;height:.2em;border-radius:50%;background:#f2541b;margin-left:.04em}p{color:#565b63;line-height:1.55;margin:0 0 28px}
label{display:block;font-size:13px;font-weight:500;margin-bottom:8px}input{width:100%;font:16px Geist,system-ui,sans-serif;padding:12px 14px;border:1px solid #dcdad3;border-radius:8px;background:#fff}
input:focus{outline:2px solid #f2541b;outline-offset:1px;border-color:#f2541b}button{margin-top:14px;width:100%;font:500 15px Geist,system-ui,sans-serif;padding:12px;border:0;border-radius:8px;background:#111317;color:#fff;cursor:pointer}
button:hover{background:#2a2d33}.err{color:#b93a0b;font-size:14px;margin:12px 0 0}small{display:block;margin-top:28px;font-size:12.5px;color:#686d75;font-family:'Geist Mono',monospace}</style></head>
<body><main><a href="/"><img src="/assets/logo-primary.svg" alt="venuspaneliya.com"></a><h1>Research<span></span></h1>
<p>Private market research for our dessert cafe. Enter the password to continue.</p>
<form method="post" action="/research/login"><input type="hidden" name="next" value="${esc(next)}">
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Open research</button>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}</form>
<small>Access lasts 24 hours on this device.</small></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
}

export default async (req, context) => {
  const url = new URL(req.url);
  const p = url.pathname;

  if (!env('RESEARCH_ACCESS') || !/^[0-9a-f]{64}$/i.test(env('RESEARCH_CHAVI'))) {
    return new Response('Research is not configured.', { status: 503, headers: { 'cache-control': 'no-store' } });
  }

  if (p === '/research/logout') {
    return new Response(null, { status: 303, headers: { location: '/research/login', 'set-cookie': `${COOKIE}=; Path=/research; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, 'cache-control': 'no-store' } });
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

export const config = { path: ['/research', '/research/*'] };

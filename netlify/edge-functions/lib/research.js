/* Shared helpers for the /research/ gate and login edge functions. Not a function itself. */
export const COOKIE = 'vp_research';
export const TTL = 24 * 60 * 60; // seconds
export const enc = new TextEncoder();

export const env = (k) => (globalThis.Netlify?.env?.get(k)) ?? Deno.env.get(k) ?? '';
export const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function hmac(msg) {
  const pwHex = Array.from(await sha(env('RESEARCH_ACCESS')), (b) => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', enc.encode('vp-research:' + env('RESEARCH_CHAVI') + ':' + pwHex),{ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
export async function sha(s) { return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
export function same(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }

export async function validCookie(req) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return same(enc.encode(sig), enc.encode(await hmac(exp)));
}

export const safeNext = (n) => (typeof n === 'string' && /^\/research(\/[^\s]*)?$/.test(n) && !n.startsWith('/research/login') && !n.startsWith('/research/logout')) ? n : '/research/';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function loginPage(next, error, status = 200) {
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

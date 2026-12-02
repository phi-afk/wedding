// Password gate for the whole site (Cloudflare Pages Function, runs before
// every request — pages, photos, scripts and /api/rsvp alike).
//
// Settings → Variables and Secrets (Production and Preview):
//   SITE_PASSWORD  the shared guest password (not case-sensitive)
//   AUTH_SECRET    long random string used to sign the login cookie
//
// The cookie holds an HMAC of the password, so changing SITE_PASSWORD signs
// everyone out and they need the new one.

const COOKIE = 'lp_auth';
const MAX_AGE = 60 * 60 * 24 * 180; // stay signed in for 180 days

// Served without the password: crawler rules, tab and home-screen icons,
// link-preview image.
const PUBLIC_PATHS = new Set(['/robots.txt', '/favicon.ico', '/apple-touch-icon.png', '/og.jpg']);

// Images for the emailed invitation. Email apps fetch images anonymously
// (Gmail through its own image proxy), so these can't sit behind the
// password. Keep this folder to email images only: anything put in it is
// public. URL parsing has already resolved any '..' in the path.
const PUBLIC_PREFIX = '/email/';

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // The login cookie is Secure, so a browser on http:// accepts the password
  // but drops the cookie and lands back on the password page. Phones typing
  // the bare domain hit exactly that; always move them to https:// first.
  if (url.protocol === 'http:') {
    url.protocol = 'https:';
    return Response.redirect(url.toString(), 301);
  }

  if (!env.SITE_PASSWORD || !env.AUTH_SECRET) {
    return new Response('Site is not configured yet: set SITE_PASSWORD and AUTH_SECRET in Cloudflare.', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (PUBLIC_PATHS.has(url.pathname)) return withHeaders(await next(), 'public, max-age=3600');
  if (url.pathname.startsWith(PUBLIC_PREFIX)) return withHeaders(await next(), 'public, max-age=86400');

  const token = await sign(env.AUTH_SECRET, 'v1:' + normalise(env.SITE_PASSWORD));

  if (url.pathname === '/login') {
    if (request.method !== 'POST') return Response.redirect(url.origin + '/', 303);
    const form = await request.formData();
    const attempt = normalise(form.get('password'));
    const dest = safeNext(form.get('next'));
    if (await sameSecret(env.AUTH_SECRET, attempt, normalise(env.SITE_PASSWORD))) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: dest,
          'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store',
        },
      });
    }
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing a little
    return loginPage(url, dest, true);
  }

  if (constantTimeEqual(readCookie(request, COOKIE), token)) {
    return withHeaders(await next(), 'private, no-cache');
  }

  if (url.pathname.startsWith('/api/')) {
    return Response.json({ ok: false, error: 'Not signed in' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  return loginPage(url, url.pathname + url.search, false);
}

// ---------- helpers ----------

// Phones capitalise the first letter and add trailing spaces; ignore both.
function normalise(v) {
  return String(v || '').trim().toLowerCase();
}

function safeNext(v) {
  const s = String(v || '/');
  // same-site paths only: '//host' and '/\host' would leave the site
  return /^\/(?![\/\\])/.test(s) ? s : '/';
}

async function sign(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Compare two secrets without leaking their length or content through timing.
async function sameSecret(key, a, b) {
  return constantTimeEqual(await sign(key, a), await sign(key, b));
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function withHeaders(response, cacheControl) {
  const res = new Response(response.body, response);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (cacheControl && res.ok) res.headers.set('Cache-Control', cacheControl);
  return res;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loginPage(url, next, wrong) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lucy &amp; Phi — November 28, 2027</title>
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#FBF8F3">
<meta property="og:title" content="Lucy &amp; Phi — November 28, 2027">
<meta property="og:description" content="Join us in Playa del Carmen, Mexico. Use the password from your invitation.">
<meta property="og:image" content="${url.origin}/og.jpg">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&family=Pinyon+Script&family=Jost:wght@300;400&display=swap" rel="stylesheet">
<style>
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px 20px;
  background:#FBF8F3;color:#2B2B2E;font-family:'Jost',system-ui,sans-serif;font-weight:300;font-size:17px;line-height:1.7}
main{width:100%;max-width:440px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:18px}
.eyebrow{margin:0;font-size:13px;letter-spacing:.4em;text-transform:uppercase;color:#A4552F;font-weight:400}
h1{margin:0;font-family:'Pinyon Script',cursive;font-weight:400;font-size:clamp(64px,18vw,96px);line-height:1;color:#1C2638}
h1 span{font-family:'Cormorant Garamond',Georgia,serif;font-style:italic;font-weight:300;font-size:.66em;color:#A4552F}
.date{margin:0;font-family:'Cormorant Garamond',Georgia,serif;font-size:24px;color:#1C2638}
form{width:100%;margin-top:18px;background:#F2EADD;padding:32px 28px;display:flex;flex-direction:column;gap:14px;text-align:left}
label{font-size:12px;letter-spacing:.22em;text-transform:uppercase;font-weight:400;color:#4A4946}
input{font:inherit;width:100%;padding:12px 0;border:0;border-bottom:1px solid #BFAE93;border-radius:0;background:transparent;color:#2B2B2E;font-size:18px}
button{font:inherit;margin-top:8px;background:#1C2638;color:#FBF8F3;border:0;padding:17px 40px;font-size:13px;letter-spacing:.22em;text-transform:uppercase;font-weight:400;cursor:pointer}
button:hover{background:#2A3750}
input:focus,button:focus-visible{outline:2px solid #A4552F;outline-offset:2px}
.err{margin:0;color:#B3261E;font-weight:400}
.hint{margin:0;font-size:14px;color:#5C5A57;text-align:center}
</style>
</head>
<body>
<main>
<p class="eyebrow">Together with their families</p>
<h1>Lucy <span>&amp;</span> Phi</h1>
<p class="date">Sunday, November 28, 2027 · Playa del Carmen</p>
<form method="post" action="/login">
<label for="password">Password</label>
<input id="password" name="password" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required autofocus${wrong ? ' aria-invalid="true" aria-describedby="err"' : ''}>
<input type="hidden" name="next" value="${escapeHtml(next)}">
${wrong ? '<p class="err" id="err" role="alert">That password didn’t match. Please check your invitation and try again.</p>' : ''}
<button type="submit">Enter</button>
</form>
<p class="hint">You’ll find the password on your invitation.</p>
</main>
</body>
</html>`;
  // 200, not 401: message apps only build a link preview from a 200 page.
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

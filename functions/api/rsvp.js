// POST /api/rsvp — checks an RSVP on the server, then hands it to the Google
// Apps Script attached to the "Wedding RSVPs" sheet, which adds the row and
// emails the alert. Only signed-in guests reach this (see ../_middleware.js).
//
// Settings → Variables and Secrets:
//   RSVP_SCRIPT_URL     the Apps Script "Web app" URL (ends in /exec)
//   RSVP_SCRIPT_SECRET  same value as SECRET at the top of Code.gs

const BOOKED = ['Yes, booked with Flight Centre', 'Not yet — booking soon'];

export async function onRequestPost({ request, env }) {
  if (!env.RSVP_SCRIPT_URL || !env.RSVP_SCRIPT_SECRET) {
    return fail(500, 'RSVPs are not set up yet.');
  }

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return fail(400, 'Please check the form and try again.');
  }

  // Spam traps: the hidden "website" field is filled, or the form came back
  // faster than a person can type. Pretend it worked so bots learn nothing.
  if (text(body.website, 500) || Number(body.elapsed) < 2500) return ok();

  const email = text(body.email, 254);
  const attending = body.attending === 'yes' ? 'yes' : body.attending === 'no' ? 'no' : '';
  const adults = whole(body.adults, 1, 4);
  const kids = whole(body.kids, 0, 4);

  // One name per guest: every adult named, kids' names optional. A page
  // loaded before the per-guest fields existed sends a single "name" instead.
  let name, kidNames = '';
  if (Array.isArray(body.adultNames)) {
    if (adults === null || kids === null) return fail(400, 'Please check the number of guests.');
    const adultNames = body.adultNames.slice(0, adults).map((n) => text(n, 100));
    if (adultNames.length !== adults || adultNames.some((n) => !n)) {
      return fail(400, adults === 1 ? 'Please enter your name.' : 'Please enter a name for every adult.');
    }
    name = joinNames(adultNames);
    kidNames = joinNames((Array.isArray(body.kidNames) ? body.kidNames : [])
      .slice(0, kids).map((n) => text(n, 100)).filter(Boolean));
  } else {
    name = text(body.name, 200);
    if (!name) return fail(400, 'Please enter your name(s) as on the invitation.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Please enter a valid email address.');
  if (!attending) return fail(400, 'Please let us know if you can join us.');

  const rsvp = {
    name,
    kidNames,
    email,
    attending,
    adults: '',
    kids: '',
    booked: '',
    dietary: '',
    song: '',
    note: text(body.note, 2000),
  };

  if (attending === 'yes') {
    rsvp.adults = adults;
    rsvp.kids = kids;
    rsvp.booked = BOOKED.includes(body.booked) ? body.booked : '';
    rsvp.dietary = text(body.dietary, 500);
    rsvp.song = text(body.song, 200);
    if (rsvp.adults === null || rsvp.kids === null || !rsvp.booked) {
      return fail(400, 'Please check the number of guests and your booking status.');
    }
  }

  try {
    const res = await fetch(env.RSVP_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret: env.RSVP_SCRIPT_SECRET, rsvp }),
      redirect: 'follow', // Apps Script answers through a redirect to googleusercontent.com
    });
    const reply = await res.json().catch(() => null);
    if (!reply || !reply.ok) {
      console.error('Apps Script rejected the RSVP', res.status, reply);
      return fail(502, 'Could not save your RSVP.');
    }
  } catch (err) {
    console.error('Apps Script unreachable', err);
    return fail(502, 'Could not save your RSVP.');
  }

  return ok();
}

export function onRequest() {
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

// ---------- helpers ----------

// Trimmed string, control characters removed, capped at max length.
function text(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

// "Anna Tran" / "Anna Tran & Ben Tran" / "Anna Tran, Ben Tran & Chloe Tran"
function joinNames(names) {
  if (names.length < 2) return names[0] || '';
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
}

function whole(v, min, max) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function ok() {
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}

function fail(status, error) {
  return Response.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

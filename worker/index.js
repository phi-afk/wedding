// Cloudflare Workers entry point.
//
// The site was first written for Cloudflare Pages (functions/). The project
// was created as a Worker with static assets instead, so this file wires the
// same two pieces in: every request goes through the password gate first
// (run_worker_first in wrangler.jsonc), then either the RSVP handler or the
// static files in public/.

import { onRequest as gate } from '../functions/_middleware.js';
import { onRequestPost as rsvp } from '../functions/api/rsvp.js';

export default {
  async fetch(request, env, ctx) {
    const next = async () => {
      const url = new URL(request.url);
      if (url.pathname === '/api/rsvp') {
        if (request.method === 'POST') return rsvp({ request, env });
        return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
      }
      return env.ASSETS.fetch(request);
    };
    return gate({ request, env, next, waitUntil: ctx.waitUntil.bind(ctx) });
  },
};

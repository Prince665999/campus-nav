// Campus Nav web: static app + a pass-through to the backend.
//
// WHY THIS EXISTS
// Some mobile networks refuse connections to Render's servers directly, so
// the app failed there even though it worked on Wi-Fi. Cloudflare's own
// network is reachable from nearly everywhere. This Worker lets the app
// talk ONLY to its own Cloudflare address: requests for /api/... and
// /media/... are forwarded from here, from Cloudflare's servers, to the
// backend on Render. Everything else (the app itself) is served as before.
//
// Settings (in wrangler.jsonc):
//   BACKEND_URL   the Render address, e.g. https://campus-nav-api-xxxx.onrender.com
//   ASSETS        the built web app (the "dist" folder)

const PROXIED_PREFIXES = ['/api/', '/media/'];

// Photos never change under the same name, so Cloudflare may keep them.
// Anything that is not a success is never kept.
const MEDIA_CACHE = {
  cacheEverything: true,
  cacheTtlByStatus: { '200-299': 31536000, '300-599': -1 },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const isBackendRequest = PROXIED_PREFIXES.some((p) =>
      url.pathname.startsWith(p)
    );
    if (!isBackendRequest) {
      return env.ASSETS.fetch(request); // the app itself
    }

    if (!env.BACKEND_URL) {
      return json({ detail: 'BACKEND_URL is not set on the Worker.' }, 500);
    }

    const target = new URL(url.pathname + url.search, env.BACKEND_URL);

    const headers = new Headers(request.headers);
    // Tell the backend who the real visitor is. It counts rate limits per
    // visitor address; without this every student would look like one.
    const visitor = request.headers.get('CF-Connecting-IP');
    if (visitor) headers.set('X-Forwarded-For', visitor);

    const init = { method: request.method, headers, redirect: 'manual' };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }
    if (request.method === 'GET' && url.pathname.startsWith('/media/')) {
      init.cf = MEDIA_CACHE;
    }

    try {
      return await fetch(target, init);
    } catch (err) {
      return json({ detail: 'The backend could not be reached.' }, 502);
    }
  },
};

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
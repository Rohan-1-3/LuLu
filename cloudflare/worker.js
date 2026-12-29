import { modelAsset } from './models.js';

const json = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/models/')) return modelAsset(request, pathname);
    if (pathname === '/api/health' && request.method === 'GET') return json({ ok: true });
    return pathname.startsWith('/api/') ? json({ error: 'Endpoint not found.' }, 404) : env.ASSETS.fetch(request);
  },
};

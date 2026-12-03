/* Proxy gratuito para o GitHub Pages (Cloudflare Workers) — só precisas dele se o navegador
   bloquear a Deadlock API por CORS.
   1. dash.cloudflare.com → Workers & Pages → Create → Hello World → Edit code → cola este ficheiro → Deploy.
   2. Troca ALLOWED pelo endereço do teu site (sem barra no fim).
   3. Copia o endereço do Worker para js/analytics/config.js (campo proxy).
   Só aceita GET e só reencaminha para as duas origens abaixo. */
const ALLOWED = 'https://O-TEU-UTILIZADOR.github.io';
const TARGETS = { '/dl/': 'https://api.deadlock-api.com/', '/assets/': 'https://assets.deadlock-api.com/' };

export default {
  async fetch(req) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': origin === ALLOWED ? origin : ALLOWED,
      'Vary': 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'GET' } });
    if (req.method !== 'GET') return new Response('Método não permitido', { status: 405, headers: cors });
    if (origin && origin !== ALLOWED) return new Response('Origem não permitida', { status: 403, headers: cors });
    const u = new URL(req.url);
    for (const [prefix, base] of Object.entries(TARGETS)) {
      if (u.pathname.startsWith(prefix)) {
        const live = u.pathname.includes('/live/'); // transmissões em direto (SSE): sem cache, passam aos poucos
        const r = await fetch(base + u.pathname.slice(prefix.length) + u.search, live
          ? { headers: { Accept: 'text/event-stream' } }
          : { headers: { Accept: 'application/json' }, cf: { cacheTtl: 60, cacheEverything: true } });
        return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': live ? 'no-store' : 'public, max-age=60' } });
      }
    }
    return new Response('Não encontrado', { status: 404, headers: cors });
  }
};

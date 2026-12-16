import { analyticsToken, q, rows } from '../lib/analytics.js';

// Cuántas veces se abrió cada proyecto en los últimos 30 días (el plan gratis de Vercel guarda 31). Público y en caché 10 minutos.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  const out = { vistas: {} };
  if (!analyticsToken()) { res.setHeader('Cache-Control', 'public, s-maxage=600'); return res.status(200).json(out); }
  try {
    const until = new Date(), since = new Date(until.getTime() - 30 * 864e5);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    const j = await q('/aggregate', { since: since.toISOString(), until: until.toISOString(), by: ['requestPath'], limit: 100 }, undefined, ctl.signal).finally(() => clearTimeout(t));
    for (const r of rows(j, 'requestPath')) { const id = String(r.k).replace(/^\/proyecto\//, ''); if (id && /^[\w-]{1,64}$/.test(id)) out.vistas[id] = (out.vistas[id] || 0) + r.vistas; }
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
  } catch (e) {
    console.error('ranking', e.status, e.message);
    res.setHeader('Cache-Control', 'public, s-maxage=60');
  }
  return res.status(200).json(out);
}

import { isAdmin } from '../lib/auth.js';

// Estadísticas de visitas. Lee Vercel Web Analytics con un token que vive solo en el servidor.
const API = 'https://api.vercel.com/v1/query/web-analytics/visits';
const PROJECT = process.env.NV_ANALYTICS_PROJECT || process.env.VERCEL_PROJECT_ID || 'prj_TlNzS5ewCLhPfLJFa2OLALrBtHkn';
const TEAM = process.env.NV_ANALYTICS_TEAM || 'team_4QvNiCPq6DHd48K5jW67gKEb';

async function q(path, params, token) {
  const u = new URL(API + path);
  u.searchParams.set('projectId', PROJECT); u.searchParams.set('teamId', TEAM);
  for (const [k, v] of Object.entries(params)) { if (Array.isArray(v)) v.forEach((x) => u.searchParams.append(k, String(x))); else u.searchParams.set(k, String(v)); }
  const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((j && j.error && j.error.message) || `Vercel respondió ${r.status}`); e.status = r.status; throw e; }
  return j;
}
// Cada fila trae la dimensión pedida y los números (pageviews, visitors).
const rows = (j, dim) => ((j && j.data) || []).map((x) => ({ k: x[dim] ?? x.key ?? x.value ?? Object.values(x).find((v) => typeof v === 'string') ?? '', vistas: +(x.pageviews ?? x.total ?? 0), personas: +(x.visitors ?? 0) }));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  if (!isAdmin(req)) return res.status(401).json({ error: 'Iniciá sesión' });
  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  if (!token) return res.status(200).json({ configurado: false });
  const dias = [7, 30, 90].includes(+req.query.dias) ? +req.query.dias : 30;
  const until = new Date(), since = new Date(until.getTime() - (dias - 1) * 864e5); since.setUTCHours(0, 0, 0, 0);
  const base = { since: since.toISOString(), until: until.toISOString() };
  const inicio = "requestPath eq '/'";
  try {
    const [total, home, dia, paginas, paises, equipos, origen] = await Promise.all([
      q('/count', base, token),
      q('/count', { ...base, filter: inicio }, token),
      q('/aggregate', { ...base, by: ['day'], filter: inicio, limit: 100 }, token),
      q('/aggregate', { ...base, by: ['requestPath'], limit: 100 }, token),
      q('/aggregate', { ...base, by: ['country'], limit: 8 }, token),
      q('/aggregate', { ...base, by: ['deviceType'], limit: 5 }, token),
      q('/aggregate', { ...base, by: ['referrerHostname'], limit: 8 }, token),
    ]);
    const num = (j, k) => +((j && (j[k] ?? (j.data && j.data[k]))) ?? 0);
    return res.status(200).json({
      configurado: true, dias, desde: base.since,
      personas: num(total, 'visitors'), vistasTotales: num(total, 'pageviews'), visitasInicio: num(home, 'pageviews'),
      dia: rows(dia, 'day'), paginas: rows(paginas, 'requestPath'), paises: rows(paises, 'country'),
      equipos: rows(equipos, 'deviceType'), origen: rows(origen, 'referrerHostname'),
    });
  } catch (e) {
    console.error('stats', e.status, e.message);
    const msg = e.status === 401 || e.status === 403 ? 'El token de Vercel no es válido o no tiene acceso al equipo «novarion». Creá uno nuevo con ese alcance.'
      : e.status === 404 ? 'Vercel todavía no tiene datos de este sitio. Puede tardar un rato después de las primeras visitas.'
      : 'No se pudieron leer las estadísticas: ' + e.message;
    return res.status(200).json({ configurado: true, error: msg });
  }
}

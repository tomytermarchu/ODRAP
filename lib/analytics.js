// Consultas a Vercel Web Analytics con el token que vive solo en el servidor.
const API = 'https://api.vercel.com/v1/query/web-analytics/visits';
const PROJECT = process.env.NV_ANALYTICS_PROJECT || process.env.VERCEL_PROJECT_ID || 'prj_TlNzS5ewCLhPfLJFa2OLALrBtHkn';
const TEAM = process.env.NV_ANALYTICS_TEAM || 'team_4QvNiCPq6DHd48K5jW67gKEb';
export const analyticsToken = () => process.env.VERCEL_ANALYTICS_TOKEN || '';

export async function q(path, params, token = analyticsToken(), signal) {
  const u = new URL(API + path);
  u.searchParams.set('projectId', PROJECT); u.searchParams.set('teamId', TEAM);
  for (const [k, v] of Object.entries(params)) { if (Array.isArray(v)) v.forEach((x) => u.searchParams.append(k, String(x))); else u.searchParams.set(k, String(v)); }
  const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, signal });
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((j && j.error && j.error.message) || `Vercel respondió ${r.status}`); e.status = r.status; throw e; }
  return j;
}
// Cada fila trae la dimensión pedida y los números (pageviews, visitors).
export const rows = (j, dim) => ((j && j.data) || []).map((x) => ({ k: x[dim] ?? x.key ?? x.value ?? Object.values(x).find((v) => typeof v === 'string') ?? '', vistas: +(x.pageviews ?? x.total ?? 0), personas: +(x.visitors ?? 0) }));

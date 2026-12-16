import { isAdmin } from '../lib/auth.js';
import { readAll } from '../lib/store.js';

// Todo lo que muestra el sitio, en una sola respuesta.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  try {
    const admin = isAdmin(req);
    const { data } = await readAll({ fresh: admin });
    const cnt = new Map();
    for (const p of data.proyectos) if (p.clienteId) cnt.set(p.clienteId, (cnt.get(p.clienteId) || 0) + 1);
    const cli = new Map(data.clientes.map((c) => [c.id, c]));
    const out = {
      proyectos: data.proyectos.map((p) => ({
        id: p.id, nombre: p.nombre, descripcion: p.descripcion || '', creado: p.creado, tipo: p.tipo, redes: p.redes,
        clienteId: p.clienteId, cliente: (cli.get(p.clienteId) || {}).nombre || p.cliente || '',
        medios: (p.medios || []).map((m) => ({ tipo: m.tipo, url: m.url, poster: m.poster || null, ...(admin && m.posterCustom ? { posterCustom: true } : {}), w: m.w || null, h: m.h || null, formato: m.formato || p.tipo, ...(admin ? { size: m.size || 0, dur: m.dur || null } : {}) })),
      })),
      clientes: data.clientes.map((c) => ({ ...c, proyectos: cnt.get(c.id) || 0 })),
      planes: data.planes,
      ajustes: data.ajustes,
      ...(admin ? { historial: (data.historial || []).slice(0, 300) } : {}),
    };
    res.setHeader('Cache-Control', admin ? 'private, no-store' : 'public, s-maxage=120, stale-while-revalidate=86400');
    return res.status(200).json(out);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'No se pudo leer el portafolio' });
  }
}

import crypto from 'node:crypto';
import { Bad, query, route, text } from '../lib/http.js';
import { FORMATOS, REDES_POR_FORMATO, TIPOS, delMedia, isOurMedia, mediaUrls, mutate, readAll } from '../lib/store.js';

const MAX_MEDIOS = 40;
const int = (v, max) => (Number.isFinite(+v) && +v >= 0 ? Math.min(Math.round(+v), max) : null);

function medios(list, tipo) {
  if (!Array.isArray(list)) return [];
  if (list.length > MAX_MEDIOS) throw new Bad(`Máximo ${MAX_MEDIOS} archivos por proyecto`);
  return list.map((m) => {
    const tipo = m && m.tipo === 'video' ? 'video' : m && m.tipo === 'imagen' ? 'imagen' : null;
    if (!tipo || !isOurMedia(m.url)) throw new Bad('Hay un archivo que no se subió bien. Quitalo y volvé a subirlo.');
    const poster = tipo === 'video' && m.poster ? (isOurMedia(m.poster) ? m.poster : null) : null;
    const formato = FORMATOS.includes(m.formato) ? m.formato : null;
    return { tipo, url: m.url, poster, posterCustom: Boolean(poster && m.posterCustom), w: int(m.w, 20000), h: int(m.h, 20000), size: int(m.size, 1e12), dur: tipo === 'video' ? int(m.dur, 86400) : null, formato };
  });
}

export default route({
  // Compatibilidad con la versión anterior del sitio.
  async GET(req, res) {
    const { data } = await readAll();
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=86400');
    return res.status(200).json(data.proyectos);
  },

  async POST(req, res) { return save(req, res, false); },
  async PUT(req, res) { return save(req, res, true); },

  async DELETE(req, res) {
    const id = query(req, 'id');
    let quitar = [];
    await mutate((data) => {
      const p = data.proyectos.find((x) => x.id === id);
      if (!p) throw new Bad('Ese proyecto ya no existe', 404);
      data.proyectos = data.proyectos.filter((x) => x.id !== id);
      const quedan = mediaUrls(data);
      quitar = [...mediaUrls({ proyectos: [p] })].filter((u) => !quedan.has(u));
      return { data };
    });
    await delMedia(quitar);
    return res.status(200).json({ ok: true });
  },
});

async function save(req, res, editar) {
  const b = req.body || {};
  const nombre = text(b.nombre, 120, 'el nombre del proyecto', true);
  const descripcion = text(b.descripcion, 5000, 'la descripción');
  const tipoP = TIPOS.includes(b.tipo) ? b.tipo : null;
  if (!tipoP) throw new Bad('Elegí qué tipo de proyecto es');
  const lista = medios(b.medios).map((m) => ({ ...m, formato: tipoP === 'campana' ? (m.formato || (m.tipo === 'video' ? 'reel' : 'post')) : tipoP }));
  const posibles = new Set(tipoP === 'campana' ? lista.flatMap((m) => REDES_POR_FORMATO[m.formato]) : REDES_POR_FORMATO[tipoP]);
  const redes = [...new Set((Array.isArray(b.redes) ? b.redes : []).filter((r) => posibles.has(r)))];
  if (!redes.length) throw new Bad('Elegí al menos una red social donde se publica');
  const clienteId = b.clienteId ? String(b.clienteId) : null;
  let quitar = [];
  const out = await mutate((data) => {
    if (clienteId && !data.clientes.some((c) => c.id === clienteId)) throw new Bad('Ese cliente ya no existe. Elegí otro.');
    const now = new Date().toISOString();
    const cli = data.clientes.find((c) => c.id === clienteId);
    if (!editar) {
      const p = { id: crypto.randomUUID(), nombre, clienteId, cliente: cli ? cli.nombre : '', descripcion, tipo: tipoP, redes, medios: lista, creado: now, actualizado: now };
      data.proyectos.unshift(p);
      return { data, item: p };
    }
    const i = data.proyectos.findIndex((p) => p.id === String(b.id || ''));
    if (i < 0) throw new Bad('Ese proyecto ya no existe', 404);
    const antes = mediaUrls({ proyectos: [data.proyectos[i]] });
    data.proyectos[i] = { ...data.proyectos[i], nombre, clienteId, cliente: cli ? cli.nombre : '', descripcion, tipo: tipoP, redes, medios: lista, actualizado: now };
    const quedan = mediaUrls(data);
    quitar = [...antes].filter((u) => !quedan.has(u));
    return { data, item: data.proyectos[i] };
  });
  await delMedia(quitar);
  return res.status(editar ? 200 : 201).json({ id: out.item.id });
}

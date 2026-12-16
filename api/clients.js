import crypto from 'node:crypto';
import { Bad, igHandle, query, route, text } from '../lib/http.js';
import { adminName } from '../lib/auth.js';
import { delMedia, isOurMedia, mediaUrls, mutate, registrar } from '../lib/store.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
const plural = (n) => `${n} proyecto${n === 1 ? '' : 's'}`;

// Reordenar: recibe la lista completa de ids en el orden deseado.
async function reorder(orden, req, res) {
  if (orden.length > 500) throw new Bad('Demasiados clientes');
  const ids = orden.map(String);
  await mutate((data) => {
    const pos = new Map(ids.map((id, i) => [id, i]));
    // Los que no vinieron en la lista (por ejemplo, recién creados en otra pestaña) quedan al final.
    const antes = data.clientes.map((c) => c.id).join();
    data.clientes = data.clientes.map((c, i) => [c, pos.has(c.id) ? pos.get(c.id) : 1e6 + i]).sort((a, b) => a[1] - b[1]).map(([c]) => c);
    if (antes !== data.clientes.map((c) => c.id).join()) {
      // si el último registro es otro reordenamiento de la misma persona hace menos de 10 min, se actualiza ese
      const h = data.historial && data.historial[0], quien = adminName(req);
      if (h && h.accion === 'reordenó' && h.quien === quien && Date.now() - Date.parse(h.t) < 600e3) data.historial.shift();
      registrar(data, quien, 'reordenó', 'clientes', 'Orden de clientes', data.clientes.slice(0, 6).map((c) => c.nombre).join(', ') + (data.clientes.length > 6 ? '…' : ''));
    }
    return { data };
  });
  return res.status(200).json({ ok: true });
}

async function save(req, res, editar) {
  const b = req.body || {};
  if (editar && Array.isArray(b.orden)) return reorder(b.orden, req, res);
  const nombre = text(b.nombre, 120, 'el nombre del cliente', true);
  const instagram = igHandle(b.instagram);
  const logo = b.logo ? (isOurMedia(b.logo) ? b.logo : null) : null;
  if (b.logo && !logo) throw new Bad('El logo no se subió bien. Volvé a elegirlo.');
  const c1 = HEX.test(b.c1 || '') ? b.c1 : '#8e3aa0', c2 = HEX.test(b.c2 || '') ? b.c2 : '#4f1585';
  let quitar = [];
  const out = await mutate((data) => {
    const igual = data.clientes.find((c) => c.nombre.trim().toLowerCase() === nombre.toLowerCase() && c.id !== b.id);
    if (igual) throw new Bad('Ya hay un cliente con ese nombre');
    if (!editar) {
      const c = { id: crypto.randomUUID(), nombre, instagram, logo, c1, c2 };
      data.clientes.push(c);
      registrar(data, adminName(req), 'creó', 'cliente', nombre, [instagram && '@' + instagram, logo && 'con logo'].filter(Boolean).join(' · '));
      return { data, item: c };
    }
    const c = data.clientes.find((x) => x.id === String(b.id || ''));
    if (!c) throw new Bad('Ese cliente ya no existe', 404);
    if (c.logo && c.logo !== logo) quitar = [c.logo];
    const det = [c.nombre !== nombre && `nombre: «${c.nombre}» → «${nombre}»`, (c.instagram || '') !== instagram && `Instagram: ${instagram ? '@' + instagram : 'ninguno'}`,
      (c.logo || null) !== logo && (logo ? (c.logo ? 'cambió el logo' : 'agregó el logo') : 'quitó el logo'), (c.c1 !== c1 || c.c2 !== c2) && 'cambió los colores'].filter(Boolean).join(' · ');
    Object.assign(c, { nombre, instagram, logo, c1, c2 });
    registrar(data, adminName(req), 'editó', 'cliente', nombre, det || 'guardó sin cambios');
    for (const p of data.proyectos) if (p.clienteId === c.id) p.cliente = nombre;
    return { data, item: c };
  });
  const usadas = mediaUrls(out.data);
  await delMedia(quitar.filter((u) => !usadas.has(u)));
  return res.status(editar ? 200 : 201).json(out.item);
}

export default route({
  POST: (req, res) => save(req, res, false),
  PUT: (req, res) => save(req, res, true),
  async DELETE(req, res) {
    const id = query(req, 'id');
    let logo = null;
    const out = await mutate((data) => {
      const c = data.clientes.find((x) => x.id === id);
      if (!c) throw new Bad('Ese cliente ya no existe', 404);
      logo = c.logo;
      data.clientes = data.clientes.filter((c) => c.id !== id);
      const n = data.proyectos.filter((p) => p.clienteId === id).length;
      registrar(data, adminName(req), 'eliminó', 'cliente', c.nombre, n ? `sus ${plural(n)} quedan publicados` : '');
      // Los proyectos quedan publicados, con el nombre del cliente pero sin enlace.
      for (const p of data.proyectos) if (p.clienteId === id) p.clienteId = null;
      return { data };
    });
    if (logo && !mediaUrls(out.data).has(logo)) await delMedia([logo]);
    return res.status(200).json({ ok: true });
  },
});

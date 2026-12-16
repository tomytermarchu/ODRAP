import crypto from 'node:crypto';
import { Bad, igHandle, query, route, text } from '../lib/http.js';
import { delMedia, isOurMedia, mediaUrls, mutate } from '../lib/store.js';

const HEX = /^#[0-9a-fA-F]{6}$/;

// Reordenar: recibe la lista completa de ids en el orden deseado.
async function reorder(orden, res) {
  if (orden.length > 500) throw new Bad('Demasiados clientes');
  const ids = orden.map(String);
  await mutate((data) => {
    const pos = new Map(ids.map((id, i) => [id, i]));
    // Los que no vinieron en la lista (por ejemplo, recién creados en otra pestaña) quedan al final.
    data.clientes = data.clientes.map((c, i) => [c, pos.has(c.id) ? pos.get(c.id) : 1e6 + i]).sort((a, b) => a[1] - b[1]).map(([c]) => c);
    return { data };
  });
  return res.status(200).json({ ok: true });
}

async function save(req, res, editar) {
  const b = req.body || {};
  if (editar && Array.isArray(b.orden)) return reorder(b.orden, res);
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
      return { data, item: c };
    }
    const c = data.clientes.find((x) => x.id === String(b.id || ''));
    if (!c) throw new Bad('Ese cliente ya no existe', 404);
    if (c.logo && c.logo !== logo) quitar = [c.logo];
    Object.assign(c, { nombre, instagram, logo, c1, c2 });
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
      // Los proyectos quedan publicados, con el nombre del cliente pero sin enlace.
      for (const p of data.proyectos) if (p.clienteId === id) p.clienteId = null;
      return { data };
    });
    if (logo && !mediaUrls(out.data).has(logo)) await delMedia([logo]);
    return res.status(200).json({ ok: true });
  },
});

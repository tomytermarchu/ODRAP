import crypto from 'node:crypto';
import { Bad, igHandle, query, route, text } from '../lib/http.js';
import { mutate } from '../lib/store.js';

async function save(req, res, editar) {
  const b = req.body || {};
  const nombre = text(b.nombre, 120, 'el nombre del cliente', true);
  const instagram = igHandle(b.instagram);
  const out = await mutate((data) => {
    const igual = data.clientes.find((c) => c.nombre.trim().toLowerCase() === nombre.toLowerCase() && c.id !== b.id);
    if (igual) throw new Bad('Ya hay un cliente con ese nombre');
    if (!editar) {
      const c = { id: crypto.randomUUID(), nombre, instagram };
      data.clientes.push(c);
      return { data, item: c };
    }
    const c = data.clientes.find((x) => x.id === String(b.id || ''));
    if (!c) throw new Bad('Ese cliente ya no existe', 404);
    Object.assign(c, { nombre, instagram });
    for (const p of data.proyectos) if (p.clienteId === c.id) p.cliente = nombre;
    return { data, item: c };
  });
  return res.status(editar ? 200 : 201).json(out.item);
}

export default route({
  POST: (req, res) => save(req, res, false),
  PUT: (req, res) => save(req, res, true),
  async DELETE(req, res) {
    const id = query(req, 'id');
    await mutate((data) => {
      if (!data.clientes.some((c) => c.id === id)) throw new Bad('Ese cliente ya no existe', 404);
      data.clientes = data.clientes.filter((c) => c.id !== id);
      // Los proyectos quedan publicados, con el nombre del cliente pero sin enlace.
      for (const p of data.proyectos) if (p.clienteId === id) p.clienteId = null;
      return { data };
    });
    return res.status(200).json({ ok: true });
  },
});

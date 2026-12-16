import crypto from 'node:crypto';
import { Bad, route, text } from '../lib/http.js';
import { mutate } from '../lib/store.js';

function planes(list) {
  if (!Array.isArray(list)) throw new Bad('Lista de planes inválida');
  if (list.length > 8) throw new Bad('Máximo 8 planes');
  return list.map((p, i) => {
    const nombre = text(p.nombre, 60, `el nombre del plan ${i + 1}`, true);
    const precio = p.precio === '' || p.precio == null ? null : Number(p.precio);
    if (precio !== null && !(Number.isFinite(precio) && precio >= 0 && precio < 1e10)) throw new Bad(`Precio inválido en el plan ${nombre}`);
    return {
      id: typeof p.id === 'string' && p.id.length <= 64 ? p.id : crypto.randomUUID(),
      nombre,
      precio: precio === null ? null : Math.round(precio),
      bajada: text(p.bajada, 140, `la bajada del plan ${nombre}`),
      incluye: text(p.incluye, 1500, `lo que incluye el plan ${nombre}`),
      destacado: Boolean(p.destacado),
    };
  });
}

function ajustes(a) {
  const whatsapp = text(a.whatsapp, 30, 'el número de WhatsApp');
  if (whatsapp && !/^\+?[\d\s()-]{8,}$/.test(whatsapp)) throw new Bad('El WhatsApp tiene que ser un número, por ejemplo +54 3755-434018');
  const n = (v, d) => (Number.isFinite(+v) ? Math.min(100, Math.max(0, Math.round(+v))) : d);
  const f = a.fondo || {};
  return {
    whatsapp, mensaje: text(a.mensaje, 300, 'el mensaje de WhatsApp'),
    fondo: { activo: f.activo !== false, blur: n(f.blur, 10), opacidad: n(f.opacidad, 22), velocidad: n(f.velocidad, 30) },
    mascotas: a.mascotas !== false,
  };
}

// Guarda los planes mensuales y/o los ajustes de contacto.
export default route({
  async PUT(req, res) {
    const b = req.body || {};
    const nuevosPlanes = b.planes !== undefined ? planes(b.planes) : undefined;
    const nuevosAjustes = b.ajustes !== undefined ? b.ajustes : undefined;
    const out = await mutate((data) => {
      if (nuevosPlanes) data.planes = nuevosPlanes;
      if (nuevosAjustes) data.ajustes = ajustes({ ...data.ajustes, ...nuevosAjustes, fondo: { ...data.ajustes.fondo, ...(nuevosAjustes.fondo || {}) } });
      return { data, item: { planes: data.planes, ajustes: data.ajustes } };
    });
    return res.status(200).json(out.item);
  },
});

import crypto from 'node:crypto';
import { Bad, route, text } from '../lib/http.js';
import { adminName } from '../lib/auth.js';
import { mutate, registrar } from '../lib/store.js';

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

// Redes de la agencia: acepta el enlace completo o, en Instagram, TikTok y X, también @usuario.
const REDES = {
  instagram: { n: 'Instagram', hosts: ['instagram.com'], user: (u) => `https://www.instagram.com/${u}/` },
  youtube: { n: 'YouTube', hosts: ['youtube.com', 'youtu.be'], user: (u) => `https://www.youtube.com/@${u}` },
  tiktok: { n: 'TikTok', hosts: ['tiktok.com'], user: (u) => `https://www.tiktok.com/@${u}` },
  x: { n: 'X', hosts: ['x.com', 'twitter.com'], user: (u) => `https://x.com/${u}` },
};
function redLink(k, v) {
  const s = String(v || '').trim(); if (!s) return '';
  const r = REDES[k];
  if (/^@?[\w.]{1,40}$/.test(s) && !/\.(com|be)$/i.test(s)) return r.user(s.replace(/^@/, ''));
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { throw new Bad(`El enlace de ${r.n} no es válido`); }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  if (!r.hosts.some((h) => host === h || host.endsWith('.' + h))) throw new Bad(`El enlace de ${r.n} tiene que ser de ${r.hosts[0]}`);
  u.protocol = 'https:';
  return u.href.slice(0, 300);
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
    redes: Object.fromEntries(Object.keys(REDES).map((k) => [k, redLink(k, (a.redes || {})[k])])),
  };
}

// Guarda los planes mensuales y/o los ajustes de contacto.
export default route({
  async PUT(req, res) {
    const b = req.body || {};
    const nuevosPlanes = b.planes !== undefined ? planes(b.planes) : undefined;
    const nuevosAjustes = b.ajustes !== undefined ? b.ajustes : undefined;
    const out = await mutate((data) => {
      const quien = adminName(req);
      if (nuevosPlanes) {
        const a = new Map(data.planes.map((p) => [p.id, p]));
        const det = nuevosPlanes.map((p) => { const o = a.get(p.id); return !o ? `nuevo: ${p.nombre}` : o.precio !== p.precio ? `${p.nombre}: ${o.precio == null ? 'a consultar' : '$' + o.precio.toLocaleString('es-AR')} → ${p.precio == null ? 'a consultar' : '$' + p.precio.toLocaleString('es-AR')}` : JSON.stringify(o) !== JSON.stringify(p) ? `${p.nombre}: cambió el texto` : ''; }).filter(Boolean);
        const quit = data.planes.filter((p) => !nuevosPlanes.some((x) => x.id === p.id)).map((p) => `quitó: ${p.nombre}`);
        const ord = !det.length && !quit.length && data.planes.map((p) => p.id).join() !== nuevosPlanes.map((p) => p.id).join() ? ['cambió el orden'] : [];
        data.planes = nuevosPlanes;
        registrar(data, quien, 'editó', 'planes', 'Planes mensuales', [...det, ...quit, ...ord].join(' · ') || 'guardó sin cambios');
      }
      if (nuevosAjustes) {
        const o = data.ajustes;
        data.ajustes = ajustes({ ...data.ajustes, ...nuevosAjustes, fondo: { ...data.ajustes.fondo, ...(nuevosAjustes.fondo || {}) }, redes: { ...data.ajustes.redes, ...(nuevosAjustes.redes || {}) } });
        const n = data.ajustes, det = [o.whatsapp !== n.whatsapp && `WhatsApp: ${n.whatsapp || 'ninguno'}`, o.mensaje !== n.mensaje && 'cambió el mensaje de WhatsApp',
          JSON.stringify(o.fondo) !== JSON.stringify(n.fondo) && (o.fondo.activo !== n.fondo.activo ? (n.fondo.activo ? 'activó el fondo' : 'apagó el fondo') : 'ajustó el fondo'),
          o.mascotas !== n.mascotas && (n.mascotas ? 'activó las mascotas' : 'apagó las mascotas'),
          ...Object.keys(REDES).filter((k) => ((o.redes || {})[k] || '') !== (n.redes[k] || '')).map((k) => (n.redes[k] ? `${(o.redes || {})[k] ? 'cambió' : 'agregó'} ${REDES[k].n}` : `quitó ${REDES[k].n}`))].filter(Boolean).join(' · ');
        if (det) registrar(data, quien, 'editó', 'sitio', 'Ajustes del sitio', det);
      }
      return { data, item: { planes: data.planes, ajustes: data.ajustes } };
    });
    return res.status(200).json(out.item);
  },
});

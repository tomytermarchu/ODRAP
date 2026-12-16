import crypto from 'node:crypto';
import { isAdmin, sameOrigin } from '../lib/auth.js';
import { delImage, mutate, putImage, readAll } from '../lib/store.js';

const MAX_IMG = 3 * 1024 * 1024;
const TYPES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
};
const PUBLIC = ['id', 'nombre', 'cliente', 'descripcion', 'imagen', 'creado'];
const pick = (p) => Object.fromEntries(PUBLIC.map((k) => [k, p[k] ?? null]));

class Bad extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }

const text = (v, max, label, req) => {
  const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
  if (req && !s) throw new Bad(`Falta ${label}`);
  if (s.length > max) throw new Bad(`${label[0].toUpperCase() + label.slice(1)}: máximo ${max} caracteres`);
  return s;
};

function decodeImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Bad('La imagen tiene que ser JPG, PNG o WebP');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > MAX_IMG) throw new Bad('La imagen pesa más de 3 MB');
  if (!TYPES[m[1]](buf)) throw new Bad('El archivo no es una imagen válida');
  return { buf, type: m[1] };
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const admin = isAdmin(req);
      const { list } = await readAll({ fresh: admin });
      res.setHeader('Cache-Control', admin ? 'private, no-store' : 'public, s-maxage=120, stale-while-revalidate=86400');
      return res.status(200).json(list.map(pick));
    }
    res.setHeader('Cache-Control', 'no-store');
    if (!sameOrigin(req)) throw new Bad('Origen no permitido', 403);
    if (!isAdmin(req)) throw new Bad('Iniciá sesión para hacer cambios', 401);

    if (req.method === 'POST' || req.method === 'PUT') {
      const b = req.body || {};
      const nombre = text(b.nombre, 120, 'el nombre del proyecto', true);
      const cliente = text(b.cliente, 120, 'el cliente');
      const descripcion = text(b.descripcion, 3000, 'la descripción');
      const img = b.imagen ? decodeImage(b.imagen) : null;
      const id = req.method === 'PUT' ? String(b.id || '') : crypto.randomUUID();
      let nueva = null;
      if (img) nueva = await putImage(id, img.buf, img.type);
      let viejas = [];
      try {
        const out = await mutate((list) => {
          const now = new Date().toISOString();
          if (req.method === 'POST') {
            const p = { id, nombre, cliente, descripcion, imagen: nueva, creado: now, actualizado: now };
            return { list: [p, ...list], item: p };
          }
          const i = list.findIndex((p) => p.id === id);
          if (i < 0) throw new Bad('Ese proyecto ya no existe', 404);
          const prev = list[i];
          const imagen = nueva || (b.quitarImagen ? null : prev.imagen);
          if (prev.imagen && prev.imagen !== imagen) viejas = [prev.imagen];
          list[i] = { ...prev, nombre, cliente, descripcion, imagen, actualizado: now };
          return { list, item: list[i] };
        });
        for (const u of viejas) await delImage(u);
        return res.status(req.method === 'POST' ? 201 : 200).json(pick(out.item));
      } catch (e) {
        if (nueva) await delImage(nueva); // no dejar imágenes huérfanas
        throw e;
      }
    }

    if (req.method === 'DELETE') {
      const id = String(req.query?.id || new URL(req.url, 'http://x').searchParams.get('id') || '');
      let borrada = null;
      await mutate((list) => {
        const p = list.find((x) => x.id === id);
        if (!p) throw new Bad('Ese proyecto ya no existe', 404);
        borrada = p.imagen;
        return { list: list.filter((x) => x.id !== id) };
      });
      await delImage(borrada);
      return res.status(200).json({ ok: true });
    }
    throw new Bad('Método no permitido', 405);
  } catch (e) {
    if (e instanceof Bad) return res.status(e.code).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: 'No se pudo guardar. Probá de nuevo en un momento.' });
  }
}

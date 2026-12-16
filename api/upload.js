// Subida de fotos y videos.
// - Archivos chicos (fotos, logos, portadas de video, hasta 4 MB): los recibe esta función y los guarda en Blob.
// - Videos grandes: van DIRECTO del navegador a Blob con un permiso firmado y temporal que da esta función
//   (solo al administrador). Eso necesita la variable BLOB_READ_WRITE_TOKEN.
import { issueSignedToken, put } from '@vercel/blob';
import { handleUpload, handleUploadPresigned } from '@vercel/blob/client';
import { isAdmin, sameOrigin } from '../lib/auth.js';
import { Bad, query } from '../lib/http.js';
import { LOCAL, delMedia, isOurMedia, localSave, mediaUrls, readAll } from '../lib/store.js';

const MAX_VIDEO = 300 * 1024 * 1024; // por archivo
const MAX_DIRECT = 4 * 1024 * 1024; // límite de Vercel para lo que pasa por una función: 4,5 MB
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

async function readRaw(req, max) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Bad('El archivo pesa más de 4 MB'); chunks.push(c); }
  return Buffer.concat(chunks);
}
const cleanName = (s) => String(s || 'archivo').replace(/\.[^.]*$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').slice(0, 60) || 'archivo';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    // Diagnóstico para el panel: dice qué falta configurar, sin mostrar ninguna clave.
    if (req.method === 'GET') {
      if (!isAdmin(req)) throw new Bad('Iniciá sesión', 401);
      return res.status(200).json({ local: Boolean(LOCAL), rw: Boolean(process.env.BLOB_READ_WRITE_TOKEN), oidc: Boolean(process.env.BLOB_STORE_ID), maxDirect: MAX_DIRECT });
    }
    if (!sameOrigin(req)) throw new Bad('Origen no permitido', 403);

    if (req.method === 'DELETE') {
      // Borra un archivo subido que al final no se guardó en ningún proyecto ni cliente.
      if (!isAdmin(req)) throw new Bad('Iniciá sesión', 401);
      const url = query(req, 'url');
      if (!isOurMedia(url)) throw new Bad('Archivo inválido');
      const { data } = await readAll({ fresh: true });
      if (!mediaUrls(data).has(url)) await delMedia([url]);
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'POST') throw new Bad('Método no permitido', 405);

    // Subida chica a través de esta función (funciona con cualquier forma de conectar Blob).
    if (query(req, 'direct') === '1' || LOCAL) {
      if (!isAdmin(req)) throw new Bad('Iniciá sesión para subir archivos', 401);
      const type = (query(req, 'type') || String(req.headers['content-type'] || '')).split(';')[0].trim();
      if (!TYPES.includes(type)) throw new Bad('Formato no permitido. Usá JPG, PNG, WebP o MP4.');
      const buf = await readRaw(req, LOCAL ? 1e9 : MAX_DIRECT);
      if (!buf.length) throw new Bad('El archivo llegó vacío');
      const name = `${Date.now()}-${cleanName(query(req, 'name'))}.${EXT[type]}`;
      if (LOCAL) return res.status(200).json({ url: await localSave(name, buf) });
      const r = await put('portafolio/media/' + name, buf, { access: 'public', contentType: type, addRandomSuffix: true });
      return res.status(200).json({ url: r.url });
    }

    // Permiso firmado para subir un video grande directo desde el navegador.
    const body = req.body || {};
    if (!isAdmin(req)) throw new Bad('Iniciá sesión para subir archivos', 401);
    const okPath = (p) => { if (!/^portafolio\/media\/[\w.-]{1,120}$/.test(p)) throw new Bad('Nombre de archivo inválido'); };
    if (body.type === 'blob.generate-presigned-url') {
      // Funciona con la conexión de Blob que ya tenés (OIDC): no necesita BLOB_READ_WRITE_TOKEN.
      const json = await handleUploadPresigned({
        body,
        request: req,
        getSignedToken: async (pathname) => {
          okPath(pathname);
          const token = await issueSignedToken({ pathname, operations: ['put'], allowedContentTypes: TYPES, maximumSizeInBytes: MAX_VIDEO, validUntil: Date.now() + 60 * 60 * 1000 });
          return { token, urlOptions: { addRandomSuffix: true, allowedContentTypes: TYPES, maximumSizeInBytes: MAX_VIDEO } };
        },
      });
      return res.status(200).json(json);
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Bad('Falta la variable BLOB_READ_WRITE_TOKEN en Vercel para subir videos grandes', 500);
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        okPath(pathname);
        return { allowedContentTypes: TYPES, maximumSizeInBytes: MAX_VIDEO, addRandomSuffix: true };
      },
    });
    return res.status(200).json(json);
  } catch (e) {
    if (e instanceof Bad) return res.status(e.code).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: (e && e.message) || 'No se pudo subir el archivo' });
  }
}

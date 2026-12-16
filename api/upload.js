// Subida de fotos y videos DIRECTO desde el navegador a Vercel Blob.
// Esta función solo entrega un permiso firmado y temporal (y solo al administrador),
// así los videos pesados no pasan por el servidor, que acepta como máximo 4,5 MB por pedido.
import { handleUpload } from '@vercel/blob/client';
import { isAdmin, sameOrigin } from '../lib/auth.js';
import { Bad, query } from '../lib/http.js';
import { LOCAL, delMedia, isOurMedia, localSave, mediaUrls, readAll } from '../lib/store.js';

export const MAX_VIDEO = 300 * 1024 * 1024; // por archivo
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!sameOrigin(req)) throw new Bad('Origen no permitido', 403);

    if (req.method === 'DELETE') {
      // Borra un archivo subido que al final no se guardó en ningún proyecto.
      if (!isAdmin(req)) throw new Bad('Iniciá sesión', 401);
      const url = query(req, 'url');
      if (!isOurMedia(url)) throw new Bad('Archivo inválido');
      const { data } = await readAll({ fresh: true });
      if (!mediaUrls(data).has(url)) await delMedia([url]);
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'POST') throw new Bad('Método no permitido', 405);

    if (LOCAL) {
      // Solo pruebas en la compu: recibe el archivo entero.
      if (!isAdmin(req)) throw new Bad('Iniciá sesión', 401);
      const chunks = []; for await (const c of req) chunks.push(c);
      return res.status(200).json({ url: await localSave(query(req, 'name') || 'archivo', Buffer.concat(chunks)) });
    }

    const body = req.body || {};
    if (body.type === 'blob.generate-client-token' && !isAdmin(req)) throw new Bad('Iniciá sesión para subir archivos', 401);
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^portafolio\/media\/[\w.-]{1,120}$/.test(pathname)) throw new Bad('Nombre de archivo inválido');
        return { allowedContentTypes: TYPES, maximumSizeInBytes: MAX_VIDEO, addRandomSuffix: true };
      },
    });
    return res.status(200).json(json);
  } catch (e) {
    if (e instanceof Bad) return res.status(e.code).json({ error: e.message });
    console.error(e);
    return res.status(400).json({ error: (e && e.message) || 'No se pudo preparar la subida' });
  }
}

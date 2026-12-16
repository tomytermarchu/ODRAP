// Guardado del portafolio en Vercel Blob.
// Todos los proyectos viven en UN solo archivo JSON (una lectura por visita, no una por proyecto),
// así el sitio gasta muy pocas operaciones del plan gratuito.
import { put, get, del, BlobPreconditionFailedError } from '@vercel/blob';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const KEY = 'portafolio/proyectos.json';
// Solo para probar en la compu sin Vercel: guarda en una carpeta local.
const LOCAL = process.env.NV_LOCAL_DIR || '';

async function localRead() {
  try {
    const txt = await fs.readFile(path.join(LOCAL, 'proyectos.json'), 'utf8');
    const st = await fs.stat(path.join(LOCAL, 'proyectos.json'));
    return { list: JSON.parse(txt).proyectos || [], etag: String(st.mtimeMs) };
  } catch { return { list: [], etag: null }; }
}

export async function readAll({ fresh = false } = {}) {
  if (LOCAL) return localRead();
  const r = await get(KEY, { access: 'public', useCache: !fresh });
  if (!r || r.statusCode !== 200) return { list: [], etag: null };
  const txt = await new Response(r.stream).text();
  let data = {};
  try { data = JSON.parse(txt); } catch { data = {}; }
  return { list: Array.isArray(data.proyectos) ? data.proyectos : [], etag: r.blob.etag || null };
}

async function writeAll(list, etag) {
  const body = JSON.stringify({ proyectos: list, actualizado: new Date().toISOString() });
  if (LOCAL) {
    await fs.mkdir(LOCAL, { recursive: true });
    await fs.writeFile(path.join(LOCAL, 'proyectos.json'), body);
    return;
  }
  await put(KEY, body, {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

// Lee, cambia y guarda. Si otra pestaña guardó en el medio, vuelve a intentar con lo último.
export async function mutate(fn) {
  for (let i = 0; i < 3; i++) {
    const { list, etag } = await readAll({ fresh: true });
    const out = await fn(list.map((p) => ({ ...p })));
    try {
      await writeAll(out.list, etag);
      return out;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError && i < 2) continue;
      throw e;
    }
  }
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export async function putImage(id, buf, type) {
  const name = `portafolio/img/${id}.${EXT[type]}`;
  if (LOCAL) {
    const file = path.join(LOCAL, 'img', `${id}-${Date.now()}.${EXT[type]}`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, buf);
    return '/__local/img/' + path.basename(file);
  }
  const r = await put(name, buf, { access: 'public', contentType: type, addRandomSuffix: true });
  return r.url;
}

export async function delImage(url) {
  if (!url) return;
  try {
    if (LOCAL) await fs.unlink(path.join(LOCAL, 'img', path.basename(url)));
    else await del(url);
  } catch { /* si ya no estaba, no pasa nada */ }
}

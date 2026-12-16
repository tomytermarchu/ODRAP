// Guardado del portafolio en Vercel Blob.
// Todo el contenido (proyectos, clientes, planes y ajustes) vive en UN solo JSON:
// el sitio público hace una sola lectura por visita y gasta muy pocas operaciones del plan gratis.
// Las fotos y los videos se suben directo desde el navegador a Blob (ver api/upload.js).
import { put, get, del, BlobPreconditionFailedError } from '@vercel/blob';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const KEY = 'portafolio/proyectos.json';
// Solo para probar en la compu sin Vercel: guarda todo en una carpeta local.
export const LOCAL = process.env.NV_LOCAL_DIR || '';

export const DEFAULT_AJUSTES = {
  whatsapp: '+54 3755-434018',
  mensaje: 'Hola Novarion! Vi su portafolio y quiero consultar.',
};

const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente';

// Convierte el formato viejo (un proyecto = una imagen y el cliente como texto) al nuevo.
export function normalize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const clientes = Array.isArray(d.clientes) ? d.clientes.map((c) => ({ id: c.id, nombre: c.nombre || '', instagram: c.instagram || '' })) : [];
  const byName = new Map(clientes.map((c) => [c.nombre.trim().toLowerCase(), c]));
  const proyectos = (Array.isArray(d.proyectos) ? d.proyectos : []).map((p) => {
    let medios = Array.isArray(p.medios) ? p.medios : [];
    if (!Array.isArray(p.medios) && p.imagen) medios = [{ tipo: 'imagen', url: p.imagen }];
    let clienteId = p.clienteId || null;
    const nombreCli = String(p.cliente || '').trim();
    if (!clienteId && nombreCli) {
      let c = byName.get(nombreCli.toLowerCase());
      if (!c) {
        let id = slug(nombreCli), n = 2;
        while (clientes.some((x) => x.id === id)) id = `${slug(nombreCli)}-${n++}`;
        c = { id, nombre: nombreCli, instagram: '' };
        clientes.push(c); byName.set(nombreCli.toLowerCase(), c);
      }
      clienteId = c.id;
    }
    const { imagen, ...rest } = p;
    return { ...rest, clienteId, cliente: nombreCli, medios };
  });
  return {
    proyectos,
    clientes,
    planes: Array.isArray(d.planes) ? d.planes : [],
    ajustes: { ...DEFAULT_AJUSTES, ...(d.ajustes || {}) },
  };
}

async function localRead() {
  try {
    const f = path.join(LOCAL, 'proyectos.json');
    const [txt, st] = await Promise.all([fs.readFile(f, 'utf8'), fs.stat(f)]);
    return { data: normalize(JSON.parse(txt)), etag: String(st.mtimeMs) };
  } catch { return { data: normalize({}), etag: null }; }
}

export async function readAll({ fresh = false } = {}) {
  if (LOCAL) return localRead();
  const r = await get(KEY, { access: 'public', useCache: !fresh });
  if (!r || r.statusCode !== 200) return { data: normalize({}), etag: null };
  let raw = {};
  try { raw = JSON.parse(await new Response(r.stream).text()); } catch { raw = {}; }
  return { data: normalize(raw), etag: r.blob.etag || null };
}

async function writeAll(data, etag) {
  const body = JSON.stringify({ ...data, actualizado: new Date().toISOString() });
  if (LOCAL) {
    await fs.mkdir(LOCAL, { recursive: true });
    await fs.writeFile(path.join(LOCAL, 'proyectos.json'), body);
    return;
  }
  await put(KEY, body, {
    access: 'public', contentType: 'application/json', addRandomSuffix: false,
    allowOverwrite: true, cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {}),
  });
}

// Lee lo último, aplica el cambio y guarda. Si otra pestaña guardó en el medio, reintenta.
export async function mutate(fn) {
  for (let i = 0; i < 3; i++) {
    const { data, etag } = await readAll({ fresh: true });
    const out = await fn(structuredClone(data));
    try { await writeAll(out.data, etag); return out; }
    catch (e) { if (e instanceof BlobPreconditionFailedError && i < 2) continue; throw e; }
  }
}

// Las direcciones de archivos que aceptamos: solo las de nuestro almacenamiento.
export function isOurMedia(url) {
  if (typeof url !== 'string' || url.length > 600) return false;
  if (LOCAL) return /^\/__local\/(media|img)\/[\w.-]+$/.test(url);
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.public.blob.vercel-storage.com') && /^\/portafolio\/(media|img)\//.test(u.pathname);
  } catch { return false; }
}

export function mediaUrls(data) {
  const s = new Set();
  for (const p of data.proyectos) for (const m of p.medios || []) { if (m.url) s.add(m.url); if (m.poster) s.add(m.poster); }
  return s;
}

export async function delMedia(urls) {
  for (const url of urls) {
    if (!url) continue;
    try {
      if (LOCAL) await fs.unlink(path.join(LOCAL, url.split('/')[2], path.basename(url)));
      else if (isOurMedia(url)) await del(url);
    } catch { /* si ya no estaba, no pasa nada */ }
  }
}

// Solo pruebas locales: guarda un archivo subido sin pasar por Blob.
export async function localSave(name, buf) {
  const safe = `${Date.now()}-${String(name).replace(/[^\w.-]+/g, '_').slice(-80)}`;
  await fs.mkdir(path.join(LOCAL, 'media'), { recursive: true });
  await fs.writeFile(path.join(LOCAL, 'media', safe), buf);
  return '/__local/media/' + safe;
}

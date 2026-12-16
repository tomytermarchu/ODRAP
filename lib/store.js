// Guardado del portafolio en Vercel Blob.
// Todo el contenido (proyectos, clientes, planes y ajustes) vive en UN solo JSON:
// el sitio público hace una sola lectura por visita y gasta muy pocas operaciones del plan gratis.
// Las fotos y los videos se suben directo desde el navegador a Blob (ver api/upload.js).
import { put, get, head, del, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const KEY = 'portafolio/proyectos.json';
// Solo para probar en la compu sin Vercel: guarda todo en una carpeta local.
export const LOCAL = process.env.NV_LOCAL_DIR || '';
const HIST_MAX = 500;

export const DEFAULT_AJUSTES = {
  whatsapp: '+54 3755-434018',
  mensaje: 'Hola Novarion! Vi su portafolio y quiero consultar.',
  fondo: { activo: true, blur: 10, opacidad: 22, velocidad: 30 },
  mascotas: true,
  redes: { instagram: '', youtube: '', tiktok: '', x: '' },
};
export const TIPOS = ['reel', 'horizontal', 'post', 'historia', 'campana'];
export const FORMATOS = ['reel', 'horizontal', 'post', 'historia'];
// Redes que tienen sentido para cada formato.
export const REDES_POR_FORMATO = { reel: ['instagram', 'tiktok', 'youtube'], horizontal: ['youtube'], post: ['instagram'], historia: ['instagram'] };

// Para proyectos viejos sin tipo: lo adivina por la forma de la primera pieza.
function guessTipo(medios) {
  const m = medios[0];
  if (!m || !m.w || !m.h) return 'post';
  const r = m.w / m.h;
  if (r < 0.7) return m.tipo === 'video' ? 'reel' : 'historia';
  if (r > 1.3 && m.tipo === 'video') return 'horizontal';
  return 'post';
}

const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente';

// Convierte el formato viejo (un proyecto = una imagen y el cliente como texto) al nuevo.
export function normalize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const clientes = Array.isArray(d.clientes) ? d.clientes.map((c) => ({ id: c.id, nombre: c.nombre || '', instagram: c.instagram || '', logo: c.logo || null, c1: c.c1 || '#8e3aa0', c2: c.c2 || '#4f1585' })) : [];
  const byName = new Map(clientes.map((c) => [c.nombre.trim().toLowerCase(), c]));
  const proyectos = (Array.isArray(d.proyectos) ? d.proyectos : []).map((p) => {
    let medios = Array.isArray(p.medios) ? p.medios : [];
    if (!Array.isArray(p.medios) && p.imagen) medios = [{ tipo: 'imagen', url: p.imagen }];
    let clienteId = p.clienteId || null;
    const nombreCli = String(p.cliente || '').trim();
    // Solo proyectos del formato viejo (sin el campo clienteId) crean el cliente a partir del nombre.
    if (p.clienteId === undefined && nombreCli) {
      let c = byName.get(nombreCli.toLowerCase());
      if (!c) {
        let id = slug(nombreCli), n = 2;
        while (clientes.some((x) => x.id === id)) id = `${slug(nombreCli)}-${n++}`;
        c = { id, nombre: nombreCli, instagram: '', logo: null, c1: '#8e3aa0', c2: '#4f1585' };
        clientes.push(c); byName.set(nombreCli.toLowerCase(), c);
      }
      clienteId = c.id;
    }
    const { imagen, ...rest } = p;
    const tipo = TIPOS.includes(p.tipo) ? p.tipo : guessTipo(medios);
    const redes = Array.isArray(p.redes) && p.redes.length ? p.redes : tipo === 'horizontal' ? ['youtube'] : ['instagram'];
    return { ...rest, clienteId, cliente: nombreCli, medios, tipo, redes };
  });
  return {
    proyectos,
    clientes,
    planes: Array.isArray(d.planes) ? d.planes : [],
    historial: Array.isArray(d.historial) ? d.historial.slice(0, HIST_MAX) : [],
    ajustes: { ...DEFAULT_AJUSTES, ...(d.ajustes || {}), fondo: { ...DEFAULT_AJUSTES.fondo, ...((d.ajustes || {}).fondo || {}) }, redes: { ...DEFAULT_AJUSTES.redes, ...((d.ajustes || {}).redes || {}) } },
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
  if (fresh) {
    // Lectura al día: un archivo público sobrescrito puede quedar hasta 60 s viejo en la caché,
    // así que se pide su versión actual (etag) y se la agrega a la dirección para saltear la caché.
    let h;
    try { h = await head(KEY); } catch (e) { if (e instanceof BlobNotFoundError) return { data: normalize({}), etag: null }; throw e; }
    const r = await fetch(`${h.url}?v=${encodeURIComponent(String(h.etag || h.uploadedAt).replace(/\W/g, ''))}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('No se pudo leer el portafolio (' + r.status + ')');
    let raw = {};
    try { raw = JSON.parse(await r.text()); } catch { raw = {}; }
    return { data: normalize(raw), etag: h.etag || null };
  }
  const r = await get(KEY, { access: 'public' });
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
    try { await writeAll(out.data, i < 2 ? etag : null); return out; }
    catch (e) { if (e instanceof BlobPreconditionFailedError && i < 2) { await new Promise((r) => setTimeout(r, 400 * (i + 1))); continue; } throw e; }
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
  for (const p of data.proyectos || []) for (const m of p.medios || []) { if (m.url) s.add(m.url); if (m.poster) s.add(m.poster); }
  for (const c of data.clientes || []) if (c.logo) s.add(c.logo);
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

// Historial de cambios: quién hizo qué y cuándo. Se guarda junto al portafolio (últimos 500).
export function registrar(data, quien, accion, tipo, nombre, detalle = '') {
  const e = { t: new Date().toISOString(), quien: String(quien || 'Sin nombre').slice(0, 40), accion, tipo, nombre: String(nombre || '').slice(0, 120) };
  if (detalle) e.detalle = String(detalle).slice(0, 400);
  data.historial = [e, ...(data.historial || [])].slice(0, HIST_MAX);
}

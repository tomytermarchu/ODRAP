import { isAdmin, sameOrigin } from './auth.js';

export class Bad extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }

// Envuelve cada función: errores claros y solo el administrador puede cambiar cosas.
export function route(handlers) {
  return async (req, res) => {
    try {
      const fn = handlers[req.method];
      if (!fn) throw new Bad('Método no permitido', 405);
      if (req.method !== 'GET') {
        res.setHeader('Cache-Control', 'no-store');
        if (!sameOrigin(req)) throw new Bad('Origen no permitido', 403);
        if (!isAdmin(req)) throw new Bad('Iniciá sesión para hacer cambios', 401);
      }
      return await fn(req, res);
    } catch (e) {
      if (e instanceof Bad) return res.status(e.code).json({ error: e.message });
      console.error(e);
      return res.status(500).json({ error: 'No se pudo guardar. Probá de nuevo en un momento.' });
    }
  };
}

export const query = (req, k) => String(req.query?.[k] ?? new URL(req.url, 'http://x').searchParams.get(k) ?? '');

export function text(v, max, label, required = false) {
  const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
  if (required && !s) throw new Bad(`Falta ${label}`);
  if (s.length > max) throw new Bad(`${label[0].toUpperCase() + label.slice(1)}: máximo ${max} caracteres`);
  return s;
}

// Acepta "@usuario", "usuario" o el enlace completo de Instagram y guarda solo el usuario.
export function igHandle(v) {
  let s = String(v || '').trim();
  if (!s) return '';
  const m = /instagram\.com\/([^/?#\s]+)/i.exec(s);
  if (m) s = m[1];
  s = s.replace(/^@/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(s)) throw new Bad('El Instagram tiene que ser un usuario (ej: @cafelumbre) o el enlace al perfil');
  return s;
}

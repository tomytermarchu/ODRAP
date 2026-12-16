import { LOCAL } from '../lib/store.js';
import { adminName, checkPassword, configured, endSession, isAdmin, sameOrigin, startSession } from '../lib/auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { const a = isAdmin(req); return res.status(200).json({ admin: a, nombre: a ? adminName(req) : null, configurado: configured(), local: Boolean(LOCAL) }); }
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Origen no permitido' });
  if (req.method === 'DELETE') { endSession(req, res); return res.status(200).json({ ok: true }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  if (!configured()) return res.status(500).json({ error: 'Falta configurar ADMIN_PASSWORD y SESSION_SECRET en Vercel' });
  const pass = req.body && req.body.password;
  const nombre = String((req.body && req.body.nombre) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!nombre) return res.status(400).json({ error: 'Escribí tu nombre, así queda registrado en el historial' });
  if (!checkPassword(pass)) {
    await new Promise((r) => setTimeout(r, 900)); // frena a quien prueba contraseñas
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }
  startSession(req, res, nombre);
  return res.status(200).json({ ok: true, nombre });
}

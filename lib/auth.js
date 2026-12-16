// Sesión del panel de administración: una cookie firmada, sin base de datos.
import crypto from 'node:crypto';

const NAME = 'nv_admin';
const WEEK = 7 * 24 * 3600;

const secret = () => process.env.SESSION_SECRET || '';
const hmac = (v) => crypto.createHmac('sha256', secret()).update(String(v)).digest('base64url');
const hash = (v) => crypto.createHash('sha256').update(String(v)).digest();

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function configured() {
  return Boolean(process.env.ADMIN_PASSWORD && secret().length >= 16);
}

export function checkPassword(pass) {
  const real = process.env.ADMIN_PASSWORD;
  if (!real || typeof pass !== 'string') return false;
  return crypto.timingSafeEqual(hash(pass), hash(real));
}

// La cookie guarda vencimiento + nombre de quien entró, firmados juntos (no se pueden cambiar).
function session(req) {
  if (!configured()) return null;
  const c = cookies(req)[NAME];
  if (!c) return null;
  const [exp, who, sig] = c.split('.');
  if (!exp || !who || !sig || !(Number(exp) > Date.now() / 1000)) return null;
  const good = hmac(exp + '.' + who);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let nombre = ''; try { nombre = Buffer.from(who, 'base64url').toString('utf8'); } catch {}
  return { nombre: nombre || 'Sin nombre' };
}
export const isAdmin = (req) => Boolean(session(req));
export const adminName = (req) => (session(req) || {}).nombre || 'Sin nombre';

const secure = (req) => (String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '');

export function startSession(req, res, nombre) {
  const exp = Math.floor(Date.now() / 1000) + WEEK, who = Buffer.from(String(nombre || 'Sin nombre').slice(0, 40), 'utf8').toString('base64url');
  res.setHeader('Set-Cookie', `${NAME}=${exp}.${who}.${hmac(exp + '.' + who)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${WEEK}${secure(req)}`);
}

export function endSession(req, res) {
  res.setHeader('Set-Cookie', `${NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure(req)}`);
}

// Los cambios solo se aceptan desde el mismo sitio (evita que otra página los dispare).
export function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = req.headers.origin;
  if (!origin) return true;
  const hosts = [req.headers['x-forwarded-host'], req.headers.host].filter(Boolean).flatMap((h) => String(h).split(',').map((x) => x.trim()));
  try { return hosts.includes(new URL(origin).host); } catch { return false; }
}

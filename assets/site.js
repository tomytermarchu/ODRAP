{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOVER = matchMedia('(hover: hover) and (pointer: fine)').matches;
const fecha = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const anio = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear(); };
const safe = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('/__local/')) ? u : '');
const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
const money = (n) => '$ ' + Math.round(n).toLocaleString('es-AR');
const CHEV_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', CHEV_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const RED = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
const FMT = { reel: 'Reel', horizontal: 'Video', post: 'Post', historia: 'Historia' };
const GRUPO = { reel: 'Videos verticales', horizontal: 'Videos', post: 'Publicaciones', historia: 'Historias' };
const REDES_POR_FORMATO = { reel: ['instagram', 'tiktok', 'youtube'], horizontal: ['youtube'], post: ['instagram'], historia: ['instagram'] };
const IC = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/></svg>',
  com: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1120 12z"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M14 5l7 7-7 7"/><path d="M21 12H9a6 6 0 00-6 6"/></svg>',
  like: '<svg viewBox="0 0 24 24"><path d="M7 11v9H4v-9z"/><path d="M7 11l4-8a2 2 0 012 2v4h5a2 2 0 012 2.3l-1.2 7A2 2 0 0116.8 20H7"/></svg>',
};
let D = { proyectos: [], clientes: [], planes: [], ajustes: {} }, FILTRO = null;
const cli = (id) => D.clientes.find((c) => c.id === id);

$('#yr').textContent = new Date().getFullYear();

/* ---------- resorte (movimiento natural, interrumpible) ---------- */
function spring({ from, to, response = 0.3, damping = 1, update }) {
  let x = from, v = 0, raf = 0, last = performance.now();
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  const step = (t) => { let dt = Math.min(0.05, (t - last) / 1000); last = t;
    while (dt > 0) { const h = Math.min(dt, 0.004); v += (-k * (x - to) - c * v) * h; x += v * h; dt -= h; } update(x);
    if (Math.abs(v) > 0.01 || Math.abs(x - to) > 0.01) raf = requestAnimationFrame(step); else update(to); };
  raf = requestAnimationFrame(step);
  return { stop: () => cancelAnimationFrame(raf) };
}
// Inclina un elemento hacia el cursor (logo, proyectos, clientes y planes).
function tilt(host, target, max = 12, onFrame) {
  if (RM || !HOVER) return;
  let rx = 0, ry = 0, s = 1, an = [];
  const set = () => { target.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${s.toFixed(4)})`; onFrame && onFrame(rx, ry); };
  const to = (x, y, sc, r, d) => { an.forEach((a) => a.stop()); an = [
    spring({ from: rx, to: x, response: r, damping: d, update: (v) => { rx = v; set(); } }),
    spring({ from: ry, to: y, response: r, damping: d, update: (v) => { ry = v; set(); } }),
    spring({ from: s, to: sc, response: r, damping: 1, update: (v) => { s = v; set(); } })]; };
  host.addEventListener('pointerenter', () => host.classList.add('on'));
  host.addEventListener('pointermove', (e) => { const r = host.getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); to((0.5 - y) * max, (x - 0.5) * max, 1.03, 0.22, 1); });
  host.addEventListener('pointerleave', () => { host.classList.remove('on'); to(0, 0, 1, 0.5, 0.72); });
}
tilt($('#brand'), $('#brand img'), 24, (rx, ry) => { $('#brand img').style.filter = `drop-shadow(${(-ry * .4).toFixed(1)}px ${(rx * .4 + 5).toFixed(1)}px 9px rgba(0,0,0,.5))`; });

/* ---------- arrastrar con el mouse lo que en el celular se desliza con el dedo ---------- */
// En la PC, el navegador arrastraba la imagen en vez de mover el carrusel. Esto lo mueve, con impulso.
function dragScroll(el, { page = false, onEnd } = {}) {
  let d = null, moved = false;
  el.addEventListener('dragstart', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button:not(.pj),a,video[controls]')) return;
    d = { x: e.clientX, s: el.scrollLeft, id: e.pointerId, on: false, h: [[performance.now(), e.clientX]] }; moved = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.on) { if (Math.abs(dx) < 6) return; d.on = moved = true; el.setPointerCapture(d.id); el.classList.add('grabbing'); el.style.scrollSnapType = 'none'; el.style.scrollBehavior = 'auto'; }
    el.scrollLeft = d.s - dx;
    d.h.push([performance.now(), e.clientX]); if (d.h.length > 6) d.h.shift();
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const g = d; d = null; if (!g.on) return;
    el.classList.remove('grabbing');
    const [t0, x0] = g.h[0], [t1, x1] = g.h[g.h.length - 1];
    const v = t1 > t0 ? (x1 - x0) / ((t1 - t0) / 1000) : 0; // px/s del mouse al soltar
    let left;
    if (page) { // de a una imagen: si lo tiraste con fuerza o lo moviste un cuarto, pasa a la siguiente
      const w = el.clientWidth, i0 = Math.round(g.s / w), moved2 = g.s - el.scrollLeft;
      const dir = Math.abs(v) > 350 ? -Math.sign(v) : Math.abs(moved2) > w * 0.25 ? -Math.sign(moved2) : 0;
      left = (i0 + dir) * w;
    } else left = el.scrollLeft - (v / 1000) * 0.998 / (1 - 0.998); // proyecta el impulso, como el scroll de Apple
    el.style.scrollBehavior = '';
    el.scrollTo({ left, behavior: RM ? 'auto' : 'smooth' });
    setTimeout(() => { el.style.scrollSnapType = ''; onEnd && onEnd(); }, RM ? 0 : 420);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}
// Flechas ‹ › que se ocultan en los extremos.
function navArrows(el, prev, next, step) {
  const upd = () => { const max = el.scrollWidth - el.clientWidth - 2; prev.hidden = el.scrollLeft <= 2; next.hidden = el.scrollLeft >= max; };
  prev.addEventListener('click', (e) => { e.stopPropagation(); el.scrollBy({ left: -step(), behavior: RM ? 'auto' : 'smooth' }); });
  next.addEventListener('click', (e) => { e.stopPropagation(); el.scrollBy({ left: step(), behavior: RM ? 'auto' : 'smooth' }); });
  el.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); requestAnimationFrame(upd);
  return upd;
}

/* ---------- estadísticas (Vercel Web Analytics, sin cookies) ---------- */
const track = (path) => { try { window.va && window.va('pageview', { path, route: path.replace(/\/[^/]+$/, '/[id]') }); } catch {} };

/* ---------- entradas suaves al hacer scroll ---------- */
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
const reveal = (root = document) => $$('.rv:not(.in)', root).forEach((el) => (io ? io.observe(el) : el.classList.add('in')));

/* ---------- WhatsApp ---------- */
function waLink(tel, msg) {
  const raw = String(tel || '').trim(); let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (!raw.startsWith('+')) { d = d.replace(/^0+/, ''); if (!d.startsWith('54')) d = '54' + d; }
  if (d.startsWith('54') && !d.startsWith('549')) d = '549' + d.slice(2);
  return `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}
const wa = (msg) => waLink((D.ajustes || {}).whatsapp, msg || (D.ajustes || {}).mensaje);
/* Nuestras redes: solo las que tengan enlace */
const SOC = {
  instagram: ['Instagram', '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/>'],
  youtube: ['YouTube', '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.2 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none"/>'],
  tiktok: ['TikTok', '<path d="M14 3.5v11.2a3.7 3.7 0 11-3.7-3.7"/><path d="M14 3.5c.4 2.6 2.2 4.3 4.8 4.5"/>'],
  x: ['X', '<path d="M5 4.5h3.8L19 19.5h-3.8z" fill="currentColor" stroke="none"/><path d="M18.5 4.5L13.4 10.3M10.6 13.5L5.5 19.5" stroke-width="1.9"/>'],
};
function setSoc() {
  const r = (D.ajustes || {}).redes || {}, ks = Object.keys(SOC).filter((k) => typeof r[k] === 'string' && r[k].startsWith('https://'));
  const html = ks.map((k) => `<a href="${esc(r[k])}" target="_blank" rel="noopener" data-soc="${k}" aria-label="Novarion en ${SOC[k][0]}" title="${SOC[k][0]}"><svg viewBox="0 0 24 24" aria-hidden="true">${SOC[k][1]}</svg></a>`).join('');
  for (const id of ['socCta', 'socFoot']) { $('#' + id).innerHTML = html; $('#' + id).hidden = !ks.length; }
}
document.addEventListener('click', (e) => { const a = e.target.closest('[data-soc]'); if (a) track('/accion/' + a.dataset.soc); });
function setWa() {
  const href = wa();
  for (const id of ['waCta', 'waFab']) { const el = $('#' + id); el.hidden = !href; if (href) el.href = href; }
  $('#contacto').hidden = !href;
}

/* ---------- piezas ---------- */
const thumbOf = (m) => (m ? safe(m.tipo === 'video' ? m.poster || '' : m.url) : '');
function avatar(c, size = 30) {
  const st = `width:${size}px;height:${size}px;background:linear-gradient(135deg,${hex(c && c.c1, '#8e3aa0')},${hex(c && c.c2, '#4f1585')})`;
  if (c && safe(c.logo)) return `<span class="av" style="${st}"><img src="${esc(safe(c.logo))}" alt=""></span>`;
  return `<span class="av" style="${st};font-size:${Math.round(size * .42)}px">${esc(((c && c.nombre) || 'N').trim()[0].toUpperCase())}</span>`;
}
const handle = (p) => { const c = cli(p.clienteId); return c && c.instagram ? c.instagram : (c ? c.nombre : 'novarion').toLowerCase().replace(/[^a-z0-9._]+/g, ''); };
function cover(p) {
  const m = (p.medios || [])[0];
  if (!m) return `<span class="ini">${esc((p.nombre || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
  const t = thumbOf(m);
  if (t) return `<img src="${esc(t)}" alt="" loading="lazy" decoding="async">${m.tipo === 'video' ? `<span class="play">${PLAY}</span>` : ''}`;
  return `<video src="${esc(safe(m.url))}#t=0.5" muted playsinline preload="metadata"></video><span class="play">${PLAY}</span>`;
}

/* ---------- fondo: grilla de proyectos girando ---------- */
// Mezcla al azar sin que el mismo proyecto quede al lado (ni en la unión del carrusel)
// y, si se puede, tampoco justo arriba del de la fila anterior.
function shuffleRow(pool, n, above) {
  const out = [], pids = new Set(pool.map((x) => x.pid));
  for (let i = 0; i < n; i++) {
    const prev = out[i - 1], first = out[0], up = above && above[i];
    const ok = (x, strict) => (!prev || x.pid !== prev.pid || pids.size < 2) && (i !== n - 1 || !first || x.pid !== first.pid || pids.size < 3) && (!strict || !up || x.pid !== up.pid || pids.size < 3);
    let cands = pool.filter((x) => ok(x, true));
    if (!cands.length) cands = pool.filter((x) => ok(x, false));
    if (!cands.length) cands = pool;
    out.push(cands[Math.floor(Math.random() * cands.length)]);
  }
  return out;
}
function renderWall() {
  const f = (D.ajustes || {}).fondo || {}, wall = $('#bgwall'), box = $('#bgin');
  const pool = D.proyectos.flatMap((p) => (p.medios || []).map((m) => ({ pid: p.id, url: thumbOf(m) }))).filter((x) => x.url);
  if (f.activo === false || !pool.length) { wall.hidden = true; return; }
  wall.hidden = false;
  wall.style.setProperty('--bgo', (Math.min(100, f.opacidad ?? 22) / 100).toFixed(2));
  wall.style.setProperty('--bgb', ((f.blur ?? 10) * 0.3).toFixed(1) + 'px');
  const vel = f.velocidad ?? 30;
  // Velocidad 1 → muy lento; 100 → una vuelta del carrusel en unos 25 s.
  box.style.setProperty('--dur', vel > 0 ? Math.round(240 - vel * 2.15) + 's' : '0s');
  box.classList.toggle('still', !vel);
  const tileH = Math.max(150, Math.min(260, innerHeight / 3.6)), tileW = tileH * 0.8 + 16;
  const rows = Math.ceil(innerHeight / (tileH + 16)) + 1, per = Math.max(6, Math.ceil(innerWidth / tileW) + 2);
  box.style.setProperty('--th', tileH + 'px');
  let above = null; const html = [];
  for (let r = 0; r < rows; r++) {
    const seq = shuffleRow(pool, per, above); above = seq;
    const cells = seq.map((x) => `<div><img src="${esc(x.url)}" alt="" loading="lazy" decoding="async"></div>`).join('');
    html.push(`<div class="brow ${r % 2 ? 'der' : 'izq'}" style="animation-delay:-${(Math.random() * 30).toFixed(1)}s">${cells}${cells}</div>`);
  }
  box.innerHTML = html.join('');
}
let wallT = 0; addEventListener('resize', () => { clearTimeout(wallT); wallT = setTimeout(renderWall, 400); });

/* ---------- secciones ---------- */
/* Orden: primero lo nuevo (últimos 7 días, con etiqueta), después lo más visto en 30 días. */
const NUEVO_MS = 7 * 864e5;
function ordenarPorVistas(v) {
  const now = Date.now(), t = (p) => Date.parse(p.creado) || 0;
  for (const p of D.proyectos) { p._v = +v[p.id] || 0; p._nuevo = now - t(p) < NUEVO_MS; }
  D.proyectos.sort((a, b) => (b._nuevo - a._nuevo) || (a._nuevo ? t(b) - t(a) : (b._v - a._v) || (t(b) - t(a))));
  const top = D.proyectos.find((p) => !p._nuevo && p._v > 0); if (top) top._top = true;
}
const TIPO_CHIP = { reel: 'Reels', post: 'Posts', historia: 'Historias', campana: 'Campañas', horizontal: 'YouTube' };
let PTIPO = null;
const listaProyectos = () => D.proyectos.filter((p) => (!FILTRO || p.clienteId === FILTRO) && (!PTIPO || p.tipo === PTIPO));
function pcard(p, i) {
    const v = (p.medios || []).filter((m) => m.tipo === 'video').length, f = (p.medios || []).length - v;
    const cnt = (p.medios || []).length > 1 ? `<span class="cnt">${[v && `${v} video${v > 1 ? 's' : ''}`, f && `${f} foto${f > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</span>` : '';
    return `<div class="tl" style="--d:${Math.min(i, 8)}"><div class="tin"><button class="pj" data-p="${esc(p.id)}" aria-label="Ver ${esc(p.nombre)}">
      <div class="cov">${cover(p)}${cnt}<span class="fmt">${esc(p.tipo === 'campana' ? 'Campaña' : FMT[p.tipo] || 'Proyecto')}</span>${p._nuevo ? '<span class="badge new">Nuevo</span>' : p._top ? '<span class="badge top">Más visto</span>' : ''}
      <div class="ovl"><small>${esc(anio(p.creado))}</small><b>${esc(p.nombre)}</b><span>${esc(p.cliente || 'Proyecto propio')}</span><em>Ver proyecto</em></div></div>
      <div class="pjb"><b>${esc(p.nombre)}</b><small>${esc(p.cliente || 'Proyecto propio')}</small></div></button></div></div>`;
}
function renderChips() {
  const base = D.proyectos.filter((p) => !FILTRO || p.clienteId === FILTRO);
  const tipos = Object.keys(TIPO_CHIP).filter((t) => base.some((p) => p.tipo === t));
  if (PTIPO && !tipos.includes(PTIPO)) PTIPO = null;
  $('#pchips').hidden = tipos.length < 2;
  $('#pchips').innerHTML = `<button class="${PTIPO ? '' : 'on'}" data-pt="">Todos <span>${base.length}</span></button>` + tipos.map((t) => `<button class="${PTIPO === t ? 'on' : ''}" data-pt="${t}">${TIPO_CHIP[t]} <span>${base.filter((p) => p.tipo === t).length}</span></button>`).join('');
}
let railUpd = null;
function renderProyectos(animate) {
  const c = cli(FILTRO);
  $('#filt').hidden = !FILTRO;
  if (FILTRO) $('#filt').innerHTML = `<span>Proyectos de <b>${esc(c ? c.nombre : '')}</b></span><button class="btn s g" data-all>Quitar filtro ✕</button>`;
  renderChips();
  const list = listaProyectos();
  $('#pAllN').textContent = `(${list.length})`; $('#pAll').hidden = list.length < 4;
  const rail = $('#grid'); rail.scrollLeft = 0;
  rail.innerHTML = list.length ? list.map(pcard).join('') : `<div class="card empty"><img src="/img/nova-pensando.webp" alt=""><h3>Muy pronto</h3><p class="mute">Estamos sumando los primeros proyectos.</p></div>`;
  $$('#grid .tl').forEach((t) => { tilt(t, $('.tin', t), 10); if (animate && !RM) t.classList.add('pop'); });
  railUpd && railUpd();
}
{
  const rail = $('#grid');
  dragScroll(rail);
  railUpd = navArrows(rail, $('#rprev'), $('#rnext'), () => Math.max(300, rail.clientWidth * 0.8));
  $('#pchips').addEventListener('click', (e) => { const b = e.target.closest('[data-pt]'); if (!b) return; PTIPO = b.dataset.pt || null; renderProyectos(true); });
  $('#pAll').addEventListener('click', () => {
    const list = listaProyectos();
    const ov = sheet(`<div class="in"><h3>${PTIPO ? TIPO_CHIP[PTIPO] : 'Todos los proyectos'}</h3><p class="mute" style="margin:4px 0 0">${list.length} proyecto${list.length === 1 ? '' : 's'}${FILTRO && cli(FILTRO) ? ' de ' + esc(cli(FILTRO).nombre) : ''}.</p></div><div class="pallg">${list.map(pcard).join('')}</div>`);
    $$('.pallg .tl', ov).forEach((t) => { tilt(t, $('.tin', t), 8); if (!RM) t.classList.add('pop'); });
    ov.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; e.stopPropagation(); ov.close(true); openProject(D.proyectos.find((p) => p.id === b.dataset.p)); });
  });
}
function logoTile(c, cls = '') {
  const bg = `background:linear-gradient(135deg,${hex(c.c1, '#8e3aa0')},${hex(c.c2, '#4f1585')})`;
  return `<div class="logo ${cls}" style="${bg}">${safe(c.logo) ? `<img src="${esc(safe(c.logo))}" alt="Logo de ${esc(c.nombre)}">` : `<span class="ini">${esc(c.nombre.trim()[0].toUpperCase())}</span>`}`;
}
const ccard = (c, clone) => `<div class="tl"${clone ? ' aria-hidden="true"' : ''}><div class="tin"><button class="ccard" data-c="${esc(c.id)}" aria-label="Ver ${esc(c.nombre)}"${clone ? ' tabindex="-1"' : ''}>
    ${logoTile(c)}<div class="ovl"><b>${esc(c.nombre)}</b><em>Ver cliente</em></div></div>
    <div class="cb"><b>${esc(c.nombre)}</b><small>${c.instagram ? '@' + esc(c.instagram) : ''}${c.instagram && c.proyectos ? ' · ' : ''}${c.proyectos ? `${c.proyectos} proyecto${c.proyectos > 1 ? 's' : ''}` : ''}</small></div></button></div></div>`;
const clientesVisibles = () => D.clientes.filter((c) => c.nombre);

/* Clientes: una sola fila que gira sola. Se frena al pasar el mouse, y se puede arrastrar o deslizar. */
const MQ = { x: 0, v: 0, set: 0, loop: false, hover: false, drag: null, seen: true, raf: 0, last: 0, moved: false };
const MQ_SPEED = 38; // px por segundo
function renderClientes() {
  const cs = clientesVisibles();
  $('#clientes').hidden = !cs.length; $('[data-sec=clientes]').hidden = !cs.length;
  $('#cAllN').textContent = cs.length ? `(${cs.length})` : '';
  const tr = $('#ctrack');
  tr.innerHTML = cs.map((c) => ccard(c)).join('');
  tr.style.transform = ''; MQ.x = 0; MQ.v = 0;
  requestAnimationFrame(() => {
    const box = $('#cmarq').clientWidth, gap = parseFloat(getComputedStyle(tr).columnGap) || 0;
    MQ.set = tr.scrollWidth + gap;
    MQ.loop = cs.length > 1 && tr.scrollWidth > box - 8;
    $('#cmarq').classList.toggle('loop', MQ.loop);
    if (MQ.loop) { const copies = Math.ceil(box / MQ.set) + 1; tr.innerHTML += Array.from({ length: copies }, () => cs.map((c) => ccard(c, true)).join('')).join(''); }
    $$('#ctrack .tl').forEach((t) => tilt(t, $('.tin', t), 10));
    mqStart();
  });
}
function mqStart() { cancelAnimationFrame(MQ.raf); MQ.last = performance.now(); if (MQ.loop) MQ.raf = requestAnimationFrame(mqTick); }
function mqTick(t) {
  const dt = Math.min(0.05, (t - MQ.last) / 1000); MQ.last = t;
  if (!MQ.drag) {
    const target = MQ.hover || RM ? 0 : -MQ_SPEED;
    MQ.v += (target - MQ.v) * (1 - Math.exp(-dt * (Math.abs(MQ.v) > MQ_SPEED * 1.5 ? 2.2 : 5))); // la inercia del arrastre se apaga suave
    MQ.x += MQ.v * dt;
  }
  if (MQ.set) { MQ.x %= MQ.set; if (MQ.x > 0) MQ.x -= MQ.set; }
  $('#ctrack').style.transform = `translate3d(${MQ.x.toFixed(2)}px,0,0)`;
  if (MQ.seen || MQ.drag) MQ.raf = requestAnimationFrame(mqTick);
}
{
  const m = $('#cmarq');
  m.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') MQ.hover = true; });
  m.addEventListener('pointerleave', () => { MQ.hover = false; });
  m.addEventListener('focusin', () => { MQ.hover = true; });
  m.addEventListener('focusout', () => { MQ.hover = false; });
  m.addEventListener('pointerdown', (e) => {
    if (!MQ.loop || e.button !== 0) return;
    MQ.drag = { x0: e.clientX, y0: e.clientY, xs: MQ.x, id: e.pointerId, on: false, h: [[performance.now(), e.clientX]] }; MQ.moved = false;
  });
  m.addEventListener('pointermove', (e) => {
    const d = MQ.drag; if (!d || e.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.abs(e.clientY - d.y0) > 10 && Math.abs(e.clientY - d.y0) > Math.abs(e.clientX - d.x0)) { MQ.drag = null; return; }
      if (Math.abs(e.clientX - d.x0) < 8) return;
      d.on = true; MQ.moved = true; m.setPointerCapture(e.pointerId); m.classList.add('drg');
    }
    MQ.x = d.xs + (e.clientX - d.x0);
    d.h.push([performance.now(), e.clientX]); if (d.h.length > 6) d.h.shift();
  });
  const end = (e) => {
    const d = MQ.drag; if (!d || e.pointerId !== d.id) return;
    MQ.drag = null; m.classList.remove('drg');
    if (!d.on) return;
    const [t0, x0] = d.h[0], [t1, x1] = d.h[d.h.length - 1];
    MQ.v = t1 > t0 ? Math.max(-2500, Math.min(2500, (x1 - x0) / ((t1 - t0) / 1000))) : 0; // sigue con la velocidad del dedo
    mqStart();
  };
  m.addEventListener('pointerup', end); m.addEventListener('pointercancel', end);
  // si el gesto fue un arrastre, no abre el cliente
  m.addEventListener('click', (e) => { if (MQ.moved) { e.stopPropagation(); e.preventDefault(); MQ.moved = false; } }, true);
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { MQ.seen = en.isIntersecting; if (MQ.seen) mqStart(); }).observe(m);
  let rw = 0; addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { if (D.clientes.length) renderClientes(); }, 250); });
}

/* Ver todos los clientes */
function openAllClients() {
  const cs = clientesVisibles();
  const ov = sheet(`<div class="in"><h3>Todos los clientes</h3><p class="mute" style="margin:4px 0 0">${cs.length} marca${cs.length === 1 ? '' : 's'} que confiaron en nosotros.</p>
    ${cs.length > 8 ? '<input class="cbus" type="search" placeholder="Buscar cliente…" aria-label="Buscar cliente">' : ''}</div>
    <div class="callg">${cs.map((c) => ccard(c)).join('')}</div>`);
  $$('.callg .tl', ov).forEach((t, i) => { tilt(t, $('.tin', t), 8); t.style.setProperty('--d', Math.min(i, 12)); t.classList.add('pop'); });
  const bus = $('.cbus', ov);
  if (bus) bus.addEventListener('input', () => {
    const q = bus.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    $$('.callg .tl', ov).forEach((t, i) => { const c = cs[i]; t.hidden = !!q && !(c.nombre + ' ' + (c.instagram || '')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q); });
  });
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    e.stopPropagation(); ov.close(true); openClient(cli(b.dataset.c));
  });
}
$('#cAll').addEventListener('click', openAllClients);

function renderPlanes() {
  const ps = D.planes || [];
  $('#planes').hidden = !ps.length; $('[data-sec=planes]').hidden = !ps.length;
  $('#pgrid').innerHTML = ps.map((p, i) => {
    const items = String(p.incluye || '').split('\n').map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
    const href = wa(`Hola Novarion! Quiero consultar por el plan ${p.nombre}.`);
    return `<div class="tl rv" style="--d:${i}"><div class="tin"><div class="plan card ${p.destacado ? 'on' : ''}">${p.destacado ? '<span class="tag">Recomendado</span>' : ''}
      <h3>${esc(p.nombre)}</h3>${p.bajada ? `<p class="mute">${esc(p.bajada)}</p>` : ''}
      <div class="price">${p.precio == null ? '<b>A consultar</b>' : `<b>${esc(money(p.precio))}</b><span>/ mes</span>`}</div>
      ${items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${href ? `<a class="btn ${p.destacado ? '' : 'g'}" href="${esc(href)}" target="_blank" rel="noopener">Consultar este plan</a>` : ''}</div></div></div>`;
  }).join('');
  $$('#pgrid .tl').forEach((t) => tilt(t, $('.tin', t), 7));
  reveal($('#pgrid'));
}

function render() {
  $('#nP').textContent = D.proyectos.length;
  $('#nC').textContent = D.clientes.length;
  setWa(); setSoc(); renderWall(); renderProyectos(); renderClientes(); renderPlanes(); reveal();
}

/* ---------- hojas de detalle ---------- */
let lastFocus = null;
function sheet(html, onClose) {
  lastFocus = document.activeElement;
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="sheet card" role="dialog" aria-modal="true"><button class="x" aria-label="Cerrar">✕</button>${html}</div>`;
  const close = (instant) => {
    document.removeEventListener('keydown', key); onClose && onClose(ov);
    $$('video', ov).forEach((v) => v.pause());
    ov.classList.add('out'); ov.classList.remove('on');
    setTimeout(() => ov.remove(), instant || RM ? 0 : 260);
    document.body.style.overflow = ''; if (!instant) lastFocus && lastFocus.focus();
  };
  const key = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.x')) close(); });
  document.addEventListener('keydown', key);
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('on')));
  $('.x', ov).focus({ preventScroll: true });
  ov.close = close;
  return ov;
}

// Cómo se vería en cada red
// Se muestra completo, sin recortar. Lo que sobra se rellena con la misma imagen desenfocada.
function vidOrImg(m, cls = '') {
  const u = safe(m.url); if (!u) return '';
  const bg = thumbOf(m);
  const el = m.tipo === 'video'
    ? `<video class="fm" src="${esc(u)}" ${m.poster ? `poster="${esc(safe(m.poster))}"` : ''} playsinline muted loop preload="metadata"></video>`
    : `<img class="fm" src="${esc(u)}" alt="" loading="lazy" decoding="async">`;
  return `<div class="fit ${cls}">${bg ? `<img class="fbg" src="${esc(bg)}" alt="" aria-hidden="true" loading="lazy" decoding="async">` : ''}${el}</div>`;
}
// Proporción del carrusel: la de la primera foto, entre 4:5 (vertical) y 1,91:1 (horizontal), como Instagram.
const carRatio = (m) => { const r = m && m.w && m.h ? m.w / m.h : 0.8; return Math.min(1.91, Math.max(0.8, r)).toFixed(4); };
function mockReel(p, list, red) {
  const c = cli(p.clienteId), h = esc(handle(p)), desc = esc(p.descripcion || p.nombre);
  const top = red === 'tiktok' ? '<div class="ttl"><span>Siguiendo</span>Para ti</div>' : red === 'youtube' ? '<div class="ttl">Shorts</div>' : '<div class="ttl">Reels</div>';
  const side = red === 'tiktok'
    ? `<div class="side"><div>${avatar(c, 40)}</div><div>${IC.heart}<span>Me gusta</span></div><div>${IC.com}<span>Comentar</span></div><div>${IC.save}<span>Guardar</span></div><div>${IC.share}<span>Compartir</span></div><span class="disc"></span></div>`
    : red === 'youtube'
      ? `<div class="side"><div>${IC.like}<span>Me gusta</span></div><div>${IC.com}<span>Comentar</span></div><div>${IC.share}<span>Compartir</span></div></div>`
      : `<div class="side"><div>${IC.heart}<span>Me gusta</span></div><div>${IC.com}<span>Comentar</span></div><div>${IC.send}<span>Enviar</span></div><div>${IC.save}</div></div>`;
  const capTop = red === 'tiktok' ? `<b>@${h}</b>` : `<b>${avatar(c, 28)}${h}</b>`;
  return `<div class="phone"><div class="scr"><div class="vsnap">${list.map((m) => `<div class="slide">${vidOrImg(m)}<div class="shade"></div>
    ${top}${side}<div class="cap">${capTop}<p>${desc}</p>${red === 'tiktok' ? '<span class="mus">♪ sonido original</span>' : ''}</div></div>`).join('')}</div>
    <button class="snd" data-snd aria-label="Activar sonido">🔇</button></div></div>`;
}
function mockPost(p, list) {
  const c = cli(p.clienteId), h = esc(handle(p));
  return `<div class="phone"><div class="scr"><div class="post"><div class="ph">${avatar(c, 32)}<span>${h}</span><span class="dots">•••</span></div>
    <div class="carw"><div class="car" data-car style="aspect-ratio:${carRatio(list[0])}">${list.map((m) => vidOrImg(m)).join('')}</div>
    ${list.length > 1 ? `<button class="cnav prev" data-cprev aria-label="Imagen anterior">${CHEV_L}</button><button class="cnav next" data-cnext aria-label="Imagen siguiente">${CHEV_R}</button><span class="cnum" data-cnum>1/${list.length}</span>` : ''}</div>
    ${list.length > 1 ? `<div class="cdots">${list.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
    <div class="acts2">${IC.heart}${IC.com}${IC.send}<span class="sv">${IC.save}</span></div>
    <div class="pcap"><b>${h}</b>${esc(p.descripcion || p.nombre)}<small>${esc(fecha(p.creado))}</small></div></div></div></div>`;
}
function mockStory(p, list) {
  const c = cli(p.clienteId), h = esc(handle(p));
  return `<div class="phone"><div class="scr"><div class="story" data-story>${list.map((m, i) => `<div class="slide" style="position:absolute;inset:0;${i ? 'visibility:hidden' : ''}">${vidOrImg(m, 'full')}</div>`).join('')}
    <div class="shade"></div><div class="bars">${list.map(() => '<i><b></b></i>').join('')}</div>
    <div class="sh">${avatar(c, 30)}<span>${h}</span><small>2 h</small></div><div class="sreply">Enviar mensaje</div></div></div></div>`;
}
function mockYT(p, list) {
  const c = cli(p.clienteId), m = list[0];
  return `<div class="yt" data-yt><div class="pl">${m.tipo === 'video' ? `<video src="${esc(safe(m.url))}" ${m.poster ? `poster="${esc(safe(m.poster))}"` : ''} controls playsinline preload="metadata"></video>` : `<img src="${esc(safe(m.url))}" alt="">`}</div>
    <div class="yi"><h5>${esc(p.nombre)}</h5><div class="ch">${avatar(c, 38)}<div><b>${esc(c ? c.nombre : 'Novarion')}</b><small>${esc(fecha(p.creado))}</small></div><span class="sub">Suscribirme</span></div></div>
    ${list.length > 1 ? `<div class="more">${list.map((x, i) => `<button data-ytn="${i}" class="${i ? '' : 'on'}" aria-label="Video ${i + 1}">${thumbOf(x) ? `<img src="${esc(thumbOf(x))}" alt="">` : ''}</button>`).join('')}</div>` : ''}</div>`;
}
function mockFor(p, fmt, list, red) {
  if (fmt === 'horizontal') return mockYT(p, list);
  if (fmt === 'post') return mockPost(p, list);
  if (fmt === 'historia') return mockStory(p, list);
  return mockReel(p, list, red);
}
// Activa lo interactivo de una vista: videos que se reproducen al verse, carrusel, historias.
function wire(stage, cleanup) {
  const vids = $$('.vsnap video, .car video, .story video', stage);
  const vio = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && e.intersectionRatio > 0.6) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: [0, 0.6, 1] }) : null;
  if (!$('[data-story]', stage)) vids.forEach((v) => vio && vio.observe(v));
  cleanup.push(() => vio && vio.disconnect());
  const snd = $('[data-snd]', stage);
  if (snd) snd.addEventListener('click', () => { const on = snd.textContent === '🔇'; $$('video', stage).forEach((v) => (v.muted = !on)); snd.textContent = on ? '🔊' : '🔇'; snd.setAttribute('aria-label', on ? 'Silenciar' : 'Activar sonido'); });
  const car = $('[data-car]', stage);
  if (car) {
    const n = $$('.fit', car).length;
    car.addEventListener('scroll', () => { const i = Math.round(car.scrollLeft / car.clientWidth); $$('.cdots i', stage).forEach((d, k) => d.classList.toggle('on', k === i)); const c = $('[data-cnum]', stage); if (c) c.textContent = `${Math.min(n, i + 1)}/${n}`; }, { passive: true });
    dragScroll(car, { page: true });
    if (n > 1) navArrows(car, $('[data-cprev]', stage), $('[data-cnext]', stage), () => car.clientWidth);
    car.tabIndex = 0; car.setAttribute('aria-label', 'Carrusel: usá las flechas del teclado');
    car.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); car.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * car.clientWidth, behavior: RM ? 'auto' : 'smooth' }); } });
  }
  const yt = $('[data-yt]', stage);
  if (yt) yt.addEventListener('click', (e) => { const b = e.target.closest('[data-ytn]'); if (!b) return; const p = stage._p, m = stage._list[+b.dataset.ytn]; $('.pl', yt).innerHTML = m.tipo === 'video' ? `<video src="${esc(safe(m.url))}" controls autoplay playsinline></video>` : `<img src="${esc(safe(m.url))}" alt="">`; $$('[data-ytn]', yt).forEach((x) => x.classList.toggle('on', x === b)); });
  const st = $('[data-story]', stage);
  if (st) {
    const slides = $$('.slide', st), bars = $$('.bars b', st); let i = 0, t0 = 0, raf = 0, dur = 5000, paused = false;
    const show = (n) => {
      i = (n + slides.length) % slides.length; slides.forEach((s, k) => { s.style.visibility = k === i ? 'visible' : 'hidden'; const v = $('video', s); if (v) { if (k === i) { v.currentTime = 0; v.play().catch(() => {}); } else v.pause(); } });
      bars.forEach((b, k) => (b.style.width = k < i ? '100%' : '0%'));
      const v = $('video', slides[i]); dur = v && isFinite(v.duration) && v.duration > 0 ? v.duration * 1000 : 5000; t0 = performance.now();
    };
    const tick = (t) => { if (!paused) { const v = $('video', slides[i]); const pr = v && v.duration ? v.currentTime / v.duration : (t - t0) / dur; bars[i].style.width = Math.min(100, pr * 100) + '%'; if (pr >= 1) show(i + 1); } raf = requestAnimationFrame(tick); };
    st.addEventListener('click', (e) => { const r = st.getBoundingClientRect(); show(e.clientX - r.left < r.width / 3 ? i - 1 : i + 1); });
    st.addEventListener('pointerdown', () => (paused = true)); st.addEventListener('pointerup', () => { paused = false; t0 = performance.now() - (parseFloat(bars[i].style.width) / 100) * dur; });
    show(0); raf = requestAnimationFrame(tick); cleanup.push(() => cancelAnimationFrame(raf));
  }
}

function openProject(p) {
  if (!p) return;
  track('/proyecto/' + p.id);
  const c = cli(p.clienteId), cleanup = [];
  const grupos = [];
  for (const m of p.medios || []) { const f = m.formato || p.tipo || 'post'; let g = grupos.find((x) => x.f === f); if (!g) grupos.push((g = { f, list: [] })); g.list.push(m); }
  const html = `<div class="in"><h3 id="dt">${esc(p.nombre)}</h3>
    <p class="meta">${esc(p.cliente || 'Proyecto propio')}${c && c.instagram ? ` · <a href="https://www.instagram.com/${encodeURIComponent(c.instagram)}/" target="_blank" rel="noopener">@${esc(c.instagram)}</a>` : ''}${p.creado ? ' · ' + esc(fecha(p.creado)) : ''}</p>
    ${p.descripcion ? `<p class="desc">${esc(p.descripcion)}</p>` : ''}</div>
    ${grupos.map((g, gi) => {
      const redes = (p.redes || []).filter((r) => REDES_POR_FORMATO[g.f].includes(r));
      const rs = redes.length ? redes : [REDES_POR_FORMATO[g.f][0]];
      return `<div class="grp" data-g="${gi}">${grupos.length > 1 ? `<h4>${esc(GRUPO[g.f])}</h4>` : ''}
        ${rs.length > 1 ? `<div class="nets" role="tablist" aria-label="Ver como">${rs.map((r, i) => `<button role="tab" data-net="${r}" class="${i ? '' : 'on'}">${RED[r]}</button>`).join('')}</div>` : `<div class="nets"><button class="on" tabindex="-1">${RED[rs[0]]}${g.f === 'historia' ? ' · Historia' : g.f === 'post' ? ' · Publicación' : g.f === 'reel' && rs[0] === 'instagram' ? ' · Reel' : ''}</button></div>`}
        <div class="stage" data-stage>${mockFor(p, g.f, g.list, rs[0])}</div></div>`;
    }).join('')}`;
  const ov = sheet(html, () => cleanup.forEach((f) => f()));
  $('.sheet', ov).setAttribute('aria-labelledby', 'dt');
  grupos.forEach((g, gi) => {
    const box = $(`[data-g="${gi}"]`, ov), stage = $('[data-stage]', box);
    stage._p = p; stage._list = g.list; wire(stage, cleanup);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-net]'); if (!b || b.classList.contains('on')) return;
      $$('[data-net]', box).forEach((x) => x.classList.toggle('on', x === b));
      $$('video', stage).forEach((v) => v.pause());
      stage.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], { duration: RM ? 0 : 140, easing: 'ease-in' }).onfinish = () => {
        stage.innerHTML = mockFor(p, g.f, g.list, b.dataset.net); wire(stage, cleanup);
        stage.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 0 : 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
      };
    });
  });
  mascotSay('detalle');
}

function openClient(c) {
  if (!c) return;
  track('/cliente/' + c.id);
  const ps = D.proyectos.filter((p) => p.clienteId === c.id);
  const ov = sheet(`${logoTile(c, 'chero')}</div>
    <div class="cinfo"><h3>${esc(c.nombre)}</h3>${c.instagram ? `<a class="btn g s" href="https://www.instagram.com/${encodeURIComponent(c.instagram)}/" target="_blank" rel="noopener">@${esc(c.instagram)} en Instagram</a>` : ''}</div>
    <p class="mute" style="padding:0 28px;margin:6px 0 0">${ps.length ? `${ps.length} proyecto${ps.length > 1 ? 's' : ''} hechos para ${esc(c.nombre)}` : 'Todavía no cargamos proyectos de este cliente.'}</p>
    <div class="cprj">${ps.map((p) => `<button data-goto="${esc(p.id)}"><div class="cov">${cover(p)}</div><small>${esc(p.nombre)}</small></button>`).join('')}</div>`);
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-goto]'); if (!b) return;
    const p = D.proyectos.find((x) => x.id === b.dataset.goto);
    ov.close(true); FILTRO = c.id; PTIPO = null; renderProyectos(true);
    $('#proyectos').scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
    setTimeout(() => openProject(p), RM ? 0 : 450);
  });
}

document.addEventListener('click', (e) => {
  const w = e.target.closest('a[href^="https://wa.me/"]'); if (w) track('/accion/whatsapp');
  const pj = e.target.closest('[data-p]'); if (pj) return openProject(D.proyectos.find((p) => p.id === pj.dataset.p));
  const cc = e.target.closest('[data-c]'); if (cc) return openClient(cli(cc.dataset.c));
  if (e.target.closest('[data-all]')) { FILTRO = null; renderProyectos(true); }
});

/* ---------- mascotas que ayudan al visitante ---------- */
const MS = {
  hola: { img: 'nova-saludando', txt: '¡Hola! Soy Nova, de Novarion. Tocá cualquier proyecto y te lo muestro como se ve en Instagram, TikTok o YouTube.', btn: [['Ver proyectos', '#proyectos']] },
  detalle: { img: 'nova-feliz', txt: 'Podés deslizar para ver más piezas y cambiar de red arriba de la pantalla.', btn: [] },
  clientes: { img: 'zyro-saludo', txt: 'Soy Zyro. Tocá un cliente para ver todo lo que hicimos con él.', btn: [] },
  planes: { img: 'octa-casual', txt: 'Soy Octa. ¿Dudas con los planes? Te respondemos por WhatsApp en el momento.', btn: [['Escribir por WhatsApp', 'wa']] },
};
const said = new Set(); let mOff = false, mTimer = 0;
try { mOff = sessionStorage.getItem('nv-masc-off') === '1'; } catch {}
function mascotSay(k) {
  if (mOff || said.has(k) || (D.ajustes || {}).mascotas === false) return;
  said.add(k);
  const m = MS[k], box = $('#masc');
  const show = () => {
    $('#mimg').src = `/img/${m.img}.webp`;
    $('#mbub').innerHTML = `${esc(m.txt)}${m.btn.length ? `<div class="ma">${m.btn.map(([l, h]) => (h === 'wa' ? (wa() ? `<a class="btn s wa" href="${esc(wa(`Hola Novarion! Quiero consultar por los planes.`))}" target="_blank" rel="noopener">${esc(l)}</a>` : '') : `<a class="btn s g" href="${esc(h)}">${esc(l)}</a>`)).join('')}</div>` : ''}`;
    box.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
    clearTimeout(mTimer); mTimer = setTimeout(hide, 9000);
  };
  if (box.classList.contains('on')) { box.classList.remove('on'); setTimeout(show, 380); } else show();
}
function hide() { $('#masc').classList.remove('on'); }
$('#masc .mx').addEventListener('click', () => { mOff = true; hide(); try { sessionStorage.setItem('nv-masc-off', '1'); } catch {} });
$('#masc').addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) hide(); });
$('#masc').addEventListener('pointerenter', () => clearTimeout(mTimer));
$('#masc').addEventListener('pointerleave', () => { mTimer = setTimeout(hide, 4000); });
function mascotWatch() {
  setTimeout(() => mascotSay('hola'), 2500);
  if (!('IntersectionObserver' in window)) return;
  const mo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) mascotSay(e.target.id); }), { threshold: 0.35 });
  ['clientes', 'planes'].forEach((id) => mo.observe($('#' + id)));
}

reveal();
// El ranking de vistas espera como mucho 1,5 s: si tarda, se muestra el orden normal.
const rankP = Promise.race([fetch('/api/ranking').then((r) => (r.ok ? r.json() : null)).catch(() => null), new Promise((r) => setTimeout(() => r(null), 1500))]);
Promise.all([fetch('/api/site').then((r) => (r.ok ? r.json() : null)).catch(() => null), rankP]).then(([d, rk]) => {
  if (d && Array.isArray(d.proyectos)) { D = d; ordenarPorVistas((rk && rk.vistas) || {}); }
  else D.ajustes = { whatsapp: '+54 3755-434018', mensaje: 'Hola Novarion! Vi su portafolio y quiero consultar.' };
  render(); mascotWatch();
});
}

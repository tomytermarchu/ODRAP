{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fecha = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const safe = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('/__local/')) ? u : '');
const money = (n) => '$ ' + Math.round(n).toLocaleString('es-AR');
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
let D = { proyectos: [], clientes: [], planes: [], ajustes: {} }, FILTRO = null;

$('#yr').textContent = new Date().getFullYear();

/* WhatsApp: número de Argentina con el 9 de celulares, como lo pide wa.me */
function waLink(tel, msg) {
  const raw = String(tel || '').trim(); let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (!raw.startsWith('+')) { d = d.replace(/^0+/, ''); if (!d.startsWith('54')) d = '54' + d; }
  if (d.startsWith('54') && !d.startsWith('549')) d = '549' + d.slice(2);
  return `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}
function setWa() {
  const a = D.ajustes || {}, href = waLink(a.whatsapp, a.mensaje);
  for (const id of ['waTop', 'waCta', 'waFab']) { const el = $('#' + id); if (href) { el.href = href; el.hidden = false; } else el.hidden = true; }
  if (!href) $('#contacto').hidden = true;
}

/* Logo que se inclina hacia el cursor, como en la app */
function spring({ from, to, response = 0.3, damping = 1, update }) {
  let x = from, v = 0, raf = 0, last = performance.now();
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  const step = (t) => { const dt = Math.min(0.032, (t - last) / 1000); last = t; v += (-k * (x - to) - c * v) * dt; x += v * dt; update(x);
    if (Math.abs(v) > 0.01 || Math.abs(x - to) > 0.01) raf = requestAnimationFrame(step); else update(to); };
  raf = requestAnimationFrame(step);
  return { stop: () => cancelAnimationFrame(raf) };
}
(() => {
  const b = $('#brand'), im = b.querySelector('img');
  if (RM || !matchMedia('(hover: hover)').matches) return;
  let rx = 0, ry = 0, an = [];
  const set = () => { im.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`; im.style.filter = `drop-shadow(${(-ry * .4).toFixed(1)}px ${(rx * .4 + 5).toFixed(1)}px 9px rgba(0,0,0,.5))`; };
  const to = (x, y, r, d) => { an.forEach((a) => a.stop()); an = [spring({ from: rx, to: x, response: r, damping: d, update: (v) => { rx = v; set(); } }), spring({ from: ry, to: y, response: r, damping: d, update: (v) => { ry = v; set(); } })]; };
  b.addEventListener('pointermove', (e) => { const r = im.getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); to((0.5 - y) * 24, (x - 0.5) * 24, 0.2, 1); });
  b.addEventListener('pointerleave', () => to(0, 0, 0.45, 0.75));
})();

/* Portada de un proyecto: la primera foto, o el cuadro del primer video */
function cover(p, big) {
  const m = (p.medios || [])[0];
  if (!m) return `<span class="ini">${esc((p.nombre || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
  if (m.tipo === 'imagen') return `<img src="${esc(safe(m.url))}" alt="" loading="lazy" decoding="async">`;
  if (m.poster) return `<img src="${esc(safe(m.poster))}" alt="" loading="lazy" decoding="async"><span class="play">${PLAY}</span>`;
  return `<video src="${esc(safe(m.url))}#t=0.5" muted playsinline preload="metadata"></video><span class="play">${PLAY}</span>`;
}
function counts(p) {
  const v = (p.medios || []).filter((m) => m.tipo === 'video').length, f = (p.medios || []).length - v, out = [];
  if (v) out.push(`${v} video${v > 1 ? 's' : ''}`);
  if (f) out.push(`${f} foto${f > 1 ? 's' : ''}`);
  return (p.medios || []).length > 1 ? `<span class="cnt">${out.join(' · ')}</span>` : '';
}

function renderProyectos() {
  const list = FILTRO ? D.proyectos.filter((p) => p.clienteId === FILTRO) : D.proyectos;
  const c = D.clientes.find((x) => x.id === FILTRO);
  $('#filt').hidden = !FILTRO;
  if (FILTRO) $('#filt').innerHTML = `<span>Proyectos de <b>${esc(c ? c.nombre : '')}</b></span><button class="btn s g" data-all>Ver todos</button>`;
  $('#grid').innerHTML = list.length ? list.map((p) => `<button class="pj card" data-p="${esc(p.id)}" aria-label="Ver ${esc(p.nombre)}">
    <div class="cov">${cover(p)}${counts(p)}</div>
    <div class="pjb"><b>${esc(p.nombre)}</b><small>${esc(p.cliente || 'Proyecto propio')}</small></div></button>`).join('')
    : `<div class="card empty" style="grid-column:1/-1"><img src="/img/nova-pensando.webp" alt=""><h3>Muy pronto</h3><p class="mute">Estamos sumando los primeros proyectos.</p></div>`;
}

function renderClientes() {
  const cs = D.clientes.filter((c) => c.nombre);
  $('#clientes').hidden = !cs.length; document.querySelector('[data-sec=clientes]').hidden = !cs.length;
  $('#cgrid').innerHTML = cs.map((c) => `<div class="cli card">
    <div class="av">${esc(c.nombre.trim()[0].toUpperCase())}</div>
    <div class="t"><b>${esc(c.nombre)}</b>${c.instagram ? `<a href="https://www.instagram.com/${encodeURIComponent(c.instagram)}/" target="_blank" rel="noopener">@${esc(c.instagram)}</a>` : ''}
    ${c.proyectos ? `<button class="lk" data-cli="${esc(c.id)}">Ver ${c.proyectos} proyecto${c.proyectos > 1 ? 's' : ''}</button>` : ''}</div></div>`).join('');
}

function renderPlanes() {
  const ps = D.planes || [];
  $('#planes').hidden = !ps.length; document.querySelector('[data-sec=planes]').hidden = !ps.length;
  const tel = (D.ajustes || {}).whatsapp;
  $('#pgrid').innerHTML = ps.map((p) => {
    const items = String(p.incluye || '').split('\n').map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
    const href = waLink(tel, `Hola Novarion! Quiero consultar por el plan ${p.nombre}.`);
    return `<div class="plan card ${p.destacado ? 'on' : ''}">${p.destacado ? '<span class="tag">Recomendado</span>' : ''}
      <h3>${esc(p.nombre)}</h3>${p.bajada ? `<p class="mute">${esc(p.bajada)}</p>` : ''}
      <div class="price">${p.precio == null ? '<b>A consultar</b>' : `<b>${esc(money(p.precio))}</b><span>/ mes</span>`}</div>
      ${items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
      ${href ? `<a class="btn ${p.destacado ? '' : 'g'}" href="${esc(href)}" target="_blank" rel="noopener">Consultar este plan</a>` : ''}</div>`;
  }).join('');
}

function render() {
  $('#nP').textContent = D.proyectos.length;
  $('#nC').textContent = D.clientes.length || new Set(D.proyectos.map((p) => (p.cliente || '').toLowerCase()).filter(Boolean)).size;
  setWa(); renderProyectos(); renderClientes(); renderPlanes();
}

/* Detalle con todas las fotos y videos del proyecto */
let lastFocus = null;
function media(m, p) {
  const u = safe(m.url); if (!u) return '';
  const ar = m.w && m.h ? ` style="aspect-ratio:${m.w}/${m.h}"` : '';
  return m.tipo === 'video'
    ? `<figure class="md"><video src="${esc(u)}" controls playsinline preload="metadata"${m.poster ? ` poster="${esc(safe(m.poster))}"` : ''}${ar}></video></figure>`
    : `<figure class="md"><img src="${esc(u)}" alt="${esc(p.nombre)}" loading="lazy" decoding="async"${ar}></figure>`;
}
function open(p) {
  lastFocus = document.activeElement;
  const cli = D.clientes.find((c) => c.id === p.clienteId);
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="sheet card" role="dialog" aria-modal="true" aria-labelledby="dt">
    <button class="x" aria-label="Cerrar">✕</button>
    <div class="in"><h3 id="dt">${esc(p.nombre)}</h3>
      <p class="meta">${esc(p.cliente || 'Proyecto propio')}${cli && cli.instagram ? ` · <a href="https://www.instagram.com/${encodeURIComponent(cli.instagram)}/" target="_blank" rel="noopener">@${esc(cli.instagram)}</a>` : ''}${p.creado ? ' · ' + esc(fecha(p.creado)) : ''}</p>
      ${p.descripcion ? `<p class="desc">${esc(p.descripcion)}</p>` : ''}</div>
    <div class="gal">${(p.medios || []).map((m) => media(m, p)).join('')}</div></div>`;
  const close = () => { ov.querySelectorAll('video').forEach((v) => v.pause()); ov.classList.remove('on'); document.removeEventListener('keydown', key); setTimeout(() => ov.remove(), RM ? 0 : 250); document.body.style.overflow = ''; lastFocus && lastFocus.focus(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.x')) close(); });
  document.addEventListener('keydown', key);
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => ov.classList.add('on'));
  ov.querySelector('.x').focus();
}

document.addEventListener('click', (e) => {
  const pj = e.target.closest('[data-p]'); if (pj) return open(D.proyectos.find((p) => p.id === pj.dataset.p));
  const cl = e.target.closest('[data-cli]'); if (cl) { FILTRO = cl.dataset.cli; renderProyectos(); $('#proyectos').scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); return; }
  if (e.target.closest('[data-all]')) { FILTRO = null; renderProyectos(); }
});

fetch('/api/site').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
  if (d && Array.isArray(d.proyectos)) D = d;
  else D.ajustes = { whatsapp: '+54 3755-434018', mensaje: 'Hola Novarion! Vi su portafolio y quiero consultar.' };
  render();
});
}

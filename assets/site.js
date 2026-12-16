{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fecha = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const safeImg = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('/__local/')) ? u : '');
let LIST = [];

$('#yr').textContent = new Date().getFullYear();

/* Logo que se inclina hacia el cursor, como en la app (resorte críticamente amortiguado) */
function spring({ from, to, response = 0.3, damping = 1, update }) {
  let x = from, v = 0, raf = 0, last = performance.now();
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  const step = (t) => {
    const dt = Math.min(0.032, (t - last) / 1000); last = t;
    v += (-k * (x - to) - c * v) * dt; x += v * dt; update(x);
    if (Math.abs(v) > 0.01 || Math.abs(x - to) > 0.01) raf = requestAnimationFrame(step); else update(to);
  };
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

function card(p, i) {
  const img = safeImg(p.imagen);
  return `<button class="pj card" data-i="${i}" aria-label="Ver ${esc(p.nombre)}">
    <div class="cov">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : `<span class="ini">${esc((p.nombre || '?').trim()[0]?.toUpperCase() || '?')}</span>`}</div>
    <div class="pjb"><b>${esc(p.nombre)}</b><small>${esc(p.cliente || 'Proyecto propio')}</small></div></button>`;
}

function render() {
  const g = $('#grid');
  $('#nP').textContent = LIST.length;
  $('#nC').textContent = new Set(LIST.map((p) => (p.cliente || '').trim().toLowerCase()).filter(Boolean)).size;
  g.innerHTML = LIST.length ? LIST.map(card).join('')
    : `<div class="card empty" style="grid-column:1/-1"><img src="/img/nova-pensando.webp" alt=""><h3>Muy pronto</h3><p class="mute">Estamos sumando los primeros proyectos.</p></div>`;
}

let lastFocus = null;
function open(p) {
  lastFocus = document.activeElement;
  const img = safeImg(p.imagen);
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="sheet card" role="dialog" aria-modal="true" aria-labelledby="dt">
    <button class="x" aria-label="Cerrar">✕</button>
    <div class="cov">${img ? `<img src="${esc(img)}" alt="${esc(p.nombre)}">` : `<span class="ini">${esc((p.nombre || '?')[0].toUpperCase())}</span>`}</div>
    <div class="in"><h3 id="dt">${esc(p.nombre)}</h3><p class="meta">${esc(p.cliente || 'Proyecto propio')}${p.creado ? ' · ' + esc(fecha(p.creado)) : ''}</p>
    ${p.descripcion ? `<p class="desc">${esc(p.descripcion)}</p>` : ''}</div></div>`;
  const close = () => { ov.classList.remove('on'); document.removeEventListener('keydown', key); setTimeout(() => ov.remove(), RM ? 0 : 250); document.body.style.overflow = ''; lastFocus && lastFocus.focus(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.x')) close(); });
  document.addEventListener('keydown', key);
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => ov.classList.add('on'));
  ov.querySelector('.x').focus();
}
$('#grid').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) open(LIST[+b.dataset.i]); });

fetch('/api/projects').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => { LIST = Array.isArray(l) ? l : []; render(); });
}

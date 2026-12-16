{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('/__local/') || u.startsWith('blob:')) ? u : '');
const fsz = (b) => { b = +b || 0; if (b < 1048576) return Math.max(1, Math.round(b / 1024)) + ' KB'; if (b < 1073741824) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' MB'; return (b / 1073741824).toFixed(2).replace('.', ',') + ' GB'; };
const QUOTA = 1024 ** 3; // almacenamiento del plan gratis de Vercel Blob
const MAX_VIDEO = 300 * 1024 * 1024;
let D = { proyectos: [], clientes: [], planes: [], ajustes: {} }, LOCAL = false, ME = '';

function toast(msg, undo, ms = 3600) {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Deshacer'; b.onclick = () => { undo(); t.remove(); }; t.appendChild(b); }
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
async function api(path, opt = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opt, headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  let data = null; try { data = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((data && data.error) || 'Error de conexión'); e.status = r.status; throw e; }
  return data;
}
function waLink(tel, msg) {
  const raw = String(tel || '').trim(); let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (!raw.startsWith('+')) { d = d.replace(/^0+/, ''); if (!d.startsWith('54')) d = '54' + d; }
  if (d.startsWith('54') && !d.startsWith('549')) d = '549' + d.slice(2);
  return `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}

/* ---------- sesión ---------- */
async function boot() {
  let s = { admin: false };
  try { s = await api('/api/login'); } catch {}
  LOCAL = !!s.local;
  if (s.admin) { ME = s.nombre || ''; return showPanel(); }
  $('#login').hidden = false;
  try { $('#who').value = localStorage.getItem('nv-nombre') || ''; } catch {} $('#panel').hidden = true; $('#topActs').hidden = true;
  if (s.configurado === false) $('#lerr').textContent = 'Falta configurar ADMIN_PASSWORD y SESSION_SECRET en Vercel (mirá el README).';
  ($('#who').value ? $('#pw') : $('#who')).focus();
}
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#lerr').textContent = ''; $('#go').disabled = true;
  const nombre = $('#who').value.trim();
  if (!nombre) { $('#lerr').textContent = 'Escribí tu nombre, así queda registrado en el historial'; $('#go').disabled = false; $('#who').focus(); return; }
  try { const r = await api('/api/login', { method: 'POST', body: JSON.stringify({ password: $('#pw').value, nombre }) }); ME = r.nombre || nombre; try { localStorage.setItem('nv-nombre', nombre); } catch {} $('#pw').value = ''; showPanel(); }
  catch (err) { $('#lerr').textContent = err.message; }
  finally { $('#go').disabled = false; }
});
$('#out').addEventListener('click', async () => { try { await api('/api/login', { method: 'DELETE' }); } catch {} location.reload(); });

async function showPanel() {
  $('#login').hidden = true; $('#panel').hidden = false; $('#topActs').hidden = false;
  $('#me').textContent = ME; $('#me').hidden = !ME;
  await load();
  // atajos desde la app de Novarion: /admin#nuevo-proyecto, #nuevo-cliente, #estadisticas
  const h = location.hash.slice(1), tab = { 'nuevo-cliente': 'cli', estadisticas: 'est', 'nuevo-proyecto': 'pro' }[h];
  if (tab) { document.querySelector(`[data-tab="${tab}"]`).click(); setTimeout(() => { const f = h === 'nuevo-cliente' ? $('#cNombre') : h === 'nuevo-proyecto' ? $('#nombre') : null; if (f) { f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); } }, 60); history.replaceState(null, '', location.pathname); }
}
async function load() {
  try { D = await api('/api/site?admin=' + Date.now()); }
  catch (e) { if (e.status === 401) return location.reload(); toast(e.message); }
  renderAll();
}
function renderAll() { renderList(); renderCliSelect(); renderUsage(); renderClients(); renderPlans(); fillAjustes(); renderHist(); }
const authFail = (err) => { if (err.status === 401) { toast('Se cerró la sesión'); boot(); return true; } return false; };

/* ---------- pestañas ---------- */
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.tab; });
  if (b.dataset.tab === 'est') { loadStats(); load(); }
});

/* ---------- historial de cambios ---------- */
let HQ = '', HT = '', HN = 60;
const HTIPOS = { proyecto: 'Proyectos', cliente: 'Clientes', clientes: 'Orden', planes: 'Planes', sitio: 'Sitio' };
const HICON = { creó: '＋', editó: '✎', eliminó: '✕', reordenó: '⇅' };
const hColor = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 45% 42%)`; };
const QUE = { proyecto: 'el proyecto', cliente: 'el cliente', clientes: 'los clientes', planes: 'los planes mensuales', sitio: 'los ajustes del sitio' };
function diaLabel(iso) {
  const d = new Date(iso), hoy = new Date(); const k = (x) => x.toDateString();
  if (k(d) === k(hoy)) return 'Hoy';
  const ay = new Date(hoy); ay.setDate(hoy.getDate() - 1); if (k(d) === k(ay)) return 'Ayer';
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' } : {}) });
}
function renderHist() {
  const all = D.historial || [];
  const quienes = [...new Set(all.map((h) => h.quien))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#hQuien').innerHTML = `<option value="">Todo el equipo</option>${quienes.map((q) => `<option ${q === HQ ? 'selected' : ''}>${esc(q)}</option>`).join('')}`;
  const tipos = Object.keys(HTIPOS).filter((t) => all.some((h) => h.tipo === t));
  $('#hTipo').hidden = tipos.length < 2;
  $('#hTipo').innerHTML = `<button type="button" class="${HT ? '' : 'on'}" data-ht="">Todo</button>${tipos.map((t) => `<button type="button" class="${HT === t ? 'on' : ''}" data-ht="${t}">${HTIPOS[t]}</button>`).join('')}`;
  const list = all.filter((h) => (!HQ || h.quien === HQ) && (!HT || h.tipo === HT));
  if (!list.length) { $('#hList').innerHTML = `<p class="mute">${all.length ? 'No hay cambios con ese filtro.' : 'Todavía no hay cambios registrados. A partir de ahora, cada proyecto, cliente, plan o ajuste que alguien agregue, edite o borre aparece acá con su nombre.'}</p>`; return; }
  let html = '', dia = '';
  for (const h of list.slice(0, HN)) {
    const dl = diaLabel(h.t); if (dl !== dia) { dia = dl; html += `<h3 class="hday">${esc(dl)}</h3>`; }
    const hora = new Date(h.t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    const que = h.tipo === 'proyecto' || h.tipo === 'cliente' ? `${QUE[h.tipo]} <b>«${esc(h.nombre)}»</b>` : QUE[h.tipo] || esc(h.nombre);
    html += `<div class="hrow ${h.accion === 'eliminó' ? 'del' : h.accion === 'creó' ? 'new' : ''}"><span class="hav" style="background:${hColor(h.quien)}" title="${esc(h.quien)}">${esc(h.quien.trim()[0] || '?').toUpperCase()}</span>
      <div class="ht"><p><b>${esc(h.quien)}</b> ${esc(h.accion)} ${que}</p>${h.detalle ? `<small>${esc(h.detalle)}</small>` : ''}</div><span class="hic" aria-hidden="true">${HICON[h.accion] || '•'}</span><time datetime="${esc(h.t)}">${hora}</time></div>`;
  }
  if (list.length > HN) html += `<button type="button" class="btn g s" id="hMore" style="margin-top:12px">Ver más (${list.length - HN})</button>`;
  $('#hList').innerHTML = html;
}
$('#hQuien').addEventListener('change', (e) => { HQ = e.target.value; HN = 60; renderHist(); });
$('#hTipo').addEventListener('click', (e) => { const b = e.target.closest('[data-ht]'); if (!b) return; HT = b.dataset.ht; HN = 60; renderHist(); });
$('#hList').addEventListener('click', (e) => { if (e.target.id === 'hMore') { HN += 100; renderHist(); } });

/* ---------- estadísticas ---------- */
let EDIAS = 30, ELOAD = 0;
const nf = (n) => Math.round(n || 0).toLocaleString('es-AR');
const PAIS = (() => { try { return new Intl.DisplayNames(['es'], { type: 'region' }); } catch { return null; } })();
const flag = (cc) => (/^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '🌐');
const EQUIPO = { desktop: 'Computadora', mobile: 'Celular', tablet: 'Tablet' };
$('#eRango').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; EDIAS = +b.dataset.d; document.querySelectorAll('#eRango button').forEach((x) => x.classList.toggle('on', x === b)); loadStats(); });
async function loadStats() {
  const my = ++ELOAD; $('#eBody').classList.add('busy');
  let s; try { s = await api('/api/stats?dias=' + EDIAS); } catch (err) { if (authFail(err)) return; s = { configurado: true, error: err.message }; }
  if (my !== ELOAD) return; $('#eBody').classList.remove('busy');
  if (!s.configurado) {
    $('#eBody').innerHTML = `<div class="esetup"><p>Las visitas ya se están registrando. Para verlas acá falta un paso, una sola vez:</p><ol>
      <li>Entrá a <a href="https://vercel.com/account/settings/tokens" target="_blank" rel="noopener">vercel.com → Account Settings → Tokens</a> y tocá <b>Create Token</b>.</li>
      <li>Nombre: <code>estadisticas-portafolio</code>. En <b>Scope</b> elegí el equipo <b>novarion</b>. Vencimiento: el más largo que te deje.</li>
      <li>Copiá el token. Andá al proyecto <b>novarion</b> → <b>Settings → Environment Variables</b> y agregá <code>VERCEL_ANALYTICS_TOKEN</code> con ese valor (Production).</li>
      <li>Volvé a desplegar el sitio (Deployments → los tres puntitos del último → <b>Redeploy</b>) y abrí esta pestaña de nuevo.</li></ol>
      <p class="mute">El token queda guardado solo en el servidor; nunca llega al navegador.</p></div>`;
    return;
  }
  if (s.error) { $('#eBody').innerHTML = `<p class="mute">${esc(s.error)}</p>`; return; }
  const pag = s.paginas || [];
  const sum = (pre) => pag.filter((x) => String(x.k).startsWith(pre)).reduce((a, x) => a + x.vistas, 0);
  const top = (pre, col) => pag.filter((x) => String(x.k).startsWith(pre)).map((x) => { const id = String(x.k).slice(pre.length), it = D[col].find((y) => y.id === id); return it ? { k: it.nombre, v: x.vistas } : null; }).filter(Boolean).sort((a, b) => b.v - a.v).slice(0, 8);
  // serie diaria completa (los días sin visitas valen 0)
  const byDay = new Map((s.dia || []).map((x) => [String(x.k).slice(0, 10), x.vistas]));
  const days = []; const d0 = new Date(s.desde);
  for (let i = 0; i < s.dias; i++) { const d = new Date(d0.getTime() + i * 864e5); const k = d.toISOString().slice(0, 10); days.push({ k, v: byDay.get(k) || 0 }); }
  const lista = (titulo, items, vacio) => `<div class="elist"><h3>${titulo}</h3>${items.length ? (() => { const mx = Math.max(...items.map((x) => x.v), 1); return items.map((x) => `<div class="eli"><span class="el">${x.k}</span><b>${nf(x.v)}</b><i style="--w:${(x.v / mx * 100).toFixed(1)}%"></i></div>`).join(''); })() : `<p class="mute">${vacio}</p>`}</div>`;
  $('#eBody').innerHTML = `<div class="kpis">
      <div><span>Personas distintas</span><b>${nf(s.personas)}</b></div>
      <div><span>Entradas al sitio</span><b>${nf(s.visitasInicio)}</b></div>
      <div><span>Proyectos abiertos</span><b>${nf(sum('/proyecto/'))}</b></div>
      <div><span>Clics en WhatsApp</span><b>${nf(sum('/accion/whatsapp'))}</b></div></div>
    <h3 class="esub">Entradas por día</h3>${barChart(days)}
    <div class="egrid">
      ${lista('Proyectos más vistos', top('/proyecto/', 'proyectos').map((x) => ({ k: esc(x.k), v: x.v })), 'Todavía nadie abrió un proyecto.')}
      ${lista('Clientes más vistos', top('/cliente/', 'clientes').map((x) => ({ k: esc(x.k), v: x.v })), 'Todavía nadie abrió un cliente.')}
      ${lista('De dónde vienen', (s.origen || []).map((x) => ({ k: x.k ? esc(String(x.k).replace(/^www\./, '').replace(/^(l\.)?instagram\.com$/, 'Instagram').replace(/^(l|lm|m)\.facebook\.com$/, 'Facebook').replace(/^(www\.)?google\..+$/, 'Google')) : 'Directo (link, WhatsApp, apps)', v: x.vistas })), 'Sin datos todavía.')}
      ${lista('Países', (s.paises || []).map((x) => ({ k: `${flag(x.k)} ${esc((PAIS && /^[A-Z]{2}$/.test(x.k) && PAIS.of(x.k)) || x.k || 'Desconocido')}`, v: x.personas || x.vistas })), 'Sin datos todavía.')}
      ${lista('Clics en nuestras redes', ['instagram', 'youtube', 'tiktok', 'x'].map((k) => ({ k: { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', x: 'X' }[k], v: sum('/accion/' + k) })).filter((x) => x.v), 'Todavía nadie tocó un botón de redes.')}
      ${lista('Dispositivos', (s.equipos || []).map((x) => ({ k: esc(EQUIPO[x.k] || x.k || 'Otro'), v: x.personas || x.vistas })), 'Sin datos todavía.')}
    </div>
    <p class="mute enote">Datos de Vercel Web Analytics, sin cookies. Pueden tardar unos minutos en aparecer. Tus visitas al panel no se cuentan.</p>`;
}
function barChart(days) {
  const W = 760, H = 180, pl = 34, pb = 22, pt = 10, n = days.length, mx = Math.max(4, ...days.map((d) => d.v));
  const step = Math.pow(10, Math.floor(Math.log10(mx))) , top = Math.ceil(mx / step) * step;
  const bw = (W - pl) / n, y = (v) => pt + (H - pt - pb) * (1 - v / top);
  const ticks = [0, top / 2, top];
  const lab = (k) => { const d = new Date(k + 'T12:00:00Z'); return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
  const every = Math.ceil(n / 8);
  return `<div class="echart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas por día">
    ${ticks.map((t) => `<line x1="${pl}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="gl"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end" class="ax">${nf(t)}</text>`).join('')}
    ${days.map((d, i) => { const x = pl + i * bw, h = y(0) - y(d.v), w = Math.max(2, bw - 2);
      return `<g class="bar"><rect x="${x}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hit"><title>${lab(d.k)}: ${nf(d.v)} entrada${d.v === 1 ? '' : 's'}</title></rect>${d.v ? `<path d="M${x + 1},${y(0)} v${-Math.max(0, h - Math.min(4, w / 2, h))} q0,-${Math.min(4, w / 2, h)} ${Math.min(4, w / 2, h)},-${Math.min(4, w / 2, h)} h${w - 2 * Math.min(4, w / 2, h)} q${Math.min(4, w / 2, h)},0 ${Math.min(4, w / 2, h)},${Math.min(4, w / 2, h)} v${Math.max(0, h - Math.min(4, w / 2, h))} z" class="bv"/>` : ''}</g>${i % every === 0 ? `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${lab(d.k)}</text>` : ''}`; }).join('')}
    </svg><div class="etip" hidden></div></div>`;
}
document.addEventListener('pointermove', (e) => {
  const tip = document.querySelector('.etip'); if (!tip) return;
  const g = e.target.closest && e.target.closest('.echart .bar');
  document.querySelectorAll('.echart .bar.on').forEach((x) => x !== g && x.classList.remove('on'));
  if (!g) { tip.hidden = true; return; }
  g.classList.add('on'); const box = tip.parentElement.getBoundingClientRect();
  tip.textContent = g.querySelector('title').textContent; tip.hidden = false;
  tip.style.left = Math.min(box.width - tip.offsetWidth, Math.max(0, e.clientX - box.left - tip.offsetWidth / 2)) + 'px'; tip.style.top = (e.clientY - box.top - 44) + 'px';
});

/* ---------- proyectos ---------- */
let EDIT = null, MED = [], NUEVOS = new Set(), BUSY = false, TIPO = null, REDES = new Set();
const REDES_POR_FORMATO = { reel: ['instagram', 'tiktok', 'youtube'], horizontal: ['youtube'], post: ['instagram'], historia: ['instagram'] };
const FMT_OPC = { reel: 'Reel / vertical', post: 'Post', historia: 'Historia', horizontal: 'Video horizontal' };
const TIPO_H = {
  reel: 'Video vertical 9:16. En el sitio se ve como Reel de Instagram, TikTok o YouTube Short.',
  post: 'Foto o carrusel 4:5 o cuadrado. Se ve como publicación de Instagram; si cargás varias, como carrusel.',
  historia: 'Vertical 9:16. Se ve como historia de Instagram, con las barritas arriba.',
  horizontal: 'Video 16:9. Se ve como un video de YouTube.',
  campana: 'Varias piezas de distinto formato: elegí el formato de cada una en la lista de abajo.',
};
const guessFmt = (m) => { const r = m.w && m.h ? m.w / m.h : 1; return r < 0.7 ? (m.tipo === 'video' ? 'reel' : 'historia') : r > 1.3 && m.tipo === 'video' ? 'horizontal' : m.tipo === 'video' ? 'reel' : 'post'; };
function posiblesRedes() { if (!TIPO) return new Set(); if (TIPO !== 'campana') return new Set(REDES_POR_FORMATO[TIPO]); return new Set(MED.flatMap((m) => REDES_POR_FORMATO[m.formato || guessFmt(m)])); }
function renderTipo() {
  document.querySelectorAll('#tipo [data-t]').forEach((b) => { b.classList.toggle('on', b.dataset.t === TIPO); b.setAttribute('aria-checked', b.dataset.t === TIPO); });
  $('#tipoh').textContent = TIPO ? TIPO_H[TIPO] : 'Así el sitio lo muestra como se ve en la red social.';
  const pos = TIPO === 'campana' && !MED.length ? new Set(['instagram', 'tiktok', 'youtube']) : posiblesRedes();
  for (const r of [...REDES]) if (!pos.has(r)) REDES.delete(r);
  if (TIPO && !REDES.size && pos.size === 1) REDES.add([...pos][0]);
  document.querySelectorAll('#redes [data-r]').forEach((b) => { b.disabled = !pos.has(b.dataset.r); b.classList.toggle('on', REDES.has(b.dataset.r)); b.setAttribute('aria-pressed', REDES.has(b.dataset.r)); });
}
$('#tipo').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; TIPO = b.dataset.t; if (TIPO === 'campana') MED.forEach((m) => { if (!m.formato) m.formato = guessFmt(m); }); renderTipo(); renderMedia(); });
$('#redes').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b || b.disabled) return; REDES.has(b.dataset.r) ? REDES.delete(b.dataset.r) : REDES.add(b.dataset.r); renderTipo(); });

function renderList() {
  $('#cnt').textContent = D.proyectos.length ? `· ${D.proyectos.length}` : '';
  $('#list').innerHTML = D.proyectos.length ? D.proyectos.map((p) => {
    const m = p.medios[0], th = m ? safe(m.tipo === 'video' ? (m.poster || '') : m.url) : '';
    const v = p.medios.filter((x) => x.tipo === 'video').length, f = p.medios.length - v;
    return `<div class="row" data-drag="p:${esc(p.id)}"><span class="grip" aria-hidden="true">⋮⋮</span><div class="th">${th ? `<img src="${esc(th)}" alt="">` : esc((p.nombre || '?')[0].toUpperCase())}</div>
    <div class="t"><b>${esc(p.nombre)}</b><small>${esc(p.cliente || 'Sin cliente')} · ${f} foto${f === 1 ? '' : 's'}, ${v} video${v === 1 ? '' : 's'}</small></div>
    <div class="acts"><button class="btn s g" data-ed="${esc(p.id)}">Editar</button><button class="ib" data-del="p:${esc(p.id)}" aria-label="Eliminar ${esc(p.nombre)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div></div>`;
  }).join('') : '<p class="mute">Todavía no hay proyectos. Cargá el primero con el formulario.</p>';
}
function renderCliSelect(sel) {
  const cur = sel !== undefined ? sel : $('#clisel').value;
  const cs = [...D.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  $('#clisel').innerHTML = `<option value="">Sin cliente (proyecto propio)</option>${cs.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}<option value="__new">+ Nuevo cliente…</option>`;
  $('#clisel').value = cs.some((c) => c.id === cur) || cur === '__new' ? cur : '';
  $('#newcli').hidden = $('#clisel').value !== '__new';
}
$('#clisel').addEventListener('change', () => { $('#newcli').hidden = $('#clisel').value !== '__new'; if (!$('#newcli').hidden) $('#ncNombre').focus(); });

function renderUsage() {
  const saved = D.proyectos.reduce((a, p) => a + p.medios.reduce((b, m) => b + (m.size || 0), 0), 0);
  const pend = MED.filter((m) => m.url && NUEVOS.has(m.url)).reduce((a, m) => a + (m.size || 0), 0);
  const used = saved + pend, pc = Math.min(100, used / QUOTA * 100);
  $('#usage').innerHTML = `Espacio usado: <b>${fsz(used)}</b> de 1 GB del plan gratis${pc > 80 ? ' · <span style="color:var(--red)">casi lleno</span>' : ''}<div class="bar"><i style="width:${pc.toFixed(1)}%"></i></div>`;
}

function renderMedia() {
  $('#mlist').innerHTML = MED.map((m, i) => {
    const th = m.tipo === 'video' ? safe(m.poster || m.thumb || '') : safe(m.url || m.thumb || '');
    const st = m.err ? `<small class="bad">${esc(m.err)}</small>` : m.prog != null ? `<small>Subiendo… ${Math.round(m.prog * 100)}%</small><div class="bar"><i style="width:${(m.prog * 100).toFixed(1)}%"></i></div>`
      : `<small>${m.tipo === 'video' ? 'Video' : 'Foto'}${m.w ? ` · ${m.w}×${m.h}` : ''}${m.size ? ' · ' + fsz(m.size) : ''}${i === 0 ? ' · <span class="cover-tag">portada</span>' : ''}${m.tipo === 'video' && m.posterCustom ? ' · <span class="cover-tag">miniatura propia</span>' : ''}</small>`;
    const thb = m.tipo === 'video' && !m.err ? `<button type="button" class="btn s g thb" data-th="${i}" ${m.thUp ? 'disabled' : ''}>${m.thUp ? 'Subiendo miniatura…' : m.posterCustom ? '🖼 Cambiar miniatura' : '🖼 Poner miniatura'}</button>` : '';
    return `<div class="mi" data-mi="${i}"><div class="th">${th ? `<img src="${esc(th)}" alt="">` : ''}${m.tipo === 'video' ? '<span class="vb">VIDEO</span>' : ''}</div>
      <div class="t"><b>${esc(m.nombre || (m.tipo === 'video' ? 'Video' : 'Foto') + ' ' + (i + 1))}</b>${st}${thb}</div>
      ${TIPO === 'campana' ? `<select data-fm="${i}" aria-label="Formato">${Object.entries(FMT_OPC).filter(([k]) => m.tipo === 'video' || k !== 'horizontal' || true).map(([k, l]) => `<option value="${k}" ${(m.formato || guessFmt(m)) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      <button type="button" class="ib" data-up="${i}" aria-label="Subir de lugar" ${i === 0 || m.prog != null ? 'disabled' : ''}>↑</button>
      <button type="button" class="ib" data-dn="${i}" aria-label="Bajar de lugar" ${i === MED.length - 1 || m.prog != null ? 'disabled' : ''}>↓</button>
      <button type="button" class="ib" data-rm="${i}" aria-label="Quitar">✕</button></div>`;
  }).join('');
  renderUsage(); updateSave(); renderTipo();
}
$('#mlist').addEventListener('change', (e) => { const s = e.target.closest('[data-fm]'); if (!s) return; MED[+s.dataset.fm].formato = s.value; renderTipo(); });
function paintProg(m) {
  const i = MED.indexOf(m), row = document.querySelector(`[data-mi="${i}"]`);
  if (!row) return renderMedia();
  const bar = row.querySelector('.bar i'), sm = row.querySelector('small');
  if (bar) bar.style.width = (m.prog * 100).toFixed(1) + '%'; else return renderMedia();
  if (sm) sm.textContent = `Subiendo… ${Math.round(m.prog * 100)}%`;
}
const uploading = () => MED.some((m) => m.prog != null || m.thUp);
function updateSave() {
  const up = uploading();
  $('#save').disabled = up || BUSY;
  $('#save').textContent = BUSY ? 'Guardando…' : up ? 'Esperá que terminen las subidas…' : EDIT ? 'Guardar cambios' : 'Publicar proyecto';
  $('#cancel').hidden = !EDIT && !MED.length; $('#cancel').textContent = EDIT ? 'Cancelar edición' : 'Descartar';
}

/* subida directa al almacenamiento (los videos no pasan por el servidor) */
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
async function blobLib() { if (!window.NVBlob) await loadScript('/assets/vendor/blob-client.js?v=3'); return window.NVBlob; }
const fileName = (name, ext) => `${Date.now()}-${String(name).replace(/\.[^.]*$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').slice(0, 50) || 'archivo'}.${ext}`;
const DIRECT_MAX = 4 * 1024 * 1024;
function directUpload(blob, name, onProg) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/upload?direct=1&name=${encodeURIComponent(name)}&type=${encodeURIComponent(blob.type)}`);
    x.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    x.upload.onprogress = (e) => e.lengthComputable && onProg(e.loaded / e.total);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} if (x.status < 300 && j.url) ok(j.url); else no(Object.assign(new Error(j.error || `No se pudo subir (error ${x.status})`), { status: x.status })); };
    x.onerror = () => no(new Error('Se cortó la conexión. Probá de nuevo.')); x.send(blob);
  });
}
async function sendFile(blob, name, onProg) {
  if (LOCAL || blob.size <= DIRECT_MAX) return directUpload(blob, name, onProg);
  // Videos grandes: directo del navegador al almacenamiento, con un permiso firmado y temporal.
  const lib = await blobLib();
  const opts = { access: 'public', handleUploadUrl: '/api/upload', contentType: blob.type, onUploadProgress: (e) => onProg(e.percentage / 100) };
  try {
    const r = await lib.uploadPresigned('portafolio/media/' + name, blob, opts);
    return r.url;
  } catch (err) {
    let diag = null; try { diag = await api('/api/upload'); } catch (e) { if (e.status === 401) throw e; }
    if (diag && diag.rw) {
      try { const r = await lib.upload('portafolio/media/' + name, blob, { ...opts, multipart: blob.size > 20 * 1024 * 1024 }); return r.url; } catch (e2) { err = e2; }
    }
    throw new Error('No se pudo subir el video: ' + String(err.message || err).replace(/^Vercel Blob: /, ''));
  }
}

async function shrinkImage(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const g = c.getContext('2d'); g.fillStyle = '#1c1c1e'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
  return { blob, w: c.width, h: c.height };
}
// Comprueba que el video se pueda ver en el navegador y saca un cuadro para la portada.
function probeVideo(file) {
  return new Promise((ok) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file); let done = false;
    const fin = (r) => { if (done) return; done = true; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); ok(r); };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadedmetadata = () => { if (!v.videoWidth) return fin({ ok: false }); v.currentTime = Math.min(1, (v.duration || 2) * 0.2); };
    v.onseeked = async () => {
      try {
        const s = Math.min(1, 1280 / v.videoWidth), c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const poster = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
        fin({ ok: true, w: v.videoWidth, h: v.videoHeight, dur: Math.round(v.duration || 0), poster });
      } catch { fin({ ok: true, w: v.videoWidth, h: v.videoHeight, dur: Math.round(v.duration || 0), poster: null }); }
    };
    v.onerror = () => fin({ ok: false });
    setTimeout(() => fin({ ok: false, timeout: true }), 15000);
    v.src = url;
  });
}

async function addFiles(files) {
  for (const f of [...files]) {
    const video = /^video\//.test(f.type), img = /^image\/(jpeg|png|webp)$/.test(f.type);
    const m = { tipo: video ? 'video' : 'imagen', nombre: f.name, prog: 0 };
    if (!video && !img) { toast(`«${f.name}» no es una foto ni un video compatible`); continue; }
    if (video && f.size > MAX_VIDEO) { toast(`«${f.name}» pesa ${fsz(f.size)}: el máximo es 300 MB. Exportalo más liviano.`); continue; }
    MED.push(m); renderMedia();
    try {
      if (img) {
        const r = await shrinkImage(f); m.thumb = URL.createObjectURL(r.blob); Object.assign(m, { w: r.w, h: r.h, size: r.blob.size }); renderMedia();
        m.url = await sendFile(r.blob, fileName(f.name, 'jpg'), (p) => { m.prog = p; paintProg(m); });
      } else {
        const pr = await probeVideo(f);
        if (!pr.ok) throw new Error('Este video no se puede ver en navegadores (suele pasar con videos HEVC del iPhone). Exportalo como MP4 H.264 y volvé a subirlo.');
        Object.assign(m, { w: pr.w, h: pr.h, dur: pr.dur, size: f.size });
        if (pr.poster && !m.posterCustom) {
          m.thumb = URL.createObjectURL(pr.poster); renderMedia();
          const u = await sendFile(pr.poster, fileName(f.name + '-portada', 'jpg'), () => {}); NUEVOS.add(u);
          if (m.posterCustom) discard([{ url: u }]); else m.poster = u;
        }
        const ext = f.type === 'video/webm' ? 'webm' : f.type === 'video/quicktime' ? 'mov' : 'mp4';
        m.url = await sendFile(f, fileName(f.name, ext), (p) => { m.prog = p; paintProg(m); });
      }
      NUEVOS.add(m.url); delete m.prog;
    } catch (err) { delete m.prog; m.err = err.message || 'No se pudo subir'; if (authFail(err)) return; }
    if (!MED.includes(m)) discard([m]); // lo quitaron mientras subía
    renderMedia();
  }
}
function discard(list) {
  for (const m of list) for (const u of [m.url, m.poster]) if (u && NUEVOS.has(u)) { NUEVOS.delete(u); api('/api/upload?url=' + encodeURIComponent(u), { method: 'DELETE' }).catch(() => {}); }
}
$('#file').addEventListener('change', (e) => { const fs = e.target.files; addFiles([...fs]); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('on'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('on')));
drop.addEventListener('drop', (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
/* miniatura propia para videos y reels */
const thIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
document.body.appendChild(thIn);
let TH_FOR = null;
thIn.addEventListener('change', async () => {
  const f = thIn.files[0], m = TH_FOR; thIn.value = ''; TH_FOR = null;
  if (!f || !m) return;
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('La miniatura tiene que ser JPG, PNG o WebP');
  m.thUp = true; renderMedia();
  try {
    const r = await shrinkImage(f);
    const url = await sendFile(r.blob, fileName(f.name + '-miniatura', 'jpg'), () => {});
    NUEVOS.add(url);
    if (!MED.includes(m)) { discard([{ url }]); return; }
    if (m.poster && NUEVOS.has(m.poster)) discard([{ url: m.poster }]); // la anterior sin guardar
    m.poster = url; m.thumb = URL.createObjectURL(r.blob); m.posterCustom = true;
    toast('Miniatura lista. Guardá el proyecto para publicarla.');
  } catch (err) { if (!authFail(err)) toast(err.message || 'No se pudo subir la miniatura'); }
  finally { delete m.thUp; renderMedia(); }
});
$('#mlist').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.th) { TH_FOR = MED[+b.dataset.th]; thIn.click(); return; }
  if (b.dataset.up) { const i = +b.dataset.up; [MED[i - 1], MED[i]] = [MED[i], MED[i - 1]]; }
  if (b.dataset.dn) { const i = +b.dataset.dn; [MED[i + 1], MED[i]] = [MED[i], MED[i + 1]]; }
  if (b.dataset.rm) { const [m] = MED.splice(+b.dataset.rm, 1); if (m.prog == null) discard([m]); }
  renderMedia();
});

function resetForm(keepNew) {
  if (!keepNew) discard(MED);
  EDIT = null; MED = []; NUEVOS = new Set(); TIPO = null; REDES = new Set();
  $('#form').reset(); renderCliSelect(''); $('#ft').textContent = 'Nuevo proyecto'; $('#ferr').textContent = '';
  renderMedia();
}
$('#cancel').addEventListener('click', () => resetForm());

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault(); if (BUSY || uploading()) return;
  const nombre = $('#nombre').value.trim();
  if (!nombre) { $('#ferr').textContent = 'Poné el nombre del proyecto'; $('#nombre').focus(); return; }
  if (MED.some((m) => m.err)) { $('#ferr').textContent = 'Quitá los archivos que dieron error antes de guardar'; return; }
  if (!TIPO) { $('#ferr').textContent = 'Elegí qué tipo de proyecto es'; return; }
  if (!REDES.size) { $('#ferr').textContent = 'Elegí al menos una red social'; return; }
  BUSY = true; updateSave(); $('#ferr').textContent = '';
  try {
    let clienteId = $('#clisel').value;
    if (clienteId === '__new') {
      const n = $('#ncNombre').value.trim();
      if (!n) throw Object.assign(new Error('Poné el nombre del cliente nuevo'), { field: '#ncNombre' });
      const c = await api('/api/clients', { method: 'POST', body: JSON.stringify({ nombre: n, instagram: $('#ncIg').value.trim() }) });
      D.clientes.push(c); clienteId = c.id; renderCliSelect(c.id); $('#ncNombre').value = ''; $('#ncIg').value = '';
    }
    const medios = MED.map((m) => ({ tipo: m.tipo, url: m.url, poster: m.poster, posterCustom: !!m.posterCustom, w: m.w, h: m.h, size: m.size, dur: m.dur, formato: TIPO === 'campana' ? m.formato || guessFmt(m) : TIPO }));
    const body = { nombre, clienteId: clienteId || null, descripcion: $('#descripcion').value.trim(), medios, tipo: TIPO, redes: [...REDES] };
    if (EDIT) body.id = EDIT;
    await api('/api/projects', { method: EDIT ? 'PUT' : 'POST', body: JSON.stringify(body) });
    toast(EDIT ? 'Proyecto actualizado' : 'Proyecto publicado. En el sitio aparece en un par de minutos.');
    BUSY = false; resetForm(true); await load();
  } catch (err) {
    if (!authFail(err)) { $('#ferr').textContent = err.message; if (err.field) $(err.field).focus(); }
  } finally { BUSY = false; updateSave(); }
});

$('#list').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-ed]');
  if (ed) {
    const p = D.proyectos.find((x) => x.id === ed.dataset.ed); if (!p) return;
    if (uploading()) return toast('Esperá que terminen las subidas');
    discard(MED); NUEVOS = new Set();
    EDIT = p.id; MED = p.medios.map((m) => ({ ...m })); TIPO = p.tipo || null; REDES = new Set(p.redes || []);
    $('#nombre').value = p.nombre || ''; $('#descripcion').value = p.descripcion || ''; renderCliSelect(p.clienteId || '');
    $('#ft').textContent = 'Editar proyecto'; $('#ferr').textContent = ''; renderMedia();
    $('#form').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#nombre').focus({ preventScroll: true });
  }
});
addEventListener('beforeunload', (e) => { if (uploading() || NUEVOS.size) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- clientes ---------- */
let CEDIT = null;
function renderClients() {
  const cs = D.clientes;
  $('#ccnt').textContent = cs.length ? `· ${cs.length}` : '';
  $('#chint').hidden = cs.length < 2;
  $('#clist').innerHTML = cs.length ? cs.map((c, i) => `<div class="row" data-drag="c:${esc(c.id)}"><span class="grip" aria-hidden="true">⋮⋮</span><div class="th" style="background:linear-gradient(135deg,${esc(c.c1 || '#8e3aa0')},${esc(c.c2 || '#4f1585')})">${safe(c.logo) ? `<img src="${esc(safe(c.logo))}" alt="" style="object-fit:contain;width:70%;height:70%">` : esc(c.nombre[0].toUpperCase())}</div>
    <div class="t"><b>${esc(c.nombre)}</b><small>${c.instagram ? '@' + esc(c.instagram) : 'Sin Instagram'} · ${c.proyectos || 0} proyecto${c.proyectos === 1 ? '' : 's'}</small></div>
    <div class="acts"><button class="ib" data-cu="${i}" aria-label="Subir a ${esc(c.nombre)}" ${i === 0 ? 'disabled' : ''}>↑</button><button class="ib" data-cd="${i}" aria-label="Bajar a ${esc(c.nombre)}" ${i === cs.length - 1 ? 'disabled' : ''}>↓</button><button class="btn s g" data-ced="${esc(c.id)}">Editar</button><button class="ib" data-del="c:${esc(c.id)}" aria-label="Eliminar ${esc(c.nombre)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div></div>`).join('')
    : '<p class="mute">Todavía no hay clientes.</p>';
}
let LOGO = null, LOGONEW = null, LOGOUP = false;
const PRESETS = [['#8e3aa0', '#4f1585'], ['#ff5fa8', '#7b318b'], ['#1c1c1e', '#4a4a52'], ['#f5f5f7', '#c7c7cc'], ['#ff9f0a', '#ff375f'], ['#30d158', '#0a6b3a'], ['#0a84ff', '#1b2a6b'], ['#d4a373', '#6b4423']];
$('#sw').innerHTML = PRESETS.map(([a, b], i) => `<button type="button" data-ps="${i}" style="background:linear-gradient(135deg,${a},${b})" aria-label="Degradé ${i + 1}"></button>`).join('');
$('#sw').addEventListener('click', (e) => { const b = e.target.closest('[data-ps]'); if (!b) return; const [a, c] = PRESETS[+b.dataset.ps]; $('#c1').value = a; $('#c2').value = c; lgPaint(); });
['#c1', '#c2'].forEach((id) => $(id).addEventListener('input', lgPaint));
function lgPaint() {
  $('#lgprev').style.background = `linear-gradient(135deg,${$('#c1').value},${$('#c2').value})`;
  $('#lgin').innerHTML = LOGOUP ? 'Subiendo…' : LOGO ? `<img src="${esc(safe(LOGO))}" alt="Logo">` : 'Elegir logo';
  $('#lgrm').hidden = !LOGO;
}
function dropLogoNew() { if (LOGONEW) { api('/api/upload?url=' + encodeURIComponent(LOGONEW), { method: 'DELETE' }).catch(() => {}); LOGONEW = null; } }
$('#lgfile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast('El logo tiene que ser PNG, JPG o WebP');
  LOGOUP = true; lgPaint(); $('#csave').disabled = true;
  try {
    const bmp = await createImageBitmap(f), s = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const png = f.type === 'image/png';
    const blob = await new Promise((ok) => c.toBlob(ok, png ? 'image/png' : 'image/jpeg', 0.9));
    const url = await sendFile(blob, fileName(f.name + '-logo', png ? 'png' : 'jpg'), () => {});
    dropLogoNew(); LOGONEW = url; LOGO = url;
  } catch (err) { if (!authFail(err)) toast(err.message || 'No se pudo subir el logo'); }
  finally { LOGOUP = false; lgPaint(); $('#csave').disabled = false; }
});
$('#lgrm').addEventListener('click', () => { if (LOGO === LOGONEW) dropLogoNew(); LOGO = null; lgPaint(); });
function cReset(saved) { if (!saved) dropLogoNew(); LOGONEW = null; LOGO = null; CEDIT = null; $('#cform').reset(); $('#c1').value = '#8e3aa0'; $('#c2').value = '#4f1585'; lgPaint(); $('#cft').textContent = 'Nuevo cliente'; $('#ccancel').hidden = true; $('#cerr').textContent = ''; }
lgPaint();
$('#ccancel').addEventListener('click', () => cReset());
$('#cform').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#cerr').textContent = '';
  const nombre = $('#cNombre').value.trim(); if (!nombre) { $('#cerr').textContent = 'Poné el nombre'; return; }
  $('#csave').disabled = true;
  try {
    await api('/api/clients', { method: CEDIT ? 'PUT' : 'POST', body: JSON.stringify({ id: CEDIT, nombre, instagram: $('#cIg').value.trim(), logo: LOGO, c1: $('#c1').value, c2: $('#c2').value }) });
    toast(CEDIT ? 'Cliente actualizado' : 'Cliente agregado'); LOGONEW = null; cReset(true); await load();
  } catch (err) { if (!authFail(err)) $('#cerr').textContent = err.message; }
  finally { $('#csave').disabled = false; }
});
let ORD_T = null;
function moveClient(from, to) {
  if (from === to || to < 0 || to >= D.clientes.length) return;
  const [c] = D.clientes.splice(from, 1); D.clientes.splice(to, 0, c);
  renderClients();
  const row = document.querySelector(`#clist [data-drag="c:${CSS.escape(c.id)}"]`);
  if (row) row.animate([{ background: 'rgba(142,58,160,.28)' }, { background: 'transparent' }], { duration: 700, easing: 'ease-out' });
  clearTimeout(ORD_T);
  ORD_T = setTimeout(async () => {
    try { await api('/api/clients', { method: 'PUT', body: JSON.stringify({ orden: D.clientes.map((x) => x.id) }) }); toast('Orden guardado. En el sitio se ve en un par de minutos.', null, 2400); }
    catch (err) { if (!authFail(err)) { toast('No se pudo guardar el orden: ' + err.message); load(); } }
  }, 700);
}
$('#clist').addEventListener('click', async (e) => {
  const mv = e.target.closest('[data-cu],[data-cd]');
  if (mv) { const i = +(mv.dataset.cu ?? mv.dataset.cd); return moveClient(i, mv.dataset.cu != null ? i - 1 : i + 1); }
  const ed = e.target.closest('[data-ced]');
  if (ed) { const c = D.clientes.find((x) => x.id === ed.dataset.ced); if (!c) return; dropLogoNew(); CEDIT = c.id; LOGO = c.logo || null; $('#c1').value = c.c1 || '#8e3aa0'; $('#c2').value = c.c2 || '#4f1585'; lgPaint(); $('#cNombre').value = c.nombre; $('#cIg').value = c.instagram ? '@' + c.instagram : ''; $('#cft').textContent = 'Editar cliente'; $('#ccancel').hidden = false; $('#cNombre').focus(); }
});

/* ---------- planes ---------- */
let PL = [];
const SUGERIDOS = [
  { nombre: 'Básico', precio: 161500, bajada: 'Para empezar a tener presencia', incluye: '2 reels\n4 posts\n1 carrusel\n8 historias\nEdición básica', destacado: false },
  { nombre: 'Medio', precio: 338500, bajada: 'El más elegido por emprendedores', incluye: '4 reels\n4 posts\n2 carruseles\n12 historias\nEdición media', destacado: true },
  { nombre: 'Completo', precio: 595000, bajada: 'Contenido todas las semanas', incluye: '8 reels\n6 posts\n4 carruseles\n20 historias\nEdición media', destacado: false },
  { nombre: 'VIP', precio: 1168000, bajada: 'Máxima producción', incluye: '12 reels\n8 posts\n4 carruseles\n30 historias\nEdición alta', destacado: false },
];
function renderPlans(fromData = true) {
  if (fromData) PL = (D.planes || []).map((p) => ({ ...p, precio: p.precio ?? '' }));
  $('#pseed').hidden = PL.length > 0;
  $('#plist').innerHTML = PL.length ? PL.map((p, i) => `<div class="pe" data-pi="${i}">
    <div class="ph"><b>Plan ${i + 1}</b><div class="acts"><button type="button" class="ib" data-pu="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button><button type="button" class="ib" data-pd="${i}" ${i === PL.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button><button type="button" class="ib" data-px="${i}" aria-label="Quitar plan">✕</button></div></div>
    <div class="g2"><label class="f"><span>Nombre</span><input data-k="nombre" maxlength="60" value="${esc(p.nombre)}"></label><label class="f"><span>Precio por mes ($)</span><input data-k="precio" type="number" min="0" step="500" inputmode="numeric" placeholder="A consultar" value="${esc(p.precio)}"></label></div>
    <label class="f"><span>Bajada</span><input data-k="bajada" maxlength="140" value="${esc(p.bajada || '')}"></label>
    <label class="f"><span>Incluye (uno por renglón)</span><textarea data-k="incluye" maxlength="1500" style="min-height:110px">${esc(p.incluye || '')}</textarea></label>
    <label class="chk"><input type="checkbox" data-k="destacado" ${p.destacado ? 'checked' : ''}>Marcar como recomendado</label></div>`).join('')
    : '<p class="mute">No hay planes. Si no cargás ninguno, la sección no aparece en el sitio.</p>';
}
$('#plist').addEventListener('input', (e) => { const pe = e.target.closest('[data-pi]'), k = e.target.dataset.k; if (!pe || !k) return; PL[+pe.dataset.pi][k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; });
$('#plist').addEventListener('change', (e) => { const pe = e.target.closest('[data-pi]'); if (pe && e.target.dataset.k === 'destacado') PL[+pe.dataset.pi].destacado = e.target.checked; });
$('#plist').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pu) { const i = +b.dataset.pu; [PL[i - 1], PL[i]] = [PL[i], PL[i - 1]]; }
  if (b.dataset.pd) { const i = +b.dataset.pd; [PL[i + 1], PL[i]] = [PL[i], PL[i + 1]]; }
  if (b.dataset.px) PL.splice(+b.dataset.px, 1);
  renderPlans(false);
});
$('#padd').addEventListener('click', () => { if (PL.length >= 8) return toast('Máximo 8 planes'); PL.push({ nombre: '', precio: '', bajada: '', incluye: '', destacado: false }); renderPlans(false); document.querySelector('.pe:last-child [data-k=nombre]').focus(); });
$('#pseed').addEventListener('click', () => { PL = SUGERIDOS.map((p) => ({ ...p })); renderPlans(false); toast('Planes cargados: revisalos y tocá «Guardar planes»'); });
$('#psave').addEventListener('click', async () => {
  $('#perr').textContent = ''; $('#psave').disabled = true;
  try { const r = await api('/api/config', { method: 'PUT', body: JSON.stringify({ planes: PL }) }); D.planes = r.planes; renderPlans(); toast('Planes guardados. En el sitio se ven en un par de minutos.'); }
  catch (err) { if (!authFail(err)) $('#perr').textContent = err.message; }
  finally { $('#psave').disabled = false; }
});

/* ---------- contacto ---------- */
function fillAjustes() {
  const a = D.ajustes || {}, f = a.fondo || {};
  $('#aWa').value = a.whatsapp || ''; $('#aMsg').value = a.mensaje || ''; testLink();
  const r = a.redes || {}; $('#rIg').value = r.instagram || ''; $('#rYt').value = r.youtube || ''; $('#rTk').value = r.tiktok || ''; $('#rX').value = r.x || '';
  $('#fOn').checked = f.activo !== false; $('#fB').value = f.blur ?? 10; $('#fO').value = f.opacidad ?? 22; $('#fV').value = f.velocidad ?? 30; $('#mOn').checked = a.mascotas !== false; rangeLbl();
}
function rangeLbl() { $('#fBv').textContent = $('#fB').value + '%'; $('#fOv').textContent = $('#fO').value + '%'; const v = +$('#fV').value; $('#fVv').textContent = v ? (v < 30 ? 'muy lenta' : v < 60 ? 'lenta' : 'media') : 'quieto'; }
['#fB', '#fO', '#fV'].forEach((id) => $(id).addEventListener('input', rangeLbl));
function testLink() { const h = waLink($('#aWa').value, $('#aMsg').value); $('#aTest').href = h || '#'; }
$('#aWa').addEventListener('input', testLink); $('#aMsg').addEventListener('input', testLink);
$('#aform').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#aerr').textContent = ''; $('#asave').disabled = true;
  try { const r = await api('/api/config', { method: 'PUT', body: JSON.stringify({ ajustes: { whatsapp: $('#aWa').value, mensaje: $('#aMsg').value, mascotas: $('#mOn').checked, redes: { instagram: $('#rIg').value, youtube: $('#rYt').value, tiktok: $('#rTk').value, x: $('#rX').value }, fondo: { activo: $('#fOn').checked, blur: +$('#fB').value, opacidad: +$('#fO').value, velocidad: +$('#fV').value } } }) }); D.ajustes = r.ajustes; toast('Guardado. En el sitio se ve en un par de minutos.'); }
  catch (err) { if (!authFail(err)) $('#aerr').textContent = err.message; }
  finally { $('#asave').disabled = false; }
});

/* ---------- eliminar: arrastrar al basurero (o tocar el tachito) ---------- */
const PEND = new Map();
function softDelete(key) {
  const [k, id] = key.split(':'), col = k === 'p' ? 'proyectos' : 'clientes';
  const item = D[col].find((x) => x.id === id); if (!item || PEND.has(key)) return;
  if (k === 'p' && EDIT === id) resetForm(true);
  if (k === 'c' && CEDIT === id) cReset();
  D[col] = D[col].filter((x) => x.id !== id); renderAll();
  const t = setTimeout(async () => {
    PEND.delete(key);
    try { await api(`/api/${k === 'p' ? 'projects' : 'clients'}?id=${encodeURIComponent(id)}`, { method: 'DELETE' }); await load(); }
    catch (err) { if (!authFail(err)) { toast('No se pudo eliminar: ' + err.message); await load(); } }
  }, 5000);
  PEND.set(key, t);
  toast(`«${item.nombre}» eliminado${k === 'c' ? ' (sus proyectos quedan publicados)' : ' con sus fotos y videos'}`, () => { clearTimeout(t); PEND.delete(key); load(); }, 5000);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) softDelete(b.dataset.del); });
addEventListener('beforeunload', () => { for (const [key, t] of PEND) { clearTimeout(t); const [k, id] = key.split(':'); fetch(`/api/${k === 'p' ? 'projects' : 'clients'}?id=${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true, credentials: 'same-origin' }); } });

let DG = null;
function spring(from, to, update, done) {
  let x = from, v = 0, last = performance.now(); const k = (2 * Math.PI / 0.32) ** 2, c = 4 * Math.PI / 0.32;
  const step = (t) => { let dt = Math.min(0.05, (t - last) / 1000); last = t; while (dt > 0) { const h = Math.min(dt, 0.004); v += (-k * (x - to) - c * v) * h; x += v * h; dt -= h; } update(x); if (Math.abs(v) > 0.002 || Math.abs(x - to) > 0.002) requestAnimationFrame(step); else { update(to); done && done(); } };
  requestAnimationFrame(step);
}
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('[data-drag]'); if (!row || e.button !== 0) return;
  const grip = e.target.closest('.grip');
  if (!grip && (e.pointerType !== 'mouse' || e.target.closest('button,a,input,select'))) return;
  DG = { row, key: row.dataset.drag, x0: e.clientX, y0: e.clientY, on: false, pid: e.pointerId };
  if (grip || e.pointerType === 'mouse') e.preventDefault();
});
document.addEventListener('pointermove', (e) => {
  if (!DG || e.pointerId !== DG.pid) return;
  if (!DG.on) {
    if (Math.hypot(e.clientX - DG.x0, e.clientY - DG.y0) < 6) return;
    const r = DG.row.getBoundingClientRect(), g = DG.row.cloneNode(true); g.classList.add('ghost'); g.style.width = r.width + 'px';
    document.body.appendChild(g); document.body.classList.add('dragging'); getSelection && getSelection().removeAllRanges(); Object.assign(DG, { g, ox: DG.x0 - r.left, oy: DG.y0 - r.top, on: true }); DG.row.classList.add('drg'); $('#trash').classList.add('show');
  }
  DG.x = e.clientX - DG.ox; DG.y = e.clientY - DG.oy;
  DG.g.style.transform = `translate(${DG.x}px,${DG.y}px) rotate(1.5deg) scale(1.02)`;
  const t = $('#trash').getBoundingClientRect();
  DG.hot = e.clientX > t.left - 40 && e.clientX < t.right + 40 && e.clientY > t.top - 40 && e.clientY < t.bottom + 40;
  $('#trash').classList.toggle('hot', DG.hot);
  if (DG.key.startsWith('c:')) {
    if (e.clientY < 90) scrollBy(0, -14); else if (e.clientY > innerHeight - 90) scrollBy(0, 14); // lista larga: se desplaza sola
    document.querySelectorAll('#clist .ins-a,#clist .ins-b').forEach((r) => r.classList.remove('ins-a', 'ins-b'));
    DG.to = null;
    const box = $('#clist').getBoundingClientRect();
    if (!DG.hot && e.clientX > box.left - 30 && e.clientX < box.right + 30 && e.clientY > box.top - 30 && e.clientY < box.bottom + 30) {
      const rows = [...document.querySelectorAll('#clist [data-drag]')];
      let k = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
      if (k < 0) k = rows.length;
      const from = rows.indexOf(DG.row), to = k > from ? k - 1 : k;
      if (to !== from) { DG.to = to; if (k < rows.length) rows[k].classList.add('ins-b'); else rows[rows.length - 1].classList.add('ins-a'); }
    }
  }
});
function dragEnd(e) {
  if (!DG || e.pointerId !== DG.pid) return;
  const d = DG; DG = null; if (!d.on) return;
  document.body.classList.remove('dragging');
  const tr = $('#trash');
  if (d.hot && e.type === 'pointerup') {
    const t = tr.getBoundingClientRect(), tx = t.left + t.width / 2 - d.g.offsetWidth / 2, ty = t.top + t.height / 2 - d.g.offsetHeight / 2;
    spring(0, 1, (p) => { d.g.style.transform = `translate(${d.x + (tx - d.x) * p}px,${d.y + (ty - d.y) * p}px) scale(${1 - 0.8 * p})`; d.g.style.opacity = 1 - 0.8 * p; }, () => { d.g.remove(); tr.classList.remove('show', 'hot'); softDelete(d.key); });
    return;
  }
  tr.classList.remove('show', 'hot');
  document.querySelectorAll('#clist .ins-a,#clist .ins-b').forEach((r) => r.classList.remove('ins-a', 'ins-b'));
  if (d.to != null && e.type === 'pointerup') {
    const from = D.clientes.findIndex((c) => 'c:' + c.id === d.key);
    d.g.remove(); d.row.classList.remove('drg'); moveClient(from, d.to); return;
  }
  const r = d.row.getBoundingClientRect();
  spring(0, 1, (p) => { d.g.style.transform = `translate(${d.x + (r.left - d.x) * p}px,${d.y + (r.top - d.y) * p}px)`; }, () => { d.g.remove(); d.row.classList.remove('drg'); });
}
document.addEventListener('pointerup', dragEnd); document.addEventListener('pointercancel', dragEnd);

renderMedia();
boot();
}

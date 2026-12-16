{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('/__local/')) ? u : '');
let LIST = [], EDIT = null, IMG = null, QUITAR = false, BUSY = false;

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}
async function api(path, opt = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opt, headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  let data = null; try { data = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((data && data.error) || 'Error de conexión'); e.status = r.status; throw e; }
  return data;
}

async function boot() {
  let s = { admin: false };
  try { s = await api('/api/login'); } catch {}
  if (s.admin) return showPanel();
  $('#login').hidden = false; $('#panel').hidden = true; $('#topActs').hidden = true;
  if (s.configurado === false) $('#lerr').textContent = 'Falta configurar ADMIN_PASSWORD y SESSION_SECRET en Vercel (mirá el README).';
  $('#pw').focus();
}
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#lerr').textContent = ''; $('#go').disabled = true;
  try { await api('/api/login', { method: 'POST', body: JSON.stringify({ password: $('#pw').value }) }); $('#pw').value = ''; showPanel(); }
  catch (err) { $('#lerr').textContent = err.message; }
  finally { $('#go').disabled = false; }
});
$('#out').addEventListener('click', async () => { try { await api('/api/login', { method: 'DELETE' }); } catch {} location.reload(); });

async function showPanel() {
  $('#login').hidden = true; $('#panel').hidden = false; $('#topActs').hidden = false;
  await load(); $('#nombre').focus();
}
async function load() {
  try { LIST = await api('/api/projects?admin=' + Date.now()); }
  catch (e) { if (e.status === 401) return location.reload(); toast(e.message); }
  renderList();
}
function renderList() {
  $('#cnt').textContent = LIST.length ? `· ${LIST.length}` : '';
  $('#list').innerHTML = LIST.length ? LIST.map((p) => `<div class="row">
    <div class="th">${safeImg(p.imagen) ? `<img src="${esc(safeImg(p.imagen))}" alt="">` : esc((p.nombre || '?')[0].toUpperCase())}</div>
    <div class="t"><b>${esc(p.nombre)}</b><small>${esc(p.cliente || 'Sin cliente')}</small></div>
    <div class="acts"><button class="btn s g" data-ed="${esc(p.id)}">Editar</button><button class="btn s r" data-del="${esc(p.id)}">Eliminar</button></div></div>`).join('')
    : '<p class="mute">Todavía no hay proyectos. Cargá el primero con el formulario.</p>';
}

/* imagen: se achica en el navegador para que la subida sea rápida y entre en el límite de Vercel */
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Elegí una imagen JPG, PNG o WebP');
  const bmp = await createImageBitmap(file);
  const max = 2000, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const g = c.getContext('2d'); g.fillStyle = '#1c1c1e'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.86, 0.76, 0.64, 0.5]) {
    const url = c.toDataURL('image/jpeg', q);
    if (url.length * 0.75 < 2.8 * 1024 * 1024) return url;
  }
  throw new Error('La imagen es demasiado grande, probá con otra');
}
function setPreview(url) {
  $('#pv').innerHTML = url ? `<img src="${esc(url)}" alt="">` : 'Sin imagen';
  $('#noimg').hidden = !url;
}
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { IMG = await shrink(f); QUITAR = false; setPreview(IMG); $('#ferr').textContent = ''; }
  catch (err) { $('#ferr').textContent = err.message; }
});
const drop = $('#drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('on'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('on')));
drop.addEventListener('drop', async (e) => {
  e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return;
  try { IMG = await shrink(f); QUITAR = false; setPreview(IMG); $('#ferr').textContent = ''; } catch (err) { $('#ferr').textContent = err.message; }
});
$('#noimg').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); IMG = null; QUITAR = true; setPreview(''); });

function resetForm() {
  EDIT = null; IMG = null; QUITAR = false;
  $('#form').reset(); setPreview(''); $('#ft').textContent = 'Nuevo proyecto'; $('#save').textContent = 'Publicar proyecto'; $('#cancel').hidden = true; $('#ferr').textContent = '';
}
$('#cancel').addEventListener('click', resetForm);

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault(); if (BUSY) return;
  const nombre = $('#nombre').value.trim();
  if (!nombre) { $('#ferr').textContent = 'Poné el nombre del proyecto'; $('#nombre').focus(); return; }
  BUSY = true; $('#save').disabled = true; $('#save').textContent = 'Guardando…'; $('#ferr').textContent = '';
  const body = { nombre, cliente: $('#cliente').value.trim(), descripcion: $('#descripcion').value.trim() };
  if (IMG) body.imagen = IMG;
  if (EDIT) { body.id = EDIT; if (QUITAR) body.quitarImagen = true; }
  try {
    await api('/api/projects', { method: EDIT ? 'PUT' : 'POST', body: JSON.stringify(body) });
    toast(EDIT ? 'Proyecto actualizado' : 'Proyecto publicado. En el sitio aparece en un par de minutos.');
    resetForm(); await load();
  } catch (err) {
    if (err.status === 401) { toast('Se cerró la sesión'); return boot(); }
    $('#ferr').textContent = err.message;
  } finally { BUSY = false; $('#save').disabled = false; if (!EDIT) $('#save').textContent = 'Publicar proyecto'; else $('#save').textContent = 'Guardar cambios'; }
});

$('#list').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-del]');
  if (ed) {
    const p = LIST.find((x) => x.id === ed.dataset.ed); if (!p) return;
    EDIT = p.id; IMG = null; QUITAR = false;
    $('#nombre').value = p.nombre || ''; $('#cliente').value = p.cliente || ''; $('#descripcion').value = p.descripcion || '';
    setPreview(safeImg(p.imagen)); $('#ft').textContent = 'Editar proyecto'; $('#save').textContent = 'Guardar cambios'; $('#cancel').hidden = false;
    $('#form').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#nombre').focus({ preventScroll: true });
  }
  if (dl) {
    const p = LIST.find((x) => x.id === dl.dataset.del); if (!p) return;
    if (dl.dataset.sure !== '1') { dl.dataset.sure = '1'; dl.textContent = '¿Seguro? Tocá de nuevo'; setTimeout(() => { if (dl.isConnected) { dl.dataset.sure = ''; dl.textContent = 'Eliminar'; } }, 3500); return; }
    dl.disabled = true;
    try { await api('/api/projects?id=' + encodeURIComponent(p.id), { method: 'DELETE' }); if (EDIT === p.id) resetForm(); toast('Proyecto eliminado'); await load(); }
    catch (err) { toast(err.message); dl.disabled = false; }
  }
});

boot();
}

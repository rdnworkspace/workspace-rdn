// Workspace Tim Development RDN — versi GitHub Pages
// Data & login: Firebase (Auth + Firestore). Peta lokasi: Google Maps sematan (tanpa API key).
// Peta coretan: Leaflet + OpenStreetMap / citra satelit Esri.

import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

window.__rdnLoaded = true;

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const TODAY = () => ymd(new Date());
const fD = s => { const d = pd(s); return d ? d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }) : ''; };
const fT = t => t ? new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
const okC = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#d6127e';
const num = v => { v = +v; return isFinite(v) ? v : 0; };
const clean = o => JSON.parse(JSON.stringify(o));
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } } };

const STAT = [['todo', 'Akan dikerjakan', 'Antrean', '#53656d'], ['doing', 'Sedang dikerjakan', 'Di jalan', '#1f6fb2'], ['review', 'Review / QA', 'Pemeriksaan', '#a8551b'], ['done', 'Selesai', 'Tiba', '#d6127e']];
const PRIO = [['tinggi', 'Tinggi', '#d6127e'], ['sedang', 'Sedang', '#a8551b'], ['rendah', 'Rendah', '#8a9aa0']];
const LABS = [['', 'Tanpa label', '#8a9aa0'], ['fe', 'Frontend', '#1f6fb2'], ['be', 'Backend', '#2f7d4a'], ['mob', 'Mobile', '#6b4fb8'], ['ops', 'DevOps', '#a8551b'], ['qa', 'QA / Testing', '#d6127e'], ['ui', 'UI/UX', '#c27c00'], ['doc', 'Dokumentasi', '#53656d']];
const ROLES = ['Builder Developer', 'Modeler Developer', 'Scripter Developer', 'Project Manager'];
const AVC = ['#d6127e', '#a8551b', '#1f6fb2', '#2f7d4a', '#6b4fb8', '#13242e', '#c27c00'];
const AVN = ['Magenta', 'Cokelat', 'Biru', 'Hijau', 'Ungu', 'Tinta', 'Kuning'];
const PCAT = [['kantor', 'Kantor', '#13242e'], ['klien', 'Klien', '#1f6fb2'], ['proyek', 'Lokasi proyek', '#d6127e'], ['server', 'Server / data center', '#2f7d4a'], ['lain', 'Lainnya', '#a8551b']];
// Email Project Manager. HARUS sama dengan daftar PM di firestore.rules.
const PM_EMAILS = ['ranzoconner9@gmail.com', 'faisalwkwkwkw0@gmail.com'];
const isPMEmail = e => PM_EMAILS.includes(String(e || '').toLowerCase());
const COLS = ['tasks', 'notes', 'events', 'links', 'places', 'maps', 'members', 'projects'];
const D = {}; COLS.forEach(c => D[c] = new Map());
const all = c => [...D[c]].map(([id, v]) => ({ id, ...v }));

let fbApp = null, auth = null, db = null, me = null, meEmail = '', meName = '', entered = false;
let unsubs = [];
const isPM = () => isPMEmail(meEmail);
const rolesFor = () => isPM() ? ROLES : ROLES.filter(r => r !== 'Project Manager');

function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4200); }
function sync(cls, t) { $('#sync').innerHTML = '<span class="dot ' + cls + '"></span>' + esc(t); }
function fail(e) {
  const c = e && e.code;
  if (c === 'permission-denied') toast('Akses ditolak. Email kamu belum terdaftar di aturan Firebase.');
  else if (c === 'resource-exhausted') toast('Kuota gratis Firebase hari ini habis. Coba lagi besok.');
  else toast('Gagal menyimpan, periksa koneksi lalu coba lagi.');
  console.error(e);
}
async function put(col, id, data) { try { await setDoc(doc(db, col, id), clean(data)); return true; } catch (e) { fail(e); return false; } }
async function del(col, id) { try { await deleteDoc(doc(db, col, id)); } catch (e) { fail(e); } }

/* ---------- people ---------- */
function nm(id) { if (!id) return ''; const m = D.members.get(id); if (m && m.nick) return String(m.nick); return id === me ? (meName || 'Saya') : 'Anggota'; }
const ini = id => esc(nm(id).split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?');
const avc = id => okC((D.members.get(id) || {}).color || '#13242e');
const av = (id, t) => `<span class="av" style="background:${avc(id)}" title="${esc(t || nm(id))}">${ini(id)}</span>`;
const people = () => all('members').map(m => [m.id, nm(m.id)]).sort((a, b) => a[1].localeCompare(b[1]));

/* ---------- routing ---------- */
const VIEWS = ['beranda', 'tugas', 'proyek', 'catatan', 'kalender', 'lokasi', 'coretan', 'tautan']; let view = 'beranda';
function route() {
  const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'beranda';
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + view));
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === view));
  render();
  if (view === 'coretan') { initMap(); setTimeout(() => LM && LM.invalidateSize(), 60); }
}
addEventListener('hashchange', () => { if (entered) route(); });

/* ---------- dialog ---------- */
function form({ title, fields, vals = {}, onSave, onDel, extra = '', saveLabel = 'Simpan' }) {
  const ov = $('#ov');
  const f1 = f => {
    const v = vals[f.k] ?? f.d ?? ''; const lab = esc(f.l); const hint = f.h ? `<p class="hintx">${esc(f.h)}</p>` : '';
    if (f.t === 'area') return `<label>${lab}<textarea name="${f.k}" rows="${f.r || 5}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>${esc(v)}</textarea></label>${hint}`;
    if (f.t === 'sel') return `<label>${lab}<select name="${f.k}">${f.o.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>${hint}`;
    if (f.t === 'chk') return `<label class="chk"><input type="checkbox" name="${f.k}"${v ? ' checked' : ''}>${lab}</label>`;
    const dl = f.list ? `<datalist id="dl-${f.k}">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
    return `<label>${lab}<input type="${f.t || 'text'}" name="${f.k}" value="${esc(v)}"${f.list ? ` list="dl-${f.k}"` : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>${dl}</label>${hint}`;
  };
  const body = fields.map(f => Array.isArray(f) ? `<div class="row">${f.map(f1).join('')}</div>` : f1(f)).join('');
  ov.innerHTML = `<form class="dlg" novalidate><h2>${esc(title)}</h2>${body}${extra}<div class="act">${onDel ? '<button type="button" class="del">Hapus</button>' : ''}<span></span><button type="button" class="ghost cx">${onSave ? 'Batal' : 'Tutup'}</button>${onSave ? `<button class="pri" type="submit">${esc(saveLabel)}</button>` : ''}</div></form>`;
  ov.hidden = false; const fm = ov.querySelector('form');
  const first = fm.querySelector('input,textarea,select'); if (first && innerWidth > 600) first.focus();
  const close = () => { ov.hidden = true; ov.innerHTML = ''; };
  fm.querySelector('.cx').onclick = close; ov.onclick = e => { if (e.target === ov) close(); };
  fm.onkeydown = e => { if (e.key === 'Escape') close(); };
  const d = fm.querySelector('.del');
  if (d) d.onclick = async () => { if (!d.classList.contains('sure')) { d.classList.add('sure'); d.textContent = 'Yakin hapus?'; return; } close(); await onDel(); };
  fm.onsubmit = async e => {
    e.preventDefault(); if (!onSave) return; const o = {};
    for (const el of fm.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); }
    const req = fields.flat().find(f => f.req && !o[f.k]); if (req) { toast('“' + req.l + '” wajib diisi.'); return; }
    const btn = fm.querySelector('.pri'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    const r = await onSave(o); if (r === false) { btn.disabled = false; btn.textContent = saveLabel; return; } close();
  };
  return fm;
}

/* ---------- tasks ---------- */
function editTask(id, preset = {}) {
  const t = id ? D.tasks.get(id) || {} : { status: 'todo', prio: 'sedang', lab: '', ...preset };
  const opts = [['', 'Belum ditentukan'], ...people()];
  const pjo = [['', 'Tanpa proyek'], ...all('projects').sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(p => [p.id, p.name])];
  if (t.assignee && !opts.some(o => o[0] === t.assignee)) opts.push([t.assignee, nm(t.assignee)]);
  form({
    title: id ? 'Ubah tugas' : 'Tugas baru', vals: t, fields: [
      { k: 'title', l: 'Judul tugas', req: 1, ph: 'Contoh: Perbaiki bug login' }, { k: 'desc', l: 'Detail', t: 'area', r: 4 },
      [{ k: 'status', l: 'Status', t: 'sel', o: STAT.map(s => [s[0], s[1]]) }, { k: 'prio', l: 'Prioritas', t: 'sel', o: PRIO.map(p => [p[0], p[1]]) }],
      [{ k: 'lab', l: 'Label', t: 'sel', o: LABS.map(p => [p[0], p[1]]) }, { k: 'due', l: 'Tenggat', t: 'date' }],
      [{ k: 'assignee', l: 'Penanggung jawab', t: 'sel', o: opts }, { k: 'proj', l: 'Proyek', t: 'sel', o: pjo }]],
    extra: id && t.by ? `<p class="fine">Dibuat ${esc(nm(t.by))} · ${esc(fT(t.at))}</p>` : '',
    onSave: o => put('tasks', id || uid(), { ...t, ...o, by: t.by || me, at: t.at || Date.now(), upd: Date.now() }),
    onDel: id ? () => del('tasks', id) : null
  });
}
function taskCard(t) {
  const late = t.due && t.due < TODAY() && t.status !== 'done'; const p = PRIO.find(x => x[0] === t.prio) || PRIO[1]; const l = LABS.find(x => x[0] === t.lab);
  const pj = t.proj && D.projects.get(t.proj);
  const tags = (pj ? `<span class="ptag">${esc(pj.name)}</span>` : '') + (l && l[0] ? `<span class="tag" style="--c:${l[2]}">${l[1]}</span>` : '') + (t.sample ? '<span class="chip">Contoh</span>' : '');
  return `<button class="tk" draggable="true" data-task="${esc(t.id)}">${tags ? `<div class="tags">${tags}</div>` : ''}<b>${esc(t.title)}</b><div class="meta"><span class="pr" style="--c:${p[2]}">${p[1]}</span>${t.due ? `<span class="${late ? 'late' : ''}">${late ? 'Telat · ' : ''}${esc(fD(t.due))}</span>` : ''}${t.assignee ? `<span style="margin-left:auto">${av(t.assignee)}</span>` : ''}</div></button>`;
}
let qTask = '', mine = false, fLab = '*', fProj = '*';
$('#f-lab').innerHTML = '<option value="*">Semua label</option>' + LABS.slice(1).map(l => `<option value="${l[0]}">${l[1]}</option>`).join('');
function rBoard() {
  const fp = $('#f-proj'), cur = fp.value || fProj;
  fp.innerHTML = '<option value="*">Semua proyek</option><option value="">Tanpa proyek</option>' + all('projects').sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  fp.value = [...fp.options].some(o => o.value === cur) ? cur : '*'; fProj = fp.value;
  const q = qTask.toLowerCase();
  const ts = all('tasks').filter(t => (!q || (t.title + ' ' + (t.desc || '')).toLowerCase().includes(q)) && (!mine || t.assignee === me) && (fLab === '*' || t.lab === fLab) && (fProj === '*' || (t.proj || '') === fProj));
  const po = { tinggi: 0, sedang: 1, rendah: 2 }; ts.sort((a, b) => (po[a.prio] ?? 1) - (po[b.prio] ?? 1) || (a.due || '9').localeCompare(b.due || '9'));
  $('#board').innerHTML = STAT.map(([k, l, , c]) => { const cs = ts.filter(t => (t.status || 'todo') === k); return `<div class="col" data-col="${k}"><h3><i style="--c:${c}"></i>${l}<span>${cs.length}</span></h3>${cs.map(taskCard).join('') || '<div class="empty">Kosong</div>'}<button class="addcol" data-add="${k}">+ Tambah</button></div>`; }).join('');
}
$('#board').addEventListener('click', e => { const c = e.target.closest('[data-task]'); if (c) return editTask(c.dataset.task); const a = e.target.closest('[data-add]'); if (a) editTask(null, { status: a.dataset.add }); });
$('#board').addEventListener('dragstart', e => { const c = e.target.closest('[data-task]'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.task); c.classList.add('dragging'); });
$('#board').addEventListener('dragend', () => $$('.dragging,.over').forEach(x => x.classList.remove('dragging', 'over')));
$('#board').addEventListener('dragover', e => { const c = e.target.closest('.col'); if (!c) return; e.preventDefault(); $$('.col.over').forEach(x => x !== c && x.classList.remove('over')); c.classList.add('over'); });
$('#board').addEventListener('drop', e => { const c = e.target.closest('.col'); if (!c) return; e.preventDefault(); c.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'); const t = D.tasks.get(id); if (t && t.status !== c.dataset.col) put('tasks', id, { ...t, status: c.dataset.col, upd: Date.now() }); });
$('#q-task').oninput = e => { qTask = e.target.value; rBoard(); };
$('#mine').onchange = e => { mine = e.target.checked; rBoard(); };
$('#f-lab').onchange = e => { fLab = e.target.value; rBoard(); };
$('#f-proj').onchange = e => { fProj = e.target.value; rBoard(); };

/* ---------- notes ---------- */
let nKind = 'all', qNote = '';
function editNote(id, preset = {}) {
  const n = id ? D.notes.get(id) || {} : { kind: 'catatan', ...preset };
  const pm = isPM(), locked = n.kind === 'pengumuman' && !pm;
  if (!id && n.kind === 'pengumuman' && !pm) n.kind = 'catatan';
  const kinds = pm ? [['pengumuman', 'Pengumuman'], ['catatan', 'Catatan']] : [['catatan', 'Catatan']];
  form({
    title: locked ? n.title || 'Pengumuman' : id ? 'Ubah tulisan' : 'Tulis baru', vals: n,
    fields: locked ? [] : [[{ k: 'kind', l: 'Jenis', t: 'sel', o: kinds }, { k: 'pinned', l: 'Sematkan di atas', t: 'chk' }], { k: 'title', l: 'Judul', req: 1 }, { k: 'body', l: 'Isi', t: 'area', r: 9 }],
    extra: (locked ? `<p style="white-space:pre-wrap;margin:0">${esc(n.body)}</p>` : '') + (id ? `<p class="fine">Ditulis ${esc(n.by ? nm(n.by) : 'Tim')} · ${esc(fT(n.at))}${locked ? ' · Hanya Project Manager yang bisa mengubah pengumuman' : ''}</p>` : (pm ? '' : '<p class="fine">Pengumuman hanya bisa dibuat Project Manager. Kamu bisa menulis catatan.</p>')),
    onSave: locked ? null : o => { if (o.kind === 'pengumuman' && !pm) o.kind = 'catatan'; return put('notes', id || uid(), { ...n, ...o, by: n.by || me, at: n.at || Date.now(), upd: Date.now() }); },
    onDel: id && !locked ? () => del('notes', id) : null
  });
}
const noteSort = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.at || 0) - (a.at || 0);
function rNotes() {
  const q = qNote.toLowerCase();
  const ns = all('notes').filter(n => (nKind === 'all' || n.kind === nKind) && (!q || (n.title + ' ' + (n.body || '')).toLowerCase().includes(q))).sort(noteSort);
  $('#notes').innerHTML = ns.map(n => `<button class="card nt ${n.kind === 'pengumuman' ? 'ann' : ''}" data-note="${esc(n.id)}"><div class="meta">${n.pinned ? '<span class="chip" style="background:var(--mg);color:#fff">Disematkan</span>' : ''}<span class="chip">${n.kind === 'pengumuman' ? 'Pengumuman' : 'Catatan'}</span>${n.sample ? '<span class="chip">Contoh</span>' : ''}</div><h3>${esc(n.title)}</h3><p>${esc((n.body || '').slice(0, 600))}${(n.body || '').length > 600 ? '…' : ''}</p><div class="meta" style="margin-top:12px">${n.by ? av(n.by) : ''}${esc(n.by ? nm(n.by) : 'Tim')} · ${esc(fT(n.at))}</div></button>`).join('') || '<div class="empty">Belum ada tulisan.</div>';
}
$('#notes').onclick = e => { const c = e.target.closest('[data-note]'); if (c) editNote(c.dataset.note); };
$('#ntabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; nKind = b.dataset.k; $$('#ntabs button').forEach(x => x.classList.toggle('on', x === b)); rNotes(); };
$('#q-note').oninput = e => { qNote = e.target.value; rNotes(); };

/* ---------- calendar ---------- */
const cal = new Date(); cal.setDate(1);
function editEvent(id, preset = {}) {
  const v = id ? D.events.get(id) || {} : { date: TODAY(), ...preset };
  form({
    title: id ? 'Ubah agenda' : 'Agenda baru', vals: v,
    fields: [{ k: 'title', l: 'Nama agenda', req: 1, ph: 'Contoh: Sprint review' }, [{ k: 'date', l: 'Tanggal', t: 'date', req: 1 }, { k: 'place', l: 'Tempat / link rapat' }], [{ k: 'start', l: 'Mulai', t: 'time' }, { k: 'end', l: 'Selesai', t: 'time' }], { k: 'desc', l: 'Catatan', t: 'area', r: 3 }],
    onSave: o => put('events', id || uid(), { ...v, ...o, by: v.by || me, at: v.at || Date.now() }),
    onDel: id ? () => del('events', id) : null
  });
}
const evSort = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || '');
function rCal() {
  const y = cal.getFullYear(), m = cal.getMonth(); $('#cmon').textContent = cal.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), rows = Math.ceil((off + days) / 7);
  const evs = all('events').sort(evSort), tks = all('tasks').filter(t => t.due && t.status !== 'done'); const td = TODAY();
  let h = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(y, m, 1 - off + i), k = ymd(d); const e = evs.filter(x => x.date === k), t = tks.filter(x => x.due === k);
    h += `<div class="day ${d.getMonth() !== m ? 'out' : ''} ${k === td ? 'td' : ''}" data-day="${k}"><span class="dn">${d.getDate()}</span><div class="evs">${e.slice(0, 3).map(x => `<button class="ev" data-ev="${esc(x.id)}" title="${esc(x.title)}">${x.start ? esc(x.start) + ' ' : ''}${esc(x.title)}</button>`).join('')}${t.slice(0, 2).map(x => `<button class="ev task" data-task="${esc(x.id)}" title="Tenggat: ${esc(x.title)}">${esc(x.title)}</button>`).join('')}${e.length + t.length > 5 ? `<small class="muted">+${e.length + t.length - 5}</small>` : ''}</div></div>`;
  }
  $('#cal').innerHTML = h;
  const up = evs.filter(x => x.date >= td).slice(0, 12);
  $('#agenda').innerHTML = up.map(x => `<button class="li" data-ev="${esc(x.id)}"><div><b>${esc(x.title)}</b><small>${esc(fD(x.date))}${x.start ? ' · ' + esc(x.start) + (x.end ? '–' + esc(x.end) : '') : ''}${x.place ? ' · ' + esc(x.place) : ''}</small></div></button>`).join('') || '<div class="empty">Tidak ada agenda mendatang.</div>';
}
$('#cal').onclick = e => { const ev = e.target.closest('[data-ev]'); if (ev) return editEvent(ev.dataset.ev); const t = e.target.closest('[data-task]'); if (t) return editTask(t.dataset.task); const d = e.target.closest('[data-day]'); if (d) editEvent(null, { date: d.dataset.day }); };
$('#agenda').onclick = e => { const ev = e.target.closest('[data-ev]'); if (ev) editEvent(ev.dataset.ev); };
$('#cprev').onclick = () => { cal.setMonth(cal.getMonth() - 1); rCal(); };
$('#cnext').onclick = () => { cal.setMonth(cal.getMonth() + 1); rCal(); };
$('#ctoday').onclick = () => { const n = new Date(); cal.setFullYear(n.getFullYear(), n.getMonth(), 1); rCal(); };

/* ---------- links ---------- */
let qLink = '';
function normUrl(u) { u = (u || '').trim(); if (!u) return ''; if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7); if (!/^https:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, ''); return u; }
function editLink(id) {
  const v = id ? D.links.get(id) || {} : {}; const cats = [...new Set(all('links').map(l => l.cat).filter(Boolean))];
  form({
    title: id ? 'Ubah link' : 'Tambah link', vals: v,
    fields: [{ k: 'title', l: 'Nama', req: 1, ph: 'Contoh: Repo backend' }, { k: 'url', l: 'Alamat (URL)', req: 1, ph: 'https://…' }, { k: 'cat', l: 'Kategori', list: cats.length ? cats : ['Repositori', 'Server & deploy', 'Desain', 'Dokumen'], ph: 'Repositori' }, { k: 'desc', l: 'Keterangan', t: 'area', r: 2 }],
    onSave: o => put('links', id || uid(), { ...v, ...o, url: normUrl(o.url), cat: o.cat || 'Lainnya', by: v.by || me, at: v.at || Date.now() }),
    onDel: id ? () => del('links', id) : null
  });
}
function rLinks() {
  const q = qLink.toLowerCase();
  const ls = all('links').filter(l => !q || (l.title + ' ' + l.url + ' ' + (l.desc || '') + ' ' + (l.cat || '')).toLowerCase().includes(q)).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const g = {}; ls.forEach(l => (g[l.cat || 'Lainnya'] = g[l.cat || 'Lainnya'] || []).push(l));
  $('#links').innerHTML = Object.keys(g).sort().map(c => `<div class="lgrp"><h2>${esc(c)}</h2><div class="lks">${g[c].map(l => {
    const u = safeUrl(l.url); let host = ''; try { host = u ? new URL(u).hostname : ''; } catch (e) { }
    return `<div class="card lk"><span class="ic">${esc((l.title || '?')[0].toUpperCase())}</span><div style="flex:1">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l.title)}</a>` : `<b>${esc(l.title)}</b>`}<small>${esc(host || l.url)}</small>${l.desc ? `<p>${esc(l.desc)}</p>` : ''}${l.sample ? '<span class="chip">Contoh</span>' : ''}</div><button class="ed" data-link="${esc(l.id)}">Ubah</button></div>`;
  }).join('')}</div></div>`).join('') || '<div class="empty">Belum ada link. Tambahkan repositori, server, atau dokumen yang sering dipakai.</div>';
}
$('#links').onclick = e => { const b = e.target.closest('[data-link]'); if (b) editLink(b.dataset.link); };
$('#q-link').oninput = e => { qLink = e.target.value; rLinks(); };

/* ---------- beranda ---------- */
function rHome() {
  const n = new Date(); $('#today').textContent = n.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const h = n.getHours(); $('#hello').textContent = (h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam') + ', ' + nm(me);
  const ts = all('tasks'); const dn = ts.filter(t => t.status === 'done').length;
  $('#prog').textContent = ts.length ? Math.round(dn / ts.length * 100) + '% selesai dari ' + ts.length + ' tugas' : '';
  $('#stops').innerHTML = STAT.map(([k, l, s]) => `<a class="stop" href="#tugas"><i>${ts.filter(t => (t.status || 'todo') === k).length}</i><b>${l}</b><span>${s}</span></a>`).join('');
  const an = all('notes').filter(x => x.kind === 'pengumuman').sort(noteSort).slice(0, 4);
  $('#d-ann').innerHTML = an.map(x => `<button class="li" data-note="${esc(x.id)}">${x.by ? av(x.by) : ''}<div><b>${esc(x.title)}</b><small>${x.pinned ? 'Disematkan · ' : ''}${esc(fT(x.at))}</small></div></button>`).join('') || '<div class="empty">Belum ada pengumuman.</div>';
  const td = TODAY(); const due = ts.filter(t => t.due && t.status !== 'done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  $('#d-due').innerHTML = due.map(t => `<button class="li" data-task="${esc(t.id)}">${t.assignee ? av(t.assignee) : ''}<div><b>${esc(t.title)}</b><small class="${t.due < td ? 'late' : ''}">${t.due < td ? 'Telat · ' : ''}${esc(fD(t.due))}</small></div></button>`).join('') || '<div class="empty">Tidak ada tenggat terbuka.</div>';
  const wk = new Date(); wk.setDate(wk.getDate() + 7); const w = ymd(wk);
  const ev = all('events').filter(x => x.date >= td && x.date <= w).sort(evSort).slice(0, 5);
  $('#d-ev').innerHTML = ev.map(x => `<button class="li" data-ev="${esc(x.id)}"><div><b>${esc(x.title)}</b><small>${esc(fD(x.date))}${x.start ? ' · ' + esc(x.start) : ''}${x.place ? ' · ' + esc(x.place) : ''}</small></div></button>`).join('') || '<div class="empty">Tidak ada agenda minggu ini.</div>';
  const act = all('projects').filter(p => p.status === 'berjalan' || p.status === 'rencana').sort((a, b) => (a.status === 'berjalan' ? 0 : 1) - (b.status === 'berjalan' ? 0 : 1)).slice(0, 3);
  $('#d-pj').innerHTML = act.map(pjCard).join('') || '<div class="empty">Belum ada proyek berjalan.</div>';
  const ms = all('members').sort((a, b) => (a.joined || 0) - (b.joined || 0));
  $('#d-mem').innerHTML = ms.map(m => { const open = ts.filter(t => t.assignee === m.id && t.status !== 'done').length; return `<div class="mem">${av(m.id)}<div><b>${esc(nm(m.id))}</b><small>${esc(m.role || 'Anggota')} · ${open} tugas aktif</small></div></div>`; }).join('');
}
$('#v-beranda').addEventListener('click', e => { const a = e.target.closest('[data-note]'), b = e.target.closest('[data-task]'), c = e.target.closest('[data-ev]'); if (a) editNote(a.dataset.note); else if (b) editTask(b.dataset.task); else if (c) editEvent(c.dataset.ev); });
document.addEventListener('click', e => { const b = e.target.closest('[data-new]'); if (!b) return; const k = b.dataset.new; if (k === 'task') editTask(null); else if (k === 'ann') editNote(null, { kind: 'pengumuman' }); else if (k === 'note') editNote(null, isPM() ? {} : { kind: 'catatan' }); else if (k === 'event') editEvent(null); else if (k === 'link') editLink(null); });

/* ---------- lokasi (Google Maps sematan, tanpa API key) ---------- */
function parseGmaps(s) {
  s = (s || '').trim(); if (!s) return null; let m;
  const dec = x => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch (e) { return x; } };
  let name = ''; if (m = /\/place\/([^/@?]+)/.exec(s)) name = dec(m[1]);
  const pick = (a, b) => { const lat = +a, lng = +b; return isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng, name } : null; };
  if (m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(s)) return pick(m[1], m[2]);
  if (m = /!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/.exec(s)) return pick(m[2], m[1]);
  if (m = /[?&](?:q|query|ll|destination|center|daddr)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*\+?(-?\d+(?:\.\d+)?)/i.exec(s)) return pick(m[1], m[2]);
  if (m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s)) return pick(m[1], m[2]);
  if (m = /^\(?\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*\)?$/.exec(s)) return pick(m[1].replace(',', '.'), m[2].replace(',', '.'));
  if (m = /(\d+)°\s*(\d+)['′]\s*([\d.]+)["″]?\s*([NS])\s*,?\s*(\d+)°\s*(\d+)['′]\s*([\d.]+)["″]?\s*([EW])/i.exec(s)) {
    const a = (+m[1] + m[2] / 60 + m[3] / 3600) * (/s/i.test(m[4]) ? -1 : 1), b = (+m[5] + m[6] / 60 + m[7] / 3600) * (/w/i.test(m[8]) ? -1 : 1); return pick(a, b);
  }
  return null;
}
const embedOk = u => /^https:\/\/www\.google\.com\/maps\/embed\?pb=[^"'<>\s]+$/.test(u || '');
const embedFrom = s => { s = (s || '').trim(); const m = /src=["']([^"']+)["']/.exec(s); const u = (m ? m[1] : s).replace(/&amp;/g, '&'); return embedOk(u) ? u : ''; };
const gUrl = p => `https://www.google.com/maps/search/?api=1&query=${num(p.lat).toFixed(6)},${num(p.lng).toFixed(6)}`;
const gDir = p => `https://www.google.com/maps/dir/?api=1&destination=${num(p.lat).toFixed(6)},${num(p.lng).toFixed(6)}`;
const hav = (a, b) => { const t = x => x * Math.PI / 180, dl = t(b.lat - a.lat), dn = t(b.lng - a.lng); const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(h)); };
const fDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km';
const fC = (v, pos, neg) => Math.abs(v).toFixed(5).replace('.', ',') + '° ' + (v < 0 ? neg : pos);
const pcat = k => PCAT.find(c => c[0] === k) || PCAT[4];
let selPlace = LS.get('rdn-place') || '', gType = 'm', lastSrc = '';
function embedSrc(p) {
  if (gType === 'm' && embedOk(p.embed)) return p.embed;
  return `https://maps.google.com/maps?q=${num(p.lat).toFixed(6)},${num(p.lng).toFixed(6)}&t=${gType}&z=${num(p.z) || 16}&hl=id&output=embed`;
}
function editPlace(id) {
  const p = id ? D.places.get(id) || {} : { cat: 'proyek' };
  const vals = { ...p, src: id ? (p.src || num(p.lat).toFixed(6) + ', ' + num(p.lng).toFixed(6)) : '' };
  const fm = form({
    title: id ? 'Ubah lokasi' : 'Tambah lokasi', vals,
    fields: [
      { k: 'src', l: 'Link Google Maps atau koordinat', req: 1, ph: 'https://www.google.com/maps/place/…  atau  -2.93248, 115.15122', h: 'Di Google Maps: klik kanan titik → klik angka koordinat untuk menyalin. Atau salin link panjang dari address bar. Link pendek (maps.app.goo.gl) tidak memuat koordinat.' },
      { k: 'name', l: 'Nama lokasi', ph: 'Terisi otomatis dari link bila ada' },
      [{ k: 'cat', l: 'Kategori', t: 'sel', o: PCAT.map(c => [c[0], c[1]]) }, { k: 'z', l: 'Zoom peta (1–21)', t: 'number', ph: '16' }],
      { k: 'addr', l: 'Alamat (opsional)' },
      { k: 'embed', l: 'Kode sematkan Google Maps (opsional)', t: 'area', r: 2, ph: '<iframe src="https://www.google.com/maps/embed?pb=…"></iframe>', h: 'Supaya tampil persis seperti di Google Maps (nama tempat, rating): Google Maps → Bagikan → Sematkan peta → Salin HTML, lalu tempel di sini.' },
      { k: 'note', l: 'Catatan', t: 'area', r: 2 }],
    extra: '<p class="fine" id="pprev"></p>',
    onSave: async o => {
      const g = parseGmaps(o.src) || parseGmaps(embedFrom(o.embed));
      if (!g) { toast('Koordinat tidak terbaca. Tempel koordinat (mis. -2.93248, 115.15122) atau link Google Maps yang panjang.'); return false; }
      if (o.embed && !embedFrom(o.embed)) { toast('Kode sematkan tidak dikenali. Salin dari Google Maps → Bagikan → Sematkan peta.'); return false; }
      const nid = id || uid(); const z = Math.round(num(o.z)); const prevSel = selPlace;
      selPlace = nid; LS.set('rdn-place', nid);
      const ok = await put('places', nid, { ...p, name: o.name || g.name || 'Lokasi tanpa nama', cat: o.cat, addr: o.addr, note: o.note, lat: g.lat, lng: g.lng, z: z >= 1 && z <= 21 ? z : 16, embed: embedFrom(o.embed), src: o.src.slice(0, 1500), by: p.by || me, at: p.at || Date.now() });
      if (!ok) { selPlace = prevSel; LS.set('rdn-place', prevSel); }
      rLokasi(); return ok;
    },
    onDel: id ? () => del('places', id) : null
  });
  const si = fm.querySelector('[name=src]'), ni = fm.querySelector('[name=name]'), pv = fm.querySelector('#pprev');
  const upd = () => { const g = parseGmaps(si.value); pv.textContent = g ? `Terbaca: ${fC(g.lat, 'LU', 'LS')}, ${fC(g.lng, 'BT', 'BB')}${g.name ? ' · ' + g.name : ''}` : (si.value ? 'Belum terbaca sebagai koordinat.' : ''); if (g && g.name && !ni.value) ni.value = g.name; };
  si.addEventListener('input', upd); upd();
}
function rLokasi() {
  const ps = all('places').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const cur = D.places.has(selPlace) ? selPlace : (ps[0] ? ps[0].id : '');
  const office = ps.find(p => p.cat === 'kantor' && !p.sample);
  $('#places').innerHTML = ps.map(p => { const c = pcat(p.cat); const d = office && office.id !== p.id ? ' · ' + fDist(hav(office, p)) + ' dari ' + (office.name || 'kantor') : ''; return `<button class="li ${p.id === cur ? 'on' : ''}" data-place="${esc(p.id)}"><span class="dot" style="background:${c[2]};margin-top:7px"></span><div><b>${esc(p.name)}</b><small>${c[1]}${esc(d)}</small></div></button>`; }).join('') || '<div class="empty">Belum ada lokasi.</div>';
  const p = D.places.get(cur); const fr = $('#gframe');
  if (!p) { if (lastSrc) { fr.innerHTML = '<div class="empty" style="padding:24px">Pilih atau tambahkan lokasi untuk melihat peta Google.</div>'; lastSrc = ''; } $('#pinfo').innerHTML = ''; return; }
  const src = embedSrc(p);
  if (src !== lastSrc) { fr.innerHTML = `<iframe src="${esc(src)}" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade" title="Peta Google: ${esc(p.name)}"></iframe>`; lastSrc = src; }
  const pc = pcat(p.cat);
  $('#pinfo').innerHTML = `<div><h2>${esc(p.name)}</h2><p class="fine">${pc[1]} · ${esc(fC(num(p.lat), 'LU', 'LS'))}, ${esc(fC(num(p.lng), 'BT', 'BB'))}${p.addr ? ' · ' + esc(p.addr) : ''}</p>${p.note ? `<p style="margin:4px 0 0">${esc(p.note)}</p>` : ''}</div>
    <div class="lnks"><div class="tabs" id="gt"><button data-g="m" class="${gType === 'm' ? 'on' : ''}">Peta</button><button data-g="k" class="${gType === 'k' ? 'on' : ''}">Satelit</button></div><a href="${esc(gUrl(p))}" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a><a href="${esc(gDir(p))}" target="_blank" rel="noopener noreferrer">Petunjuk arah</a><button class="ghost" id="pcor">Lihat di peta coretan</button><button class="ghost" id="ped">Ubah</button></div>`;
}
$('#places').onclick = e => { const b = e.target.closest('[data-place]'); if (!b) return; selPlace = b.dataset.place; LS.set('rdn-place', selPlace); rLokasi(); if (innerWidth < 900) $('#gframe').scrollIntoView({ behavior: 'smooth' }); };
$('#pinfo').onclick = e => {
  const g = e.target.closest('[data-g]'); if (g) { gType = g.dataset.g; rLokasi(); return; }
  const cur = D.places.has(selPlace) ? selPlace : (all('places')[0] || {}).id;
  if (e.target.closest('#ped')) editPlace(cur);
  if (e.target.closest('#pcor')) { const p = D.places.get(cur); location.hash = 'coretan'; setTimeout(() => { if (LM && p) LM.setView([num(p.lat), num(p.lng)], Math.max(LM.getZoom(), 15)); }, 150); }
};
$('#padd').onclick = () => editPlace(null);

/* ---------- peta coretan (Leaflet + OpenStreetMap) ---------- */
const PAL = ['#d6127e', '#a8551b', '#13242e', '#1f6fb2', '#2f7d4a', '#f2b705'];
let LM = null, baseL = {}, placesL, marksL, prevL, curSheet = '', tool = 'pan', color = PAL[0], sw = 4, unsubMarks = null, marks = new Map(), myStack = [], drawing = null, rpts = null;
$('#sws').innerHTML = PAL.map((c, i) => `<button class="sw${i ? '' : ' on'}" data-c="${c}" style="background:${c}" aria-label="Warna ${i + 1}"></button>`).join('');
$('#sws').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; $$('#sws .sw').forEach(x => x.classList.toggle('on', x === b)); };
$('#swid').onchange = e => sw = +e.target.value;
$('#tbar').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; setTool(b.dataset.t); });
function setTool(t) {
  finishRoute(); tool = t; $$('#tbar [data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === t));
  if (!LM) return; const el = LM.getContainer();
  el.classList.toggle('draw', !['pan', 'erase'].includes(t)); el.classList.toggle('erase', t === 'erase');
  if (t === 'pan' || t === 'erase') LM.dragging.enable(); else LM.dragging.disable();
}
const mcol = () => 'maps/' + curSheet + '/marks';
function initMap() {
  if (LM) return;
  if (!window.L) { $('#lmap').innerHTML = '<div class="empty" style="padding:24px">Library peta (Leaflet) gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.</div>'; return; }
  const p0 = all('places').find(p => !p.sample);
  LM = L.map('lmap', { doubleClickZoom: false, zoomControl: true }).setView(p0 ? [num(p0.lat), num(p0.lng)] : [-2.93, 115.15], 14);
  baseL.osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  baseL.sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Citra &copy; Esri, Maxar, Earthstar Geographics' });
  (LS.get('rdn-layer') === 'sat' ? baseL.sat : baseL.osm).addTo(LM); $('#layer').value = LS.get('rdn-layer') === 'sat' ? 'sat' : 'osm';
  placesL = L.layerGroup().addTo(LM); marksL = L.layerGroup().addTo(LM); prevL = L.layerGroup().addTo(LM);
  const el = LM.getContainer(); el.style.touchAction = 'none';
  el.addEventListener('pointerdown', pDown); el.addEventListener('pointermove', pMove); el.addEventListener('pointerup', pUp); el.addEventListener('pointercancel', () => { drawing = null; prevL.clearLayers(); });
  LM.on('click', onMapClick); LM.on('dblclick', () => finishRoute(true));
  document.addEventListener('keydown', e => { if (view !== 'coretan') return; if (e.key === 'Enter') finishRoute(true); if (e.key === 'Escape') finishRoute(); });
  drawPlaces(); rSheets(true); setTool(tool);
}
$('#layer').onchange = e => { if (!LM) return; const v = e.target.value; LS.set('rdn-layer', v); LM.removeLayer(baseL.osm); LM.removeLayer(baseL.sat); baseL[v].addTo(LM); };
const ll = e => LM.mouseEventToLatLng(e);
const pinIcon = (c, label, dark) => L.divIcon({ className: 'mk', iconSize: [30, 40], iconAnchor: [15, 39], popupAnchor: [0, -36], html: `<div class="pinic"><svg viewBox="0 0 30 40"><path d="M15 39C5 26 2 21 2 14a13 13 0 0 1 26 0c0 7-3 12-13 25z" fill="${dark ? '#13242e' : okC(c)}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="${dark ? '#bfe3ee' : '#fff'}"/></svg>${label ? `<span class="pinlbl">${esc(label)}</span>` : ''}</div>` });
function drawPlaces() {
  if (!LM) return; placesL.clearLayers();
  for (const p of all('places')) {
    const m = L.marker([num(p.lat), num(p.lng)], { icon: pinIcon('', p.name, true), keyboard: false });
    m.bindPopup(`<b>${esc(p.name)}</b><br><span style="color:#53656d">${pcat(p.cat)[1]}</span><br><a href="${esc(gUrl(p))}" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a> · <a href="${esc(gDir(p))}" target="_blank" rel="noopener noreferrer">Petunjuk arah</a>`);
    placesL.addLayer(m);
  }
}
const pairs = a => { const o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([num(a[i]), num(a[i + 1])]); return o; };
function markLayer(m) {
  const c = okC(m.c), w = num(m.w) || 4, p = pairs(m.pts || []), st = { color: c, weight: w, className: 'mk', lineCap: 'round', lineJoin: 'round' };
  if (m.t === 'pen' || m.t === 'line') return p.length >= 2 ? L.polyline(p, st) : null;
  if (m.t === 'route') return p.length >= 2 ? L.polyline(p, { ...st, dashArray: `${w * 2} ${w * 2.2}` }) : null;
  if (m.t === 'rect') return p.length === 2 ? L.rectangle(p, { ...st, fillOpacity: .15 }) : null;
  if (m.t === 'circle') return p.length ? L.circle(p[0], { ...st, radius: Math.max(1, num(m.r)), fillOpacity: .15 }) : null;
  if (m.t === 'pin') return p.length ? L.marker(p[0], { icon: pinIcon(c, m.label) }) : null;
  if (m.t === 'text') return p.length ? L.marker(p[0], { icon: L.divIcon({ className: 'mk', iconSize: [0, 0], html: `<div class="txtlbl" style="color:${c};font-size:${10 + w * 2}px">${esc(m.label)}</div>` }) }) : null;
  return null;
}
function drawMarks() {
  if (!LM) return; marksL.clearLayers();
  const lbl = m => m.t === 'pin' || m.t === 'text';
  [...marks].sort((a, b) => (lbl(a[1]) - lbl(b[1])) || (a[1].at || 0) - (b[1].at || 0)).forEach(([id, m]) => {
    const ly = markLayer(m); if (!ly) return;
    ly.on('click', ev => { L.DomEvent.stop(ev); onMarkClick(id); });
    marksL.addLayer(ly);
  });
}
function onMarkClick(id) {
  const m = marks.get(id); if (!m) return;
  if (tool === 'erase') { del(mcol(), id); return; }
  if (tool === 'pan' && (m.t === 'pin' || m.t === 'text')) editMark(id);
}
function editMark(id, preset) {
  const m = id ? marks.get(id) : preset; if (!m) return; const isPin = m.t === 'pin'; const u = safeUrl(m.url);
  form({
    title: id ? (isPin ? 'Detail pin' : 'Ubah teks') : (isPin ? 'Pin baru' : 'Teks baru'), vals: m,
    fields: isPin ? [{ k: 'label', l: 'Nama titik', ph: 'Contoh: Pintu masuk gudang' }, { k: 'note', l: 'Catatan', t: 'area', r: 3 }, { k: 'url', l: 'Link (opsional)', ph: 'https://…' }] : [{ k: 'label', l: 'Teks', req: 1 }],
    extra: (u ? `<div class="lnks"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Buka link</a></div>` : '') + (id && m.pts ? `<div class="lnks"><a href="${esc(gUrl({ lat: m.pts[0], lng: m.pts[1] }))}" target="_blank" rel="noopener noreferrer">Buka titik ini di Google Maps</a></div>` : ''),
    onSave: async o => { if (o.url) o.url = normUrl(o.url); const nid = id || uid(); const ok = await put(mcol(), nid, { ...m, ...o }); if (ok && !id) myStack.push(nid); return ok; },
    onDel: id ? () => del(mcol(), id) : null
  });
}
function needSheet() { if (curSheet) return true; toast('Buat lembar coretan dulu.'); sheetForm(null); return false; }
function base() { return { c: color, w: sw, by: me, at: Date.now() }; }
function save(m) { const id = uid(); myStack.push(id); put(mcol(), id, m); }
const r6 = v => Math.round(v * 1e6) / 1e6;
function pDown(e) {
  if (!['pen', 'line', 'rect', 'circle'].includes(tool) || e.button > 0) return;
  if (!needSheet()) return;
  e.preventDefault(); e.stopPropagation();
  const p = ll(e); drawing = { a: p, b: p, pts: [p], px: LM.mouseEventToContainerPoint(e) };
  try { LM.getContainer().setPointerCapture(e.pointerId); } catch (x) { }
}
function preview() {
  prevL.clearLayers(); if (!drawing) return; const m = build(); if (!m) return; const ly = markLayer(m); if (ly) prevL.addLayer(ly);
}
function pMove(e) {
  if (!drawing) return; const p = ll(e); drawing.b = p;
  if (tool === 'pen') { const cp = LM.mouseEventToContainerPoint(e); if (cp.distanceTo(drawing.px) > 3) { drawing.pts.push(p); drawing.px = cp; } }
  preview();
}
function build() {
  const d = drawing; if (!d) return null; const b = base();
  if (tool === 'pen') { let pts = d.pts; if (pts.length > 3000) pts = pts.filter((_, i) => i % 3 === 0); return { ...b, t: 'pen', pts: pts.flatMap(q => [r6(q.lat), r6(q.lng)]) }; }
  if (LM.latLngToContainerPoint(d.a).distanceTo(LM.latLngToContainerPoint(d.b)) < 4) return null;
  if (tool === 'circle') return { ...b, t: 'circle', pts: [r6(d.a.lat), r6(d.a.lng)], r: Math.round(d.a.distanceTo(d.b)) };
  return { ...b, t: tool, pts: [r6(d.a.lat), r6(d.a.lng), r6(d.b.lat), r6(d.b.lng)] };
}
function pUp() {
  if (!drawing) return; const m = build(); drawing = null; prevL.clearLayers();
  if (m && (m.t !== 'pen' || m.pts.length >= 4)) save(m);
}
function onMapClick(e) {
  if (tool === 'pin' || tool === 'text') { if (!needSheet()) return; editMark(null, { ...base(), t: tool, pts: [r6(e.latlng.lat), r6(e.latlng.lng)] }); return; }
  if (tool === 'route') {
    if (!needSheet()) return;
    if (!rpts) rpts = [];
    const last = rpts[rpts.length - 1];
    if (last && LM.latLngToContainerPoint(last).distanceTo(e.containerPoint) < 12) { finishRoute(true); return; }
    rpts.push(e.latlng); prevL.clearLayers();
    if (rpts.length >= 2) prevL.addLayer(markLayer({ ...base(), t: 'route', pts: rpts.flatMap(q => [q.lat, q.lng]) }));
    rpts.forEach(q => prevL.addLayer(L.circleMarker(q, { radius: 4, color: okC(color), fillOpacity: 1 })));
  }
}
function finishRoute(keep) {
  if (rpts && keep && rpts.length >= 2) save({ ...base(), t: 'route', pts: rpts.flatMap(q => [r6(q.lat), r6(q.lng)]) });
  rpts = null; if (prevL) prevL.clearLayers();
}
$('#undo').onclick = () => { let id; while ((id = myStack.pop()) && !marks.has(id)); if (id) del(mcol(), id); else toast('Tidak ada coretanmu yang bisa dibatalkan di sesi ini.'); };
function rSheets(first) {
  const ms = all('maps').sort((a, b) => (a.at || 0) - (b.at || 0));
  if (!ms.find(m => m.id === curSheet)) { const keep = LS.get('rdn-sheet'); const n = (ms.find(m => m.id === keep) || ms[0] || {}).id || ''; selSheet(n, true); }
  else if (first) selSheet(curSheet, true, true);
  $('#msel').innerHTML = ms.map(m => `<option value="${esc(m.id)}"${m.id === curSheet ? ' selected' : ''}>${esc(m.title)}</option>`).join('') || '<option value="">Belum ada lembar</option>';
  $('#mset').hidden = !ms.length;
}
function selSheet(id, jump, force) {
  if (id && !D.maps.has(id)) id = '';
  if (id === curSheet && !force) return;
  curSheet = id; LS.set('rdn-sheet', id); myStack = [];
  if (unsubMarks) { unsubMarks(); unsubMarks = null; }
  marks = new Map(); drawMarks();
  if (id) unsubMarks = onSnapshot(collection(db, 'maps', id, 'marks'), s => { marks = new Map(s.docs.map(d => [d.id, d.data()])); drawMarks(); }, e => fail(e));
  const m = D.maps.get(id); if (jump && m && LM && m.lat != null) LM.setView([num(m.lat), num(m.lng)], num(m.zoom) || 14);
}
$('#msel').onchange = e => selSheet(e.target.value, true);
function sheetForm(id) {
  const m = id ? D.maps.get(id) || {} : {};
  form({
    title: id ? 'Pengaturan lembar' : 'Lembar coretan baru', vals: m,
    fields: id ? [{ k: 'title', l: 'Nama lembar', req: 1 }, { k: 'here', l: 'Jadikan tampilan peta sekarang sebagai titik awal', t: 'chk' }] : [{ k: 'title', l: 'Nama lembar', req: 1, ph: 'Contoh: Rute survei tapin' }],
    extra: id ? '' : '<p class="fine">Titik awal lembar = tampilan peta saat ini. Geser dulu peta ke area yang mau dicoret.</p>',
    onSave: async o => {
      const nid = id || uid(); const d = { ...m, title: o.title, by: m.by || me, at: m.at || Date.now() };
      if (!id || o.here) { const c = LM ? LM.getCenter() : { lat: -2.93, lng: 115.15 }; d.lat = r6(c.lat); d.lng = r6(c.lng); d.zoom = LM ? LM.getZoom() : 14; }
      delete d.here; const ok = await put('maps', nid, d); if (ok && !id) setTimeout(() => selSheet(nid), 300); return ok;
    },
    onDel: id ? async () => { for (const k of [...marks.keys()]) await del(mcol(), k); await del('maps', id); } : null
  });
}
$('#mnew').onclick = () => sheetForm(null);
$('#mset').onclick = () => curSheet && sheetForm(curSheet);

/* ---------- proyek & anggaran (khusus Project Manager) ---------- */
const PJST = [['rencana', 'Perencanaan', '#53656d'], ['berjalan', 'Berjalan', '#1f6fb2'], ['ditunda', 'Ditunda', '#a8551b'], ['selesai', 'Selesai', '#2f7d4a']];
const BCAT = [['robux', 'Robux / item game'], ['aset', 'Aset & model'], ['iklan', 'Iklan & promosi'], ['gaji', 'Gaji / komisi'], ['tools', 'Server & tools'], ['lain', 'Lainnya']];
const pjst = k => PJST.find(s => s[0] === k) || PJST[0];
const bcat = k => (BCAT.find(c => c[0] === k) || BCAT[5])[1];
function money(v, cur) {
  v = Math.round(num(v));
  if (cur === 'RBX') return 'R$ ' + v.toLocaleString('id-ID');
  return 'Rp ' + v.toLocaleString('id-ID');
}
const itemTotal = it => num(it.qty || 1) * num(it.price);
function sums(p) {
  const items = Array.isArray(p.items) ? p.items : [];
  const total = items.reduce((s, it) => s + itemTotal(it), 0);
  const paid = items.filter(it => it.paid === 'dibayar').reduce((s, it) => s + itemTotal(it), 0);
  const budget = num(p.budget);
  return { items, total, paid, budget, left: budget - total };
}
let selProj = '', pjFilter = '*';
$('#pj-filter').innerHTML = '<option value="*">Semua status</option>' + PJST.map(s => `<option value="${s[0]}">${s[1]}</option>`).join('');
$('#pj-filter').onchange = e => { pjFilter = e.target.value; rProj(); };
function pjCard(p) {
  const s = sums(p), st = pjst(p.status), pct = s.budget ? Math.min(100, s.total / s.budget * 100) : 0;
  const tk = all('tasks').filter(t => t.proj === p.id), dn = tk.filter(t => t.status === 'done').length;
  return `<button class="card pj" data-pj="${esc(p.id)}"><div class="meta"><span class="st" style="--c:${st[2]}">${st[1]}</span>${p.end ? `<span>Target ${esc(fD(p.end))}</span>` : ''}</div><h3>${esc(p.name)}</h3>
    <div class="bar"><i class="${s.total > s.budget && s.budget ? 'over' : ''}" style="width:${pct.toFixed(1)}%"></i></div>
    <div class="bnum"><span>Terpakai ${esc(money(s.total, p.cur))}</span><span>Anggaran ${esc(money(s.budget, p.cur))}</span></div>
    <div class="meta" style="margin-top:8px"><span>${tk.length ? dn + '/' + tk.length + ' tugas selesai' : 'Belum ada tugas'}</span><span>${s.items.length} rincian</span></div></button>`;
}
function rProj() {
  const list = $('#pj-list'), det = $('#pj-detail');
  const p = selProj && D.projects.get(selProj);
  if (p) { list.hidden = true; det.hidden = false; rProjDetail(selProj, p); return; }
  list.hidden = false; det.hidden = true;
  const order = { berjalan: 0, rencana: 1, ditunda: 2, selesai: 3 };
  const ps = all('projects').filter(p => pjFilter === '*' || p.status === pjFilter).sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1) || (b.at || 0) - (a.at || 0));
  $('#pjs').innerHTML = ps.map(pjCard).join('') || `<div class="empty">${isPM() ? 'Belum ada proyek. Klik “Proyek baru” untuk mulai.' : 'Belum ada proyek. Project Manager yang bisa membuat proyek baru.'}</div>`;
}
function rProjDetail(id, p) {
  const s = sums(p), st = pjst(p.status), pm = isPM();
  const tk = all('tasks').filter(t => t.proj === id).sort((a, b) => (a.status === 'done') - (b.status === 'done'));
  const log = (Array.isArray(p.log) ? p.log : []).slice().reverse().slice(0, 30);
  $('#pj-detail').innerHTML = `
  <div class="pjhead"><div><button class="ghost" id="pj-back">‹ Semua proyek</button><h1>${esc(p.name)}</h1>
    <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;color:var(--mu);font-size:14px"><span class="st" style="--c:${st[2]}">${st[1]}</span>${p.start ? `<span>Mulai ${esc(fD(p.start))}</span>` : ''}${p.end ? `<span>Target ${esc(fD(p.end))}</span>` : ''}${p.lead ? `<span>PM: ${esc(nm(p.lead))}</span>` : ''}</div>
    ${p.desc ? `<p style="max-width:70ch;white-space:pre-wrap">${esc(p.desc)}</p>` : ''}</div>
    <div class="tools">${pm ? '<button class="ghost" id="pj-edit">Ubah proyek & anggaran</button><button class="pri" id="pj-item">+ Rincian biaya</button>' : '<span class="fine">Hanya Project Manager yang bisa mengubah anggaran.</span>'}</div></div>
  <div class="kpis">
    <div class="card kpi"><small>Anggaran</small><b>${esc(money(s.budget, p.cur))}</b></div>
    <div class="card kpi"><small>Total rincian</small><b>${esc(money(s.total, p.cur))}</b></div>
    <div class="card kpi"><small>Sudah dibayar</small><b>${esc(money(s.paid, p.cur))}</b></div>
    <div class="card kpi ${s.left < 0 ? 'neg' : ''}"><small>${s.left < 0 ? 'Melebihi anggaran' : 'Sisa anggaran'}</small><b>${esc(money(Math.abs(s.left), p.cur))}</b></div>
  </div>
  <div class="pjgrid">
    <div class="card"><h3 style="font-size:18px;margin-bottom:8px">Rincian anggaran</h3>
      <div style="overflow-x:auto"><table class="bt"><thead><tr><th>Item</th><th>Kategori</th><th class="r">Jumlah</th><th class="r">Harga satuan</th><th class="r">Subtotal</th><th>Status</th></tr></thead>
      <tbody>${s.items.map(it => `<tr class="${pm ? 'it' : ''}" data-it="${esc(it.id)}"><td><b>${esc(it.name)}</b>${it.note ? `<br><small class="muted">${esc(it.note)}</small>` : ''}</td><td>${esc(bcat(it.cat))}</td><td class="r">${esc(num(it.qty || 1).toLocaleString('id-ID'))} ${esc(it.unit || '')}</td><td class="r">${esc(money(it.price, p.cur))}</td><td class="r">${esc(money(itemTotal(it), p.cur))}</td><td>${it.paid === 'dibayar' ? '<span class="paid">Dibayar</span>' : '<span class="plan">Rencana</span>'}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">Belum ada rincian biaya.</td></tr>`}</tbody>
      ${s.items.length ? `<tfoot><tr><td colspan="4">Total</td><td class="r">${esc(money(s.total, p.cur))}</td><td></td></tr></tfoot>` : ''}</table></div>
      ${pm && s.items.length ? '<p class="fine" style="margin-top:8px">Klik baris untuk mengubah atau menghapus rincian.</p>' : ''}
      <h3 style="font-size:18px;margin:20px 0 4px">Tugas proyek ini</h3>
      <div>${tk.map(t => `<button class="li" data-task="${esc(t.id)}">${t.assignee ? av(t.assignee) : ''}<div><b>${esc(t.title)}</b><small>${esc((STAT.find(x => x[0] === t.status) || STAT[0])[1])}${t.due ? ' · ' + esc(fD(t.due)) : ''}</small></div></button>`).join('') || '<div class="empty">Belum ada tugas. Hubungkan tugas ke proyek ini lewat kolom “Proyek” di form tugas.</div>'}</div>
      <button class="ghost" id="pj-task" style="margin-top:8px">+ Tugas untuk proyek ini</button>
    </div>
    <div class="card log"><h3 style="font-size:18px;margin-bottom:6px">Riwayat perubahan</h3>${log.map(l => `<div>${esc(l.t)}<small>${esc(l.by ? nm(l.by) : 'Tim')} · ${esc(new Date(l.at || 0).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</small></div>`).join('') || '<div class="empty">Belum ada perubahan.</div>'}</div>
  </div>`;
}
const withLog = (p, t) => ({ ...p, log: [...(Array.isArray(p.log) ? p.log : []), { at: Date.now(), by: me, t: String(t).slice(0, 300) }].slice(-100) });
function editProject(id) {
  if (!isPM()) { toast('Hanya Project Manager yang bisa membuat atau mengubah proyek.'); return; }
  const p = id ? D.projects.get(id) || {} : { status: 'rencana', cur: 'IDR', budget: 0, lead: me };
  const pms = all('members').filter(m => isPMEmail(m.email)).map(m => [m.id, nm(m.id)]);
  if (!pms.some(x => x[0] === me)) pms.unshift([me, nm(me)]);
  form({
    title: id ? 'Ubah proyek & anggaran' : 'Proyek baru', vals: p,
    fields: [{ k: 'name', l: 'Nama proyek', req: 1, ph: 'Contoh: Map Obby Season 2' }, { k: 'desc', l: 'Deskripsi', t: 'area', r: 3 },
      [{ k: 'status', l: 'Status', t: 'sel', o: PJST.map(s => [s[0], s[1]]) }, { k: 'lead', l: 'Project Manager', t: 'sel', o: pms }],
      [{ k: 'start', l: 'Mulai', t: 'date' }, { k: 'end', l: 'Target selesai', t: 'date' }],
      [{ k: 'budget', l: 'Total anggaran', t: 'number', ph: '0' }, { k: 'cur', l: 'Mata uang', t: 'sel', o: [['IDR', 'Rupiah (Rp)'], ['RBX', 'Robux (R$)']] }]],
    extra: '<p class="fine">Anggaran dan rincian tetap bisa diubah kapan saja, termasuk setelah proyek berstatus Selesai. Setiap perubahan tercatat di riwayat.</p>',
    onSave: async o => {
      const nid = id || uid(); const budget = Math.max(0, Math.round(num(o.budget)));
      let d = { ...p, ...o, budget, by: p.by || me, at: p.at || Date.now(), upd: Date.now() };
      if (!id) d = withLog(d, 'Proyek dibuat dengan anggaran ' + money(budget, o.cur));
      else {
        const ch = [];
        if (num(p.budget) !== budget || p.cur !== o.cur) ch.push('Anggaran ' + money(p.budget, p.cur) + ' → ' + money(budget, o.cur));
        if (p.status !== o.status) ch.push('Status ' + pjst(p.status)[1] + ' → ' + pjst(o.status)[1]);
        if (p.name !== o.name) ch.push('Nama diubah menjadi “' + o.name + '”');
        if (ch.length) d = withLog(d, ch.join(' · '));
      }
      const ok = await put('projects', nid, d); if (ok && !id) { selProj = nid; } return ok;
    },
    onDel: id ? async () => { await del('projects', id); selProj = ''; rProj(); } : null
  });
}
function editItem(pid, iid) {
  const p = D.projects.get(pid); if (!p) return; if (!isPM()) { toast('Hanya Project Manager yang bisa mengubah anggaran.'); return; }
  const items = Array.isArray(p.items) ? p.items : []; const it = iid ? items.find(x => x.id === iid) || {} : { cat: 'aset', qty: 1, paid: 'rencana' };
  form({
    title: iid ? 'Ubah rincian biaya' : 'Rincian biaya baru', vals: it,
    fields: [{ k: 'name', l: 'Nama item', req: 1, ph: 'Contoh: Komisi modeler gedung' }, [{ k: 'cat', l: 'Kategori', t: 'sel', o: BCAT }, { k: 'paid', l: 'Status', t: 'sel', o: [['rencana', 'Rencana'], ['dibayar', 'Sudah dibayar']] }],
      [{ k: 'qty', l: 'Jumlah', t: 'number', ph: '1' }, { k: 'unit', l: 'Satuan', ph: 'pcs / jam / bulan' }], { k: 'price', l: 'Harga satuan (' + (p.cur === 'RBX' ? 'R$' : 'Rp') + ')', t: 'number', req: 1, ph: '0' }, { k: 'note', l: 'Catatan', t: 'area', r: 2 }],
    onSave: async o => {
      const n = { id: it.id || uid(), name: o.name, cat: o.cat, paid: o.paid, qty: Math.max(0, num(o.qty) || 1), unit: o.unit, price: Math.max(0, Math.round(num(o.price))), note: o.note };
      const next = iid ? items.map(x => x.id === iid ? n : x) : [...items, n];
      const msg = iid ? `Rincian “${n.name}” diubah: ${money(itemTotal(it), p.cur)} → ${money(itemTotal(n), p.cur)}${it.paid !== n.paid ? ' (' + (n.paid === 'dibayar' ? 'dibayar' : 'kembali ke rencana') + ')' : ''}` : `Rincian “${n.name}” ditambahkan: ${money(itemTotal(n), p.cur)}`;
      return put('projects', pid, withLog({ ...p, items: next, upd: Date.now() }, msg));
    },
    onDel: iid ? () => put('projects', pid, withLog({ ...p, items: items.filter(x => x.id !== iid), upd: Date.now() }, `Rincian “${it.name}” dihapus (${money(itemTotal(it), p.cur)})`)) : null
  });
}
$('#pj-new').onclick = () => editProject(null);
$('#pjs').onclick = e => { const b = e.target.closest('[data-pj]'); if (b) { selProj = b.dataset.pj; rProj(); scrollTo(0, 0); } };
$('#d-pj').onclick = e => { const b = e.target.closest('[data-pj]'); if (b) { selProj = b.dataset.pj; location.hash = 'proyek'; } };
$('#pj-detail').onclick = e => {
  if (e.target.closest('#pj-back')) { selProj = ''; rProj(); return; }
  if (e.target.closest('#pj-edit')) return editProject(selProj);
  if (e.target.closest('#pj-item')) return editItem(selProj, null);
  if (e.target.closest('#pj-task')) return editTask(null, { proj: selProj });
  const r = e.target.closest('[data-it]'); if (r && isPM()) return editItem(selProj, r.dataset.it);
  const t = e.target.closest('[data-task]'); if (t) return editTask(t.dataset.task);
};

/* ---------- team / profile ---------- */
function rTeam() {
  const ms = all('members').sort((a, b) => (a.joined || 0) - (b.joined || 0));
  $('#team').innerHTML = ms.map(m => av(m.id, nm(m.id) + ' · ' + (m.role || 'Anggota'))).join('');
  const mm = D.members.get(me) || {};
  $('#me-av').outerHTML = av(me).replace('class="av"', 'class="av" id="me-av"');
  $('#me-n').textContent = nm(me); $('#me-r').textContent = mm.role || 'Anggota';
}
function profileForm() {
  const m = D.members.get(me) || {};
  const fm = form({
    title: 'Profil saya', vals: { nick: m.nick || meName, role: rolesFor().includes(m.role) ? m.role : rolesFor()[0], color: m.color || AVC[0] },
    fields: [{ k: 'nick', l: 'Nama panggilan', req: 1 }, { k: 'role', l: 'Peran', t: 'sel', o: rolesFor().map(r => [r, r]) }, { k: 'color', l: 'Warna avatar', t: 'sel', o: AVC.map((c, i) => [c, AVN[i]]) }],
    extra: `<p class="fine">Masuk sebagai ${esc(meEmail)}${isPM() ? ' · Project Manager' : ''}</p><div class="lnks">${isPM() ? '<button type="button" class="ghost" id="imp">Impor data awal</button>' : ''}<button type="button" class="ghost" id="logout">Keluar</button></div>`,
    onSave: o => put('members', me, { ...m, nick: o.nick.slice(0, 40), role: o.role, color: okC(o.color), email: meEmail.toLowerCase(), joined: m.joined || Date.now() })
  });
  fm.querySelector('#logout').onclick = () => { $('#ov').hidden = true; signOut(auth); };
  if (fm.querySelector('#imp')) fm.querySelector('#imp').onclick = async ev => { const b = ev.target; if (!b.classList.contains('sure')) { b.classList.add('sure', 'del'); b.textContent = 'Yakin? Data dengan ID sama akan ditimpa'; return; } b.disabled = true; b.textContent = 'Mengimpor…'; await importData(); $('#ov').hidden = true; };
}
$('#mebox').onclick = profileForm;
async function importData() {
  try {
    const r = await fetch('data-awal.json', { cache: 'no-store' }); if (!r.ok) throw new Error('data-awal.json tidak ditemukan');
    const data = await r.json(); const batch = writeBatch(db); let n = 0;
    for (const col of ['tasks', 'notes', 'events', 'links', 'places', 'maps']) for (const [id, v] of Object.entries(data[col] || {})) { batch.set(doc(db, col, id), clean({ ...v, by: v.by || me })); n++; }
    await batch.commit(); toast(n + ' data berhasil diimpor.');
  } catch (e) { fail(e); }
}

/* ---------- render ---------- */
function counts() {
  const ts = all('tasks');
  $('#n-tugas').textContent = ts.filter(t => t.status !== 'done').length || '';
  $('#n-catatan').textContent = D.notes.size || '';
  $('#n-kalender').textContent = all('events').filter(e => e.date >= TODAY()).length || '';
  $('#n-lokasi').textContent = D.places.size || '';
  $('#n-proyek').textContent = all('projects').filter(p => p.status === 'berjalan').length || '';
  $('#n-tautan').textContent = D.links.size || '';
}
function render() {
  if (!entered) return;
  counts(); rTeam();
  if (view === 'beranda') rHome(); else if (view === 'tugas') rBoard(); else if (view === 'catatan') rNotes(); else if (view === 'kalender') rCal(); else if (view === 'tautan') rLinks(); else if (view === 'lokasi') rLokasi(); else if (view === 'proyek') rProj();
  if (LM) { drawPlaces(); rSheets(); }
}

/* ---------- login & connection ---------- */
let lgColor = AVC[0];
const fillRoles = () => { $('#lg-role').innerHTML = rolesFor().map(r => `<option>${esc(r)}</option>`).join(''); };
fillRoles();
$('#lg-cols').innerHTML = AVC.map((c, i) => `<button type="button" data-c="${c}" class="${i ? '' : 'on'}" style="background:${c}" aria-label="Warna ${AVN[i]}"></button>`).join('');
$('#lg-cols').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; lgColor = b.dataset.c; $$('#lg-cols button').forEach(x => x.classList.toggle('on', x === b)); };
function lg(state, extra = '') {
  $('#login').hidden = false; $('#app').hidden = true; entered = false;
  const h = $('#lg-h'), msg = $('#lg-msg'), g = $('#lg-google'), f = $('#lg-form'), w = $('#lg-warn'), o = $('#lg-out');
  g.hidden = f.hidden = w.hidden = o.hidden = true; msg.hidden = false;
  if (state === 'loading') { h.textContent = 'Masuk ke workspace'; msg.innerHTML = '<span class="spin"></span>' + esc(extra || 'Memuat…'); }
  if (state === 'setup') { h.textContent = 'Belum terhubung ke Firebase'; msg.hidden = true; w.hidden = false; w.innerHTML = 'File <b>firebase-config.js</b> masih berisi contoh. Isi dengan konfigurasi proyek Firebase kamu (lihat <b>README.md</b>, langkah 2), lalu push ulang ke GitHub.'; }
  if (state === 'signin') { h.textContent = 'Masuk ke workspace'; msg.textContent = 'Gunakan akun Google yang sudah didaftarkan admin tim.'; g.hidden = false; }
  if (state === 'denied') { h.textContent = 'Akses belum dibuka'; msg.hidden = true; w.hidden = false; w.innerHTML = `Akun <b>${esc(meEmail)}</b> belum terdaftar di tim. Minta admin menambahkan email ini ke <b>firestore.rules</b> di Firebase Console, lalu muat ulang halaman ini.`; o.hidden = false; }
  if (state === 'profile') { h.textContent = 'Gabung ke workspace'; msg.textContent = 'Pertama kali di sini? Lengkapi profil singkatmu supaya tim mengenalimu.'; f.hidden = false; o.hidden = false; if (!$('#lg-nick').value) $('#lg-nick').value = (meName || '').split(' ')[0] || ''; }
  if (state === 'error') { h.textContent = 'Ada masalah'; msg.hidden = true; w.hidden = false; w.textContent = extra; o.hidden = !me; }
}
function enter() {
  const mm = D.members.get(me);
  if (mm && mm.email !== meEmail) { const fix = { ...mm, email: meEmail }; if (!isPM() && fix.role === 'Project Manager') fix.role = ROLES[0]; put('members', me, fix); }
  entered = true; $('#login').hidden = true; $('#app').hidden = false; route();
}
$('#lg-google').onclick = async () => {
  const pr = new GoogleAuthProvider(); pr.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, pr); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') { try { await signInWithRedirect(auth, pr); } catch (x) { lg('error', 'Gagal masuk: ' + x.message); } }
    else if (e.code === 'auth/unauthorized-domain') lg('error', 'Domain ini belum diizinkan. Di Firebase Console → Authentication → Settings → Authorized domains, tambahkan ' + location.hostname + '.');
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') lg('error', 'Gagal masuk: ' + (e.message || e.code));
  }
};
$('#lg-out').onclick = () => signOut(auth);
$('#lg-form').onsubmit = async e => {
  e.preventDefault(); const n = $('#lg-nick').value.trim(); if (!n) { toast('Isi nama panggilan dulu.'); return; }
  const b = e.target.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Menyimpan…';
  const ok = await put('members', me, { nick: n.slice(0, 40), role: $('#lg-role').value, color: lgColor, email: meEmail.toLowerCase(), joined: Date.now() });
  b.disabled = false; b.textContent = 'Simpan profil & masuk';
  if (ok && !entered) enter();
};

function stopAll() { unsubs.forEach(u => { try { u(); } catch (e) { } }); unsubs = []; if (unsubMarks) { unsubMarks(); unsubMarks = null; } COLS.forEach(c => D[c] = new Map()); selProj = ''; }
function startData() {
  let live = false; const got = new Set(); let membersReady = false;
  for (const c of COLS) {
    unsubs.push(onSnapshot(collection(db, c), s => {
      D[c] = new Map(s.docs.map(d => [d.id, d.data()]));
      if (c === 'members' && !membersReady) { membersReady = true; if (D.members.has(me)) enter(); else lg('profile'); }
      else if (c === 'members' && !entered && D.members.has(me)) enter();
      if (!s.metadata.fromCache) { got.add(c); if (!live && got.size === COLS.length) { live = true; sync('live', 'Tersinkron dengan tim'); } }
      render();
    }, e => {
      if (e.code === 'permission-denied') { stopAll(); lg('denied'); }
      else { sync('warn', 'Koneksi data terputus'); if (!entered) lg('error', 'Tidak bisa memuat data: ' + (e.message || e.code)); }
    }));
  }
}

const configured = firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('ISI');
if (!configured) lg('setup');
else {
  try {
    fbApp = initializeApp(firebaseConfig); auth = getAuth(fbApp); db = getFirestore(fbApp);
    lg('loading', 'Memeriksa akun…');
    onAuthStateChanged(auth, u => {
      stopAll();
      if (!u) { me = null; lg('signin'); return; }
      me = u.uid; meEmail = (u.email || '').toLowerCase(); meName = u.displayName || '';
      document.body.classList.toggle('nopm', !isPM()); fillRoles();
      lg('loading', 'Memeriksa akses tim…'); startData();
    });
  } catch (e) { lg('error', 'Konfigurasi Firebase tidak valid: ' + e.message); }
}

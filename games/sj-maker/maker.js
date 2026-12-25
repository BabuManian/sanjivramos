/* Game Maker app: editor, sprite painter, play-test, publish/browse/like/remix, leaderboards and online races. */
(() => {
'use strict';
const E = window.MakerEngine, $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kit = window.SJG ? SJG.init('maker', { vs: false, title: 'Game Maker', trophies: [
  { id: 'first', name: 'Game Designer', desc: 'Play-test your own game', icon: '🧩' },
  { id: 'publish', name: 'Published!', desc: 'Publish a game for everyone', icon: '🌐' },
  { id: 'artist', name: 'Pixel Artist', desc: 'Draw your own sprite', icon: '🎨' },
  { id: 'clear', name: 'Game Tester', desc: 'Beat someone else\'s game', icon: '🏁' },
  { id: 'race', name: 'Race Day', desc: 'Finish an online race', icon: '🏎️' },
  { id: 'levels5', name: 'World Builder', desc: 'Make a game with 5 levels', icon: '🗺️' },
] }) : null;
const sfx = n => kit && kit.sfx(n);
const ORDER = E.TILE_ORDER;   // grouped the way the engine lists them
let palQ = '';
const E3 = window.MakerEngine3D;
/* ready-made 3D models: the catalogue (sj-gamekit/library3d.js) and the screen to choose one (library.js); null when they could not be loaded */
const L3 = window.GL3DLibrary || null, Lib = L3 && window.MakerLibrary || null;
let mBrush = null, mSel = null, mDrag = null, mClick = null, modelsVer = 0;   // the model the pen places · cell of the selected one · drag in progress · model under a click with the select tool · grows when pictures arrive
const lastQ = new Map();   // model id → the settings it was last used with
let recent = (() => { let r = null; try { r = JSON.parse(localStorage.getItem('maker.models')); } catch {} return (Array.isArray(r) && r.length ? r : ['oak', 'house', 'crate', 'lamp', 'rock', 'cloud']).filter(id => L3 && L3.items.has(id)).slice(0, 10); })();
const pick = (o, keys) => { const r = {}; for (const k of keys) if (o && o[k]) r[k] = o[k]; return r; };
const nameOf = q => { const it = L3 && L3.items.get(q.m || q); return it ? it.label : 'Model'; };

/* ---------------- drafts (this device) ---------------- */
const DK = 'maker.drafts';
const loadDrafts = () => { try { return JSON.parse(localStorage.getItem(DK)) || {}; } catch { return {}; } };
const saveDrafts = d => { try { localStorage.setItem(DK, JSON.stringify(d)); return true; } catch { toast('This device is out of storage space — export the game to a file.'); return false; } };
const uid = () => Math.random().toString(36).slice(2, 10);
let sprVer = 0, edLayer = null;   // editor cache version / cached level picture
let draftId = null, game = null, li = 0, tool = 'pen', brush = '#', zoom = 1, undo = [], redo = [], dirty = false;
function newDraft(template = 'platformer', example = true) {
  const g = example ? (template === '3d' ? E3.example() : E.exampleGame(template)) : { v: 1, title: 'My game', template, settings: { ...E.DEFAULT_SETTINGS, ...(template === 'topdown' ? { stomp: false, theme: 3 } : {}) }, sprites: {}, levels: [E.blankLevel(40, template === 'topdown' ? 14 : 15, template)] };
  draftId = uid(); game = g; li = 0; undo = []; redo = []; persist(); renderEditor();
}
function openDraft(id) { const d = loadDrafts()[id]; if (!d) return; draftId = id; game = d.data; li = 0; undo = []; redo = []; renderEditor(); show('create'); }
let saveT = null;
function persist() {
  sprVer++;
  view3dSoon();
  clearTimeout(saveT);
  saveT = setTimeout(() => { const d = loadDrafts(); d[draftId] = { ...(d[draftId] || {}), data: game, updated: Date.now() }; saveDrafts(d); try { localStorage.setItem('maker.last', draftId); } catch {} }, 300);
}

/* ---------------- account ---------------- */
let me = null;
async function refreshMe() {
  try { const r = await fetch('/maker/api/me', { credentials: 'same-origin' }); me = r.ok ? (await r.json()).me : null; serverOk = r.ok; } catch { me = null; serverOk = false; }
  $('who').innerHTML = me ? `Signed in as <b>${esc(me.display)}</b>` : serverOk ? `<button id="signIn">Sign in to publish</button>` : '<span title="Publishing needs the SanjivramOS server">Offline</span>';
  const b = $('signIn'); if (b) b.onclick = () => signIn();
  return me;
}
let serverOk = false;
function signIn() {
  return new Promise(resolve => {
    dialog(`<h2>Sign in</h2><p>Use your SanjivramOS account (the same one as Messages and online games) to publish games, like them and post times.</p>
      <div class="row"><input id="su" placeholder="Username" autocomplete="username" maxlength="24" style="flex:1"></div>
      <div class="row"><input id="sp" type="password" placeholder="Password" autocomplete="current-password" style="flex:1"></div>
      <div class="err" id="se"></div>
      <div class="row"><button class="pri" id="sIn">Sign in</button><button id="sNew">Create account</button><span class="sp"></span><button id="sX">Cancel</button></div>`);
    const go = async kind => {
      try {
        const r = await fetch('/social/api/' + kind, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: $('su').value.trim(), password: $('sp').value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { $('se').textContent = j.error || 'Something went wrong'; return; }
        closeDialog(); await refreshMe(); resolve(me);
      } catch { $('se').textContent = 'Could not reach the server.'; }
    };
    $('sIn').onclick = () => go('login'); $('sNew').onclick = () => go('signup'); $('sX').onclick = () => { closeDialog(); resolve(null); };
    $('sp').onkeydown = e => { if (e.key === 'Enter') go('login'); };
    setTimeout(() => $('su').focus(), 30);
  });
}
const api = async (path, opt = {}) => {
  const r = await fetch('/maker/api/' + path, { credentials: 'same-origin', ...opt, headers: { 'content-type': 'application/json', ...(opt.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
};

/* ---------------- dialog / toast ---------------- */
function dialog(html) { $('dlgCard').innerHTML = html; $('dlg').hidden = false; }
function closeDialog() { $('dlg').hidden = true; $('dlgCard').innerHTML = ''; }
$('dlg').addEventListener('pointerdown', e => { if (e.target === $('dlg')) closeDialog(); });
function toast(t) {
  const d = document.createElement('div'); d.textContent = t;
  d.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#111827;color:#fde68a;padding:9px 16px;border-radius:999px;z-index:99;box-shadow:0 6px 20px rgba(0,0,0,.5);font-weight:600';
  document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
}

/* ---------------- views ---------------- */
function show(v) {
  for (const x of ['create', 'browse', 'mine']) $('v-' + x).hidden = x !== v;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'browse') loadGallery();
  if (v === 'mine') renderMine();
  if (v === 'create') requestAnimationFrame(drawEditor);
}
$('tabs').onclick = e => { const b = e.target.closest('[data-v]'); if (b) show(b.dataset.v); };

/* ---------------- editor ---------------- */
const ed = $('ed'), eg = ed.getContext('2d', { willReadFrequently: true }), TS = 32;
// If the browser ever drops the canvas (GPU reset), draw it again.
ed.addEventListener('contextrestored', () => { try { drawEditor(); } catch {} });
const L = () => game.levels[li];
function renderEditor() {
  E.tidyModels(game);   // games also come from files, remixes and the AI
  $('title').value = game.title || '';
  renderPalette(); renderLevels(); renderSettings(); drawEditor(); view3dSync();
}

/* ---------------- live 3D view (3D games): the level you paint, as a 3D world you can turn around ---------------- */
let v3 = null, v3T = 0, v3On = (() => { try { return localStorage.getItem('maker.view3d') !== '0'; } catch { return true; } })(), v3Big = false;
function view3dSync() {
  const want = game && game.template === '3d' && v3On && $('play').hidden && document.getElementById('v-create') && !$('v-create').hidden;
  const btn = $('view3dBtn'); if (btn) { btn.hidden = !(game && game.template === '3d'); btn.classList.toggle('on', !!v3On); }
  let box = $('view3d');
  if (!want) { if (v3) { v3.stop(); v3 = null; } if (box) box.hidden = true; return; }
  if (!box) {
    box = document.createElement('div'); box.id = 'view3d';
    box.innerHTML = `<div class="v3bar"><b>🧊 3D view</b><small>drag to turn · scroll to zoom</small><span class="sp"></span><button id="v3Reset" title="Reset the camera">⟲</button><button id="v3Size" title="Bigger / smaller">⤢</button><button id="v3Close" title="Hide the 3D view">✕</button></div><div id="v3Host"></div>`;
    $('editWrap').appendChild(box);
    $('v3Reset').onclick = () => v3 && v3.resetView();
    $('v3Size').onclick = () => { v3Big = !v3Big; box.classList.toggle('big', v3Big); };
    $('v3Close').onclick = () => { v3On = false; try { localStorage.setItem('maker.view3d', '0'); } catch {} view3dSync(); };
    box.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  }
  box.hidden = false;
  if (!v3) {
    try { v3 = E3.run($('v3Host'), game, { preview: true, startLevel: li, nogl: !!window.__makerNoGL }); }
    catch (e) { console.warn(e); $('v3Host').innerHTML = '<p class="v3msg">3D view isn’t available on this device.</p>'; return; }
    if (!v3.hasGL) $('v3Host').insertAdjacentHTML('beforeend', '<p class="v3msg">This browser can’t draw 3D (no WebGL). Play test still works.</p>');
  } else v3.reload(game, li);
}
function view3dSoon() { clearTimeout(v3T); if (v3) v3T = setTimeout(() => v3 && v3.reload(game, li), 220); }
// Block icons are drawn once into an <img> (cached), so a GPU reset can't blank them and the palette builds faster.
const iconCache = new Map();
function tileIcon(ch) {
  const look = (game.sprites || {})[ch]; if (look && look.lib && L3 && L3.items.has(look.lib)) return modelIcon({ m: look.lib, t: look.t, u: look.u, ry: look.ry, view: look.view || (E.SOLID.has(ch) ? 'front' : '') });
  const key = ch + '|' + JSON.stringify((game.sprites || {})[ch] || '');
  let url = iconCache.get(key);
  if (!url) { const c = document.createElement('canvas'); c.width = c.height = 32; E.drawTile(c.getContext('2d', { willReadFrequently: true }), ch, 0, 0, 32, game.sprites, 0); url = c.toDataURL(); iconCache.set(key, url); }
  const im = new Image(32, 32); im.src = url; im.alt = ''; im.draggable = false; return im;
}
/** a small picture of a 3D model; empty until the model is there, then every copy of it on the page fills itself */
const NOPIC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 900 }) : f => setTimeout(f, 120);
function modelIcon(q) {
  const key = 'm3|' + [q.m, q.t || '', q.u || '', (q.ry || 0).toFixed(2), q.view || ''].join('|'), url = iconCache.get(key), im = new Image(32, 32);
  im.className = 'm3'; im.alt = ''; im.draggable = false; im.dataset.k = key; im.src = url || NOPIC; if (url) return im;
  if (!iconCache.has(key)) {
    iconCache.set(key, '');
    idle(() => L3.photo(q.m, { view: q.view || 'angle', ry: q.ry || 0, t: q.t, u: q.u, px: 64 }).then(p => {
      if (!p) { iconCache.delete(key); return; }
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), k = 60 / Math.max(p.c.width, p.c.height); c.width = c.height = 64; g.imageSmoothingQuality = 'high'; g.drawImage(p.c, 32 - p.c.width * k / 2, 32 - p.c.height * k / 2, p.c.width * k, p.c.height * k);
      const got = c.toDataURL(); iconCache.set(key, got); document.querySelectorAll('img.m3').forEach(i => { if (i.dataset.k === key) i.src = got; });
    }));
  }
  return im;
}
function renderPalette() {
  const p = $('palette'), hadFocus = document.activeElement && document.activeElement.id === 'palQ'; p.innerHTML = '';
  const q = document.createElement('input'); q.id = 'palQ'; q.type = 'search'; q.placeholder = `🔎 ${ORDER.length} blocks…`; q.value = palQ; q.autocomplete = 'off';
  q.oninput = () => { palQ = q.value; renderPalette(); }; p.appendChild(q); if (hadFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  const hide = E.NOT_IN[game.template] || E.NOT_IN.platformer, needle = palQ.trim().toLowerCase();
  if (Lib) {
    const h = document.createElement('h4'); h.textContent = '3D models'; p.appendChild(h);
    const all = document.createElement('button'); all.className = 'pt m3-all'; all.dataset.m3all = '1'; all.title = 'Houses, cars, animals, people, furniture… put them anywhere in your level'; all.innerHTML = `<b>🌳</b><span>Browse all ${L3.items.size}</span>`; p.appendChild(all);
    for (const id of needle ? L3.search(needle).slice(0, 12).map(i => i.id) : recent) {
      const b = document.createElement('button'); b.className = 'pt' + (mBrush && mBrush.m === id ? ' on' : ''); b.dataset.m3 = id; b.title = 'Place this model in the level'; b.appendChild(modelIcon({ m: id, ...pick(lastQ.get(id), ['t', 'u']) })); const s = document.createElement('span'); s.textContent = nameOf(id); b.appendChild(s); p.appendChild(b);
    }
  }
  let grp = '';
  for (const ch of ORDER) {
    const [name, group, help] = E.TILES[ch];
    if (hide.has(ch)) continue;
    if (needle && !(name + ' ' + group + ' ' + help).toLowerCase().includes(needle)) continue;
    if (group !== grp) { grp = group; const h = document.createElement('h4'); h.textContent = group; p.appendChild(h); }
    const b = document.createElement('button'); b.className = 'pt' + (brush === ch && !mBrush ? ' on' : ''); b.title = help; b.dataset.ch = ch;
    b.appendChild(tileIcon(ch)); const s = document.createElement('span'); s.textContent = name; b.appendChild(s);
    const pen = document.createElement('button'); pen.className = 'ed'; pen.textContent = '🎨'; pen.title = 'Change how it looks'; pen.dataset.edit = ch; b.appendChild(pen);
    p.appendChild(b);
  }
}
$('palette').addEventListener('click', e => {
  const pe = e.target.closest('[data-edit]'); if (pe) { e.stopPropagation(); spriteEditor(pe.dataset.edit); return; }
  if (e.target.closest('[data-m3all]')) { openStudio('library'); return; }
  const m = e.target.closest('[data-m3]'); if (m) { modelBrush({ ...(lastQ.get(m.dataset.m3) || Lib.fresh(m.dataset.m3, game.template)) }); return; }
  const b = e.target.closest('[data-ch]'); if (!b) return;
  brush = b.dataset.ch; mBrush = null; mSel = null; selBar(); if (tool === 'erase' || tool === 'pan') setTool('pen'); renderPalette();
});
function renderLevels() {
  const t = $('levelTabs');
  t.innerHTML = game.levels.map((_, i) => `<button data-l="${i}" class="${i === li ? 'on' : ''}" title="Level ${i + 1}">${i + 1}</button>`).join('') + `<button id="lvMenu" title="Level options">⋯</button>`;
}
$('levelTabs').onclick = e => {
  const b = e.target.closest('[data-l]'); if (b) { li = +b.dataset.l; undo = []; redo = []; mSel = null; selBar(); renderLevels(); drawEditor(); view3dSoon(); return; }
  if (e.target.id === 'lvMenu') levelMenu();
};
function levelMenu() {
  const lv = L();
  dialog(`<h2>Level ${li + 1}</h2><p>${lv.w} × ${lv.h} blocks</p>
    <div class="row"><button id="lAdd">＋ New level</button><button id="lDup">⧉ Duplicate</button><button id="lDel" class="warn" ${game.levels.length < 2 ? 'disabled' : ''}>🗑 Delete</button></div>
    <div class="row"><button id="lLeft" ${li === 0 ? 'disabled' : ''}>◀ Move earlier</button><button id="lRight" ${li === game.levels.length - 1 ? 'disabled' : ''}>Move later ▶</button></div>
    <h4>Size</h4><div class="row">Width <button data-rs="w-10">−10</button><button data-rs="w10">+10</button> &nbsp; Height <button data-rs="h-2">−2</button><button data-rs="h2">+2</button></div>
    <h4>This level</h4>
    <div class="row">Lighting <select id="lDark"><option value="">Same as game</option>${['☀️ Day', '🌆 Dusk', '🌙 Dark', '⚫ Pitch black'].map((n, i) => `<option value="${i}" ${String(lv.dark) === String(i) ? 'selected' : ''}>${n}</option>`).join('')}</select>
      Weather <select id="lWx"><option value="">Same as game</option>${[['none', 'Clear'], ['rain', '🌧 Rain'], ['snow', '❄️ Snow'], ['leaves', '🍂 Leaves'], ['embers', '🔥 Embers'], ['fog', '🌫 Fog']].map(([v, n]) => `<option value="${v}" ${lv.weather === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="row"><button id="lStory">📖 Story before this level${lv.story ? ' ✓' : ''}</button></div>
    <div class="row"><button id="lClear">Clear level</button><span class="sp"></span><button id="lX" class="pri">Done</button></div>`);
  $('lX').onclick = closeDialog;
  $('lDark').onchange = e => { if (e.target.value === '') delete L().dark; else L().dark = +e.target.value; persist(); };
  $('lWx').onchange = e => { const v = e.target.value; if (v === '') delete L().weather; else L().weather = v === 'none' ? '' : v; if (v === 'none') L().weather = 'none'; persist(); };
  $('lStory').onclick = () => textDialog(`Level ${li + 1} story`, 'Shown before this level starts.', L().story || '', v => { L().story = v; persist(); levelMenu(); });
  $('lAdd').onclick = () => { if (game.levels.length >= 30) return toast('30 levels max'); game.levels.splice(li + 1, 0, E.blankLevel(40, game.template === 'topdown' ? 14 : 15, game.template)); li++; done(); if (game.levels.length >= 5) kit && kit.unlock('levels5'); };
  $('lDup').onclick = () => { if (game.levels.length >= 30) return toast('30 levels max'); game.levels.splice(li + 1, 0, JSON.parse(JSON.stringify(L()))); li++; done(); };
  $('lDel').onclick = () => { if (game.levels.length < 2 || !confirm('Delete this level?')) return; game.levels.splice(li, 1); li = Math.max(0, li - 1); done(); };
  $('lLeft').onclick = () => { const a = game.levels; [a[li - 1], a[li]] = [a[li], a[li - 1]]; li--; done(); };
  $('lRight').onclick = () => { const a = game.levels; [a[li + 1], a[li]] = [a[li], a[li + 1]]; li++; done(); };
  $('lClear').onclick = () => { if (!confirm('Clear everything on this level?')) return; snapshot(); const b = E.blankLevel(L().w, L().h, game.template); game.levels[li] = b; done(); };
  document.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { snapshot(); resize(b.dataset.rs[0], +b.dataset.rs.slice(1)); done(false); levelMenu(); });
  function done(close = true) { undo = []; redo = []; persist(); renderLevels(); drawEditor(); if (close) closeDialog(); }
}
function resize(dim, d) {
  const lv = L(), nw = dim === 'w' ? Math.max(8, Math.min(200, lv.w + d)) : lv.w, nh = dim === 'h' ? Math.max(6, Math.min(60, lv.h + d)) : lv.h;
  let s = '';
  // growing height adds rows on top so the ground stays at the bottom
  const dy = nh - lv.h;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const oy = y - dy, inside = x < lv.w && oy >= 0 && oy < lv.h;
    s += inside ? lv.tiles[oy * lv.w + x] : (game.template === 'platformer' && oy >= lv.h - 2 && x >= lv.w ? lv.tiles[(Math.min(lv.h - 1, Math.max(0, oy))) * lv.w + lv.w - 1] === '#' ? '#' : '.' : '.');
  }
  const signs = {}; for (const k in lv.signs || {}) { const x = k % lv.w, y = Math.floor(k / lv.w) + dy; if (x < nw && y >= 0 && y < nh) signs[y * nw + x] = lv.signs[k]; }
  const props = moveProps(lv, nw, nh, dy);
  if (!s.includes('P')) s = 'P' + s.slice(1);
  game.levels[li] = { ...lv, w: nw, h: nh, tiles: s, signs, props: props || undefined }; mSel = null;
}
function drawEditor() {
  if (!game || $('v-create').hidden) return;
  const lv = L(), s = TS * zoom, W0 = lv.w * s, H0 = lv.h * s;
  if (ed.width !== W0 || ed.height !== H0) { ed.width = W0; ed.height = H0; }
  eg.imageSmoothingEnabled = false;
  // the level is drawn once into a cache and redrawn only when it changes — hovering and painting just add overlays
  const lkey = [li, zoom, game.settings.theme, game.template, sprVer, showGrid, lv.w, lv.h, JSON.stringify(lv.signs || {}), JSON.stringify(lv.props || {}), modelsVer, lv.tiles].join('|');
  if (!edLayer || edLayer.key !== lkey) {
    const c = edLayer && edLayer.c.width === W0 && edLayer.c.height === H0 ? edLayer.c : Object.assign(document.createElement('canvas'), { width: W0, height: H0 }), lg = c.getContext('2d');
    lg.imageSmoothingEnabled = false; lg.clearRect(0, 0, W0, H0);
    E.drawBackground(lg, game.settings.theme, W0, H0, 0, 0);
    if (game.template === 'topdown') { lg.fillStyle = 'rgba(0,0,0,.25)'; lg.fillRect(0, 0, W0, H0); }
    E.drawLevel(lg, game, lv, s);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) { const c = lv.tiles[y * lv.w + x]; if (c !== 'N' && E.TALK.has(c) && (lv.signs || {})[y * lv.w + x]) { lg.font = `${Math.round(s * .45)}px system-ui`; lg.fillText('💬', x * s + s * .55, y * s + s * .35); } }
    lg.strokeStyle = showGrid ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,0)'; lg.lineWidth = 1;
    lg.beginPath(); for (let x = 0; x <= lv.w; x++) { lg.moveTo(x * s + .5, 0); lg.lineTo(x * s + .5, H0); } for (let y = 0; y <= lv.h; y++) { lg.moveTo(0, y * s + .5); lg.lineTo(W0, y * s + .5); } lg.stroke();

    edLayer = { key: lkey, c };
  }
  eg.clearRect(0, 0, W0, H0); eg.drawImage(edLayer.c, 0, 0);
  if (!showGrid) { /* grid hidden: redraw tiles area without lines is handled by skipping the stroke above */ }
  if (sel) { eg.save(); eg.setLineDash([6, 4]); eg.strokeStyle = '#22d3ee'; eg.lineWidth = 2; eg.strokeRect(sel[0] * s + 1, sel[1] * s + 1, (sel[2] - sel[0] + 1) * s - 2, (sel[3] - sel[1] + 1) * s - 2); eg.fillStyle = 'rgba(34,211,238,.08)'; eg.fillRect(sel[0] * s, sel[1] * s, (sel[2] - sel[0] + 1) * s, (sel[3] - sel[1] + 1) * s); eg.restore(); }
  if (tool === 'paste' && clip && hoverCell) { eg.globalAlpha = .55; for (let y = 0; y < clip.h; y++) for (let x = 0; x < clip.w; x++) { const c = clip.t[y * clip.w + x]; if (c !== '.' && c !== 'P') E.drawTile(eg, c, (hoverCell[0] + x) * s, (hoverCell[1] + y) * s, s, game.sprites, 0); } for (const k in clip.props || {}) E.drawProp(eg, clip.props[k], (hoverCell[0] + k % clip.w) * s, (hoverCell[1] + Math.floor(k / clip.w)) * s, s, 0, E.viewOf(game)); eg.globalAlpha = 1; eg.strokeStyle = '#22d3ee'; eg.lineWidth = 2; eg.strokeRect(hoverCell[0] * s, hoverCell[1] * s, clip.w * s, clip.h * s); }
  if (lineStart && hoverCell) { eg.fillStyle = lineErase ? 'rgba(248,113,113,.4)' : 'rgba(253,224,71,.35)'; for (const [x, y] of lineCells(lineStart, hoverCell)) eg.fillRect(x * s, y * s, s, s); }
  if (rectStart && hoverCell) { const [ax, ay] = rectStart, [bx, by] = hoverCell; eg.strokeStyle = '#fde047'; eg.lineWidth = 2; eg.strokeRect(Math.min(ax, bx) * s, Math.min(ay, by) * s, (Math.abs(bx - ax) + 1) * s, (Math.abs(by - ay) + 1) * s); }
  drawModelTools(s);
  if (!rectStart && hoverCell && tool !== 'pan' && !mDrag) { eg.strokeStyle = tool === 'erase' ? '#f87171' : '#fde047'; eg.lineWidth = 2; eg.strokeRect(hoverCell[0] * s + 1, hoverCell[1] * s + 1, s - 2, s - 2); }
}
function snapshot() { undo.push(JSON.stringify(L())); if (undo.length > 80) undo.shift(); redo = []; }
function setCell(x, y, ch) {
  const lv = L(); if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return false;
  const k = y * lv.w + x; if (lv.tiles[k] === ch) return false;
  if (lv.tiles[k] === 'P' && ch !== 'P' && lv.tiles.split('P').length <= 2) { toast('Every level needs a player start — place one somewhere else first.'); return false; }
  let t = lv.tiles;
  if (ch === 'P') t = t.replace(/P/g, '.');
  t = t.slice(0, k) + ch + t.slice(k + 1);
  lv.tiles = t;
  if (!E.TALK.has(ch) && lv.signs) delete lv.signs[k];
  return true;
}
let painting = false, rectStart = null, hoverCell = null, panning = null, lastCell = null;
const cellOf = e => { const r = ed.getBoundingClientRect(), s = TS * zoom; return [Math.floor((e.clientX - r.left) / s), Math.floor((e.clientY - r.top) / s)]; };
ed.addEventListener('contextmenu', e => e.preventDefault());
ed.addEventListener('pointerdown', e => {
  try { ed.setPointerCapture(e.pointerId); } catch {}
  const cell = cellOf(e), erase = e.button === 2 || tool === 'erase';
  if (tool === 'pan' || e.button === 1 || spaceDown) { panning = { x: e.clientX, y: e.clientY, sl: $('editWrap').scrollLeft, st: $('editWrap').scrollTop }; return; }
  if (modelDown(e, cell, erase)) return;
  if ((tool === 'pick' || e.altKey) && !erase) { mBrush = null; selBar(); const c = L().tiles[cell[1] * L().w + cell[0]]; if (c && c !== '.') { brush = c; renderPalette(); toast('Picked: ' + (E.TILES[c] ? E.TILES[c][0] : c)); } if (tool === 'pick') setTool('pen'); return; }
  if (tool === 'paste' && clip) { if (erase) { setTool('select'); drawEditor(); return; } snapshot(); pasteAt(cell); afterEdit(); return; }
  if (tool === 'select') { selStart = cell; sel = null; selBar(); return; }
  if (tool === 'line') { lineStart = cell; lineErase = erase; return; }
  if (tool === 'fill' && !erase) { snapshot(); bucket(cell, brush); afterEdit(); return; }
  if (tool === 'rect') { rectStart = cell; rectErase = erase; return; }
  snapshot(); painting = erase ? '.' : brush; lastCell = null; paintAt(cell);
});
let rectErase = false;
ed.addEventListener('pointermove', e => {
  const cell = cellOf(e);
  if (mDrag) { modelMove(cell); return; }
  if (panning) { $('editWrap').scrollLeft = panning.sl - (e.clientX - panning.x); $('editWrap').scrollTop = panning.st - (e.clientY - panning.y); return; }
  if (!hoverCell || hoverCell[0] !== cell[0] || hoverCell[1] !== cell[1]) { hoverCell = cell; if (painting) paintAt(cell); if (selStart) sel = normRect(selStart, cell); drawEditor(); }
});
ed.addEventListener('pointerleave', () => { hoverCell = null; drawEditor(); });
addEventListener('pointerup', () => {
  if (panning) { panning = null; return; }
  if (mDrag) { modelUp(); return; }
  if (selStart && mClick != null && (!hoverCell || (hoverCell[0] === selStart[0] && hoverCell[1] === selStart[1]))) { mSel = mClick; mClick = null; sel = null; selStart = null; selBar(); drawEditor(); return; }
  if (selStart) { sel = normRect(selStart, hoverCell || selStart); selStart = null; mClick = null; selBar(); drawEditor(); return; }
  if (lineStart) { const end = hoverCell || lineStart; snapshot(); if (mBrush && !lineErase) { modelRow(lineStart, end); lineStart = null; afterEdit(); return; } if (lineErase) for (const [x, y] of lineCells(lineStart, end)) dropProp(x, y); const ch = lineErase ? '.' : brush; for (const [x, y] of lineCells(lineStart, end)) setCell(x, y, ch === 'P' ? '.' : ch); if (ch === 'P') setCell(end[0], end[1], 'P'); lineStart = null; afterEdit(); return; }
  if (rectStart && hoverCell) {
    snapshot(); const [ax, ay] = rectStart, [bx, by] = hoverCell, ch = rectErase ? '.' : brush;
    if (mBrush && !rectErase) { modelBlock(normRect(rectStart, hoverCell)); rectStart = null; afterEdit(); return; }
    if (rectErase) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) dropProp(x, y);
    for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) setCell(x, y, ch === 'P' ? '.' : ch);
    if (ch === 'P') setCell(bx, by, 'P');
    rectStart = null; afterEdit(); return;
  }
  rectStart = null;
  if (painting) { painting = false; afterEdit(); }
});
function paintAt([x, y]) {
  const first = !lastCell;
  // fill the gap between pointer events so fast strokes don't skip cells
  const pts = []; if (lastCell) { const n = Math.max(Math.abs(x - lastCell[0]), Math.abs(y - lastCell[1])); for (let i = 1; i <= n; i++) pts.push([Math.round(lastCell[0] + (x - lastCell[0]) * i / n), Math.round(lastCell[1] + (y - lastCell[1]) * i / n)]); } else pts.push([x, y]);
  lastCell = [x, y];
  for (const [a, b] of pts) {
    if (painting === '.' && dropProp(a, b)) continue;
    const same = L().tiles[b * L().w + a] === painting;
    if ((setCell(a, b, painting) || (same && first)) && E.TALK.has(painting)) {
      const k = b * L().w + a, who = painting === 'N' ? 'this sign say' : `the ${E.TILES[painting][0].toLowerCase()} say`;
      const txt = prompt(`What should ${who}?`, (L().signs || {})[k] || ''); if (txt != null) { L().signs = L().signs || {}; L().signs[k] = txt.slice(0, 200); }
      painting = false;
    }
  }
  drawEditor();
}
function bucket([x, y], ch) {
  const lv = L(); if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return;
  const from = lv.tiles[y * lv.w + x]; if (from === ch || ch === 'P') return;
  const t = lv.tiles.split(''), st = [[x, y]]; let n = 0;
  while (st.length && n < 5000) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= lv.w || b >= lv.h || t[b * lv.w + a] !== from) continue; t[b * lv.w + a] = ch; n++; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
  if (!t.includes('P')) return toast('That would cover the player start.');
  lv.tiles = t.join('');
}
function afterEdit() { persist(); drawEditor(); }
function setTool(t) { tool = t; mSel = null; if (!MODEL_TOOLS.has(t) && mBrush && t !== 'pan') { mBrush = null; renderPalette(); } if (t !== 'select' && t !== 'paste') { sel = null; selStart = null; } selBar(); document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); ed.style.cursor = t === 'pan' ? 'grab' : 'crosshair'; }
document.querySelectorAll('.tool').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('undo').onclick = () => { if (!undo.length) return; redo.push(JSON.stringify(L())); game.levels[li] = JSON.parse(undo.pop()); afterEdit(); selBar(); };
$('redo').onclick = () => { if (!redo.length) return; undo.push(JSON.stringify(L())); game.levels[li] = JSON.parse(redo.pop()); afterEdit(); selBar(); };
$('zoomIn').onclick = () => { zoom = Math.min(2, zoom * 1.25); drawEditor(); };
$('zoomOut').onclick = () => { zoom = Math.max(.4, zoom / 1.25); drawEditor(); };
$('title').oninput = () => { game.title = $('title').value; persist(); };
let spaceDown = false;
addEventListener('keydown', e => {
  if ($('v-create').hidden || !$('play').hidden || !$('dlg').hidden || !$('studio').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); $('undo').click(); }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) { e.preventDefault(); $('redo').click(); }
  const mod = e.ctrlKey || e.metaKey;
  if (!mod && modelKey(e)) return;
  if (mod && e.key === 'c' && sel) { e.preventDefault(); copySel(false); return; }
  if (mod && e.key === 'x' && sel) { e.preventDefault(); copySel(true); return; }
  if (mod && e.key === 'v' && clip) { e.preventDefault(); setTool('paste'); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); clearSel(); return; }
  if (e.key === 'Escape') { sel = null; if (tool === 'paste') setTool('select'); selBar(); drawEditor(); return; }
  if (!mod && e.key === 'g') { showGrid = !showGrid; drawEditor(); return; }
  if (!mod && e.key === 't') { playHere(); return; }
  const k = { b: 'pen', e: 'erase', r: 'rect', f: 'fill', l: 'line', s: 'select', i: 'pick' }[e.key]; if (k && !mod) setTool(k);
});
addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });

/* ---------------- v3 editor tools: line, select / copy / paste / flip, eyedropper, grid, play from here ---------------- */
let sel = null, selStart = null, clip = null, lineStart = null, lineErase = false, showGrid = true;
const normRect = (a, b) => { const lv = L(), cl = (v, m) => Math.max(0, Math.min(m - 1, v)); return [cl(Math.min(a[0], b[0]), lv.w), cl(Math.min(a[1], b[1]), lv.h), cl(Math.max(a[0], b[0]), lv.w), cl(Math.max(a[1], b[1]), lv.h)]; };
function lineCells(a, b) { const out = []; let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy; for (let n = 0; n < 500; n++) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } } return out; }
function copySel(cut) {
  if (!sel) return; const lv = L(), [x0, y0, x1, y1] = sel, w = x1 - x0 + 1, h = y1 - y0 + 1; let t = '';
  const signs = {}; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * lv.w + x; t += lv.tiles[k]; if (lv.signs && lv.signs[k]) signs[(y - y0) * w + (x - x0)] = lv.signs[k]; }
  const props = {}; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = (lv.props || {})[y * lv.w + x]; if (q) props[(y - y0) * w + (x - x0)] = { ...q }; }
  clip = { w, h, t, signs, props }; toast(`${cut ? 'Cut' : 'Copied'} ${w}×${h} — Ctrl+V or 📋 Paste, then click to place`);
  if (cut) clearSel(); selBar();
}
function clearSel() { if (!sel) return; snapshot(); const [x0, y0, x1, y1] = sel; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { dropProp(x, y); if (L().tiles[y * L().w + x] !== 'P') setCell(x, y, '.'); } afterEdit(); }
function fillSel() { if (!sel) return; snapshot(); if (mBrush) { modelBlock(sel); afterEdit(); return; } const [x0, y0, x1, y1] = sel; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L().tiles[y * L().w + x] !== 'P' && brush !== 'P') setCell(x, y, brush); afterEdit(); }
function flipSel(horiz) {
  if (!sel) return; snapshot(); const lv = L(), [x0, y0, x1, y1] = sel, t = lv.tiles.split(''), src = t.slice();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const fx = horiz ? x1 - (x - x0) : x, fy = horiz ? y : y1 - (y - y0); let c = src[fy * lv.w + fx]; if (horiz) c = c === '>' ? '<' : c === '<' ? '>' : c; t[y * lv.w + x] = c; }
  lv.tiles = t.join(''); flipProps(horiz); afterEdit();
}
function pasteAt([cx, cy]) { const lv = L(); for (const k in clip.props || {}) putProp(cx + k % clip.w, cy + Math.floor(k / clip.w), { ...clip.props[k] }); for (let y = 0; y < clip.h; y++) for (let x = 0; x < clip.w; x++) { const c = clip.t[y * clip.w + x]; if (c === 'P') continue; if (setCell(cx + x, cy + y, c) && clip.signs[y * clip.w + x] != null) { lv.signs = lv.signs || {}; lv.signs[(cy + y) * lv.w + cx + x] = clip.signs[y * clip.w + x]; } } }
function selBar() {
  const hb = $('hintBar'); if (!hb) return;
  if (modelBar(hb)) return;
  if (tool === 'paste' && clip) { hb.className = 'selbar'; hb.innerHTML = `📋 Click to stamp the ${clip.w}×${clip.h} copy (as many times as you like). <button data-sb="done">Done</button>`; }
  else if (sel) { const [x0, y0, x1, y1] = sel; hb.className = 'selbar'; hb.innerHTML = `<b>${x1 - x0 + 1}×${y1 - y0 + 1} selected</b> <button data-sb="copy">⧉ Copy</button><button data-sb="cut">✂ Cut</button><button data-sb="paste" ${clip ? '' : 'disabled'}>📋 Paste</button><button data-sb="fill">🪣 Fill with block</button><button data-sb="fh">↔ Flip</button><button data-sb="fv">↕ Flip</button><button data-sb="del">🗑 Clear</button><button data-sb="none">✕</button>`; }
  else { hb.className = ''; hb.textContent = 'Pick a block on the left, then click or drag on the grid to place it. Right-click erases. Alt+click picks a block. ⬚ selects an area to copy or move, or a 3D model. T plays from the mouse. Press ▶ to try it.'; }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-sb]'); if (!b) return; const k = b.dataset.sb; if (k === 'copy') copySel(false); else if (k === 'cut') copySel(true); else if (k === 'paste') setTool('paste'); else if (k === 'fill') fillSel(); else if (k === 'fh') flipSel(true); else if (k === 'fv') flipSel(false); else if (k === 'del') clearSel(); else if (k === 'none') { sel = null; selBar(); drawEditor(); } else if (k === 'done') setTool('select'); });
$('gridBtn').onclick = () => { showGrid = !showGrid; drawEditor(); };
function playHere() {
  const c = hoverCell || lastHover; if (!c) { toast('Point at a spot on the level first, then press T.'); return; }
  const g2 = JSON.parse(JSON.stringify(game)), lv = g2.levels[li], k = c[1] * lv.w + c[0];
  if (c[0] < 0 || c[1] < 0 || c[0] >= lv.w || c[1] >= lv.h) return;
  if (E.SOLID.has(lv.tiles[k])) { toast('That spot is inside a block — pick an empty one.'); return; }
  lv.tiles = lv.tiles.replace(/P/g, '.'); lv.tiles = lv.tiles.slice(0, k) + 'P' + lv.tiles.slice(k + 1); delete lv.story;
  startPlay(g2, { test: true, startLevel: li });
}
let lastHover = null; ed.addEventListener('pointermove', () => { if (hoverCell) lastHover = hoverCell; });
$('hereBtn').onclick = () => { if (!lastHover) { const lv = L(); lastHover = [Math.floor(($('editWrap').scrollLeft + $('editWrap').clientWidth / 2) / (TS * zoom)), Math.floor(lv.h / 2)]; } playHere(); };

/* ---------------- 3D models placed in the level ----------------
   level.props = { cell: { m: model id, ry: turn, s: size, t, u: colours, solid, a: movement, y: height (3D games), f: mirrored (2D games) } } */
const MODEL_TOOLS = new Set(['pen', 'line', 'rect', 'erase', 'select', 'paste']), PLACING = new Set(['pen', 'line', 'rect']);
const inLevel = (x, y) => x >= 0 && y >= 0 && x < L().w && y < L().h, propAt = (x, y) => inLevel(x, y) && (L().props || {})[y * L().w + x] || null;
/** remembers a model and its settings for the next time and shows it in the palette */
function remember(q) { lastQ.set(q.m, { ...q }); if (recent[0] === q.m) return; if (!recent.includes(q.m)) recent = [q.m, ...recent].slice(0, 10); try { localStorage.setItem('maker.models', JSON.stringify(recent)); } catch {} }
function modelBrush(q) {
  if (!Lib || !L3.items.has(q.m)) return;
  mBrush = { ...q }; remember(q); L3.load([q.m]); if (!PLACING.has(tool)) setTool('pen'); mSel = null; renderPalette(); selBar(); drawEditor();
}
function putProp(x, y, q) {
  const lv = L(); if (!inLevel(x, y)) return false; lv.props = lv.props || {};
  if (!lv.props[y * lv.w + x] && Object.keys(lv.props).length >= E.MAX_PROPS) { toast(`${E.MAX_PROPS} models is the most one level can hold.`); return false; }
  lv.props[y * lv.w + x] = q; return true;
}
function dropProp(x, y) { if (!propAt(x, y)) return false; const k = y * L().w + x; delete L().props[k]; if (mSel === k) { mSel = null; selBar(); } return true; }
/** the models of a level after its size changed (dy: rows added on top) */
function moveProps(lv, nw, nh, dy) { const out = {}; let n = 0; for (const k in lv.props || {}) { const x = k % lv.w, y = Math.floor(k / lv.w) + dy; if (x < nw && y >= 0 && y < nh) { out[y * nw + x] = lv.props[k]; n++; } } return n ? out : null; }
/** a click into the ground of a side-view level means: on top of it */
function standOn([x, y]) { if (game.template === 'platformer') for (let up = 0; up < 4 && inLevel(x, y - 1) && E.SOLID.has(L().tiles[y * L().w + x]); up++) y--; return [x, y]; }
/** how many blocks a model takes: across, and down the level */
function footprint(q) {
  const n = v => Math.max(1, Math.round(v)), r = game.template === '3d' ? null : E.drawProp(null, q, 0, 0, 32, 0, E.viewOf(game)); if (r) return [n(r.w / 32), n(r.h / 32)];
  const b = L3.box(q.m), k = (q.s || 1) / 2, w = (b.hi[0] - b.lo[0]) * k, h = (b.hi[1] - b.lo[1]) * k, d = (b.hi[2] - b.lo[2]) * k, c = Math.abs(Math.cos(q.ry || 0)), s = Math.abs(Math.sin(q.ry || 0));
  return [n(w * c + d * s), n(game.template === 'platformer' ? h : w * s + d * c)];
}
/** a row or a field of the same model, side by side */
function modelRow(a, b) { const [fw, fh] = footprint(mBrush), step = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? fw : fh; lineCells(a, b).forEach(([x, y], i) => { if (i % step === 0) putProp(x, y, { ...mBrush }); }); remember(mBrush); }
function modelBlock([x0, y0, x1, y1]) {
  const [fw, fh] = footprint(mBrush), mid = n => Math.floor((n - 1) / 2), up = game.template === 'platformer'; let full = false;   // side view: they stand on the lowest row
  for (let i = 0; !full && (i === 0 || (i + 1) * fh <= y1 - y0 + 1); i++) for (let x = Math.min(x1, x0 + mid(fw)); x <= x1; x += fw) if (!putProp(x, up ? y1 - i * fh : Math.min(y1, y0 + mid(fh) + i * fh), { ...mBrush })) { full = true; break; }
  remember(mBrush);
}
function flipProps(horiz) {
  const lv = L(), [x0, y0, x1, y1] = sel, moved = []; if (!lv.props) return;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = lv.props[y * lv.w + x]; if (!q) continue; delete lv.props[y * lv.w + x]; if (game.template === '3d') q.ry = (horiz ? TURN - (q.ry || 0) : TURN * 1.5 - (q.ry || 0)) % TURN; else if (horiz) { if (q.f) delete q.f; else q.f = true; } moved.push([horiz ? x1 - (x - x0) : x, horiz ? y : y1 - (y - y0), q]); }
  for (const [x, y, q] of moved) lv.props[y * lv.w + x] = q;
}
const TURN = Math.PI * 2;
/** the front-most model whose picture is under the pointer */
function modelUnder(e) {
  const lv = L(), r = ed.getBoundingClientRect(), s = TS * zoom, px = e.clientX - r.left, py = e.clientY - r.top;
  for (const k of Object.keys(lv.props || {}).map(Number).sort((a, b) => b - a)) {
    const q = lv.props[k], p = E.drawProp(null, q, (k % lv.w) * s, Math.floor(k / lv.w) * s, s, 0, E.viewOf(game)); if (!p || px < p.x || py < p.y || px >= p.x + p.w || py >= p.y + p.h) continue;
    const u = (px - p.x) / p.w, c = p.base.c; try { if (c.getContext('2d').getImageData(Math.min(c.width - 1, Math.floor((q.f ? 1 - u : u) * c.width)), Math.min(c.height - 1, Math.floor((py - p.y) / p.h * c.height)), 1, 1).data[3] > 60) return k; } catch { return k; }
  }
  return null;
}
/** a press on the level while models are concerned; true: dealt with */
function modelDown(e, cell, erase) {
  if (!Lib) return false; mClick = null;
  const lv = L(), [x, y] = cell, inside = inLevel(x, y), own = propAt(x, y) ? y * lv.w + x : null, empty = inside && lv.tiles[y * lv.w + x] === '.';
  const take = k => { mSel = k; mDrag = { k, dx: k % lv.w - x, dy: Math.floor(k / lv.w) - y }; sel = null; selBar(); drawEditor(); return true; };
  if (erase) {   // an empty spot: rubs out the model you see there
    if (own != null || !empty || (tool !== 'pen' && tool !== 'erase')) return false; const k = modelUnder(e); if (k == null) return false;
    snapshot(); delete lv.props[k]; if (mSel === k) mSel = null; afterEdit(); selBar(); return true;
  }
  if (tool === 'pick' || e.altKey) { const k = own != null ? own : empty ? modelUnder(e) : null; if (k == null) return false; const q = lv.props[k]; if (tool === 'pick') setTool('pen'); modelBrush(q); toast('Picked: ' + nameOf(q)); return true; }
  if (tool === 'select') {
    const k = own != null ? own : modelUnder(e); if (k != null && (k === own || k === mSel)) return take(k);
    if (mSel != null) mSel = null; mClick = k; return false;
  }
  if (tool !== 'pen' || !mBrush) return false;
  if (!inside) return true; if (own != null) return take(own);
  const at = standOn(cell); if (propAt(...at)) return take(at[1] * lv.w + at[0]);
  snapshot(); if (!putProp(at[0], at[1], { ...mBrush })) { undo.pop(); return true; }
  remember(mBrush); take(at[1] * lv.w + at[0]); mDrag.snap = true; mDrag.dx = mDrag.dy = 0; persist(); return true;
}
function modelMove([x, y]) {
  const lv = L(), a = x + mDrag.dx, b = y + mDrag.dy, k = b * lv.w + a; hoverCell = [x, y]; if (!inLevel(a, b) || k === mDrag.k || lv.props[k]) return;
  if (!mDrag.snap) { snapshot(); mDrag.snap = true; } lv.props[k] = lv.props[mDrag.k]; delete lv.props[mDrag.k]; mDrag.k = mSel = k; drawEditor();
}
function modelUp() { const d = mDrag; mDrag = null; if (d.snap) persist(); selBar(); drawEditor(); }
/** what a button or key does with the selected model, or with the one about to be placed */
function modelAct(k) {
  const lv = L(), placed = mSel != null && (lv.props || {})[mSel] || null, q = placed || mBrush; if (!q) return;
  if (k === 'none') { mSel = null; if (tool !== 'select') { mBrush = null; renderPalette(); } selBar(); drawEditor(); return; }
  if (k === 'edit') { openStudio('library', placed ? { change: mSel } : { q: { ...q } }); return; }
  if (k === 'more1') { modelBrush(q); return; }
  if (k === 'del') { if (!placed) return; snapshot(); delete lv.props[mSel]; mSel = null; afterEdit(); selBar(); return; }
  if (placed) snapshot();
  for (const o of placed && mBrush && mBrush.m === q.m ? [placed, mBrush] : [q]) {
    if (k === 'left' || k === 'right') o.ry = ((Math.round((o.ry || 0) / (TURN / 24)) + (k === 'left' ? 3 : -3) + 24) % 24) * TURN / 24;
    else if (k === 'less' || k === 'more') { const s = Math.max(.1, Math.min(6, (o.s || 1) * (k === 'more' ? 1.15 : 1 / 1.15))); o.s = Math.abs(s - 1) < .05 ? 1 : Math.round(s * 100) / 100; }
    else if (k === 'flip') o.f = !o.f; else if (k === 'solid') o.solid = !o.solid;
    for (const p of ['ry', 'f', 'solid']) if (!o[p]) delete o[p]; if (o.s === 1) delete o.s;
  }
  lastQ.set(q.m, { ...q }); if (placed) persist(); selBar(); drawEditor();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-mb]'); if (b) modelAct(b.dataset.mb); });
function modelKey(e) {
  if (!Lib || (mSel == null && !mBrush)) return false; const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (step && mSel != null) { const w = L().w; mDrag = { k: mSel, dx: 0, dy: 0 }; modelMove([mSel % w + step[0], Math.floor(mSel / w) + step[1]]); modelUp(); e.preventDefault(); return true; }
  const k = { '[': 'left', ']': 'right', '-': 'less', '=': 'more', '+': 'more', Delete: 'del', Backspace: 'del', Escape: 'none' }[e.key] || (e.key === 'm' && game.template !== '3d' ? 'flip' : '');
  if (!k || (sel && mSel == null) || (k === 'del' && mSel == null)) return false; e.preventDefault(); modelAct(k); return true;
}
/** the bar above the level: the selected model, or the one the pen places; true when it is shown */
function modelBar(hb) {
  const placed = mSel != null && (L().props || {})[mSel] || null, q = placed || (PLACING.has(tool) ? mBrush : null); if (!placed) mSel = null; if (!q || !Lib) return false;
  const ic = modelIcon(pick(q, ['m', 't', 'u'])); ic.width = ic.height = 26; hb.className = 'selbar'; hb.innerHTML = ''; hb.appendChild(ic);
  hb.insertAdjacentHTML('beforeend', `<b>${esc(nameOf(q))}</b>${placed ? '' : '<small>click the level to place it</small>'}<button data-mb="left" title="Turn ( [ )" aria-label="Turn left">↺</button><button data-mb="right" title="Turn ( ] )" aria-label="Turn right">↻</button><button data-mb="less" title="Smaller ( - )" aria-label="Smaller">−</button><small>× ${Math.round((q.s || 1) * 100) / 100}</small><button data-mb="more" title="Bigger ( = )" aria-label="Bigger">＋</button>${game.template === '3d' ? '' : `<button data-mb="flip" class="${q.f ? 'on' : ''}" title="Mirror ( M )">⇋ Mirror</button>`}<button data-mb="solid" class="${q.solid ? 'on' : ''}" title="Solid: you bump into it and can stand on it">🧱 Solid</button><button data-mb="edit" title="Colours, movement and more">🎨 Change…</button>${placed ? `${mBrush && mBrush.m === q.m ? '' : '<button data-mb="more1">⧉ Place more</button>'}<button data-mb="del">🗑 Delete</button>` : ''}<button data-mb="none" title="Done" aria-label="Done">✕</button>`);
  return true;
}
/** over the level: the selected model, and the one about to be placed with the blocks it will fill */
function drawModelTools(s) {
  if (!Lib) return; const lv = L(), view = E.viewOf(game);
  const filled = (q, x, y) => {
    if (!q.solid) return; eg.fillStyle = 'rgba(34,211,238,.28)';
    if (game.template === '3d') for (const b of L3.solids(q.m, q.s || 1, q.ry || 0)) eg.fillRect((x + .5 + b[0] / 2) * s, (y + .5 + b[2] / 2) * s, (b[3] - b[0]) / 2 * s, (b[5] - b[2]) / 2 * s);
    else for (const [dx, dy] of E.propCells(q, game.template === 'topdown') || []) eg.fillRect((x + dx) * s, (y + dy) * s, s, s);
  };
  const q = mSel != null && (lv.props || {})[mSel];
  if (q) { const x = mSel % lv.w, y = Math.floor(mSel / lv.w), p = E.drawProp(null, q, x * s, y * s, s, 0, view); filled(q, x, y); eg.save(); eg.strokeStyle = '#22d3ee'; eg.lineWidth = 2; if (p) { eg.setLineDash([6, 4]); eg.strokeRect(p.x - 2, p.y - 2, p.w + 4, p.h + 4); eg.setLineDash([]); } eg.strokeRect(x * s + 1, y * s + 1, s - 2, s - 2); eg.restore(); }
  if (mBrush && tool === 'pen' && hoverCell && !mDrag && inLevel(...hoverCell)) { const [x, y] = standOn(hoverCell); if (!propAt(x, y)) { eg.globalAlpha = .6; E.drawProp(eg, mBrush, x * s, y * s, s, 0, view); eg.globalAlpha = 1; filled(mBrush, x, y); } }
}
function checkProps(lv, tag, add) {
  const props = Object.entries(lv.props || {}); if (!props.length || !Lib) return;
  if (props.length > 200) add('warn', tag + `${props.length} models — that many can be slow on phones.`);
  if (game.template === '3d') return; const said = new Set();
  for (const [k, q] of props) if (q.solid) for (const [dx, dy] of E.propCells(q, game.template === 'topdown') || []) {
    const x = k % lv.w + dx, y = Math.floor(k / lv.w) + dy, ch = x >= 0 && y >= 0 && x < lv.w && y < lv.h ? lv.tiles[y * lv.w + x] : ''; if (!ch || !'GCKH$XTP'.includes(ch) || said.has(ch + k)) continue; said.add(ch + k);
    add(ch === 'G' ? 'bad' : 'warn', tag + `the solid ${nameOf(q).toLowerCase()} covers ${ch === 'P' ? 'the player start' : 'a ' + E.TILES[ch][0].toLowerCase()}. Move it, or turn Solid off.`);
  }
}
let modelsT = 0; if (L3) L3.onready(() => { if (!modelsT) modelsT = setTimeout(() => { modelsT = 0; modelsVer++; if (game && !$('v-create').hidden && $('play').hidden) drawEditor(); }, 90); });

/* ---------------- v3: check my game ---------------- */
function checkGame() {
  const out = [], s = game.settings, add = (lvl, txt) => out.push([lvl, txt]);
  game.levels.forEach((lv, i) => {
    const n = ch => lv.tiles.split(ch).length - 1, tag = `Level ${i + 1}: `;
    if (s.win === 'goal' && !n('G') && game.template !== '3d') add('bad', tag + 'there is no 🚩 goal flag, so it can’t be finished.');
    if (s.win === 'goal' && game.template === '3d' && !n('G')) add('bad', tag + 'no goal flag.');
    if (s.win === 'coins' && !n('C') && !n('?')) add('bad', tag + 'you win by collecting coins, but there are none.');
    if (s.win === 'enemies' && !['E', 'F', 'Z', 'e', 'Y', 'Q', '%', 'ï', 'Ç', 'Ø', 'Ü', 'Ö', 'ð'].some(c => n(c))) add('bad', tag + 'you win by beating enemies, but there are none.');
    if (n('D') > n('K')) add('warn', tag + `${n('D')} locked doors but only ${n('K')} keys.`);
    if (n('T') === 1) add('warn', tag + 'only one teleporter — they need a partner.');
    if (n(']') === 1) add('warn', tag + 'only one warp pipe — it needs a partner.');
    if (n('!') === 0 && (n('U') || n('R'))) add('warn', tag + 'red/blue blocks but no switch to swap them.');
    if (n('ð') && !(lv.dark != null ? +lv.dark : +s.dark)) add('warn', tag + 'shadows are scarier with Lighting set to Dark.');
    const P = lv.tiles.indexOf('P'), px = P % lv.w, py = Math.floor(P / lv.w);
    if (game.template === 'platformer' && P >= 0) { let ok = false; for (let y = py + 1; y < lv.h; y++) { const c = lv.tiles[y * lv.w + px]; if (E.SOLID.has(c) || '-c_h|'.includes(c)) { ok = true; break; } if (c === 'L' || c === 'S') break; } if (!ok) add('warn', tag + 'the player starts above a pit — they’ll fall straight away.'); }
    for (const [k, v] of Object.entries(lv.signs || {})) if (!String(v).trim()) add('warn', tag + 'a sign or character has no text.');
    checkProps(lv, tag, add);
    if (lv.w * lv.h > 4000 && game.template === '3d') add('warn', tag + 'very big for 3D — it may run slowly on phones.');
  });
  if (!game.title || game.title === 'My game') add('warn', 'Give your game a name.');
  if (game.levels.length === 1) add('ok', 'Tip: games with 3+ levels get more plays.');
  if (!+s.music && s.music !== 'custom') add('ok', 'Tip: add music under Settings → Mood.');
  const bad = out.filter(o => o[0] === 'bad').length;
  dialog(`<h2>${bad ? '⚠️ ' + bad + ' problem' + (bad > 1 ? 's' : '') : '✅ Looks good!'}</h2><ul class="chk">${out.length ? out.map(([l, t]) => `<li class="${l}">${l === 'bad' ? '❌' : l === 'warn' ? '⚠️' : '💡'} ${esc(t)}</li>`).join('') : '<li class="ok">No problems found. Ship it! 🚀</li>'}</ul><div class="row"><span class="sp"></span><button id="ckX" class="pri">OK</button></div>`);
  $('ckX').onclick = closeDialog;
}
$('checkBtn').onclick = checkGame;

/* ---------------- v3: text dialog + song maker ---------------- */
function textDialog(title, help, val, done) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(help)}</p><textarea class="story" id="tdT" maxlength="600">${esc(val)}</textarea><div class="row"><button id="tdClr">Remove</button><span class="sp"></span><button id="tdX">Cancel</button><button id="tdOk" class="pri">Save</button></div>`);
  $('tdT').focus(); $('tdX').onclick = closeDialog; $('tdClr').onclick = () => { closeDialog(); done(''); };
  $('tdOk').onclick = () => { const v = $('tdT').value.trim().slice(0, 600); closeDialog(); done(v); };
}
function songMaker() {
  const MM = window.MakerMusic; let m = MM.clean(game.music) || MM.blank();
  const LEAD = 10, BASS = 7, DR = [['Hi-hat', 4], ['Snare', 2], ['Kick', 1]], names = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const render = () => {
    const cell = (cls, on, i, data) => `<button class="c ${cls} ${on ? 'on' : ''} ${i % 4 === 0 ? 'beat' : ''}" ${data} data-i="${i}"></button>`;
    let rows = '<div class="mm-sec">🎵 Melody</div><div class="mm-grid">';
    for (let r = LEAD - 1; r >= 0; r--) { rows += `<span class="lab">${r >= 7 ? 'high ' + (r - 6) : 'note ' + (r + 1)}</span>`; for (let i = 0; i < 16; i++) rows += cell('', m.lead[i] === r, i, `data-l="${r}"`); }
    rows += '</div><div class="mm-sec">🎸 Bass</div><div class="mm-grid">';
    for (let r = BASS - 1; r >= 0; r--) { rows += `<span class="lab">bass ${r + 1}</span>`; for (let i = 0; i < 16; i++) rows += cell('b', m.bass[i] === r, i, `data-b="${r}"`); }
    rows += '</div><div class="mm-sec">🥁 Drums</div><div class="mm-grid">';
    for (const [n, bit] of DR) { rows += `<span class="lab">${n}</span>`; for (let i = 0; i < 16; i++) rows += cell('d', m.drums[i] & bit, i, `data-d="${bit}"`); }
    rows += '</div>';
    dialog(`<h2>🎹 Song maker</h2>
      <div class="row"><input id="mmN" value="${esc(m.name)}" maxlength="40" style="width:150px"> Speed <input id="mmBpm" type="range" min="60" max="190" value="${m.bpm}" style="width:110px"> <b id="mmBv">${m.bpm}</b>
      <select id="mmSc">${Object.keys(MM.SCALES).map(k => `<option value="${k}" ${m.scale === k ? 'selected' : ''}>${MM.SCALE_NAMES[k]}</option>`).join('')}</select>
      <select id="mmW">${[['square', 'Retro'], ['triangle', 'Soft'], ['sine', 'Smooth'], ['sawtooth', 'Buzzy']].map(([v, n]) => `<option value="${v}" ${m.wave === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row">Start from: ${MM.PRESETS.map((p, i) => `<button data-pre="${i}">${p.name}</button>`).join('')}<button data-pre="x">Empty</button></div>
      ${rows}
      <div class="row"><button id="mmPlay">${MM.playing ? '⏹ Stop' : '▶ Play'}</button><span class="sp"></span><button id="mmX">Cancel</button><button id="mmOk" class="pri">Use this song</button></div>`);
    const live = () => { if (MM.playing) MM.play(Object.assign({}, m, { onStep: hi })); };
    const hi = i => { document.querySelectorAll('.mm-grid .c').forEach(c => c.classList.toggle('now', +c.dataset.i === i)); };
    $('dlgCard').onclick = e => {
      const b = e.target.closest('.mm-grid .c'); if (b) { const i = +b.dataset.i; if (b.dataset.l != null) m.lead[i] = m.lead[i] === +b.dataset.l ? -1 : +b.dataset.l; else if (b.dataset.b != null) m.bass[i] = m.bass[i] === +b.dataset.b ? -1 : +b.dataset.b; else m.drums[i] ^= +b.dataset.d; delete m.leadB; render(); live(); return; }
      const pr = e.target.closest('[data-pre]'); if (pr) { m = pr.dataset.pre === 'x' ? MM.blank() : MM.clean(MM.PRESETS[+pr.dataset.pre]); m.name = 'My song'; render(); live(); return; }
    };
    $('mmBpm').oninput = e => { m.bpm = +e.target.value; $('mmBv').textContent = m.bpm; live(); };
    $('mmSc').onchange = e => { m.scale = e.target.value; live(); }; $('mmW').onchange = e => { m.wave = e.target.value; live(); }; $('mmN').oninput = e => { m.name = e.target.value; };
    $('mmPlay').onclick = () => { if (MM.playing) MM.stop(); else MM.play(Object.assign({}, m, { onStep: hi })); render(); };
    $('mmX').onclick = () => { MM.stop(); $('dlgCard').onclick = null; closeDialog(); renderSettings(); };
    $('mmOk').onclick = () => { MM.stop(); game.music = MM.clean(m); game.settings.music = 'custom'; persist(); $('dlgCard').onclick = null; closeDialog(); renderSettings(); toast('🎵 Song saved to your game'); };
  };
  render();
}

/* ---------------- settings panel ---------------- */
function renderSettings() {
  const s = game.settings, plat = game.template === 'platformer' || game.template === '3d';
  const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(s[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  $('settings').innerHTML = `
    <h4>Game type</h4>${`<div class="seg" data-key="template">${[['platformer', '🏃 Side view'], ['topdown', '🗺️ Top-down'], ['3d', '🧊 3D']].map(([v, l]) => `<button data-v="${v}" class="${game.template === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
    <h4>How to win a level</h4>${seg('win', [['goal', '🚩 Reach flag'], ['coins', '🪙 All coins'], ['enemies', '👾 Beat enemies'], ['survive', '⏳ Survive']])}
    ${s.win === 'survive' ? '<p class="note" style="font-size:12px;opacity:.7;margin:4px 0">Stay alive until the timer runs out (Timer below; Off = 60 s).</p>' : ''}
    <h4>Player</h4>
    <div class="f"><label>Speed</label>${seg('speed', [[1, 'Slow'], [2, 'Normal'], [3, 'Fast']])}</div>
    ${plat ? `<div class="f"><label>Jump</label>${seg('jump', [[1, 'Low'], [2, 'Normal'], [3, 'High']])}</div>
    <div class="f"><label>Gravity</label>${seg('gravity', [[.55, 'Moon'], [1, 'Normal'], [1.5, 'Heavy']])}</div>
    <div class="f"><label for="sDJ">Double jump</label><input type="checkbox" id="sDJ" data-bool="doubleJump" ${s.doubleJump ? 'checked' : ''}></div>
    <div class="f"><label for="sSt">Jump on enemies to beat them</label><input type="checkbox" id="sSt" data-bool="stomp" ${s.stomp ? 'checked' : ''}></div>` : ''}
    <div class="f"><label for="sSh">Can shoot (Space / ✦)</label><input type="checkbox" id="sSh" data-bool="shoot" ${s.shoot ? 'checked' : ''}></div>
    <h4>Challenge</h4>
    <div class="f"><label>Lives</label>${seg('lives', [[1, '1'], [3, '3'], [5, '5'], [0, '∞']])}</div>
    <div class="f"><label>Timer</label>${seg('timer', [[0, 'Off'], [30, '30s'], [60, '60s'], [120, '2m']])}</div>
    <div class="f"><label>Enemy speed</label>${seg('enemySpeed', [[1, 'Slow'], [2, 'Normal'], [3, 'Fast']])}</div>
    <h4>Mood</h4>
    <div class="f"><label>Lighting</label>${seg('dark', [[0, '☀️ Day'], [1, '🌆 Dusk'], [2, '🌙 Dark'], [3, '⚫ Pitch black']])}</div>
    <div class="f"><label for="sWeather">Weather</label><select id="sWeather">${[['', 'Clear'], ['rain', '🌧 Rain'], ['snow', '❄️ Snow'], ['leaves', '🍂 Falling leaves'], ['embers', '🔥 Embers'], ['fog', '🌫 Fog']].map(([v, l]) => `<option value="${v}" ${(s.weather || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="f"><label for="sMusic">Music</label><select id="sMusic"><option value="0">🔇 None</option>${window.MakerMusic.PRESETS.map((p, i) => `<option value="${i + 1}" ${String(s.music) === String(i + 1) ? 'selected' : ''}>🎵 ${p.name}</option>`).join('')}<option value="custom" ${s.music === 'custom' ? 'selected' : ''}>🎹 My song${game.music ? ': ' + esc(game.music.name) : ''}</option></select></div>
    <div class="seg"><button id="musicEd">🎹 Song maker</button><button id="musicTry">${window.MakerMusic.playing ? '⏹ Stop' : '▶ Listen'}</button></div>
    <h4>Story</h4><div class="seg"><button id="endTxt">🏁 Ending text${s.ending ? ' ✓' : ''}</button><button id="lvStory">📖 Level ${li + 1} story${(L().story ? ' ✓' : '')}</button></div>
    <h4>Background</h4><select id="sTheme">${E.THEMES.map((t, i) => `<option value="${i}" ${+s.theme === i ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
    <h4>File</h4><div class="seg"><button id="exportBtn">⬇ Export</button><button id="newFromHere">＋ New game</button></div>`;
}
$('settings').addEventListener('click', e => {
  const b = e.target.closest('.seg[data-key] button'); if (!b) {
    if (e.target.id === 'exportBtn') exportGame(); if (e.target.id === 'newFromHere') newGameDialog();
    if (e.target.id === 'musicEd') songMaker();
    if (e.target.id === 'musicTry') { if (window.MakerMusic.playing) window.MakerMusic.stop(); else { const sp = window.MakerMusic.specFor(game); if (sp) window.MakerMusic.play(sp); else toast('Pick a song first.'); } renderSettings(); }
    if (e.target.id === 'endTxt') textDialog('Ending text', 'Shown when someone beats your game.', game.settings.ending || '', v => { game.settings.ending = v; persist(); renderSettings(); });
    if (e.target.id === 'lvStory') textDialog(`Level ${li + 1} story`, 'Shown before this level starts — set the scene, give a hint, tell your story.', L().story || '', v => { L().story = v; persist(); renderSettings(); });
    return;
  }
  const key = b.parentElement.dataset.key, v = b.dataset.v;
  if (key === 'template') { if (game.template === v) return; if (!confirm('Switch the game type? Your levels stay, but they play differently.')) return; game.template = v; if (v === 'topdown') game.settings.stomp = false; renderPalette(); setTimeout(view3dSync, 0); }
  else game.settings[key] = isNaN(+v) ? v : +v;
  persist(); renderSettings(); drawEditor();
});
$('settings').addEventListener('change', e => {
  if (e.target.dataset.bool) game.settings[e.target.dataset.bool] = e.target.checked;
  if (e.target.id === 'sTheme') { game.settings.theme = +e.target.value; drawEditor(); }
  if (e.target.id === 'sWeather') game.settings.weather = e.target.value;
  if (e.target.id === 'sMusic') { const v = e.target.value; game.settings.music = v === 'custom' ? 'custom' : +v; if (v === 'custom' && !game.music) { songMaker(); } window.MakerMusic.stop(); const sp = window.MakerMusic.specFor(game); if (sp) window.MakerMusic.play(sp); setTimeout(renderSettings, 0); }
  persist();
});

/* ---------------- sprite painter ---------------- */
const EMOJI = '🙂😎🤖👽👻🐱🐶🐸🐵🦊🐼🐧🐤🦖🐙🦀🐝🐞🧙🥷🦸🧟👾💀🔥⭐🌟💎🪙🍎🍕🍩🎁🔑🗝️🚪🏁🚩❤️💖⚡💣🧱🪨🌳🌵🍄🌊☁️🌈🚀🛸⚽🏀🎈'.match(/\p{Extended_Pictographic}️?/gu);
function spriteEditor(ch) {
  const cur = game.sprites[ch] || {};
  const lib = Lib && cur.lib && L3.items.has(cur.lib), pickModel = () => { closeDialog(); openStudio('library', { block: ch }); };
  let px = (cur.px || '0'.repeat(64)).split(''), col = 1, mode = lib ? 'model' : cur.emoji ? 'emoji' : 'pixel', emoji = cur.emoji || '';
  if (!cur.px && !cur.emoji) { // start from the default look, sampled down to 8×8 with the nearest palette colour
    const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); E.drawTile(g, ch, 0, 0, 8, {}, 0);
    const d = g.getImageData(0, 0, 8, 8).data;
    px = Array.from({ length: 64 }, (_, i) => { if (d[i * 4 + 3] < 100) return '0'; let best = 1, bd = 1e9; for (let k = 1; k < 16; k++) { const h = E.PAL[k], r = parseInt(h.slice(1, 3), 16), gg = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16), dd = (r - d[i * 4]) ** 2 + (gg - d[i * 4 + 1]) ** 2 + (b - d[i * 4 + 2]) ** 2; if (dd < bd) { bd = dd; best = k; } } return best.toString(16); });
  }
  dialog(`<h2>🎨 ${esc(E.TILES[ch][0])}</h2><p>Draw your own pixel art, pick an emoji or choose a 3D model. It changes this block everywhere in your game.</p>
    <div class="row"><button id="mPx" class="${mode === 'pixel' ? 'on' : ''}">Pixel art</button><button id="mEm" class="${mode === 'emoji' ? 'on' : ''}">Emoji</button>${Lib ? '<button id="m3D">🌳 3D model</button>' : ''}</div>
    <div id="sprBody" style="margin-top:10px"></div>
    <div class="row"><button id="sprReset">Reset to default</button><span class="sp"></span><button id="sprCancel">Cancel</button><button class="pri" id="sprOk">Use it</button></div>`);
  const body = $('sprBody');
  function render() {
    $('mPx').classList.toggle('on', mode === 'pixel'); $('mEm').classList.toggle('on', mode === 'emoji'); if ($('m3D')) $('m3D').classList.toggle('on', mode === 'model');
    if (mode === 'model') {
      body.innerHTML = `<div class="m3-now"><div><b>${esc(nameOf(cur.lib))}</b><button id="m3Go">Change model, colours or size…</button></div></div>`;
      body.firstChild.prepend(modelIcon({ m: cur.lib, ...pick(cur, ['t', 'u', 'ry', 'view']) })); $('m3Go').onclick = pickModel;
    } else if (mode === 'pixel') {
      body.innerHTML = `<div class="spr"><div class="grid8" id="g8">${px.map((v, i) => `<div data-i="${i}" style="background:${E.PAL[parseInt(v, 16)] || 'transparent'}"></div>`).join('')}</div>
        <div><div class="pal">${E.PAL.map((c, i) => `<button data-c="${i}" class="${i === col ? 'on' : ''}" style="background:${c || 'repeating-conic-gradient(#555 0 25%,#333 0 50%) 0/10px 10px'}" title="${i ? c : 'Clear'}"></button>`).join('')}</div>
        <div class="row"><button id="flipH">⇋ Flip</button><button id="clr">Clear</button></div></div></div>`;
      const g8 = $('g8'); let down = false;
      const paint = e => { const el = document.elementFromPoint(e.clientX, e.clientY); const d = el && el.closest('#g8 [data-i]'); if (!d) return; px[+d.dataset.i] = col.toString(16); d.style.background = E.PAL[col] || 'transparent'; };
      g8.onpointerdown = e => { down = true; try { g8.setPointerCapture(e.pointerId); } catch {} paint(e); };
      g8.onpointermove = e => { if (down) paint(e); };
      g8.onpointerup = () => { down = false; };
      body.querySelector('.pal').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { col = +b.dataset.c; render(); } };
      $('flipH').onclick = () => { const n = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) n.push(px[y * 8 + 7 - x]); px = n; render(); };
      $('clr').onclick = () => { px = '0'.repeat(64).split(''); render(); };
    } else {
      body.innerHTML = `<div class="row"><input id="emIn" value="${esc(emoji)}" maxlength="8" style="width:80px;font-size:22px;text-align:center" aria-label="Emoji"><span style="color:var(--dim)">Type or paste any emoji, or pick one:</span></div><div class="emojis">${EMOJI.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>`;
      body.querySelector('.emojis').onclick = e => { const b = e.target.closest('[data-e]'); if (b) { emoji = b.dataset.e; $('emIn').value = emoji; } };
      $('emIn').oninput = () => { emoji = $('emIn').value.trim(); };
    }
  }
  render();
  $('mPx').onclick = () => { mode = 'pixel'; render(); }; $('mEm').onclick = () => { mode = 'emoji'; render(); };
  if ($('m3D')) $('m3D').onclick = () => { if (!lib) return pickModel(); mode = 'model'; render(); };
  $('sprCancel').onclick = closeDialog;
  $('sprReset').onclick = () => { delete game.sprites[ch]; closeDialog(); persist(); renderPalette(); drawEditor(); };
  $('sprOk').onclick = () => {
    if (mode === 'pixel') { if (px.every(v => v === '0')) delete game.sprites[ch]; else { game.sprites[ch] = { px: px.join('') }; kit && kit.unlock('artist'); } }
    else if (mode === 'emoji' && emoji) game.sprites[ch] = { emoji: [...emoji].slice(0, 4).join('') };
    closeDialog(); persist(); renderPalette(); drawEditor();
  };
}

/* ---------------- playing ---------------- */
let runner = null, playCtx = null;
const touchUI = matchMedia('(pointer:coarse)').matches;
function play(gameData, ctx = {}) {
  // ctx: { published:{id,title}, test:true, race:{net,...} }
  $('play').hidden = false; $('endCard').hidden = true;
  const td = gameData.template === 'topdown', d3 = gameData.template === '3d', shoot = !d3 && gameData.settings && gameData.settings.shoot;
  const lay = d3 ? { tcL: [14, 50], tcR: [110, 50], tcU: [62, 100], tcD: [62, 0], tcA: 'r' } : td ? { tcL: [14, 50], tcR: [110, 50], tcU: [62, 100], tcD: [62, 0], tcB: shoot && 'r' } : { tcL: [14, 24], tcR: [92, 24], tcA: 'r', tcB: shoot && 'r2' };
  for (const id of ['tcL', 'tcR', 'tcU', 'tcD', 'tcA', 'tcB']) {
    const el = $(id), v = lay[id]; el.style.display = touchUI && v ? 'flex' : 'none';
    if (Array.isArray(v)) { el.style.left = v[0] + 'px'; el.style.bottom = (v[1] + 14) + 'px'; el.style.right = 'auto'; }
    else if (v === 'r') { el.style.right = '16px'; el.style.bottom = '30px'; el.style.left = 'auto'; }
    else if (v === 'r2') { el.style.right = '110px'; el.style.bottom = '24px'; el.style.left = 'auto'; }
  }
  playCtx = ctx;
  if (runner) runner.stop();
  if (v3) { v3.stop(); v3 = null; }
  $('pc').style.display = d3 ? 'none' : ''; $('viewPlay').style.display = d3 ? '' : 'none';
  runner = (d3 ? (o => E3.run($('play'), gameData, o)) : (o => E.run($('pc'), gameData, o)))({
    sfx, countdown: ctx.race ? 3 : 0, startLevel: ctx.startLevel || 0,
    onScriptError: msg => { toast('⚠ ' + msg); console.warn('[game script]', msg); }, onScriptLog: msg => console.log('[game script]', msg),
    hud: (l, r, b) => { $('hLeft').textContent = l; $('hRight').textContent = r; $('banner').textContent = b; },
    sign: txt => { $('sign').hidden = !txt; if (txt) $('sign').textContent = txt; },
    onWin: st => finished(true, st), onLose: st => finished(false, st),
    onPos: ctx.race ? p => ctx.race.pos(p) : null, nogl: !!window.__makerNoGL,
    ghosts: ctx.race ? () => ctx.race.ghosts() : null,
  });
  if (ctx.test) kit && kit.unlock('first');
  try { window.MakerMusic.stop(); const sp = window.MakerMusic.specFor(gameData); if (sp && !(ctx.race && ctx.race.mute)) window.MakerMusic.play(Object.assign({}, sp, { vol: 0.16 })); } catch {}
  if (ctx.published && serverOk) api('play/' + ctx.published.id, { method: 'POST', body: '{}' }).catch(() => {});
}
function stopPlay() { setTimeout(() => { try { renderPalette(); drawEditor(); } catch {} }, 80); try { window.MakerMusic.stop(); } catch {} if (runner) runner.stop(); runner = null; $('play').hidden = true; setTimeout(view3dSync, 50); if (playCtx && playCtx.race) playCtx.race.leave(); playCtx = null; }
$('exitPlay').onclick = stopPlay;
async function finished(won, st) {
  const ctx = playCtx || {};
  $('endCard').hidden = false;
  $('eTitle').textContent = won ? '🎉 You beat it!' : '💀 Game over';
  $('eInfo').textContent = won ? `Time ${(st.ms / 1000).toFixed(2)}s · ${st.coins} coins · ${st.deaths} hit${st.deaths === 1 ? '' : 's'}` : `You ran out of lives on level ${st.level + 1}.`;
  $('eBoard').innerHTML = '';
  if (won && runnerData && runnerData.settings && runnerData.settings.ending) { const p = document.createElement('p'); p.className = 'ending'; p.style.cssText = 'font:16px/1.6 Georgia,serif;opacity:.9;max-width:420px;margin:8px auto'; p.textContent = runnerData.settings.ending; $('eBoard').appendChild(p); }
  if (!won) try { window.MakerMusic.stop(); } catch {}
  const btns = [];
  if (!won) btns.push(['Try again', () => { $('endCard').hidden = true; runner.restartLevel(); }]);
  btns.push(['Play again', () => play(runnerData, ctx)]);
  btns.push([ctx.test ? 'Back to editor' : 'Close', stopPlay]);
  $('eBtns').innerHTML = ''; for (const [t, f] of btns) { const b = document.createElement('button'); b.textContent = t; b.onclick = f; $('eBtns').appendChild(b); }
  if (won) sfx('win');
  if (won && ctx.published && !ctx.mine) kit && kit.unlock('clear');
  if (ctx.race && !ctx.race.together) { ctx.race.finish(won ? st.ms : null); if (won) kit && kit.unlock('race'); }
  if (won && ctx.published && serverOk) {
    if (!me) { $('eBoard').innerHTML = `<p>Sign in to put your time on the leaderboard.</p>`; const b = document.createElement('button'); b.textContent = 'Sign in & submit'; b.onclick = async () => { if (await signIn()) submit(); }; $('eBoard').appendChild(b); }
    else submit();
    async function submit() {
      try { const r = await api('score/' + ctx.published.id, { method: 'POST', body: JSON.stringify({ ms: st.ms, coins: st.coins }) }); $('eBoard').innerHTML = (r.best ? `<p>🏆 New personal best — you're #${r.rank}!</p>` : `<p>Your best is still faster. Rank #${r.rank}.</p>`) + board(r.scores); }
      catch (e) { $('eBoard').textContent = e.message; }
    }
  }
}
let runnerData = null;
const board = scores => scores && scores.length ? `<table class="lb">${scores.map((s, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(s.name)}</td><td>${(s.ms / 1000).toFixed(2)}s</td></tr>`).join('')}</table>` : '<p>No times yet — be the first!</p>';
function startPlay(data, ctx) { runnerData = data; play(data, ctx); }
$('testBtn').onclick = () => { game.title = $('title').value || game.title; startPlay(JSON.parse(JSON.stringify(game)), { test: true, startLevel: li }); };
// keyboard + touch → runner input
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'b', KeyX: 'b', KeyJ: 'b', KeyZ: 'a', KeyK: 'a' };
addEventListener('keydown', e => {
  if ($('play').hidden || !runner) return;
  if (e.code === 'Escape') { stopPlay(); return; }
  const top = runnerData && (runnerData.template === 'topdown' || runnerData.template === '3d');
  let k = KEYMAP[e.code]; if (!k) return; e.preventDefault();
  if (!top && (k === 'u' || e.code === 'Space') && !(runnerData.settings && runnerData.settings.shoot && e.code === 'Space')) k = 'a';
  if (e.repeat) return;
  runner.input[k] = true; if (k === 'a') runner.input.aPressed = true; if (k === 'b') runner.input.bPressed = true;
});
addEventListener('keyup', e => {
  if (!runner) return; const k = KEYMAP[e.code]; if (!k) return;
  runner.input[k] = false; if (k === 'u' || e.code === 'Space') runner.input.a = false;
});
for (const [id, k] of [['tcL', 'l'], ['tcR', 'r'], ['tcU', 'u'], ['tcD', 'd'], ['tcA', 'a'], ['tcB', 'b']]) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (!runner) return; el.classList.add('dn'); runner.input[k] = true; if (k === 'a') runner.input.aPressed = true; if (k === 'b') runner.input.bPressed = true; if (k === 'a' && runnerData.template === 'topdown') runner.input.u = true; });
  const off = e => { e.preventDefault(); el.classList.remove('dn'); if (!runner) return; runner.input[k] = false; if (k === 'a' && runnerData.template === 'topdown') runner.input.u = false; };
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}

/* ---------------- publish ---------------- */
function thumbnail(data) {
  const lv = data.levels[0], c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d');
  E.drawBackground(g, data.settings.theme, 320, 180, 0, 0);
  const s = Math.max(8, Math.floor(180 / lv.h)), p = lv.tiles.indexOf('P'), px = p % lv.w, x0 = Math.max(0, Math.min(lv.w - Math.ceil(320 / s), px - 4));
  E.drawLevel(g, data, lv, s, -x0 * s, 180 - lv.h * s, 320);
  return c.toDataURL('image/jpeg', .7);
}
$('pubBtn').onclick = async () => {
  if (!serverOk) { await refreshMe(); if (!serverOk) return toast('Publishing needs the SanjivramOS server.'); }
  if (!me && !(await signIn())) return;
  const drafts = loadDrafts(), d = drafts[draftId] || {};
  game.title = $('title').value.trim() || game.title || 'Untitled game';
  dialog(`<h2>🌐 Publish “${esc(game.title)}”</h2><p>Everyone on this SanjivramOS server can find it in “Play games”, play it, like it, remix it and race it online.${d.pubId ? ' This updates your published version.' : ''}</p>
    <div class="row"><input id="pubTitle" value="${esc(game.title)}" maxlength="60" style="flex:1" aria-label="Title"></div>
    <div class="row"><textarea id="pubDesc" rows="3" maxlength="300" style="flex:1" placeholder="Describe your game (optional)">${esc(d.desc || '')}</textarea></div>
    <div class="err" id="pubErr"></div>
    <div class="row"><span class="sp"></span><button id="pubCancel">Cancel</button><button class="pub" id="pubGo">${d.pubId ? 'Update' : 'Publish'}</button></div>`);
  $('pubCancel').onclick = closeDialog;
  $('pubGo').onclick = async () => {
    game.title = $('pubTitle').value.trim() || game.title; $('title').value = game.title;
    $('pubGo').disabled = true;
    try {
      await E.prepare(game, 8000, thumbBlock(game));   // the pictures of its 3D models, for the thumbnail
      const r = await api('publish', { method: 'POST', body: JSON.stringify({ id: d.pubId, title: game.title, desc: $('pubDesc').value, data: game, thumb: thumbnail(game), remixOf: d.remixOf }) });
      const all = loadDrafts(); all[draftId] = { ...(all[draftId] || {}), data: game, pubId: r.id, desc: $('pubDesc').value, updated: Date.now() }; saveDrafts(all);
      kit && kit.unlock('publish'); sfx('win');
      dialog(`<h2>🎉 It's live!</h2><p>Anyone on this server can play it now. Share the link:</p><div class="row"><input readonly id="shareLink" value="${esc(location.origin + location.pathname + '?play=' + r.id)}" style="flex:1"><button id="copyL">Copy</button></div><div class="row"><span class="sp"></span><button class="pri" id="okL">Done</button></div>`);
      $('copyL').onclick = () => { $('shareLink').select(); (navigator.clipboard ? navigator.clipboard.writeText($('shareLink').value) : Promise.reject()).then(() => toast('Link copied'), () => document.execCommand('copy')); };
      $('okL').onclick = closeDialog;
    } catch (e) { $('pubErr').textContent = e.message; $('pubGo').disabled = false; if (e.status === 401) { me = null; refreshMe(); } }
  };
};

/* ---------------- gallery ---------------- */
let galleryT = null;
async function loadGallery() {
  const box = $('gallery');
  box.innerHTML = '<div class="empty">Loading…</div>';
  try {
    const r = await api(`list?sort=${$('sort').value}&q=${encodeURIComponent($('q').value.trim())}`);
    box.innerHTML = r.games.length ? r.games.map(card).join('') : `<div class="empty">No games yet. Make one in 🛠 Create and press 🌐 Publish!</div>`;
  } catch (e) { box.innerHTML = `<div class="empty">${esc(serverOk ? e.message : 'Sharing needs the SanjivramOS server.')}</div>`; }
}
const card = g => `<button class="gcard" data-gid="${g.id}"><div class="th" style="${g.thumb ? `background-image:url(${g.thumb})` : ''}">${g.thumb ? '' : '🎮'}</div><div class="meta"><b>${esc(g.title)}</b><small>by ${esc(g.author)}${g.mine ? ' (you)' : ''}</small><small>❤️ ${g.likes} · ▶ ${g.plays} · ${g.levels} level${g.levels === 1 ? '' : 's'} · ${g.template === '3d' ? '3D' : g.template === 'topdown' ? 'Top-down' : 'Side view'}</small></div></button>`;
$('q').oninput = () => { clearTimeout(galleryT); galleryT = setTimeout(loadGallery, 300); };
$('sort').onchange = loadGallery; $('refresh').onclick = loadGallery;
document.addEventListener('click', e => { const c = e.target.closest('[data-gid]'); if (c) openGame(c.dataset.gid); });
async function openGame(id) {
  let r; try { r = await api('game/' + id); } catch (e) { return toast(e.message); }
  const g = r.game;
  dialog(`<div class="detail-th" style="${g.thumb ? `background-image:url(${g.thumb})` : ''}"></div><h2>${esc(g.title)}</h2><p>by ${esc(g.author)} · ${g.levels} level${g.levels === 1 ? '' : 's'} · ▶ ${g.plays} plays${g.remixOf ? ' · remix' : ''}</p>${g.desc ? `<p style="color:var(--txt)">${esc(g.desc)}</p>` : ''}
    <div class="row"><button class="pri" id="gPlay">▶ Play</button><button id="gRace">🏁 Race friends online</button><button id="gLike">${g.liked ? '❤️' : '🤍'} ${g.likes}</button><button id="gRemix">🔁 Remix</button><button id="gShare">🔗 Link</button></div>
    ${g.mine || (me && me.admin) ? `<div class="row">${g.mine ? '<button id="gEdit">✏️ Edit</button>' : ''}<button id="gDel" class="warn">🗑 Delete</button></div>` : ''}
    <h4 style="margin:14px 0 2px">🏆 Fastest times</h4>${board(r.scores)}
    <div class="row"><span class="sp"></span><button id="gX">Close</button></div>`);
  $('gX').onclick = closeDialog;
  $('gPlay').onclick = () => { closeDialog(); startPlay(g.data, { published: { id: g.id, title: g.title }, mine: g.mine }); };
  $('gRace').onclick = () => { closeDialog(); hostRace(g); };
  $('gLike').onclick = async () => { if (!me && !(await signIn())) return; try { const x = await api('like/' + g.id, { method: 'POST', body: '{}' }); g.liked = x.liked; g.likes = x.likes; $('gLike').textContent = `${x.liked ? '❤️' : '🤍'} ${x.likes}`; } catch (e) { toast(e.message); } };
  $('gRemix').onclick = () => { const d = loadDrafts(); draftId = uid(); game = JSON.parse(JSON.stringify(g.data)); game.title = (g.title + ' (remix)').slice(0, 60); d[draftId] = { data: game, updated: Date.now(), remixOf: g.id }; saveDrafts(d); li = 0; closeDialog(); renderEditor(); show('create'); toast('Remix copied to your drafts'); };
  $('gShare').onclick = () => { const link = location.origin + location.pathname + '?play=' + g.id; (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('Link copied'), () => prompt('Share this link', link)); };
  if ($('gEdit')) $('gEdit').onclick = () => { const d = loadDrafts(); let id = Object.keys(d).find(k => d[k].pubId === g.id); if (!id) { id = uid(); d[id] = { data: g.data, pubId: g.id, desc: g.desc, updated: Date.now() }; saveDrafts(d); } closeDialog(); openDraft(id); };
  if ($('gDel')) $('gDel').onclick = async () => { if (!confirm('Delete this game for everyone?')) return; try { await api('game/' + g.id, { method: 'DELETE' }); closeDialog(); loadGallery(); renderMine(); toast('Deleted'); } catch (e) { toast(e.message); } };
}

/* ---------------- my games ---------------- */
async function renderMine() {
  const d = loadDrafts(), ids = Object.keys(d).sort((a, b) => (d[b].updated || 0) - (d[a].updated || 0));
  $('drafts').innerHTML = ids.length ? ids.map(id => { const x = d[id]; return `<div class="gcard"><div class="th" style="background-image:url(${thumbCache(id, x.data)})"></div><div class="meta"><b>${esc(x.data.title || 'Untitled')}</b><small>${x.data.levels.length} level${x.data.levels.length === 1 ? '' : 's'} · ${x.pubId ? '🌐 published' : 'not published'}</small><div class="row" style="margin-top:6px"><button data-open="${id}">✏️ Edit</button><button data-dl="${id}" title="Export file">⬇</button><button data-rm="${id}" title="Delete draft">🗑</button></div></div></div>`; }).join('') : '<div class="empty">No drafts yet.</div>'; thumbModels(d);
  try { const r = await api('list?mine=1'); $('published').innerHTML = r.games.length ? r.games.map(card).join('') : `<div class="empty">${me ? 'You have not published anything yet.' : 'Sign in to see your published games.'}</div>`; }
  catch { $('published').innerHTML = `<div class="empty">Publishing needs the SanjivramOS server.</div>`; }
}
const thumbs = new Map(), thumbBlock = data => Math.max(8, Math.floor(180 / data.levels[0].h));
/** thumbnails of drafts with 3D models are drawn again when the pictures of those models are there */
function thumbModels(d) { for (const id of Object.keys(d)) if (E.modelIds(d[id].data).length) E.prepare(d[id].data, 20000, thumbBlock(d[id].data)).then(() => { const b = document.querySelector(`#drafts [data-open="${CSS.escape(id)}"]`), th = b && b.closest('.gcard').querySelector('.th'); if (th) { thumbs.clear(); th.style.backgroundImage = `url(${thumbnail(d[id].data)})`; } }); }
function thumbCache(id, data) { const k = id + JSON.stringify(data.levels[0]).length; if (!thumbs.has(k)) thumbs.set(k, thumbnail(data)); return thumbs.get(k); }
$('drafts').addEventListener('click', e => {
  const o = e.target.closest('[data-open]'), dl = e.target.closest('[data-dl]'), rm = e.target.closest('[data-rm]');
  if (o) openDraft(o.dataset.open);
  if (dl) { const d = loadDrafts()[dl.dataset.dl]; exportGame(d.data); }
  if (rm && confirm('Delete this draft from this device? (Published copies stay online.)')) { const d = loadDrafts(); delete d[rm.dataset.rm]; saveDrafts(d); if (draftId === rm.dataset.rm) newDraft(); renderMine(); }
});
function exportGame(data = game) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = (data.title || 'game').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-') + '.sjgame.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const data = JSON.parse(await f.text()); if (!Array.isArray(data.levels) || !data.levels.length) throw 0; const d = loadDrafts(), id = uid(); d[id] = { data, updated: Date.now() }; saveDrafts(d); openDraft(id); toast('Imported'); }
  catch { toast('That file is not a Game Maker game.'); }
  e.target.value = '';
};
$('newGame').onclick = newGameDialog;
/* v3 starter templates */
function rowsLevel(rows, talk = [], extra = {}) {
  const w = Math.max(...rows.map(r => r.length)), tiles = rows.map(r => r.padEnd(w, '.')).join(''), signs = {}; let n = 0;
  for (let k = 0; k < tiles.length; k++) if (E.TALK.has(tiles[k]) && talk[n] != null) signs[k] = talk[n++];
  return Object.assign({ w, h: rows.length, tiles, signs }, extra);
}
const TEMPLATES = {
  horror: () => ({ v: 1, title: 'Hollow Lane House', template: 'platformer', sprites: {},
    settings: { ...E.DEFAULT_SETTINGS, theme: 3, dark: 3, music: 2, weather: '', lives: 3, ending: 'You burst out of the cellar door into the morning air. Behind you, the old house sighs and goes quiet. For now.' },
    levels: [
      rowsLevel([
        '################################################',
        '#......................................#.......#',
        '#......................................#.......#',
        '#.....ñ...........x.........ý..ñ.......#.......#',
        '#...=====......=======.......=======...#.......#',
        '#......................................#.......#',
        '#.........ð............................#..ð....#',
        '#......................................#.......#',
        '#....ñ.........K............x..........#...ñ...#',
        '#..=====....========.....========......#.......#',
        '#......................................#.......#',
        '#.P....ï.........C....ï......C...ñ.....D....G..#',
        '################################################'],
        ['A note pinned to the wall: “The key is upstairs. Don’t let the shadows catch you in the dark.”'],
        { story: 'The old house at the end of Hollow Lane. Your torch died at the gate. Find the key, unlock the cellar door — and stay in the candlelight. Shadows hate the light.' }),
      rowsLevel([
        '########################################',
        '#......................................#',
        '#..Ç..........Ç..........Ç.............#',
        '#......................................#',
        '#.........x..........x.........x.......#',
        '#....====....====....====....====......#',
        '#......................................#',
        '#..ñ...........9...........ñ...........#',
        '#..==.......=====.......=====.....G....#',
        '#................................===...#',
        '#.P....ï.....ï.....LLL....ï.....ð......#',
        '########################################'],
        [], { story: 'The cellar goes deeper than the house. Bats hang from the beams. The TNT crate might clear a path… or bring the roof down.', weather: 'embers' }),
    ] }),
  story: () => ({ v: 1, title: 'The Lost Crown', template: 'platformer', sprites: {},
    settings: { ...E.DEFAULT_SETTINGS, theme: 0, music: 1, weather: 'leaves', ending: 'The crown is home. The village throws a festival in your honour, and the wizard finally admits he lost it himself.' },
    levels: [
      rowsLevel([
        '..................................................',
        '..................................................',
        '.........................~..............~.........',
        '...........?..?...................................',
        '.......................C.C.C......................',
        '..........................................z.......',
        '.....................=======.............====.....',
        '..P...n.......E...................E...........k..G',
        '##################################################',
        '##################################################'],
        ['Mira: “The king’s crown is gone! Please — follow the road east and ask the wizard.”', 'Wizard: “Crown? Ah… I may have, um, borrowed it. It rolled into the snowy hills. Off you go!”', 'Knight: “The hills are dangerous. Take the left path, jump on the walkers, and mind the boss.”'],
        { story: 'Chapter 1 — The quiet village of Fernwood wakes up to terrible news: the royal crown has vanished.' }),
      rowsLevel([
        '........................................',
        '........................................',
        '.................ý......................',
        '..............=====.....................',
        '........................................',
        '.......=====..............=====.........',
        '........................................',
        '..P..k.........E.......%...........C..G.',
        '########################################',
        '########################################'],
        ['Knight: “Up ahead! The Snow Beast guards the crown. Jump on its head!”'],
        { story: 'Chapter 2 — The Snowy Hills. Something big is guarding the crown.', weather: 'snow' }),
    ] }),
};
function newGameDialog() {
  dialog(`<h2>New game</h2><p>Pick a starting point — you can change everything later.</p>
    <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">
      <button class="gcard" data-new="platformer:1"><div class="th">🏃</div><div class="meta"><b>Side-view example</b><small>Jump, coins, enemies, 2 levels</small></div></button>
      <button class="gcard" data-new="topdown:1"><div class="th">🗺️</div><div class="meta"><b>Top-down example</b><small>Keys, doors, shooting</small></div></button>
      <button class="gcard" data-new="platformer:0"><div class="th">⬜</div><div class="meta"><b>Blank side view</b><small>Just ground</small></div></button>
      <button class="gcard" data-new="3d:1"><div class="th">🧊</div><div class="meta"><b>3D example</b><small>Jump, keys, lava, a castle</small></div></button>
      <button class="gcard" data-new="claude:1"><div class="th">🤖</div><div class="meta"><b>Ask AI</b><small>Describe it and an AI builds it</small></div></button>
      <button class="gcard" data-new="horror:1"><div class="th">🕯️</div><div class="meta"><b>Horror house</b><small>Pitch dark, candles, zombies, shadows</small></div></button>
      <button class="gcard" data-new="story:1"><div class="th">📖</div><div class="meta"><b>Story quest</b><small>Story cards, villagers, a wizard, music</small></div></button>
      <button class="gcard" data-new="topdown:0"><div class="th">🔲</div><div class="meta"><b>Blank top-down</b><small>Just walls</small></div></button>
    </div><div class="row"><span class="sp"></span><button id="nX">Cancel</button></div>`);
  $('nX').onclick = closeDialog;
  $('dlgCard').querySelectorAll('[data-new]').forEach(b => b.onclick = e => { e.stopPropagation(); const [t, ex] = b.dataset.new.split(':'); closeDialog(); if (t === 'claude') { show('create'); claudeDialog('new'); return; } if (t === 'horror' || t === 'story') { draftId = uid(); game = TEMPLATES[t](); li = 0; undo = []; redo = []; persist(); renderEditor(); show('create'); return; } newDraft(t, ex === '1'); show('create'); });
}

/* ---------------- online races ---------------- */
// Host opens a room for a published game; everyone plays it at the same time and sees the others as ghosts.
async function hostRace(g) { return race({ gid: g.id, title: g.title }); }
$('raceJoin').onclick = () => race(null);
async function race(pick) {
  if (!window.SJNet) return toast('Online races need the SanjivramOS server.');
  let net;
  if (pick && pick.data && JSON.stringify(pick.data).length > 30000) return toast('This game is too big to send — publish it first, then host it from Play games.');
  try { net = await SJNet.lobby({ game: 'maker', gameName: 'Game Maker', max: 8, min: 2, modes: ['Race', 'Together'], settings: pick ? (pick.gid ? { gid: pick.gid, title: pick.title } : { inline: 1, title: pick.title }) : undefined, title: pick ? `Online: ${pick.title}` : 'Game Maker — play online' }); }
  catch { return; }
  const st = net.room.settings || {}, together = /together/i.test(net.room.mode || '');
  let data;
  if (st.gid) { try { data = (await api('game/' + st.gid)).game; } catch (e) { toast(e.message); net.leave(); return; } }
  else if (st.inline) {
    // the host sends the game itself to everyone (works for unpublished drafts)
    if (net.isHost && pick && pick.data) { const gd = pick.data; net.on('m', (d, from) => { if (d && d.need) net.send({ gd }, from); }); data = { id: null, title: pick.title, data: gd }; }
    else data = await new Promise(res => { let n = 0; const h = d => { if (d && d.gd) { clearInterval(t); res({ id: null, title: st.title || 'Game', data: d.gd }); } }; net.on('m', h); const ask = () => { if (n++ > 12) { clearInterval(t); res(null); } else net.send({ need: 1 }); }; const t = setInterval(ask, 1200); ask(); });
    if (!data) { toast('The host didn’t send the game. Try again.'); net.leave(); return; }
  } else { toast('That room has no game picked.'); net.leave(); return; }
  const others = new Map(), results = new Map(), COLS = ['#f472b6', '#38bdf8', '#a3e635', '#fbbf24', '#c084fc', '#2dd4bf', '#fb7185', '#facc15'];
  let lastSend = 0, myDone = null;
  const name = id => { const m = net.room.members.find(x => x.id === id); return m ? m.display : '?'; };
  const look = id => { const m = net.room.members.find(x => x.id === id); return m && m.look || null; };
  const raceCtx = {
    pos(p) {
      const now = performance.now(); if (now - lastSend < 90) return; lastSend = now;
      if (net.isHost) { others.set(net.me.id, { ...p, name: net.me.display }); net.send({ ps: [...others].map(([id, v]) => [id, v.l, v.x, v.y, v.f, v.z, v.d3 ? 1 : 0]) }); }
      else net.send({ p: [p.l, p.x, p.y, p.f, p.z, p.d3 ? 1 : 0] });
    },
    ghosts() { return [...others].filter(([id]) => id !== net.me.id).map(([id, v]) => ({ ...v, name: name(id), look: look(id) })); },
    together,
    finish(ms) { if (together) return; myDone = ms; if (net.isHost) { results.set(net.me.id, ms); shareResults(); } else net.send({ done: ms }); },
    leave() { try { net.leave(); } catch {} },
  };
  const shareResults = () => { net.send({ res: [...results] }); showResults(); };
  function showResults() {
    const rows = [...results].sort((a, b) => (a[1] == null) - (b[1] == null) || a[1] - b[1]);
    $('ghostList').innerHTML = '🏁 ' + rows.map(([id, ms], i) => `${i + 1}. ${esc(name(id))} ${ms == null ? 'DNF' : (ms / 1000).toFixed(2) + 's'}`).join('<br>');
  }
  net.on('m', (d, from) => {
    if (net.isHost && d.p) { const o = others.get(from); others.set(from, { l: d.p[0], x: d.p[1], y: d.p[2], f: d.p[3], z: d.p[4], d3: !!d.p[5], moving: o ? Math.hypot(o.x - d.p[1], (o.z || 0) - (d.p[4] || 0)) > 0.02 : false }); }
    if (!net.isHost && d.ps) for (const [id, l, x, y, f, z, d3] of d.ps) { const o = others.get(id); others.set(id, { l, x, y, f, z, d3: !!d3, moving: o ? Math.hypot(o.x - x, (o.z || 0) - (z || 0)) > 0.02 : false }); }
    if (net.isHost && d.done !== undefined) { results.set(from, d.done); shareResults(); }
    if (!net.isHost && d.res) { results.clear(); for (const [id, ms] of d.res) results.set(id, ms); showResults(); }
  });
  net.on('peer-left', d => { if (d && d.id) others.delete(d.id); });
  startPlay(data.data, { published: { id: data.id, title: data.title }, race: raceCtx });
  $('ghostList').textContent = together ? `🌐 Playing together · ${net.players().length} players` : `Racing ${net.players().length} players`;
}

/* ---------------- Claude: describe a game or a change, Claude builds it ---------------- */
const TILE_LIST = () => Object.entries(E.TILES).map(([c, [n, , h]]) => `${c} = ${n} (${h})`).join('\n');
const CLAUDE_RULES = () => `You design levels for the SanjivramOS Game Maker, a kids' game creation tool. Each level is a grid of single characters:
${TILE_LIST()}

Game types:
- "platformer": side view with gravity. Rows go top to bottom. The bottom 2 rows are mostly ground '#', with gaps of lava 'L' or spikes 'S' to jump over. '.' is air. Jumps must be possible: gaps up to 3 tiles wide, steps up to 2 tiles high. Use '-' ledges, 'J' springs and 'X' checkpoints.
- "topdown": seen from above. Surround the level with walls '#'. '.' is floor. Use keys 'K' with locked doors 'D', enemies 'E'/'F', turrets 'Z', teleporters 'T' (always in pairs).
- "3d": seen from above, played in 3D. '.' is floor you walk on, 'O' is a hole you fall into — surround the whole level with 'O' and use 'O' gaps (1-2 tiles) to jump across. '#' is a 1-high block you can jump onto, '=' is a tall wall, '-' a raised ledge, 'J' a spring, 'F' a moving lift, 'E' a spinning bar, 'Z' a laser fence, 'L' lava, 'K'/'D' keys and doors.

Rules: every level has exactly one 'P' (player start) and, unless the win setting is "coins", one 'G' (goal flag) reachable from P. All rows in a level have exactly the same length. Width 20–60, height 10–20 (platformer height 12–16). Put coins 'C' along the route and a few hearts 'H'. Make it fun, fair and a little surprising. The first level should have a sign 'N' with a short friendly hint.
Make levels lively, not empty: mix block types (r stone, w wood, m metal, a sand, q glass, u gold, c clouds, h ladders, ? mystery blocks, > < conveyors, M/V moving platforms, ! switch with R/U blocks), put decorations (t trees, o bushes, * flowers, p grass, x torches, ~ clouds, 1 2 3 4) on top of the ground, add friendly characters (n villager, z wizard, @ robot, k knight — give each a line in "signs" with their x,y: tips, jokes or story), power-ups ($ + j s b 0) and a mix of enemies (E e Y Q A i f, and a boss % near the end of the last level). Decorations, characters and power-ups stand on the ground, not inside it.
Answer with ONLY JSON — no explanation, no code fences.`;
const NEW_FORMAT = `{"title":"…","template":"platformer|topdown|3d","settings":{"win":"goal|coins","lives":1|3|5|0,"theme":0-7 (0 sunny,1 sunset,2 night,3 cave,4 space,5 candy,6 forest,7 snow),"speed":1|2|3,"jump":1|2|3,"doubleJump":true|false,"shoot":true|false,"timer":0|30|60|120},"levels":[{"rows":["…","…"],"signs":[{"x":0,"y":0,"text":"what a sign or character says"}]}]}`;
/* Other AI providers (OpenRouter, Groq… set up in the OpenRouter AI app). Model values look like "ai:<provider>:<model id>". */
const aiLabel = m => m === 'codex' ? 'ChatGPT' : /^gemini:/.test(m || '') ? 'Gemini' : /^ai:/.test(m || '') ? (m.split(':').slice(2).join(':').split('/').pop().replace(/:free$/, '') || 'AI') : 'Claude';
async function aiModelOptions(pref) {
  let out = '';
  try {
    const pj = await (await fetch(location.origin + '/ai/api/providers', { credentials: 'same-origin' })).json();
    for (const p of (pj.providers || []).filter(p => p.configured)) {
      let ms = []; try { const r = await fetch(location.origin + '/ai/api/models?provider=' + encodeURIComponent(p.id), { credentials: 'same-origin' }); if (r.ok) ms = (await r.json()).models || []; } catch {}
      let fav = ''; try { fav = JSON.parse(localStorage.getItem('air.model.' + p.id) || '""'); } catch {}
      const pick = ms.filter(m => m.free || m.id === fav).slice(0, 16); if (fav && !pick.find(m => m.id === fav) && ms.find(m => m.id === fav)) pick.unshift(ms.find(m => m.id === fav));
      if (!pick.length && ms.length) pick.push(...ms.slice(0, 12));
      if (pick.length) out += `<optgroup label="${p.name.replace(/[<&"]/g, '')}">` + pick.map(m => { const v = `ai:${p.id}:${m.id}`; return `<option value="${v.replace(/"/g, '&quot;')}" ${v === pref ? 'selected' : ''}>${m.name.replace(/[<&]/g, '').replace(/\s*\(free\)\s*$/i, '')}${m.free ? ' · free' : ''}</option>`; }).join('') + '</optgroup>';
    }
  } catch {}
  return out;
}
async function askCodex(prompt, system = '') {
  return new Promise((resolve, reject) => {
    let answer = '', settled = false, failure = '';
    const finish = (err, text) => { if (settled) return; settled = true; try { ws.close(); } catch {} err ? reject(err) : resolve(text); };
    const wsUrl = new URL('/codex', location.origin); wsUrl.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws;
    try { ws = new WebSocket(wsUrl); } catch (e) { reject(e); return; }
    ws.onopen = () => ws.send(JSON.stringify({ type: 'prompt', prompt: `${system}\n\n${prompt}`, cwd: (() => { try { return JSON.parse(localStorage.getItem('webos.codex.cwd') || '"~/games/sj-maker"') || '~/games/sj-maker'; } catch { return '~/games/sj-maker'; } })(), sandbox: 'read-only' }));
    ws.onmessage = e => {
      let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.type === 'error') failure = d.message || 'Codex failed.';
      if (d.type === 'event') {
        const ev = d.event || {};
        if (ev.type === 'item.agent_message.delta') answer += ev.delta || '';
        else if (ev.type === 'item.completed' && ev.item && ev.item.type === 'agent_message' && ev.item.text && !answer) answer = ev.item.text;
        else if (ev.type === 'turn.failed') failure = ev.message || 'Codex failed.';
      }
      if (d.type === 'done') { if (d.code) finish(new Error(d.stderr || failure || `Codex exited with code ${d.code}`)); else if (answer.trim()) finish(null, answer); else finish(new Error(failure || 'Codex returned an empty reply.')); }
    };
    ws.onerror = () => finish(new Error('Could not connect to Codex. Make sure the SanjivramOS server shell is on and Codex CLI is installed on this PC.'));
    ws.onclose = () => { if (!settled) finish(new Error(failure || 'Codex connection closed before it replied.')); };
  });
}
/** Google Gemini through the SanjivramOS server (server/gemini.js, the Antigravity key). Values: "gemini:<model id>" ("gemini:" = best available) */
async function askGemini(prompt, system, model) {
  const r = await fetch(location.origin + '/gemini/api/text', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, system, big: true, model: model.slice(7), timeout: 170000 }) });
  const j = await r.json().catch(() => ({ error: 'Gemini sent back something unexpected.' }));
  if (!r.ok) throw new Error(j.error || 'Gemini isn’t available right now.');
  return String(j.text || '').replace(/^```(?:json)?\s*|\s*```$/g, '');
}
async function askClaude(prompt, system, model) {
  if (model === 'codex') return askCodex(prompt, system);
  if (/^gemini:/.test(model || '')) return askGemini(prompt, system, model);
  if (/^ai:/.test(model || '')) {
    const [, provider, ...rest] = model.split(':');
    const r = await fetch(location.origin + '/ai/api/chat', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider, model: rest.join(':'), system, max_tokens: 12000, messages: [{ role: 'user', content: prompt }] }) });
    const j = await r.json().catch(() => ({ error: 'The AI sent back something unexpected.' }));
    if (!r.ok) throw new Error(j.error || 'That AI isn’t available right now.');
    return String(j.text || '').replace(/<think>[\s\S]*?<\/think>/g, '');
  }
  const r = await fetch(location.origin + '/linux-app/claude-ask', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, system, model }) });
  const j = await r.json().catch(() => ({ error: 'Claude sent back something unexpected.' }));
  if (!r.ok) throw new Error(j.error || 'Claude isn’t available right now.');
  return j.text || '';
}
function parseJson(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('The AI didn’t send a game back. Try describing it differently, or pick a smarter model.'); return JSON.parse(text.slice(a, b + 1)); }
const TILE_OK = new Set(Object.keys(E.TILES));
/** turn Claude's rows into a valid level (fixes sizes, unknown characters, missing start / goal) */
function cleanLevel(lv, template, win) {
  let rows = (Array.isArray(lv.rows) ? lv.rows : []).map(r => String(r)).filter(r => r.length).slice(0, 60);
  if (rows.length < 6) throw new Error('A level came back too small.');
  const fill = template === '3d' ? 'O' : template === 'topdown' ? '#' : '.';
  const w = Math.max(8, Math.min(200, Math.max(...rows.map(r => r.length))));
  rows = rows.map(r => [...r.slice(0, w).padEnd(w, fill)].map(c => TILE_OK.has(c) && (c !== 'O' || template === '3d') ? c : c === ' ' ? '.' : '.').join(''));
  let tiles = rows.join(''); const h = rows.length;
  const firstP = tiles.indexOf('P'); if (firstP < 0) { const spot = tiles.indexOf('.'); tiles = tiles.slice(0, spot) + 'P' + tiles.slice(spot + 1); } else tiles = tiles.slice(0, firstP + 1) + tiles.slice(firstP + 1).replace(/P/g, '.');
  if (win !== 'coins' && !tiles.includes('G')) { const spot = tiles.lastIndexOf('.'); tiles = tiles.slice(0, spot) + 'G' + tiles.slice(spot + 1); }
  const signs = {}; for (const sg of Array.isArray(lv.signs) ? lv.signs : []) { const i = (+sg.y) * w + (+sg.x); if (i >= 0 && i < tiles.length && E.TALK.has(tiles[i]) && sg.text) signs[i] = String(sg.text).slice(0, 200); }
  // signs without text get a friendly default
  [...tiles].forEach((c, i) => { if (E.TALK.has(c) && !signs[i]) signs[i] = c === 'N' ? 'Have fun!' : 'Hello, traveller!'; });
  return { w, h, tiles, signs };
}
function cleanGame(j, forceTemplate) {
  const template = forceTemplate || (['platformer', 'topdown', '3d'].includes(j.template) ? j.template : 'platformer');
  const st = { ...E.DEFAULT_SETTINGS }, js = j.settings || {};
  if (['goal', 'coins'].includes(js.win)) st.win = js.win;
  for (const [k, ok] of [['lives', [0, 1, 3, 5]], ['speed', [1, 2, 3]], ['jump', [1, 2, 3]], ['timer', [0, 30, 60, 120]], ['enemySpeed', [1, 2, 3]]]) if (ok.includes(+js[k])) st[k] = +js[k];
  if (+js.theme >= 0 && +js.theme < E.THEMES.length) st.theme = +js.theme;
  for (const k of ['doubleJump', 'shoot']) if (typeof js[k] === 'boolean') st[k] = js[k];
  if (template !== 'platformer') st.stomp = false;
  const levels = (Array.isArray(j.levels) ? j.levels : []).slice(0, 10).map(lv => cleanLevel(lv, template, st.win));
  if (!levels.length) throw new Error('Claude’s game had no levels.');
  return { v: 1, title: String(j.title || 'Claude’s game').slice(0, 60), template, settings: st, sprites: {}, levels };
}
function levelRows(lv) { const rows = []; for (let y = 0; y < lv.h; y++) rows.push(lv.tiles.slice(y * lv.w, (y + 1) * lv.w)); return rows; }
function claudeDialog(tab = 'new') {
  const pref = (() => { try { return localStorage.getItem('maker.claudeModel') || 'sonnet'; } catch { return 'sonnet'; } })();
  dialog(`<h2>🤖 AI helper — ChatGPT, Claude &amp; more</h2>
    <div class="seg" id="cTabs">${[['new', '✨ Make a new game'], ['edit', '✏️ Change this level'], ['ideas', '💡 Ideas & help']].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
    <textarea id="cAsk" rows="4" maxlength="1500" style="width:100%;margin-top:10px;font:inherit;padding:10px;border-radius:10px;box-sizing:border-box" placeholder=""></textarea>
    <div class="row" id="cNewOpts" style="flex-wrap:wrap;gap:8px;margin-top:6px"><label>Type <select id="cType"><option value="">Claude picks</option><option value="platformer">🏃 Side view</option><option value="topdown">🗺️ Top-down</option><option value="3d">🧊 3D</option></select></label><label>Levels <select id="cLv"><option>1</option><option selected>2</option><option>3</option><option>4</option><option>5</option></select></label></div>
    <div class="row" style="gap:8px;margin-top:6px"><label>AI <select id="cModel"><optgroup label="ChatGPT"><option value="codex" ${pref === 'codex' ? 'selected' : ''}>ChatGPT · Codex on this PC</option></optgroup><optgroup label="Gemini (Google)">${[['gemini:', 'Gemini · best available'], ['gemini:gemini-flash-latest', 'Gemini Flash'], ['gemini:gemini-flash-lite-latest', 'Gemini Flash-Lite · fastest'], ['gemini:gemini-pro-latest', 'Gemini Pro · smartest'], ['gemini:gemini-4-carbon', 'Gemini 4 Carbon']].map(([v, l]) => `<option value="${v}" ${pref === v ? 'selected' : ''}>${l}</option>`).join('')}</optgroup><optgroup label="Claude"><option value="sonnet" ${pref === 'sonnet' ? 'selected' : ''}>Claude · Smart (better levels)</option><option value="haiku" ${pref === 'haiku' ? 'selected' : ''}>Claude · Fast</option></optgroup></select></label></div>
    <div id="cOut" style="white-space:pre-wrap;max-height:40vh;overflow:auto;margin-top:10px;line-height:1.5"></div>
    <div class="row"><span id="cStatus" style="opacity:.8"></span><span class="sp"></span><button id="cX">Close</button><button id="cGo" class="pri">Ask Claude</button></div>`);
  const ask = $('cAsk'), tabs = $('cTabs');
  const PH = { new: 'Describe your game… e.g. "A spooky castle with 3 levels, keys and doors, lots of lava and a secret room full of coins"', edit: 'What should change on this level? e.g. "make it harder with more spikes and a moving lift over a big gap"', ideas: 'Ask anything… e.g. "how can I make my level more fun?" or "give me 5 ideas for a 3D obby"' };
  const setTab = t => { tab = t; tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); ask.placeholder = PH[t]; $('cNewOpts').style.display = t === 'new' ? '' : 'none'; $('cGo').textContent = t === 'ideas' ? `Ask ${aiLabel($('cModel')?.value)}` : t === 'new' ? 'Build it' : 'Change it'; $('cOut').textContent = ''; };
  tabs.onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); };
  setTab(tab); $('cModel').onchange = () => { if (tab === 'ideas') $('cGo').textContent = `Ask ${aiLabel($('cModel').value)}`; }; setTimeout(() => ask.focus(), 50);
  aiModelOptions(pref).then(h => { const sel = $('cModel'); if (sel && h) { sel.insertAdjacentHTML('beforeend', h); if (/^ai:/.test(pref)) sel.value = pref; } });
  $('cX').onclick = closeDialog;
  $('cGo').onclick = async () => {
    const text = ask.value.trim(); if (!text) { ask.focus(); return; }
    const model = $('cModel').value; try { localStorage.setItem('maker.claudeModel', model); } catch {}
    $('cGo').disabled = true; $('cStatus').textContent = `🤖 ${aiLabel(model)} is thinking… (this can take up to a minute)`; $('cOut').textContent = '';
    try {
      if (tab === 'ideas') {
        const ctxt = `The user is making a ${game.template === '3d' ? '3D' : game.template === 'topdown' ? 'top-down' : 'side-view'} game called "${game.title}" with ${game.levels.length} level(s). Current level:\n${levelRows(L()).join('\n')}\n\nTheir question: ${text}`;
        $('cOut').textContent = await askClaude(ctxt, 'You are a friendly game-design helper inside the SanjivramOS Game Maker (a kids\' level editor). Tiles:\n' + TILE_LIST() + '\nAnswer briefly and concretely in plain text (no JSON, no markdown headings).', model);
        $('cStatus').textContent = '';
      } else if (tab === 'new') {
        const t = $('cType').value, n = +$('cLv').value;
        const j = parseJson(await askClaude(`Make a complete game: ${text}\nNumber of levels: ${n}.${t ? ` Game type: "${t}".` : ' Pick the best game type.'}\nReply in exactly this JSON shape:\n${NEW_FORMAT}`, CLAUDE_RULES(), model));
        const g = cleanGame(j, t || null);
        draftId = uid(); game = g; li = 0; undo = []; redo = []; persist(); renderEditor();
        closeDialog(); toast(`🤖 ${aiLabel(model)} built “${g.title}” — ${g.levels.length} level${g.levels.length > 1 ? 's' : ''}. Press ▶ to play it!`); sfx('power');
      } else {
        const cur = L(), rows = levelRows(cur), signs = Object.entries(cur.signs || {}).map(([i, tx]) => ({ x: i % cur.w, y: Math.floor(i / cur.w), text: tx }));
        const j = parseJson(await askClaude(`This is a "${game.template}" level (win: ${game.settings.win}):\n${JSON.stringify({ rows, signs })}\n\nChange it like this: ${text}\nKeep what already works unless asked. Reply in exactly this JSON shape: {"rows":["…"],"signs":[{"x":0,"y":0,"text":"…"}]}`, CLAUDE_RULES(), model));
        const lv = cleanLevel(j, game.template, game.settings.win);
        lv.props = moveProps(cur, lv.w, lv.h, game.template === 'platformer' ? lv.h - cur.h : 0) || undefined;
        snapshot(); game.levels[li] = lv; persist(); renderLevels(); drawEditor();
        closeDialog(); toast('🤖 Level changed — press ↶ to undo if you don’t like it.'); sfx('power');
      }
    } catch (e) { $('cStatus').textContent = '⚠️ ' + e.message; }
    finally { const b = $('cGo'); if (b) b.disabled = false; }
  };
}

$('aiBtn').onclick = () => claudeDialog(game && game.levels.length ? 'edit' : 'new');
$('onlineBtn').onclick = () => { game.title = $('title').value || game.title; race({ data: JSON.parse(JSON.stringify(game)), title: game.title || 'My game' }); };
$('view3dBtn').onclick = () => { v3On = !v3On; try { localStorage.setItem('maker.view3d', v3On ? '1' : '0'); } catch {} view3dSync(); };
$('viewPlay').onclick = () => { if (window.GL3D) { GL3D.view.toggle(); $('viewPlay').textContent = GL3D.view.fp ? '🎥' : '👁'; } };
$('fsPlay').onclick = async () => {
  const el = document.documentElement;
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await el.requestFullscreen(); }
  catch { if (window.parent !== window) window.parent.postMessage({ sjg: 1, type: 'fullscreen' }, location.origin); }
};

/* ---------------- start ---------------- */
$('mute').onclick = () => { const m = kit ? kit.mute() : true; $('mute').textContent = m ? '🔇' : '🔊'; };
if (kit && kit.muted) $('mute').textContent = '🔇';
const q = new URLSearchParams(location.search);
const lastId = (() => { try { return localStorage.getItem('maker.last'); } catch { return null; } })();
if (lastId && loadDrafts()[lastId]) { draftId = lastId; game = loadDrafts()[lastId].data; renderEditor(); } else newDraft('platformer', true);
refreshMe().then(() => {
  if (q.get('play')) api('game/' + q.get('play')).then(r => startPlay(r.game.data, { published: { id: r.game.id, title: r.game.title }, mine: r.game.mine })).catch(e => toast(e.message));
  if (q.get('join')) race(null);
});
if (q.get('view')) show(q.get('view'));

/* ---------------- Code (blocks + JavaScript) and Models studio ---------------- */
let studioEd = null;
const studioAI = prompt => askGemini(prompt, 'You write code and data for Game Maker, a kids-friendly 2D/3D game maker. Follow the requested format exactly.', 'gemini:');
function tilePicker(cb, only) {
  const list = E.TILE_ORDER.filter(ch => ch !== 'P' && (!only || only(ch)) && !(E.NOT_IN[game.template] || new Set()).has(ch));
  dialog(`<h2>Pick a block</h2><div class="tp-grid">${list.map(ch => `<button data-ch="${esc(ch)}" title="${esc((E.TILES[ch] || [ch])[0])}"><span class="tp-ic" data-ic="${esc(ch)}"></span><small>${esc((E.TILES[ch] || [ch])[0])}</small></button>`).join('')}</div><div class="row"><button id="tpCancel">Cancel</button></div>`);
  $('dlgCard').querySelectorAll('[data-ic]').forEach(s => s.replaceWith(tileIcon(s.dataset.ic)));
  $('dlgCard').onclick = e => { const b = e.target.closest('[data-ch]'); if (b) { closeDialog(); cb(b.dataset.ch); } };
  $('tpCancel').onclick = closeDialog;
}
const tileIconHtml = ch => { const im = tileIcon(ch); im.width = im.height = 20; return `${im.outerHTML} ${esc((E.TILES[ch] || [ch])[0])}`; };
function openStudio(tab, ctx) {
  if (!game) return;
  game.scripts = game.scripts || { mode: 'blocks', stacks: [], js: '', vars: ['score'] };
  game.models = game.models || [];
  $('studio').hidden = false; document.body.classList.add('studio-open');
  $('studioTabs').querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === tab));
  if (studioEd && studioEd.destroy) studioEd.destroy(); studioEd = null;
  const body = $('studioBody');
  if (tab === 'code') {
    if (game.template === '3d') { body.innerHTML = '<div class="st-note">🧱 Code works in 2D games (platformer and top-down) for now. Your models work in 3D games too!</div>'; }
    else studioEd = window.MakerScripts.editor(body, game.scripts, { tiles: E.TILE_ORDER.map(ch => [ch, (E.TILES[ch] || [ch])[0]]), tileIcon: tileIconHtml, onChange: () => persist(), pickTile: cb => tilePicker(cb), askAI: studioAI, themes: E.THEMES.map(t => t.name) });
  } else if (tab === 'library') renderLibrary(body, ctx || {});
  else renderModels(body);
}
/** the ready-made models. ctx: { block: the block whose look is chosen } or { change: cell of a placed model } or { q: settings to start with } */
function renderLibrary(body, ctx) {
  if (studioEd && studioEd.destroy) studioEd.destroy(); studioEd = null; body.onclick = null;
  if (!Lib) { body.innerHTML = '<div class="st-note">The ready-made models could not be loaded. Reload the page to try again.</div>'; return; }
  const { block, change } = ctx, look = block && (game.sprites || {})[block], name = block && (E.TILES[block] || [block])[0];
  const give = (ch, q) => {
    game.sprites = game.sprites || {}; game.sprites[ch] = { lib: q.m, ...pick(q, ['t', 'u', 'ry', 's', 'view']), ...(q.a ? { anim: q.a } : {}) };
    persist(); sprChanged(); closeStudio(); toast(`${(E.TILES[ch] || [ch])[0]} now looks like “${nameOf(q)}”`); kit && kit.unlock('artist');
  };
  studioEd = Lib.open(body, {
    kind: game.template, block: block ? name : null, changing: change != null,
    q: change != null ? { ...L().props[change] } : ctx.q || (look && look.lib ? { m: look.lib, ry: look.ry, s: look.s, t: look.t, u: look.u, a: look.anim, view: look.view } : null),
    onPlace(q) {
      if (block) q = { ...Lib.fresh(q.m, game.template), ...pick(q, ['t', 'u', 'a']) };   // a block's size and turn mean something else
      closeStudio(); show('create');
      if (change != null) { snapshot(); L().props[change] = q; mSel = change; afterEdit(); selBar(); return; }
      modelBrush(q);
    },
    onUse: q => give(block, q),
    onBlock(q) { tilePicker(ch => give(ch, pick(q, ['m', 't', 'u', 'a']))); },
  });
}
function renderModels(body, openId) {
  const ms = game.models;
  if (openId) {
    const m = ms.find(x => x.id === openId); if (!m) return renderModels(body);
    body.innerHTML = `<div class="st-bar"><button id="mdBack">← All models</button><span class="sp"></span><button id="mdDel" class="danger">🗑 Delete model</button></div><div id="mdHost"></div>`;
    $('mdBack').onclick = () => renderModels(body);
    $('mdDel').onclick = () => { if (!confirm(`Delete “${m.name}”? Blocks using it go back to their normal look.`)) return; for (const [ch, sp] of Object.entries(game.sprites || {})) if (sp && sp.modelId === m.id) delete game.sprites[ch]; game.models = game.models.filter(x => x !== m); persist(); renderPalette(); drawEditor(); renderModels(body); };
    studioEd = window.MakerModels.editor($('mdHost'), m, {
      onChange(nm) { Object.assign(m, { name: nm.name, s: nm.s, p: nm.p.slice(), d: nm.d }); for (const sp of Object.values(game.sprites || {})) if (sp && sp.modelId === m.id) sp.vox = { s: m.s, p: m.p.slice(), d: m.d }; persist(); sprChanged(); },
      askAI: studioAI,
      usedOn: id => { const chs = Object.entries(game.sprites || {}).filter(([, sp]) => sp && sp.modelId === id).map(([ch]) => ch); return chs.length ? chs.map(tileIconHtml).join(', ') + ' (change…)' : 'Pick a block…'; },
      useOn(id, view, done, anim) { tilePicker(ch => { game.sprites = game.sprites || {}; game.sprites[ch] = { vox: { s: m.s, p: m.p.slice(), d: m.d }, view, modelId: id, anim: anim && anim !== 'none' ? anim : undefined }; persist(); sprChanged(); toast(`${(E.TILES[ch] || [ch])[0]} now looks like “${m.name}”${game.template === '3d' && !E.SOLID.has(ch) ? ' (in 3D games cube models show on solid blocks)' : ''}`); done(); }); },
    });
    return;
  }
  body.innerHTML = `<div class="st-bar"><b>Your models</b><span class="sp"></span><select id="mdNewT"><option value="">＋ New model from…</option>${window.MakerModels.TEMPLATES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
    <div class="md-cards">${ms.length ? ms.map(m => `<button class="md-card" data-mid="${esc(m.id)}"><img width="96" height="96" alt="" data-mc="${esc(m.id)}"><b>${esc(m.name)}</b><small>${Object.entries(game.sprites || {}).filter(([, sp]) => sp && sp.modelId === m.id).map(([ch]) => esc((E.TILES[ch] || [ch])[0])).join(', ') || 'not used yet'}</small></button>`).join('') : '<p class="st-note">Build little 3D models out of cubes, then use them as the look of any block — coins, enemies, walls, the goal… They show in 3D in 3D games and as a picture in 2D games.</p>'}</div>`;
  body.querySelectorAll('[data-mc]').forEach(c => { const m = ms.find(x => x.id === c.dataset.mc); if (m) c.src = window.MakerModels.render2D(m, 'iso', 96).toDataURL(); });
  body.onclick = e => { const c = e.target.closest('[data-mid]'); if (c) renderModels(body, c.dataset.mid); };
  $('mdNewT').onchange = e => { const t = e.target.value; if (!t) return; if (ms.length >= 40) { toast('That’s the most models for one game (40).'); return; } const base = t === 'blank' ? window.MakerModels.blank(12) : window.MakerModels.template(t, 12); const m = { id: uid(), name: (window.MakerModels.TEMPLATES.find(x => x[0] === t) || [, 'Model'])[1].replace(/^\S+\s/, ''), s: base.s, p: base.p, d: base.d }; game.models.push(m); persist(); renderModels(body, m.id); };
}
function sprChanged() { sprVer++; iconCache.clear(); renderPalette(); drawEditor(); }
function closeStudio() { $('studioBody').onclick = null; if (studioEd && studioEd.destroy) studioEd.destroy(); studioEd = null; $('studio').hidden = true; document.body.classList.remove('studio-open'); renderPalette(); drawEditor(); }
$('codeBtn').onclick = () => openStudio('code');
$('modelsBtn').onclick = () => openStudio(Lib ? 'library' : 'models');
$('studioTabs').onclick = e => { const b = e.target.closest('[data-st]'); if (b) openStudio(b.dataset.st); };
$('studioClose').onclick = closeStudio;
$('studioPlay').onclick = () => { closeStudio(); $('testBtn').click(); };
window.__maker = () => ({ openStudio, closeStudio, newDraft, play, stopPlay, drawEditor, get game() { return game; }, get runner() { return runner; }, TEMPLATES, checkGame, songMaker, setTool, copySel, flipSel, pasteAt, lineCells, get sel() { return sel; }, set sel(v) { sel = v; }, get clip() { return clip; }, cleanGame, cleanLevel, claudeDialog, race, modelBrush, modelAct, get mSel() { return mSel; }, get mBrush() { return mBrush; }, get studioEd() { return studioEd; }, thumbnail, get game() { return game; }, get runner() { return runner; }, setCell, newDraft, startPlay, api, refreshMe, loadDrafts, get me() { return me; }, show, openGame, get v3() { return v3; }, view3dSync });
})();

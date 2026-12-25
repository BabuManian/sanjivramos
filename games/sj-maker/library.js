/* The 3D model library of Game Maker: find any model of the games, turn it, colour it, size it, then place it in the level or give a block its look.
   MakerLibrary.open(host, o) → { destroy }
     o.q        settings to start with: { m: model id, ry: turn, s: size, t, u: colours, solid, a: movement, y: height, f: mirrored }
     o.kind     'platformer' | 'topdown' | '3d'
     o.block    name of the block whose look is being chosen (then sizes are "times one block"), or null
     o.changing true while changing a model that already stands in the level
     o.onPlace(q) · o.onUse(q) · o.onBlock(q) (choose a block to use it on)
   MakerLibrary.fresh(id, kind) → the settings a new model starts with */
(() => {
'use strict';
const L3 = window.GL3DLibrary, TURN = Math.PI * 2, STEP = Math.PI / 12;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SWATCHES = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#3b82f6', '#8b5cf6', '#ec4899', '#f8fafc', '#94a3b8', '#1f2937', '#92400e'];
const MOVES = [['', 'Stands still'], ['spin', 'Spins'], ['bob', 'Floats up and down'], ['pulse', 'Pulses'], ['wobble', 'Wobbles'], ['walk', 'Walks on the spot']];
const ICONS = { nature: '🌳', places: '🏠', rooms: '🛋️', rides: '🚗', people: '🧍', beasts: '🐶', things: '💎', tools: '🔧', wear: '🎩' };
const VIEWS = [['', 'Best for this block'], ['angle', 'A corner'], ['front', 'The front'], ['side', 'The side'], ['above', 'Above']];
/** 2D games: you can stand on these from the start, in the size that fits the blocks; everything else is scenery until you make it solid */
const FIRM = { crate: 2, crate_tint: 2, crate_supply: 2, container: 1, hay: 1.2, ice: 1, barrel: 2, wood_barrel: 2, table: 2, rock: 1.5, chest: 2.2, counter: 1.9, car_truck: 1, pillar: 1.35 };
/** soft or tiny things never stop you, not even in 3D games */
const SOFT = new Set(['grass', 'flower', 'fern', 'bush', 'mushroom', 'cloud', 'crater', 'balloon', 'little_ghost', 'slime', 'pet_slime', 'coin', 'gem', 'star', 'heart', 'power', 'page']);
function fresh(id, kind) {
  const it = L3.items.get(id);
  if (kind === '3d') return FIRM[id] || (!SOFT.has(id) && !['things', 'tools', 'wear'].includes(it && it.cat)) ? { m: id, solid: true } : { m: id };
  const q = { m: id }; if (kind === 'topdown' || FIRM[id]) q.ry = TURN * 7 / 8;   // turned to you, in line with the grid; the rest looks to the right
  if (FIRM[id]) { q.solid = true; if (FIRM[id] !== 1) q.s = FIRM[id]; } return q;
}

function open(host, o) {
  const d3 = o.kind === '3d', view = d3 ? 'game' : o.kind === 'topdown' ? 'above' : 'angle', el = document.createElement('div'); el.className = 'l3';
  let q = Object.assign({}, o.q || {}), cat = '', find = '', dead = false, raf = 0, show = 0;
  if (!L3.items.has(q.m)) q = {};
  el.innerHTML = `<div class="l3-bar"><input type="search" class="l3-find" placeholder="🔎 Search ${L3.items.size} models: tree, car, robot…" aria-label="Search models" autocomplete="off">
      <div class="l3-cats" role="tablist"><button data-cat="" class="on">All</button>${L3.cats.map(([k, n]) => `<button data-cat="${k}">${ICONS[k] || ''} ${esc(n)}</button>`).join('')}</div></div>
    <div class="l3-main"><div class="l3-grid"></div><aside class="l3-side" aria-label="Chosen model"></aside></div>`;
  host.innerHTML = ''; host.appendChild(el);
  const $ = s => el.querySelector(s), grid = $('.l3-grid'), side = $('.l3-side'), sharp = (window.devicePixelRatio || 1) > 1.4 ? 176 : 128;

  /* ---- the pictures ---- */
  const seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); fill(e.target); } }, { root: grid, rootMargin: '240px' });
  function noPictures() {
    if (L3.works || $('.l3-off')) return; const n = document.createElement('p'); n.className = 'l3-off';
    n.textContent = 'This browser can’t draw 3D (no WebGL), so models have no picture here. You can still place them: other players see them.'; $('.l3-bar').appendChild(n);
  }
  function fill(card) {
    L3.photo(card.dataset.m, { px: sharp }).then(p => {
      if (dead || !card.isConnected) return; card.classList.add(p ? 'in' : 'none'); if (!p) return noPictures();
      const c = card.firstChild, g = c.getContext('2d', { willReadFrequently: true }), k = Math.min(c.width / p.c.width, c.height / p.c.height) * .96;
      g.imageSmoothingQuality = 'high'; g.drawImage(p.c, (c.width - p.c.width * k) / 2, (c.height - p.c.height * k) / 2, p.c.width * k, p.c.height * k);
    });
  }
  function list() {
    const found = L3.search(find, cat); seen.disconnect(); grid.scrollTop = 0;
    grid.innerHTML = found.map(it => `<button class="l3-card${it.id === q.m ? ' on' : ''}" data-m="${esc(it.id)}" aria-pressed="${it.id === q.m}"><canvas width="${sharp}" height="${sharp}"></canvas><span>${esc(it.label)}</span></button>`).join('') || `<p class="l3-none">No model called “${esc(find)}”. Try a shorter word, or pick a group above.</p>`;
    grid.querySelectorAll('.l3-card').forEach(c => seen.observe(c));
  }

  /* ---- the chosen model ---- */
  const it = () => L3.items.get(q.m), size = () => q.s || 1, clean = () => { const r = { m: q.m }; for (const k of ['ry', 's', 't', 'u', 'solid', 'a', 'y', 'f', 'view']) if (q[k]) r[k] = q[k]; if (r.s === 1) delete r.s; return r; };
  const deg = () => Math.round((((q.ry || 0) % TURN) + TURN) % TURN / TURN * 360) % 360;
  function pick(id) {
    if (id === q.m) { el.classList.add('open'); return; }
    q = o.block ? { m: id } : fresh(id, o.kind); show = performance.now(); L3.load([id]).then(() => { if (!dead) { measure(); wake(); } });
    grid.querySelectorAll('.l3-card.on').forEach(c => { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); }); const c = grid.querySelector(`[data-m="${CSS.escape(id)}"]`); if (c) { c.classList.add('on'); c.setAttribute('aria-pressed', 'true'); }
    el.classList.add('open'); panel();
  }
  const chips = (key, name) => `<div class="l3-row"><b>${name}</b><div class="l3-chips" data-chips="${key}"><button data-c="" class="${q[key] ? '' : 'on'}" title="As designed" aria-label="As designed">↺</button>${SWATCHES.map(c => `<button data-c="${c}" class="${q[key] === c ? 'on' : ''}" style="background:${c}" title="${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="${q[key] && !SWATCHES.includes(q[key]) ? 'on' : ''}" title="Any colour" style="--c:${q[key] || '#888888'}"><input type="color" data-any="${key}" value="${q[key] || it()[key] || '#888888'}" aria-label="Any colour"></label></div></div>`;
  function panel() {
    const m = it(); if (!m) { side.innerHTML = `<p class="l3-hint">Pick a model on the left.<br><br>You can put it anywhere in your level, or use it as the look of a block: a crate for your bricks, a wolf for an enemy, a trophy for the goal.</p>`; return; }
    const has = L3.colours(m.id), moves = MOVES.filter(([k]) => k !== 'walk' || m.walks), block = o.block;
    side.innerHTML = `<div class="l3-stage"><canvas aria-label="Preview of ${esc(m.label)}. Drag to turn it"></canvas><small>drag to turn</small><button class="l3-shut" title="Back to the list" aria-label="Back to the list">✕</button></div>
      <h3>${esc(m.label)}</h3><p class="l3-size"></p>
      <div class="l3-opts">
      <div class="l3-row"><b>Size</b><input type="range" min="-2.3" max="2.3" step=".05" value="${Math.log2(size())}" data-r="s" aria-label="Size"><output data-o="s"></output></div>
      <div class="l3-row"><b>Turn</b><input type="range" min="0" max="345" step="15" value="${deg()}" data-r="ry" aria-label="Turn"><output data-o="ry"></output></div>
      ${has.includes('T') ? chips('t', has.includes('U') ? 'Main colour' : 'Colour') : ''}${has.includes('U') ? chips('u', 'Second colour') : ''}
      <div class="l3-row"><b>Movement</b><select data-s="a">${moves.map(([k, n]) => `<option value="${k}" ${(q.a || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      ${block && !d3 ? `<div class="l3-row"><b>Seen from</b><select data-s="view">${VIEWS.map(([k, n]) => `<option value="${k}" ${(q.view || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` : ''}
      ${!block && d3 ? `<div class="l3-row"><b>Height</b><input type="range" min="-2" max="16" step=".25" value="${q.y || 0}" data-r="y" aria-label="Height above the floor"><output data-o="y"></output></div>` : ''}
      ${!block ? `<label class="l3-row"><input type="checkbox" data-b="solid" ${q.solid ? 'checked' : ''}><span><b>Solid</b> — you bump into it and can stand on it</span></label>` : ''}
      ${!block && !d3 ? `<label class="l3-row"><input type="checkbox" data-b="f" ${q.f ? 'checked' : ''}><span><b>Mirrored</b></span></label>` : ''}
      </div>
      <div class="l3-go">${o.changing ? '<button class="pri" data-go="place">✓ Save changes</button>' : block ? `<button class="pri" data-go="use">✓ Use for ${esc(block)}</button><button data-go="place">📍 Place it in the level instead</button>` : '<button class="pri" data-go="place">📍 Place in level</button><button data-go="block">🧩 Use as a block’s look…</button>'}</div>`;
    measure(); const c = $('.l3-stage canvas'), dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.max(160, c.clientWidth) * dpr; c.height = Math.max(120, c.clientHeight) * dpr; grip(c); wake();
  }
  function measure() {
    const m = it(), p = $('.l3-size'); if (!m || !p) return; const n = v => (v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v)), b = L3.box(m.id), k = size() / 2, group = L3.cats.find(c => c[0] === m.cat)[1];
    p.textContent = `${group} · ` + (o.block ? (size() === 1 ? 'as big as one block' : `${n(size())} blocks big`) : b ? (d3 ? [0, 1, 2].map(i => b.hi[i] - b.lo[i]) : L3.across(m.id, view, q.ry)).map(v => n(v * k)).join(' × ') + ' blocks' : '');
    const set = (k, t) => { const x = $(`[data-o="${k}"]`); if (x) x.textContent = t; }; set('s', '× ' + (Math.round(size() * 100) / 100)); set('ry', deg() + '°'); set('y', q.y ? (q.y > 0 ? '+' : '') + q.y + ' m' : 'floor');
  }
  /* ---- preview: drawn only while something moves ---- */
  const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(draw); };
  function draw(now) {
    raf = 0; const c = $('.l3-stage canvas'); if (dead || !c || !it()) return;
    const t = now / 1000, e = Math.min(1, (now - show) / 1100), spinIn = show ? (1 - (1 - (1 - e) ** 3)) * TURN : 0, v = (o.block && !d3 && q.view) || view;
    const ok = L3.turntable(c, q.m, { view: v, ry: (q.ry || 0) + spinIn + (q.a === 'spin' ? t * 1.6 : 0), t: q.t, u: q.u, walk: q.a === 'walk' ? t * 9 : 0, time: t });
    c.parentNode.classList.toggle('wait', !ok);
    c.style.transform = (q.f ? 'scaleX(-1) ' : '') + (q.a === 'bob' ? `translateY(${Math.sin(t * 3) * 6}px)` : q.a === 'pulse' ? `scale(${1 + Math.sin(t * 5) * .05})` : q.a === 'wobble' ? `rotate(${Math.sin(t * 4) * 5}deg)` : '');
    if (e < 1 || q.a) wake(); else show = 0;
  }
  function grip(c) {
    let x = null; c.onpointerdown = e => { x = e.clientX; show = 0; try { c.setPointerCapture(e.pointerId); } catch {} };
    c.onpointermove = e => { if (x == null) return; q.ry = (q.ry || 0) + (e.clientX - x) * .012 * (q.f ? -1 : 1); x = e.clientX; turned(); };
    c.onpointerup = c.onpointercancel = () => { if (x == null) return; x = null; q.ry = Math.round((q.ry || 0) / STEP) * STEP % TURN; turned(); };
  }
  function turned() { const r = $('[data-r="ry"]'); if (r) r.value = Math.round(deg() / 15) * 15 % 360; measure(); wake(); }

  /* ---- controls ---- */
  $('.l3-find').oninput = e => { find = e.target.value.trim(); list(); };
  el.addEventListener('click', e => {
    const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; el.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b === c)); list(); return; }
    const m = e.target.closest('[data-m]'); if (m) { pick(m.dataset.m); return; }
    const s = e.target.closest('[data-c]'); if (s) { colour(s.parentNode.dataset.chips, s.dataset.c); return; }
    if (e.target.closest('.l3-shut')) { el.classList.remove('open'); return; }
    const go = e.target.closest('[data-go]'); if (go && q.m) ({ place: o.onPlace, use: o.onUse, block: o.onBlock })[go.dataset.go](clean());
  });
  grid.addEventListener('dblclick', e => { const m = e.target.closest('[data-m]'); if (m && m.dataset.m === q.m) (o.block ? o.onUse : o.onPlace)(clean()); });
  function colour(key, c) {
    if (c) q[key] = c; else delete q[key];
    const row = $(`[data-chips="${key}"]`); row.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === (c || ''))); const any = row.querySelector('label'); any.classList.toggle('on', !!c && !SWATCHES.includes(c)); any.style.setProperty('--c', c || '#888888'); wake();
  }
  side.addEventListener('input', e => {
    const d = e.target.dataset; show = 0;
    if (d.r === 's') { q.s = Math.round(2 ** +e.target.value * 100) / 100; if (Math.abs(q.s - 1) < .03) q.s = 1; } else if (d.r === 'ry') q.ry = +e.target.value / 360 * TURN; else if (d.r === 'y') q.y = +e.target.value;
    else if (d.any) { colour(d.any, e.target.value); return; } else if (d.s) q[d.s] = e.target.value; else if (d.b) q[d.b] = e.target.checked; else return;
    measure(); wake();
  });
  const fit = new ResizeObserver(() => { const c = $('.l3-stage canvas'); if (!c || !c.clientWidth) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; wake(); } }); fit.observe(side);
  const off = L3.onready(wake);
  if (q.m) { const m = it(); cat = m.cat; el.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === cat)); el.classList.add('open'); L3.load([q.m]).then(() => { if (!dead) { measure(); wake(); } }); }
  list(); panel(); if (q.m) { const c = grid.querySelector('.l3-card.on'); if (c) c.scrollIntoView({ block: 'center' }); }
  return { destroy() { dead = true; cancelAnimationFrame(raf); seen.disconnect(); fit.disconnect(); off(); el.remove(); }, get q() { return q; }, pick, find(t) { $('.l3-find').value = t; find = t; list(); } };
}
window.MakerLibrary = L3 ? { open, fresh, SWATCHES, MOVES } : null;
})();

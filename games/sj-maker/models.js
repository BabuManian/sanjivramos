/* Game Maker model maker: little voxel models (up to 16×16×16) you build in 3D and use as the look of any block.
   model = { id, name, s: size, p: ['#hex', …] palette (max 24), d: string of s³ chars ('0' empty, '1'…'o' palette index) }
   A block uses one as  game.sprites[ch] = { vox: { s, p, d }, view: 'iso'|'front', modelId }  — the 2D engine draws it
   (pre-rendered to a canvas) and the 3D engine builds it out of little cubes.                                      */
(() => {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IDX = '0123456789abcdefghijklmno';
const DEF_PAL = ['#ffffff', '#111827', '#9ca3af', '#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#92400e', '#fcd5b5', '#7c2d12'];
const at = (m, x, y, z) => { const s = m.s; return x < 0 || y < 0 || z < 0 || x >= s || y >= s || z >= s ? 0 : IDX.indexOf(m.d[(y * s + z) * s + x]); };
const setV = (m, x, y, z, v) => { const s = m.s; if (x < 0 || y < 0 || z < 0 || x >= s || y >= s || z >= s) return; const i = (y * s + z) * s + x; m.d = m.d.slice(0, i) + IDX[v] + m.d.slice(i + 1); };
const blank = (s = 12) => ({ s, p: DEF_PAL.slice(), d: '0'.repeat(s * s * s) });
const hexRgb = h => { const n = parseInt(String(h).slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shadeHex = (h, k) => { const [r, g, b] = hexRgb(h); return `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`; };
function clean(m) {
  const s = Math.max(4, Math.min(16, +m.s | 0 || 12)), p = (Array.isArray(m.p) ? m.p : DEF_PAL).slice(0, 24).map(c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff');
  let d = String(m.d || '').slice(0, s * s * s).replace(new RegExp(`[^${IDX.slice(0, p.length + 1)}]`, 'g'), '0'); d = d.padEnd(s * s * s, '0');
  return { s, p, d };
}
/* ---------- 2D pictures of a model ---------- */
const cache = new Map();
function render2D(vox, view = 'iso', size = 64) {
  const key = view + size + vox.s + vox.p.join('') + vox.d; if (cache.has(key)) return cache.get(key);
  const m = clean(vox), s = m.s, c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  if (view === 'front') {
    // straight on: the front-most voxel of each column, slightly darker the deeper it sits
    const px = size / s; g.imageSmoothingEnabled = false;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let z = 0; z < s; z++) { const v = at(m, x, y, z); if (v) { g.fillStyle = shadeHex(m.p[v - 1], 1 - z / s * 0.35); g.fillRect(x * px, (s - 1 - y) * px, Math.ceil(px), Math.ceil(px)); break; } }
  } else {
    // isometric, painter's order; three shaded faces per cube (z flipped so the model's front faces you)
    const A = (x, y, z) => at(m, x, y, s - 1 - z);
    let mn = [s, s, s], mx = [0, 0, 0], any = false;
    for (let y = 0; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if (A(x, y, z)) { any = true; mn = [Math.min(mn[0], x), Math.min(mn[1], y), Math.min(mn[2], z)]; mx = [Math.max(mx[0], x), Math.max(mx[1], y), Math.max(mx[2], z)]; }
    if (!any) { cache.set(key, c); return c; }
    const P = (x, y, z) => [(x - z), (x + z) * 0.5 - y];
    let a = 1e9, b = -1e9, cc = 1e9, d = -1e9;
    for (const x of [mn[0], mx[0] + 1]) for (const y of [mn[1], mx[1] + 1]) for (const z of [mn[2], mx[2] + 1]) { const q = P(x, y, z); a = Math.min(a, q[0]); b = Math.max(b, q[0]); cc = Math.min(cc, q[1]); d = Math.max(d, q[1]); }
    const k = (size - 2) / Math.max(b - a, d - cc), ox = (size - (b - a) * k) / 2 - a * k, oy = (size - (d - cc) * k) / 2 - cc * k;
    const S = (x, y, z) => { const q = P(x, y, z); return [ox + q[0] * k, oy + q[1] * k]; };
    const face = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fill(); g.strokeStyle = col; g.lineWidth = 0.6; g.stroke(); };
    const order = []; for (let y = 0; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if (A(x, y, z)) order.push([x, y, z]);
    order.sort((p, q) => (p[0] + p[2] - p[1] * 0.01) - (q[0] + q[2] - q[1] * 0.01) || p[1] - q[1]);
    for (const [x, y, z] of order) {
      const col = m.p[A(x, y, z) - 1];
      if (!A(x, y + 1, z)) face([S(x, y + 1, z), S(x + 1, y + 1, z), S(x + 1, y + 1, z + 1), S(x, y + 1, z + 1)], shadeHex(col, 1.12));
      if (!A(x, y, z + 1)) face([S(x, y, z + 1), S(x + 1, y, z + 1), S(x + 1, y + 1, z + 1), S(x, y + 1, z + 1)], shadeHex(col, 0.86));
      if (!A(x + 1, y, z)) face([S(x + 1, y, z), S(x + 1, y, z + 1), S(x + 1, y + 1, z + 1), S(x + 1, y + 1, z)], shadeHex(col, 0.68));
    }
  }
  cache.set(key, c); if (cache.size > 200) cache.delete(cache.keys().next().value);
  return c;
}
/* ---------- 3D: boxes for GL3D (only faces that can be seen) ---------- */
function boxes(vox, b) {   // b = [x0,y0,z0,x1,y1,z1] the space the model fills; returns [[x0,y0,z0,x1,y1,z1,'#hex'], …]
  const m = clean(vox), s = m.s, out = [], sx = (b[3] - b[0]) / s, sy = (b[4] - b[1]) / s, sz = (b[5] - b[2]) / s;
  for (let y = 0; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) {
    const v = at(m, x, y, z); if (!v) continue;
    if (at(m, x + 1, y, z) && at(m, x - 1, y, z) && at(m, x, y + 1, z) && at(m, x, y - 1, z) && at(m, x, y, z + 1) && at(m, x, y, z - 1)) continue;   // buried
    // merge runs along x of the same colour
    let x2 = x; while (x2 + 1 < s && at(m, x2 + 1, y, z) === v) x2++;
    out.push([b[0] + x * sx, b[1] + y * sy, b[2] + (s - 1 - z) * sz, b[0] + (x2 + 1) * sx, b[1] + (y + 1) * sy, b[2] + (s - z) * sz, m.p[v - 1]]);
    x = x2;
  }
  return out;
}
/* ---------- starter models ---------- */
function template(name, s = 12) {
  const m = blank(s), c = (s - 1) / 2, P = col => m.p.indexOf(col) + 1;
  const ball = (cx, cy, cz, r, v) => { for (let y = 0; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r) setV(m, x, y, z, v); };
  const box = (x0, y0, z0, x1, y1, z1, v) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) setV(m, x, y, z, v); };
  if (name === 'cube') box(1, 0, 1, s - 2, s - 3, s - 2, P('#a855f7'));
  else if (name === 'tree') { box(c - 1 | 0, 0, c - 1 | 0, (c + 1) | 0, 4, (c + 1) | 0, P('#92400e')); ball(c, 7.5, c, 4.2, P('#22c55e')); ball(c - 2, 6.5, c + 1, 2.3, P('#84cc16')); }
  else if (name === 'coin') { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if ((x - c) ** 2 + (y - c) ** 2 <= (c - 0.5) ** 2) { setV(m, x, y, c | 0, P('#facc15')); setV(m, x, y, (c | 0) + 1, P('#facc15')); } box(c - 1 | 0, 2, c | 0, (c + 1) | 0, s - 3, c | 0, P('#f97316')); }
  else if (name === 'slime') { for (let y = 0; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if ((x - c) ** 2 / 25 + (y - 0) ** 2 / 36 + (z - c) ** 2 / 25 <= 1) setV(m, x, y, z, P('#22c55e')); box(3, 3, 1, 4, 4, 1, P('#111827')); box(s - 5, 3, 1, s - 4, 4, 1, P('#111827')); }
  else if (name === 'mushroom') { box(c - 1 | 0, 0, c - 1 | 0, (c + 1) | 0, 5, (c + 1) | 0, P('#fcd5b5')); for (let y = 5; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if ((x - c) ** 2 + (z - c) ** 2 + ((y - 5) * 1.6) ** 2 <= 30) setV(m, x, y, z, ((x + z + y) % 4 === 0) ? P('#ffffff') : P('#ef4444')); }
  else if (name === 'robot') { box(3, 0, 4, 4, 3, 6, P('#6366f1')); box(s - 5, 0, 4, s - 4, 3, 6, P('#6366f1')); box(2, 4, 3, s - 3, 8, 8, P('#9ca3af')); box(3, 9, 3, s - 4, 11, 8, P('#9ca3af')); box(4, 10, 3, 4, 10, 3, P('#ef4444')); box(s - 5, 10, 3, s - 5, 10, 3, P('#ef4444')); box(5, 6, 2, s - 6, 7, 2, P('#facc15')); }
  else if (name === 'crate') { box(0, 0, 0, s - 1, s - 1, s - 1, P('#92400e')); box(1, 1, 0, s - 2, s - 2, s - 1, P('#7c2d12')); for (let i = 1; i < s - 1; i++) { setV(m, i, i, 0, P('#92400e')); setV(m, i, s - 1 - i, 0, P('#92400e')); } box(1, 1, 1, s - 2, s - 2, s - 2, 0); }
  else if (name === 'heart') { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const X = (x - c) / (c), Y = (y - c * 0.9) / c; if ((X * X + Y * Y - 0.6) ** 3 - X * X * Y * Y * Y <= 0) for (let z = (c - 1) | 0; z <= (c + 1) | 0; z++) setV(m, x, y, z, P('#ef4444')); } }
  else if (name === 'car') { box(1, 1, 2, s - 2, 3, s - 3, P('#ef4444')); box(3, 4, 3, s - 4, 6, s - 4, P('#ef4444')); box(4, 4, 2, s - 5, 5, 2, P('#38bdf8') || P('#3b82f6')); for (const [x, z] of [[2, 2], [s - 3, 2], [2, s - 3], [s - 3, s - 3]]) box(x - 1, 0, z, x, 1, z, P('#111827')); box(1, 2, 1, 2, 2, 1, P('#facc15')); box(s - 3, 2, 1, s - 2, 2, 1, P('#facc15')); }
  else if (name === 'house') { box(1, 0, 2, s - 2, 5, s - 3, P('#fcd5b5')); for (let k = 0; k < 4; k++) box(1 + k, 6 + k, 2, s - 2 - k, 6 + k, s - 3, P('#ef4444')); box(c - 1 | 0, 0, 1, (c + 1) | 0, 3, 1, P('#92400e')); box(2, 2, 1, 3, 3, 1, P('#3b82f6')); box(s - 4, 2, 1, s - 3, 3, 1, P('#3b82f6')); }
  else if (name === 'ghost') { for (let y = 1; y < s; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) if ((x - c) ** 2 + (z - c) ** 2 + Math.max(0, y - s * 0.55) ** 2 * 1.4 <= (c - 1) ** 2 && (y > 2 || (x + z) % 2)) setV(m, x, y, z, P('#ffffff')); box(3, 6, 1, 4, 8, 1, P('#111827')); box(s - 5, 6, 1, s - 4, 8, 1, P('#111827')); }
  else if (name === 'star') { const pts = 5; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const dx = x - c, dy = y - c, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy), lim = c * (0.55 + 0.45 * Math.max(0, Math.cos(pts * (a - Math.PI / 2)))) ; if (r <= lim) for (let z = (c - 1) | 0; z <= (c + 1) | 0; z++) setV(m, x, y, z, P('#facc15')); } }
  else if (name === 'chest') { box(1, 0, 2, s - 2, 4, s - 3, P('#92400e')); box(1, 5, 2, s - 2, 7, s - 3, P('#7c2d12')); box(1, 4, 2, s - 2, 4, s - 3, P('#facc15')); box(c - 1 | 0, 3, 1, (c + 1) | 0, 5, 1, P('#facc15')); }
  else if (name === 'rocket') { for (let y = 1; y < s - 1; y++) for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) { const r = y > s - 5 ? (s - 1 - y) * 0.9 : 2.6; if ((x - c) ** 2 + (z - c) ** 2 <= r * r) setV(m, x, y, z, y > s - 5 ? P('#ef4444') : P('#ffffff')); } box(c - 4 | 0, 1, c | 0, (c + 4) | 0, 3, c | 0, P('#ef4444')); box(c | 0, 1, c - 4 | 0, c | 0, 3, (c + 4) | 0, P('#ef4444')); box(c - 1 | 0, 6, 1, c | 0, 7, 1, P('#3b82f6')); box(c - 1 | 0, 0, c - 1 | 0, c | 0, 0, c | 0, P('#f97316')); }
  else if (name === 'sword') { box(c | 0, 4, c | 0, c | 0, s - 1, c | 0, P('#9ca3af')); box((c | 0) - 1, 4, c | 0, (c | 0) + 1, s - 2, c | 0, P('#9ca3af')); box(2, 3, c | 0, s - 3, 3, c | 0, P('#facc15')); box(c | 0, 0, c | 0, c | 0, 2, c | 0, P('#92400e')); }
  else if (name === 'cat') { box(2, 1, 3, s - 3, 5, s - 2, P('#f97316')); box(2, 5, 1, 6, 9, 5, P('#f97316')); box(2, 10, 1, 2, 10, 2, P('#f97316')); box(6, 10, 1, 6, 10, 2, P('#f97316')); box(3, 7, 0, 3, 7, 0, P('#111827')); box(5, 7, 0, 5, 7, 0, P('#111827')); box(4, 6, 0, 4, 6, 0, P('#ec4899')); box(s - 3, 5, s - 3, s - 3, 9, s - 3, P('#f97316')); for (const [x, z] of [[2, 3], [s - 4, 3], [2, s - 3], [s - 4, s - 3]]) box(x, 0, z, x + 1, 0, z, P('#f97316')); }
  return m;
}
const TEMPLATES = [['blank', '⬜ Empty'], ['cube', '🟪 Block'], ['tree', '🌳 Tree'], ['coin', '🪙 Coin'], ['slime', '🟢 Slime'], ['mushroom', '🍄 Mushroom'], ['robot', '🤖 Robot'], ['crate', '📦 Crate'], ['heart', '❤️ Heart'], ['car', '🚗 Car'], ['house', '🏠 House'], ['ghost', '👻 Ghost'], ['star', '⭐ Star'], ['chest', '🧰 Chest'], ['rocket', '🚀 Rocket'], ['sword', '🗡️ Sword'], ['cat', '🐱 Cat']];

/* ---------- the editor ---------- */
function editor(root, model, ctx) {
  // ctx: { onChange(model), askAI(prompt) → Promise<text>, tiles: [[ch,name]], useOn(ch, view), tileIcon(ch) }
  let m = Object.assign(clean(model), { id: model.id, name: model.name || 'My model' });
  let color = 1, tool = 'add', mirror = true, cam = { yaw: 0.75, pitch: 0.55, dist: 0 }, undo = [], redo = [], R = null, mesh = null, hover = null, layer = -1;
  root.innerHTML = `<div class="md">
    <div class="md-side">
      <input class="md-name" maxlength="30" value="${esc(m.name)}" spellcheck="false">
      <div class="md-tools">${[['add', '➕', 'Add'], ['del', '➖', 'Remove'], ['paint', '🖌', 'Paint'], ['pick', '💧', 'Pick colour'], ['fill', '🪣', 'Fill layer']].map(([k, e, n]) => `<button data-tool="${k}" title="${n}"><span>${e}</span><small>${n}</small></button>`).join('')}</div>
      <label class="md-chk"><input type="checkbox" class="md-mirror" checked> Mirror left ↔ right</label>
      <div class="md-pal"></div><label class="md-chk">Custom <input type="color" class="md-col" value="#ff7f50"></label>
      <div class="md-row"><button data-act="undo">↶ Undo</button><button data-act="redo">↷ Redo</button></div>
      <div class="md-row"><select class="md-tpl"><option value="">Start from…</option>${TEMPLATES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><select class="md-size">${[8, 10, 12, 16].map(n => `<option value="${n}"${n === m.s ? ' selected' : ''}>${n}³</option>`).join('')}</select></div>
      <div class="md-row"><button data-act="ai">✨ AI build</button><button data-act="clear">🧹 Clear</button></div>
      <div class="md-prev"><img class="md-iso" width="96" height="96" alt="3D look"><img class="md-front" width="96" height="96" alt="Flat front"></div>
      <div class="md-use"></div>
      <p class="md-tip">Click a face to add a cube there · right-click removes · drag empty space to turn · scroll to zoom</p>
    </div>
    <div class="md-view"><canvas class="md-gl"></canvas><div class="md-layer"><button data-act="lup">▲</button><span class="md-ln">all</span><button data-act="ldn">▼</button></div><div class="md-stat"></div></div></div>`;
  const q = s => root.querySelector(s), cv = q('.md-gl');
  try { R = GL3D.create(cv, { maxDpr: 1.5 }); } catch (e) { q('.md-view').insertAdjacentHTML('beforeend', `<p class="md-err">3D isn’t available here: ${esc(e.message)}</p>`); }
  const save = () => { ctx.onChange && ctx.onChange(Object.assign({}, m)); drawPrev(); };
  const snap = () => { undo.push(m.d); if (undo.length > 100) undo.shift(); redo = []; };
  const palHtml = () => { q('.md-pal').innerHTML = m.p.map((c, i) => `<button data-col="${i + 1}" style="background:${c}" class="${color === i + 1 ? 'on' : ''}" title="${c}"></button>`).join(''); };
  const setTool = t => { tool = t; root.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); };
  function drawPrev() { q('.md-iso').src = render2D(m, 'iso', 96).toDataURL(); q('.md-front').src = render2D(m, 'front', 96).toDataURL(); let n = 0; for (const ch of m.d) if (ch !== '0') n++; q('.md-stat').textContent = `${n} cubes · ${m.s}×${m.s}×${m.s}`; }
  function useHtml() { if (!ctx.useOn) return; q('.md-use').innerHTML = `<b>Use it as the look of</b><div class="md-row"><button class="md-tile" data-act="usepick">${ctx.usedOn ? ctx.usedOn(m.id) : 'a block…'}</button><select class="md-view2"><option value="iso">3D look</option><option value="front">Flat front</option></select></div><div class="md-row"><select class="md-anim"><option value="none">No animation</option><option value="bob">Bob up & down</option><option value="spin">Spin</option><option value="pulse">Pulse</option><option value="wobble">Wobble</option></select></div>`; }
  function rebuild() {
    if (!R) return; if (mesh) R.free(mesh);
    const a = [], s = m.s;
    for (const bx of boxes(m, [-s / 2, 0, -s / 2, s / 2, s, s / 2])) GL3D.pushBox(a, bx[0], bx[1], bx[2], bx[3], bx[4], bx[5], bx[6]);
    // floor grid
    const g1 = [0.16, 0.18, 0.24], g2 = [0.2, 0.22, 0.3]; for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) GL3D.pushBox(a, -s / 2 + x, -0.06, -s / 2 + z, -s / 2 + x + 1, -0.01, -s / 2 + z + 1, (x + z) % 2 ? g1 : g2);
    mesh = R.mesh(a);
  }
  // camera + picking (voxel x,y,z → world: x-s/2 … , y, s/2-z-1)
  const eyeOf = () => { const s = m.s, d = cam.dist || s * 2.1, f = GL3D.dirOf(cam.yaw, -cam.pitch); return [-f[0] * d, s * 0.45 - f[1] * d, -f[2] * d]; };
  function ray(ev) {
    const r = cv.getBoundingClientRect(), nx = ((ev.clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((ev.clientY - r.top) / r.height) * 2, fov = 0.9, th = Math.tan(fov / 2), asp = r.width / r.height;
    const y = cam.yaw, p = -cam.pitch, f = GL3D.dirOf(y, p), rr = [Math.cos(y), 0, -Math.sin(y)], u = [rr[1] * f[2] - rr[2] * f[1], rr[2] * f[0] - rr[0] * f[2], rr[0] * f[1] - rr[1] * f[0]];
    const d = [0, 1, 2].map(i => f[i] + rr[i] * nx * th * asp + u[i] * ny * th), l = Math.hypot(...d);
    return { o: eyeOf(), d: d.map(v => v / l) };
  }
  function pick(ev) {   // DDA through the voxel grid in model space
    const s = m.s, { o, d } = ray(ev);
    const O = [o[0] + s / 2, o[1], s / 2 - o[2]], D = [d[0], d[1], -d[2]];   // model coords (z flipped)
    let tmin = 0, tmax = 1e9;
    for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-9) { if (O[i] < 0 || O[i] > s) return null; continue; } let a = (0 - O[i]) / D[i], b = (s - O[i]) / D[i]; if (a > b) [a, b] = [b, a]; tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); }
    if (tmin > tmax) return null;
    let t = tmin + 1e-4, cell = [0, 1, 2].map(i => Math.min(s - 1, Math.max(0, Math.floor(O[i] + D[i] * t)))), prev = null;
    const step = D.map(v => v > 0 ? 1 : -1), tD = D.map(v => Math.abs(1 / (v || 1e-9))), tM = [0, 1, 2].map(i => { const nb = D[i] > 0 ? cell[i] + 1 : cell[i]; return (nb - (O[i] + D[i] * t)) / (D[i] || 1e-9) + t; });
    for (let n = 0; n < s * 3 + 3; n++) {
      if (cell.some(v => v < 0 || v >= s)) break;
      if (at(m, cell[0], cell[1], cell[2]) && (layer < 0 || cell[1] <= layer)) return { hit: cell, prev };
      prev = cell.slice();
      const k = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
      cell[k] += step[k]; tM[k] += tD[k];
    }
    // nothing hit: the floor (or the current layer)
    const fy = layer < 0 ? 0 : layer; if (Math.abs(D[1]) > 1e-6) { const tt = (fy - O[1]) / D[1]; if (tt > 0) { const x = Math.floor(O[0] + D[0] * tt), z = Math.floor(O[2] + D[2] * tt); if (x >= 0 && z >= 0 && x < s && z < s) return { hit: null, prev: [x, fy, z] }; } }
    return null;
  }
  const put = (cell, v) => { setV(m, cell[0], cell[1], cell[2], v); if (mirror) setV(m, m.s - 1 - cell[0], cell[1], cell[2], v); };
  function act(ev) {
    const h = pick(ev); if (!h) return false;
    const t = ev.button === 2 ? 'del' : tool;
    if (t === 'pick') { if (h.hit) { color = at(m, ...h.hit); palHtml(); setTool('add'); } return true; }
    snap();
    if (t === 'add' && h.prev) put(h.prev, color);
    else if (t === 'del' && h.hit) put(h.hit, 0);
    else if (t === 'paint' && h.hit) put(h.hit, color);
    else if (t === 'fill' && h.hit) { const y = h.hit[1], from = at(m, ...h.hit); for (let z = 0; z < m.s; z++) for (let x = 0; x < m.s; x++) if (at(m, x, y, z) === from) setV(m, x, y, z, color); }
    else { undo.pop(); return true; }
    rebuild(); save(); return true;
  }
  let drag = null;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch {} drag = { x: e.clientX, y: e.clientY, moved: false, b: e.button, e }; });
  cv.addEventListener('pointermove', e => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4 || drag.moved) { drag.moved = true; cam.yaw -= dx * 0.01; cam.pitch = Math.max(-0.2, Math.min(1.45, cam.pitch + dy * 0.01)); drag.x = e.clientX; drag.y = e.clientY; } return; }
    hover = pick(e);
  });
  cv.addEventListener('pointerup', e => { if (drag && !drag.moved) act(Object.assign({}, { clientX: e.clientX, clientY: e.clientY, button: drag.b })); drag = null; });
  cv.addEventListener('pointerleave', () => hover = null);
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(m.s * 0.9, Math.min(m.s * 5, (cam.dist || m.s * 2.1) * Math.pow(1.0012, e.deltaY))); }, { passive: false });
  root.addEventListener('keydown', e => e.stopPropagation());
  root.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tool]'); if (tb) { setTool(tb.dataset.tool); return; }
    const cb = e.target.closest('[data-col]'); if (cb) { color = +cb.dataset.col; palHtml(); if (tool === 'del' || tool === 'pick') setTool('add'); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const k = a.dataset.act;
    if (k === 'undo' && undo.length) { redo.push(m.d); m.d = undo.pop(); rebuild(); save(); }
    else if (k === 'redo' && redo.length) { undo.push(m.d); m.d = redo.pop(); rebuild(); save(); }
    else if (k === 'clear') { snap(); m.d = '0'.repeat(m.s ** 3); rebuild(); save(); }
    else if (k === 'lup' || k === 'ldn') { layer = k === 'lup' ? (layer < 0 ? -1 : layer + 1 >= m.s ? -1 : layer + 1) : (layer < 0 ? m.s - 1 : Math.max(0, layer - 1)); q('.md-ln').textContent = layer < 0 ? 'all' : 'layer ' + (layer + 1); }
    else if (k === 'usepick' && ctx.useOn) ctx.useOn(m.id, q('.md-view2').value, () => useHtml(), q('.md-anim').value);
    else if (k === 'ai') {
      if (!ctx.askAI) return; const want = prompt('Describe a small 3D model (a castle tower, a red car, a cat…):', ''); if (!want) return;
      q('.md-stat').textContent = '✨ Building…';
      try {
        const txt = await ctx.askAI(`Design a voxel model of: ${want}. Grid is ${m.s}x${m.s}x${m.s} (x 0-${m.s - 1} left→right, y 0-${m.s - 1} bottom→top, z 0-${m.s - 1} front→back). Reply with ONLY JSON: {"boxes":[[x0,y0,z0,x1,y1,z1,"#rrggbb"], ...]} using 5 to 40 boxes (inclusive corners). Make it recognisable and centred, standing on y=0.`);
        const j = JSON.parse((/\{[\s\S]*\}/.exec(String(txt)) || ['{}'])[0]); const bx = (j.boxes || []).slice(0, 80);
        if (!bx.length) throw new Error('The AI didn’t send any boxes — try again');
        snap(); m.d = '0'.repeat(m.s ** 3);
        for (const b of bx) { const col = /^#[0-9a-f]{6}$/i.test(b[6]) ? b[6].toLowerCase() : '#9ca3af'; let ci = m.p.indexOf(col) + 1; if (!ci) { if (m.p.length < 24) { m.p.push(col); ci = m.p.length; } else ci = nearest(col); }
          const [x0, y0, z0, x1, y1, z1] = b.slice(0, 6).map(v => Math.max(0, Math.min(m.s - 1, Math.round(+v || 0))));
          for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) setV(m, x, y, z, ci); }
        palHtml(); rebuild(); save();
      } catch (er) { q('.md-stat').textContent = '⚠ ' + er.message; }
    }
  });
  const nearest = col => { const [r, g, b] = hexRgb(col); let best = 1, bd = 1e9; m.p.forEach((c, i) => { const [r2, g2, b2] = hexRgb(c), dd = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (dd < bd) { bd = dd; best = i + 1; } }); return best; };
  q('.md-name').oninput = e => { m.name = e.target.value.slice(0, 30); save(); };
  q('.md-mirror').onchange = e => mirror = e.target.checked;
  q('.md-col').onchange = e => { const c = e.target.value; if (!m.p.includes(c)) { if (m.p.length >= 24) m.p[color - 1] = c; else m.p.push(c); } color = m.p.indexOf(c) + 1; palHtml(); save(); };
  q('.md-tpl').onchange = e => { const t = e.target.value; e.target.value = ''; if (!t) return; snap(); const n = t === 'blank' ? blank(m.s) : template(t, m.s); m.p = n.p; m.d = n.d; palHtml(); rebuild(); save(); };
  q('.md-size').onchange = e => { const ns = +e.target.value; snap(); const old = m, n = blank(ns); n.p = old.p; for (let y = 0; y < Math.min(ns, old.s); y++) for (let z = 0; z < Math.min(ns, old.s); z++) for (let x = 0; x < Math.min(ns, old.s); x++) { const v = at(old, x, y, z); if (v) setV(n, x, y, z, v); } m.s = ns; m.d = n.d; undo = []; rebuild(); save(); };
  palHtml(); setTool('add'); rebuild(); drawPrev(); useHtml();
  let raf = 0, alive = true;
  const loop = () => {
    if (!alive) return; raf = requestAnimationFrame(loop); if (!R || !cv.isConnected) return;
    R.begin({ eye: eyeOf(), yaw: cam.yaw, pitch: -cam.pitch, fov: 0.9, far: 200 }, { sky: '#0f1222', fog: [400, 600], amb: [0.62, 0.62, 0.68], sun: [0.5, 1, 0.7], sunCol: [0.55, 0.52, 0.48] });
    if (mesh) R.draw(mesh);
    if (hover && (hover.prev || hover.hit)) { const c = tool === 'add' ? hover.prev : hover.hit || hover.prev; if (c) { const s = m.s; R.cube(GL3D.M.chain(GL3D.M.T(c[0] - s / 2 + 0.5, c[1] + 0.5, s / 2 - c[2] - 0.5), GL3D.M.S(1.04)), tool === 'del' ? [1, 0.3, 0.3] : [1, 1, 0.5], 0.35, 0.5); } }
    if (layer >= 0) { const s = m.s; R.cube(GL3D.M.chain(GL3D.M.T(0, layer + 0.02, 0), GL3D.M.S(s, 0.02, s)), [0.3, 0.8, 1], 0.25, 0.4); }
    R.end();
  };
  loop();
  return { destroy() { alive = false; cancelAnimationFrame(raf); if (R && mesh) R.free(mesh); }, get model() { return m; } };
}
window.MakerModels = { render2D, boxes, template, TEMPLATES, editor, clean, blank };
})();

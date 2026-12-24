/* Playing-field parts for top-down ball games (Neon Soccer, Puck Rush).
   An arena is plain data: `solids` (things that block) and `zones` (ground that changes how you move).
   Everything that moves is a function of the match clock, so an online guest only needs the clock.
   solids: bump{x,y,r} bar{x1,y1,x2,y2,w} block{x,y,w,h} crate{x,y,w,h,hp} spin{x,y,len,w,sp,ph}
           slide{x1,y1,x2,y2,w,dx,dy,per,ph} gate{x1,y1,x2,y2,w,per,on,ph}
   zones:  mud ice boost{vx,vy} belt{vx,vy} wind{vx,vy,per} pull{x,y,r,f} roof, all {x,y,w,h}; port{x,y,r,to} */
(() => {
'use strict';
const F = window.SJField = {}, TAU = Math.PI * 2;
const cl = (v, a, b) => v < a ? a : v > b ? b : v;

/* where every solid is at time t */
const place = (s, t) => {
  if (s.k === 'bump') return { x1: s.x, y1: s.y, x2: s.x, y2: s.y, w: s.r, vx: 0, vy: 0, om: 0, cx: s.x, cy: s.y };
  if (s.k === 'block' || s.k === 'crate') return { box: true, x1: s.x, y1: s.y, x2: s.x + s.w, y2: s.y + s.h, w: 0, vx: 0, vy: 0, om: 0, cx: s.x + s.w / 2, cy: s.y + s.h / 2 };
  if (s.k === 'spin') { const a = (s.ph || 0) + t * s.sp, c = Math.cos(a) * s.len, d = Math.sin(a) * s.len; return { x1: s.x - c, y1: s.y - d, x2: s.x + c, y2: s.y + d, w: s.w, vx: 0, vy: 0, om: s.sp, cx: s.x, cy: s.y }; }
  if (s.k === 'slide') { const w = TAU / s.per, a = t * w + (s.ph || 0), o = Math.sin(a), v = Math.cos(a) * w; return { x1: s.x1 + s.dx * o, y1: s.y1 + s.dy * o, x2: s.x2 + s.dx * o, y2: s.y2 + s.dy * o, w: s.w, vx: s.dx * v, vy: s.dy * v, om: 0, cx: 0, cy: 0 }; }
  return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, w: s.w, vx: 0, vy: 0, om: 0, cx: 0, cy: 0, off: s.k === 'gate' && !F.gateShut(s, t) };
};
F.gateShut = (s, t) => ((t + (s.ph || 0)) % s.per) < s.per * s.on;
F.at = (A, t) => {
  if (A._t === t && A._l) return A._l;
  A._t = t; A._l = (A.solids || []).map((s, i) => { const c = place(s, t); c.s = s; c.i = i; return c; });
  return A._l;
};
F.fresh = A => (A.solids || []).map(s => s.k === 'crate' ? s.hp || 1 : 1);

const near = (c, x, y) => {
  if (c.box) return [cl(x, c.x1, c.x2), cl(y, c.y1, c.y2)];
  const dx = c.x2 - c.x1, dy = c.y2 - c.y1, l = dx * dx + dy * dy, k = l ? cl(((x - c.x1) * dx + (y - c.y1) * dy) / l, 0, 1) : 0;
  return [c.x1 + dx * k, c.y1 + dy * k];
};
/* keep a round thing out of the solids; `e` = bounciness, cb(solid, speed) on every knock */
F.push = (o, r, A, t, hp, e, cb) => {
  for (const c of F.at(A, t)) {
    if (c.off || (hp && hp[c.i] <= 0)) continue;
    const [px, py] = near(c, o.x, o.y); let nx = o.x - px, ny = o.y - py, d = Math.hypot(nx, ny); const m = r + c.w;
    if (d >= m) continue;
    if (d < 1e-6) {   // centre inside a block: leave by the nearest side
      if (c.box) { const s = [o.x - c.x1, c.x2 - o.x, o.y - c.y1, c.y2 - o.y], k = s.indexOf(Math.min(...s)); nx = [-1, 1, 0, 0][k]; ny = [0, 0, -1, 1][k]; o.x = k === 0 ? c.x1 - m : k === 1 ? c.x2 + m : o.x; o.y = k === 2 ? c.y1 - m : k === 3 ? c.y2 + m : o.y; }
      else { nx = 0; ny = o.y < A.H / 2 ? 1 : -1; o.y = py + ny * m; }
    } else { nx /= d; ny /= d; o.x = px + nx * m; o.y = py + ny * m; }
    const sx = c.vx - c.om * (py + ny * c.w - c.cy), sy = c.vy + c.om * (px + nx * c.w - c.cx);
    const rv = (o.vx - sx) * nx + (o.vy - sy) * ny;
    if (rv < 0) { const k = 1 + (e > 0 && c.s.k === 'bump' ? 1.2 : e); o.vx -= k * rv * nx; o.vy -= k * rv * ny; }
    if (cb) cb(c, Math.max(0, -rv));
  }
};
F.inside = (z, x, y) => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
F.windNow = (z, t) => z.per ? Math.sin(t * TAU / z.per) : 1;
/* ground effects on one thing for dt seconds; returns {mud, ice} so the caller can change its own grip */
const out = { mud: false, ice: false };
F.ground = (o, dt, A, t, heavy) => {
  out.mud = out.ice = false;
  for (const z of A.zones || []) {
    if (z.k === 'pull') { const dx = z.x - o.x, dy = z.y - o.y, d = Math.hypot(dx, dy); if (d < z.r && d > 4) { const f = z.f * (1 - d / z.r) * dt * (heavy ? .4 : 1); o.vx += dx / d * f - dy / d * f * .5; o.vy += dy / d * f + dx / d * f * .5; } continue; }
    if (z.k === 'port' || z.k === 'roof' || !F.inside(z, o.x, o.y)) continue;
    if (z.k === 'mud') out.mud = true;
    else if (z.k === 'ice') out.ice = true;
    else if (z.k === 'belt') { o.x += z.vx * dt; o.y += z.vy * dt; }
    else if (z.k === 'boost') { o.vx += z.vx * dt; o.vy += z.vy * dt; }
    else if (z.k === 'wind') { const w = F.windNow(z, t) * (heavy ? .35 : 1); o.vx += z.vx * w * dt; o.vy += z.vy * w * dt; }
  }
  return out;
};
F.portal = (o, r, A, t) => {
  if (o.pt > t) return false;
  const z = A.zones || [];
  for (const p of z) if (p.k === 'port' && Math.hypot(o.x - p.x, o.y - p.y) < p.r) {
    const q = z.find(b => b.k === 'port' && b.id === p.to); if (!q) continue;
    const s = Math.max(120, Math.hypot(o.vx, o.vy)), a = Math.atan2(o.vy, o.vx); o.vx = Math.cos(a) * s; o.vy = Math.sin(a) * s; o.x = q.x; o.y = q.y; o.pt = t + .7; return true;
  }
  return false;
};

/* ---------- finding a way round ---------- */
F.clear = (A, x1, y1, x2, y2, r, t, hp) => {
  const l = F.at(A, t); if (!l.length) return true;
  const d = Math.hypot(x2 - x1, y2 - y1), n = Math.ceil(d / 14);
  for (let i = 1; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
    for (const c of l) { if (c.off || (hp && hp[c.i] <= 0)) continue; const [px, py] = near(c, x, y); if (Math.hypot(x - px, y - py) < r + c.w) return false; }
  }
  return true;
};
const C = 22;
F.steer = (A, x, y, tx, ty, r, t, hp, box) => {
  if (F.clear(A, x, y, tx, ty, r, t, hp)) return [tx, ty];
  const nx = Math.ceil((box[2] - box[0]) / C), ny = Math.ceil((box[3] - box[1]) / C), l = F.at(A, t), N = nx * ny;
  const wall = new Uint8Array(N), from = new Int32Array(N).fill(-1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = box[0] + (i + .5) * C, cy = box[1] + (j + .5) * C;
    for (const c of l) { if (c.off || (hp && hp[c.i] <= 0)) continue; const [px, py] = near(c, cx, cy); if (Math.hypot(cx - px, cy - py) < r + c.w - 3) { wall[j * nx + i] = 1; break; } }
  }
  const cell = (a, b) => cl(Math.floor((b - box[1]) / C), 0, ny - 1) * nx + cl(Math.floor((a - box[0]) / C), 0, nx - 1);
  const s = cell(x, y), g = cell(tx, ty), q = [g]; from[g] = g;
  for (let h = 0; h < q.length && from[s] < 0; h++) {
    const c = q[h], ci = c % nx, cj = c / nx | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = ci + dx, b = cj + dy; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const k = b * nx + a; if (from[k] >= 0 || (wall[k] && k !== s)) continue; from[k] = c; q.push(k); }
  }
  if (from[s] < 0) return [tx, ty];
  let c = s, bx = tx, by = ty;
  for (let i = 0; i < 14 && c !== g; i++) { c = from[c]; const cx = box[0] + (c % nx + .5) * C, cy = box[1] + ((c / nx | 0) + .5) * C; if (i > 0 && !F.clear(A, x, y, cx, cy, r - 3, t, hp)) break; bx = cx; by = cy; }
  return [bx, by];
};

/* ---------- drawing ---------- */
const arrow = (g, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-s, -s); g.lineTo(0, 0); g.lineTo(-s, s); g.stroke(); g.restore(); };
/* painted once with the pitch */
F.floor = (g, A) => {
  for (const z of A.zones || []) {
    if (z.k === 'mud') {
      g.fillStyle = A.mudCol || (A.light ? '#a8845a' : '#3b2612'); g.beginPath(); g.roundRect(z.x, z.y, z.w, z.h, Math.min(z.w, z.h) * .35); g.fill();
      g.fillStyle = A.light ? 'rgba(70,40,10,.25)' : 'rgba(0,0,0,.35)'; for (let i = 0; i < z.w * z.h / 900; i++) { const a = (i * 97.13) % 1000 / 1000, b = (i * 57.77) % 1000 / 1000; g.beginPath(); g.ellipse(z.x + 14 + a * (z.w - 28), z.y + 10 + b * (z.h - 20), 9, 4, a * 3, 0, 7); g.fill(); }
    } else if (z.k === 'ice') {
      const l = g.createLinearGradient(z.x, z.y, z.x + z.w, z.y + z.h); l.addColorStop(0, 'rgba(165,243,252,.34)'); l.addColorStop(.5, 'rgba(224,242,254,.16)'); l.addColorStop(1, 'rgba(125,211,252,.34)'); g.fillStyle = l; g.beginPath(); g.roundRect(z.x, z.y, z.w, z.h, 18); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 7; i++) { const a = (i * 31 % 17) / 17, b = (i * 13 % 11) / 11; g.beginPath(); g.moveTo(z.x + a * z.w, z.y + b * z.h * .8); g.lineTo(z.x + a * z.w * .9 + 26, z.y + b * z.h * .8 + 18); g.stroke(); }
    } else if (z.k === 'belt') { g.fillStyle = A.light ? '#94a3b8' : '#1e293b'; g.fillRect(z.x, z.y, z.w, z.h); g.strokeStyle = '#facc15'; g.lineWidth = 2; g.strokeRect(z.x, z.y, z.w, z.h); }
    else if (z.k === 'boost') { g.fillStyle = 'rgba(34,211,238,.16)'; g.fillRect(z.x, z.y, z.w, z.h); }
    else if (z.k === 'pull') { const l = g.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r); l.addColorStop(0, 'rgba(168,85,247,.6)'); l.addColorStop(1, 'rgba(168,85,247,0)'); g.fillStyle = l; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.fill(); }
  }
};
/* every frame, under the players */
F.draw = (g, A, t, hp) => {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const z of A.zones || []) {
    if (z.k === 'belt' || z.k === 'boost') {
      const a = Math.atan2(z.vy, z.vx), hor = Math.abs(z.vx) > Math.abs(z.vy), L = hor ? z.w : z.h, sp = z.k === 'belt' ? Math.hypot(z.vx, z.vy) : 160, sg = Math.sign(hor ? z.vx : z.vy), st = 46, o = ((t * sp * sg) % st + st) % st;
      g.strokeStyle = z.k === 'belt' ? 'rgba(250,204,21,.55)' : 'rgba(103,232,249,.75)'; g.lineWidth = 4;
      for (let d = o; d < L; d += st) if (d > 12 && d < L - 12) arrow(g, hor ? z.x + d : z.x + z.w / 2, hor ? z.y + z.h / 2 : z.y + d, a, Math.min(12, (hor ? z.h : z.w) * .28));
    } else if (z.k === 'wind') {
      const w = F.windNow(z, t); g.strokeStyle = `rgba(226,232,240,${.08 + .25 * Math.abs(w)})`; g.lineWidth = 2;
      for (let i = 0; i < 16; i++) { const hor = Math.abs(z.vx) > Math.abs(z.vy), u = ((i * .618 + t * .35 * Math.sign(w * (hor ? z.vx : z.vy))) % 1 + 1) % 1, v = (i * .377) % 1, x = z.x + (hor ? u : v) * z.w, y = z.y + (hor ? v : u) * z.h, l = 46 * Math.abs(w); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hor ? l : 0), y + (hor ? 0 : l)); g.stroke(); }
    } else if (z.k === 'pull') { g.strokeStyle = 'rgba(216,180,254,.55)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const r = z.r * (1 - ((t * .5 + i / 3) % 1)); g.beginPath(); g.arc(z.x, z.y, r, t * 2 + i, t * 2 + i + 4); g.stroke(); } }
    else if (z.k === 'port') { g.strokeStyle = z.col || '#a78bfa'; g.fillStyle = 'rgba(10,6,30,.85)'; g.lineWidth = 5; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.fill(); g.stroke(); g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(z.x, z.y, z.r * (.3 + i * .2), t * (3 - i) + i, t * (3 - i) + i + 3.4); g.stroke(); } }
  }
  for (const c of F.at(A, t)) {
    const s = c.s; if (hp && hp[c.i] <= 0) continue;
    if (s.k === 'bump') { const p = 1 + .04 * Math.sin(t * 5 + c.i); g.fillStyle = '#7e22ce'; g.beginPath(); g.arc(s.x, s.y + 3, s.r, 0, 7); g.fill(); g.fillStyle = '#f0abfc'; g.beginPath(); g.arc(s.x, s.y, s.r * p, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(s.x, s.y, s.r * .6 * p, 0, 7); g.stroke(); continue; }
    if (c.box) {
      const cr = s.k === 'crate';
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(s.x + 4, s.y + 6, s.w, s.h);
      g.fillStyle = cr ? '#b45309' : '#334155'; g.fillRect(s.x, s.y, s.w, s.h); g.fillStyle = cr ? '#d97706' : '#475569'; g.fillRect(s.x, s.y, s.w, Math.min(8, s.h * .3));
      g.strokeStyle = cr ? '#78350f' : '#94a3b8'; g.lineWidth = 2; g.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      if (cr) { g.beginPath(); g.moveTo(s.x + 3, s.y + 3); g.lineTo(s.x + s.w - 3, s.y + s.h - 3); if (hp && hp[c.i] < (s.hp || 1)) { g.moveTo(s.x + s.w - 3, s.y + 5); g.lineTo(s.x + s.w * .4, s.y + s.h * .5); g.lineTo(s.x + s.w * .5, s.y + s.h - 3); } g.stroke(); }
      continue;
    }
    const line = (col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(c.x1, c.y1); g.lineTo(c.x2, c.y2); g.stroke(); };
    if (s.k === 'gate') {
      const soon = !c.off || F.gateShut(s, t + .6);
      if (c.off) { g.setLineDash([4, 12]); line(soon ? 'rgba(251,113,133,.8)' : 'rgba(148,163,184,.4)', 3); g.setLineDash([]); } else { line('#881337', c.w * 2 + 2); line('#fb7185', c.w * 1.2); }
      for (const [x, y] of [[c.x1, c.y1], [c.x2, c.y2]]) { g.fillStyle = '#475569'; g.beginPath(); g.arc(x, y, c.w + 3, 0, 7); g.fill(); }
      continue;
    }
    const mv = s.k !== 'bar', col = s.k === 'spin' ? '#f59e0b' : s.k === 'slide' ? '#38bdf8' : '#64748b';
    g.save(); g.translate(3, 5); line('rgba(0,0,0,.35)', c.w * 2); g.restore(); line('#0f172a', c.w * 2 + 2); line(col, c.w * 2 - 2); line('rgba(255,255,255,.28)', c.w * .7);
    if (s.k === 'spin') { g.fillStyle = '#0f172a'; g.beginPath(); g.arc(s.x, s.y, c.w + 5, 0, 7); g.fill(); g.fillStyle = '#fde68a'; g.beginPath(); g.arc(s.x, s.y, c.w * .7, 0, 7); g.fill(); }
    if (mv && s.k === 'slide') { g.strokeStyle = 'rgba(56,189,248,.25)'; g.lineWidth = 2; g.setLineDash([3, 9]); const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2; g.beginPath(); g.moveTo(mx - s.dx, my - s.dy); g.lineTo(mx + s.dx, my + s.dy); g.stroke(); g.setLineDash([]); }
  }
};
/* every frame, over the players: roofs you play under in the half-dark */
F.roof = (g, A, t) => {
  for (const z of A.zones || []) if (z.k === 'roof') {
    g.fillStyle = 'rgba(8,10,20,.72)'; g.fillRect(z.x, z.y, z.w, z.h);
    const hor = z.w > z.h, n = Math.max(2, Math.round((hor ? z.w : z.h) / 70));
    for (let i = 0; i < n; i++) { const on = Math.sin(t * 3 - i * .9) > 0, x = hor ? z.x + (i + .5) * z.w / n : z.x + z.w / 2, y = hor ? z.y + z.h / 2 : z.y + (i + .5) * z.h / n; g.fillStyle = on ? 'rgba(253,224,71,.3)' : 'rgba(253,224,71,.08)'; g.beginPath(); g.arc(x, y, 26, 0, 7); g.fill(); g.fillStyle = on ? '#fde047' : '#713f12'; g.fillRect(x - 5, y - 2, 10, 4); }
    g.strokeStyle = 'rgba(148,163,184,.7)'; g.lineWidth = 3; g.strokeRect(z.x, z.y, z.w, z.h);
  }
};
/* turn the pieces of one half round the centre, so both sides get exactly the same field */
F.twin = (W, H, l) => l.concat(l.map(s => {
  const o = { ...s };
  if ('x1' in s) { o.x1 = W - s.x1; o.x2 = W - s.x2; o.y1 = H - s.y1; o.y2 = H - s.y2; }
  if ('x' in s) { const b = 'w' in s && 'h' in s; o.x = W - s.x - (b ? s.w : 0); o.y = H - s.y - (b ? s.h : 0); }
  if ('dx' in s) { o.dx = -s.dx; o.dy = -s.dy; }
  if ('vx' in s) { o.vx = -s.vx; o.vy = -s.vy; }
  if ('id' in s) { o.id = s.id + "'"; o.to = s.to + "'"; }
  return o;
}));
})();

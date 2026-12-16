/* ================= renderer + world meshes ================= */
const canvas = $('gl');
let R = null;
try { R = GL3D.create(canvas, { maxDpr: 1.5 }); } catch (e) { console.warn('3D unavailable', e); }
const M = GL3D.M;
const I = GL3D.Input(canvas, { lock: false });
let PK = null, MESH = null, parkId = 'fresh';
const hexc = GL3D.hex;
/** a vertex: position, normal, colour */
const pv = (arr, p, n, c) => arr.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]);
/** a triangle with per-vertex normals, wound to face up (ground) */
function triN(arr, a, b, c, na, nb, nc, ca, cb, cc) {
  const cr = V.cross(V.sub(b, a), V.sub(c, a));
  if (cr[1] < 0) { pv(arr, a, na, ca); pv(arr, c, nc, cc); pv(arr, b, nb, cb); } else { pv(arr, a, na, ca); pv(arr, b, nb, cb); pv(arr, c, nc, cc); }
}
/** an oriented box: centre, three half-axis vectors */
function obox(arr, c, ex, ey, ez, col) {
  col = typeof col === 'string' ? hexc(col) : col;
  const P = (sx, sy, sz) => [c[0] + ex[0] * sx + ey[0] * sy + ez[0] * sz, c[1] + ex[1] * sx + ey[1] * sy + ez[1] * sz, c[2] + ex[2] * sx + ey[2] * sy + ez[2] * sz];
  const F = [[ex, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [V.mul(ex, -1), [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]], [ey, [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [V.mul(ey, -1), [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]], [ez, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [V.mul(ez, -1), [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]];
  for (const [n0, q] of F) { const n = V.norm(n0), v = q.map(s => P(...s)); GL3D.tri(arr, v[0], v[1], v[2], n, col); GL3D.tri(arr, v[0], v[2], v[3], n, col); }
}
function snowCol(rel, d, row) {
  const def = PK.secAt(d), inC = Math.abs(rel) < PK.W;
  let c = inC ? (row & 1 ? [0.925, 0.948, 0.975] : [0.955, 0.972, 0.99]) : [0.97, 0.982, 1];
  if (def.night) c = [c[0] * 0.92, c[1] * 0.94, c[2]];
  if (def.powder && !inC) c = [1, 1, 1];
  if (Math.abs(d - PK.L) < 1.2 && inC) c = [0.86, 0.2, 0.25];   // the finish line
  return c;
}
function xOffsets(dense) {
  const W = PK.W, xs = [];
  if (dense) { for (let x = -W - 64; x < -(PK.pipe.wb + PK.pipe.R + 4); x += 6) xs.push(x); for (let x = -(PK.pipe.wb + PK.pipe.R + 4); x <= PK.pipe.wb + PK.pipe.R + 4; x += 0.8) xs.push(x); for (let x = PK.pipe.wb + PK.pipe.R + 10; x <= W + 64; x += 6) xs.push(x); }
  else { for (let x = -W - 64; x < -W; x += 6) xs.push(x); for (let x = -W; x <= W; x += 3) xs.push(x); for (let x = W + 6; x <= W + 64; x += 6) xs.push(x); }
  return xs;
}
function terrainChunk(d0, d1) {
  const arr = [], pz = PK.pipe && d0 < PK.pipe.d1 + 20 && d1 > PK.pipe.d0 - 20, step = pz ? 1.4 : 3.5, xs = xOffsets(pz);
  let row = 0;
  for (let d = d0; d < d1 - 0.01; d += step, row++) {
    const d2 = Math.min(d + step, d1), c0 = PK.cx(d), c1 = PK.cx(d2);
    const pts0 = xs.map(x => { const X = c0 + x; return [X, PK.hBase(X, -d), -d]; }), pts1 = xs.map(x => { const X = c1 + x; return [X, PK.hBase(X, -d2), -d2]; });
    const n0 = pts0.map(p => nrmBase(p[0], p[2])), n1 = pts1.map(p => nrmBase(p[0], p[2]));
    for (let i = 0; i < xs.length - 1; i++) {
      const ca = snowCol(xs[i], d, row), cb = snowCol(xs[i + 1], d, row), cc = snowCol(xs[i + 1], d2, row), cd = snowCol(xs[i], d2, row);
      triN(arr, pts0[i], pts0[i + 1], pts1[i + 1], n0[i], n0[i + 1], n1[i + 1], ca, cb, cc);
      triN(arr, pts0[i], pts1[i + 1], pts1[i], n0[i], n1[i + 1], n1[i], ca, cc, cd);
    }
  }
  return R.mesh(arr);
}
const nrmBase = (x, z) => { const e = 0.6; return V.norm([PK.hBase(x - e, z) - PK.hBase(x + e, z), 2 * e, PK.hBase(x, z - e) - PK.hBase(x, z + e)]); };
function kickerMesh(k) {
  const arr = [], len = k.Lr + k.T + k.Ll, lip = hexc(k.lip), half = k.w / 2 + 2.5;
  for (let t = 0; t < len - 0.01; t += 0.4) {
    const t2 = Math.min(t + 0.4, len), d = k.d0 + t, d2 = k.d0 + t2;
    for (let x = -half; x < half - 0.01; x += 0.5) {
      const P = (tt, xx) => { const dd = k.d0 + tt, X = PK.cx(dd) + k.x + xx; return [X, PK.h(X, -dd) + 0.04, -dd]; };
      const N = p => PK.normal(p[0], p[2]);
      const col = tt => tt > k.Lr - 0.6 && tt <= k.Lr ? lip : tt < k.Lr ? (k.ramp ? [0.82, 0.86, 0.92] : [1, 1, 1]) : tt < k.Lr + k.T ? [0.94, 0.96, 0.99] : [0.965, 0.978, 0.995];
      const a = P(t, x), b = P(t, x + 0.5), c = P(t2, x + 0.5), e = P(t2, x);
      triN(arr, a, b, c, N(a), N(b), N(c), col(t), col(t), col(t2)); triN(arr, a, c, e, N(a), N(c), N(e), col(t), col(t2), col(t2));
    }
  }
  return R.mesh(arr);
}
function railGeo(arr, r) {
  const u = V.norm(V.sub(r.b, r.a)), len = V.len(V.sub(r.b, r.a)), c = V.mul(V.add(r.a, r.b), 0.5);
  const s = V.norm(V.cross(u, [0, 1, 0])), w = V.cross(s, u);
  if (r.box) { obox(arr, V.add(c, V.mul(w, -0.06)), V.mul(u, len / 2), V.mul(w, 0.06), V.mul(s, r.w), r.col); obox(arr, V.add(c, V.mul(w, -0.3)), V.mul(u, len / 2), V.mul(w, 0.2), V.mul(s, r.w * 0.92), '#475569'); }
  else obox(arr, V.add(c, V.mul(w, -0.04)), V.mul(u, len / 2 + 0.03), V.mul(w, 0.045), V.mul(s, 0.045), r.col);
  for (let t = 0.08; t < 1; t += Math.max(0.12, 2.6 / len)) {   // supports down into the snow
    const p = V.add(r.a, V.mul(V.sub(r.b, r.a), t)), g = PK.hBase(p[0], p[2]), top = p[1] - (r.box ? 0.45 : 0.08);
    if (top > g) obox(arr, [p[0], (top + g) / 2 - 0.1, p[2]], [0.05, 0, 0], [0, (top - g) / 2 + 0.1, 0], [0, 0, 0.05], '#64748b');
  }
}
function treeGeo(arr, t) {
  const s = t.s, x = t.x, y = t.y, z = t.z, g = PK.secAt(-t.z).id === 'wilds' ? ['#14532d', '#166534', '#15803d'] : ['#1f5135', '#256b43', '#2f7d50'];
  GL3D.pushBox(arr, x - 0.18 * s, y - 0.5, z - 0.18 * s, x + 0.18 * s, y + 1.1 * s, z + 0.18 * s, '#5b3a22');
  GL3D.pushCone(arr, x, y + 0.7 * s, z, 1.7 * s, 2.5 * s, g[0], 6); GL3D.pushCone(arr, x, y + 2.1 * s, z, 1.3 * s, 2.2 * s, g[1], 6);
  GL3D.pushCone(arr, x, y + 3.4 * s, z, 0.9 * s, 1.9 * s, g[2], 6); GL3D.pushCone(arr, x, y + 4.5 * s, z, 0.42 * s, 0.85 * s, '#f1f5f9', 6);
}
function buildMeshes() {
  if (!R) return;
  if (MESH) { for (const m of [...MESH.ground.map(c => c.m), ...MESH.trees.map(c => c.m), ...MESH.kick.map(c => c.m), ...MESH.decor.map(c => c.m)]) R.free(m); }
  MESH = { ground: [], trees: [], kick: [], decor: [] }; PK.lift = []; PK.lights = [];
  MESH.job = null; for (const _ of meshRange(-40, PK.def.endless ? PK.L : PK.L + 90, { kick: PK.kick, rails: PK.rails, trees: PK.trees, rocks: PK.rocks }, true));
}
/** build the meshes for metres D0..D1 (Unlimited calls this again for each new stretch of mountain) */
function* meshRange(D0, D1, part, first) {
  const ground = MESH.ground, trees = MESH.trees, endless = PK.def.endless;
  for (let d = D0; d < D1; d += 120) { ground.push({ d0: d, d1: Math.min(d + 120, D1), m: terrainChunk(d, Math.min(d + 120, D1)) }); yield; }
  for (const k of part.kick) MESH.kick.push({ d0: k.d0, d1: k.d0 + k.Lr + k.T + k.Ll, m: kickerMesh(k) });
  yield;
  const byChunk = new Map();
  for (const t of part.trees) { const ci = Math.floor(-t.z / 150); if (!byChunk.has(ci)) byChunk.set(ci, []); treeGeo(byChunk.get(ci), t); }
  for (const r of part.rocks) { const arr = byChunk.get(Math.floor(r.d / 150)) || []; byChunk.set(Math.floor(r.d / 150), arr); GL3D.pushCone(arr, r.wx, r.y - 0.3, r.z, r.r * 1.3, r.r * 1.4, '#64748b', 5); GL3D.pushCone(arr, r.wx + 0.3, r.y - 0.3, r.z + 0.2, r.r, r.r * 0.9, '#475569', 5); }
  for (const [ci, arr] of byChunk) trees.push({ d0: ci * 150, d1: ci * 150 + 150, m: R.mesh(arr) });
  yield;
  // decor: rails, start gate, finish arch, flags, the lift line, floodlights
  const a = [], cx = PK.cx, h = PK.hBase, col = PK.def.col;
  for (const r of part.rails) railGeo(a, r);
  const arch = (d, c1, c2, label) => { const x = cx(d), y = h(x, -d), w = PK.W * 0.55; for (const s of [-1, 1]) obox(a, [x + s * w, y + 2.6, -d], [0.25, 0, 0], [0, 2.6, 0], [0, 0, 0.25], c1); obox(a, [x, y + 5.3, -d], [w + 0.4, 0, 0], [0, 0.55, 0], [0, 0, 0.18], c2); for (let i = -3; i <= 3; i++) obox(a, [x + i * w / 3.6, y + 5.3, -d + 0.2], [0.5, 0, 0], [0, 0.35, 0], [0, 0, 0.02], i & 1 ? '#ffffff' : c1); };
  if (first) arch(8, col[1], col[0]);
  if (!endless) arch(PK.L, '#991b1b', '#ef4444');
  else for (let d = Math.ceil(Math.max(D0, 1) / 500) * 500; d < D1; d += 500) arch(d, '#0e7490', '#22d3ee');   // a gate every 500 m
  for (let d = Math.max(30, Math.ceil((D0 - 30) / 45) * 45 + 30); d < Math.min(D1, PK.L); d += 45) for (const s of [-1, 1]) { const x = cx(d) + s * (PK.W + 1.5), y = h(x, -d); obox(a, [x, y + 1.1, -d], [0.04, 0, 0], [0, 1.1, 0], [0, 0, 0.04], '#e5e7eb'); obox(a, [x + s * 0.32, y + 1.9, -d], [0.3, 0, 0], [0, 0.2, 0], [0, 0, 0.02], s < 0 ? col[0] : '#f97316'); }
  if (first) {
    for (let d = -30; d < (endless ? 700 : PK.L + 60); d += 80) { const x = cx(d) + PK.W + 24, y = h(x, -d); obox(a, [x, y + 8, -d], [0.35, 0, 0], [0, 8, 0], [0, 0, 0.35], '#94a3b8'); obox(a, [x, y + 16, -d], [2.6, 0, 0], [0, 0.25, 0], [0, 0, 0.3], '#64748b'); PK.lift.push([x, y + 15.6, -d]); }
    for (let i = 0; i < PK.lift.length - 1; i++) for (const s of [-1.9, 1.9]) { const p = V.add(PK.lift[i], [s, 0, 0]), q = V.add(PK.lift[i + 1], [s, 0, 0]), u = V.sub(q, p), L = V.len(u), un = V.mul(u, 1 / L); obox(a, V.mul(V.add(p, q), 0.5), V.mul(un, L / 2), V.norm(V.cross(un, [1, 0, 0])).map(v => v * 0.03), [0.03, 0, 0], '#1f2937'); }
  }
  for (let d = Math.max(20, Math.ceil((D0 - 20) / 34) * 34 + 20); d < Math.min(D1, PK.L); d += 34) if (PK.secAt(d).night) for (const s of [-1, 1]) {
    const x = cx(d) + s * (PK.pipe && d > PK.pipe.d0 - 10 && d < PK.pipe.d1 + 10 ? PK.pipe.wb + PK.pipe.R + 3 : PK.W - 2), y = h(x, -d);
    obox(a, [x, y + 4.5, -d], [0.1, 0, 0], [0, 4.5, 0], [0, 0, 0.1], '#334155'); obox(a, [x - s * 0.4, y + 9, -d], [0.5, 0, 0], [0, 0.15, 0], [0, 0, 0.3], '#e2e8f0');
    PK.lights.push({ p: [x - s * 0.8, y + 8.6, -d], c: [1, 0.92, 0.75], r: 30 });
  }
  MESH.decor.push({ d0: D0 - 10, d1: D1 + 10, all: first, m: R.mesh(a) });
}
/** Unlimited: keep the mountain going ahead of the rider, and drop what's far behind */
function growMountain(riderD) {
  if (!PK || !PK.def.endless) return;
  if (R && MESH && MESH.job) { if (MESH.job.next().done) MESH.job = null; return; }   // one piece of mesh per frame: no stutter
  if (riderD > PK.L - 900) { const D0 = PK.L, part = PK.extend(600); if (R && MESH) MESH.job = meshRange(D0, PK.L, part, false); return; }
  if (!R || !MESH) return;
  const gone = c => c.d1 < riderD - 260 && !c.all;
  for (const key of ['ground', 'trees', 'kick', 'decor']) { const keep = []; for (const c of MESH[key]) { if (gone(c)) R.free(c.m); else keep.push(c); } MESH[key] = keep; }
  if (PK.lights.length > 80) PK.lights = PK.lights.filter(l => -l.p[2] > riderD - 260);
}

/* ================= rider ================= */
const G = 13, SUB = 1 / 120;
const SLMOD = { perfect: false, airG: 1, spin: 1, pop: 1, slope: 1, score: 1, lives: false };   // owner mod menu
const RD = { p: [0, 0, 0], v: [0, 0, 0], hd: 0, sw: false, st: 'ground', q: Q.id(), w: [0, 0, 0], crouch: 0, load: 0, popBoost: 0, lean: 0,
  air: null, rail: null, crashT: 0, butter: null, grab: null, landT: 0, spray: 0, onT: 0, lastLand: '' };
const groundQ = (hd, sw, n, lean = 0) => {
  let f = fwdOf(hd + (sw ? Math.PI : 0)); f = V.norm(V.sub(f, V.mul(n, V.dot(f, n))));
  const back = V.mul(f, -1), right = V.cross(n, back);
  let q = Q.basis(right, n, back); if (lean) q = Q.mul(q, Q.axis([0, 0, 1], lean)); return q;
};
function placeAtStart() {
  const s = PK.start; RD.p = [s[0], PK.h(s[0], s[2]), s[2]]; RD.v = [0, 0, -0.5]; RD.hd = 0; RD.sw = false; RD.st = 'ground'; RD.w = [0, 0, 0];
  RD.q = groundQ(0, false, PK.normal(RD.p[0], RD.p[2])); RD.air = RD.rail = RD.butter = null; RD.crouch = RD.load = 0; RD.crashT = 0;
}
/* input snapshot */
const IN = { l: 0, r: 0, up: 0, dn: 0, rl: 0, rr: 0, pop: 0, g: [0, 0, 0], butter: 0, chill: 0 };
let popRelAt = -9;
function readInput() {
  const k = I.keys, f = I.frame(), pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [], gp = pads[0];
  const ax = gp ? gp.axes : [0, 0], bt = gp ? gp.buttons.map(b => b.pressed || b.value > 0.5) : [];
  const sx = Math.abs(f.mx) > 0.25 ? f.mx : Math.abs(ax[0]) > 0.25 ? ax[0] : 0, sy = Math.abs(f.mz) > 0.3 ? f.mz : Math.abs(ax[1]) > 0.3 ? ax[1] : 0;
  const prevPop = IN.pop;
  IN.l = Math.max(k.KeyA ? 1 : 0, sx < 0 ? -sx : 0, bt[14] ? 1 : 0); IN.r = Math.max(k.KeyD ? 1 : 0, sx > 0 ? sx : 0, bt[15] ? 1 : 0);
  IN.up = Math.max(k.KeyW ? 1 : 0, sy < 0 ? -sy : 0, bt[12] ? 1 : 0); IN.dn = Math.max(k.KeyS ? 1 : 0, sy > 0 ? sy : 0, bt[13] ? 1 : 0);
  IN.rl = k.ArrowLeft || I.btn.rl || bt[4] ? 1 : 0; IN.rr = k.ArrowRight || I.btn.rr || bt[5] ? 1 : 0;
  IN.pop = k.Space || I.btn.pop || bt[0] ? 1 : 0; IN.chill = k.ArrowDown ? 1 : 0;
  IN.g = [k.ShiftLeft || k.ShiftRight || I.btn.g1 || bt[2] ? 1 : 0, k.KeyQ || I.btn.g2 || bt[3] ? 1 : 0, k.KeyE || bt[1] ? 1 : 0];
  IN.butter = k.KeyB || bt[6] ? 1 : 0;
  if (prevPop && !IN.pop) popRelAt = performance.now();
  if (bt[9] && !IN._start) { IN._start = 1; if (window.SLOPES_UI) SLOPES_UI.togglePause(); } if (!bt[9]) IN._start = 0;
}
const grabName = i => SV.gear['grab' + (i + 1)] || 'Mute';

function startAir(fromRail, manual) {
  const boost = manual != null ? manual : IN.pop || performance.now() - popRelAt < 260 ? Math.max(RD.load, 0.35) : 0;
  RD.popBoost = boost;
  if (boost && !fromRail && manual == null) { const n = PK.normal(RD.p[0], RD.p[2]); RD.v = V.add(RD.v, V.mul(n, 2.6 * boost * SLMOD.pop)); }
  RD.st = 'air'; RD.w = [0, 0, 0]; RD.load = 0;
  RD.air = { t: 0, spin: 0, flip: 0, roll: 0, grabs: {}, sw: RD.sw, y0: RD.p[1], maxH: 0, fromRail: !!fromRail, railName: fromRail || '' };
  // in the pipe the wall throws you straight up, so you come back down into it
  if (PK.pipe) { const dd = -RD.p[2], ax = RD.p[0] - PK.cx(dd); if (dd > PK.pipe.d0 && dd < PK.pipe.d1 && Math.abs(ax) > PK.pipe.wb + PK.pipe.R * 0.55) { RD.v[0] = -Math.sign(ax) * 0.7; } }
}
function land(n) {
  const a = RD.air, up = Q.rot(RD.q, [0, 1, 0]), upDot = V.dot(up, n);
  let vt = V.sub(RD.v, V.mul(n, V.dot(RD.v, n))); const sp = V.len(vt) || 1, vdir = V.mul(vt, 1 / sp);
  let f = Q.rot(RD.q, [0, 0, -1]); f = V.norm(V.sub(f, V.mul(n, V.dot(f, n))));
  const ang = Math.acos(clamp(V.dot(f, vdir), -1, 1)) / DEG;
  const fwd = ang < 90, off = fwd ? ang : 180 - ang;
  let res;
  if (upDot < Math.cos(58 * DEG) || off > 62) res = 'crash';
  else if (upDot > Math.cos(24 * DEG) && off < 20) res = 'clean';
  else res = 'sketchy';
  if (SLMOD.perfect) res = 'clean';
  RD.v = vt;   // the snow takes the hit
  if (res === 'crash') { crash(); return; }
  RD.st = 'ground'; RD.sw = !fwd; RD.hd = hdOf(vdir); RD.w = [0, 0, 0]; RD.landT = 0.35;
  if (res === 'sketchy') RD.v = V.mul(RD.v, 0.82);
  const tr = a && !a.counted ? scoreAir(a) : null;
  if (tr) {
    let v = tr.pts;
    if (res === 'clean') v = v * 1.12 + 400; else v *= 0.55;
    const got = addToLine(tr.name, tr.base, v, 'air');
    hudTrick(tr.name, got, res);
    SV.stats.landed++; SV.stats.maxSpin = Math.max(SV.stats.maxSpin, tr.n180 * 180); SV.stats.maxFlips = Math.max(SV.stats.maxFlips, tr.fl, tr.ro);
    trophyCheck(tr);
    if (window.SLOPES_MP) SLOPES_MP.trick(tr.name, got);
  } else hudLand(res);
  sfx.land(res === 'clean' ? 1 : 0.6); shake(res === 'clean' ? 0.15 : 0.35);
  spray(RD.p, 26, 3);
  RD.air = null;
}
function crash() {
  if (SLMOD.perfect) { RD.st = 'ground'; RD.w = [0, 0, 0]; RD.air = null; RD.q = groundQ(RD.hd, RD.sw, PK.normal(RD.p[0], RD.p[2])); RD.p[1] = Math.max(RD.p[1], PK.h(RD.p[0], RD.p[2])); return; }
  RD.st = 'crash'; RD.crashT = 1.5; RD.w = [(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9];
  loseLine(); RD.air = RD.rail = RD.butter = null; SV.stats.crashes++; hudLand('crash'); sfx.crash(); shake(0.6); spray(RD.p, 40, 5);
  if (window.SLOPES_MP) SLOPES_MP.trick('💥 Crash', 0);
}
function treeHit() {
  if (RD.st === 'crash' || RD.st === 'rail') return false;
  const p = RD.p, b = Math.floor(-p[2] / 10);
  for (let k = b - 1; k <= b + 1; k++) for (const t of PK.tbin.get(k) || []) { const dx = p[0] - t.x, dz = p[2] - t.z; if (dx * dx + dz * dz < 0.55 * t.s && p[1] < t.y + 5 * t.s) return true; }
  for (const r of PK.rocks) { const dx = p[0] - r.wx, dz = p[2] - r.z; if (dx * dx + dz * dz < r.r * r.r * 0.9 && p[1] < r.y + r.r * 0.9) return true; }
  return false;
}
function tryRail() {
  if (RD.st === 'rail' || RD.st === 'crash' || (RD.air && RD.air.t < 0.12 && RD.air.fromRail)) return;
  for (const r of PK.rails) {
    if (Math.abs(RD.p[2] - (r.a[2] + r.b[2]) / 2) > Math.abs(r.a[2] - r.b[2]) / 2 + 2) continue;
    const ab = V.sub(r.b, r.a), L = V.len(ab), u = V.mul(ab, 1 / L), t = V.dot(V.sub(RD.p, r.a), u) / L;
    if (t < 0 || t > 1) continue;
    const c = V.add(r.a, V.mul(ab, t)), dx = RD.p[0] - c[0], dz = RD.p[2] - c[2], hd2 = Math.hypot(dx, dz), dy = RD.p[1] - c[1];
    if (hd2 > r.w + 0.42 || dy < -0.5 || dy > 0.7) continue;
    if (RD.st === 'air' && RD.v[1] > 1.2) continue;
    const along = V.dot(RD.v, u); if (Math.abs(along) < 2.5) continue;
    const vh = Math.hypot(RD.v[0], RD.v[2]) || 1, cosA = (RD.v[0] * u[0] + RD.v[2] * u[2]) / vh; if (Math.abs(cosA) < 0.55) continue;
    // on!
    const bodyF = Q.rot(RD.q, [0, 0, -1]), rel = Math.abs(bodyF[0] * u[0] + bodyF[2] * u[2]) / (Math.hypot(bodyF[0], bodyF[2]) || 1);
    const spinOn = RD.air ? Math.round(Math.abs(RD.air.spin) / 90) * 90 : 0;
    RD.rail = { r, t, s: along, slide: rel < 0.6, dist: 0, spinOn: spinOn >= 180 ? spinOn : 0, sw: RD.air ? RD.air.sw : RD.sw, yaw: rel < 0.6 ? Math.PI / 2 : 0 };
    RD.st = 'rail'; RD.air = null; RD.w = [0, 0, 0]; RD.p = c; sfx.rail(true); spray(c, 10, 2);
    return;
  }
}
function leaveRail(pop) {
  const rl = RD.rail; if (!rl) return;
  const u = V.norm(V.sub(rl.r.b, rl.r.a));
  RD.v = V.add(V.mul(u, rl.s), [0, pop ? 4.2 : 0.8, 0]);
  const name = `${rl.sw ? 'Switch ' : ''}${rl.spinOn ? rl.spinOn + ' on ' : ''}${rl.slide ? 'Slide' : '50-50'} · ${rl.r.name}`;
  const pts = rl.dist * (rl.slide ? 210 : 140) * (rl.sw ? 1.2 : 1) * (1 + 0.4 * rl.spinOn / 180) + 150;
  const got = addToLine(name, (rl.slide ? 'Slide ' : '50-50 ') + rl.r.grp, pts, 'rail');
  hudTrick(name, got, 'rail'); SV.stats.railM += rl.dist; if (window.SLOPES_MP) SLOPES_MP.trick(name, got);
  if (rl.dist > 12) trophy('rail');
  RD.sw = rl.sw; RD.hd = hdOf([u[0] * Math.sign(rl.s || 1), 0, u[2] * Math.sign(rl.s || 1)]); RD.rail = null; sfx.rail(false);
  startAir(rl.r.name); RD.air.sw = RD.sw;
}
function physics(dt) {
  if (RD.st === 'lift' || RD.st === 'done') return;
  const pk = PK;
  if (RD.st === 'crash') {
    RD.crashT -= dt; RD.v = V.mul(RD.v, Math.exp(-dt * 2.2)); RD.v[1] -= G * dt;
    RD.q = Q.norm(Q.mul(RD.q, Q.axis(V.norm(RD.w), V.len(RD.w) * dt * Math.max(0, RD.crashT) / 1.5)));
    RD.p = V.add(RD.p, V.mul(RD.v, dt)); const g = pk.h(RD.p[0], RD.p[2]); if (RD.p[1] < g) { RD.p[1] = g; RD.v[1] = 0; }
    if (RD.crashT <= 0) { RD.st = 'ground'; RD.sw = false; const sp = Math.hypot(RD.v[0], RD.v[2]); RD.hd = sp > 1 ? hdOf(RD.v) : 0; RD.q = groundQ(RD.hd, false, pk.normal(RD.p[0], RD.p[2])); }
    return;
  }
  if (RD.st === 'rail') {
    const rl = RD.rail, r = rl.r, ab = V.sub(r.b, r.a), L = V.len(ab), u = V.mul(ab, 1 / L);
    rl.s += -G * u[1] * dt;                                   // gravity along the rail
    rl.s -= Math.sign(rl.s) * (r.box ? 1.1 : 0.7) * dt;       // friction against the motion
    if (Math.abs(rl.s) < 0.8) { RD.p = V.add(r.a, V.mul(ab, clamp(rl.t, 0, 1))); leaveRail(false); return; }
    rl.t += rl.s * dt / L; rl.dist += Math.abs(rl.s) * dt;
    if (IN.l || IN.r) { const want = IN.l ? Math.PI / 2 : -Math.PI / 2; rl.yaw += clamp(wrapA(want - rl.yaw), -dt * 7, dt * 7); rl.slide = Math.abs(Math.sin(rl.yaw)) > 0.6; }
    if (rl.t >= 1 || rl.t <= 0) {
      const next = pk.rails.find(x => x !== r && x.grp === r.grp && V.len(V.sub(x.a, rl.t >= 1 ? r.b : r.a)) < 0.6);
      if (next && rl.t >= 1) { rl.r = next; rl.t = 0; } else { RD.p = V.add(r.a, V.mul(ab, clamp(rl.t, 0, 1))); leaveRail(false); return; }
    }
    RD.p = V.add(rl.r.a, V.mul(V.sub(rl.r.b, rl.r.a), rl.t)); RD.v = V.mul(V.norm(V.sub(rl.r.b, rl.r.a)), rl.s);
    const uu = V.norm(V.sub(rl.r.b, rl.r.a)), hdR = hdOf([uu[0], 0, uu[2]]) + (rl.s < 0 ? Math.PI : 0);
    RD.q = Q.mul(groundQ(hdR, rl.sw, [0, 1, 0]), Q.axis([0, 1, 0], rl.yaw));
    if (IN.pop) { RD.load = Math.min(1, RD.load + dt * 2); } else if (RD.load > 0.15) { leaveRail(true); RD.load = 0; }
    return;
  }
  if (RD.st === 'ground') {
    const n = pk.normal(RD.p[0], RD.p[2]), powder = pk.secAt(-RD.p[2]).powder && Math.abs(RD.p[0] - pk.cx(-RD.p[2])) > pk.W - 4;
    // gravity along the slope, friction, air drag
    const gt = V.mul(V.sub([0, -G, 0], V.mul(n, -G * n[1])), SLMOD.slope);
    RD.v = V.add(RD.v, V.mul(gt, dt));
    const sp = V.len(RD.v), tuck = IN.up > 0.5 && !IN.dn, brake = IN.dn > 0.5;
    const mu = (powder ? 0.11 : 0.045) + (brake ? 0.42 : 0) + (RD.butter ? 0.12 : 0), drag = tuck ? 0.0034 : 0.006;
    if (sp > 0.01) { const dec = Math.min(sp, (mu * G * n[1] + drag * sp * sp) * dt); RD.v = V.sub(RD.v, V.mul(RD.v, dec / sp)); }
    // steering: carve toward the heading
    const turn = (IN.l - IN.r) * (brake ? 2.6 : 1.9) * (RD.butter ? 0 : 1);
    RD.hd += turn * dt; RD.lean = lerp(RD.lean, turn * 0.22 * (RD.sw ? -1 : 1), 1 - Math.exp(-dt * 6));
    if (sp > 0.6) {
      const vd = hdOf(RD.v), diff = wrapA(RD.hd - vd), grip = (brake ? 7 : 4.5) * dt, rot = clamp(diff, -grip, grip);
      const c = Math.cos(rot), s = Math.sin(rot), vx = RD.v[0], vz = RD.v[2];
      RD.v[0] = vx * c + vz * s; RD.v[2] = -vx * s + vz * c;
      RD.v = V.mul(RD.v, 1 - Math.min(0.5, Math.abs(diff) * 0.9 * dt));
      if (Math.abs(diff) > 0.12 && sp > 4) RD.spray += Math.abs(diff) * sp * dt * 3;
    } else if (sp < 0.3 && !turn) RD.hd = lerp(RD.hd, 0, dt * 0.5);
    // butter: hold B and turn on the spot
    if (IN.butter && sp > 2) {
      if (!RD.butter) RD.butter = { yaw: 0 };
      const bt = (IN.l - IN.r) * 6.2; RD.butter.yaw += bt * dt;
    } else if (RD.butter) {
      const deg = Math.round(Math.abs(RD.butter.yaw) / DEG / 180) * 180;
      if (deg >= 180) { const pts = [0, 420, 1000, 1800, 2700][Math.min(4, deg / 180)]; const name = `${RD.sw ? 'Switch ' : ''}Butter ${deg}`; const got = addToLine(name, 'Butter ' + deg, pts, 'butter'); hudTrick(name, got, 'butter'); if ((deg / 180) % 2) RD.sw = !RD.sw; }
      RD.butter = null;
    }
    // load + pop
    if (IN.pop) { RD.load = Math.min(1, RD.load + dt * 1.6); RD.crouch = lerp(RD.crouch, 0.45 + RD.load * 0.5, 1 - Math.exp(-dt * 10)); }
    else { if (RD.load > 0.08) { const ld = RD.load; RD.v = V.add(RD.v, V.mul(n, 3.6 + 3.4 * ld)); RD.p = V.add(RD.p, V.mul(n, 0.06)); startAir(null, ld); RD.air.manual = 1; return; } RD.crouch = lerp(RD.crouch, tuck ? 0.75 : brake ? 0.35 : 0.18, 1 - Math.exp(-dt * 8)); }
    // move along the snow
    RD.p = V.add(RD.p, V.mul(RD.v, dt));
    const g2 = pk.h(RD.p[0], RD.p[2]), n2 = pk.normal(RD.p[0], RD.p[2]);
    if (RD.p[1] > g2 + 0.12) { startAir(); return; }
    RD.p[1] = g2; const vn = V.dot(RD.v, n2); if (vn < 0) RD.v = V.sub(RD.v, V.mul(n2, vn));
    RD.q = groundQ(RD.hd + (RD.butter ? RD.butter.yaw : 0), RD.sw, n2, RD.lean);
    tryRail();
    return;
  }
  if (RD.st === 'air') {
    const a = RD.air; a.t += dt;
    RD.v[1] -= G * SLMOD.airG * dt; const sp = V.len(RD.v); if (sp > 0.01) RD.v = V.mul(RD.v, 1 - 0.0016 * sp * dt);
    const boost = 1 + 0.45 * RD.popBoost, grabbing = IN.g.some(Boolean), slow = IN.chill ? 0.5 : 1;
    const tw = [(IN.dn - IN.up) * 6.4, (IN.l - IN.r) * 7.6, (IN.rl - IN.rr) * 6.0].map(v => v * boost * slow * SLMOD.spin * (grabbing ? 0.92 : 1));
    for (let i = 0; i < 3; i++) { const pressed = Math.abs(tw[i]) > 0.01; RD.w[i] = pressed ? lerp(RD.w[i], tw[i], 1 - Math.exp(-dt * 9)) : RD.w[i] * Math.exp(-dt * 4.8); }
    RD.q = Q.norm(Q.mul(RD.q, Q.axis(V.norm(RD.w.some(Boolean) ? RD.w : [0, 1, 0]), V.len(RD.w) * dt)));
    a.flip += RD.w[0] * dt / DEG; a.spin += RD.w[1] * dt / DEG; a.roll += RD.w[2] * dt / DEG;
    IN.g.forEach((on, i) => { if (on) { const g = grabName(i); a.grabs[g] = (a.grabs[g] || 0) + dt; RD.grab = g; } });
    if (!grabbing) RD.grab = null;
    RD.crouch = lerp(RD.crouch, grabbing ? 1 : 0.35, 1 - Math.exp(-dt * 8));
    RD.p = V.add(RD.p, V.mul(RD.v, dt));
    const g = pk.h(RD.p[0], RD.p[2]); a.maxH = Math.max(a.maxH, RD.p[1] - g);
    // landing assist: when you let go near the snow, the rider settles toward a landable stance
    if (SV.set.assist && !RD.w.some(w => Math.abs(w) > 0.6) && RD.v[1] < 0) {
      const tImp = (RD.p[1] - g) / Math.max(1, -RD.v[1]);
      if (tImp < 0.45) { const n = pk.normal(RD.p[0], RD.p[2]), vh = [RD.v[0], 0, RD.v[2]], bf = Q.rot(RD.q, [0, 0, -1]), sw = V.dot(bf, vh) < 0; if (V.dot(Q.rot(RD.q, [0, 1, 0]), n) > 0.35) RD.q = Q.slerp(RD.q, groundQ(hdOf(vh), sw, n), 1 - Math.exp(-dt * 4)); }
    }
    if (RD.p[1] <= g) { RD.p[1] = g; land(pk.normal(RD.p[0], RD.p[2])); return; }
    tryRail();
  }
}
function trophyCheck(tr) {
  trophy('land'); if (tr.n180 >= 4) trophy('720'); if (tr.n180 >= 6) trophy('1080'); if (tr.fl >= 1) trophy('flip'); if (tr.fl >= 2 || tr.ro >= 2) trophy('double'); if (/Cork/.test(tr.name)) trophy('cork');
}
const kit = window.SJG ? SJG.init('slopes', { title: 'Sanji Slopes', vs: false, trophies: [
  { id: 'land', name: 'First landing', desc: 'Land any trick', icon: '🎿' }, { id: '720', name: 'Seven-twenty', desc: 'Land a 720', icon: '🌀' }, { id: '1080', name: 'Ten-eighty', desc: 'Land a 1080', icon: '🌪️' },
  { id: 'flip', name: 'Head over heels', desc: 'Land a flip', icon: '🤸' }, { id: 'double', name: 'Double up', desc: 'Land a double flip or roll', icon: '✌️' }, { id: 'cork', name: 'Corked', desc: 'Land a cork', icon: '🍾' },
  { id: 'line', name: 'Flow state', desc: 'Bank a 25,000 line', icon: '🔥' }, { id: 'rail', name: 'Steel nerves', desc: 'Slide 12 m on one rail or box', icon: '🛤️' }, { id: 'parks', name: 'Tour guide', desc: 'Finish a run in every park', icon: '🗺️' },
  { id: 'tier10', name: 'Halfway up', desc: 'Reach Summit Pass tier 10', icon: '🏔️' }, { id: 'jam', name: 'Jam champ', desc: 'Win a jam with friends', icon: '🏆' },
  { id: 'unlimited', name: 'No Bottom', desc: 'Ride 3,000 m in one Unlimited run', icon: '♾️' },
  { id: 'ultimate', name: 'The Ultimate', desc: 'Finish all five parks in one run without running out of lives', icon: '👑' },
] }) : null;
function trophy(id) { if (kit && kit.unlock) kit.unlock(id); else if (window.SJG && SJG.unlock) SJG.unlock(id); }

/* ================= particles, camera, sound ================= */
const PARTS = [];
function spray(p, n, sp) { for (let i = 0; i < n && PARTS.length < 500; i++) PARTS.push({ p: [p[0] + (Math.random() - 0.5) * 0.6, p[1] + 0.15, p[2] + (Math.random() - 0.5) * 0.6], v: [(Math.random() - 0.5) * sp + RD.v[0] * 0.3, Math.random() * sp * 0.8, (Math.random() - 0.5) * sp + RD.v[2] * 0.3], life: 0.5 + Math.random() * 0.6, s: 0.25 + Math.random() * 0.3, c: [0.95, 0.97, 1] }); }
function trailFx(dt) {
  const t = SV.gear.trail; if (t === 't-none' || RD.st === 'lift') return;
  const it = ITEM[t], rate = RD.st === 'air' ? 40 : 14; let n = rate * dt + Math.random();
  while (n-- > 1 && PARTS.length < 500) { const c = hexc(it.c[Math.floor(Math.random() * it.c.length)]); PARTS.push({ p: V.add(RD.p, [(Math.random() - 0.5) * 0.4, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4]), v: [(Math.random() - 0.5), Math.random() * 0.6, (Math.random() - 0.5)], life: 0.7, s: t === 't-snow' ? 0.3 : 0.18, c, add: 1 }); }
}
const FLAKES = [];
const CAM = { eye: [0, 30, 40], look: [0, 0, 0], dir: [0, 0, -1], shake: 0, fov: 1.1, yaw: 0, pitch: 0 };
function shake(a) { if (SV.set.shake) CAM.shake = Math.max(CAM.shake, a); }
function chaseCam(dt, o, distK = 1) {
  const p = o.p, v = o.v || [0, 0, -1], vh = [v[0], 0, v[2]], sp = Math.hypot(vh[0], vh[2]);
  const want = sp > 1.5 ? V.mul(vh, 1 / sp) : fwdOf(o.hd || 0);
  CAM.dir = V.norm(V.add(CAM.dir, V.mul(V.sub(want, CAM.dir), 1 - Math.exp(-dt * 3.2))));
  const air = o.st === 'air', dist = (5.4 + clamp(sp * 0.07, 0, 2.6) + (air ? 1.4 : 0)) * SV.set.cam * distK, hgt = 2.2 + (air ? 1.1 : 0) + SV.set.cam * 0.4;
  const tgt = V.add(p, [0, 1.2, 0]);
  let eye = V.add(V.sub(tgt, V.mul(CAM.dir, dist)), [0, hgt, 0]);
  const gy = PK.h(eye[0], eye[2]) + 1.3; if (eye[1] < gy) eye[1] = gy;
  CAM.eye = V.add(CAM.eye, V.mul(V.sub(eye, CAM.eye), 1 - Math.exp(-dt * 7)));
  CAM.look = V.add(tgt, V.mul(CAM.dir, 5));
  CAM.fov = lerp(CAM.fov, 1.08 + clamp(sp * 0.006, 0, 0.18), dt * 2);
}
function aimCam() {
  const d = V.sub(CAM.look, CAM.eye); CAM.yaw = Math.atan2(-d[0], -d[2]); CAM.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
  if (CAM.shake > 0.001) { CAM.yaw += (Math.random() - 0.5) * CAM.shake * 0.05; CAM.pitch += (Math.random() - 0.5) * CAM.shake * 0.05; }
}
/* sound: wind by speed, rail grind, landings; a soft procedural music loop */
let AC = null, WIND = null, GRIND = null, MUS = null;
function audio() {
  if (AC) return AC;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const n = AC.sampleRate * 2, buf = AC.createBuffer(1, n, AC.sampleRate), ch = buf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6; const g = AC.createGain(); g.gain.value = 0;
    src.connect(bp).connect(g).connect(AC.destination); src.start(); WIND = { g, bp };
    const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 95; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const gg = AC.createGain(); gg.gain.value = 0; o.connect(lp).connect(gg).connect(AC.destination); o.start(); GRIND = { g: gg, o };
    MUS = { g: AC.createGain(), next: 0, step: 0 }; MUS.g.gain.value = SV.set.music * 0.5; MUS.g.connect(AC.destination);
  } catch { AC = null; }
  return AC;
}
const CHORDS = [[53, 57, 60, 64], [57, 60, 64, 67], [50, 53, 57, 60, 64], [48, 52, 55, 59]];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function music() {
  if (!AC || !MUS || SV.set.music <= 0) return; MUS.g.gain.value = SV.set.music * 0.5;
  const beat = 60 / 92 / 2;
  while (MUS.next < AC.currentTime + 0.4) {
    if (MUS.next < AC.currentTime) MUS.next = AC.currentTime + 0.05;
    const t = MUS.next, st = MUS.step % 64, ch = CHORDS[Math.floor(st / 16) % 4];
    if (st % 16 === 0) for (const m of ch) { const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 1400; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + beat * 16); o.connect(f).connect(g).connect(MUS.g); o.start(t); o.stop(t + beat * 16 + 0.1); }
    if (st % 4 === 0) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g).connect(MUS.g); o.start(t); o.stop(t + 0.25); }
    if (st % 2 === 1) { const n = AC.sampleRate * 0.05, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = AC.createBufferSource(), hp = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; hp.type = 'highpass'; hp.frequency.value = 7000; g.gain.value = 0.05; s.connect(hp).connect(g).connect(MUS.g); s.start(t); }
    if (st % 8 === 6) { const arp = ch[(st / 8 | 0) % ch.length] + 12, o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = mtof(arp); g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g).connect(MUS.g); o.start(t); o.stop(t + 0.55); }
    MUS.next += beat; MUS.step++;
  }
}
const sfx = {
  v: () => SV.set.sfx,
  land(k) { if (!SV.set.sfx) return; GL3D.tone(90, 0.16, 'sine', 0.12 * k * SV.set.sfx, 50); GL3D.noise(0.18, 0.06 * SV.set.sfx, 500); },
  crash() { if (!SV.set.sfx) return; GL3D.noise(0.5, 0.1 * SV.set.sfx, 300); GL3D.tone(70, 0.3, 'square', 0.04 * SV.set.sfx, 40); },
  trick() { if (!SV.set.sfx) return; GL3D.tone(880, 0.09, 'triangle', 0.05 * SV.set.sfx, 1320); },
  bank() { if (!SV.set.sfx) return; GL3D.tone(660, 0.12, 'triangle', 0.06 * SV.set.sfx); setTimeout(() => GL3D.tone(990, 0.2, 'triangle', 0.06 * SV.set.sfx), 110); },
  rail(on) { if (GRIND) GRIND.on = on; },
};
function soundFrame() {
  if (!AC) return;
  const sp = V.len(RD.v), live = state === 'ride';
  if (WIND) { WIND.g.gain.value = live ? clamp(sp / 30, 0, 1) * 0.12 * SV.set.sfx : 0; WIND.bp.frequency.value = 400 + sp * 40; }
  if (GRIND) GRIND.g.gain.value = live && RD.st === 'rail' ? 0.035 * SV.set.sfx : 0;
  music();
}

/* ================= drawing ================= */
const SKIN = '#f8c9a0';
function beam(base, a, b, th, col, tw) {
  const d = V.sub(b, a), L = V.len(d) || 0.001, y = V.mul(d, 1 / L); let x = V.cross(y, [0, 0, 1]); if (V.len(x) < 0.2) x = V.cross(y, [1, 0, 0]); x = V.norm(x); const z = V.cross(x, y);
  const c = V.mul(V.add(a, b), 0.5), tz = tw || th;
  R.cube(M.mul(base, new Float32Array([x[0] * th, x[1] * th, x[2] * th, 0, y[0] * L, y[1] * L, y[2] * L, 0, z[0] * tz, z[1] * tz, z[2] * tz, 0, c[0], c[1], c[2], 1])), col);
}
function gearCols(g) {
  const it = id => ITEM[id] || ITEMS[0];
  return { j: it(g.jacket).c, p: it(g.pants).c, h: it(g.helmet).c, gg: it(g.goggles).c[0], s: it(g.skis).c };
}
/** a skier. o: {p, q, crouch, grab, gear, alpha, crash} — rider space: −Z forward, +Y up, feet at the origin */
function drawRider(o) {
  if (!R) return;
  const base = Q.mat(o.q, o.p), gc = o.cols || gearCols(o.gear || SV.gear), c = o.crouch || 0, gp = o.grab ? GRABS[o.grab] : null;
  const fy = gp ? 0.28 : 0, hipY = 0.98 - 0.38 * c + fy * 0.4, kneeY = 0.52 - 0.12 * c + fy, kz = -0.14 - 0.12 * c;
  const lean = 0.08 + 0.2 * c, chest = [0, hipY + 0.52, -lean], head = [0, hipY + 0.78, -lean - 0.05];
  // skis + boots
  for (const s of [-1, 1]) {
    const tw = gp ? gp.tw * (gp.cross ? s : 1) : 0, cs = Math.cos(tw), sn = Math.sin(tw);
    const fx = s * 0.13, sk = (z, y) => [fx + sn * z, fy + y, z * cs];
    beam(base, sk(0.84, 0.03), sk(-0.8, 0.03), 0.1, gc.s[0], 0.03); beam(base, sk(-0.8, 0.05), sk(-0.95, 0.14), 0.1, gc.s[1], 0.03);
    beam(base, sk(0.2, 0.04), sk(-0.2, 0.04), 0.1, gc.s[1], 0.035);
    R.cube(M.mul(base, M.chain(M.T(fx, fy + 0.13, -0.02), M.S(0.14, 0.2, 0.3))), '#1f2937');
    const foot = [fx, fy + 0.2, 0], knee = [s * 0.14, kneeY, kz], hip = [s * 0.12, hipY, 0.04];
    beam(base, foot, knee, 0.15, gc.p[0]); beam(base, knee, hip, 0.17, gc.p[gc.p.length > 1 && s > 0 ? 1 : 0]);
  }
  // torso + head
  beam(base, [0, hipY - 0.05, 0.03], chest, 0.42, gc.j[0], 0.26); beam(base, [0, hipY + 0.2, 0.02 - lean * 0.5], [0, hipY + 0.32, -lean * 0.6], 0.43, gc.j[1], 0.27);
  R.cube(M.mul(base, M.chain(M.T(...head), M.S(0.27, 0.28, 0.3))), gc.h[0]);
  if (gc.h[1]) R.cube(M.mul(base, M.chain(M.T(head[0], head[1] + 0.17, head[2]), M.S(0.1, 0.1, 0.1))), gc.h[1]);
  R.cube(M.mul(base, M.chain(M.T(head[0], head[1] - 0.01, head[2] - 0.15), M.S(0.24, 0.09, 0.04))), gc.gg, 1, 0.35);
  R.cube(M.mul(base, M.chain(M.T(head[0], head[1] - 0.13, head[2] - 0.11), M.S(0.16, 0.08, 0.08))), SKIN);
  // arms: holding the poles, or reaching for the grab
  for (const s of [-1, 1]) {
    const sh = [s * 0.25, chest[1] - 0.04, chest[2]], hand = (k => gp && (gp.hand === 'B' || (gp.hand === 'L') === (s < 0)) ? [gp.t[0] * (gp.hand === 'B' ? s : 1) * (gp.cross ? 1 : 1), fy + gp.t[1], gp.t[2]] : null)();
    const h = hand || [s * 0.34, hipY + 0.12 - c * 0.1, -0.38 - c * 0.12];
    const el = V.add(V.mul(V.add(sh, h), 0.5), [s * 0.12, 0.05, 0.05]);
    beam(base, sh, el, 0.12, gc.j[0]); beam(base, el, h, 0.11, gc.j[1] || gc.j[0]);
    R.cube(M.mul(base, M.chain(M.T(...h), M.S(0.09, 0.09, 0.09))), '#111827');
    if (!hand) beam(base, h, V.add(h, [s * 0.05, -0.95 + c * 0.25, 0.55]), 0.028, '#94a3b8');
  }
}
function drawWorld(env) {
  if (!R || !MESH) return;
  const camD = -CAM.eye[2], ahead = 420, back = 140;
  for (const c of MESH.ground) if (c.d1 > camD - back && c.d0 < camD + ahead) R.draw(c.m);
  for (const c of MESH.kick) if (c.d1 > camD - back && c.d0 < camD + ahead) R.draw(c.m);
  for (const c of MESH.decor) if (c.all || (c.d1 > camD - back && c.d0 < camD + ahead)) R.draw(c.m);
  for (const c of MESH.trees) if (c.d1 > camD - back && c.d0 < camD + ahead) R.draw(c.m);
  // gondolas on the line
  const tt = performance.now() / 1000;
  if (PK.lift.length > 1) for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    let f = ((tt * 0.012 * s + i / 10) % 1 + 1) % 1; const seg = f * (PK.lift.length - 1), a = PK.lift[Math.floor(seg)], b = PK.lift[Math.min(PK.lift.length - 1, Math.floor(seg) + 1)], u = seg % 1;
    const p = V.add(V.add(a, V.mul(V.sub(b, a), u)), [s * 1.9, -1.6, 0]);
    R.box(p[0] - 0.9, p[1] - 1.1, p[2] - 0.8, p[0] + 0.9, p[1] + 0.4, p[2] + 0.8, PK.def.col[0]); R.box(p[0] - 0.06, p[1] + 0.4, p[2] - 0.06, p[0] + 0.06, p[1] + 1.6, p[2] + 0.06, '#334155');
  }
  for (const l of PK.lights || []) R.glow(l.p, 1.6, [1, 0.9, 0.7], 0.9);
}

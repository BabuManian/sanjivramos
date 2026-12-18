<script>
/* Sanji Slopes — an original freeski game for SanjivramOS: five parks, spins/flips/corks/grabs/rails/butters,
   lines and landings, a Summit Pass, a Snow Calendar, a Locker, replays + ghosts, and live rooms with friends
   (SanjivramOS /play rooms: everyone rides the same park, chat, jams and duels). Uses the shared sj-gamekit
   (gl3d.js renderer, friends3d.js rooms, kit.js scores/trophies). */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const fmt = n => Math.round(n).toLocaleString('en-US');
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------------- vectors + quaternions ---------------- */
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const Q = {
  id: () => [0, 0, 0, 1],
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; },
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot: (q, v) => { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; },
  /** from an orthonormal basis: right (+X), up (+Y), back (+Z) */
  basis(r, u, b) {
    const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = b[0], m12 = b[1], m22 = b[2], tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s]; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
    return Q.norm(q);
  },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
    if (d < 0) { d = -d; bb = [-b[0], -b[1], -b[2], -b[3]]; }
    if (d > 0.9995) return Q.norm([lerp(a[0], bb[0], t), lerp(a[1], bb[1], t), lerp(a[2], bb[2], t), lerp(a[3], bb[3], t)]);
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return [a[0] * wa + bb[0] * wb, a[1] * wa + bb[1] * wb, a[2] * wa + bb[2] * wb, a[3] * wa + bb[3] * wb];
  },
  /** column-major 4×4 with translation */
  mat(q, p) {
    const [x, y, z, w] = q, xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
    return new Float32Array([1 - 2 * (yy + zz), 2 * (xy + wz), 2 * (xz - wy), 0, 2 * (xy - wz), 1 - 2 * (xx + zz), 2 * (yz + wx), 0, 2 * (xz + wy), 2 * (yz - wx), 1 - 2 * (xx + yy), 0, p[0], p[1], p[2], 1]);
  },
};
/** heading (yaw: 0 = downhill, −Z) → unit forward on the ground plane */
const fwdOf = hd => [-Math.sin(hd), 0, -Math.cos(hd)];
const hdOf = v => Math.atan2(-v[0], -v[2]);

/* ---------------- save ---------------- */
const SKEY = 'sjslopes.v1';
const DEF = { v: 1, xp: 0, flakes: 150, owned: {}, gear: { jacket: 'j-ice', pants: 'p-night', helmet: 'h-white', goggles: 'g-gold', skis: 's-classic', trail: 't-none', grab1: 'Mute', grab2: 'Safety', grab3: 'Japan' },
  best: {}, bestLine: {}, runs: 0, stats: { landed: 0, crashes: 0, bestLine: 0, maxSpin: 0, maxFlips: 0, railM: 0, parks: {}, jams: 0 }, cal: {}, chal: {}, tutorial: 0,
  set: { q: 'auto', music: 0.45, sfx: 0.7, cam: 1, ghost: true, tags: true, shake: true, assist: true } };
let SV = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(SKEY)); if (s && s.v === 1) return Object.assign(clone(DEF), s, { gear: Object.assign({}, DEF.gear, s.gear), stats: Object.assign({}, DEF.stats, s.stats), set: Object.assign({}, DEF.set, s.set) }); } catch {}
  return clone(DEF);
}
function save() { try { localStorage.setItem(SKEY, JSON.stringify(SV)); } catch {} }

/* ---------------- cosmetics (Locker) ---------------- */
const ITEMS = [
  { id: 'j-ice', cat: 'jacket', name: 'Glacier', c: ['#38bdf8', '#e0f2fe'], free: 1 },
  { id: 'j-ember', cat: 'jacket', name: 'Ember', c: ['#f97316', '#fde68a'], price: 200 },
  { id: 'j-mint', cat: 'jacket', name: 'Mint', c: ['#34d399', '#ecfdf5'], price: 200 },
  { id: 'j-grape', cat: 'jacket', name: 'Grape', c: ['#8b5cf6', '#f5f3ff'], price: 250 },
  { id: 'j-rose', cat: 'jacket', name: 'Rose', c: ['#f472b6', '#fdf2f8'], price: 250 },
  { id: 'j-night', cat: 'jacket', name: 'Midnight', c: ['#1e293b', '#38bdf8'], price: 320 },
  { id: 'j-forest', cat: 'jacket', name: 'Forest', c: ['#166534', '#facc15'], price: 320 },
  { id: 'j-sun', cat: 'jacket', name: 'Sunburst', c: ['#facc15', '#ef4444'], pass: 4 },
  { id: 'j-aurora', cat: 'jacket', name: 'Aurora', c: ['#22d3ee', '#a855f7'], pass: 12 },
  { id: 'j-lava', cat: 'jacket', name: 'Magma', c: ['#dc2626', '#111827'], pass: 20 },
  { id: 'j-gold', cat: 'jacket', name: 'Summit Gold', c: ['#fbbf24', '#fffbeb'], pass: 30 },
  { id: 'j-snowman', cat: 'jacket', name: 'Snowman', c: ['#f8fafc', '#ef4444'], cal: 1 },
  { id: 'j-elf', cat: 'jacket', name: 'Elf', c: ['#16a34a', '#dc2626'], cal: 1 },
  { id: 'p-night', cat: 'pants', name: 'Night', c: ['#1e293b'], free: 1 },
  { id: 'p-powder', cat: 'pants', name: 'Powder', c: ['#e2e8f0'], price: 150 },
  { id: 'p-olive', cat: 'pants', name: 'Olive', c: ['#4d7c0f'], price: 150 },
  { id: 'p-cherry', cat: 'pants', name: 'Cherry', c: ['#be123c'], price: 180 },
  { id: 'p-sky', cat: 'pants', name: 'Sky', c: ['#0ea5e9'], price: 180 },
  { id: 'p-sand', cat: 'pants', name: 'Sand', c: ['#d6b47c'], pass: 7 },
  { id: 'p-violet', cat: 'pants', name: 'Violet', c: ['#6d28d9'], pass: 16 },
  { id: 'p-candy', cat: 'pants', name: 'Candy Cane', c: ['#f8fafc', '#dc2626'], cal: 1 },
  { id: 'h-white', cat: 'helmet', name: 'White', c: ['#f8fafc'], free: 1 },
  { id: 'h-black', cat: 'helmet', name: 'Matte Black', c: ['#111827'], price: 120 },
  { id: 'h-red', cat: 'helmet', name: 'Race Red', c: ['#dc2626'], price: 140 },
  { id: 'h-teal', cat: 'helmet', name: 'Teal', c: ['#14b8a6'], price: 140 },
  { id: 'h-chrome', cat: 'helmet', name: 'Chrome', c: ['#cbd5e1'], pass: 9 },
  { id: 'h-galaxy', cat: 'helmet', name: 'Galaxy', c: ['#312e81'], pass: 24 },
  { id: 'h-santa', cat: 'helmet', name: 'Holiday Hat', c: ['#dc2626', '#f8fafc'], cal: 1 },
  { id: 'g-gold', cat: 'goggles', name: 'Gold lens', c: ['#fbbf24'], free: 1 },
  { id: 'g-blue', cat: 'goggles', name: 'Ice lens', c: ['#38bdf8'], price: 100 },
  { id: 'g-pink', cat: 'goggles', name: 'Rose lens', c: ['#f472b6'], price: 100 },
  { id: 'g-green', cat: 'goggles', name: 'Emerald lens', c: ['#22c55e'], price: 120 },
  { id: 'g-mirror', cat: 'goggles', name: 'Mirror', c: ['#e2e8f0'], pass: 14 },
  { id: 's-classic', cat: 'skis', name: 'Classic', c: ['#e2e8f0', '#0ea5e9'], free: 1 },
  { id: 's-fire', cat: 'skis', name: 'Fire', c: ['#f97316', '#111827'], price: 260 },
  { id: 's-neon', cat: 'skis', name: 'Neon', c: ['#a3e635', '#111827'], price: 260 },
  { id: 's-wood', cat: 'skis', name: 'Woodgrain', c: ['#a16207', '#fde68a'], price: 300 },
  { id: 's-zebra', cat: 'skis', name: 'Zebra', c: ['#f8fafc', '#111827'], pass: 6 },
  { id: 's-galaxy', cat: 'skis', name: 'Galaxy', c: ['#4c1d95', '#22d3ee'], pass: 18 },
  { id: 's-gold', cat: 'skis', name: 'Gold', c: ['#fbbf24', '#78350f'], pass: 28 },
  { id: 's-holly', cat: 'skis', name: 'Holly', c: ['#15803d', '#dc2626'], cal: 1 },
  { id: 't-none', cat: 'trail', name: 'None', c: ['#64748b'], free: 1 },
  { id: 't-snow', cat: 'trail', name: 'Snow puffs', c: ['#f8fafc'], price: 200 },
  { id: 't-spark', cat: 'trail', name: 'Sparks', c: ['#fbbf24'], pass: 10 },
  { id: 't-rainbow', cat: 'trail', name: 'Rainbow', c: ['#ef4444', '#22c55e', '#3b82f6'], pass: 22 },
  { id: 't-hearts', cat: 'trail', name: 'Hearts', c: ['#f472b6'], cal: 1 },
  { id: 't-stars', cat: 'trail', name: 'Stars', c: ['#fde68a'], cal: 1 },
];
const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));
/* grabs: which hand goes to which point of the skis (rider space: −Z forward, +X right) */
const GRABS = {
  'Mute': { hand: 'L', t: [0.16, 0.12, -0.22], tw: 0.25 }, 'Safety': { hand: 'R', t: [0.24, 0.12, 0.02], tw: -0.15 }, 'Japan': { hand: 'L', t: [0.18, 0.18, 0.28], tw: 0.5, cross: 1 },
  'Tail': { hand: 'R', t: [0.2, 0.14, 0.62], tw: -0.2 }, 'Nose': { hand: 'L', t: [-0.18, 0.2, -0.66], tw: 0.1, legs: 1 }, 'Critical': { hand: 'R', t: [-0.12, 0.12, -0.18], tw: 0.35 },
  'Truck Driver': { hand: 'B', t: [0.17, 0.2, -0.45], tw: 0 }, 'Blunt': { hand: 'R', t: [0.18, 0.16, 0.85], tw: -0.3 }, 'Octo': { hand: 'L', t: [0.2, 0.1, 0.5], tw: 0.7, cross: 1 },
};
const GRAB_UNLOCK = { 'Mute': 0, 'Safety': 0, 'Japan': 0, 'Tail': 2, 'Nose': 5, 'Critical': 8, 'Truck Driver': 11, 'Blunt': 15, 'Octo': 26 };
/* Summit Pass: 30 tiers */
const TIERS = Array.from({ length: 30 }, (_, i) => i + 1);
const tierXP = t => 900 + t * 160;
function passInfo(xp = SV.xp) { let t = 0, rest = xp; while (t < 30 && rest >= tierXP(t + 1)) { rest -= tierXP(t + 1); t++; } return { tier: t, rest, need: t < 30 ? tierXP(t + 1) : 1 }; }
const tierReward = t => ITEMS.find(i => i.pass === t) || (Object.entries(GRAB_UNLOCK).find(([, v]) => v === t) ? { grab: Object.entries(GRAB_UNLOCK).find(([, v]) => v === t)[0] } : { flakes: 100 + t * 15 });
const owns = id => { const it = ITEM[id]; return !!(it && (it.free || SV.owned[id] || (it.pass && passInfo().tier >= it.pass))); };
const grabOwned = g => passInfo().tier >= (GRAB_UNLOCK[g] || 0) || g === 'Mute' || g === 'Safety' || g === 'Japan';

/* ---------------- parks ---------------- */
const PARKS = [
  { id: 'fresh', name: 'Fresh Tracks', vibe: 'A wide groomer with friendly kickers and boxes. The place to land your first 360.', diff: 'EASY', dc: '#4ade80', col: ['#0ea5e9', '#1e3a8a'], seed: 11, W: 30, wind: 10,
    env: { skyTop: '#2563eb', skyHorizon: '#bfdbfe', sun: [0.5, 0.9, 0.35], sunCol: [1, 0.96, 0.88], amb: [0.55, 0.62, 0.75], fog: [140, 520], fogCol: '#cfe3fb', clouds: 0.45 } },
  { id: 'steel', name: 'Steel Garden', vibe: 'Rail lines, kinked boxes and medium jumps in a row. Keep the line going.', diff: 'MEDIUM', dc: '#fbbf24', col: ['#64748b', '#0f172a'], seed: 23, W: 28, wind: 0,
    env: { skyTop: '#1d4ed8', skyHorizon: '#fcd9b6', sun: [-0.6, 0.55, 0.3], sunCol: [1, 0.86, 0.7], amb: [0.5, 0.54, 0.68], fog: [120, 480], fogCol: '#e7d6c7', clouds: 0.35, sunGlow: [1, 0.75, 0.5] } },
  { id: 'thunder', name: 'Thunder Air', vibe: 'Three huge kickers on a steep face. Go big — doubles and triples live here.', diff: 'HARD', dc: '#f87171', col: ['#f97316', '#7c2d12'], seed: 37, W: 24, wind: 0,
    env: { skyTop: '#312e81', skyHorizon: '#fb923c', sun: [0.2, 0.18, -1], sunCol: [1, 0.68, 0.45], amb: [0.5, 0.45, 0.6], fog: [160, 620], fogCol: '#f4b183', clouds: 0.55, sunGlow: [1, 0.55, 0.3] } },
  { id: 'moon', name: 'Moon Pipe', vibe: 'A floodlit superpipe under the stars. Air out of the walls, land back in.', diff: 'MEDIUM', dc: '#fbbf24', col: ['#6366f1', '#0f172a'], seed: 41, W: 26, wind: 0, night: 1,
    env: { skyTop: '#020617', skyHorizon: '#1e1b4b', sun: [0.3, 0.8, 0.4], sunCol: [0.35, 0.4, 0.6], amb: [0.42, 0.46, 0.66], fog: [90, 380], fogCol: '#1e1b4b', stars: 1, clouds: 0.05, cloudCol: [0.4, 0.4, 0.6] } },
  { id: 'wilds', name: 'Pine Wilds', vibe: 'Backcountry: natural drops, rocks, tight trees and soft powder in falling snow.', diff: 'HARD', dc: '#f87171', col: ['#15803d', '#052e16'], seed: 59, W: 34, wind: 0, snow: 1, powder: 1,
    env: { skyTop: '#64748b', skyHorizon: '#cbd5e1', sun: [0.3, 0.7, 0.5], sunCol: [0.75, 0.78, 0.82], amb: [0.62, 0.66, 0.74], fog: [60, 300], fogCol: '#cbd5e1', clouds: 0.9 } },
];
PARKS.push({ id: 'ultimate', name: 'The Ultimate', vibe: 'All five parks in one 2.5 km descent: morning groomer, golden-hour rails, sunset big air, a night superpipe and a snowstorm in the woods. Three crashes and you’re out — every line pays ×1.25.', diff: 'ULTIMATE', dc: '#fde68a', col: ['#f59e0b', '#6d28d9'], seed: 97, W: 30, ultimate: 1, env: PARKS[0].env });
PARKS.push({ id: 'unlimited', name: 'Unlimited', vibe: 'A mountain that never ends: random kickers, rails, boxes and cliff drops keep coming, while the sky turns from morning to sunset to night and snow. Ride as far as you dare, then bank your run.', diff: '∞ ENDLESS', dc: '#a5f3fc', col: ['#06b6d4', '#1e1b4b'], seed: 131, W: 30, endless: 1, env: PARKS[0].env });
const PARK = Object.fromEntries(PARKS.map(p => [p.id, p]));

/** Builds a park: the base profile (height per metre downhill), its features and the height function. d = −z. */
function buildPark(def) {
  const rnd = GL3D.rng(def.seed * 7919), nz = GL3D.noise2(def.seed);
  const prof = [0], kick = [], rails = [], rocks = [], marks = [], trees = [];
  let d = 0, s = 0.25, pipe = null;
  const amp = def.ultimate ? 9 : def.id === 'wilds' ? 9 : def.id === 'moon' || def.id === 'thunder' ? 0 : 14, ph = rnd() * 6;
  const cx = dd => amp * Math.sin(dd * 0.0045 + ph) * sstep(dd / 60);
  const seg = (len, slope) => { for (let i = 0; i < len; i++) { prof.push(prof[prof.length - 1] - slope); d++; } s = slope; };
  const P = {
    run: (len, slope) => seg(len, slope),
    kicker(o) { // ramp + table + landing, centred at x
      const H = o.H, Lr = o.Lr || 4 + H * 1.8, T = o.T == null ? H * 2.2 : o.T, Ll = o.Ll || 12 + H * 5.5;
      seg(18, 0.16);   // approach: a calm run-in
      kick.push({ d0: d, x: o.x || 0, w: o.w || 7, H, Lr, T, Ll, lip: o.lip || '#0ea5e9' });
      seg(Math.ceil(Lr + T + Ll), 0.2); seg(16, 0.18);
    },
    rail(o) { // rail/box on a straight or kinked section
      const x = o.x || 0, h = o.h || (o.box ? 0.45 : 0.75), parts = o.parts || [[o.len || 12, o.slope == null ? 0.25 : o.slope]];
      seg(10, 0.2);
      if (o.box) kick.push({ d0: d - 3.2, x, w: (o.w || 0.6) * 2 + 0.6, H: h - 0.05, Lr: 3, T: 0.01, Ll: 0.01, ramp: 1, lip: '#94a3b8' });
      let y = prof[d] + h, dd = d; const grp = rails.length + 1;
      for (const [len, sl] of parts) { const a = [cx(dd) + x, y, -dd]; seg(len, sl); dd = d; y -= len * sl; rails.push({ a, b: [cx(dd) + x, prof[d] + h, -dd], w: o.box ? (o.w || 0.6) : 0.06, box: !!o.box, grp, col: o.col || (o.box ? '#f59e0b' : '#cbd5e1'), name: o.name || (o.box ? 'Box' : 'Rail') }); y = prof[d] + h; }
      seg(10, 0.2);
    },
    pipe(o) { const len = o.len || 200; seg(14, 0.24); pipe = { d0: d, d1: d + len, wb: o.wb || 7, R: o.R || 6.2 }; seg(len, 0.22); seg(30, 0.18); },
    drop(h, len = 8) { seg(10, 0.24); marks.push({ d, kind: 'drop' }); seg(len, h / len); seg(18, 0.32); },
    rock(x, size) { rocks.push({ x, d: d + 4, r: size }); },
  };
  // ---- layouts ----
  seg(30, 0.08);   // start deck
  const LAY = {
    fresh() {
    P.run(60, 0.28); P.kicker({ H: 1.4, x: -6 }); P.rail({ box: 1, x: 7, len: 10, slope: 0.18, name: 'Flat box', w: 0.7 }); P.kicker({ H: 1.8, x: 4 });
    P.run(40, 0.3); P.rail({ x: -5, len: 12, slope: 0.25, name: 'Down rail' }); P.kicker({ H: 2.2, x: 0, w: 8 }); P.rail({ box: 1, x: 5, parts: [[6, 0.05], [8, 0.3]], name: 'Flat-down box', w: 0.7 });
    P.kicker({ H: 2.6, x: -3, w: 8 }); P.run(50, 0.3);
    },
    steel() {
    P.run(50, 0.3); P.rail({ x: -6, len: 14, slope: 0.25, name: 'Down rail' }); P.rail({ box: 1, x: 6, parts: [[5, 0.05], [9, 0.32]], name: 'Flat-down box' });
    P.kicker({ H: 2.0, x: 0 }); P.rail({ x: 0, parts: [[6, 0.02], [8, 0.35], [6, 0.02]], name: 'Kinked rail' }); P.rail({ x: -7, box: 1, len: 16, slope: 0.22, name: 'Long box', w: 0.8 });
    P.rail({ x: 7, len: 18, slope: 0.28, name: 'Long rail' }); P.kicker({ H: 2.5, x: -4 }); P.rail({ x: 3, parts: [[8, 0.35], [6, 0.02], [8, 0.35]], name: 'Down-flat-down' }); P.kicker({ H: 2.8, x: 2 }); P.run(40, 0.3);
    },
    thunder() {
    P.run(70, 0.38); P.kicker({ H: 3.6, x: 0, w: 10, lip: '#f97316' }); P.run(30, 0.36); P.kicker({ H: 4.4, x: 0, w: 10, lip: '#f97316' }); P.run(30, 0.36); P.kicker({ H: 5.2, x: 0, w: 11, lip: '#ef4444' }); P.run(70, 0.3);
    },
    moon() {
    P.run(40, 0.3); P.pipe({ len: 230, wb: 7, R: 6.4 }); P.kicker({ H: 2.6, x: 0, w: 9, lip: '#a855f7' }); P.run(40, 0.28);
    },
    wilds() {
    P.run(50, 0.34); P.drop(5, 7); for (let i = 0; i < 6; i++) P.rock((rnd() - 0.5) * 40, 1 + rnd() * 1.6); P.run(40, 0.36); P.drop(7, 8);
    P.kicker({ H: 2.4, x: 8, w: 7, lip: '#78350f' }); P.run(60, 0.4); for (let i = 0; i < 8; i++) P.rock((rnd() - 0.5) * 44, 1 + rnd() * 2); P.drop(9, 9); P.run(60, 0.33); P.kicker({ H: 3, x: -6, w: 8, lip: '#78350f' }); P.run(40, 0.3);
      },
  };
  /* sections: which park each stretch of the run belongs to (the Ultimate strings all five together) */
  const sections = [];
  if (def.ultimate) for (const id of ['fresh', 'steel', 'thunder', 'moon', 'wilds']) { const d0 = d; LAY[id](); sections.push(Object.assign({}, PARK[id], { d0, d1: d })); seg(34, 0.3); }
  /* Unlimited: random features, one themed stretch after another, generated as you go */
  const THEMES = ['fresh', 'steel', 'thunder', 'moon', 'wilds'], LIPS = ['#0ea5e9', '#f97316', '#a855f7', '#22c55e', '#ef4444'];
  let theme = 0;
  function genChunk(len) {
    const d0 = d, th = THEMES[theme++ % THEMES.length];
    while (d - d0 < len) {
      const r = rnd();
      if (r < 0.34) P.kicker({ H: 1.4 + rnd() * (th === 'thunder' ? 3.8 : 2.6), x: (rnd() - 0.5) * 14, w: 7 + rnd() * 3, lip: LIPS[Math.floor(rnd() * LIPS.length)] });
      else if (r < 0.62) { const box = rnd() < 0.45, k = rnd(); P.rail({ box, x: (rnd() - 0.5) * 14, w: 0.6 + rnd() * 0.3, parts: k < 0.4 ? [[10 + Math.floor(rnd() * 10), 0.2 + rnd() * 0.12]] : k < 0.75 ? [[6, 0.03], [8 + Math.floor(rnd() * 6), 0.3]] : [[7, 0.32], [6, 0.02], [7, 0.32]], name: box ? (k < 0.4 ? 'Box' : 'Kinked box') : (k < 0.4 ? 'Down rail' : 'Kinked rail') }); }
      else if (r < 0.74) { P.drop(3 + rnd() * 5, 7 + Math.floor(rnd() * 3)); for (let i = 0; i < 3; i++) P.rock((rnd() - 0.5) * 40, 0.8 + rnd() * 1.5); }
      else P.run(30 + Math.floor(rnd() * 40), 0.26 + rnd() * 0.12);
    }
    sections.push(Object.assign({}, PARK[th], { d0, d1: d, unl: 1 }));
  }
  if (def.endless) { genChunk(600); genChunk(600); }
  else if (!def.ultimate) { LAY[def.id](); sections.push(Object.assign({}, def, { d0: 0, d1: d })); }
  let L = d;              // the finish line (Unlimited: the end of what's built so far)
  if (!def.endless) seg(90, 0.04);          // run-out at the bottom
  const base = dd => { if (dd <= 0) return -dd * 0.02; const i = Math.min(prof.length - 2, Math.floor(dd)), f = dd - i; return lerp(prof[i], prof[i + 1], f); };
  const W = def.W, rough = def.id === 'wilds' ? 1 : 0.18;
  /* ---- height ---- */
  function hBase(x, z) {
    const dd = -z, ax = x - cx(dd);
    let h = base(dd);
    const e = Math.abs(ax) - W; if (e > 0) h += Math.min(e * e * 0.022, 60) + e * 0.12;
    h += (nz(x * 0.045, dd * 0.045) - 0.5) * 1.6 * rough + (nz(x * 0.17 + 40, dd * 0.17) - 0.5) * 0.45 * rough;
    if (e > 0) h += (nz(x * 0.03 + 9, dd * 0.03) - 0.5) * Math.min(e, 30) * 0.35;
    if (pipe && dd > pipe.d0 - 12 && dd < pipe.d1 + 12) {
      const k = sstep((dd - pipe.d0 + 12) / 12) * sstep((pipe.d1 + 12 - dd) / 12), r = Math.abs(ax) - pipe.wb, R = pipe.R;
      if (r > 0) { const u = Math.min(r, R * 0.985); let ph2 = R - Math.sqrt(R * R - u * u); if (r > R * 0.985) ph2 += (r - R * 0.985) * 0.08; h += ph2 * k; }
    }
    return h;
  }
  function kickH(k, x, dd) {
    const t = dd - k.d0; if (t < 0 || t > k.Lr + k.T + k.Ll) return 0;
    const lat = Math.abs(x - cx(dd) - k.x) - k.w / 2, lf = lat <= 0 ? 1 : lat >= 2.5 ? 0 : 1 - sstep(lat / 2.5);
    if (!lf) return 0;
    let y;
    if (t <= k.Lr) y = k.H * Math.pow(t / k.Lr, k.ramp ? 1 : 1.7);
    else if (t <= k.Lr + k.T) y = k.H * (k.ramp ? 1 : 0.8);
    else y = k.H * (k.ramp ? 1 : 0.8) * (1 - sstep((t - k.Lr - k.T) / k.Ll));
    return y * lf;
  }
  const kbin = new Map(), binKick = k => { const b = Math.floor(k.d0 / 40); if (!kbin.has(b)) kbin.set(b, []); kbin.get(b).push(k); };
  for (const k of kick) binKick(k);
  function h(x, z) { let y = hBase(x, z); const dd = -z, b = Math.floor(dd / 40); for (let i = b - 2; i <= b; i++) for (const k of kbin.get(i) || []) if (dd >= k.d0 && dd <= k.d0 + k.Lr + k.T + k.Ll) y += kickH(k, x, dd); return y; }
  const normal = (x, z) => { const e = 0.12; return V.norm([h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)]); };
  // trees beside the course (and among it in the Wilds), never on a feature
  const featureNear = (x, dd) => kick.some(k => dd > k.d0 - 8 && dd < k.d0 + k.Lr + k.T + k.Ll + 6 && Math.abs(x - cx(dd) - k.x) < k.w / 2 + 6) || rails.some(r => dd > -r.a[2] - 6 && dd < -r.b[2] + 6 && Math.abs(x - r.a[0]) < 6) || (pipe && dd > pipe.d0 - 6 && dd < pipe.d1 + 6 && Math.abs(x - cx(dd)) < pipe.wb + pipe.R + 6);
  function addTrees(A, B) {
  for (let dd = A; dd < B; dd += 3.2) for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) { const off = W + 5 + rnd() * 55; if (rnd() < 0.62) { const x = cx(dd) + side * off, z = -(dd + rnd() * 3); trees.push({ x, z, y: hBase(x, z), s: 0.8 + rnd() * 0.9 }); } }
  }
  for (const sc of sections) if (sc.id === 'wilds' && sc.d0 >= A - 1 && sc.d0 < B) for (let i = 0; i < 230; i++) { const dd = sc.d0 + 40 + rnd() * (sc.d1 - sc.d0 - 60), x = cx(dd) + (rnd() - 0.5) * 2 * (W - 3); if (!featureNear(x, dd)) trees.push({ x, z: -dd, y: hBase(x, -dd), s: 0.7 + rnd() * 0.8, hit: 1 }); }
  for (const r of rocks) if (r.wx == null) { const x = cx(r.d) + r.x; r.wx = x; r.z = -r.d; r.y = hBase(x, -r.d); }
  }
  addTrees(-20, def.endless ? L : L + 80);
  const tbin = new Map(), binTree = t => { const k = Math.floor(-t.z / 10); if (!tbin.has(k)) tbin.set(k, []); tbin.get(k).push(t); };
  for (const t of trees) binTree(t);
  const secAt = dd => { for (const sc of sections) if (dd < sc.d1 + 17) return sc; return sections[sections.length - 1]; };
  const toArr = v => typeof v === 'string' ? GL3D.hex(v) : v, toHex = c => '#' + c.map(x => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  const mixEnv = (A, B, t) => { const o = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const a = A[k], b = B[k]; if (a == null || b == null) { o[k] = t < 0.5 ? (a != null ? a : b) : (b != null ? b : a); continue; } if (typeof a === 'number') o[k] = lerp(a, b, t); else { const x = toArr(a), y = toArr(b); o[k] = x.map((v, i) => lerp(v, y[i], t)); } } o.sky = toHex(toArr(o.skyHorizon || '#bfdbfe')); return o; };
  const envAt = dd => { const i = sections.indexOf(secAt(dd)), sc = sections[i], nx = sections[i + 1]; if (!nx) return sc.env; const t = sstep((dd - (sc.d1 - 40)) / 80); return t <= 0 ? sc.env : mixEnv(sc.env, nx.env, t); };
  const PKo = { def, L, W, prof, kick, rails, rocks, trees, tbin, pipe, sections, secAt, envAt, cx, base, hBase, h, normal, kickH, start: [cx(12), 0, -12] };
  /** Unlimited: build `len` more metres; returns what's new (for the meshes) */
  PKo.extend = len => {
    const d0 = d, nk = kick.length, nr = rails.length, nt = trees.length, nro = rocks.length;
    genChunk(len); L = d; PKo.L = d;
    for (const k of kick.slice(nk)) binKick(k);
    addTrees(d0, d);
    for (const t of trees.slice(nt)) binTree(t);
    return { d0, d1: d, kick: kick.slice(nk), rails: rails.slice(nr), trees: trees.slice(nt), rocks: rocks.slice(nro) };
  };
  return PKo;
}

/* ---------------- tricks + scoring ---------------- */
const SPIN_PTS = [0, 350, 1000, 1900, 3200, 4800, 6800, 9200, 12000, 15500, 19500, 24000];
const FLIP_PTS = [0, 2400, 6200, 11000, 17000, 24000];
const ROLL_PTS = [0, 2000, 5200, 9500, 15000];
const LINE_STEP = 0.3, VARIETY = [1, 0.7, 0.45, 0.3];
const MULT_NAME = ['', '', 'Double ', 'Triple ', 'Quad ', 'Quint '];
/** names and scores one air from its rotations (degrees, signed), grabs ({name: seconds}) and air time */
function scoreAir(a) {
  const n180 = Math.round(Math.abs(a.spin) / 180), sp = n180 * 180, fl = Math.round(Math.abs(a.flip) / 360), ro = Math.round(Math.abs(a.roll) / 360);
  const dir = a.spin > 0 ? 'Left' : 'Right', sw = a.sw ? 'Switch ' : '';
  let name = '', off = false;
  if (fl >= 1 && ro >= 1 && n180 >= 2) { name = `${dir} ${MULT_NAME[Math.max(fl, ro)]}Bio ${sp}`; off = true; }
  else if (ro >= 1 && n180 >= 2) { name = `${dir} ${MULT_NAME[ro]}Cork ${sp}`; off = true; }
  else if (fl >= 1 && n180 >= 2) { name = `${dir} ${MULT_NAME[fl]}${a.flip > 0 ? 'Rodeo' : 'Misty'} ${sp}`; off = true; }
  else if (fl >= 1) name = `${MULT_NAME[fl]}${a.flip > 0 ? 'Backflip' : 'Frontflip'}${n180 === 1 ? ' 180' : ''}`;
  else if (ro >= 1) name = n180 >= 1 ? `${dir} ${MULT_NAME[ro]}Flat ${sp}` : `${MULT_NAME[ro]}Sideflip`;
  else if (n180 >= 1) name = `${dir} ${sp}`;
  const grabs = Object.entries(a.grabs || {}).filter(([, t]) => t >= 0.25).sort((x, y) => y[1] - x[1]);
  let pts = SPIN_PTS[Math.min(n180, SPIN_PTS.length - 1)] + FLIP_PTS[Math.min(fl, FLIP_PTS.length - 1)] * (n180 >= 2 ? 0.8 : 1) + ROLL_PTS[Math.min(ro, ROLL_PTS.length - 1)] * (n180 >= 2 ? 0.8 : 1);
  if (off) pts *= 1.15;
  if (!name) { if (grabs.length) name = 'Straight air'; else if (a.air >= 1.1) name = 'Straight air'; else return null; pts = Math.max(pts, 220 * a.air); }
  name = sw + name;
  if (grabs.length) { const best = grabs[0][1]; pts *= best >= 0.9 ? 1.35 : 1.2; pts *= 1 + 0.1 * (Math.min(3, grabs.length) - 1); name += ' ' + grabs.slice(0, 3).map(g => g[0]).join(' '); }
  if (a.sw) pts *= 1.1;
  if (a.air > 1.6) pts *= 1.1;
  return { name, base: name.replace(/ (Mute|Safety|Japan|Tail|Nose|Critical|Truck Driver|Blunt|Octo)/g, ''), pts: Math.round(pts), n180, fl, ro };
}

/* the run + the line in progress */
const RUN = { t: 0, total: 0, tricks: [], line: null, recent: [], bestLine: 0, done: false };
function newLine() { return { items: [], sum: 0, idle: 0 }; }
function lineValue(l) { return l ? Math.round(l.sum * (1 + LINE_STEP * (l.items.length - 1))) : 0; }
function addToLine(name, base, pts, kind) {
  const rep = RUN.recent.filter(x => x === base).length, f = VARIETY[Math.min(rep, VARIETY.length - 1)];
  RUN.recent.push(base); if (RUN.recent.length > 4) RUN.recent.shift();
  const v = Math.round(pts * f);
  if (!RUN.line) RUN.line = newLine();
  RUN.line.items.push({ name, pts: v, kind, rep: f < 1 }); RUN.line.sum += v; RUN.line.idle = 0;
  return v;
}
function bankLine() {
  const l = RUN.line; if (!l || !l.items.length) { RUN.line = null; return 0; }
  const v = Math.round(lineValue(l) * (RUN.mult || 1) * (typeof SLMOD !== 'undefined' ? SLMOD.score : 1)); RUN.total += v; RUN.tricks.push(...l.items.map(i => ({ ...i, line: l.items.length }))); RUN.bestLine = Math.max(RUN.bestLine, v);
  RUN.line = null; return v;
}
function loseLine() { const l = RUN.line; RUN.line = null; if (l && l.items.length) RUN.tricks.push({ name: 'Crash — line lost', pts: -lineValue(l), lost: 1 }); }

window.SLOPES_CORE = { $, clamp, lerp, sstep, fmt, DEG, TAU, wrapA, esc, clone, V, Q, fwdOf, hdOf, get SV() { return SV; }, set SV(v) { SV = v; }, save, ITEMS, ITEM, GRABS, GRAB_UNLOCK, TIERS, tierXP, passInfo, tierReward, owns, grabOwned, PARKS, PARK, buildPark, scoreAir, RUN, newLine, lineValue, addToLine, bankLine, loseLine };

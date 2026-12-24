/* Turbo racer: the circuits. Each one is drawn by hand; the shape, hills and bridges come from the shared track compiler (sj-kart/tracks.js).
   Row: [name, look, road width, metres per grid square, height profile, features, route, widest corner radius]
   Features: T tunnel · W ice or wet road · G gravel patch · B concrete blocks (chicane) · R sliding barrier
             S split road (thin fast lane with boosts, wide safe lane) · J jump · N road narrows */
(() => {
'use strict';
const ROWS = [
  ['Green Valley', 0, 18, 82, '0 0 4 9 6 2 0', 'G1 B1 J1', '1,6 8,6 10,4.6 9.4,2 7,2.8 5,1 2,1.2 0,3.6', 60],
  ['Desert Canyon', 0, 17, 84, '0 0 10 18 8 2 0', 'T1 G2 B1 J1', '0,5 7,5 9,4 9,1 6.6,0 5.6,3 4.2,3 3.4,0 1,0 0,2', 46],
  ['Neon City', 0, 16, 70, '0 0 0 0 5 5 0 0', 'W1 R1 B2 T1 S1', '0,6 4,6 4,4 7,4 7,6 10,6 10,2 8,2 8,0 5,0 5,2 2,2 2,0 0,0', 26],
  ['Snow Peak', 0, 16, 78, '0 2 8 14 21 28 32 24 10 0', 'W3 T1 J1 N1', '0,7.2 7,7.2 9,6.2 8,4.8 2,4.8 1,3.8 2,2.8 8,2.8 9,1.4 7,0 0,0 -2,3.6', 40],
  ['Coastal Run', 0, 18, 88, '0 1 6 12 4 9 2 0', 'G2 J1 S1 R1 W1', '0,4 4,5 8,4.4 12,5.4 13.4,3.4 10,2.4 9.4,0 6,1.6 3,0 0,1', 90],
  ['Autumn Woods', 0, 15, 84, '0 0 5 11 7 13 5 1', 'G2 W1 T1 B2 J1', '0,6 5,6 6,4.4 7.4,6 9.4,6 9.4,2.6 7.8,3.6 6.4,2.2 4.8,3.6 3.4,2 5,0 1.4,0 1.6,3 0,3.6', 36],
  ['Volcano Ring', 0, 16, 60, '0 4 12 20 14 6 0', 'S1 R2 T1 B1 N1', '0,9 8,9 11,6 11,2.4 8,0 3,0 0.4,2.6 1,5.6 4,6.6 7,5 6,2.6 3.4,3.4 3.4,11.4 -1,11.4', 44],
  ['Moon Base', 0, 17, 86, '0 3 8 3 0 6 12 5', 'J3 S1 W1 R1', '0,0 4,0 8,5 11,5 12.4,2.5 11,0 8,0 4,5 1,5 -1.4,2.5', 70],
  ['Jungle Loop', 0, 14, 74, '0 5 2 9 4 12 6 1', 'G3 T1 J2 B1 N1', '0,8 3,8 4,6.4 6,8 8,8 9.4,6 7.4,4.8 9.4,3.4 8.6,1 6,0 5.4,2.4 3.6,2.4 3,0 0.6,0.4 1.6,3.4 -0.6,5', 34],
  ['Farm Fields', 0, 17, 92, '0 0 2 6 1 7 2 0', 'G3 B2 S1 J2', '0,5 8,5 8,3.4 11,3.4 11,0 6.4,0 6.4,1.8 4.4,1.8 4.4,0 0,0', 24],
  ['Ice Lake', 0, 19, 80, '0 0 1 3 0 2 0 0', 'W5 R2 B1', '0,6 5,7 9,6 11,3.4 8.4,2.8 7,4.6 5,3 6.6,0.6 3.4,0 2.6,2.6 0,2.8', 80],
  ['Midnight Forest', 0, 14, 80, '0 6 14 6 12 20 9 1', 'T2 W1 B2 J1 N2 G1', '0,7 6,7 7,5.6 5.2,4.4 7.4,3.2 9.4,4.6 11,3 9.4,0.6 6,1.4 4,0 2.6,1.8 3.6,3.6 1.6,4.8 0,3.4 -1.4,5', 32],
  ['Sunset Strip', 0, 20, 90, '0 0 0 0 7 0 0 0', 'S2 J2 R2 B2 T1', '0,4 15,4 15,2.8 10,2.8 9,1.6 13.4,1.6 13.4,0 1,0 0,1.4 3,2.6 0,2.6', 26],
  ['Canyon Rapids', 0, 15, 84, '0 8 16 6 14 22 10 2', 'J2 G2 T1 R2 B1 N1', '0,7 4.4,7 4.4,2 7,0 9.4,2 7.4,4.4 1.4,4.4 0,2.4 1.4,0 4,0 9.4,7 12,6 11.6,9 0,9', 40],
  ['Grand Prix', 0, 18, 88, '0 0 3 9 13 7 2 0', 'B3 S1 W1 N1 R1', '0,7 9,7 9.7,5.9 11,7 13,6 12,4 9,4.4 8,3 10,1.6 9,0 6,0 5.4,1.6 4,1.8 3.4,0 1,0 0,2 2.6,3.4 1.6,5 -0.6,4.6', 40],
  ['Midnight Mile 2027', 0, 17, 82, '0 4 10 16 10 18 8 1', 'S2 R2 T1 J2 W1 B1', '0,6 5,6 5,3 8,3 8,8 12,8 12,5 6.6,5 6.6,0 12,0 12,2 3.2,2 3.2,0 0,0', 30],
  ['Frozen Countdown', 0, 15, 64, '0 8 18 28 34 26 16 6 0', 'W4 T2 J2 R2 B2 N1', '0,9 7,9 10,7.4 10,2 7.6,0 2.4,0 0,2 0,5.6 2,7 6,7 7.8,5.6 7.8,3.4 6,2 3.6,2 2.2,3.6 3.4,5 14,5 14,10.6 0,10.6', 34],
];
const N = KartTracks.N, lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** a new circuit from a number: corners at uneven distances, some pulled far in, some sharp */
function randomRow(seed) {
  const r = rng(seed * 7919 + 13), n = 8 + (r() * 7 | 0), pts = []; let a = -2.2;
  for (let i = 0; i < n; i++) { a += Math.PI * 2 / n * (0.72 + r() * 0.56); const q = i < 2 ? 5 : 2.4 + r() * 3.6; pts.push([5.5 + Math.cos(a) * q * 1.35, 4.5 + Math.sin(a) * q]); if (a > 3.6) break; }
  const F = 'TWGBRSJN', c = {}; for (let i = 0; i < 6 + (r() * 4 | 0); i++) { const k = F[r() * 8 | 0]; c[k] = Math.min(3, (c[k] || 0) + 1); }
  return ['Random #' + seed, 0, 14 + (r() * 5 | 0), 78 + r() * 16, '0 ' + Array.from({ length: 6 }, () => (r() * (6 + r() * 16)).toFixed(0)).join(' '), Object.keys(c).map(k => k + c[k]).join(' '), pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' '), 28 + r() * 50];
}
/** everything the game needs to know about one circuit */
function build(row, tier) {
  const c = KartTracks.compile(row), { P, H, X, L, mpi } = c, h = c.w / 2, r = rng(c.n.length * 977 + P.length + Math.round(L)), { R: room } = KartTracks.room(c);
  const wrap = i => ((i % N) + N) % N, m2i = m => Math.max(1, Math.round(m / mpi)), cyc = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); };
  const T = P.map((_, i) => { const a = P[wrap(i - 1)], b = P[wrap(i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const turn = (i, m) => { let s = 0; const k = m2i(m); for (let q = 0; q < k; q++) { const a = T[wrap(i + q)], b = T[wrap(i + q + 1)]; s += Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])); } return s; };
  const side = i => { const a = T[wrap(i)], b = T[wrap(i + m2i(40))]; return Math.sign(a[0] * b[1] - a[1] * b[0]) || 1; };   // +1: the road bends towards positive offsets
  const objs = [], busy = [], want = {}; for (const f of row[5].split(' ')) want[f[0]] = +f.slice(1);
  const crossNear = (i, len, m) => X.some(([a, b]) => [a, b].some(q => q > i - m2i(m) && q < i + len + m2i(m)));
  const spot = (m, pad, score) => { const len = m2i(m); let best = -1, bs = -1e9; for (let i = m2i(130); i < N - m2i(110) - len; i += 2) { if (busy.some(([a, b]) => i < b + m2i(pad) && i + len > a - m2i(pad))) continue; const s = score(i, len); if (s == null) continue; const v = s + r() * 0.35; if (v > bs) { bs = v; best = i; } } if (best >= 0) busy.push([best, best + len]); return best; };
  const each = (k, fn) => { for (let q = 0; q < (want[k] || 0); q++) fn(q); };
  each('J', () => { const m = 74, i = spot(m, 24, (i, len) => crossNear(i, len, 40) || turn(i, m + 40) > 0.3 ? null : 1 - turn(i, m + 40)); if (i < 0) return; const up = m2i(24), k0 = H[wrap(i + up)]; for (let q = 0; q <= up; q++) H[wrap(i + q)] += 2.5 * Math.pow(q / up, 1.6); H[wrap(i + up + 1)] = Math.min(H[wrap(i + up + 1)], k0) - 0.1; objs.push({ k: 'jump', i0: i, i1: i + up }); });
  each('S', () => { const m = 120, i = spot(m, 26, (i, len) => crossNear(i, len, 24) ? null : 1.6 - Math.abs(turn(i, m) - 0.5)); if (i < 0) return; const s = side(i + m2i(m / 2)); objs.push({ k: 'split', i0: i, i1: i + m2i(m), at: s * h * 0.34, s }); });
  each('T', () => { const m = 130 + r() * 90, i = spot(m, 20, (i, len) => { if (X.some(([a, b]) => [a, b].some(q => q > i - m2i(24) && q < i + len + m2i(24)))) return null; let mr = 1e9; for (let q = i; q < i + len; q += 3) mr = Math.min(mr, room[wrap(q)]); return mr < c.w + 7 ? null : turn(i, m) * 0.8; }); if (i >= 0) objs.push({ k: 'tunnel', i0: i, i1: i + m2i(m) }); });
  each('R', () => { const i = spot(16, 34, (i, len) => crossNear(i, len, 20) || turn(i - m2i(50), 60) > 0.5 ? null : 1); if (i >= 0) objs.push({ k: 'gate', i: i + m2i(8), hw: h * (0.36 + tier * 0.08), amp: h * 0.58, sp: 0.9 + tier * 0.7 + r() * 0.3, ph: r() * 6 }); });
  each('B', () => { const n = tier > 0.45 ? 3 : 2, gap = 46 - tier * 10, m = gap * n, i = spot(m, 30, (i, len) => crossNear(i, len, 16) || turn(i - m2i(30), m + 40) > 0.6 ? null : 1); if (i < 0) return; const s = r() < 0.5 ? -1 : 1; for (let q = 0; q < n; q++) { const w = h * (0.42 + tier * 0.12), sg = q % 2 ? -s : s; objs.push({ k: 'block', i: i + m2i(8 + q * gap), at: sg * (h - w), hw: w }); } });
  each('N', () => { const m = 70, i = spot(m, 26, (i, len) => 0.5 + turn(i, m) * 0.4); if (i >= 0) objs.push({ k: 'narrow', i0: i, i1: i + m2i(m), hw: h * (0.62 - tier * 0.1) }); });
  each('W', () => { const m = 60 + r() * 40, i = spot(m, 16, (i, len) => 0.3 + Math.min(1, turn(i, m))); if (i >= 0) objs.push({ k: 'ice', i0: i, i1: i + m2i(m) }); });
  each('G', () => { const m = 44 + r() * 22, i = spot(m, 16, (i, len) => 0.4 + Math.min(0.8, turn(i, m))); if (i >= 0) { const s = side(i + m2i(m / 2)); objs.push({ k: 'gravel', i0: i, i1: i + m2i(m), lo: s > 0 ? 0.1 * h : -h, hi: s > 0 ? h : -0.1 * h }); } });   // it lies on the inside: the short way is the slow way
  objs.sort((a, b) => (a.i0 ?? a.i) - (b.i0 ?? b.i));
  const deck = H.map((y, i) => X.some(([, o]) => cyc(i, o) * mpi < 27)), covered = new Uint8Array(N); for (const o of objs) if (o.k === 'tunnel') for (let q = o.i0; q <= o.i1; q++) covered[wrap(q)] = 1;
  const wall = H.map((y, i) => covered[i] || deck[i] || y > 2.2 ? 1 : 0);   // rails: the car cannot leave the road here
  const half = new Array(N).fill(h); for (const o of objs) if (o.k === 'narrow') for (let q = o.i0; q <= o.i1; q++) { const e = Math.min(1, Math.min(q - o.i0, o.i1 - q) / m2i(16)); half[wrap(q)] = lerp(h, o.hw, e); wall[wrap(q)] = 1; }
  /** a smooth line that stays inside the free part of the road; which: 0 keeps to the wide lane of a split, 1 takes the thin one */
  const line = which => {
    const lo = half.map(v => -v + 1.8), hi = half.map(v => v - 1.8);
    for (const o of objs) {
      if (o.k === 'split') for (let q = o.i0 - m2i(14); q <= o.i1 + m2i(4); q++) { const j = wrap(q); if ((which === 1) === (o.s > 0)) lo[j] = Math.max(lo[j], o.at + 1.7); else hi[j] = Math.min(hi[j], o.at - 1.7); }
      if (o.k === 'block') for (let q = o.i - m2i(7); q <= o.i + m2i(6); q++) { const j = wrap(q); if (o.at > 0) hi[j] = Math.min(hi[j], o.at - o.hw - 1.7); else lo[j] = Math.max(lo[j], o.at + o.hw + 1.7); }
      if (o.k === 'gravel') for (let q = o.i0; q <= o.i1; q++) { const j = wrap(q); if (o.lo > 0) hi[j] = Math.min(hi[j], o.lo - 0.9); else lo[j] = Math.max(lo[j], o.hi + 0.9); }
    }
    const f = lo.map((v, i) => clamp(0, v, hi[i]));
    for (let it = 0; it < 240; it++) for (let i = 0; i < N; i++) { const a = wrap(i - 2), b = wrap(i + 2), t = T[i], n = [-t[1], t[0]], ax = P[a][0] - T[a][1] * f[a], ay = P[a][1] + T[a][0] * f[a], bx = P[b][0] - T[b][1] * f[b], by = P[b][1] + T[b][0] * f[b]; const m = ((ax + bx) / 2 - P[i][0]) * n[0] + ((ay + by) / 2 - P[i][1]) * n[1]; f[i] = clamp(f[i] + (m - f[i]) * 0.9, lo[i], hi[i]); }
    const pt = f.map((v, i) => [P[i][0] - T[i][1] * v, P[i][1] + T[i][0] * v]), rad = pt.map((p, i) => { const s = Math.max(2, m2i(9)), a = pt[wrap(i - s)], b = pt[wrap(i + s)], A = Math.hypot(p[0] - a[0], p[1] - a[1]), B = Math.hypot(b[0] - p[0], b[1] - p[1]), C = Math.hypot(b[0] - a[0], b[1] - a[1]), ar = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / 2; return ar < 0.01 ? 9999 : A * B * C / (4 * ar); });
    return { f, rad };
  };
  return { name: c.n, w: c.w, P, T, H, L, X, mpi, objs, deck, wall, half, covered, room, lines: [line(0), line(1)] };
}
window.Circuits = { ROWS, N, build, randomRow };
})();

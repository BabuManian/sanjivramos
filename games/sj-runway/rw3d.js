/* Runway Rush 3D — the renderer (see SPEC-3D.md section 5). window.RW3D.create(canvas, { low }) → V
   Own WebGL renderer (WebGL 1): fashion shader with procedural patterns in the figure's rest-pose coordinates and finishes that change the
   lighting (satin sheen, glitter glints, velvet rim, chrome studio reflections, neon glow shells, sheer layers), key/fill/rim + three
   coloured stage spots, glossy catwalk reflections, contact shadows, light beams, point-sprite effects, cinematic cameras.
   The rigged figure is baked once per look into one mesh per rigid segment (≈14 draws per figure) and animated with walk cycles, poses,
   duo poses and spring physics for skirts, capes and hair.
   Draw path stays compatible with ~/.sjtest/glcapture.js: drawArrays, 9-float vertices (pos, normal, colour), uniforms uM, uVP, uCam. */
(() => {
  'use strict';
  if (window.RW3D) return;
  const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, sqrt = Math.sqrt;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* ---------- matrices (column-major, like GL3D.M) ---------- */
  const I4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 16; c += 4) { const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3]; for (let r = 0; r < 4; r++) o[c + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w; }
    return o;
  }
  const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
  const S = (x, y = x, z = x) => { const m = I4(); m[0] = x; m[5] = y; m[10] = z; return m; };
  const RX = a => { const c = cos(a), s = sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const RY = a => { const c = cos(a), s = sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const RZ = a => { const c = cos(a), s = sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const chain = (...ms) => { let m = ms[0]; for (let i = 1; i < ms.length; i++) m = mul(m, ms[i]); return m; };
  const persp = (fy, asp, n, f) => { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v, d = [0, 0, 1]) => { const l = len(v); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : d.slice(); };
  const lerp3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  function lookAt(e, t, up = [0, 1, 0]) {
    const f = unit(sub(t, e)), s = unit(cross(f, up), [1, 0, 0]), u = cross(s, f);
    return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]);
  }
  function inv4(m) {
    const a = m, o = new Float32Array(16);
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; if (!d) return I4(); d = 1 / d;
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  }
  /** a limb frame hanging from a to b; f = about where its front (-z) looks */
  const bone = (a, b, f) => { const y = unit(sub(a, b), [0, 1, 0]), x = unit(cross(f, y), [1, 0, 0]), z = cross(x, y); return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...a, 1]); };
  const rotAxis = (v, ax, a) => { const c = cos(a), s = sin(a), d = dot(ax, v), cr = cross(ax, v); return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)]; };

  /* ---------- colours ---------- */
  const HEXC = new Map();
  const hex = h => { if (Array.isArray(h)) return h; let c = HEXC.get(h); if (c) return c; const n = parseInt(String(h || '#888888').slice(1), 16) || 0; c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; if (HEXC.size < 4096) HEXC.set(h, c); return c; };
  const shade = (c, k) => hex(c).map(v => clamp(k < 0 ? v * (1 + k) : v + (1 - v) * k));
  const luma = c => { const h = hex(c); return h[0] * 0.3 + h[1] * 0.59 + h[2] * 0.11; };
  const hsl = (h, s, l) => { const f = n => { const k = (n + h * 12) % 12, a = s * min(l, 1 - l); return l - a * max(-1, min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };

  /* ---------- the rig (SPEC section 1) ---------- */
  const HIP = 0.8, KNEE = 0.385, SHOULDER = 1.35, ELBOW = 0.29, FORE = 0.352, NECK = 1.45, HEAD = 1.72, LEGX = 0.109, ARMX = 0.268, WAIST = 1.0, PELV = 0.95, SOLE = 0.415;
  const PATS = ['solid', 'stripes', 'bands', 'diag', 'polka', 'check', 'gingham', 'houndstooth', 'argyle', 'stars', 'hearts', 'flowers', 'sequins', 'ombre', 'metallic', 'leopard', 'zebra', 'camo', 'denim', 'zigzag', 'scales', 'galaxy', 'lace', 'tiedye'];
  const PCELL = [1, .05, .07, .05, .045, .13, .035, .035, .09, .07, .065, .08, .014, 1, .18, .08, .11, .28, .06, .06, .035, .3, .04, .4];
  const FINS = ['matte', 'cotton', 'satin', 'silk', 'gloss', 'leather', 'latex', 'metal', 'chrome', 'glitter', 'velvet', 'sheer', 'neon', 'skin', 'hair'];
  const PID = {}, FID = {}; PATS.forEach((p, i) => PID[p] = i); FINS.forEach((f, i) => FID[f] = i);
  /* material table of a figure: fixed body entries, then one per slot */
  const NM = 22, M_SKIN = 0, M_HAIR = 1, M_LIPS = 2, M_EYE = 3, M_BROW = 4, M_SHADOW = 5, M_BLUSH = 6, M_LINER = 7, M_MARK = 8, M_SKIN2 = 9;
  const SLOTMAT = { top: 10, dress: 11, bottom: 12, shoes: 13, outer: 14, back: 15, hat: 16, eyes: 17, face: 17, neck: 18, ears: 19, hands: 20, bag: 21 };
  const PIECES = ['hips', 'skirt', 'thighL', 'thighR', 'shinL', 'shinR', 'chest', 'back', 'armL', 'armR', 'foreL', 'foreR', 'grip', 'hang', 'head', 'hair'];
  const HANG = { handbag: 1, tote: 1, lantern: 1 };   // bags that hang below the fist: drawn upright in world space
  /* hats of the hats pack that hide the hair / press it flat (from people3d.js) */
  const CLOSED = { 6: 1, 25: 1, 34: 1, 36: 1, 40: 1 }, NOFACE = { 25: 1, 34: 1, 36: 1 };
  const RIM = { 27: 0.17, 29: 0.14, 42: 0.15, 1: 0.1, 2: 0.07, 3: 0.17, 4: 0.19, 7: 0.19, 9: 0.17, 10: 0.17, 11: 0.2, 16: 0.13, 18: 0.1, 19: 0.11, 20: 0.1, 23: 0.17, 24: 0.17, 26: 0.11, 28: 0.06, 30: 0.09, 31: 0.09, 32: 0.09, 33: 0.09, 35: 0.1, 38: 0.2, 41: 0.18, 43: 0.18, 44: 0.12 };
  const RIMR = { beret: 0.1, bucket: 0.09, sunhat: 0.1, headscarf: 0.03, visorcap: 0.17 };   // runway-pack hats
  const TIPS = { r_hair_mermaid: 1, r_hair_bangs: 1, r_hair_highpony: 1, r_hair_twintails: 1, r_hair_curlbob: 1 };   // these carry the tips as U
  const under = rim => p => {
    const k = clamp((p[1] - rim + 0.05) / 0.05); if (!k) return p;
    const l = Math.hypot(p[0] / 0.214, (p[1] - 0.04) / 0.203, (p[2] - 0.012) / 0.208); if (l <= 1) return p;
    const s = 1 + (1 / l - 1) * k; return [p[0] * s, 0.04 + (p[1] - 0.04) * s, 0.012 + (p[2] - 0.012) * s];
  };
  function restMats(bw) {
    const lx = LEGX * bw, ax = ARMX * bw, I = I4();
    return { hips: I, skirt: I, chest: I, back: I, head: T(0, HEAD, 0), hair: T(0, HEAD, 0), thighR: T(lx, HIP, 0), thighL: T(-lx, HIP, 0), shinR: T(lx, HIP - KNEE, 0), shinL: T(-lx, HIP - KNEE, 0),
      armR: T(ax, SHOULDER, 0), armL: T(-ax, SHOULDER, 0), foreR: T(ax, SHOULDER - ELBOW, 0), foreL: T(-ax, SHOULDER - ELBOW, 0), grip: chain(T(ax, SHOULDER - ELBOW, 0), T(0, -FORE, -0.008), RX(-PI / 2)), hang: T(ax, SHOULDER - ELBOW - FORE, 0) };
  }

  /* ---------- models ---------- */
  const GM = () => window.GL3DModels;
  const has = n => { const g = GM(); try { return !!(g && g.has(n)); } catch (e) { return false; } };
  /* a missing model: fetch the pack that holds it (packs load on demand, once) */
  const asked = new Set();
  function needPack(n) { const g = GM(), C = window.RWC, pk = C && C.packOf ? C.packOf(n) : null; if (!g || !g.load || !pk || asked.has(pk)) return; asked.add(pk); try { const r = g.load(pk); if (r && r.then) r.then(ok => { if (!ok) setTimeout(() => asked.delete(pk), 5000); }); } catch (e) { asked.delete(pk); } }
  const mdata = n => { const g = GM(); try { return g ? g.data(n) : null; } catch (e) { return null; } };
  const mver = () => { const g = GM(); return g ? g.version : 0; };
  /* far away: corners closer than `cell` become one (audience, chairs) */
  const coarseCache = new Map();
  function coarse(v, cell) {
    const seat = new Map(), out = [], at = n => { const k = Math.round(v[n] / cell) + ',' + Math.round(v[n + 1] / cell) + ',' + Math.round(v[n + 2] / cell); let c = seat.get(k); if (!c) seat.set(k, c = [v[n], v[n + 1], v[n + 2]]); return c; };
    for (let n = 0; n < v.length; n += 27) {
      const a = at(n), b = at(n + 9), c = at(n + 18); if (a === b || b === c || a === c) continue;
      for (const [p, o] of [[a, 0], [b, 9], [c, 18]]) { out.push(p[0], p[1], p[2]); for (let i = 3; i < 9; i++) out.push(v[n + o + i]); }
    }
    return new Float32Array(out);
  }
  function mdataCoarse(n, cell) {
    if (!cell) return mdata(n);
    const key = n + '@' + cell; let d = coarseCache.get(key); if (d && d.v === mver()) return d.d;
    const full = mdata(n); if (!full) return null;
    const o = { lo: full.lo, hi: full.hi }; for (const q of 'STUGH') o[q] = full[q] ? coarse(full[q], cell) : null;
    coarseCache.set(key, { d: o, v: mver() }); return o;
  }

  /* ---------- baking: one piece = one mesh drawn with one matrix ---------- */
  const KC = { S: 0, T: 1, U: 2, G: 3, H: 4 }, WHITE = [1, 1, 1];
  const piece = rest => ({ v: [], x: [], ch: [], n: 0, rest: rest || null, mats: new Set(), y: {}, miss: false });
  /** adds a model to a piece. at = matrix inside the piece; mt/mu = material entries for T and U; o: { bend, flag (1 open eye, 2 shut eye), fixed: { t, u } colours (T/U become fixed), cols, cell } */
  function put(pc, name, at, mt, mu, o = {}) {
    const d = mdataCoarse(name, o.cell); if (!d) { pc.miss = true; return false; }
    const m = at || I4(), a = m[0], b = m[1], c = m[2], e = m[4], f = m[5], g = m[6], i = m[8], j = m[9], k = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
    const X0 = f * k - g * j, X1 = g * i - e * k, X2 = e * j - f * i, Y0 = j * c - k * b, Y1 = k * a - i * c, Y2 = i * b - j * a, Z0 = b * g - c * f, Z1 = c * e - a * g, Z2 = a * f - b * e;
    const R = pc.rest, bend = o.bend, flag = (o.flag || 0) * 10, fx = o.fixed, cols = o.cols;
    for (const q of 'STUGH') {
      const s = d[q]; if (!s) continue;
      let kind = KC[q]; const mi = q === 'U' ? mu : mt;
      let tint = null; if (fx && (q === 'T' || q === 'U' || q === 'H')) { tint = hex(q === 'U' ? (fx.u || fx.t) : fx.t); kind = q === 'H' ? 3 : 0; }
      if (kind === 1 || kind === 2 || kind === 4) pc.mats.add(mi);
      const cc = tint || (cols && cols[mi] ? (q === 'U' ? cols[mi][1] : cols[mi][0]) : WHITE), c0 = cc[0], c1 = cc[1], c2 = cc[2], code = mi * 8 + kind, fixedCol = kind === 0 || kind === 3;
      const nv = s.length / 9, V9 = new Float32Array(s.length), X = new Float32Array(nv * 2);
      let ylo = Infinity, yhi = -Infinity;
      for (let n = 0, w = 0, w2 = 0; n < s.length; n += 9, w += 9, w2 += 2) {
        let px = s[n], py = s[n + 1], pz = s[n + 2]; if (bend) { const p = bend([px, py, pz]); px = p[0]; py = p[1]; pz = p[2]; }
        const x = s[n + 3], y = s[n + 4], z = s[n + 5], nx = X0 * x + Y0 * y + Z0 * z, ny = X1 * x + Y1 * y + Z1 * z, nz = X2 * x + Y2 * y + Z2 * z;
        const l = sqrt(x * x + y * y + z * z) / (sqrt(nx * nx + ny * ny + nz * nz) || 1);   // the length of a normal is its material: keep it
        const wx = a * px + e * py + i * pz + m12, wy = b * px + f * py + j * pz + m13, wz = c * px + g * py + k * pz + m14, sh = s[n + 6];
        V9[w] = wx; V9[w + 1] = wy; V9[w + 2] = wz; V9[w + 3] = nx * l; V9[w + 4] = ny * l; V9[w + 5] = nz * l;
        if (fixedCol) { V9[w + 6] = sh * (tint ? c0 : 1); V9[w + 7] = s[n + 7] * (tint ? c1 : 1); V9[w + 8] = s[n + 8] * (tint ? c2 : 1); } else { V9[w + 6] = sh * c0; V9[w + 7] = sh * c1; V9[w + 8] = sh * c2; }
        X[w2] = code; X[w2 + 1] = (kind === 1 || kind === 2 ? sh : 1) + flag;
        if (kind === 1 && R) { const ry = R[1] * wx + R[5] * wy + R[9] * wz + R[13]; if (ry < ylo) ylo = ry; if (ry > yhi) yhi = ry; }
      }
      pc.ch.push(V9, X); pc.n += nv;
      if (kind === 1 && R && ylo < Infinity) { const Yr = pc.y[mi] || (pc.y[mi] = [Infinity, -Infinity]); Yr[0] = min(Yr[0], ylo); Yr[1] = max(Yr[1], yhi); }
    }
    return true;
  }
  /** all corners of a piece as one pair of arrays */
  function flat(pc) {
    const nv = pc.n + pc.v.length / 9, V9 = new Float32Array(nv * 9), X = new Float32Array(nv * 2); let o9 = 0, o2 = 0;
    for (let i = 0; i < pc.ch.length; i += 2) { V9.set(pc.ch[i], o9); o9 += pc.ch[i].length; X.set(pc.ch[i + 1], o2); o2 += pc.ch[i + 1].length; }
    if (pc.v.length) { V9.set(pc.v, o9); X.set(pc.x, o2); }
    return [V9, X];
  }
  /* plain geometry for stand-ins: boxes and cylinders with a gloss (0..1) in the normal's length */
  function boxV(pc, x0, y0, z0, x1, y1, z1, col, mi, kind, gloss = 0.1, M = null) {
    const c = hex(col), L = 1 + clamp(gloss, 0, 0.97) * 62 / 64 + 0.5 / 64;
    const F = [[[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]]];
    for (const [n, q] of F) for (const ix of [0, 1, 2, 0, 2, 3]) {
      let p = q[ix], nn = n; if (M) { p = xf(M, p); nn = unit([M[0] * n[0] + M[4] * n[1] + M[8] * n[2], M[1] * n[0] + M[5] * n[1] + M[9] * n[2], M[2] * n[0] + M[6] * n[1] + M[10] * n[2]]); }
      const sh = 0.82 + 0.18 * (n[1] * 0.5 + 0.5);
      pc.v.push(p[0], p[1], p[2], nn[0] * L, nn[1] * L, nn[2] * L, c[0] * sh, c[1] * sh, c[2] * sh); pc.x.push(mi * 8 + kind, sh);
    }
    if (kind === 1 || kind === 2 || kind === 4) pc.mats.add(mi);
  }
  function cylV(pc, cx, cz, r0, r1, y0, y1, seg, col, mi, kind, gloss = 0.1, cap = true) {
    const c = hex(col), L = 1 + clamp(gloss, 0, 0.97) * 62 / 64 + 0.5 / 64, P = (a, r, y) => [cx + cos(a) * r, y, cz + sin(a) * r];
    const push = (p, n, sh) => { pc.v.push(p[0], p[1], p[2], n[0] * L, n[1] * L, n[2] * L, c[0] * sh, c[1] * sh, c[2] * sh); pc.x.push(mi * 8 + kind, sh); };
    const sl = (r0 - r1) / (y1 - y0 || 1);
    for (let s = 0; s < seg; s++) {
      const a0 = s / seg * TAU, a1 = (s + 1) / seg * TAU, n0 = unit([cos(a0), sl, sin(a0)]), n1 = unit([cos(a1), sl, sin(a1)]);
      const A = P(a0, r0, y0), B = P(a1, r0, y0), C = P(a1, r1, y1), D = P(a0, r1, y1);
      for (const [p, n] of [[A, n0], [C, n1], [B, n1], [A, n0], [D, n0], [C, n1]]) push(p, n, 0.9);
      if (cap) { const top = [cx, y1, cz]; for (const p of [top, P(a0, r1, y1), P(a1, r1, y1)]) push(p, [0, 1, 0], 1); }
    }
    if (kind === 1 || kind === 2 || kind === 4) pc.mats.add(mi);
  }

  /* ---------- shaders ---------- */
  const FS_HEAD = `#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#ifdef GL_OES_standard_derivatives
#define FW(x) fwidth(x)
#else
#define FW(x) (abs(x)*0.0+0.02)
#endif
`;
  const MAIN_VS = `precision highp float;
attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;attribute vec2 aX;
uniform mat4 uVP;uniform mat4 uM;uniform mat4 uRest;uniform mat4 uRefl;
uniform vec4 uMA[${NM}];uniform vec4 uMB[${NM}];uniform vec4 uMF[${NM}];
uniform float uBlink;uniform float uShell;
varying vec4 vW;varying vec4 vN;varying vec4 vR;varying vec4 vRN;varying vec4 vA;varying vec4 vB;varying vec4 vF;
void main(){
 float code=aX.x+.01;float kind=floor(mod(code,8.));float mi=floor(code/8.);
 float fl=floor(aX.y/10.+.001);float sh=aX.y-fl*10.;
 float L=length(aN);float q=max(L-1.,0.)*64.;float g=floor(q)/64.;float surf=floor(g*.5+.002);g-=2.*surf;float wear=(fract(q)-.5)/.45;
 int i=int(mi+.5);vec4 A=uMA[i];vec4 B=uMB[i];vec4 F=uMF[i];
 vec3 ca=aC;vec3 cb=aC;float pat=0.;float fin=-1.;float al=1.;
 if(kind>.5&&kind<1.5){ca=A.rgb*sh;cb=B.rgb*sh;pat=A.w;fin=F.x;al=F.w;}
 else if(kind>1.5&&kind<2.5){ca=B.rgb*sh;cb=ca;fin=(F.x>10.5&&F.x<11.5)?2.:F.x;}
 else if(kind>2.5&&kind<3.5){fin=-2.;}
 else if(kind>3.5){ca=A.rgb;cb=ca;fin=-2.;}
 bool hide=(fl>.5&&fl<1.5&&uBlink>.5)||(fl>1.5&&uBlink<.5);
 if(uShell>.5&&!(fin>11.5&&fin<12.5))hide=true;
 vec4 w=uM*vec4(aP,1.);vec3 n=(uM*vec4(aN,0.)).xyz;
 if(uShell>.5)w.xyz+=normalize(n)*.012;
 vec4 r=uRest*vec4(aP,1.);vec3 rn=(uRest*vec4(aN,0.)).xyz;
 vW=vec4(w.xyz,kind);vN=vec4(n,g);vR=vec4(r.xyz,pat);vRN=vec4(rn,surf);vA=vec4(ca,B.w);vB=vec4(cb,fin);vF=vec4(F.y,F.z,al,wear);
 gl_Position=hide?vec4(2.,2.,2.,1.):uVP*(uRefl*w);
}`;
  /* patterns: u in pattern cells; returns (t = a→b, extra (+white / -dark), seed for glints, hole) */
  const PAT_GLSL = `
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec3 h33(vec3 p3){p3=fract(p3*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yxz+33.33);return fract((p3.xxy+p3.yxx)*p3.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.07+5.3)*.3+vn(p*4.13+1.7)*.2;}
float aaf(float d,float w){return clamp(d/max(w,1e-4)+.5,0.,1.);}
float sdStar(vec2 p,float r){float a=atan(p.y,p.x);float sg=1.2566;a=mod(a+sg*.5,sg)-sg*.5;vec2 q=length(p)*vec2(cos(a),abs(sin(a)));vec2 A=vec2(r,0.),B=vec2(r*.42*cos(.6283),r*.42*sin(.6283));vec2 pa=q-A,ba=B-A;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);float d=length(pa-ba*h);return (ba.x*pa.y-ba.y*pa.x)>0.?-d:d;}
float dot2(vec2 v){return dot(v,v);}
float sdHeart(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.)return sqrt(dot2(p-vec2(.25,.75)))-.35355;return sqrt(min(dot2(p-vec2(0.,1.)),dot2(p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y);}
vec4 pat(float id,vec2 u){
 vec2 fw=FW(u);float w=max(fw.x,fw.y)*1.2;float t=0.,ex=0.,sp=0.,ho=0.;
 if(id<1.5){t=aaf(abs(fract(u.x)-.5)-.25,w);}
 else if(id<2.5){t=aaf(abs(fract(u.y)-.5)-.25,w);}
 else if(id<3.5){t=aaf(abs(fract((u.x+u.y)*.7071)-.5)-.25,w);}
 else if(id<4.5){vec2 g=u;g.x+=.5*mod(floor(g.y),2.);g=fract(g)-.5;t=aaf(.27-length(g),w);}
 else if(id<5.5){float bx=aaf(.2-abs(fract(u.x)-.5),w),by=aaf(.2-abs(fract(u.y)-.5),w);float lx=aaf(.022-abs(fract(u.x+.5)-.5),w),ly=aaf(.022-abs(fract(u.y+.5)-.5),w);t=clamp((bx+by)*.42+bx*by*.3,0.,1.);ex=max(lx,ly)*.5-bx*by*.1;}
 else if(id<6.5){float bx=aaf(abs(fract(u.x)-.5)-.25,w),by=aaf(abs(fract(u.y)-.5)-.25,w);t=(bx+by)*.5;}
 else if(id<7.5){vec2 q=fract(u);float ix=aaf(.5-q.x,w),iy=aaf(.5-q.y,w);float st=aaf(abs(fract((q.x+q.y)*2.)-.5)-.25,w*2.);t=ix*iy+(ix*(1.-iy)+(1.-ix)*iy)*st;}
 else if(id<8.5){vec2 r=vec2(u.x+u.y*.6,u.x-u.y*.6);float cx=aaf(abs(fract(r.x*.5)-.5)-.25,w),cy=aaf(abs(fract(r.y*.5)-.5)-.25,w);float dm=cx+cy-2.*cx*cy;float l=max(aaf(.035-abs(fract(r.x+.5)-.5),w),aaf(.035-abs(fract(r.y+.5)-.5),w));t=max(dm*.55,l);}
 else if(id<9.5){vec2 g=u;float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 c=floor(g);vec2 p=fract(g)-.5;float a=h21(c)*6.28;p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;t=aaf(-sdStar(p,.36),w);}
 else if(id<10.5){vec2 g=u;g.x+=.5*mod(floor(g.y),2.);vec2 p=(fract(g)-vec2(.5,.1))*1.35;t=aaf(-sdHeart(p)/1.35,w);}
 else if(id<11.5){vec2 g=u;float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 c=floor(g);vec2 p=fract(g)-.5;float r=length(p);float a=atan(p.y,p.x)+h21(c)*6.28;float pr=.17+.15*abs(cos(2.5*a));t=aaf(pr-r,w);float cn=aaf(.075-r,w);ex=cn*.75;t*=1.-cn;}
 else if(id<12.5){vec2 g=u*vec2(1.,1.25);float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 c=vec2(floor(g.x),row);vec2 q=fract(g)-.5;float d=length(q);t=smoothstep(.3,.5,d)*.55;ex=(.5-d)*.35+(h21(c)-.5)*.2;sp=h21(c+3.7);}
 else if(id<14.5){t=fbm(u*.9)*.8;ex=(fbm(u*vec2(.4,4.))-.5)*.35;sp=-1.;}
 else if(id<15.5){vec2 c=floor(u),f=fract(u);float d1=9.;vec2 best=vec2(0.);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j));vec2 pp=o+.2+.6*vec2(h21(c+o),h21(c+o+9.1))-f;float d=dot(pp,pp);if(d<d1){d1=d;best=c+o;}}d1=sqrt(d1);float wob=(vn(u*3.+best)-.5)*.12;float ring=aaf(.085-abs(d1-.25-wob),w)*step(.22,vn(u*4.3+best*1.7));t=ring;ex=-aaf(.2-d1,w)*.18;}
 else if(id<16.5){float s=sin(u.y*3.1416+fbm(u*.6)*5.+u.x*.8);t=smoothstep(-.12,.12,s);}
 else if(id<17.5){float n1=fbm(u*.6),n2=fbm(u*.6+7.3);t=smoothstep(.47,.52,n1);ex=-.45*smoothstep(.55,.59,n2);}
 else if(id<18.5){float s=fract((u.x+u.y)*6.);float ln=smoothstep(0.,.18,s)*smoothstep(.62,.44,s);float wash=fbm(u*.35);float vis=1.-smoothstep(.04,.12,w);t=.38*wash+.16*ln*vis;ex=(h21(floor(u*vec2(30.,90.)))-.5)*.1*vis-.05*(1.-wash);}
 else if(id<19.5){float y=u.y+abs(fract(u.x)-.5)*1.2;t=aaf(abs(fract(y)-.5)-.25,w*1.5);}
 else if(id<20.5){vec2 g=u;float row=floor(g.y);g.x+=.5*mod(row,2.);vec2 q=fract(g)-vec2(.5,0.);float d=length(q);t=aaf(abs(d-.5)-.06,w)*.85;ex=.35*(.6-d);sp=h21(vec2(floor(g.x),row));}
 else if(id<21.5){float n=fbm(u*.5+fbm(u*.3)*1.6);t=smoothstep(.32,.8,n);vec2 g=u*7.;float st=h21(floor(g));float star=st>.955?aaf(.14-length(fract(g)-.5),w*7.):0.;ex=star*1.3+pow(fbm(u*1.3+4.),4.)*1.6;}
 else if(id<22.5){vec2 g=u;g.x+=.5*mod(floor(g.y),2.);vec2 q=fract(g)-.5;float d=length(q);float a=atan(q.y,q.x);float big=aaf(.15+.02*cos(a*6.)-d,w);vec2 q3=fract(u*3.)-.5;float sm=aaf(.17-length(q3),w*3.)*(1.-aaf(.36-d,w));ho=max(big,sm);t=aaf(.028-abs(d-.27-.02*cos(a*8.)),w)*.8;}
 else{vec2 c=floor(u+.5);vec2 q=u-c;float r=length(q);float a=atan(q.y,q.x);float s=sin(a*3.+r*13.+fbm(u*2.)*3.);t=.5+.5*s;ex=.28*smoothstep(.75,1.,s)-.08;}
 return vec4(t,ex,sp,ho);}
`;
  const MAIN_FS = FS_HEAD + `
varying vec4 vW;varying vec4 vN;varying vec4 vR;varying vec4 vRN;varying vec4 vA;varying vec4 vB;varying vec4 vF;
uniform vec3 uCam;uniform vec3 uSun;uniform vec3 uSunC;uniform vec3 uAmb;uniform vec3 uHS;uniform vec3 uHG;uniform vec3 uRimD;uniform vec3 uRimC;
uniform vec4 uSP[3];uniform vec4 uSD[3];uniform vec3 uSC[3];
uniform vec2 uFog;uniform vec3 uFC;uniform float uE;uniform vec3 uT;uniform float uA;uniform float uPass;uniform float uTime;uniform vec3 uTan;
uniform vec4 uFloor;uniform vec3 uEnvHi;uniform vec3 uEnvLo;uniform float uEnvK;uniform float uExp;uniform vec2 uRes;uniform float uVig;uniform float uFlashL;uniform float uFlip;uniform float uShell;uniform float uFootCut;
${PAT_GLSL}
vec3 envMap(vec3 r,float ro){float w=.03+ro*.4;vec3 c=mix(uEnvLo,uEnvHi,smoothstep(-.35,.75,r.y));
 c+=uEnvK*(smoothstep(.95-w,.985-w*.4,dot(r,vec3(.58,.42,.70)))+.75*smoothstep(.95-w,.985-w*.4,dot(r,vec3(-.66,.35,.66)))+.55*smoothstep(.9-w,.97-w*.4,r.y)+.35*smoothstep(.93-w,.98-w*.4,dot(r,vec3(0.,.2,-.98))));
 c+=uEnvK*.25*(1.-smoothstep(0.,.05+ro*.2,abs(r.y-.04)));return c;}
void main(){
 float kind=vW.w,fin=vB.w,al=vF.z;
 vec3 n=normalize(vN.xyz);bool ff=gl_FrontFacing;if(uFlip<0.)ff=!ff;if(!ff)n=-n;
 vec3 V=normalize(uCam-vW.xyz);float nv=max(dot(n,V),0.);float fres=pow(1.-nv,5.);
 if(uShell>.5){float g=pow(1.-nv,2.2);vec3 c=vA.rgb*vA.rgb*2.2+.15;gl_FragColor=vec4(c*g*.9*uA,0.);return;}
 if(uPass<.5){if(al<.99)discard;}else{if(al>.99)discard;}
 if(fin>12.5&&fin<13.5&&vR.y<uFootCut)discard;
 vec3 ca=vA.rgb,cb=vB.rgb,col=ca;float ex=0.,seed=-1.,metalP=0.;
 float pid=vR.w;
 if(pid>.5){
  vec3 rp=vR.xyz;vec3 rn=normalize(vRN.xyz+1e-5);float sc=max(vA.w,1e-3);
  vec4 pr;
  if(pid>12.5&&pid<13.5){float y0=vF.x,y1=vF.y;pr=vec4(smoothstep(0.,1.,clamp((y1-rp.y)/max(y1-y0,.01),0.,1.)),0.,-1.,0.);}
  else{
   float sd=smoothstep(.45,.8,abs(rn.x));
#ifdef LOW
   sd=step(.62,abs(rn.x));
#endif
   vec2 uf=rp.xy/sc,us=vec2(rp.z*sign(rn.x+1e-4),rp.y)/sc;
   if(sd<.01)pr=pat(pid,uf);else if(sd>.99)pr=pat(pid,us);else pr=mix(pat(pid,uf),pat(pid,us),sd);
  }
  if(pr.w>.5)discard;
  col=mix(ca,cb,pr.x);ex=pr.y;seed=pr.z;
  if(seed<-.5&&pid>13.5&&pid<14.5)metalP=.85;
  col=ex>0.?mix(col,vec3(1.),min(ex,1.)):col*(1.+ex);
 }
 vec3 alb=col*col;
 // finish → lighting parameters
 float g=vN.w,metal=0.,specI=.04,ex2=32.,wrap=0.,aniso=0.,sheen=0.,fuzz=0.,glit=0.,emis=0.,env=.0,skin=0.;
 if(fin<-1.5){emis=1.;}
 else if(fin<-.5){float gl=fract(min(g,1.999));metal=step(1.,g);specI=.03+gl*.55;ex2=8.+gl*gl*300.;env=gl*.6;}
 else if(fin<.5){specI=.025;ex2=10.;}
 else if(fin<1.5){specI=.03;ex2=12.;wrap=.35;fuzz=.32;}
 else if(fin<2.5){specI=.42;ex2=70.;aniso=1.;env=.25;}
 else if(fin<3.5){specI=.32;ex2=34.;aniso=.8;env=.18;sheen=.25;}
 else if(fin<4.5){specI=.75;ex2=140.;env=.55;}
 else if(fin<5.5){specI=.38;ex2=46.;env=.18;alb*=.85;}
 else if(fin<6.5){specI=1.1;ex2=260.;env=.85;alb*=.8;}
 else if(fin<7.5){metal=1.;specI=1.;ex2=60.;env=1.;}
 else if(fin<8.5){metal=1.;specI=1.2;ex2=420.;env=1.15;alb=mix(alb,vec3(.92),.55);}
 else if(fin<9.5){specI=.3;ex2=50.;glit=1.;env=.2;}
 else if(fin<10.5){specI=.02;ex2=8.;sheen=1.;alb*=.78;}
 else if(fin<11.5){specI=.3;ex2=60.;env=.25;}
 else if(fin<12.5){emis=1.;}
 else if(fin<13.5){specI=.1;ex2=24.;wrap=.45;skin=1.;}
 else{specI=.22;ex2=60.;aniso=.9;}
 if(metalP>0.){metal=max(metal,metalP);specI=max(specI,.9);ex2=max(ex2,70.);env=max(env,.9);}
 if(seed>=0.&&pid>11.5&&pid<12.5)glit=max(glit,.9);
 float surf=vRN.w;
 if(surf>7.5&&surf<8.5&&fin<4.5&&fin>-.5){vec2 wv=vR.xy*vec2(420.,420.)+vR.z*300.;float wn=(vn(wv)-.5)*(1.-smoothstep(.002,.006,length(FW(vR.xyz))));alb*=1.+wn*.18;}
 // lights
 vec3 T0=uTan-n*dot(n,uTan);float tl=length(T0);T0=tl>1e-4?T0/tl:vec3(0.,1.,0.);
 vec3 amb=uAmb*mix(uHG,uHS,n.y*.5+.5),dif=vec3(0.),spe=vec3(0.),gli=vec3(0.);
 vec3 fn=n;float gm=0.;
#ifndef LOW
 if(glit>0.){vec3 cell=floor(vR.xyz*(seed>=0.?71.:260.));vec3 h=h33(cell+seed*13.);fn=normalize(n+(h-.5)*(seed>=0.?.9:1.7));gm=step(seed>=0.?.25:.58,h.x)*glit;}
#endif
 for(int k=0;k<6;k++){
  vec3 L;vec3 C;
  if(k==0){L=uSun;C=uSunC;}
  else if(k==1){L=uRimD;C=uRimC;}
  else if(k==5){L=V;C=vec3(uFlashL);}
  else{vec4 sp=uSP[k-2];vec3 d=sp.xyz-vW.xyz;float dist=length(d);L=d/max(dist,.001);float cs=dot(-L,uSD[k-2].xyz);C=uSC[k-2]*smoothstep(sp.w,uSD[k-2].w,cs)/(1.+dist*dist*.012);}
#ifdef LOW
  if(k==1||k==4)continue;
#endif
  float ndl=dot(n,L);float d=clamp((ndl+wrap)/(1.+wrap),0.,1.);
  dif+=C*d;
  if(skin>0.)dif+=C*vec3(.22,.07,.04)*clamp(1.-abs(ndl)*2.,0.,1.);
  vec3 H=normalize(L+V);float s;
  if(aniso>0.){float th=dot(T0,H);s=pow(sqrt(max(0.,1.-th*th)),ex2)*mix(1.,.6,aniso)+pow(max(dot(n,H),0.),ex2*.5)*(1.-aniso);}
  else s=pow(max(dot(n,H),0.),ex2)*(ex2+8.)/40.;
  spe+=C*s*specI*smoothstep(-.05,.15,ndl);
  if(gm>0.)gli+=C*pow(max(dot(reflect(-L,fn),V),0.),seed>=0.?90.:160.)*gm;
 }
 vec3 R=reflect(-V,n);float ro=clamp(1.-ex2/300.,0.,1.);
 vec3 E=envMap(R,ro);
 float ao=1.;if(uFloor.z>.5)ao=mix(.55,1.,smoothstep(0.,.4,vW.y-uFloor.x));
 vec3 c;
 if(emis>0.){c=alb*2.4+alb*fres*1.5+.05;}
 else{
  vec3 tint=mix(vec3(1.),alb*2.2,metal);
  c=alb*(amb*ao+dif)*(1.-metal*.85)+spe*tint+E*env*mix(.04+.96*fres,1.,metal)*tint*(metal>0.?1.:specI+.15);
  if(sheen>0.)c+=mix(alb,vec3(1.),.35)*pow(1.-nv,2.4)*sheen*(amb+dif*.6+.25)*1.3;
  if(fuzz>0.)c+=alb*fuzz*pow(1.-nv,3.)*(amb+dif)*.9;
  c+=gli*mix(alb*2.,vec3(1.2),.55)*2.6;
 }
 c=c*uT+alb*uE;
 float a=1.;
 if(al<.99)a=clamp(al+(1.-al)*fres*.7,0.,1.);
 if(uFloor.y>0.&&n.y>.85)a=1.-uFloor.y*mix(.55,1.,fres);
 float fd=length(uCam-vW.xyz);float fg=smoothstep(uFog.x,uFog.y,fd);c=mix(c,uFC*uFC,fg*.85);
 c*=uExp;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(.4545));
 vec2 vu=gl_FragCoord.xy/uRes-.5;c*=1.-uVig*dot(vu,vu)*1.4;
 gl_FragColor=vec4(c,a*uA);
}`;
  /* backdrop gradient + vignette, and the flash overlay (mode 1) */
  const BG_VS = `attribute vec2 aP;varying vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,.9999,1.);}`;
  const BG_FS = FS_HEAD + `varying vec2 vU;uniform vec3 uTop;uniform vec3 uBot;uniform vec3 uGlow;uniform float uMode;uniform float uFlash;uniform vec2 uRes;uniform float uTime;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 c=vU-.5;
 if(uMode>.5){float v=1.-dot(c,c)*.8;gl_FragColor=vec4(vec3(1.,.98,.95)*uFlash*v,0.);return;}
 vec3 col=mix(uBot,uTop,smoothstep(0.,1.,vU.y));col+=uGlow*exp(-dot(c*vec2(1.6,2.8)-vec2(0.,.28),c*vec2(1.6,2.8)-vec2(0.,.28))*3.);
 col*=1.-dot(c,c)*.9;col+=(h(gl_FragCoord.xy+fract(uTime))-.5)/255.;gl_FragColor=vec4(col,1.);}`;
  /* floor decals: 0 soft shadow, 1 glow ring, 2 textured screen, 3 soft glow disc */
  const DEC_VS = `attribute vec3 aP;attribute vec2 aU;uniform mat4 uVP;varying vec2 vU;void main(){vU=aU;gl_Position=uVP*vec4(aP,1.);}`;
  const DEC_FS = FS_HEAD + `varying vec2 vU;uniform float uMode;uniform vec4 uCol;uniform sampler2D uTex;uniform float uTime;
void main(){vec2 p=vU*2.-1.;float r=length(p);
 if(uMode<.5){float a=pow(clamp(1.-r,0.,1.),1.6);gl_FragColor=vec4(0.,0.,0.,a*uCol.a);}
 else if(uMode<1.5){float a=exp(-pow((r-.78)*7.,2.))+.25*exp(-r*r*4.);gl_FragColor=vec4(uCol.rgb*a*uCol.a,0.);}
 else if(uMode<2.5){vec4 t=texture2D(uTex,vec2(vU.x,1.-vU.y));float sl=.92+.08*sin(vU.y*420.-uTime*3.);gl_FragColor=vec4(t.rgb*uCol.rgb*sl*uCol.a,1.);}
 else{float a=pow(clamp(1.-r*r,0.,1.),2.);gl_FragColor=vec4(uCol.rgb*a*uCol.a,0.);}}`;
  /* light beams: a cone mesh (apex at 0, axis -y, length 1, radius 1 at the base) */
  const CONE_VS = `attribute vec3 aP;uniform mat4 uVP;uniform mat4 uM;varying vec3 vW;varying float vV;varying vec3 vNr;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vV=-aP.y;vec3 A=uM[3].xyz;vec3 D=normalize(-uM[1].xyz);vNr=w.xyz-(A+D*dot(w.xyz-A,D));gl_Position=uVP*w;}`;
  const CONE_FS = FS_HEAD + `varying vec3 vW;varying float vV;varying vec3 vNr;uniform vec3 uCam;uniform vec3 uCol;uniform float uTime;
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){vec3 n=normalize(vNr+1e-5);vec3 v=normalize(uCam-vW);float e=pow(abs(dot(n,v)),1.6);float f=pow(1.-vV,1.2)*smoothstep(0.,.08,vV);
 float dust=.85+.15*sin(vW.y*7.+uTime*.7+vW.x*3.)*sin(vW.z*5.-uTime*.5);gl_FragColor=vec4(uCol*e*f*dust,0.);}`;
  /* point sprites from the glyph atlas: pos, size, glyph, alpha, rotation, colour (packed) */
  const SPR_VS = `attribute vec3 aP;attribute vec4 aS;attribute float aK;uniform mat4 uVP;uniform float uPS;uniform float uMaxPS;varying vec2 vG;varying float vA;varying float vR;varying vec3 vC;
void main(){vec4 p=uVP*vec4(aP,1.);gl_Position=p;gl_PointSize=clamp(aS.x*uPS/max(p.w,.05),0.,uMaxPS);float gi=aS.y;vG=vec2(mod(gi,8.),floor(gi/8.));vA=aS.z;vR=aS.w;
 float k=aK;float r=floor(k/65536.);k-=r*65536.;float g=floor(k/256.);float b=k-g*256.;vC=vec3(r,g,b)/255.;}`;
  const SPR_FS = FS_HEAD + `uniform sampler2D uTex;varying vec2 vG;varying float vA;varying float vR;varying vec3 vC;
void main(){vec2 p=gl_PointCoord-.5;float c=cos(vR),s=sin(vR);p=vec2(c*p.x-s*p.y,s*p.x+c*p.y)+.5;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)discard;
 vec4 t=texture2D(uTex,(vG+p)/8.);t.rgb*=vC;float a=t.a*vA;if(a<.004)discard;gl_FragColor=vec4(t.rgb*a,a);}`;

  /* ---------- poses ---------- */
  const KEYS = ['yaw', 'px', 'pz', 'air', 'lean', 'tilt', 'sway', 'pelX', 'pelY', 'pelZ', 'chX', 'chY', 'chZ', 'hdX', 'hdY', 'hdZ', 'lHx', 'lHy', 'lHz', 'lK', 'rHx', 'rHy', 'rHz', 'rK',
    'lAx', 'lAy', 'lAz', 'lPx', 'lPy', 'lPz', 'lTw', 'rAx', 'rAy', 'rAz', 'rPx', 'rPy', 'rPz', 'rTw', 'flare'];
  const blankCh = () => { const o = {}; for (const k of KEYS) o[k] = 0; return o; };
  const blendCh = (a, b, k, out = {}) => { for (const q of KEYS) out[q] = a[q] + (b[q] - a[q]) * k; return out; };
  /** right / left hand target in chest space (x outwards for both), elbow pole, forearm twist */
  const armR = (o, x, y, z, px = 0.4, py = 0, pz = 1, tw = 0) => { o.rAx = x; o.rAy = y; o.rAz = z; o.rPx = px; o.rPy = py; o.rPz = pz; o.rTw = tw; };
  const armL = (o, x, y, z, px = 0.4, py = 0, pz = 1, tw = 0) => { o.lAx = -x; o.lAy = y; o.lAz = z; o.lPx = -px; o.lPy = py; o.lPz = pz; o.lTw = tw; };
  /** standing: a light contrapposto, weight on the right leg */
  function stand(o, F) {
    for (const k of KEYS) o[k] = 0;
    o.px = F ? F.lane || 0 : 0; o.pelZ = 0.035; o.sway = 0.012; o.lHx = 0.06; o.lK = 0.1; o.lHz = -0.01; o.rHz = 0.015; o.chZ = -0.02; o.hdZ = 0.015;
    armR(o, 0.315, 0.74, -0.02, 0.5, 0, 1, 0); armL(o, 0.31, 0.745, -0.01, 0.5, 0, 1, 0);
    return o;
  }
  const hipHand = (o, side, bw = 1) => (side > 0 ? armR : armL)(o, 0.2 * bw, 0.99, 0.015, 1, 0.15, 0.25, 0.4);
  const ease = t => t * t * (3 - 2 * t), osc = (t, f) => sin(t * TAU * f);
  /* every pose: (o, t seconds since it started, F) on top of stand() */
  const POSE = {
    idle(o, t, F) { const s = F.seed; o.sway += 0.012 * sin(t * 0.5 + s); o.pelZ += 0.02 * sin(t * 0.5 + s); o.hdY = 0.25 * sin(t * 0.37 + s * 2) * sstep(0.3, 0.9, abs(sin(t * 0.19 + s))); o.hdX = 0.03 * sin(t * 0.6 + s); o.rAz -= 0.01 * sin(t * 0.8); },
    hip(o, t, F) { hipHand(o, 1, F.bw); o.pelZ = -0.07; o.sway = 0.045; o.lHx = 0.12; o.lK = 0.22; o.lHz = -0.07; o.rHz = 0.03; o.chZ = 0.05; o.hdZ = 0.09; o.hdX = -0.05; o.hdY = 0.08 * sin(t * 0.7); armL(o, 0.34, 0.76, -0.04, 0.6, 0, 1, 0); },
    strut(o, t) { o.rHx = 0.16; o.rHz = -0.09; o.rK = 0.12; o.lHz = 0.03; o.pelZ = 0.07; o.sway = -0.035; o.chX = -0.05; o.chY = 0.08; o.hdY = 0.16; o.hdX = -0.07; armR(o, 0.29, 0.79, -0.08, 0.5, 0, 1); armL(o, 0.33, 0.77, 0.07, 0.6, 0, 1); o.pelY = 0.12 * ease(clamp(t * 2)); },
    wave(o, t, F) { const w = osc(t, 1.5); armR(o, 0.42 + 0.06 * w, 1.7, -0.1, 1, -1, 0.15, -0.9 + 0.15 * w); hipHand(o, -1, F.bw); o.hdZ = -0.08; o.hdX = -0.06; o.chZ = -0.04; o.sway = -0.02; },
    peace(o, t, F) { armR(o, 0.17, 1.74, -0.2, 1, -0.6, 0.3, -1.1); hipHand(o, -1, F.bw); o.hdZ = -0.16 + 0.03 * sin(t * 2); o.hdX = -0.04; o.chZ = -0.05; o.lHx = 0.15; o.lK = 0.25; o.lHz = -0.05; },
    power(o, t, F) { hipHand(o, 1, F.bw); hipHand(o, -1, F.bw); o.lHz = 0.12; o.rHz = 0.12; o.lHx = 0; o.lK = 0; o.pelZ = 0; o.sway = 0; o.chX = -0.07; o.hdX = -0.09; o.chZ = 0; o.hdZ = 0; },
    twirl(o, t, F) { const k = clamp(t / 1.35); o.yaw = TAU * ease(k); o.flare = sin(k * PI) * 0.9; const a = 1 - sstep(0.85, 1.25, t); armR(o, mix(0.3, 0.6, a), mix(0.85, 1.32, a), -0.05, 0.3, -1, 0.3, 0); armL(o, mix(0.3, 0.6, a), mix(0.85, 1.32, a), -0.05, 0.3, -1, 0.3, 0); if (t > 1.2) { const b = sstep(1.2, 1.6, t); hipHand(o, 1, F.bw); o.rAx = mix(0.3, o.rAx, b); } o.hdX = -0.08; o.lK = 0.18 * sin(k * PI); o.rK = 0.1 * sin(k * PI); },
    lean(o, t, F) { o.pelZ = -0.12; o.sway = 0.07; o.chZ = 0.16; o.tilt = -0.03; o.lHx = 0.18; o.lHz = -0.12; o.lK = 0.18; hipHand(o, 1, F.bw); armL(o, 0.36, 0.72, -0.02, 0.6, 0, 1); o.hdZ = 0.14; o.hdY = 0.1; },
    shy(o, t) { armR(o, 0.04, 1.0, -0.17, 1, 0, 0.3, 0.5); armL(o, 0.03, 0.99, -0.175, 1, 0, 0.3, 0.5); o.hdX = 0.25; o.hdZ = 0.13 + 0.03 * sin(t * 1.3); o.hdY = 0.15; o.lHy = 0.22; o.rHy = -0.2; o.lK = 0.16; o.rK = 0.12; o.lHz = -0.04; o.rHz = -0.02; o.chX = 0.06; o.sway = 0; o.pelZ = 0; },
    flex(o, t) { const b = 0.03 * sin(t * 3); armR(o, 0.44, 1.62 + b, -0.02, 1, -0.5, 0, -0.4); armL(o, 0.44, 1.62 - b, -0.02, 1, -0.5, 0, -0.4); o.lHz = 0.1; o.rHz = 0.1; o.lHx = 0; o.lK = 0.08; o.rK = 0.08; o.chX = -0.08; o.hdX = -0.06; o.pelZ = 0; o.sway = 0; },
    bow(o, t, F) { const k = sstep(0, 0.7, t); o.lHx = -0.38 * k; o.lHz = -0.1 * k; o.lK = 0.55 * k; o.rK = 0.38 * k; o.rHx = 0.2 * k; o.chX = 0.22 * k; o.hdX = 0.15 * k; armR(o, 0.38, 0.86, -0.08, 0.3, 0, 1, -0.4); armL(o, 0.38, 0.86, -0.08, 0.3, 0, 1, -0.4); o.flare = 0.25 * k; },
    kiss(o, t, F) { const c = (t % 1.8) / 1.8, out = sstep(0.45, 0.75, c) * (1 - sstep(0.92, 1, c)); armR(o, mix(0.05, 0.32, out), mix(1.63, 1.5, out), mix(-0.22, -0.55, out), 1, -0.5, 0.2, mix(-0.4, -1.4, out)); hipHand(o, -1, F.bw); o.chX = 0.05 * out; o.hdX = -0.05 * out; o.hdZ = -0.08; o.lHx = 0.14; o.lK = 0.25; },
    shades(o, t, F) { o.yaw = 2.55; o.chY = -0.42; o.hdY = -0.95; o.hdX = -0.05; o.hdZ = -0.05; hipHand(o, 1, F.bw); armL(o, 0.33, 0.76, -0.02, 0.6, 0, 1); o.lHx = 0.12; o.lK = 0.22; o.pelZ = -0.05; },
    jump(o, t) { const c = (t % 1.15) / 1.15, up = max(0, sin(min(1, c / 0.6) * PI)); o.air = 0.42 * up; o.lK = 0.25 + 0.95 * up; o.rK = 0.25 + 0.85 * up; o.lHx = 0.55 * up; o.rHx = 0.4 * up; const v = 0.3 + 0.7 * up; armR(o, mix(0.32, 0.45, v), mix(0.8, 1.98, v), -0.08, 0.6, -0.5, 0.4, 0); armL(o, mix(0.32, 0.45, v), mix(0.8, 1.98, v), -0.08, 0.6, -0.5, 0.4, 0); o.hdX = -0.15 * up; o.chX = -0.06 * up; o.flare = 0.4 * up; },
    vogue(o, t) { const f = (t / 0.7) | 0, k = ease(clamp((t % 0.7) / 0.25)), A = f % 2 === 0;
      const r1 = A ? [0.13, 1.8, -0.15, 1, 0, 0.3, -1.4] : [0.2, 1.6, -0.2, 1, -1, 0.2, -0.6], l1 = A ? [0.12, 1.6, -0.2, 1, -1, 0.2, -0.6] : [0.13, 1.8, -0.15, 1, 0, 0.3, -1.4];
      const r0 = A ? [0.2, 1.6, -0.2, 1, -1, 0.2, -0.6] : [0.13, 1.8, -0.15, 1, 0, 0.3, -1.4], l0 = A ? r1 : l1;
      armR(o, ...r0.map((v, i) => mix(v, r1[i], k))); armL(o, ...(A ? [0.13, 1.8, -0.15, 1, 0, 0.3, -1.4] : [0.12, 1.6, -0.2, 1, -1, 0.2, -0.6]).map((v, i) => mix(v, l1[i], k)));
      o.hdY = (A ? 0.22 : -0.22) * k + (A ? -0.22 : 0.22) * (1 - k); o.hdZ = (A ? -0.1 : 0.1); o.pelZ = (A ? 0.06 : -0.06); o.sway = A ? -0.03 : 0.03; o.chX = -0.05; void l0; },
  };
  const mirrorCh = o => {
    const m = Object.assign({}, o);
    for (const k of ['yaw', 'px', 'tilt', 'sway', 'pelY', 'pelZ', 'chY', 'chZ', 'hdY', 'hdZ']) m[k] = -o[k];
    for (const [l, r] of [['lHx', 'rHx'], ['lHy', 'rHy'], ['lHz', 'rHz'], ['lK', 'rK'], ['lAy', 'rAy'], ['lAz', 'rAz'], ['lPy', 'rPy'], ['lPz', 'rPz'], ['lTw', 'rTw']]) { m[l] = o[r]; m[r] = o[l]; }
    for (const [l, r] of [['lAx', 'rAx'], ['lPx', 'rPx']]) { m[l] = -o[r]; m[r] = -o[l]; }
    return m;
  };
  /* duo poses: role 0 stands on the pair's left (pair-local -x), role 1 on the right. W = hand targets in pair space ([x, y, z] or null) */
  const DUO = {
    highfive(o, t, F, r) { const s = r ? 1 : -1, c = (t % 1.6) / 1.6, k = sstep(0.1, 0.45, c) * (1 - sstep(0.75, 1, c)); o.px = s * 0.36; o.yaw = s * 0.55; const p = [0, mix(1.55, 1.86, k), mix(-0.25, -0.12, k)]; (r ? (o.W = { l: p }) : (o.W = { r: p })); hipHand(o, -s, F.bw); o.hdY = s * 0.1; o.hdX = -0.06; },
    backtoback(o, t, F, r) { const s = r ? 1 : -1; o.px = s * 0.2; o.yaw = -s * PI / 2; armR(o, -0.06, 1.18, -0.2, 1, -0.2, 0.2, 0.6); armL(o, -0.06, 1.2, -0.19, 1, -0.2, 0.2, 0.6); o.chY = s * 0.42; o.hdY = s * 0.95; o.hdZ = s * 0.05; o.lHx = 0.1; o.lK = 0.15; },
    hearthands(o, t, F, r) { const s = r ? 1 : -1; o.px = s * 0.3; o.yaw = s * 0.35; const p = [0, 1.95 + 0.02 * sin(t * 2), -0.1]; r ? (o.W = { l: p }) : (o.W = { r: p }); hipHand(o, -s, F.bw); o.hdZ = s * 0.14; o.chZ = s * 0.06; },
    twirlpair(o, t, F, r) { const s = r ? 1 : -1, p = [0, 1.92, -0.06]; o.px = s * 0.32; if (r) { const c = (t % 2.4) / 2.4; o.yaw = TAU * ease(clamp(c / 0.6)); o.flare = sin(clamp(c / 0.6) * PI) * 0.9; o.W = { l: p }; armR(o, 0.55, 1.25, -0.05, 0.3, -1, 0.3); } else { o.yaw = -0.3; o.W = { r: p }; hipHand(o, -1, F.bw); o.hdY = -0.25; } },
    mirror(o, t, F, r) { POSE.peace(o, t, F); o.px = 0.34; o.yaw = 0.5; if (!r) Object.assign(o, mirrorCh(o)); },
    dip(o, t, F, r) { const k = sstep(0, 0.9, t); if (r) { o.px = 0.12; o.tilt = 0.55 * k; o.chZ = 0.12 * k; o.hdZ = 0.2 * k; o.rHx = 0.0; o.rHz = 0.55 * k; o.rK = 0.4 * k; armR(o, 0.55, 1.55, -0.1, 0.3, -1, 0.3); o.W = { l: [-0.22, 1.42, 0.0] }; o.hdX = -0.15 * k; }
      else { o.px = -0.32; o.yaw = -0.25; o.chZ = -0.12 * k; o.chX = 0.08 * k; o.lK = 0.25 * k; o.rK = 0.25 * k; o.W = { r: [mix(0.15, 0.32, k), mix(1.1, 0.95, k), 0.12] }; armL(o, 0.42, 1.25, -0.1, 0.4, -1, 0.3); o.hdY = -0.3; o.hdZ = -0.1; } },
    armlink(o, t, F, r) { const s = r ? 1 : -1; o.px = s * 0.27; o.yaw = s * 0.1;
      if (r) { armL(o, 0.15, 1.04, -0.06, 1, 0.1, 0.5, 0.3); const w = osc(t, 1.5); armR(o, 0.42 + 0.06 * w, 1.7, -0.1, 1, -1, 0.15, -0.9 + 0.15 * w); } else { armR(o, 0.15, 1.04, -0.06, 1, 0.1, 0.5, 0.3); hipHand(o, -1, F.bw); }
      o.hdZ = s * 0.12; o.hdY = s * 0.12; },
  };
  /* walk styles: stride = hip swing (rad), knee, cross (legs cross in front), sway/tilt/twist of the pelvis, arm swing (m), elbow lift (m), speed (m/s) */
  const WALK = {
    classic: { stride: 0.36, knee: 0.75, cross: 0.12, sway: 0.03, tilt: 0.07, twist: 0.12, arm: 0.11, out: 0.02, elbow: 0.05, lean: -0.02, chin: -0.06, speed: 1.4 },
    sassy: { stride: 0.34, knee: 0.7, cross: 0.16, sway: 0.065, tilt: 0.13, twist: 0.2, arm: 0.15, out: 0.05, elbow: 0.12, lean: -0.03, chin: -0.08, speed: 1.3, roll: 0.1 },
    power: { stride: 0.44, knee: 0.85, cross: 0.05, sway: 0.02, tilt: 0.05, twist: 0.1, arm: 0.22, out: 0.03, elbow: 0.18, lean: 0.05, chin: -0.04, speed: 1.7 },
    bounce: { stride: 0.3, knee: 0.95, cross: 0.03, sway: 0.02, tilt: 0.05, twist: 0.1, arm: 0.16, out: 0.12, elbow: 0.22, bob: 0.05, chin: 0.02, speed: 1.25, head: 0.12 },
    glide: { stride: 0.2, knee: 0.35, cross: 0.08, sway: 0.015, tilt: 0.03, twist: 0.05, arm: 0.03, out: 0.1, elbow: 0.1, lean: -0.04, chin: -0.1, speed: 1.0 },
    robot: { stride: 0.32, knee: 0.22, cross: 0, sway: 0, tilt: 0, twist: 0, arm: 0.16, out: 0.04, elbow: 0, chin: 0, speed: 1.15, robot: 1 },
    skip: { stride: 0.38, knee: 1.1, cross: 0.02, sway: 0.02, tilt: 0.04, twist: 0.15, arm: 0.3, out: 0.08, elbow: 0.3, chin: -0.02, speed: 1.55, skip: 1 },
  };
  const cycleLen = (st, k = 1) => 4 * 0.8 * sin(st.stride * k);
  /** walking on top of stand(): ph = walk phase (radians), k = stride scale (long skirts take shorter steps) */
  function walkCh(o, st, ph, F, k = 1) {
    let q = ph;
    if (st.robot) { const seg = PI / 2, b = Math.floor(q / seg); q = (b + sstep(0, 0.45, (q - b * seg) / seg)) * seg; }
    o.pelZ = 0; o.sway = 0; o.lHx = o.lK = o.lHz = o.rHz = o.chZ = o.hdZ = 0;
    for (const s of [-1, 1]) {
      const qq = s < 0 ? q : q + PI, fw = sin(qq), sw = cos(qq);
      const hip = st.stride * k * fw + 0.03, knee = 0.06 + st.knee * k * Math.pow(max(0, cos(qq - 0.35)), 1.5) + (st.skip ? 0.35 * max(0, -sw) : 0);
      const cr = -st.cross * (0.5 + 0.5 * fw);
      if (s < 0) { o.lHx = hip; o.lK = knee; o.lHz = cr; } else { o.rHx = hip; o.rK = knee; o.rHz = cr; }
    }
    const fwL = sin(q);
    o.pelZ = st.tilt * cos(q); o.sway = st.sway * cos(q);
    o.pelY = -st.twist * fwL; o.chY = st.twist * fwL * 0.8 - (st.roll || 0) * sin(q) * 0.4; o.chZ = (st.roll || 0) * cos(q) * 0.3;
    o.chX = st.lean || 0; o.hdX = st.chin || 0; o.hdY = -o.chY * 0.6 - o.pelY * 0.4; o.hdZ = (st.head || 0) * sin(q);
    o.air = (st.bob || 0) * abs(sin(q)) + (st.skip ? 0.1 * max(0, sin(q * 2)) : 0);
    const arm = st.arm, out = 0.31 + st.out;
    for (const s of [-1, 1]) {
      const qa = s < 0 ? q + PI : q, f = sin(qa), up = st.elbow * max(0, f);
      if (st.robot) (s < 0 ? armL : armR)(o, 0.3, 1.04 + 0.06 * f, -0.3 - 0.1 * f, 0.4, 0, 1, 0);
      else (s < 0 ? armL : armR)(o, out - 0.03 * f, 0.745 + up + 0.02 * f * f, -arm * f - 0.01, 0.5, 0, 1, 0);
    }
    if (F && F.hasGrip) { armR(o, 0.3, 0.8 + 0.02 * sin(q), -0.12 - 0.04 * sin(q), 0.5, 0, 1, 0.3); }
    return o;
  }

  /* ---------- the show: timing of one walk (pure, unit-tested) ---------- */
  function makePlan(o) {
    const dur = max(3, (o.dur || 9000) / 1000), sp = o.speed || 1.4, pose = clamp(dur * 0.3, 2.2, 4.6), turn = 0.95, rest = max(1, dur - pose - turn);
    const w1 = rest * 0.6, w2 = rest - w1, dec = min(0.75, w1 * 0.4), acc = min(0.5, w2 * 0.4);
    const zFront = o.zFront == null ? 5.2 : o.zFront, zArch = o.zArch == null ? -6.6 : o.zArch;
    let v1 = sp; const full = zFront - zArch, need = v1 * (w1 - dec / 2); if (need > full) v1 = full / (w1 - dec / 2);
    const z0 = zFront - v1 * (w1 - dec / 2);
    return { dur, sp, v1, w1, w2, pose, turn, dec, acc, zFront, zArch, z0, t1: w1, t2: w1 + pose, t3: w1 + pose + turn, t4: dur };
  }
  /** where the walker is t seconds into the show: z on the catwalk, facing (0 = towards the audience, PI = back), phase, speed */
  function planAt(P, t) {
    if (t < P.t1) { const r = P.w1 - P.dec; let d; if (t <= r) d = P.v1 * t; else { const u = t - r; d = P.v1 * r + P.v1 * (u - u * u / (2 * P.dec)); } return { ph: 'walk1', z: P.z0 + d, face: 0, k: t / P.w1, v: t <= r ? P.v1 : P.v1 * (1 - (t - r) / P.dec) }; }
    if (t < P.t2) return { ph: 'pose', z: P.zFront, face: 0, k: (t - P.t1) / P.pose, tp: t - P.t1, v: 0 };
    if (t < P.t3) { const k = (t - P.t2) / P.turn; return { ph: 'turn', z: P.zFront, face: PI * ease(k), k, v: 0 }; }
    const u = t - P.t3, a = P.acc, d = u < a ? P.sp * u * u / (2 * a) : P.sp * (a / 2 + u - a), z = P.zFront - d;
    return { ph: t < P.t4 ? 'walk2' : 'exit', z: max(P.zArch, z), face: PI, k: (t - P.t3) / P.w2, v: u < a ? P.sp * u / a : P.sp, gone: z <= P.zArch };
  }

  /** IK of an arm in chest space: shoulder s, hand h, pole (where the elbow points), forearm twist → [upper, fore] frames */
  function arm2(s, h, pole, tw) {
    const d0 = sub(h, s), dist = len(d0) || 1e-6, u = scl(d0, 1 / dist), d = clamp(dist, abs(ELBOW - FORE) + 0.02, (ELBOW + FORE) * 0.999);
    const k = (ELBOW * ELBOW - FORE * FORE + d * d) / (2 * d), r = sqrt(max(0, ELBOW * ELBOW - k * k));
    let v = sub(pole, scl(u, dot(pole, u))); v = unit(v, unit(cross(u, [1, 0, 0]), [0, 0, 1]));
    const e = add(s, add(scl(u, k), scl(v, r))), hh = add(s, scl(u, d)), front = scl(v, -1);
    const fax = unit(sub(e, hh)), ff = tw ? rotAxis(front, fax, tw) : front;
    return [bone(s, e, front), bone(e, hh, ff), e, hh];
  }

  /* ---------- glyph atlas for effects ---------- */
  const GLYPH = { spark: 0, heart: 1, star: 2, petal: 3, bubble: 4, snow: 5, rect: 6, note: 7, glow: 8, fly0: 9, fly1: 10, flame: 11, bat0: 12, bat1: 13, bolt: 14, crown: 15, ring: 16, dot: 17, note2: 18, flash: 19 };
  function drawAtlas(cv) {
    const x = cv.getContext('2d'), C = 64; x.clearRect(0, 0, 512, 512);
    const cell = (i, f) => { x.save(); x.translate((i % 8) * C + C / 2, ((i / 8) | 0) * C + C / 2); f(); x.restore(); };
    const star = (r1, r2, n) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - PI / 2, r = i % 2 ? r2 : r1; x.lineTo(cos(a) * r, sin(a) * r); } x.closePath(); };
    const heart = s => { x.beginPath(); x.moveTo(0, s * 0.9); x.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.7, -s * 1.05, 0, -s * 0.45); x.bezierCurveTo(s * 0.7, -s * 1.05, s * 1.3, -s * 0.1, 0, s * 0.9); x.closePath(); };
    const glow = (r, c0) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, c0); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r); };
    cell(0, () => { glow(30, 'rgba(255,255,255,.55)'); x.fillStyle = '#fff'; star(30, 4, 4); x.fill(); star(14, 3, 4); x.rotate(PI / 4); x.fill(); });
    cell(1, () => { const g = x.createLinearGradient(0, -26, 0, 26); g.addColorStop(0, '#ff8ac4'); g.addColorStop(1, '#ff2d7a'); x.fillStyle = g; heart(24); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(-10, -8, 6, 4, -0.6, 0, TAU); x.fill(); });
    cell(2, () => { const g = x.createLinearGradient(0, -28, 0, 28); g.addColorStop(0, '#fff7a8'); g.addColorStop(1, '#ffb703'); x.fillStyle = g; star(28, 12, 5); x.fill(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 2; x.stroke(); });
    cell(3, () => { const g = x.createRadialGradient(-4, -4, 2, 0, 0, 26); g.addColorStop(0, '#fff0f6'); g.addColorStop(1, '#ff8fc0'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 13, 24, 0.5, 0, TAU); x.fill(); });
    cell(4, () => { const g = x.createRadialGradient(0, 0, 14, 0, 0, 27); g.addColorStop(0, 'rgba(200,240,255,.08)'); g.addColorStop(0.8, 'rgba(210,245,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 27, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(-9, -10, 6, 3.5, -0.7, 0, TAU); x.fill(); });
    cell(5, () => { x.strokeStyle = '#fff'; x.lineWidth = 4; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -26); x.moveTo(0, -14); x.lineTo(-7, -21); x.moveTo(0, -14); x.lineTo(7, -21); x.stroke(); x.restore(); } });
    cell(6, () => { x.fillStyle = '#fff'; x.fillRect(-9, -15, 18, 30); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(-9, 2, 18, 13); });
    const note = two => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-8, 16, 9, 7, -0.4, 0, TAU); x.fill(); x.fillRect(-1, -22, 4, 38); if (two) { x.beginPath(); x.ellipse(16, 10, 9, 7, -0.4, 0, TAU); x.fill(); x.fillRect(23, -26, 4, 36); x.fillRect(-1, -24, 28, 7); } else { x.beginPath(); x.moveTo(3, -22); x.quadraticCurveTo(20, -14, 14, 2); x.quadraticCurveTo(16, -10, 3, -12); x.fill(); } };
    cell(7, () => note(false)); cell(18, () => note(true));
    cell(8, () => glow(31, 'rgba(255,255,255,1)'));
    const fly = open => { const w = open ? 1 : 0.35, g = x.createLinearGradient(-26, 0, 26, 0); g.addColorStop(0, '#7dd3fc'); g.addColorStop(0.5, '#c084fc'); g.addColorStop(1, '#7dd3fc'); x.fillStyle = g;
      for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 13 * w, -8, 13 * w, 14, s * 0.4, 0, TAU); x.fill(); x.beginPath(); x.ellipse(s * 10 * w, 10, 9 * w, 10, -s * 0.4, 0, TAU); x.fill(); } x.fillStyle = '#1f1235'; x.fillRect(-2, -16, 4, 32); };
    cell(9, () => fly(true)); cell(10, () => fly(false));
    cell(11, () => { const g = x.createRadialGradient(0, 10, 2, 0, 4, 28); g.addColorStop(0, '#fff5c0'); g.addColorStop(0.35, '#ffb020'); g.addColorStop(0.75, 'rgba(255,60,0,.8)'); g.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -30); x.bezierCurveTo(16, -8, 22, 10, 0, 26); x.bezierCurveTo(-22, 10, -16, -8, 0, -30); x.fill(); });
    const bat = open => { x.fillStyle = '#20112e'; x.beginPath(); x.moveTo(0, -4); const w = open ? 1 : 0.5; for (const s of [-1, 1]) { x.moveTo(0, 0); x.quadraticCurveTo(s * 14 * w, -18 * w, s * 28 * w, -6 * w); x.quadraticCurveTo(s * 22 * w, 2, s * 18 * w, 8); x.quadraticCurveTo(s * 12 * w, 2, s * 8, 10); x.quadraticCurveTo(s * 4, 4, 0, 8); } x.fill(); x.beginPath(); x.arc(0, 0, 6, 0, TAU); x.fill(); x.fillStyle = '#ff4d6d'; x.fillRect(-4, -2, 2, 2); x.fillRect(2, -2, 2, 2); };
    cell(12, () => bat(true)); cell(13, () => bat(false));
    cell(14, () => { glow(30, 'rgba(180,220,255,.5)'); x.fillStyle = '#fffbd6'; x.beginPath(); x.moveTo(6, -30); x.lineTo(-10, 2); x.lineTo(2, 2); x.lineTo(-6, 30); x.lineTo(12, -6); x.lineTo(0, -6); x.closePath(); x.fill(); });
    cell(15, () => { const g = x.createLinearGradient(0, -20, 0, 20); g.addColorStop(0, '#fff1a8'); g.addColorStop(1, '#e8a400'); x.fillStyle = g; x.beginPath(); x.moveTo(-24, 16); x.lineTo(-26, -12); x.lineTo(-12, 2); x.lineTo(0, -20); x.lineTo(12, 2); x.lineTo(26, -12); x.lineTo(24, 16); x.closePath(); x.fill(); x.fillStyle = '#ff3b6b'; x.beginPath(); x.arc(0, 8, 4, 0, TAU); x.fill(); x.fillStyle = '#5ce1ff'; x.beginPath(); x.arc(-13, 9, 3, 0, TAU); x.arc(13, 9, 3, 0, TAU); x.fill(); });
    cell(16, () => { x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 22, 0, TAU); x.stroke(); });
    cell(17, () => { x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 14, 0, TAU); x.fill(); });
    cell(19, () => { glow(31, 'rgba(255,255,255,1)'); x.fillStyle = '#fff'; star(31, 3, 4); x.fill(); });
  }

  /* ---------- the renderer ---------- */
  function create(canvas, opts = {}) {
    const capture = !!window.__glcap;   // ~/.sjtest/glcapture.js records draws: keep to plain WebGL 1 and skip what it can't paint
    const ctxOpt = { antialias: true, alpha: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' };
    let gl = null; try { gl = canvas.getContext('webgl', ctxOpt) || canvas.getContext('experimental-webgl', ctxOpt); } catch (e) { gl = null; }
    const V = { gl, fps: 60, ok: !!gl };
    const stats = { draws: 0, tris: 0, ms: 0, quality: 'high', bakes: 0 };
    V.stats = stats;
    if (!gl) return Object.assign(V, stubApi());
    const EXT = { der: gl.getExtension('OES_standard_derivatives'), aniso: gl.getExtension('EXT_texture_filter_anisotropic') };
    const maxPS = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1] || 64;

    /* quality */
    const Q = { high: { dpr: 2, refl: 1, cones: 1, part: 1, aud: 1, glow: 1, low: 0 }, med: { dpr: 1.5, refl: 1, cones: 1, part: 0.6, aud: 1, glow: 1, low: 0 }, low: { dpr: 1, refl: 0, cones: 0, part: 0.3, aud: 0, glow: 0, low: 1 } };
    let qname = opts.quality || (opts.low ? 'low' : 'high'), q = Q[qname] || Q.high, autoQ = opts.autoQuality !== false, slowT = 0, coolT = 0;
    stats.quality = qname;

    /* GL objects */
    const progs = {};
    function compile(vs, fs, attrs, defs = '') {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) { console.warn('RW3D shader', gl.getShaderInfoLog(o)); } return o; };
      const fsrc = defs ? fs.replace('#ifdef GL_FRAGMENT_PRECISION_HIGH', defs + '\n#ifdef GL_FRAGMENT_PRECISION_HIGH') : fs;
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fsrc));
      attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) console.warn('RW3D link', gl.getProgramInfoLog(p));
      const U = {}; const u = n => (n in U ? U[n] : (U[n] = gl.getUniformLocation(p, n)));
      return { p, u, n: attrs.length };
    }
    function initGL() {
      progs.main = compile(MAIN_VS, MAIN_FS, ['aP', 'aN', 'aC', 'aX']);
      progs.low = null;
      progs.bg = compile(BG_VS, BG_FS, ['aP']);
      progs.dec = compile(DEC_VS, DEC_FS, ['aP', 'aU']);
      progs.cone = compile(CONE_VS, CONE_FS, ['aP']);
      progs.spr = compile(SPR_VS, SPR_FS, ['aP', 'aS', 'aK']);
      bufs.tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufs.tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      bufs.dyn = gl.createBuffer(); bufs.spr = gl.createBuffer();
      const cone = []; const N = 28; for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU; cone.push(0, 0, 0, cos(a1), -1, sin(a1), cos(a0), -1, sin(a0)); }
      bufs.cone = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufs.cone); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cone), gl.STATIC_DRAW); bufs.coneN = cone.length / 3;
      atlas.cv = document.createElement('canvas'); atlas.cv.width = atlas.cv.height = 512; drawAtlas(atlas.cv); atlas.tex = texFrom(atlas.cv, true); atlas.dirty = false;
      screenTex.tex = null; screenTex.key = '';
    }
    const bufs = {}, atlas = { cv: null, tex: null, dyn: new Map(), next: 32 }, screenTex = { tex: null, key: '' };
    function texFrom(cv, mip) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    function upload(pc) {
      if (!pc || !(pc.n || pc.v.length)) return null;
      const [V9, X] = flat(pc), b = gl.createBuffer(), x = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, x); gl.bufferData(gl.ARRAY_BUFFER, X, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, V9, gl.STATIC_DRAW);
      let lo = 9; for (let i = 1; i < V9.length; i += 9) if (V9[i] < lo) lo = V9[i];
      return { b, x, n: V9.length / 9, mats: [...pc.mats], rest: pc.rest, lo, v9: capture ? null : null };
    }
    const free = m => { if (m) { gl.deleteBuffer(m.b); gl.deleteBuffer(m.x); } };
    initGL();

    /* ---------- state ---------- */
    const W = { scene: null, sceneName: 'dress', theme: null, themeId: 'y2k', figs: new Map(), order: [], plans: [], parts: null, now: 0, t: 0, flash: 0, flashL: 0, react: [], camMode: 'orbit', camOpt: {}, destroyed: false, version: -1 };
    const looks = new Map();                         // look key → { meshes, matY, late, seen, used pieces }
    const STAGE_MAT = { A: new Float32Array(NM * 4), B: new Float32Array(NM * 4), F: new Float32Array(NM * 4) };
    const cam = { eye: [0, 1.4, 4], tgt: [0, 1, 0], fov: 0.7, want: null, cut: true, orbit: { yaw: 0, pitch: 0.06, dist: 3.4, y: 0.95, wy: 0.95, wd: 3.4, focus: 'full', drag: false, idle: 0 }, view: I4(), proj: I4(), vp: I4() };
    let RW = 1, RH = 1;

    /* ---------- material table of a look ---------- */
    function matTable(o, look, arr) {
      const A = arr.A, B = arr.B, F = arr.F, bd = o.body, set = (i, a, b, p, ps, f, al = 1) => {
        const ca = hex(a), cb = hex(b || a), y = look && look.matY[i] || [0, 2];
        A[i * 4] = ca[0]; A[i * 4 + 1] = ca[1]; A[i * 4 + 2] = ca[2]; A[i * 4 + 3] = p;
        B[i * 4] = cb[0]; B[i * 4 + 1] = cb[1]; B[i * 4 + 2] = cb[2]; B[i * 4 + 3] = (PCELL[p] || 1) * (ps || 1);
        F[i * 4] = f; F[i * 4 + 1] = y[0]; F[i * 4 + 2] = y[1]; F[i * 4 + 3] = al;
      };
      for (let i = 0; i < NM; i++) set(i, '#cccccc', null, 0, 1, 0);
      set(M_SKIN, bd.skin, bd.nails || bd.skin, 0, 1, FID.skin); set(M_SKIN2, bd.skin, bd.skin, 0, 1, FID.skin);
      const hr = o.hair || {}; set(M_HAIR, hr.a || '#6b4226', hr.b || hr.a, hr.b && !TIPS[hr.s] ? PID.ombre : 0, 1, FID.hair);
      set(M_LIPS, bd.lip || '#d77a7a', null, 0, 1, FID.satin); set(M_EYE, bd.eye || '#5b3a1e', bd.skin, 0, 1, FID.gloss);
      set(M_BROW, shade(hr.a || '#6b4226', -0.15), null, 0, 1, FID.matte); set(M_SHADOW, bd.shadow || '#c8a2ff', null, 0, 1, FID.satin, 0.82);
      set(M_BLUSH, bd.blush || '#ff8fab', null, 0, 1, FID.matte, 0.5); set(M_LINER, '#141417', null, 0, 1, FID.gloss); set(M_MARK, bd.markColor || '#ff6ec7', null, 0, 1, FID.gloss);
      const RWC = window.RWC; const sl = o.slots || {};
      for (const k in sl) {
        const w = sl[k], it = RWC && RWC.BY_ID[w && w.i]; if (!it) continue; const mi = SLOTMAT[k] != null ? SLOTMAT[k] : SLOTMAT[it.s] != null ? SLOTMAT[it.s] : 21;
        const p = PID[w.p || it.p] || 0, f = FID[w.f || it.f]; set(mi, w.a || it.a, w.b || it.b, p, w.ps || 1, f == null ? 0 : f, f === FID.sheer ? 0.42 : 1);
      }
    }
    const lookCols = o => { const a = { A: new Float32Array(NM * 4), B: new Float32Array(NM * 4), F: new Float32Array(NM * 4) }; matTable(o, null, a); const c = []; for (let i = 0; i < NM; i++) c.push([[a.A[i * 4], a.A[i * 4 + 1], a.A[i * 4 + 2]], [a.B[i * 4], a.B[i * 4 + 1], a.B[i * 4 + 2]]]); return c; };

    /* ---------- baking a look ---------- */
    function lookKey(o) {
      const b = o.body, s = o.slots || {};
      let k = [b.bw, b.eyes, b.mouth, b.brows, !!b.shadow, !!b.blush, !!b.liner, b.mark || '', o.hair && o.hair.s].join('|');
      for (const n of Object.keys(s).sort()) if (s[n] && s[n].i) k += '|' + n + ':' + s[n].i;
      return k;
    }
    /** what goes into every piece of a look (models + matrices), without building anything yet */
    function planLook(o, only) {
      const RWC = window.RWC, b = o.body, bw = b.bw || 1, bd = 1 + (bw - 1) * 0.55, lw = 1 + (bw - 1) * 0.75, Wm = S(bw, 1, bd), LW = S(lw, 1, lw);
      const rest = restMats(bw), P = {}; let late = false;
      const at = n => P[n] || (P[n] = { rest: rest[n], list: [] });
      const put2 = (n, model, m, mt, mu, o2 = {}) => { if (!has(model)) { late = true; needPack(model); return false; } at(n).list.push(['m', model, m || null, mt, mu, o2.flag || 0, o2.rim || 0]); return true; };
      const box = (n, ...a) => at(n).list.push(['b', ...a]);
      const runway = has('r_body_chest'), people = has('p_head');
      const SIDES = [['R', ''], ['L', '~']];
      if (!only) {
        if (runway) {
          put2('chest', 'r_body_chest', Wm, M_SKIN, M_SKIN); put2('hips', 'r_body_hips', Wm, M_SKIN, M_SKIN);
          for (const [sd, m] of SIDES) { put2('thigh' + sd, 'r_body_thigh' + m, LW, M_SKIN, M_SKIN); put2('shin' + sd, 'r_body_shin' + m, LW, M_SKIN, M_SKIN); put2('arm' + sd, 'r_body_arm' + m, LW, M_SKIN, M_SKIN); put2('fore' + sd, 'r_body_fore' + m, LW, M_SKIN, M_SKIN); }
        } else if (people) {
          late = true;   // the runway body may still come
          put2('chest', 'p_shirt9', Wm, M_SKIN, M_SKIN2); put2('hips', 'p_hips', Wm, M_SKIN, M_SKIN2);
          for (const [sd, m] of SIDES) { put2('thigh' + sd, 'p_leg' + m, LW, M_SKIN, M_SKIN2); put2('shin' + sd, 'p_shin' + m, LW, M_SKIN, M_SKIN2); put2('shin' + sd, 'p_shoe' + m, chain(T(0, KNEE, 0), LW), M_SKIN, M_SKIN2);
            put2('arm' + sd, 'p_arm9' + m, LW, M_SKIN2, M_SKIN2); put2('fore' + sd, 'p_fore0' + m, LW, M_SKIN2, M_SKIN2); put2('fore' + sd, 'p_palm' + m, null, M_SKIN, M_SKIN2); }
        } else {
          late = true; const sk = b.skin;
          box('chest', -0.17 * bw, 1.0, -0.1, 0.17 * bw, 1.46, 0.1, sk, M_SKIN, 1); box('hips', -0.16 * bw, 0.78, -0.1, 0.16 * bw, 1.0, 0.1, sk, M_SKIN, 1);
          for (const [sd] of SIDES) { box('thigh' + sd, -0.06, -KNEE, -0.06, 0.06, 0.04, 0.06, sk, M_SKIN, 1); box('shin' + sd, -0.05, -SOLE, -0.05, 0.05, 0, 0.05, sk, M_SKIN, 1); box('shin' + sd, -0.045, -SOLE, -0.14, 0.045, -0.35, 0.05, sk, M_SKIN, 1);
            box('arm' + sd, -0.045, -ELBOW, -0.045, 0.045, 0.04, 0.045, sk, M_SKIN, 1); box('fore' + sd, -0.04, -FORE, -0.04, 0.04, 0, 0.04, sk, M_SKIN, 1); }
          box('head', -0.15, -0.2, -0.17, 0.15, 0.2, 0.17, sk, M_SKIN, 1);
        }
        // head and face
        const sl = o.slots || {}, hatIt = RWC && sl.hat && RWC.BY_ID[sl.hat.i], hatM = hatIt && hatIt.m[0] && /^w_hat(\d+)$/.exec(hatIt.m[0][1]), hatN = hatM ? +hatM[1] : 0, rim = hatM ? RIM[hatN] || 0 : (hatIt && RIMR[hatIt.id]) || 0;
        if (people) {
          put2('head', 'p_head', null, M_SKIN, M_SKIN);
          if (!NOFACE[hatN]) {
            put2('head', 'p_mouth' + (b.mouth | 0), null, M_SKIN, M_SKIN);
            if ((b.brows | 0) !== 3) { put2('head', 'p_brow' + (b.brows | 0), null, M_BROW, M_BROW); put2('head', 'p_brow' + (b.brows | 0) + '~', null, M_BROW, M_BROW); }
            const e = b.eyes | 0;
            if (e === 1 || e === 6 || e === 7 || !has('p_eye' + e)) { const n = has('p_eye' + e) ? e : 0; put2('head', 'p_eye' + n, null, M_EYE, M_EYE); put2('head', 'p_eye' + n + '~', null, M_EYE, M_EYE); }
            else { put2('head', 'p_eye' + e, null, M_EYE, M_EYE, { flag: 1 }); put2('head', 'p_eye' + e + '~', null, M_EYE, M_EYE, { flag: 1 }); put2('head', 'p_eye10', null, M_SKIN, M_SKIN, { flag: 2 }); put2('head', 'p_eye10~', null, M_SKIN, M_SKIN, { flag: 2 }); }
            if (b.shadow) put2('head', 'r_mk_shadow', null, M_SHADOW, M_SHADOW); if (b.blush) put2('head', 'r_mk_blush', null, M_BLUSH, M_BLUSH); if ([0, 2, 4].includes(b.mouth | 0) && b.lip) put2('head', 'r_mk_lips', null, M_LIPS, M_LIPS);
            if (b.liner) put2('head', 'r_mk_liner', null, M_LINER, M_LINER); if (b.mark) put2('head', 'r_mk_' + b.mark, null, M_MARK, M_MARK);
          }
          const hs = o.hair && o.hair.s;
          if (hs && hs !== 'none' && !CLOSED[hatN]) { if (!put2('hair', hs, null, M_HAIR, M_HAIR, { rim })) put2('hair', 'p_hair3', null, M_HAIR, M_HAIR, { rim }); }
        }
      }
      // the clothes
      const sl = o.slots || {}, bare = !sl.top && !sl.dress && !sl.outer;
      for (const k of Object.keys(sl)) {
        const w = sl[k], it = RWC && RWC.BY_ID[w && w.i]; if (!it) continue;
        if (only && it.id !== only) continue;
        const mi = SLOTMAT[k] != null ? SLOTMAT[k] : SLOTMAT[it.s] != null ? SLOTMAT[it.s] : 21, segs = new Set(it.m.map(x => x[0]));
        for (const [seg, model, off, pair] of it.m) {
          const O = off ? T(off[0], off[1], off[2]) : I4(), Om = off ? T(-off[0], off[1], off[2]) : I4();
          let ok = true;
          const Wn = bare && k === 'neck' && seg === 'chest' ? chain(Wm, T(0, 1.45, 0), S(0.93, 1, 0.9), T(0, -1.45, 0)) : Wm;   // necklaces hug a bare torso
          if (seg === 'chest' || seg === 'hips' || seg === 'skirt' || seg === 'back') { ok = put2(seg, model, chain(Wn, O), mi, mi); if (pair && ok) put2(seg, model + '~', chain(Wm, Om), mi, mi); }
          else if (seg === 'thigh' || seg === 'shin' || seg === 'arm' || seg === 'fore') { ok = put2(seg + 'R', model, chain(LW, O), mi, mi); if (ok && it.id !== 'watch') put2(seg + 'L', model + '~', chain(LW, Om), mi, mi); }
          else if (seg === 'head') { ok = put2('head', model, O, mi, mi); if (pair && ok) put2('head', model + '~', Om, mi, mi); }
          else if (seg === 'grip') ok = put2(HANG[it.id] ? 'hang' : 'grip', model, O, mi, mi);
          if (!ok && people) fallbackItem(put2, seg, k, segs, mi, Wm, LW);
        }
      }
      return { P, late, bw };
    }
    /* people-pack stand-ins while the runway pack is not there yet */
    function fallbackItem(put2, seg, slot, segs, mi, Wm, LW) {
      const SK = M_SKIN2, big = slot === 'outer' ? S(1.05, 1.02, 1.08) : I4();
      if (seg === 'chest') put2('chest', 'p_shirt0', chain(Wm, T(0, 1.1, 0), big, T(0, -1.1, 0)), mi, SK);
      else if (seg === 'skirt') put2('skirt', 'p_skirt7', Wm, mi, mi);
      else if (seg === 'hips') put2('hips', 'p_hips', chain(Wm, S(1.03, 1, 1.05)), mi, mi);
      else if (seg === 'back') put2('back', 'w_acc6', chain(Wm, T(0, 1.42, 0.12)), mi, mi);
      else for (const [sd, m] of [['R', ''], ['L', '~']]) {
        if (seg === 'thigh') put2('thigh' + sd, 'p_leg' + m, chain(LW, S(1.04)), mi, mi);
        else if (seg === 'shin') { if (slot === 'shoes') put2('shin' + sd, 'p_shoe' + m, chain(T(0, KNEE, 0), LW, S(1.03)), mi, mi); else put2('shin' + sd, 'p_shin' + m, chain(LW, S(1.05)), mi, mi); }
        else if (seg === 'arm') put2('arm' + sd, (segs.has('fore') ? 'p_arm1' : 'p_arm0') + m, chain(LW, S(1.04)), mi, SK);
        else if (seg === 'fore') put2('fore' + sd, 'p_fore1' + m, chain(LW, S(1.05)), mi, mi);
      }
    }
    const mkey = m => m ? Array.prototype.map.call(m, v => Math.round(v * 1e4)).join(' ') : '-';
    const pieceKey = (n, pl, cols) => n + '#' + pl.list.map(op => op[0] === 'm' ? op[1] + ',' + mkey(op[2]) + ',' + op.slice(3).join(',') : op.join(',')).join(';') + (cols ? '#' + JSON.stringify(cols) : '');
    function execPiece(pl, cols) {
      const pc = piece(pl.rest), C = cols ? { cols } : {};
      for (const op of pl.list) {
        if (op[0] === 'm') put(pc, op[1], op[2], op[3], op[4], Object.assign({ flag: op[5], bend: op[6] ? under(op[6]) : null }, C));
        else boxV(pc, ...op.slice(1));
      }
      return pc;
    }
    /* how much each skirt follows the legs (fraction of the hip swing), from the modellers' notes */
    const SWAY = { slip: 0.45, mermaid: 0.45, column: 0.4, gown: 0.2, prom: 0.2, icegown: 0.2, tiered: 0.2, robe: 0.3, highlow: 0.3, mini: 0.2, bubble: 0.2, sundress: 0.2, pinafore: 0.2, sailordress: 0.2, flapper: 0.22, wrap: 0.2, tutu: 0 };
    function lookFlags(o) {
      const RWC = window.RWC, out = { sway: 0.25, train: false, wings: false, fringe: false }; let skirt = null;
      for (const k in (o.slots || {})) { const it = RWC && RWC.BY_ID[o.slots[k] && o.slots[k].i]; if (!it) continue;
        for (const m of it.m) { if (m[0] === 'skirt' && skirt == null) skirt = it.id; if (m[0] === 'back') { if (/train|icegown/.test(m[1])) out.train = true; if (/wing/.test(m[1]) || /wing/.test(it.id)) out.wings = true; } }
        if (it.id === 'flapper') out.fringe = true; }
      if (skirt != null) out.sway = SWAY[skirt] != null ? SWAY[skirt] : 0.25;
      return out;
    }
    const pieces = new Map();   // recipe → { m, y, used }: pieces are shared between looks, so a new pair of shoes only rebuilds the shins
    function lookKey(o) {
      const b = o.body, s = o.slots || {};
      let k = [b.bw, b.eyes, b.mouth, b.brows, !!b.shadow, !!b.blush, !!b.liner, b.mark || '', o.hair && o.hair.s].join('|');
      for (const n of Object.keys(s).sort()) if (s[n] && s[n].i) k += '|' + n + ':' + s[n].i;
      return k + (capture ? '|' + JSON.stringify([b, o.hair, s]) : '');
    }
    function getLook(o) {
      const key = lookKey(o), tnow = performance.now(); let L = looks.get(key);
      if (L && L.late && L.seen !== mver()) { looks.delete(key); L = null; }
      if (!L) {
        const t0 = performance.now(), plan = planLook(o), cols = capture ? lookCols(o) : null, meshes = {}, matY = {}, used = [];
        let skirtLo = 9;
        for (const n in plan.P) {
          const pl = plan.P[n]; if (!pl.list.length) continue;
          const pk = pieceKey(n, pl, cols); let e = pieces.get(pk);
          if (!e) { const pc = execPiece(pl, cols); e = { m: upload(pc), y: pc.y, used: tnow }; pieces.set(pk, e); stats.bakes++; }
          used.push(e); meshes[n] = e.m;
          for (const k in e.y) { const y = e.y[k], m = matY[k] || (matY[k] = [Infinity, -Infinity]); m[0] = min(m[0], y[0]); m[1] = max(m[1], y[1]); }
          if (n === 'skirt' && e.m) skirtLo = e.m.lo;
        }
        const fl = lookFlags(o);
        L = { key, meshes, matY, used, late: plan.late, sway: fl.sway, train: fl.train, wings: fl.wings, fringe: fl.fringe, seen: mver(), skirtLo, hasGrip: !!meshes.grip, bw: plan.bw, rest: restMats(plan.bw), ms: performance.now() - t0 };
        looks.set(key, L);
        if (pieces.size > 170) {   // forget pieces nobody wore for a while
          for (const [k, e] of pieces) if (tnow - e.used > 4000) { free(e.m); pieces.delete(k); }
          looks.clear(); looks.set(key, L);
        }
      }
      for (const e of L.used) e.used = tnow;
      return L;
    }

    /* ---------- figures ---------- */
    const clean = o => { try { return window.RWC ? RWC.clean(o) : o; } catch (e) { return o; } };
    function figState(id) {
      let F = W.figs.get(id); if (F) return F;
      F = { id, o: clean(null), x: 0, z: 0, yaw: 0, anim: 'idle', pose: 'hip', walk: 'classic', duo: null, fx: 'none', name: '', highlight: false, seed: (W.figs.size * 1.7 + 0.3) % 6, ph: 0, wWalk: 0, poseName: 'idle', poseT0: 0, prevPose: null, prevT0: 0, blend: 1,
        ch: stand({}, null), M: {}, sp: { skX: 0, skZ: 0, vX: 0, vZ: 0, bk: 0, vb: 0, hX: 0, hZ: 0, vhX: 0, vhZ: 0 }, lastPel: null, lastV: [0, 0, 0], lastHead: null, lastHV: [0, 0, 0], lastYaw: 0, yawRate: 0,
        hidden: false, lane: 0, bwk: 1, base: { x: 0, z: 0, yaw: 0, y: 0 }, feet: [], chestInv: null, fxAcc: 0, plan: null, walkPos: null };
      W.figs.set(id, F); return F;
    }
    V.figures = list => {
      const seen = new Set(); W.order = [];
      for (const f of list || []) {
        if (!f || f.id == null) continue; const F = figState(f.id); seen.add(f.id); W.order.push(f.id);
        if (f.outfit && f.outfit !== F.src) { F.src = f.outfit; F.o = clean(f.outfit); }
        F.x = +f.x || 0; F.z = +f.z || 0; F.yaw = +f.yaw || 0; F.anim = f.anim || 'idle'; F.pose = f.pose || 'hip'; F.walk = f.walk || 'classic'; F.duo = f.duo || null; F.fx = f.fx || 'none'; F.name = f.name || ''; F.highlight = !!f.highlight; F.rank = f.rank || f.place || 0; F.fixed = !!f.fixed;
        F.hidden = false;
      }
      for (const id of [...W.figs.keys()]) if (!seen.has(id)) W.figs.delete(id);
      layout();
    };
    /** figures that stand on the same spot are spread out by the scene's layout */
    function layout() {
      const ids = W.order.filter(id => W.figs.has(id)), sc = W.sceneName;
      const at = ids.map(id => W.figs.get(id)), same = at.length > 1 && at.every(F => !F.fixed && abs(F.x - at[0].x) < 0.01 && abs(F.z - at[0].z) < 0.01);
      for (const F of at) { F.px0 = F.x; F.pz0 = F.z; F.yaw0 = F.yaw; F.floor = 0; }
      if (sc === 'podium') {
        const groups = []; const used = new Set();
        for (const F of at) { if (used.has(F.id)) continue; used.add(F.id); const g = [F]; const p = F.duo && F.duo.partner != null && W.figs.get(F.duo.partner); if (p && !used.has(p.id) && ids.includes(p.id)) { used.add(p.id); g.push(p); } groups.push(g); }
        groups.sort((a, b) => (a[0].rank || 9) - (b[0].rank || 9));
        groups.slice(0, 3).forEach((g, i) => { const P = W.scene && W.scene.pods ? W.scene.pods[i] : { x: [0, -1.5, 1.5][i], y: [1, 0.66, 0.42][i], z: 0 }; g.forEach((F, j) => { if (F.fixed) return; F.px0 = P.x + (g.length > 1 ? (j ? 0.3 : -0.3) : 0); F.pz0 = P.z; F.floor = P.y; F.yaw0 = 0; }); });
        groups.slice(3).flat().forEach(F => { F.hidden = true; });
      } else if (same) {
        const n = at.length, gap = W.sceneName === 'home' ? 1.15 : 0.9;
        at.forEach((F, i) => { const u = i - (n - 1) / 2; F.px0 = u * gap; F.pz0 = -abs(u) * 0.3; F.yaw0 = -u * 0.18; });
        if (W.sceneName === 'home' && n === 3) { at[0].px0 = 0; at[0].pz0 = 0.1; at[0].yaw0 = 0; at[1].px0 = -1.15; at[1].pz0 = -0.35; at[1].yaw0 = 0.25; at[2].px0 = 1.15; at[2].pz0 = -0.35; at[2].yaw0 = -0.25; }
      }
      if (W.scene) for (const F of at) if (sc !== 'podium') F.floor = W.scene.floorAt ? W.scene.floorAt(F.px0, F.pz0) : W.scene.floorY || 0;
    }

    /* ---------- the show ---------- */
    V.walk = (o = {}) => {
      const ids = (o.ids || []).filter(id => W.figs.has(id)).slice(0, 2); if (!ids.length) return null;
      const st = WALK[o.walkStyle] || null;
      const F0 = W.figs.get(ids[0]), style = st || WALK[F0.walk] || WALK.classic, h = F0.o.body.h || 1;
      const sc = W.scene || {}, P = makePlan({ dur: o.dur || 9000, speed: style.speed * h * (F0.longSkirt ? 0.85 : 1), zFront: sc.zFront, zArch: sc.zArch });
      P.ids = ids; P.start = o.start || performance.now(); P.poseName = o.pose; P.duoPose = o.duoPose || 'highfive'; P.style = o.walkStyle; P.fx = o.fx;
      ids.forEach((id, i) => { const F = W.figs.get(id); F.plan = P; F.role = i; F.lane = ids.length > 1 ? (i ? 0.42 : -0.42) : 0; F.hidden = false; F.ph = i * 0.4; });
      W.plans = W.plans.filter(p => !p.ids.some(id => ids.includes(id))); W.plans.push(P); W.leadPlan = P;
      if (W.camMode === 'runway') cam.cut = true;
      return { dur: P.dur, t1: P.t1, t2: P.t2, t3: P.t3 };
    };

    /* ---------- per-frame animation of one figure ---------- */
    function animate(F, dt, now) {
      const o = F.o, b = o.body, h = b.h || 1, L = getLook(o);
      F.look = L; F.hasGrip = L.hasGrip; F.bw = L.bw; F.longSkirt = L.skirtLo < 0.35;
      const style = WALK[(F.plan && F.plan.style) || F.walk] || WALK.classic;
      let walking = false, posing = null, duo = null, bx, bz, byaw, fy, speedV = 0;
      if (F.plan) {
        const P = F.plan, t = (now - P.start) / 1000, s = planAt(P, t);
        if (s.gone || t > P.dur + 12) { F.plan = null; F.hidden = W.sceneName === 'runway'; F.lane = 0; }
        else {
          bx = W.scene.laneX || 0; bz = s.z; byaw = s.face; fy = W.scene.floorY || 0; F.lane = P.ids.length > 1 ? (F.role ? 0.42 : -0.42) : 0;
          if (s.ph === 'pose') { if (P.ids.length > 1) duo = { name: P.duoPose, t: s.tp, role: F.role }; else posing = { name: P.poseName || F.pose, t: s.tp }; }
          else walking = true;
          speedV = s.v;
        }
      }
      if (!F.plan) {
        bx = F.px0; bz = F.pz0; byaw = F.yaw0; fy = F.floor || 0;
        if (F.anim === 'walk') { walking = true; speedV = style.speed * 0; }
        else if (F.anim === 'pose') posing = { name: F.pose, t: null };
        else if (F.anim === 'duo' && F.duo) {
          const p = W.figs.get(F.duo.partner);
          if (p) { const role = (F.px0 < p.px0 || (F.px0 === p.px0 && W.order.indexOf(F.id) < W.order.indexOf(p.id))) ? 0 : 1; duo = { name: F.duo.pose || 'highfive', t: null, role }; bx = (F.px0 + p.px0) / 2; bz = (F.pz0 + p.pz0) / 2; F.lane = role ? 0.42 : -0.42; byaw = (F.yaw0 + p.yaw0) / 2; }
          else posing = { name: 'hip', t: null };
        } else posing = { name: 'idle', t: null };
        if (!duo) F.lane = 0;
      }
      if (F.hidden) return false;
      // which pose, and since when
      const pname = duo ? 'duo:' + duo.name + ':' + duo.role : posing ? posing.name : F.poseName;
      if (pname !== F.poseName && !walking) { F.prevPose = F.poseName; F.prevT0 = F.poseT0; F.poseName = pname; F.poseT0 = now; F.blend = 0; }
      F.blend = min(1, F.blend + dt / 0.5);
      const evalPose = (name, t0) => {
        const o2 = stand({}, F), t = (now - t0) / 1000;
        if (name && name.startsWith('duo:')) { const [, dn, r] = name.split(':'); (DUO[dn] || DUO.highfive)(o2, t, F, +r); }
        else (POSE[name] || POSE.idle)(o2, t, F);
        return o2;
      };
      let pose = evalPose(F.poseName, F.poseT0);
      if (F.blend < 1 && F.prevPose) pose = blendCh(evalPose(F.prevPose, F.prevT0), pose, ease(F.blend));
      // walking: the phase follows the real ground speed so the feet never slide
      const kStride = F.longSkirt ? 0.7 : 1, cyc = cycleLen(style, kStride) * h;
      F.wWalk = clamp(F.wWalk + (walking ? dt / 0.45 : -dt / 0.5));
      if (walking) { const v = F.plan ? speedV : style.speed * h; F.ph += TAU * (max(v, 0.25 * (F.plan ? 1 : 0)) / cyc) * dt; if (F.plan && speedV < 0.3) F.ph += dt * TAU * 0.9 * (1 - speedV / 0.3) * (abs(F.yawRate) > 0.3 ? 1 : 0.4); }
      let ch = pose;
      if (F.wWalk > 0) { const wk = walkCh(stand({}, F), style, F.ph, F, kStride); ch = blendCh(pose, wk, ease(F.wWalk)); }
      F.ch = ch; F.base = { x: bx, z: bz, yaw: byaw, y: fy, h };
      rig(F, ch, dt, now);
      return true;
    }

    /* ---------- the rig: matrices of every piece ---------- */
    function rig(F, c, dt, now) {
      const B = F.base, h = B.h, bw = F.bw || 1, t = now / 1000, L = F.look;
      const base = chain(T(B.x, B.y, B.z), RY(B.yaw + PI), T(c.px, 0, c.pz), RY(c.yaw), S(h, h, h));
      const pel = chain(T(c.sway, 0, 0), T(0, PELV, 0), RY(c.pelY), RZ(c.pelZ), RX(c.pelX), T(0, -PELV, 0));
      const legs = [], soles = [];
      for (const s of [-1, 1]) {
        const hx = s < 0 ? c.lHx : c.rHx, hy = s < 0 ? c.lHy : c.rHy, hz = s < 0 ? c.lHz : c.rHz, k = s < 0 ? c.lK : c.rK;
        const th = chain(pel, T(s * LEGX * bw, HIP, 0), RY(s * hy), RZ(s * hz), RX(hx)), sh = chain(th, T(0, -KNEE, -0.012), RX(-k), T(0, 0, 0.012));
        legs.push([th, sh]); soles.push(xf(sh, [0, -SOLE, 0.06]), xf(sh, [0, -SOLE, -0.12]));
      }
      let gy = 9; for (const p of soles) gy = min(gy, p[1]);
      // pivot of a lean: between the feet
      const piv = [(soles[0][0] + soles[2][0]) / 2, 0, (soles[0][2] + soles[2][2]) / 2];
      let body = chain(base, T(0, -gy + c.air, 0));
      if (c.tilt || c.lean) body = chain(body, T(piv[0], 0, piv[2]), RZ(c.tilt), RX(c.lean), T(-piv[0], 0, -piv[2]));
      const M = F.M, P = chain(body, pel);
      M.hips = P;
      M.thighL = chain(body, legs[0][0]); M.shinL = chain(body, legs[0][1]); M.thighR = chain(body, legs[1][0]); M.shinR = chain(body, legs[1][1]);
      F.feet = [xf(M.shinL, [0, -SOLE + 0.01, -0.03]), xf(M.shinR, [0, -SOLE + 0.01, -0.03])];
      const chest = chain(P, T(0, WAIST, 0), RX(c.chX), RY(c.chY), RZ(c.chZ), T(0, -WAIST, 0));
      const br = F.wWalk < 0.5 ? sin(t * 2.1 + F.seed) * 0.011 : 0;
      M.chest = br ? chain(chest, T(0, 1.15, 0), S(1 + br, 1 + br * 0.3, 1 + br * 1.8), T(0, -1.15, 0)) : chest;
      const head = chain(chest, T(0, NECK, 0), RX(c.hdX), RY(c.hdY), RZ(c.hdZ), T(0, HEAD - NECK, 0)); M.head = head;
      // arms (IK in chest space; duo hand targets come in pair space)
      const cInv = inv4(chest); F.chestInv = cInv;
      const pairM = chain(T(B.x, B.y, B.z), RY(B.yaw + PI));
      const tgt = (side) => {
        if (c.W && c.W[side]) { const w = xf(pairM, c.W[side]); const lp = xf(cInv, w); return lp; }
        return side === 'r' ? [c.rAx, c.rAy, c.rAz] : [c.lAx, c.lAy, c.lAz];
      };
      for (const s of [-1, 1]) {
        const side = s < 0 ? 'l' : 'r', sp = [s * ARMX * bw, SHOULDER, 0];
        let hnd = tgt(side); const pole = s < 0 ? [c.lPx, c.lPy, c.lPz] : [c.rPx, c.rPy, c.rPz], tw = s < 0 ? -c.lTw : c.rTw;
        if (c.W && c.W[side]) { pole[0] = s; pole[1] = -0.6; pole[2] = 0.3; }
        const [up, fo] = arm2(sp, hnd, pole, tw);
        M['arm' + (s < 0 ? 'L' : 'R')] = chain(chest, up); M['fore' + (s < 0 ? 'L' : 'R')] = chain(chest, fo);
      }
      M.grip = chain(M.foreR, T(0, -FORE, -0.008), RX(-PI / 2));
      M.hang = chain(T(M.grip[12], M.grip[13], M.grip[14]), RY(B.yaw + PI + c.yaw), RX(-0.18 * sin(F.ph) * F.wWalk + 0.05 * sin(t * 1.7 + F.seed)), RZ(0.04 * sin(t * 1.3)), S(h, h, h));
      // springs: skirt, cape and hair swing with the body
      const sp = F.sp, d = clamp(dt, 0, 1 / 20), pp = [P[12], P[13] + 0.8 * h, P[14]];
      const yawNow = B.yaw + c.yaw; let yr = 0; if (F.lastYaw != null) { let dy = yawNow - F.lastYaw; dy = Math.atan2(sin(dy), cos(dy)); yr = d > 0 ? dy / d : 0; } F.lastYaw = yawNow; F.yawRate = mix(F.yawRate, yr, 0.3);
      if (F.lastPel && d > 0) {
        const v = scl(sub(pp, F.lastPel), 1 / d), a = scl(sub(v, F.lastV), 1 / d); F.lastV = lerp3(F.lastV, v, 0.5);
        const cy = cos(yawNow + PI), sy = sin(yawNow + PI), lz = a[0] * sy + a[2] * cy, lx = a[0] * cy - a[2] * sy, vz = v[0] * sy + v[2] * cy, vx = v[0] * cy - v[2] * sy;
        const legs2 = c.lHx - c.rHx, k1 = 55, dmp = 5.5;
        const sw = L ? L.sway : 0.25, tX = clamp(0.012 * lz + 0.06 * vz + sw * max(c.lHx, c.rHx, 0) * 0.6, -0.5, 0.5), tZ = clamp(-0.012 * lx - 0.05 * vx + (L && L.fringe ? 0.03 * sin(t * 13) : 0), -0.4, 0.4) + sw * 0.25 * (c.lHz - c.rHz); void legs2;
        for (let i = 0; i < 2; i++) { const hh = d / 2; sp.vX += (k1 * (tX - sp.skX) - dmp * sp.vX) * hh; sp.skX += sp.vX * hh; sp.vZ += (k1 * (tZ - sp.skZ) - dmp * sp.vZ) * hh; sp.skZ += sp.vZ * hh; }
        const spd = Math.hypot(v[0], v[2]), tb = clamp(0.08 + spd * 0.32 + 0.01 * max(0, -lz), 0, 0.9) + 0.04 * sin(t * 2.3 + F.seed) + 0.05 * spd * sin(t * 9);
        const tb2 = L && L.train ? clamp(tb * 0.15, 0, 0.06) : L && L.wings ? 0.03 + 0.03 * sin(t * 2.4 + F.seed) + spd * 0.04 : tb;
        sp.vb += (40 * (tb2 - sp.bk) - 5 * sp.vb) * d; sp.bk += sp.vb * d; if (L && L.train) sp.bk = clamp(sp.bk, -0.02, 0.08);
        const hp = [head[12], head[13], head[14]];
        if (F.lastHead) { const hv = scl(sub(hp, F.lastHead), 1 / d), ha = scl(sub(hv, F.lastHV), 1 / d); F.lastHV = lerp3(F.lastHV, hv, 0.5); const hz = ha[0] * sy + ha[2] * cy, hx = ha[0] * cy - ha[2] * sy;
          const thX = clamp(0.004 * hz + 0.02 * vz, -0.25, 0.25), thZ = clamp(-0.004 * hx, -0.25, 0.25); sp.vhX += (70 * (thX - sp.hX) - 6 * sp.vhX) * d; sp.hX += sp.vhX * d; sp.vhZ += (70 * (thZ - sp.hZ) - 6 * sp.vhZ) * d; sp.hZ += sp.vhZ * d; }
        F.lastHead = hp;
      }
      F.lastPel = pp;
      const spin = clamp(abs(F.yawRate) * 0.05, 0, 0.35), fl = 1 + min(0.45, (c.flare || 0) * 0.4 + spin + (L ? L.sway : 0.25) * 0.5 * max(abs(c.lHx), abs(c.rHx)) * (F.longSkirt ? 1.6 : 1));
      M.skirt = chain(P, T(0, HIP, 0), RX(sp.skX + (F.longSkirt ? 0 : 0)), RZ(sp.skZ), T(0, 0.12, 0), S(1 + (fl - 1) * 0.6, 1 - (fl - 1) * 0.15, fl), T(0, -0.12 - HIP, 0));
      M.back = chain(chest, T(0, 1.42, 0.12), RX(-sp.bk), RZ(sp.skZ * 0.5), T(0, -1.42, -0.12));
      M.hair = chain(head, T(0, 0.12, 0.02), RX(sp.hX), RZ(sp.hZ), T(0, -0.12, -0.02));
      F.blink = ((t * 0.27 + F.seed) % 1) < 0.035 ? 1 : 0;
      F.root = [B.x + (base[12] - B.x), B.y, base[14]]; F.top = xf(head, [0, 0.35, 0]);
    }

    /* ---------- scenes ---------- */
    function stageTable(th) {
      const A = STAGE_MAT.A, B = STAGE_MAT.B, Fm = STAGE_MAT.F, set = (i, a, b, f = 0, p = 0) => { const ca = hex(a), cb = hex(b || a); A.set([ca[0], ca[1], ca[2], p], i * 4); B.set([cb[0], cb[1], cb[2], 1], i * 4); Fm.set([f, 0, 2, 1], i * 4); };
      const L = W.light, dark = W.dark;
      for (let i = 0; i < NM; i++) set(i, '#808080');
      set(0, L, L, 12); set(1, dark ? '#0e0e14' : '#f4f1f6', dark ? '#1c1c26' : '#ffffff', -1); set(2, W.accent, W.accent, FID.metal); set(3, '#e8b923', '#fff3b0', FID.metal); set(4, '#c4c7cf', '#ffffff', FID.metal); set(5, '#b87333', '#f0c090', FID.metal);
      set(6, dark ? shade(W.accent, -0.55) : shade(W.accent, 0.35), '#222222', FID.velvet); set(7, '#f5f3f7', '#ffffff', FID.gloss); set(8, dark ? '#120f18' : shade(W.pal[0], 0.75), '#000000', FID.velvet); set(9, '#f6f2f8', W.accent, FID.gloss); set(10, shade(W.pal[0], 0.8), shade(W.pal[1 % W.pal.length], 0.7), FID.matte);
    }
    function buildScene(name) {
      const st = { name, meshes: [], floorY: 0, refl: null, laneX: 0, spotsFix: [], cans: [] };
      const add = (pc, o = {}) => { const m = upload(pc); if (m) st.meshes.push(Object.assign({ m }, o)); return m; };
      const M = (x, y, z, ry = 0, s = 1) => chain(T(x, y, z), RY(ry), S(s, s, s));
      const fitM = (n, ry = 0) => { const d = mdata(n); return d ? d : null; };
      const P = piece(null), R = piece(null), A = piece(null), G = piece(null);
      const stageModel = (pc, n, m, mt, mu, o = {}) => put(pc, n, m, mt, mu, o);
      if (name === 'runway') {
        // the hall floor
        boxV(P, -16, -0.05, -14, 16, 0, 16, '#0b0b10', 0, 0, 0.35);
        const rw = fitM('r_stage_runway');
        let top = 0.6, zA = -7, zB = 7;
        if (rw) { const lx = rw.hi[0] - rw.lo[0], lz = rw.hi[2] - rw.lo[2], rot = lx > lz ? PI / 2 : 0, L2 = max(lx, lz), cx = (rw.lo[0] + rw.hi[0]) / 2, cz = (rw.lo[2] + rw.hi[2]) / 2;
          const m = rot ? chain(RY(rot), T(-cx, 0, -cz)) : T(-cx, 0, -cz); stageModel(R, 'r_stage_runway', m, 1, 2); top = rw.hi[1]; zA = -L2 / 2; zB = L2 / 2; }
        else { boxV(R, -1.2, 0, -7, 1.2, 0.6, 7, '#101018', 1, 1, 0.9); for (const s of [-1, 1]) boxV(G, s * 1.2 - 0.02, 0.56, -7, s * 1.2 + 0.02, 0.6, 7, '#ffffff', 0, 4, 0); boxV(G, -1.2, 0.56, 7, 1.2, 0.6, 7.02, '#ffffff', 0, 4, 0); }
        st.floorY = top; st.zArch = zA + 0.6; st.zFront = zB - 1.8; st.refl = { y: top, k: 0.42 };
        // arch + LED screen behind it
        if (has('r_stage_arch')) stageModel(P, 'r_stage_arch', M(0, top, zA + 0.15), 2, 1); else { for (const s of [-1, 1]) boxV(P, s * 3 - 0.25, 0, zA - 0.2, s * 3 + 0.25, 5, zA + 0.3, '#22222c', 2, 1, 0.6); boxV(P, -3.25, 4.6, zA - 0.2, 3.25, 5.1, zA + 0.3, '#22222c', 2, 1, 0.6); for (const s of [-1, 1]) boxV(G, s * 2.72 - 0.04, 0.6, zA + 0.31, s * 2.72 + 0.04, 4.6, zA + 0.34, '#ffffff', 0, 4, 0); boxV(G, -2.72, 4.55, zA + 0.31, 2.72, 4.6, zA + 0.34, '#ffffff', 0, 4, 0); }
        st.screen = { x0: -2.8, x1: 2.8, y0: top, y1: top + 4.2, z: zA - 0.6 };
        boxV(P, -9, 0, zA - 0.9, 9, 9, zA - 0.7, '#0a0910', 8, 1, 0.05);
        // trusses + spot cans
        const truss = mdata('r_stage_truss');
        const trussRun = (x0, z0, x1, z1, y) => {
          const along = abs(x1 - x0) > abs(z1 - z0), L2 = Math.hypot(x1 - x0, z1 - z0);
          if (truss) { const lx = truss.hi[0] - truss.lo[0], lz = truss.hi[2] - truss.lo[2], seg = max(lx, lz, 0.5), modelAlongX = lx >= lz, n = max(1, Math.round(L2 / seg)), k = L2 / (n * seg);
            for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = mix(x0, x1, u), z = mix(z0, z1, u), ry = (along === modelAlongX) ? 0 : PI / 2; put(P, 'r_stage_truss', chain(T(x, y, z), RY(ry), S(modelAlongX ? k : 1, 1, modelAlongX ? 1 : k), T(-(truss.lo[0] + truss.hi[0]) / 2, -(truss.lo[1] + truss.hi[1]) / 2, -(truss.lo[2] + truss.hi[2]) / 2)), 4, 4); } }
          else { const w = 0.15; if (along) boxV(P, min(x0, x1), y - w, z0 - w, max(x0, x1), y + w, z0 + w, '#3a3a44', 4, 1, 0.6); else boxV(P, x0 - w, y - w, min(z0, z1), x0 + w, y + w, max(z0, z1), '#3a3a44', 4, 1, 0.6); }
        };
        const TY = 5.4; trussRun(-2.4, zA + 1, -2.4, zB, TY); trussRun(2.4, zA + 1, 2.4, zB, TY); trussRun(-2.4, zB - 0.2, 2.4, zB - 0.2, TY); trussRun(-2.4, 0, 2.4, 0, TY);
        st.cans = [[-2.4, TY - 0.3, zB - 0.6], [2.4, TY - 0.3, zB - 0.6], [0, TY - 0.3, zB - 0.2]];
        for (const s of [-1, 1]) for (let z = zA + 2; z < zB - 1; z += 3) st.spotsFix.push([s * 2.4, TY - 0.35, z]);
        // audience: chairs + seated people (low detail), press cameras, speakers, plants
        const chair = has('r_stage_chair'), seats = [];
        for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let z = zA + 3.2; z < zB - 0.6; z += 0.78) seats.push([s * (2.1 + row * 0.95), row * 0.18, z + (row % 2) * 0.2, s]);
        for (let row = 0; row < 2; row++) for (let x = -3.6; x <= 3.6; x += 0.8) if (abs(x) > 1.6 || row) seats.push([x, row * 0.18, zB + 1.6 + row * 0.95, 0]);
        let rnd = 7; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
        for (const [x, y, z, s] of seats) {
          const ry = s > 0 ? PI / 2 : s < 0 ? -PI / 2 : 0;
          if (y > 0) boxV(A, x - 0.4, 0, z - 0.4, x + 0.4, y, z + 0.4, '#15131c', 0, 0, 0.2);
          if (chair) put(A, 'r_stage_chair', M(x, y, z, ry), 6, 2, { cell: 0.09 }); else { const cm = M(x, y, z, ry); boxV(A, -0.24, 0.42, -0.24, 0.24, 0.5, 0.24, '#000', 6, 1, 0.2, cm); boxV(A, -0.24, 0.5, 0.17, 0.24, 0.95, 0.24, '#000', 6, 1, 0.2, cm); for (const lx of [-0.2, 0.2]) for (const lz of [-0.2, 0.2]) boxV(A, lx - 0.02, 0, lz - 0.02, lx + 0.02, 0.42, lz + 0.02, '#222228', 0, 0, 0.5, cm); }
          if (has('p_head') && rand() < (q.aud ? 0.4 : 0)) spectator(A, x, y, z, ry, rand);
        }
        const pressCam = has('r_stage_camera');
        for (let i = 0; i < 5; i++) { const side = i % 2 ? 1 : -1, x = side * (1.75 + Math.floor(i / 2) * 0.6), z = zB + 0.2 + Math.floor(i / 2) * 0.45;   // press pit on both sides of the catwalk's end, out of the hero shot
          if (pressCam) put(P, 'r_stage_camera', M(x, 0, z, 0), 2, 2); else { boxV(P, x - 0.02, 0, z - 0.02, x + 0.02, 1.4, z + 0.02, '#222', 0, 0, 0.3); boxV(P, x - 0.12, 1.4, z - 0.1, x + 0.12, 1.58, z + 0.12, '#111', 0, 0, 0.6); } }
        st.press = Array.from({ length: 5 }, (_, i) => [-1.7 + i * 0.85, 1.5, zB + 0.6 + (i % 2) * 0.35]);
        for (const s of [-1, 1]) { if (has('r_stage_speaker')) put(P, 'r_stage_speaker', M(s * 4.2, 0, zA + 0.6, PI - s * 0.3), 1, 2); else boxV(P, s * 4.2 - 0.4, 0, zA + 0.3, s * 4.2 + 0.4, 1.9, zA + 0.9, '#121216', 0, 0, 0.3);
          for (const z of [zA + 1.2, zB - 0.2]) { if (has('r_stage_plant')) put(P, 'r_stage_plant', M(s * 1.55, 0, z, s), 1, 2); } }
        st.cam0 = { eye: [3.8, 2.6, zB + 3.2], tgt: [0, 1.5, -1] };
      } else if (name === 'dress' || name === 'home') {
        // the studio: a soft cyclorama
        cyclo(P, name === 'home' ? 6.5 : 5, 10);
        const pf = mdata('r_stage_floor'); let top = 0.12, s = name === 'home' ? 1.45 : 1;
        if (pf) { put(R, 'r_stage_floor', M(0, 0, 0, 0, s), 9, 0); top = pf.hi[1] * s; }
        else { cylV(R, 0, 0, 1.5 * s, 1.45 * s, 0, 0.12, 48, '#f6f2f8', 9, 1, 0.8); cylV(G, 0, 0, 1.505 * s, 1.505 * s, 0.035, 0.05, 48, '#ffffff', 0, 4, 0, false); }
        st.floorY = top; st.refl = { y: top, k: 0.28 };
        if (name === 'dress') {
          if (has('r_stage_mirror')) put(P, 'r_stage_mirror', M(-2.0, 0, -1.2, 0.55 + PI), 7, 3); else { boxV(P, -2.5, 0, -1.6, -1.6, 2.1, -1.5, '#f0e6f6', 7, 1, 0.9, chain(T(-2.05, 0, -1.55), RY(0.55), T(2.05, 0, 1.55))); }
          if (has('r_stage_rack')) put(P, 'r_stage_rack', M(2.1, 0, -1.3, -0.45 + PI), 4, 2); else { boxV(P, 1.5, 1.7, -1.5, 2.7, 1.74, -1.46, '#c4c7cf', 4, 1, 0.9); for (const x of [1.52, 2.68]) boxV(P, x - 0.02, 0, -1.5, x + 0.02, 1.74, -1.46, '#c4c7cf', 4, 1, 0.9); }
          if (has('r_stage_plant')) put(P, 'r_stage_plant', M(2.7, 0, 0.3, 0.8), 1, 2);
        } else {
          for (const sx of [-1, 1]) { if (has('r_stage_plant')) put(P, 'r_stage_plant', M(sx * 2.6, 0, -1.6, sx), 1, 2); if (has('r_stage_spot')) put(P, 'r_stage_spot', chain(T(sx * 2.2, 0, 1.2), RY(sx * 0.6 + PI), RX(-0.5)), 2, 2); }
          st.screen = { x0: -2.4, x1: 2.4, y0: 1.6, y1: 3.4, z: -3.2 };
        }
      } else if (name === 'podium') {
        boxV(P, -16, -0.05, -14, 16, 0, 16, '#0b0b10', 0, 0, 0.35);
        boxV(R, -4, 0, -2, 4, 0.08, 2, '#101018', 1, 1, 0.9); st.floorY = 0.08; st.refl = { y: 0.08, k: 0.4 };
        boxV(P, -9, 0, -3.2, 9, 9, -3, '#0a0910', 8, 1, 0.05);
        st.screen = { x0: -3.4, x1: 3.4, y0: 2.0, y1: 4.8, z: -2.9 };
        st.pods = [];
        [[0, 3, 1.0], [-1.5, 4, 0.66], [1.5, 5, 0.42]].forEach(([x, mi, hh], i) => {
          const n = 'r_stage_podium' + (i + 1), d = mdata(n);
          if (d) { put(R, n, M(x, 0.08, 0, PI), mi, 7); st.pods.push({ x, z: (d.lo[2] + d.hi[2]) / 2 * 0, y: 0.08 + d.hi[1] }); }
          else { boxV(R, x - 0.65, 0.08, -0.55, x + 0.65, 0.08 + hh, 0.55, '#ffffff', mi, 1, 0.8); boxV(G, x - 0.66, 0.08 + hh - 0.04, -0.56, x + 0.66, 0.08 + hh - 0.01, 0.56, '#ffffff', 0, 4, 0); st.pods.push({ x, z: 0, y: 0.08 + hh }); }
        });
        for (const s of [-1, 1]) { if (has('r_stage_speaker')) put(P, 'r_stage_speaker', M(s * 3.6, 0.08, -1.6, PI - s * 0.3), 1, 2); if (has('r_stage_plant')) put(P, 'r_stage_plant', M(s * 3.0, 0.08, 0.8, s), 1, 2); }
      }
      st.mainR = add(R, { refl: true });
      add(P, {}); add(G, {}); st.aud = add(A, { aud: true });
      st.floorAt = (x, z) => st.floorY;
      if (has('r_stage_spot')) { const pc = piece(null); put(pc, 'r_stage_spot', T(0, -0.3, 0), 2, 2); st.canMesh = upload(pc); }
      return st;
    }
    function cyclo(pc, R0, H) {
      // floor disc + curved wall behind (a quarter-pipe), coloured by stage entry 10
      const N = 40, a0 = -PI * 0.95, a1 = PI * 0.05 - PI * 0.0, cz = 0;
      for (let i = 0; i < N; i++) {
        const u0 = mix(-PI, 0, i / N), u1 = mix(-PI, 0, (i + 1) / N);
        const p = (u, r, y) => [cos(u) * r, y, cz + sin(u) * r];
        // floor wedge
        for (const [A, B2, C2] of [[[0, 0, 0], p(u1, R0, 0), p(u0, R0, 0)]]) for (const v of [A, B2, C2]) { pc.v.push(v[0], v[1] - 0.001, v[2], 0, 1.02, 0, 1, 1, 1); pc.x.push(10 * 8 + 1, 0.95); }
        for (let j = 0; j < 6; j++) {
          const b0 = j / 6 * PI / 2, b1 = (j + 1) / 6 * PI / 2, rc = 1.2;
          const q = (u, b) => { const r = R0 + sin(b) * rc, y = (1 - cos(b)) * rc; return p(u, r, y); };
          const nq = (u, b) => [-cos(u) * sin(b), cos(b), -sin(u) * sin(b)];
          const quad = [[u0, b0], [u1, b0], [u1, b1], [u0, b0], [u1, b1], [u0, b1]];
          for (const [u, b] of quad) { const v = q(u, b), n = nq(u, b), sh = 0.95 - b * 0.06; pc.v.push(v[0], v[1], v[2], n[0] * 1.02, n[1] * 1.02, n[2] * 1.02, sh, sh, sh); pc.x.push(10 * 8 + 1, sh); }
        }
        const wq = [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]];
        for (const [u, k] of wq) { const r = R0 + 1.2, y = 1.2 + k * (H - 1.2), v = p(u, r, y), n = [-cos(u), 0, -sin(u)], sh = 0.88 - k * 0.25; pc.v.push(v[0], v[1], v[2], n[0] * 1.02, 0, n[2] * 1.02, sh, sh, sh); pc.x.push(10 * 8 + 1, sh); }
      }
      for (const [x0, z0, x1, z1] of [[-R0 - 1.2, 0, R0 + 1.2, 9]]) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]]) { pc.v.push(x, -0.001, z, 0, 1.02, 0, 0.95, 0.95, 0.95); pc.x.push(10 * 8 + 1, 0.95); }
      pc.mats.add(10); void a0; void a1;
    }
    /** a seated spectator from people-pack parts, baked in fixed colours */
    function spectator(pc, x, y, z, ry, rand) {
      const SK = ['#f9d1b0', '#eebd95', '#c68654', '#8a5230', '#e0a77a', '#6b3c22'], CL = ['#e11d48', '#2b4cdb', '#14b8a6', '#ffe14d', '#ff6ec7', '#ffffff', '#141417', '#7b2cff', '#ff7a00', '#6b7280'];
      const pick = a => a[(rand() * a.length) | 0], sk = pick(SK), shirt = pick(CL), pants = pick(['#1b2a6b', '#141417', '#3b5b92', '#6b7280', '#c3b091']), hair = pick(['#1d140f', '#3e2618', '#6b4226', '#d9a35b', '#c0392b', '#ff6ec7']);
      const seat = 0.46, base = chain(T(x, y, z), RY(ry)), drop = HIP - seat, C = { cell: 0.085 }, lean = rand() * 0.2 - 0.1;
      const body = chain(base, T(0, -drop, 0.02));
      put(pc, 'p_shirt' + pick([0, 1, 2, 3, 6]), chain(body, T(0, 1.0, 0), RX(lean * 0.4), T(0, -1.0, 0)), 0, 0, Object.assign({ fixed: { t: shirt, u: shade(shirt, -0.3) } }, C));
      put(pc, 'p_hips', body, 0, 0, Object.assign({ fixed: { t: pants } }, C));
      const head = chain(body, T(0, NECK, 0), RY(lean * 2 + (rand() - 0.5) * 0.6), T(0, HEAD - NECK, 0));
      put(pc, 'p_head', head, 0, 0, Object.assign({ fixed: { t: sk } }, C)); put(pc, 'p_hair' + pick([0, 2, 3, 5, 6, 8, 9, 10, 15]), head, 0, 0, { fixed: { t: hair }, cell: 0.12 });
      for (const s of [-1, 1]) {
        const m = s < 0 ? '~' : '', th = chain(body, T(s * LEGX, HIP, 0), RX(PI / 2 - 0.05)), sh = chain(th, T(0, -KNEE, -0.012), RX(-PI / 2 + 0.05), T(0, 0, 0.012));
        put(pc, 'p_leg' + m, th, 0, 0, Object.assign({ fixed: { t: pants } }, C)); void sh;
        const up = chain(body, T(s * ARMX, SHOULDER, 0), RX(0.35), RZ(s * 0.08)), fo = chain(up, T(0, -ELBOW, 0.012), RX(1.1), T(0, 0, -0.012));
        put(pc, 'p_arm1' + m, up, 0, 0, Object.assign({ fixed: { t: shirt } }, C)); put(pc, 'p_fore0' + m, fo, 0, 0, Object.assign({ fixed: { t: sk, u: sk } }, C));
      }
    }

    /* ---------- theme ---------- */
    V.setTheme = id => {
      const RWC = window.RWC, th = (RWC && RWC.THEME[id]) || (RWC && RWC.THEMES[0]) || { id: 'y2k', n: 'Runway Rush', e: '✨', colors: ['#ff6ec7', '#8fd3ff'], light: '#ff6ec7' };
      W.theme = th; W.themeId = th.id;
      const pal = th.rainbow ? ['#ff3d9a', '#ffd23d', '#3dd6ff', '#7b2cff', '#39ff14'] : (th.colors || ['#ff6ec7']);
      W.pal = pal; W.light = th.light || pal[0]; W.accent = pal.find(c => luma(c) > 0.25 && luma(c) < 0.85) || pal[0];
      const avg = pal.reduce((s, c) => s + luma(c), 0) / pal.length;
      W.dark = !(avg > 0.66 && !['black', 'goth', 'cyber', 'space', 'ninja', 'halloween', 'rock'].includes(th.id));
      stageTable(th); screenTex.key = '';
    };
    function screenTexture() {
      const th = W.theme || {}, key = (th.id || '') + '|' + W.sceneName;
      if (screenTex.key === key && screenTex.tex) return screenTex.tex;
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d');
      const g = x.createLinearGradient(0, 0, 1024, 512); W.pal.forEach((c, i) => g.addColorStop(i / max(1, W.pal.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(255,255,255,${0.04 + (i % 5) * 0.02})`; x.beginPath(); x.arc((i * 397) % 1024, (i * 211) % 512, 10 + (i * 37) % 60, 0, TAU); x.fill(); }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.shadowColor = W.light; x.shadowBlur = 30;
      x.font = 'bold 150px sans-serif'; x.fillText(th.e || '✨', 512, 190);
      x.font = 'bold 84px sans-serif'; x.fillText((th.n || 'Runway Rush').toUpperCase(), 512, 360);
      x.font = '600 34px sans-serif'; x.shadowBlur = 10; x.fillText(W.sceneName === 'podium' ? '★ WINNERS ★' : 'RUNWAY RUSH', 512, 445);
      if (screenTex.tex) gl.deleteTexture(screenTex.tex); screenTex.tex = texFrom(cv, true); screenTex.key = key; return screenTex.tex;
    }

    /* ---------- particles ---------- */
    const PMAX = 900, PS = new Float32Array(PMAX * 16); let pN = 0;
    const SPRB = new Float32Array(PMAX * 8);
    // per particle: 0-2 pos, 3-5 vel, 6 life, 7 max, 8 size, 9 glyph, 10 rot, 11 vrot, 12 colour, 13 motion, 14 seed, 15 additive
    function emit(x, y, z, vx, vy, vz, life, size, glyph, col, motion = 0, add = 0, rot = 0, vrot = 0) {
      if (pN >= PMAX) return; const i = pN++ * 16, c = hex(col);
      PS[i] = x; PS[i + 1] = y; PS[i + 2] = z; PS[i + 3] = vx; PS[i + 4] = vy; PS[i + 5] = vz; PS[i + 6] = 0; PS[i + 7] = life; PS[i + 8] = size; PS[i + 9] = glyph;
      PS[i + 10] = rot; PS[i + 11] = vrot; PS[i + 12] = ((c[0] * 255) | 0) * 65536 + ((c[1] * 255) | 0) * 256 + ((c[2] * 255) | 0); PS[i + 13] = motion; PS[i + 14] = Math.random() * 6.28; PS[i + 15] = add;
    }
    const R01 = Math.random, RS = () => Math.random() * 2 - 1;
    const RAIN = ['#ff3d6e', '#ffd23d', '#3dd6ff', '#7b2cff', '#39ff14', '#ff8a3d', '#ff6ec7', '#ffffff'];
    function fxEmit(F, fx, dt) {
      const rate = { sparkle: 16, hearts: 5, stars: 5, petals: 8, bubbles: 6, snow: 12, confetti: 20, notes: 4, aura: 5, butterflies: 2, flames: 22, bats: 2.5, lightning: 1.2, rainbow: 30, spotlight: 10, crowns: 3 }[fx];
      if (!rate) return; F.fxAcc += rate * dt * q.part; const h = F.base.h || 1, cx = F.root[0], cz = F.root[2], fy = F.base.y;
      while (F.fxAcc >= 1) {
        F.fxAcc -= 1; const a = R01() * TAU, r = 0.25 + R01() * 0.3;
        switch (fx) {
          case 'sparkle': case 'spotlight': emit(cx + cos(a) * r * 0.9, fy + R01() * 1.9 * h, cz + sin(a) * r * 0.9, 0, 0.05, 0, 0.7 + R01() * 0.5, 0.07 + R01() * 0.06, GLYPH.spark, fx === 'spotlight' ? '#ffd76a' : R01() < 0.5 ? '#ffffff' : '#fff1b8', 1, 1, R01() * 3); break;
          case 'hearts': emit(cx + cos(a) * r, fy + 0.6 + R01() * 1.2, cz + sin(a) * r, RS() * 0.05, 0.35, RS() * 0.05, 2.2, 0.12, GLYPH.heart, '#ffffff', 2, 0, RS() * 0.3); break;
          case 'stars': emit(cx, fy + 0.4 + R01() * 1.4, cz, 0, 0.05, 0, 2.6, 0.11, GLYPH.star, '#ffffff', 3, 0, 0, RS() * 2); break;
          case 'petals': emit(cx + RS() * 1.2, fy + 2.6, cz + RS() * 1.2, RS() * 0.2, -0.45, RS() * 0.2, 4, 0.08, GLYPH.petal, '#ffffff', 4, 0, R01() * 6, RS() * 3); break;
          case 'bubbles': emit(cx + cos(a) * r, fy + 0.2 + R01() * 0.8, cz + sin(a) * r, 0, 0.3, 0, 3, 0.08 + R01() * 0.1, GLYPH.bubble, '#ffffff', 2); break;
          case 'snow': emit(cx + RS() * 1.4, fy + 2.7, cz + RS() * 1.4, RS() * 0.1, -0.35, RS() * 0.1, 5, 0.05 + R01() * 0.04, GLYPH.snow, '#ffffff', 4, 0, R01() * 6, RS()); break;
          case 'confetti': emit(cx + RS() * 1.2, fy + 2.8, cz + RS() * 1.2, RS() * 0.3, -0.7, RS() * 0.3, 3.5, 0.06, GLYPH.rect, RAIN[(R01() * 8) | 0], 4, 0, R01() * 6, RS() * 8); break;
          case 'notes': emit(cx + RS() * 0.2, fy + 1.75 * h, cz + RS() * 0.2, RS() * 0.25, 0.35, RS() * 0.25, 2.4, 0.11, R01() < 0.5 ? GLYPH.note : GLYPH.note2, RAIN[(R01() * 7) | 0], 2, 0, RS() * 0.3); break;
          case 'aura': emit(cx, fy + 0.3 + R01() * 1.4 * h, cz, 0, 0.12, 0, 1.6, 0.9 + R01() * 0.5, GLYPH.glow, W.light, 5, 1); break;
          case 'butterflies': emit(cx, fy + 0.6 + R01() * 1.2, cz, 0, 0, 0, 5, 0.13, GLYPH.fly0, '#ffffff', 6, 0); break;
          case 'flames': emit(cx + cos(a) * 0.45, fy + 0.02, cz + sin(a) * 0.45, 0, 0.9 + R01() * 0.6, 0, 0.7, 0.2, GLYPH.flame, '#ffffff', 7, 1, RS() * 0.2); break;
          case 'bats': emit(cx, fy + 1.2 + R01() * 1.0, cz, 0, 0, 0, 5, 0.15, GLYPH.bat0, '#ffffff', 6, 0); break;
          case 'lightning': emit(cx + RS() * 0.6, fy + 1.4 + R01() * 0.8, cz + RS() * 0.4, 0, 0, 0, 0.28, 0.9, GLYPH.bolt, '#ffffff', 8, 1, RS() * 0.3); W.flashL = max(W.flashL, 0.9); break;
          case 'rainbow': emit(cx + RS() * 0.1, fy + 0.2 + R01() * 1.6 * h, cz + RS() * 0.1, 0, 0, 0, 1.6, 0.22, GLYPH.glow, hsl((now() / 1000 * 0.35 + R01() * 0.1) % 1, 1, 0.6), 9, 1); break;
          case 'crowns': emit(cx + RS() * 1.0, fy + 2.8, cz + RS() * 1.0, 0, -0.5, 0, 4, 0.13, GLYPH.crown, '#ffffff', 4, 0, RS() * 0.3, RS()); break;
        }
      }
    }
    const now = () => W.now;
    function stepParticles(dt) {
      let j = 0; const t = W.now / 1000;
      for (let i = 0; i < pN; i++) {
        const o = i * 16; PS[o + 6] += dt; if (PS[o + 6] >= PS[o + 7]) continue;
        const m = PS[o + 13], sd = PS[o + 14], age = PS[o + 6];
        if (m === 3) { const a = sd + age * 1.4, r = 0.55; PS[o] += (cos(a) * r - cos(a - 1.4 * dt) * r); PS[o + 2] += (sin(a) * r - sin(a - 1.4 * dt) * r); PS[o + 1] += 0.08 * dt; }
        else if (m === 4) { PS[o] += (PS[o + 3] + sin(t * 2 + sd) * 0.25) * dt; PS[o + 1] += PS[o + 4] * dt; PS[o + 2] += (PS[o + 5] + cos(t * 1.7 + sd) * 0.25) * dt; }
        else if (m === 6) { const a = sd + age * 0.9, r = 0.6 + 0.2 * sin(age * 1.3); PS[o] += -sin(a) * r * 0.9 * dt + sin(t * 3 + sd) * 0.1 * dt; PS[o + 2] += cos(a) * r * 0.9 * dt; PS[o + 1] += sin(t * 2.2 + sd) * 0.25 * dt; PS[o + 9] = (PS[o + 9] === GLYPH.fly0 || PS[o + 9] === GLYPH.fly1) ? (((t * 9 + sd) | 0) % 2 ? GLYPH.fly0 : GLYPH.fly1) : (((t * 8 + sd) | 0) % 2 ? GLYPH.bat0 : GLYPH.bat1); }
        else { PS[o] += (PS[o + 3] + (m === 2 ? sin(t * 2.5 + sd) * 0.12 : 0)) * dt; PS[o + 1] += PS[o + 4] * dt; PS[o + 2] += PS[o + 5] * dt; }
        PS[o + 10] += PS[o + 11] * dt;
        if (j !== i) PS.copyWithin(j * 16, o, o + 16); j++;
      }
      pN = j;
    }

    /* ---------- camera ---------- */
    const slotFocus = { hat: 'face', hair: 'face', face: 'face', eyes: 'face', ears: 'face', top: 'chest', outer: 'chest', neck: 'chest', dress: 'dress', bottom: 'legs', shoes: 'feet', hands: 'hands', bag: 'hands', back: 'back', body: 'full' };
    const FOCUS = { full: [0.95, 3.4, 0], face: [1.68, 0.95, 0], chest: [1.28, 1.55, 0], dress: [1.05, 2.4, 0], legs: [0.6, 2.0, 0], feet: [0.22, 1.35, 0.25], hands: [0.95, 1.6, 0.35], back: [1.1, 2.6, PI] };
    V.camera = (mode, opt = {}) => { W.camMode = mode || 'orbit'; W.camOpt = opt; cam.cut = true; if (mode === 'orbit') { const f = FOCUS[opt.focus] || FOCUS.full; cam.orbit.wy = f[0]; cam.orbit.wd = f[1]; if (opt.yaw != null) cam.orbit.yaw = opt.yaw; } canvas.style.touchAction = mode === 'orbit' ? 'none' : ''; };
    V.focusSlot = slot => { const f = FOCUS[slotFocus[slot] || 'full'] || FOCUS.full; cam.orbit.wy = f[0]; cam.orbit.wd = f[1]; cam.orbit.wyaw = f[2]; cam.orbit.idle = 0; cam.orbit.wpitch = slot === 'shoes' ? 0.3 : slot === 'hat' ? -0.05 : 0.06; };
    // orbit input
    const ptrs = new Map(); let pinch0 = 0, dist0 = 0;
    const onDown = e => { if (W.camMode !== 'orbit') return; ptrs.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch (x) {} if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); dist0 = cam.orbit.wd; } cam.orbit.idle = 0; cam.orbit.wyaw = null; };
    const onMove = e => { if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) { cam.orbit.yaw -= dx * 0.009; cam.orbit.pitch = clamp(cam.orbit.pitch + dy * 0.005, -0.35, 0.75); cam.orbit.wpitch = null; }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0 > 0) cam.orbit.wd = clamp(dist0 * pinch0 / d, 0.7, 6); }
      cam.orbit.idle = 0; };
    const onUp = e => { ptrs.delete(e.pointerId); pinch0 = 0; };
    const onWheel = e => { if (W.camMode !== 'orbit') return; e.preventDefault(); cam.orbit.wd = clamp(cam.orbit.wd * Math.exp(e.deltaY * 0.0012), 0.7, 6); cam.orbit.idle = 0; };
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('wheel', onWheel, { passive: false });
    const fit = (fovY, asp) => asp < 1.2 ? max(fovY, 2 * Math.atan(Math.tan(fovY / 2) * 0.95 / max(asp, 0.42))) : fovY;   // portrait screens: keep the width
    function updateCamera(dt) {
      const mode = W.camMode, o = cam.orbit, sc = W.scene || {}, figs = [...W.figs.values()].filter(F => !F.hidden && F.base), t = W.now / 1000;
      let eye, tgt, fov = 0.62;
      const centre = () => { if (!figs.length) return [0, sc.floorY || 0, 0]; let x = 0, z = 0, y = 0; for (const F of figs) { x += F.root[0]; z += F.root[2]; y += F.base.y; } return [x / figs.length, y / figs.length, z / figs.length]; };
      if (mode === 'free') { eye = W.camOpt.eye || [0, 1.6, 4]; tgt = W.camOpt.target || [0, 1, 0]; fov = W.camOpt.fov || 0.7; }
      else if (mode === 'orbit') {
        o.idle += dt; if (o.wyaw != null) { let d = o.wyaw - o.yaw; d = Math.atan2(sin(d), cos(d)); o.yaw += d * (1 - Math.exp(-dt * 4)); if (abs(d) < 0.01) o.wyaw = null; }
        if (o.wpitch != null) o.pitch = mix(o.pitch, o.wpitch, 1 - Math.exp(-dt * 4));
        if (o.idle > 7 && !ptrs.size) o.yaw += dt * 0.12 * sstep(7, 9, o.idle);
        o.y = mix(o.y, o.wy, 1 - Math.exp(-dt * 5)); o.dist = mix(o.dist, o.wd, 1 - Math.exp(-dt * 5));
        const c = centre(), n = figs.length, spread = n > 1 ? 0.5 + n * 0.35 : 0, h = (figs[0] && figs[0].base.h) || 1;
        tgt = [c[0], c[1] + o.y * h, c[2]]; const d = o.dist * h + spread;
        eye = [tgt[0] + sin(o.yaw) * cos(o.pitch) * d, tgt[1] + sin(o.pitch) * d, tgt[2] + cos(o.yaw) * cos(o.pitch) * d];
        fov = 0.6;
      } else if (mode === 'runway') {
        const P = W.leadPlan, lead = P && W.figs.get(P.ids[0]);
        if (P && lead && lead.plan === P) {
          const tt = (W.now - P.start) / 1000, s = planAt(P, tt), z = s.z + (s.face ? -1 : 1) * (s.v || 0) * 0.45, fy = sc.floorY || 0.6, h = lead.base.h || 1, duo = P.ids.length > 1, far = duo ? 0.8 : 0;
          if (s.ph === 'walk1' && s.k < 0.28) { eye = [1.6, fy + 2.0, z + 6.2 + far]; tgt = [0, fy + 1.0 * h, z - 0.8]; fov = 0.6; }
          else if (s.ph === 'walk1') { const sw = sin(tt * 0.35) * 0.9; eye = [sw + 0.3, fy + 1.45, z + 4.8 + far]; tgt = [0, fy + 0.92 * h, z]; fov = 0.56; }
          else if (s.ph === 'pose') { const a = 0.45 - s.k * 0.7, r = 3.7 + far; eye = [sin(a) * r, fy + 0.7, z + cos(a) * r]; tgt = [0, fy + 0.98 * h, z]; fov = 0.56; }
          else if (s.ph === 'turn') { eye = [3.0, fy + 1.4, z + 3.2 + far]; tgt = [0, fy + 0.95 * h, z - 0.3]; fov = 0.58; }
          else { eye = [3.2, fy + 2.4, min(sc.zFront + 3.2, z + 5.2)]; tgt = [0, fy + 0.95, z - 1]; fov = 0.6; }
        } else { const a = t * 0.06; eye = [3.6 + sin(a) * 1.2, 2.9, (sc.zFront || 5) + 3.2]; tgt = [0, 1.3, -1.5]; fov = 0.68; }
      } else if (mode === 'podium') { const a = sin(t * 0.15) * 0.25; eye = [sin(a) * 7.2, 2.1, cos(a) * 7.2]; tgt = [0, 1.75, 0]; fov = 0.6; }
      else { const c = centre(), a = sin(t * 0.12) * 0.35; eye = [c[0] + sin(a) * 4.8, 1.55, c[2] + cos(a) * 4.8]; tgt = [c[0], 1.05, c[2]]; fov = 0.6; }
      if (W.camOpt && W.camOpt.fov && mode !== 'free') fov = W.camOpt.fov;
      if (!cam.want) cam.cut = true;
      if (![...eye, ...tgt, fov].every(Number.isFinite)) return;
      cam.want = { eye, tgt, fov };
      const k = cam.cut ? 1 : 1 - Math.exp(-dt * (mode === 'orbit' ? 9 : 3));
      if (!cam.eye.every(Number.isFinite) || !cam.tgt.every(Number.isFinite)) { cam.eye = eye; cam.tgt = tgt; }
      cam.eye = lerp3(cam.eye, eye, k); cam.tgt = lerp3(cam.tgt, tgt, k); cam.fov = mix(cam.fov, fov, k); cam.cut = false;
    }

    /* ---------- drawing ---------- */
    const REFL = I4(), MIRROR = I4();
    let curProg = null;
    function use(p) { if (curProg !== p) { gl.useProgram(p.p); curProg = p; for (let i = 0; i < 4; i++) { if (i < p.n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); } } return p; }
    function drawMesh(m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.x); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 8, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
      gl.drawArrays(gl.TRIANGLES, 0, m.n); stats.draws++; stats.tris += m.n / 3;
    }
    let LIGHT = null;
    function lights() {
      const dark = W.dark, sc = W.sceneName, Lc = hex(W.light), th = W.theme || {};
      const studio = sc === 'dress' || sc === 'home';
      const keyC = studio ? [0.78, 0.74, 0.68] : dark ? [0.3, 0.29, 0.32] : [0.6, 0.58, 0.56];
      return {
        sun: unit([0.45, 0.75, 0.55]), sunC: keyC, amb: studio ? [0.3, 0.29, 0.31] : dark ? [0.1, 0.095, 0.12] : [0.26, 0.26, 0.28],
        hs: studio ? [1.05, 1.02, 1.08] : [0.9 + Lc[0] * 0.25, 0.9 + Lc[1] * 0.25, 0.95 + Lc[2] * 0.25], hg: studio ? [0.7, 0.62, 0.62] : [0.35 + Lc[0] * 0.3, 0.3 + Lc[1] * 0.3, 0.35 + Lc[2] * 0.3],
        rimD: unit([-0.4, 0.5, -0.8]), rimC: (studio ? [0.35, 0.36, 0.45] : [Lc[0] * 0.8 + 0.15, Lc[1] * 0.8 + 0.15, Lc[2] * 0.8 + 0.15]),
        envHi: studio ? [0.55, 0.53, 0.58] : dark ? [0.06 + Lc[0] * 0.14, 0.06 + Lc[1] * 0.14, 0.07 + Lc[2] * 0.14] : [0.5, 0.5, 0.55], envLo: studio ? [0.2, 0.18, 0.19] : dark ? [0.01, 0.01, 0.015] : [0.2, 0.19, 0.21], envK: studio ? 1.6 : dark ? 2.2 : 1.4,
        fog: sc === 'runway' ? [9, 30] : [12, 40], fc: dark && !studio ? [0.05 + Lc[0] * 0.05, 0.04 + Lc[1] * 0.04, 0.07 + Lc[2] * 0.05] : studio ? shade(W.pal[0], 0.82) : shade(W.pal[0], 0.7),
        exp: studio ? 1.0 : dark ? 1.1 : 1.0, vig: studio ? 0.35 : 0.55, th,
      };
    }
    function spots() {
      // three coloured spots: follow the walkers (runway), sit on the podiums, or one soft key in the studio
      const sc = W.sceneName, out = [], figs = W.order.map(id => W.figs.get(id)).filter(F => F && !F.hidden && F.base), Lc = hex(W.light), c2 = hex(W.pal[1 % W.pal.length]);
      const S2 = (pos, tg, col, deg0, deg1) => { const d = unit(sub(tg, pos)); out.push({ pos, dir: d, col, c0: cos(deg0), c1: cos(deg1), tgt: tg }); };
      if (sc === 'runway') {
        const sc2 = W.scene, P = W.leadPlan, lead = P && W.figs.get(P.ids[0]), B = P && P.ids.length > 1 && W.figs.get(P.ids[1]);
        const tA = lead && !lead.hidden && lead.root ? [lead.root[0], sc2.floorY + 0.9, lead.root[2]] : [0, sc2.floorY, sc2.zFront - 1], tB = B && !B.hidden && B.root ? [B.root[0], sc2.floorY + 0.9, B.root[2]] : tA;
        S2(sc2.cans[2], tA, [1.5, 1.42, 1.3], 0.2, 0.13); S2(sc2.cans[0], tA, Lc.map(v => v * 1.6 + 0.2), 0.19, 0.12); S2(sc2.cans[1], tB, c2.map(v => v * 1.6 + 0.2), 0.19, 0.12);
      } else if (sc === 'podium') { const pods = W.scene.pods; [[1.7, 1.6, 1.4], Lc.map(v => v * 1.5 + 0.2), c2.map(v => v * 1.5 + 0.2)].forEach((c, i) => { const p = pods[i]; S2([p.x * 0.6, 6, 2.8], [p.x, p.y, p.z], c, 0.18, 0.11); }); }
      else if (sc === 'home') { const p = (i, d) => figs[i] && figs[i].root ? [figs[i].root[0], 1, figs[i].root[2]] : d; S2([0, 5.5, 3.2], p(0, [0, 1, 0]), [0.7, 0.68, 0.64], 0.26, 0.16); S2([-3.5, 5, 2.5], p(1, [-1.1, 1, -0.3]), Lc.map(v => v * 0.8 + 0.1), 0.2, 0.12); S2([3.5, 5, 2.5], p(2, [1.1, 1, -0.3]), c2.map(v => v * 0.8 + 0.1), 0.2, 0.12); }
      else { S2([0.6, 4.6, 2.6], [0, 1, 0], [0.5, 0.48, 0.45], 0.5, 0.3); S2([-3, 3, -1], [0, 1.2, 0], Lc.map(v => v * 0.35), 0.4, 0.25); out.push({ pos: [0, 0, 0], dir: [0, -1, 0], col: [0, 0, 0], c0: 1, c1: 1 }); }
      while (out.length < 3) out.push({ pos: [0, 0, 0], dir: [0, -1, 0], col: [0, 0, 0], c0: 1, c1: 1 });
      return out;
    }
    let SPOTS = [];
    function sceneUniforms(p, camPos, vp, pass) {
      const L = LIGHT;
      gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform3fv(p.u('uCam'), camPos);
      gl.uniform3fv(p.u('uSun'), L.sun); gl.uniform3fv(p.u('uSunC'), L.sunC); gl.uniform3fv(p.u('uAmb'), L.amb); gl.uniform3fv(p.u('uHS'), L.hs); gl.uniform3fv(p.u('uHG'), L.hg);
      gl.uniform3fv(p.u('uRimD'), L.rimD); gl.uniform3fv(p.u('uRimC'), L.rimC);
      const sp = new Float32Array(12), sd = new Float32Array(12), scl3 = new Float32Array(9);
      SPOTS.forEach((s, i) => { sp.set([s.pos[0], s.pos[1], s.pos[2], s.c0], i * 4); sd.set([s.dir[0], s.dir[1], s.dir[2], s.c1], i * 4); scl3.set(s.col, i * 3); });
      gl.uniform4fv(p.u('uSP'), sp); gl.uniform4fv(p.u('uSD'), sd); gl.uniform3fv(p.u('uSC'), scl3);
      gl.uniform2f(p.u('uFog'), L.fog[0], L.fog[1]); gl.uniform3fv(p.u('uFC'), L.fc); gl.uniform1f(p.u('uE'), 0); gl.uniform3fv(p.u('uT'), [1, 1, 1]); gl.uniform1f(p.u('uA'), 1);
      gl.uniform1f(p.u('uPass'), pass || 0); gl.uniform1f(p.u('uTime'), (W.now / 1000) % 1000); gl.uniform3fv(p.u('uEnvHi'), L.envHi); gl.uniform3fv(p.u('uEnvLo'), L.envLo); gl.uniform1f(p.u('uEnvK'), L.envK);
      gl.uniform1f(p.u('uExp'), L.exp); gl.uniform2f(p.u('uRes'), RW, RH); gl.uniform1f(p.u('uVig'), L.vig); gl.uniform1f(p.u('uFlashL'), W.flashL * 1.6 + W.flash * 2.5);
      gl.uniform1f(p.u('uFlip'), 1); gl.uniform1f(p.u('uShell'), 0); gl.uniform1f(p.u('uBlink'), 0); gl.uniform1f(p.u('uFootCut'), -9);
      gl.uniformMatrix4fv(p.u('uRefl'), false, REFL); gl.uniform4fv(p.u('uFloor'), [0, 0, 0, 0]); gl.uniform3fv(p.u('uTan'), [0, 1, 0]);
    }
    function setMats(p, T3) { gl.uniform4fv(p.u('uMA'), T3.A); gl.uniform4fv(p.u('uMB'), T3.B); gl.uniform4fv(p.u('uMF'), T3.F); }
    const FIGMAT = { A: new Float32Array(NM * 4), B: new Float32Array(NM * 4), F: new Float32Array(NM * 4) };
    function drawFigure(p, F, mode) {
      // mode: 0 opaque, 1 sheer, 2 neon shells, 3 reflection
      const L = F.look; if (!L) return;
      matTable(F.o, L, FIGMAT);
      const fin = i => FIGMAT.F[i * 4], alpha = i => FIGMAT.F[i * 4 + 3];
      setMats(p, FIGMAT); gl.uniform1f(p.u('uBlink'), F.blink || 0);
      gl.uniform4fv(p.u('uFloor'), [F.base.y, 0, 1, 0]);
      const sh = F.o.slots && F.o.slots.shoes; gl.uniform1f(p.u('uFootCut'), sh && sh.i && sh.i !== 'sandals' ? 0.075 : -9);
      for (const n of PIECES) {
        const m = L.meshes[n]; if (!m) continue;
        if (mode === 1 && !m.mats.some(i => alpha(i) < 0.99)) continue;
        if (mode === 2 && !m.mats.some(i => fin(i) === FID.neon)) continue;
        if (mode === 3 && n === 'hair' && false) continue;
        const M = F.M[n]; if (!M) continue;
        gl.uniformMatrix4fv(p.u('uM'), false, M); gl.uniformMatrix4fv(p.u('uRest'), false, m.rest || L.rest[n]); gl.uniform3fv(p.u('uTan'), unit([M[4], M[5], M[6]]));
        drawMesh(m);
      }
      gl.uniform1f(p.u('uFootCut'), -9);
    }
    function figureNeedsPass(F, kind) { const L = F.look; if (!L) return false; matTable(F.o, L, FIGMAT); for (let i = 0; i < NM; i++) { if (kind === 1 && FIGMAT.F[i * 4 + 3] < 0.99) return true; if (kind === 2 && FIGMAT.F[i * 4] === FID.neon) return true; } return false; }
    function inView(F, vp) { const c = F.root; if (!c) return false; const p = [c[0], c[1] + 1, c[2]]; const x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12], y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13], w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15]; if (w < -1.5) return false; const r = 1.3; return abs(x) < w + r * 2 && abs(y) < w + r * 2; }
    // dynamic decals
    const DEC = { sh: [], ring: [], glow: [] };
    function quadXZ(arr, x, y, z, rx, rz, ang = 0) { const c = cos(ang), s = sin(ang), P = (u, v) => [x + (u * rx) * c - (v * rz) * s, y, z + (u * rx) * s + (v * rz) * c]; const q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]; for (const [u, v, a, b] of q) { const p = P(u, v); arr.push(p[0], p[1], p[2], a, b); } }
    function drawDecals(list, mode, col, vp, blendAdd) {
      if (!list.length) return; const p = use(progs.dec);
      gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform1f(p.u('uMode'), mode); gl.uniform4fv(p.u('uCol'), col); gl.uniform1f(p.u('uTime'), (W.now / 1000) % 1000);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.dyn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      gl.enable(gl.BLEND); if (blendAdd) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, list.length / 5); stats.draws++; gl.depthMask(true); gl.disable(gl.BLEND);
    }
    function drawScreen(vp) {
      const s = W.scene && W.scene.screen; if (!s) return; const p = use(progs.dec), tex = screenTexture();
      gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform1f(p.u('uMode'), 2); const k = W.dark ? 1.0 : 0.9; gl.uniform4fv(p.u('uCol'), [k, k, k, 1]); gl.uniform1f(p.u('uTime'), (W.now / 1000) % 1000);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u('uTex'), 0);
      const a = [s.x0, s.y0, s.z, 0, 0, s.x1, s.y0, s.z, 1, 0, s.x1, s.y1, s.z, 1, 1, s.x0, s.y0, s.z, 0, 0, s.x1, s.y1, s.z, 1, 1, s.x0, s.y1, s.z, 0, 1];
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.dyn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.drawArrays(gl.TRIANGLES, 0, 6); stats.draws++;
    }
    function drawCones(vp, camPos) {
      if (!q.cones || capture) return; const sc = W.sceneName; if (sc === 'dress') return;
      const p = use(progs.cone); gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform3fv(p.u('uCam'), camPos); gl.uniform1f(p.u('uTime'), (W.now / 1000) % 1000);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.cone); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      const floorY = (W.scene && W.scene.floorY) || 0;
      const list = SPOTS.filter(s => s.col[0] + s.col[1] + s.col[2] > 0.1).map(s => ({ s, extra: false }));
      for (const F of W.figs.values()) if (!F.hidden && F.fx === 'spotlight' && F.root) list.push({ s: { pos: [F.root[0], F.base.y + 5.5, F.root[2] + 0.5], col: [1.6, 1.2, 0.35], tgt: [F.root[0], F.base.y, F.root[2]] }, extra: true });
      for (const { s, extra } of list) {
        const A = s.pos, tg = s.tgt || add(A, scl(s.dir, 5)); const dir = unit(sub(tg, A)); const tt = (floorY - A[1]) / (dir[1] || -1), Bp = add(A, scl(dir, max(1, tt))), L2 = len(sub(Bp, A)), r = L2 * Math.tan(Math.acos(clamp(s.c0 || cos(0.15), -1, 1))) * (extra ? 0.5 : 0.9) + (extra ? 0.35 : 0);
        const y = scl(dir, -L2), x = unit(cross(dir, [0, 0, 1]), [1, 0, 0]), z = cross(x, dir);
        const M = new Float32Array([x[0] * r, x[1] * r, x[2] * r, 0, y[0], y[1], y[2], 0, z[0] * r, z[1] * r, z[2] * r, 0, A[0], A[1], A[2], 1]);
        const k = W.dark ? 0.06 : 0.025; gl.uniformMatrix4fv(p.u('uM'), false, M); gl.uniform3fv(p.u('uCol'), [s.col[0] * k, s.col[1] * k, s.col[2] * k]);
        gl.drawArrays(gl.TRIANGLES, 0, bufs.coneN); stats.draws++;
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    function drawSprites(vp) {
      if (!pN || capture) return; const p = use(progs.spr);
      gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform1f(p.u('uPS'), RH * cam.proj[5] * 0.5); gl.uniform1f(p.u('uMaxPS'), maxPS);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas.tex); gl.uniform1i(p.u('uTex'), 0);
      gl.enable(gl.BLEND); gl.depthMask(false);
      for (const addPass of [0, 1]) {
        let n = 0;
        for (let i = 0; i < pN; i++) {
          const o = i * 16; if ((PS[o + 15] > 0.5 ? 1 : 0) !== addPass) continue;
          const age = PS[o + 6], life = PS[o + 7], k = age / life, fade = min(1, age * 6) * (1 - sstep(0.7, 1, k)), m = PS[o + 13];
          let size = PS[o + 8]; if (m === 1) size *= sin(k * PI) * (0.7 + 0.3 * sin(age * 20 + PS[o + 14])); if (m === 8) size *= 1 + k;
          const b = n * 8; SPRB[b] = PS[o]; SPRB[b + 1] = PS[o + 1]; SPRB[b + 2] = PS[o + 2]; SPRB[b + 3] = size; SPRB[b + 4] = PS[o + 9]; SPRB[b + 5] = fade * (m === 5 ? 0.35 : 1); SPRB[b + 6] = PS[o + 10]; SPRB[b + 7] = PS[o + 12]; n++;
        }
        if (!n) continue;
        gl.blendFunc(gl.ONE, addPass ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.spr); gl.bufferData(gl.ARRAY_BUFFER, SPRB.subarray(0, n * 8), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
        gl.drawArrays(gl.POINTS, 0, n); stats.draws++;
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    function drawBg(mode) {
      const p = use(progs.bg), L = LIGHT, Lc = hex(W.light), studio = W.sceneName === 'dress' || W.sceneName === 'home';
      if (mode === 0) {
        const top = studio ? shade(W.pal[0], 0.86) : W.dark ? [0.03 + Lc[0] * 0.05, 0.03 + Lc[1] * 0.04, 0.05 + Lc[2] * 0.06] : shade(W.pal[0], 0.7), bot = studio ? shade(W.pal[0], 0.7) : W.dark ? [0.01, 0.01, 0.015] : shade(W.pal[1 % W.pal.length], 0.6);
        gl.uniform3fv(p.u('uTop'), top); gl.uniform3fv(p.u('uBot'), bot); gl.uniform3fv(p.u('uGlow'), studio ? [0.05, 0.05, 0.05] : Lc.map(v => v * (W.dark ? 0.16 : 0.08)));
      }
      gl.uniform1f(p.u('uMode'), mode); gl.uniform1f(p.u('uFlash'), W.flash); gl.uniform2f(p.u('uRes'), RW, RH); gl.uniform1f(p.u('uTime'), (W.now / 1000) % 100);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      if (mode === 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); }
      else { gl.depthMask(false); }
      gl.drawArrays(gl.TRIANGLES, 0, 3); stats.draws++;
      gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); void L;
    }

    /** one frame into the current framebuffer (w x h) */
    function render(w, h, transparent) {
      stats.draws = 0; stats.tris = 0; curProg = null;
      gl.viewport(0, 0, w, h); RW = w; RH = h;
      LIGHT = lights(); SPOTS = spots();
      const asp = w / h, fov = fit(cam.fov, asp);
      cam.proj = persp(fov, asp, 0.1, 80); cam.view = lookAt(cam.eye, cam.tgt); cam.vp = mul(cam.proj, cam.view);
      const vp = cam.vp, camPos = cam.eye, sc = W.scene, all = W.order.map(id => W.figs.get(id)).filter(F => F && !F.hidden && F.look), figs = all.filter(F => inView(F, vp));
      stats.figs = figs.length; stats.culled = all.length - figs.length;
      const fc = LIGHT.fc; gl.clearColor(fc[0], fc[1], fc[2], transparent ? 0 : 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      if (!transparent) drawBg(0);
      const p = use(progs.main);
      sceneUniforms(p, camPos, vp, 0);
      // 1. reflections of the figures in the glossy floor
      const refl = sc && sc.refl && q.refl && !capture && camPos[1] > sc.refl.y;
      if (refl) {
        const y = sc.refl.y; MIRROR.set(chain(T(0, 2 * y, 0), S(1, -1, 1)));
        gl.uniformMatrix4fv(p.u('uRefl'), false, MIRROR); gl.uniform3fv(p.u('uCam'), [camPos[0], 2 * y - camPos[1], camPos[2]]); gl.uniform1f(p.u('uFlip'), -1);
        for (const F of figs) if (abs(F.base.y - y) < 0.05) drawFigure(p, F, 3);
        gl.uniformMatrix4fv(p.u('uRefl'), false, REFL); gl.uniform3fv(p.u('uCam'), camPos); gl.uniform1f(p.u('uFlip'), 1);
      }
      // 2. the stage
      if (sc) {
        setMats(p, STAGE_MAT); gl.uniformMatrix4fv(p.u('uRest'), false, I4()); gl.uniformMatrix4fv(p.u('uM'), false, I4()); gl.uniform4fv(p.u('uFloor'), [0, 0, 0, 0]);
        for (const s of sc.meshes) {
          if (s.aud && !q.aud) continue;
          if (s.refl && refl) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform4fv(p.u('uFloor'), [0, sc.refl.k, 0, 0]); }
          drawMesh(s.m);
          if (s.refl && refl) { gl.disable(gl.BLEND); gl.uniform4fv(p.u('uFloor'), [0, 0, 0, 0]); }
        }
        if (sc.canMesh && sc.cans) SPOTS.forEach((s, i) => { const A = sc.cans[i]; if (!A || sc.name !== 'runway') return; const d = s.dir, y = scl(d, -1), x = unit(cross(y, [0, 0, 1]), [1, 0, 0]), z = cross(x, y);
          // the can's beam points along its -z: build a frame whose -z is the light direction
          const zz = scl(d, -1), xx = unit(cross([0, 1, 0], zz), [1, 0, 0]), yy = cross(zz, xx); void x; void z;
          gl.uniformMatrix4fv(p.u('uM'), false, new Float32Array([...xx, 0, ...yy, 0, ...zz, 0, A[0], A[1], A[2], 1])); drawMesh(sc.canMesh); });
        drawScreen(vp); use(progs.main);
      }
      // 3. contact shadows + highlight rings
      DEC.sh.length = 0; DEC.ring.length = 0; DEC.glow.length = 0;
      for (const F of figs) {
        const y = F.base.y + 0.004, h = F.base.h || 1, air = F.ch.air || 0, k = 1 / (1 + air * 3);
        quadXZ(DEC.sh, F.root[0], y, F.root[2], 0.42 * h * (1 + air), 0.32 * h * (1 + air)); for (const f of F.feet) quadXZ(DEC.sh, f[0], y + 0.001, f[2], 0.13 * k + 0.02, 0.17 * k + 0.02, F.base.yaw);
        if (F.highlight) quadXZ(DEC.ring, F.root[0], y + 0.002, F.root[2], 0.75, 0.75);
      }
      if (sc && sc.name !== 'dress') for (const s of SPOTS) if (s.tgt && s.col[0] + s.col[1] + s.col[2] > 0.1) { const fy = sc.floorY || 0, d = s.dir, tt = (fy + 0.003 - s.pos[1]) / (d[1] || -1); if (tt > 0) { const P = add(s.pos, scl(d, tt)); quadXZ(DEC.glow, P[0], fy + 0.003, P[2], 0.9, 0.9); } }
      drawDecals(DEC.sh, 0, [0, 0, 0, W.dark ? 0.55 : 0.32], vp, false);
      drawDecals(DEC.ring, 1, [...hex(W.light).map(v => v * 1.4), 1], vp, true);
      if (!capture) drawDecals(DEC.glow, 3, [0.12, 0.11, 0.1, 1], vp, true);
      // 4. the figures
      use(progs.main);
      for (const F of figs) drawFigure(p, F, 0);
      // 5. sheer layers, neon glow shells
      const sheer = figs.filter(F => figureNeedsPass(F, 1));
      if (sheer.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(p.u('uPass'), 1); for (const F of sheer) drawFigure(p, F, 1); gl.uniform1f(p.u('uPass'), 0); gl.depthMask(true); gl.disable(gl.BLEND); }
      const neon = q.glow && !capture ? figs.filter(F => figureNeedsPass(F, 2)) : [];
      if (neon.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform1f(p.u('uShell'), 1); for (const F of neon) drawFigure(p, F, 2); gl.uniform1f(p.u('uShell'), 0); gl.depthMask(true); gl.disable(gl.BLEND); }
      // 6. light beams, effects, flash
      drawCones(vp, camPos);
      drawSprites(vp);
      if (W.flash > 0.01 && !transparent) drawBg(1);
    }

    /* ---------- frame loop ---------- */
    let raf = 0, last = 0, fpsT = 0, fpsN = 0;
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      if (W.destroyed || gl.isContextLost() || W.paused) return;
      if (!canvas.clientWidth || !canvas.clientHeight || (canvas.offsetParent === null && getComputedStyle(canvas).position !== 'fixed')) { last = 0; return; }
      const t0 = performance.now(); const dt = last ? clamp((ts - last) / 1000, 0, 0.1) : 1 / 60; last = ts; W.now = ts;
      fpsT += dt; fpsN++; if (fpsT >= 0.5) { V.fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (autoQ) autoQuality(0.5); }
      step(dt, ts);
      resize();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); render(canvas.width, canvas.height, false);
      stats.ms = performance.now() - t0;
    }
    function step(dt, ts) {
      W.now = ts;
      if (mver() !== W.version) { W.version = mver(); if (W.scene && W.scene.ver !== W.version && W.scene.lateOk !== false) rebuildScene(); }
      for (const F of W.figs.values()) {
        const vis = animate(F, dt, ts);
        if (vis && F.root) { const fx = (F.plan && F.plan.fx) || F.fx; if (fx && fx !== 'none') fxEmit(F, fx, dt); }
      }
      W.flash = max(0, W.flash - dt * 4); W.flashL = max(0, W.flashL - dt * 5);
      if (W.sceneName === 'runway' && W.scene && W.scene.press) { const P = W.leadPlan, lead = P && W.figs.get(P.ids[0]); if (lead && lead.plan === P && !lead.hidden) { const s = planAt(P, (ts - P.start) / 1000), near = s.ph === 'pose' ? 3.2 : s.ph === 'walk1' && s.k > 0.6 ? 1.2 : 0.15; if (R01() < near * dt) { const c = W.scene.press[(R01() * 5) | 0]; emit(c[0], c[1], c[2], 0, 0, 0, 0.16, 0.9, GLYPH.flash, '#ffffff', 8, 1); W.flashL = max(W.flashL, 0.55); } } }
      if (W.sceneName === 'podium' && q.part > 0.2) { W.confAcc = (W.confAcc || 0) + dt * 26 * q.part; while (W.confAcc >= 1) { W.confAcc--; emit(RS() * 3.5, 4.5 + R01(), RS() * 1.5 + 0.3, RS() * 0.3, -0.8, RS() * 0.2, 6, 0.06, GLYPH.rect, RAIN[(R01() * 8) | 0], 4, 0, R01() * 6, RS() * 8); } }
      for (let i = W.react.length - 1; i >= 0; i--) { const r = W.react[i]; r.t += dt; if (r.t > 2.6) W.react.splice(i, 1); }
      stepParticles(dt); updateCamera(dt);
    }
    function autoQuality(win) {
      coolT = max(0, coolT - win);
      if (V.fps < 40) slowT += win; else slowT = max(0, slowT - win * 0.5);
      if (slowT >= 3 && coolT <= 0 && qname !== 'low') { setQuality(qname === 'high' ? 'med' : 'low'); slowT = 0; coolT = 5; }
    }
    function setQuality(n) {
      if (!Q[n]) return; qname = n; q = Q[n]; stats.quality = n;
      if (q.low && !progs.low) progs.low = compile(MAIN_VS, MAIN_FS, ['aP', 'aN', 'aC', 'aX'], '#define LOW 1');
      if (q.low && progs.low) { const keep = progs.main; progs.main = progs.low; progs.low = keep; progs.isLow = true; }
      else if (!q.low && progs.isLow) { const keep = progs.main; progs.main = progs.low; progs.low = keep; progs.isLow = false; }
      resize(true);
    }
    V.quality = n => { if (n) { autoQ = false; setQuality(n); } return qname; };
    function resize(force) {
      const dpr = min(window.devicePixelRatio || 1, q.dpr), cw = canvas.clientWidth || canvas.width || 300, ch = canvas.clientHeight || canvas.height || 150;
      const w = max(1, Math.round(cw * dpr)), h = max(1, Math.round(ch * dpr));
      if (force || canvas.width !== w || canvas.height !== h) { if (canvas.clientWidth) { canvas.width = w; canvas.height = h; } }
    }
    V.resize = () => resize(true);
    function rebuildScene() {
      if (W.scene) for (const s of W.scene.meshes) free(s.m);
      if (W.scene && W.scene.canMesh) free(W.scene.canMesh);
      W.scene = buildScene(W.sceneName); W.scene.ver = mver(); layout();
    }
    V.scene = name => {
      const n = ['dress', 'runway', 'podium', 'home'].includes(name) ? name : 'dress';
      W.sceneName = n; W.plans = []; W.leadPlan = null; for (const F of W.figs.values()) { F.plan = null; F.hidden = false; F.lane = 0; }
      rebuildScene(); screenTex.key = '';
      if (n === 'dress') V.camera('orbit', { focus: 'full' }); else V.camera(n === 'runway' ? 'runway' : n === 'podium' ? 'podium' : 'home');
      pN = 0; cam.cut = true;
    };
    V.pause = on => { W.paused = !!on; last = 0; };
    V.flash = () => { W.flash = 1; W.flashL = 1; };
    V.react = (emoji, from) => {
      const sc = W.scene || {}, cell = reactCell(String(emoji || '👏'), String(from || ''));
      let x, y, z;
      if (W.sceneName === 'runway') { const s = R01() < 0.5 ? -1 : 1; x = s * (2.2 + R01() * 2); y = 1.4; z = (sc.zArch || -6) + 3 + R01() * ((sc.zFront || 5) - (sc.zArch || -6) - 2); }
      else { const e = cam.eye, t2 = cam.tgt, f = unit(sub(t2, e)), r = unit(cross(f, [0, 1, 0])); const b = add(e, scl(f, 2.2)); x = b[0] + r[0] * RS() * 0.8; y = b[1] - 0.5; z = b[2] + r[2] * RS() * 0.8; }
      emit(x, y, z, RS() * 0.05, 0.55, 0, 2.6, W.sceneName === 'runway' ? 0.55 : 0.22, cell, '#ffffff', 2, 0, RS() * 0.15);
    };
    function reactCell(emoji, name) {
      const key = emoji + '|' + name; let c = atlas.dyn.get(key); if (c != null) return c;
      c = atlas.next; atlas.next = atlas.next >= 63 ? 32 : atlas.next + 1;
      for (const [k, v] of atlas.dyn) if (v === c) atlas.dyn.delete(k);
      atlas.dyn.set(key, c);
      const x = atlas.cv.getContext('2d'), X = (c % 8) * 64, Y = ((c / 8) | 0) * 64; x.clearRect(X, Y, 64, 64);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = (name ? 36 : 46) + 'px sans-serif'; x.fillStyle = '#fff'; x.fillText(emoji, X + 32, Y + (name ? 26 : 32));
      if (name) { x.font = 'bold 12px sans-serif'; x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; const nm = name.slice(0, 9); x.strokeText(nm, X + 32, Y + 55); x.fillText(nm, X + 32, Y + 55); }
      gl.bindTexture(gl.TEXTURE_2D, atlas.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.cv); gl.generateMipmap(gl.TEXTURE_2D);
      return c;
    }

    /* ---------- offscreen: thumbnails and snapshots ---------- */
    function fbo(w, h) {
      const f = gl.createFramebuffer(), t = gl.createTexture(), d = gl.createRenderbuffer();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      return { f, t, d, w, h, del() { gl.deleteFramebuffer(f); gl.deleteTexture(t); gl.deleteRenderbuffer(d); } };
    }
    function readCanvas(w, h, outW, outH) {
      const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'), img = x.createImageData(w, h);
      for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      x.putImageData(img, 0, 0);
      if (outW && (outW !== w || outH !== h)) { const c2 = document.createElement('canvas'); c2.width = outW; c2.height = outH; const y2 = c2.getContext('2d'); y2.imageSmoothingQuality = 'high'; y2.drawImage(cv, 0, 0, outW, outH); return c2; }
      return cv;
    }
    V.snapshot = (w = 720, h = 960) => {
      w = clamp(w | 0, 16, 2048); h = clamp(h | 0, 16, 2048);
      { const n = W.paused ? 40 : 1, t = performance.now(); for (let i = 0; i < n; i++) step(i ? 1 / 30 : 0, t); }   // figures and camera must be placed for this moment (the loop may be paused or not have run yet)
      const f = fbo(w, h); render(w, h, false); const cv = readCanvas(w, h); f.del(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
      try { return cv.toDataURL('image/png'); } catch (e) { return ''; }
    };
    const thumbCache = new Map(), thumbQ = [];
    V.thumb = (itemId, colours) => {
      const c = Array.isArray(colours) ? { a: colours.a || colours[0], b: colours.b || colours[1], p: colours.p, f: colours.f, ps: colours.ps } : typeof colours === 'string' ? { a: colours } : (colours || {});
      const key = itemId + '|' + [c.a, c.b, c.p, c.f, c.ps].join(',');
      if (thumbCache.has(key)) return thumbCache.get(key);
      const pr = new Promise(ok => thumbQ.push({ itemId, c, key, ok, t0: performance.now() }));
      thumbCache.set(key, pr); if (thumbCache.size > 600) thumbCache.delete(thumbCache.keys().next().value);
      kickThumbs();
      return pr;
    };
    let thumbF = null, thumbTimer = 0;
    /* thumbnails render on demand (a few per task), not waiting for the frame loop */
    function kickThumbs(delay = 0) { if (!thumbTimer && thumbQ.length && !W.destroyed) thumbTimer = setTimeout(() => { thumbTimer = 0; processThumbs(); }, delay); }
    function processThumbs() {
      if (gl.isContextLost()) return kickThumbs(500);
      let retry = false;
      for (let n = 0; n < 3 && thumbQ.length; n++) {
        const job = thumbQ.shift(), r = thumbOne(job.itemId, job.c);
        if (r.late && performance.now() - job.t0 < 6000) { thumbQ.push(job); retry = true; break; }
        if (r.late || !r.url) thumbCache.delete(job.key);   // incomplete (packs still loading / failed): the next request draws it again
        job.ok(r.url);
      }
      if (thumbQ.length) kickThumbs(retry ? 400 : 0);
    }
    function thumbOne(itemId, c) {
      const RWC = window.RWC, it = RWC && RWC.BY_ID[itemId];
      const o = clean(null); o.slots = {}; if (it) o.slots[it.s] = { i: it.id, a: c.a || it.a, b: c.b || it.b, p: c.p || it.p, f: c.f || it.f, ps: c.ps || 1 };
      if (it) for (const m of it.m) { const n = m[1]; if (n.startsWith('w_hat') && !has(n)) GM() && GM().load && GM().load('hats'); if ((n.startsWith('w_acc') || n.startsWith('w_held')) && !has(n)) GM() && GM().load && GM().load('wear'); }
      const plan = planLook(o, it ? it.id : '__none'), r = { P: {}, late: plan.late }, meshes = {}; let lo = [9, 9, 9], hi = [-9, -9, -9], any = false;
      for (const n in plan.P) { const pcx = execPiece(plan.P[n], null); r.P[n] = pcx; if (!pcx.n && !pcx.v.length) continue; const R = pcx.rest || I4(), [V9] = flat(pcx); for (let i = 0; i < V9.length; i += 9 * 3) { const p = xf(R, [V9[i], V9[i + 1], V9[i + 2]]); for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); } any = true; } meshes[n] = upload(pcx); }
      const S0 = 160, f = thumbF || (thumbF = fbo(S0, S0)); gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.viewport(0, 0, S0, S0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      if (any) {
        const back = it && it.s === 'back', ctr = scl(add(lo, hi), 0.5), size = max(hi[0] - lo[0], hi[1] - lo[1], (hi[2] - lo[2]) * 0.8, 0.08), fov = 0.5, d = size * 0.5 / Math.tan(fov / 2) * 1.25 + (hi[2] - lo[2]) * 0.5;
        const dir = unit(back ? [0.45, 0.25, 1] : [-0.42, 0.22, -1]), eye = add(ctr, scl(dir, d)), vp = mul(persp(fov, 1, 0.02, 20), lookAt(eye, ctr));
        const saveL = LIGHT, saveS = SPOTS, saveRW = RW, saveRH = RH; const sn = W.sceneName; W.sceneName = 'dress'; LIGHT = lights(); LIGHT.vig = 0; LIGHT.fog = [50, 60]; LIGHT.sun = unit([back ? 0.4 : -0.5, 0.8, back ? 0.6 : -0.6]); LIGHT.rimD = unit([back ? -0.4 : 0.6, 0.4, back ? -0.8 : 0.8]); SPOTS = [0, 1, 2].map(() => ({ pos: [0, 0, 0], dir: [0, -1, 0], col: [0, 0, 0], c0: 1, c1: 1 })); W.sceneName = sn; RW = S0; RH = S0;
        curProg = null; const p = use(progs.main); sceneUniforms(p, eye, vp, 0); matTable(o, { matY: {} }, FIGMAT);
        for (const n in meshes) { const P = r.P[n]; for (const k in P.y) { const y = P.y[k]; FIGMAT.F[k * 4 + 1] = y[0]; FIGMAT.F[k * 4 + 2] = y[1]; } }
        setMats(p, FIGMAT); gl.uniform4fv(p.u('uFloor'), [0, 0, 0, 0]);
        for (const pass of [0, 1]) { if (pass) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(p.u('uPass'), 1); }
          for (const n in meshes) { const m = meshes[n]; if (!m) continue; const R = r.P[n].rest || I4(); gl.uniformMatrix4fv(p.u('uM'), false, R); gl.uniformMatrix4fv(p.u('uRest'), false, R); drawMesh(m); } }
        gl.disable(gl.BLEND); LIGHT = saveL; SPOTS = saveS; RW = saveRW; RH = saveRH;
      }
      const cv = readCanvas(S0, S0, 96, 96); for (const n in meshes) free(meshes[n]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (canvas.width) gl.viewport(0, 0, canvas.width, canvas.height);
      let url = ''; try { url = cv.toDataURL('image/png'); } catch (e) { url = ''; }
      return { url, late: r.late || !any };
    }

    /* ---------- lifecycle ---------- */
    V.destroy = () => { W.destroyed = true; cancelAnimationFrame(raf); raf = 0; canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('wheel', onWheel);
      for (const e of pieces.values()) free(e.m); pieces.clear(); looks.clear(); if (W.scene) for (const s of W.scene.meshes) free(s.m); if (thumbF) thumbF.del(); };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { looks.clear(); pieces.clear(); initGL(); rebuildScene(); });
    // debug / test hooks
    V._w = W; V._cam = cam; V._looks = looks; V._renderOnce = (w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); render(w || canvas.width, h || canvas.height, false); return Object.assign({}, stats); };
    V._step = (dt, ts) => step(dt, ts); V._particles = () => pN;
    const G = window.GL3DModels; if (G && G.load) { if (!has('p_head')) G.load('people'); }
    V.setTheme(opts.theme || (window.RWC && RWC.THEMES[0].id) || 'y2k');
    V.scene(opts.scene || 'dress');
    if (opts.quality) setQuality(opts.quality); else if (opts.low) setQuality('low');
    raf = requestAnimationFrame(frame);
    return V;
  }
  function stubApi() {
    const noop = () => {};
    return { pause: noop, scene: noop, setTheme: noop, figures: noop, walk: () => null, camera: noop, focusSlot: noop, flash: noop, react: noop, thumb: () => Promise.resolve(''), snapshot: () => '', resize: noop, destroy: noop, quality: () => 'none' };
  }

  window.RW3D = { create, _m: { makePlan, planAt, arm2, bone, mul, chain, T, RX, RY, RZ, S, xf, inv4, cycleLen, WALK, POSE, DUO, KEYS, stand, walkCh, blankCh, PATS, FINS, ELBOW, FORE } };
})();

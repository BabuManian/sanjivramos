/* SanjivramOS tiny 3D kit (WebGL 1, no libraries, works offline) — shared by the 3D story games.
   const R = GL3D.create(canvas)        → renderer (boxes + meshes, sun/moon, 6 point lights, flashlight, fog)
   R.begin(cam, env) … R.draw(mesh, M, tint) / R.cube(M, col) … (frame is presented automatically)
   GL3D.M  — column-major mat4 helpers (T, S, RX, RY, RZ, mul, chain)
   GL3D.Input(canvas) — keyboard + mouse-drag/pointer-lock look + touch stick/buttons
   GL3D.Body — capsule-ish player physics against axis-aligned boxes
   R.person(look, x, y, z, yaw, anim) — draws a SanjivramOS character (look.js) as a blocky 3D figure         */
(() => {
  'use strict';
  if (window.GL3D) return;
  /* ---------- matrices ---------- */
  const I4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
  function mul(a, b) {
    const o = new Float32Array(16), a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], aa = a[10], ab = a[11], ac = a[12], ad = a[13], ae = a[14], af = a[15];
    for (let c = 0; c < 16; c += 4) { const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3]; o[c] = a0 * x + a4 * y + a8 * z + ac * w; o[c + 1] = a1 * x + a5 * y + a9 * z + ad * w; o[c + 2] = a2 * x + a6 * y + aa * z + ae * w; o[c + 3] = a3 * x + a7 * y + ab * z + af * w; }
    return o;
  }
  const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
  const S = (x, y, z) => { const m = I4(); m[0] = x; m[5] = y === undefined ? x : y; m[10] = z === undefined ? x : z; return m; };
  const RY = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const RX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const RZ = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const chain = (...ms) => { let m = ms[0]; for (let i = 1; i < ms.length; i++) m = mul(m, ms[i]); return m; };
  function persp(fy, asp, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
  const M = { I4, mul, T, S, RX, RY, RZ, chain, persp };
  const HEXC = new Map();   // colours are parsed once (treat the returned arrays as read-only)
  const hex = h => { let c = HEXC.get(h); if (c) return c; const n = parseInt(String(h || '#888888').slice(1), 16); c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; if (HEXC.size < 4096) HEXC.set(h, c); return c; };
  /** forward vector for a yaw/pitch camera: yaw 0 looks down -Z */
  const dirOf = (yaw, pitch = 0) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

  /* ---------- geometry ---------- */
  const FACES = [[[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]], [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]], [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]];
  /* Plain geometry can have a real surface: write the colour as '#8b5a2b~planks'. [number in SURF_FS, gloss 0-62 (+64 metal)]; wood takes the grain along the longest side */
  const SURFACE = { paint: [0, 14], wet: [0, 52], plaster: [0, 5], woodx: [1, 14], woody: [2, 14], woodz: [3, 14], stone: [4, 5], bark: [5, 3], leaf: [6, 6], metal: [7, 92], cloth: [8, 4], brick: [9, 5], shingle: [10, 7], snow: [11, 10], planks: [12, 14], tiles: [13, 36], panel: [14, 24], paper: [15, 5], grass: [16, 4], soil: [17, 3], road: [18, 9], ice: [19, 54], sand: [20, 4], slab: [21, 8] };
  /** the length a normal needs for the surface in `col` (1 = plain); wear: -1 dirty corner, 1 worn edge */
  function surface(col, w = 0, h = 0, d = 0, wear = 0) {
    let n = ''; if (typeof col === 'string') { const i = col.indexOf('~'); if (i > 0) n = col.slice(i + 1); } else if (col) n = col.s; if (!n) return 1;
    if (n === 'wood') n = h >= w && h >= d ? 'woody' : w >= d ? 'woodx' : 'woodz';
    const q = SURFACE[n]; return q ? 1 + 2 * q[0] + (q[1] + 0.5 + wear * 0.45) / 64 : 1;
  }
  /** a colour with a surface, for colours that are calculated: on([r, g, b], 'brick', brightness) */
  const on = (col, name, k = 1) => { const c = (typeof col === 'string' ? hex(col) : col).map(v => v * k); c.s = name; return c; };
  /** add a box (min corner, max corner, colour [r,g,b], '#hex' or '#hex~surface') — faces wound so back-face culling keeps them */
  function pushBox(arr, x0, y0, z0, x1, y1, z1, col, skip, foot = -0.6) {   // foot: how dirty tall boxes are at the bottom
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0), k = surface(col, w, h, d), low = k > 1 && h > 0.5 ? surface(col, w, h, d, foot) : k;
    col = typeof col === 'string' ? hex(col) : col.s ? [...col] : col;   // the plain colour: tri() must not add the surface a second time
    for (let f = 0; f < 6; f++) {
      if (skip && skip[f]) continue;
      const [n, q] = FACES[f], from = arr.length;
      const v = q.map(([a, b, c]) => [x0 + a * (x1 - x0), y0 + b * (y1 - y0), z0 + c * (z1 - z0)]);
      tri(arr, v[0], v[1], v[2], n, col); tri(arr, v[0], v[2], v[3], n, col);
      if (k > 1) for (let i = from; i < arr.length; i += 9) { const l = n[1] === 0 && arr[i + 1] === y0 ? low : k; arr[i + 3] *= l; arr[i + 4] *= l; arr[i + 5] *= l; }
    }
  }
  /** a wall tile of a building, only the sides that can be seen: open = [+x, -x, +z, -z]. low = surface of the lower part up to `split`;
      base, rail, crown = colours of the skirting board, the rail on the split and the moulding under the ceiling */
  function pushWall(arr, x0, z0, x1, z1, h, open, o) {
    const skip = [!open[0], !open[1], true, true, !open[2], !open[3]], s = o.low ? o.split || 1.1 : 0; if (!open.some(Boolean)) return;
    if (s) pushBox(arr, x0, 0, z0, x1, s, z1, o.low, skip);
    pushBox(arr, x0, s, z0, x1, h, z1, o.wall, skip, s ? 0 : -0.6);
    const band = (y0, y1, d, col, top, under) => col && pushBox(arr, x0 - (open[1] ? d : 0), y0, z0 - (open[3] ? d : 0), x1 + (open[0] ? d : 0), y1, z1 + (open[2] ? d : 0), col, [skip[0], skip[1], !top, !under, skip[4], skip[5]]);
    band(0, 0.16, 0.035, o.base, 1, 0); if (s) band(s - 0.045, s + 0.045, 0.045, o.rail, 1, 1); band(h - 0.12, h, 0.05, o.crown, 0, 1);
  }
  /** a gable roof on the rectangle x0..x1, z0..z1 whose walls end at height y: shingles, boards underneath, gables, fascia boards and a ridge.
      o: roof, under, gable, trim = colours, rise = height of the ridge above y, over = how far the eaves stick out. Returns the height function of its top */
  function pushRoof(arr, x0, z0, x1, z1, y, o = {}) {
    const along = x1 - x0 >= z1 - z0, u0 = along ? x0 : z0, u1 = along ? x1 : z1, v0 = along ? z0 : x0, v1 = along ? z1 : x1, mid = (v0 + v1) / 2, rise = o.rise || Math.min(3.2, (v1 - v0) * 0.27), over = o.over === undefined ? 0.45 : o.over, k = rise / (mid - v0), l = Math.hypot(k, 1), T = 0.14, lo = y - over * k;
    const P = (u, h, v) => along ? [u, h, v] : [v, h, u], roof = o.roof || '#4b4f58~shingle', under = o.under || '#6b4e33~planks', trim = o.trim || '#4a3626~wood', quad = (a, b, c, d, n, col) => { tri(arr, a, b, c, n, col); tri(arr, a, c, d, n, col); };
    for (const s of [-1, 1]) {
      const e = s < 0 ? v0 - over : v1 + over, a = u0 - over, b = u1 + over;
      quad(P(a, lo + T, e), P(b, lo + T, e), P(b, y + rise + T, mid), P(a, y + rise + T, mid), P(0, 1 / l, s * k / l), roof);
      quad(P(a, lo, e), P(b, lo, e), P(b, y + rise, mid), P(a, y + rise, mid), P(0, -1 / l, -s * k / l), under);
      quad(P(a, lo - 0.1, e), P(b, lo - 0.1, e), P(b, lo + T, e), P(a, lo + T, e), P(0, 0, s), trim);
      for (const [u, t] of [[a, -1], [b, 1]]) quad(P(u, lo - 0.1, e), P(u, lo + T, e), P(u, y + rise + T, mid), P(u, y + rise - 0.1, mid), P(t, 0, 0), trim);
    }
    for (const [u, t] of [[u0, -1], [u1, 1]]) { tri(arr, P(u, y, v0), P(u, y, v1), P(u, y + rise, mid), P(t, 0, 0), o.gable || under); tri(arr, P(u, y, v0), P(u, y, v1), P(u, y + rise, mid), P(-t, 0, 0), under); }
    const r0 = P(u0 - over - 0.03, y + rise + T - 0.07, mid - 0.13), r1 = P(u1 + over + 0.03, y + rise + T + 0.05, mid + 0.13); pushBox(arr, ...r0, ...r1, trim);
    return (x, z) => { const v = along ? z : x; return y + rise + T - Math.abs(v - mid) * k; };
  }
  /** a triangle facing along n (winding fixed automatically) */
  function tri(arr, a, b, c, n, col) {
    const k = surface(col); if (typeof col === 'string') col = hex(col);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (!n) { const l = Math.hypot(...cr) || 1; n = [cr[0] / l, cr[1] / l, cr[2] / l]; }
    const pts = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0 ? [a, b, c] : [a, c, b];
    for (const p of pts) arr.push(p[0], p[1], p[2], n[0] * k, n[1] * k, n[2] * k, col[0], col[1], col[2]);
  }
  /** a box laid along the line p to q, 2w wide, from y0 to y1 above both ends: walls and rails that follow curves instead of stepping (no underside; ends = close both ends) */
  function pushBeam(arr, p, q, w, y0, y1, col, ends) {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, L = Math.hypot(l, dy), nx = -dz / l, nz = dx / l;
    if (typeof col === 'string') col = col.replace(/~wood$/, Math.abs(dx) > Math.abs(dz) ? '~woodx' : '~woodz');
    const c = (e, s, y) => [e[0] + nx * w * s, e[1] + y, e[2] + nz * w * s], quad = (a, b, d, e, n) => { tri(arr, a, b, d, n, col); tri(arr, a, d, e, n, col); };
    quad(c(p, -1, y1), c(p, 1, y1), c(q, 1, y1), c(q, -1, y1), [-dx * dy / l / L, l / L, -dz * dy / l / L]);
    for (const s of [-1, 1]) { quad(c(p, s, y0), c(p, s, y1), c(q, s, y1), c(q, s, y0), [nx * s, 0, nz * s]); if (ends) { const e = s < 0 ? p : q; quad(c(e, -1, y0), c(e, 1, y0), c(e, 1, y1), c(e, -1, y1), [dx / l * s, 0, dz / l * s]); } }
  }
  /** a round bar from p to q (pipes, posts, logs); r1 = radius at q; caps close the ends */
  function pushTube(arr, p, q, r, col, sides = 8, caps = true, r1 = r) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d) || 1, w = d.map(v => v / L), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]]; const l = Math.hypot(...u); u = u.map(v => v / l);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], k = surface(col, Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])), c = typeof col === 'string' ? hex(col) : col;
    const ring = Array.from({ length: sides + 1 }, (_, i) => { const a = i / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); return [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y]; });
    const put = (e, R, n) => arr.push(e[0] + R[0], e[1] + R[1], e[2] + R[2], n[0] * k, n[1] * k, n[2] * k, c[0], c[1], c[2]), mul3 = (n, t) => [n[0] * t, n[1] * t, n[2] * t], O = [0, 0, 0], back = mul3(w, -1);
    for (let i = 0; i < sides; i++) {
      const a = ring[i], b = ring[i + 1], A = mul3(a, r), B = mul3(b, r), C = mul3(a, r1), D = mul3(b, r1);
      put(p, A, a); put(p, B, b); put(q, D, b); put(p, A, a); put(q, D, b); put(q, C, a);
      if (caps) { put(q, O, w); put(q, C, w); put(q, D, w); put(p, O, back); put(p, B, back); put(p, A, back); }
    }
  }
  /** a loose stone: an uneven 20-sided lump; every seed looks different */
  const ICO = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => { const l = Math.hypot(...p); return p.map(c => c / l); }); return [v, [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]]; })();
  function pushRock(arr, x, y, z, r, col, seed = 1, flat = 0.75) {
    const R = rng(Math.floor(seed * 7919) + 3), a = R() * 6.28, c = Math.cos(a), s = Math.sin(a), sx = 0.75 + R() * 0.5, sz = 0.75 + R() * 0.5, P = ICO[0].map(p => { const k = r * (0.78 + R() * 0.4), px = p[0] * k * sx, pz = p[2] * k * sz; return [x + px * c - pz * s, y + p[1] * k * flat, z + px * s + pz * c]; });
    for (const [i, j, k] of ICO[1]) tri(arr, P[i], P[k], P[j], null, col);
  }
  /** a soft round shape with half sizes rx, ry, rz (sacks, sandbags, domes, bushes): square 0.3 = nearly a box … 1 = a ball, yaw turns it, from 0 = only the upper half */
  function pushBlob(arr, x, y, z, rx, ry, rz, col, { yaw = 0, nu = 8, nv = 5, square = 1, from = -1, inside = false } = {}) {
    const k = surface(col, rx, ry, rz) * (inside ? -1 : 1), C = typeof col === 'string' ? hex(col) : col, c = Math.cos(yaw), s = Math.sin(yaw), e = 2 - square, p = (v, q) => Math.sign(v) * Math.abs(v) ** q, rows = [];
    for (let j = 0; j <= nv; j++) { const b = Math.PI / 2 * (from + (1 - from) * j / nv), cb = j === nv ? 0 : Math.cos(b), sb = Math.sin(b); rows.push(Array.from({ length: nu + 1 }, (_, i) => {
      const a = i / nu * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), px = rx * p(ca, square) * p(cb, square), pz = rz * p(sa, square) * p(cb, square);
      let nx = p(ca, e) * p(cb, e) / rx, ny = p(sb, e) / ry, nz = p(sa, e) * p(cb, e) / rz; const l = k / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
      return [x + px * c + pz * s, y + ry * p(sb, square), z - px * s + pz * c, nx * c + nz * s, ny, -nx * s + nz * c, C[0], C[1], C[2]]; })); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = rows[j][i], B = rows[j][i + 1], D = rows[j + 1][i], E = rows[j + 1][i + 1]; if (j > 0 || from > -1) arr.push(...(inside ? [A, B, D] : [A, D, B]).flat()); if (j < nv - 1) arr.push(...(inside ? [B, E, D] : [B, D, E]).flat()); }
  }
  /** a cone/pyramid with `sides` sides (trees, roofs, spikes) */
  function pushCone(arr, x, y, z, r, h, col, sides = 6) {
    const s = surface(col, r, h, r); if (typeof col === 'string') col = hex(col);
    for (let i = 0; i < sides; i++) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      const p0 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], top = [x, y + h, z];
      const am = (a0 + a1) / 2, nx = Math.cos(am), nz = Math.sin(am), ny = r / h, l = Math.hypot(nx, ny, nz);
      const k = 0.9 + 0.1 * Math.sin(i * 2.3);
      tri(arr, p0, p1, top, [nx / l, ny / l, nz / l], [col[0] * k, col[1] * k, col[2] * k]);
      if (s > 1) for (let i = arr.length - 27; i < arr.length; i += 9) { arr[i + 3] *= s; arr[i + 4] *= s; arr[i + 5] *= s; }
    }
  }
  /** ground from a height function, cells of `step` units; colFn(x, z, h) gives a cell its colour and material, neighbouring colours run into each other. hf is also asked one step outside. */
  function pushTerrain(arr, x0, z0, x1, z1, step, hf, colFn) {
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), cells = [], cell = (i, j) => cells[(i + 1) * (nz + 2) + j + 1];
    for (let i = -1; i <= nx; i++) for (let j = -1; j <= nz; j++) { const x = x0 + i * step, z = z0 + j * step, c = colFn(x + step / 2, z + step / 2, (hf(x, z) + hf(x + step, z + step)) / 2); cells.push([typeof c === 'string' ? hex(c) : c, surface(c)]); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const [u, v] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) {
      const p = i + u, q = j + v, x = x0 + p * step, z = z0 + q * step, ax = hf(x - step, z) - hf(x + step, z), az = hf(x, z - step) - hf(x, z + step), k = cell(i, j)[1] / Math.hypot(ax, 2 * step, az);
      arr.push(x, hf(x, z), z, ax * k, 2 * step * k, az * k); for (let r = 0; r < 3; r++) arr.push((cell(p, q)[0][r] + cell(p - 1, q)[0][r] + cell(p, q - 1)[0][r] + cell(p - 1, q - 1)[0][r]) / 4);
    }
  }

  /* ---------- renderer ---------- */
  /* material code of a vertex, see SURF_FS: vG gloss, metal and surface, vK worn edge (1) to dirty corner (-1) */
  const SURF_VARY = 'varying vec3 vP;varying vec3 vO;varying float vK;', SURF_VS = 'vP=aP;vO=aN;{float q=max(length(aN)-1.,0.)*64.;vK=(fract(q)-.5)/.45;vG=floor(q)/64.;}';
  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uVP;uniform mat4 uM;uniform vec3 uT;uniform mat4 uSM;varying vec3 vC;varying vec3 vN;varying vec3 vW;varying vec3 vS;varying float vG;${SURF_VARY}
void main(){${SURF_VS}if(vG>=64.){vG-=64.;vP*=vec3(length(uM[0].xyz),length(uM[1].xyz),length(uM[2].xyz));}vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=(uM*vec4(aN,0.)).xyz;vC=aC*uT;vS=(uSM*vec4(vW+normalize(vN)*.05,1.)).xyz;gl_Position=uVP*w;}`;
  /* the same shading for many copies of one mesh in a single draw call: rows of the model matrix, colour + glow per copy */
  const VSI = `attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;attribute vec4 iX;attribute vec4 iY;attribute vec4 iZ;attribute vec4 iC;uniform mat4 uVP;uniform mat4 uSM;varying vec3 vC;varying vec3 vN;varying vec3 vW;varying float vE;varying vec3 vS;varying float vG;${SURF_VARY}
void main(){${SURF_VS}vec4 p=vec4(aP,1.);vW=vec3(dot(iX,p),dot(iY,p),dot(iZ,p));vec3 sx=vec3(iX.x,iY.x,iZ.x),sy=vec3(iX.y,iY.y,iZ.y),sz=vec3(iX.z,iY.z,iZ.z);if(vG>=64.){vG-=64.;vP*=vec3(length(sx),length(sy),length(sz));}
vN=sx*(aN.x/max(dot(sx,sx),1e-8))+sy*(aN.y/max(dot(sy,sy),1e-8))+sz*(aN.z/max(dot(sz,sz),1e-8));vC=aC*iC.rgb;vE=iC.a;vS=(uSM*vec4(vW+normalize(vN)*.05,1.)).xyz;gl_Position=uVP*vec4(vW,1.);}`;
  /* Surfaces of the Blender models. The LENGTH of a model's normal carries its material: 1 + gloss (1..62 / 64) + 1 if metal + 2 * surface, and in the
     last 64th how worn the spot is: the middle is an open side, above it an edge where the paint rubs off, below it a corner where dirt collects.
     Surfaces: 0 paint, 1/2/3 wood with the grain along x/y/z, 4 stone, 5 bark, 6 leaves and grass, 7 brushed metal, 8 rubber and cloth, 9 bricks, 10 shingles, 11 snow and sugar,
     12 boards, 13 square tiles, 14 metal plates with rivets, 15 striped wallpaper, 16 grass, 17 soil with pebbles, 18 asphalt, 19 ice, 20 sand, 21 concrete slabs.
     A length of 65 and more (+64) means the same on a cube that gets stretched: the pattern keeps its size.
     jn() draws a joint between bricks, boards or slabs: never thinner than a pixel, but fainter then; vis() fades a pattern too small to see (fp = metres per pixel).
     surf() reads a small tiling pattern from three sides (plus a fine one close up and a broad one for stains), tones the colour, adjusts the gloss and tilts
     the normal. */
  const SURF_FS = SURF_VARY + `uniform sampler2D uDet;uniform sampler2D uGrd;
float jn(float e,float w,float px){float W=max(w,px*1.2);return 1.-(1.-smoothstep(0.,W,e))*w/W;}
float vis(vec2 p,vec2 s){return 1.-smoothstep(.35,.9,max(p.x/s.x,p.y/s.y));}
float surf(inout vec3 n,inout vec3 c,inout float vg,vec3 wp){float k=floor(vg*.5+.002);vg=max(vg-2.*k,0.);vec3 fp=vec3(0.);
#ifdef GL_OES_standard_derivatives
fp=fwidth(vP);
#endif
vec3 q=vP,o=abs(normalize(vO));float kk=k;if(k>11.5&&k<12.5)kk=(o.y>max(o.x,o.z)||o.z>o.x)?1.:3.;vec3 o0=o;if(kk==1.){q=q.yxz;o=o.yxz;}else if(kk==3.){q=q.xzy;o=o.xzy;}
vec3 q0=q,w=o*o;w*=w;w/=w.x+w.y+w.z;float s=.9,amp=.10,b=.0,gl=0.,ws=.5,ds=.75,mac=.16;vec4 m=vec4(.8,0.,0.,.2);vec3 st=vec3(1.);float ex=0.,lf=0.,m2=0.,gr=0.,fs=5.3,fw=.28,gg=fract(min(vg,1.999));
if(k<.5){amp=.07;s=.8;gl=.14;b=.0016;m2=.5;m=vec4(.45,0.,.2,.35);ws=.75-.6*gg;ds=.8-.55*gg;mac=.16-.12*gg;}
else if(k<3.5){s=1.1;amp=.46;b=.012;m=vec4(.12,.88,0.,0.);gl=.35;ws=.8;}
else if(k<4.5){s=.55;amp=.40;b=.034;m=vec4(.45,0.,.40,.15);m2=1.;ws=.6;mac=.24;}
else if(k<5.5){s=1.0;amp=.64;b=.05;m=vec4(.15,0.,.85,0.);m2=1.;st=vec3(1.,.34,1.);ws=.3;mac=.2;}
else if(k<6.5){s=1.3;amp=.42;b=.024;m=vec4(.45,0.,.25,.30);m2=1.;lf=1.;ws=.3;ds=.5;mac=.26;}
else if(k<7.5){s=1.6;amp=.22;b=.003;m=vec4(.45,.45,0.,.10);gl=.5;ws=.9;}
else if(k<8.5){s=2.4;amp=.18;b=.005;m=vec4(.25,0.,0.,.75);ws=.4;}
else if(k<10.5){s=.7;amp=.28;b=.014;m=vec4(.5,0.,.2,.3);m2=.6;mac=.22;
 float br=step(9.5,k);vec2 S=mix(vec2(.46,.2),vec2(.3,.26),br),u=o.x>o.z?q.zy:q.xy,pu=o.x>o.z?fp.zy:fp.xy;if(o.y>max(o.x,o.z)){u=o.x>o.z?vec2(q.z,vO.x>0.?-q.x:q.x):vec2(q.x,vO.z>0.?-q.z:q.z);pu=o.x>o.z?fp.zx:fp.xz;}u/=S;float row=floor(u.y);u.x+=mod(row,2.)*.5;vec2 f=fract(u),e=min(f,1.-f)*S;
 float gap=mix(jn(e.x,.026,pu.x)*jn(e.y,.026,pu.y),min(1.,.35+f.y*.9)*jn(e.x,.014,pu.x),br),id=fract(sin(dot(vec2(floor(u.x),row),vec2(12.7,78.2)))*437.5);ex=mix(-.11,(gap-1.)*.55+(id-.5)*.22,vis(pu,S));}
else if(k<11.5){s=.8;amp=.10;b=.012;m2=1.;m=vec4(.6,0.,0.,.4);ws=0.;ds=.25;mac=.08;}
else if(k>15.5){ws=0.;m2=1.;
 if(k<16.5){s=1.;amp=.5;b=.03;gr=clamp(c.g/max(c.r,.01)*5.-5.,0.,1.);m=mix(vec4(.5,0.,.26,.24),vec4(.30,.70,0.,0.),gr);m2=0.;lf=1.;ds=.4;mac=.10;fs=2.3;fw=.4;if(o.y>.5){vec2 u=vP.xz;u+=.22*sin(u.yx*1.9+1.4*sin(u*.83));q0=q=vec3(dot(u,vec2(.94,.34)),dot(u,vec2(-1.4,2.5)),dot(u,vec2(.74,.67)));w=vec3(.45,0.,.55);o=vec3(0.,0.,1.);}}
 else if(k<17.5){s=.7;amp=.46;b=.026;m=vec4(.50,0.,.26,.24);fw=.5;mac=.30;}
 else if(k<18.5){s=.9;amp=.24;b=.006;m=vec4(.25,0.,.12,.63);fw=.62;fs=7.;mac=.15;}
 else if(k<19.5){s=.45;amp=.16;b=.004;m=vec4(.9,0.,0.,.10);fw=.12;mac=.20;}
 else if(k<20.5){s=.8;amp=.16;b=.004;m=vec4(.5,0.,0.,.5);fw=.5;mac=.22;}
 else{s=.5;amp=.18;b=.006;m=vec4(.6,0.,.1,.3);m2=.4;fw=.45;mac=.28;ds=1.;bool up=o.y>max(o.x,o.z);vec2 u=(up?vP.xz:o.x>o.z?vP.zy:vP.xy)/2.4,pu=up?fp.xz:o.x>o.z?fp.zy:fp.xy,f=fract(u),e=min(f,1.-f)*2.4;ex=((jn(e.x,.022,pu.x)*jn(e.y,.022,pu.y)-1.)*.5+(fract(sin(dot(floor(u),vec2(12.7,78.2)))*437.5)-.5)*.14)*vis(pu,vec2(2.4));}}
else{bool up=o0.y>max(o0.x,o0.z);vec2 u=up?vP.xz:o0.x>o0.z?vP.zy:vP.xy,pu=up?fp.xz:o0.x>o0.z?fp.zy:fp.xy;
 if(k<12.5){s=1.1;amp=.40;b=.012;m=vec4(.12,.88,0.,0.);gl=.35;ws=.5;ds=.9;
  u/=vec2(2.3,.21);float row=floor(u.y);u.x+=fract(sin(row*91.7)*43.7);vec2 f=fract(u),e=min(f,1.-f)*vec2(2.3,.21);float id=fract(sin(dot(vec2(floor(u.x),row),vec2(12.7,78.2)))*437.5);ex=mix(-.04,(jn(e.x,.008,pu.x)*jn(e.y,.013,pu.y)-1.)*.62+(id-.5)*.30,vis(pu,vec2(2.3,.21)));q.x+=id*2.7;q.y+=id*1.9;}
 else if(k<13.5){amp=.10;s=.9;b=.004;m2=.5;gl=.3;m=vec4(.45,0.,.25,.30);mac=.20;u/=.5;vec2 f=fract(u),e=min(f,1.-f)*.5;float g=jn(e.x,.012,pu.x)*jn(e.y,.012,pu.y);ex=((g-1.)*.42+(fract(sin(dot(floor(u),vec2(12.7,78.2)))*437.5)-.5)*.12)*vis(pu,vec2(.5));vg*=.25+.75*g;}
 else if(k<14.5){amp=.14;s=1.2;b=.003;m=vec4(.45,.45,0.,.10);gl=.45;ws=.7;u/=1.25;vec2 f=fract(u),p=f*1.25,e=min(p,1.25-p);float g=jn(e.x,.013,pu.x)*jn(e.y,.013,pu.y),r=min(length(vec2(e.x-.07,mod(p.y,.3125)-.15625)),length(vec2(e.y-.07,mod(p.x,.3125)-.15625)));ex=((g-1.)*.5+((1.-smoothstep(.011,.019,r))*.30-(smoothstep(.015,.02,r)-smoothstep(.02,.034,r))*.16)*(1.-smoothstep(.008,.03,max(pu.x,pu.y)))+(fract(sin(dot(floor(u),vec2(12.7,78.2)))*437.5)-.5)*.13)*vis(pu,vec2(1.25));}
 else{amp=.09;s=.9;b=.002;m2=.5;m=vec4(.5,0.,.15,.35);mac=.26;ds=1.;float x=o0.x>o0.z?vP.z:vP.x,f=fract(x/.36),d=abs(f-.5);vec2 g=vec2(fract(x/.36+.5)-.5,fract(vP.y/.36)-.5);ex=smoothstep(.30,.33,d)*.13-smoothstep(.27,.28,d)*smoothstep(.31,.30,d)*.14+(1.-smoothstep(.10,.13,abs(g.x)+abs(g.y)*.6))*.0+(1.-smoothstep(.09,.12,length(vec2(f-.5,fract(vP.y/.36+.5*floor(mod(x/.36,2.)))-.5))))*.12;ex*=vis(pu*2.,vec2(.36));}}
q*=st*s;vec4 t=texture2D(uDet,q.zy)*w.x+texture2D(uDet,q.xz)*w.y+texture2D(uDet,q.xy)*w.z;
vec4 f=texture2D(uDet,(o.x>max(o.y,o.z)?q.zy:o.y>o.z?q.xz:q.xy)*fs+.37),B=texture2D(uDet,vP.xz*.17+vP.y*vec2(.11,.15)+.21);float h=mix(dot(t,m),dot(f,m),fw);
c*=1.+(h-.5)*2.4*amp+ex;c*=1.+(B.r-.5)*mac*vec3(1.35,1.,.7);
if(k>15.5){if(k<16.5)c*=mix(vec3(1.),mix(vec3(.84,.93,.95),vec3(1.18,1.07,.86),smoothstep(.25,.75,B.r)),gr);
 else if(k>17.5&&k<18.5)c*=1.-.34*(1.-smoothstep(.16,.30,t.b))*smoothstep(.52,.66,B.r);
 else if(k>18.5&&k<19.5)c+=(vec3(.92,.98,1.)-c)*((1.-smoothstep(.14,.34,t.b))*.5+smoothstep(.55,.9,t.r)*.22);
 else if(k>19.5&&k<20.5){float e=sin(dot(vP.xz,vec2(26.,8.))+t.r*7.+B.r*22.)*smoothstep(.30,.62,B.r)*.07;c*=1.+e;ex+=e;}}
float gv=1.-gl*(1.-t.r*1.1-f.r*.5),wn=vK>0.?smoothstep(.40,.56,vK*(t.r*.45+f.r*.45+f.a*.2))*ws:0.,dt=vK<0.?smoothstep(.10,.80,-vK*(.55+.9*B.r)+(t.r-.5)*.25*step(vK,-.05))*ds:0.;
c=mix(c,vg<1.?c*1.22+.085:c*1.45+.12,wn);c*=mix(vec3(1.),vec3(.56,.49,.42),dt);gv*=1.-.6*dt;
vg=vg<1.?clamp(vg*gv,0.,.98):1.+clamp((vg-1.)*gv+wn*.15,0.,.98);
#ifdef GL_OES_standard_derivatives
if(b>0.){vec3 G=vec3(0.);vec4 e=texture2D(uGrd,q.zy)-.5;vec2 z=(e.rg*m.g+e.ba*m2)*w.x;G.zy+=z;e=texture2D(uGrd,q.xz)-.5;z=(e.rg*m.g+e.ba*m2)*w.y;G.xz+=z;e=texture2D(uGrd,q.xy)-.5;z=(e.rg*m.g+e.ba*m2)*w.z;G.xy+=z;
G*=st*b*s*24.;
float wd=wn*.004;vec3 dx=dFdx(wp),dy=dFdy(wp),r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1),hx=dot(G,dFdx(q0))+(k>8.5&&k<10.5||k>11.5?dFdx(ex)*.02:0.)-dFdx(wd),hy=dot(G,dFdy(q0))+(k>8.5&&k<10.5||k>11.5?dFdy(ex)*.02:0.)-dFdy(wd);vec3 g=(hx*r1+hy*r2)*(d<0.?-1.:1.);n=normalize(abs(d)*n-g);}
#endif
return lf;}
`;
  /** the pattern textures: [heights, slopes]. Heights: r soft clouds, g wood grain (runs along v), b cracks, a fine speckle. Tiles, 256 x 256, made once per renderer */
  let DETPX = null, GRDPX = null;
  function detailTextures(gl) {
    const N = 256;
    if (!DETPX) {
      const px = DETPX = new Uint8Array(N * N * 4), rnd = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
      const vn = (u, v, fx, fy, s) => { const x = u * fx, y = v * fy, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), m = (k, n) => ((k % n) + n) % n, i0 = m(i, fx), i1 = m(i + 1, fx), j0 = m(j, fy), j1 = m(j + 1, fy); return (rnd(i0, j0, s) * (1 - p) + rnd(i1, j0, s) * p) * (1 - q) + (rnd(i0, j1, s) * (1 - p) + rnd(i1, j1, s) * p) * q; };
      const C = 9, pts = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([(i + 0.15 + 0.7 * rnd(i, j, 31)) / C, (j + 0.15 + 0.7 * rnd(i, j, 37)) / C]);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, o = (y * N + x) * 4, cloud = vn(u, v, 4, 4, 1) * 0.5 + vn(u, v, 9, 9, 2) * 0.27 + vn(u, v, 22, 22, 3) * 0.15 + vn(u, v, 50, 50, 4) * 0.08;
        const wx = u + (vn(u, v, 3, 2, 5) - 0.5) * 0.09, ring = 0.5 + 0.5 * Math.sin((wx * 14 + vn(u, v, 5, 2, 6) * 0.9) * 6.28318), fibre = vn(wx, v, 90, 5, 7) * 0.6 + vn(wx, v, 40, 3, 8) * 0.4, grain = ring * ring * 0.42 + fibre * 0.58;
        let a = 9, b = 9; const ci = Math.floor(u * C), cj = Math.floor(v * C), du = (vn(u, v, 12, 12, 9) - 0.5) * 0.05, dv = (vn(u, v, 12, 12, 10) - 0.5) * 0.05;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const m = (k, n) => ((k % n) + n) % n, P = pts[m(cj + j, C) * C + m(ci + i, C)], X = P[0] + Math.floor((ci + i) / C) - u - du, Y = P[1] + Math.floor((cj + j) / C) - v - dv, d = Math.hypot(X, Y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
        const crack = Math.min(1, (b - a) * C * 2.4), fine = vn(u, v, 64, 64, 11) * 0.55 + rnd(x, y, 12) * 0.45;
        px[o] = 255 * Math.min(1, Math.max(0, (cloud - 0.5) * 1.7 + 0.5)); px[o + 1] = 255 * grain; px[o + 2] = 255 * (0.12 + 0.88 * Math.sqrt(crack)) * (0.8 + 0.2 * cloud); px[o + 3] = 255 * fine;
      }
    }
    if (!GRDPX) {   // slopes of the grain (r, g) and of the cracks (b, a), softened a little: these tilt the normals
      GRDPX = new Uint8Array(N * N * 4); const at = (x, y, c) => DETPX[((y & 255) * N + (x & 255)) * 4 + c], soft = (x, y, c) => (at(x, y, c) * 2 + at(x - 1, y, c) + at(x + 1, y, c) + at(x, y - 1, c) + at(x, y + 1, c)) / 6, q = v => Math.max(0, Math.min(255, 127.5 + v * 1.1));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; for (const [k, c] of [[0, 1], [2, 2]]) { GRDPX[o + k] = q(soft(x + 1, y, c) - soft(x - 1, y, c)); GRDPX[o + k + 1] = q(soft(x, y + 1, c) - soft(x, y - 1, c)); } }
    }
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    return [DETPX, GRDPX].map(px => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return t;
    });
  }
  const FS = `#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vC;varying vec3 vN;varying vec3 vW;
uniform vec3 uCam;uniform vec3 uFC;uniform vec2 uFog;uniform vec3 uSun;uniform vec3 uSunC;uniform vec3 uAmb;uniform float uA;uniform float uE;
uniform vec4 uLP[6];uniform vec3 uLC[6];uniform vec3 uFP;uniform vec3 uFD;uniform vec4 uFL;
uniform vec3 uHS;uniform vec3 uHG;uniform float uSpec;uniform float uRim;uniform vec3 uER;uniform vec3 uEH;uniform vec3 uEG;uniform float uHQ;
varying vec3 vS;varying float vG;uniform sampler2D uMap;uniform vec2 uSh;
${SURF_FS}float lit(vec2 p,float z){return step(z,texture2D(uMap,p).r);}
float sunlight(float nd){if(uSh.x<=0.)return 1.;vec3 p=vS*.5+.5;vec2 e=abs(vS.xy);float edge=max(max(e.x,e.y),abs(vS.z));if(edge>=1.)return 1.;
float z=p.z-(.0006+.0016*(1.-nd)),o=uSh.y;float a=lit(p.xy+vec2(-.6,-1.4)*o,z)+lit(p.xy+vec2(1.4,-.6)*o,z)+lit(p.xy+vec2(.6,1.4)*o,z)+lit(p.xy+vec2(-1.4,.6)*o,z)+lit(p.xy,z);
return mix(1.,mix(a*.2,1.,smoothstep(.8,1.,edge)),uSh.x);}
void main(){vec3 n=normalize(vN);vec3 v=normalize(uCam-vW);vec3 al=vC;float gg=vG,lf=0.;if(gg>.002){if(uHQ>.5)lf=surf(n,al,gg,vW);else gg-=2.*floor(gg*.5+.002);}float nd=max(dot(n,uSun),0.);nd*=nd>0.?sunlight(nd):1.;
vec3 l=uAmb*mix(uHG,uHS,n.y*.5+.5)+uSunC*nd;
for(int i=0;i<6;i++){float r=uLP[i].w;if(r>0.){vec3 d=uLP[i].xyz-vW;float dist=length(d);float a=clamp(1.-dist/r,0.,1.);l+=uLC[i]*a*a*(.3+.7*max(dot(n,d/max(dist,.001)),0.));}}
if(uFL.w>0.){vec3 d=vW-uFP;float dist=length(d);vec3 dn=d/max(dist,.001);float s=smoothstep(.84,.95,dot(dn,uFD))*clamp(1.-dist/uFL.w,0.,1.)*(.3+.7*smoothstep(.5,7.,dist));l+=uFL.rgb*s*(.35+.65*max(dot(n,-dn),0.));}
l+=uSunC*max(-dot(n,uSun),0.)*.38*lf;
vec3 c=mix(al*l,al,uE);
vec3 h=normalize(uSun+v);float nh=max(dot(n,h),0.);
if(gg>.02&&uHQ>.5){float metal=step(1.,gg),g=metal>.5?gg-1.:gg;vec3 r=reflect(-v,n);float hz=smoothstep(-.02-.3*(1.-g),.02+.3*(1.-g),r.y),cl=texture2D(uDet,r.xz/(abs(r.y)+.45)*.11).r;
vec3 up=mix(uEH,uER,sqrt(max(r.y,0.)))*(1.+(cl-.5)*.55*g*step(0.,r.y)),dn=mix(uEH*.62,uEG,min(1.,-min(r.y,0.)*3.));vec3 en=mix(dn,up,hz);
float fr=(.05+.95*pow(clamp(1.-dot(n,v),0.,1.),5.))*g;vec3 sp=uSunC*pow(nh,exp2(2.5+g*6.5))*nd*(.12+g*1.25);
vec3 m=al*(l*.34+en*(.48+.58*g))+sp*mix(vec3(1.),al,.6)*1.4;c=mix(c+en*fr*.85+sp,m,metal*(1.-uE))*(1.-uE)+c*uE;}
else c+=uSunC*pow(nh,40.)*uSpec*nd*(1.-uE);
c+=uAmb*uHS*pow(1.-max(dot(n,v),0.),3.)*uRim*(1.-uE);
vec3 hi=max(c-.82,0.);c=min(c,.82)+.18*(1.-exp(-hi/.18));   
float f=clamp((distance(vW,uCam)-uFog.x)/(uFog.y-uFog.x),0.,1.);f=f*f*(3.-2.*f);c=mix(c,uFC,f);
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
gl_FragColor=vec4(c,uA);}`;
  const FSI = FS.replace('varying vec3 vC;', 'varying vec3 vC;varying float vE;').replace('uniform float uE;', '').replace(/\buE\b/g, 'vE');
  /* sky: a full-screen triangle that paints a gradient, sun, clouds and stars from the view direction */
  const SKY_VS = `attribute vec2 aV;varying vec2 vP;void main(){vP=aV;gl_Position=vec4(aV,.9999,1.);}`;
  const SKY_FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vP;uniform vec3 uF;uniform vec3 uR;uniform vec3 uU;uniform vec3 uTop;uniform vec3 uHor;uniform vec3 uGndC;uniform vec3 uSunD;uniform vec3 uSunCol;uniform float uStars;uniform float uClouds;uniform float uTime;uniform vec3 uCloudC;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y);}
void main(){vec3 d=normalize(uF+uR*vP.x+uU*vP.y);float y=d.y;
vec3 c=y>0.?mix(uHor,uTop,pow(y,.55)):mix(uHor,uGndC,pow(min(-y*3.,1.),.5));
float sd=max(dot(d,uSunD),0.);c+=uSunCol*(pow(sd,900.)*3.+pow(sd,10.)*.28);
if(uStars>0.&&y>0.){vec2 sp=d.xz/(y+.35)*70.;float s=hh(floor(sp)),v=fract(s*913.7);c+=step(.985,s)*(1.-smoothstep(.06+.10*v*v,.13+.16*v*v,length(fract(sp)-.5)))*uStars*(.35+.65*v)*(.75+.25*sin(uTime*2.+s*900.))*mix(vec3(1.,.9,.78),vec3(.8,.9,1.),fract(s*517.3));}
if(uClouds>0.&&y>.01){vec2 cp=d.xz/(y+.08)*1.2+vec2(uTime*.012,uTime*.004);float cl=n2(cp)*.55+n2(cp*2.2)*.3+n2(cp*5.1)*.15;cl=smoothstep(.48,.78,cl)*uClouds*smoothstep(.01,.25,y);c=mix(c,uCloudC*(.85+.3*sd),cl);}
gl_FragColor=vec4(c,1.);}`;
  /* glow sprites: camera-facing quads with a soft round falloff, added on top (fires, lamps, coins, magic) */
  const GLOW_VS = `attribute vec2 aV;uniform mat4 uVP;uniform vec3 uC;uniform vec3 uRr;uniform vec3 uUu;uniform float uSz;varying vec2 vQ;void main(){vQ=aV;gl_Position=uVP*vec4(uC+(uRr*aV.x+uUu*aV.y)*uSz,1.);}`;
  const GLOW_FS = `precision mediump float;varying vec2 vQ;uniform vec3 uCol;uniform float uAl;void main(){float a=max(0.,1.-length(vQ));a=a*a*(1.5-.5*a)*uAl;gl_FragColor=vec4(uCol*a,a);}`;
  const SHADE_FS = `precision mediump float;varying vec2 vQ;uniform float uAl;void main(){gl_FragColor=vec4(0.,0.,0.,uAl*(1.-smoothstep(.15,1.,length(vQ))));}`;
  /** opts: antialias, maxDpr, instancing, picture (a see-through background, the size the canvas already has, always full quality: for pictures of models, see library3d.js) */
  /** the same shape with fewer triangles (rows of 9 numbers): corners are pulled together on a grid with steps of g, or finer steps where thin poles and leaves would get lost */
  function thin(v, g) {
    const area = (i, j, k) => { const ax = v[j] - v[i], ay = v[j + 1] - v[i + 1], az = v[j + 2] - v[i + 2], bx = v[k] - v[i], by = v[k + 1] - v[i + 1], bz = v[k + 2] - v[i + 2]; N[0] = ay * bz - az * by; N[1] = az * bx - ax * bz; N[2] = ax * by - ay * bx; return Math.hypot(...N); }, N = [0, 0, 0];
    let all = 0; for (let o = 0; o < v.length; o += 27) all += area(o, o + 9, o + 18);
    for (let step = 0; step < 3; step++, g /= 2) {
      const at = new Map(), seen = new Set(), out = [], id = o => { const k = ((Math.round(v[o] / g) + 2048) * 4096 + Math.round(v[o + 1] / g) + 2048) * 4096 + Math.round(v[o + 2] / g) + 2048; let q = at.get(k); if (!q) at.set(k, q = [at.size, o]); return q; };
      let left = 0;
      for (let o = 0; o < v.length; o += 27) {
        let a = id(o), b = id(o + 9), c = id(o + 18); if (a === b || b === c || a === c) continue;
        const size = area(a[1], b[1], c[1]); if (N[0] * v[o + 3] + N[1] * v[o + 4] + N[2] * v[o + 5] < 0) [b, c] = [c, b];   // still facing the way it did
        const s = a[0] < b[0] && a[0] < c[0] ? [a, b, c] : b[0] < c[0] ? [b, c, a] : [c, a, b], name = (s[0][0] * 131072 + s[1][0]) * 131072 + s[2][0]; if (seen.has(name)) continue; seen.add(name); left += size;
        for (const [q, e] of [[a[1], 0], [b[1], 9], [c[1], 18]]) out.push(v[q], v[q + 1], v[q + 2], v[o + e + 3], v[o + e + 4], v[o + e + 5], v[o + e + 6], v[o + e + 7], v[o + e + 8]);
      }
      if (left > all * 0.75) return out;
    }
    return v;
  }
  function create(canvas, opts = {}) {
    const PIC = !!opts.picture, gl = canvas.getContext('webgl', { antialias: opts.antialias !== false, alpha: PIC, powerPreference: 'high-performance' }) || canvas.getContext('experimental-webgl');
    if (!gl) return null;
    gl.getExtension('OES_standard_derivatives'); const DTEX = detailTextures(gl);
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const U = {}; for (const n of ['uVP', 'uM', 'uT', 'uCam', 'uFC', 'uFog', 'uSun', 'uSunC', 'uAmb', 'uA', 'uE', 'uLP', 'uLC', 'uFP', 'uFD', 'uFL', 'uHS', 'uHG', 'uSpec', 'uRim', 'uER', 'uEH', 'uEG', 'uHQ', 'uSM', 'uMap', 'uSh', 'uDet', 'uGrd']) U[n] = gl.getUniformLocation(prog, n);
    /* instancing: every opaque cube/prop is queued and drawn in one call per mesh (a character used to cost 25+ calls) */
    const ext = opts.instancing === false ? null : gl.getExtension('ANGLE_instanced_arrays');
    const UN = ['uVP', 'uCam', 'uFC', 'uFog', 'uSun', 'uSunC', 'uAmb', 'uLP', 'uLC', 'uFP', 'uFD', 'uFL', 'uHS', 'uHG', 'uSpec', 'uRim', 'uER', 'uEH', 'uEG', 'uHQ', 'uSM', 'uMap', 'uSh', 'uDet', 'uGrd', 'uA'];
    let IP = null, IU = null, IA = null, ibuf = null;
    if (ext) try {
      IP = gl.createProgram(); gl.attachShader(IP, sh(gl.VERTEX_SHADER, VSI)); gl.attachShader(IP, sh(gl.FRAGMENT_SHADER, FSI)); gl.bindAttribLocation(IP, 0, 'aP'); gl.linkProgram(IP);
      if (!gl.getProgramParameter(IP, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(IP));
      IU = {}; for (const n of UN) IU[n] = gl.getUniformLocation(IP, n);
      IA = {}; for (const n of ['aP', 'aN', 'aC', 'iX', 'iY', 'iZ', 'iC']) IA[n] = gl.getAttribLocation(IP, n);
      ibuf = gl.createBuffer(); gl.useProgram(prog);
    } catch (e) { console.warn('instancing off', e); IP = null; gl.useProgram(prog); }
    const mk = (vs, fs, names) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (const n of names) u[n] = gl.getUniformLocation(p, n); return { p, u, a: gl.getAttribLocation(p, 'aV') }; };
    let SKY = null, GLOW = null, SHADE = null;
    try { SKY = mk(SKY_VS, SKY_FS, ['uF', 'uR', 'uU', 'uTop', 'uHor', 'uGndC', 'uSunD', 'uSunCol', 'uStars', 'uClouds', 'uTime', 'uCloudC']); } catch (e) { console.warn('sky shader', e); }
    try { GLOW = mk(GLOW_VS, GLOW_FS, ['uVP', 'uC', 'uRr', 'uUu', 'uSz', 'uCol', 'uAl']); } catch (e) { console.warn('glow shader', e); }
    try { SHADE = mk(GLOW_VS, SHADE_FS, ['uVP', 'uC', 'uRr', 'uUu', 'uSz', 'uAl']); } catch (e) { console.warn('shade shader', e); }
    gl.useProgram(prog);
    /** set a per-frame uniform in both programs (values are sent to the instanced one when it is first used in a frame) */
    const FU = new Map(); let fuSent = false;
    const setU = (k, name, v) => { k === 'uniformMatrix4fv' ? gl[k](U[name], false, v) : gl[k](U[name], v); if (IP) FU.set(name, [k, v]); };
    const triBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    const A = { p: gl.getAttribLocation(prog, 'aP'), n: gl.getAttribLocation(prog, 'aN'), c: gl.getAttribLocation(prog, 'aC') };
    let glows = [], camR = [1, 0, 0], camU = [0, 1, 0], t0 = performance.now();
    const mixing = () => PIC ? gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA) : gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); mixing();
    let bound = null;
    /* A mesh knows its box { centre, half size }. Whole worlds are sorted into squares, so that only the squares in sight are drawn. Small detailed things get
       lighter twins (made when first needed) for the distance and for their shadow. A world array with a list `put` holds models that stand in it (see push in
       models3d.js): each model is in memory once, however often it stands there. */
    const SQUARE = 32;
    const boxOf = (v, a, b) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let o = a; o < b; o += 9) for (let k = 0; k < 3; k++) { const q = v[o + k]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; } return [...lo.map((q, k) => (q + hi[k]) / 2), ...lo.map((q, k) => (hi[k] - q) / 2)]; };
    const mesh = data => {
      let v = data instanceof Float32Array ? data : new Float32Array(data); const m = { b: gl.createBuffer(), n: v.length / 9, box: boxOf(v, 0, v.length) }; m.r = Math.hypot(m.box[3], m.box[4], m.box[5]);
      if (m.n > 9000 && Math.max(m.box[3], m.box[5]) > SQUARE) v = squares(m, v); else if (m.n > 900 && m.r < 12) m.v = v;
      if (data.put && data.put.length) m.put = standing(GL3DModels.pieces(R, data.put));
      gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); bound = null; return m;
    };
    function squares(m, v) {
      const [cx, , cz, ex, , ez] = m.box, nx = Math.ceil(2 * ex / SQUARE) || 1, nz = Math.ceil(2 * ez / SQUARE) || 1, T = v.length / 27, key = new Uint32Array(T), end = new Uint32Array(nx * nz + 2), out = new Float32Array(v.length);
      for (let t = 0, o = 0; t < T; t++, o += 27) {
        const a = v[o], b = v[o + 9], c = v[o + 18], d = v[o + 2], e = v[o + 11], f = v[o + 20], i = Math.min(nx - 1, ((a + b + c) / 3 - cx + ex) / SQUARE | 0), j = Math.min(nz - 1, ((d + e + f) / 3 - cz + ez) / SQUARE | 0);
        key[t] = Math.max(a, b, c) - Math.min(a, b, c) > SQUARE || Math.max(d, e, f) - Math.min(d, e, f) > SQUARE ? 0 : 1 + j * nx + (j & 1 ? nx - 1 - i : i);   // 0: too wide for a square; rows run to and fro, so neighbours stay neighbours
        end[key[t] + 1]++;
      }
      for (let k = 1; k < end.length; k++) end[k] += end[k - 1];
      m.parts = []; for (let k = 0; k + 1 < end.length; k++) if (end[k + 1] > end[k]) m.parts.push({ first: end[k] * 3, n: (end[k + 1] - end[k]) * 3 });
      for (let t = 0; t < T; t++) { const to = end[key[t]]++ * 27, o = t * 27; for (let c = 0; c < 27; c++) out[to + c] = v[o + c]; }
      for (const p of m.parts) p.box = boxOf(out, p.first * 9, (p.first + p.n) * 9);
      return out;
    }
    /** is the box completely outside of what matrix A shows? */
    const hidden = (A, b) => { for (let i = 0; i < 3; i++) for (let s = -1; s < 2; s += 2) { const x = A[3] + s * A[i], y = A[7] + s * A[4 + i], z = A[11] + s * A[8 + i]; if (x * b[0] + y * b[1] + z * b[2] + A[15] + s * A[12 + i] + Math.abs(x) * b[3] + Math.abs(y) * b[4] + Math.abs(z) * b[5] < 0) return true; } return false; };
    /** draws the bound mesh, or the squares of it that matrix A shows */
    const drawSeen = (m, A) => {
      if (!m.parts) { if (!m.box || m.n < 900 || !hidden(A, m.box)) gl.drawArrays(gl.TRIANGLES, 0, m.n); return; }
      let a = 0, n = 0; for (const p of m.parts) if (!hidden(A, p.box)) { if (p.first === a + n) n += p.n; else { if (n) gl.drawArrays(gl.TRIANGLES, a, n); a = p.first; n = p.n; } } if (n) gl.drawArrays(gl.TRIANGLES, a, n);
    };
    /** lighter twins of a small detailed mesh: 1 with corners pulled together on a grid of 1/64 of its size, 2 of 1/16 */
    let twins = 0;
    function twin(m, k) {
      if (!m.lod) { if (!m.v) return m; m.lod = [m]; }
      if (!m.lod[k]) {
        if (twins++) return m.lod[k - 1] || m.lod[0];   // one a frame, so that nothing stutters
        const v = m.lod[0].v, w = thin(v, m.lod[0].r / (k > 1 ? 8 : 32)); m.lod[k] = w.length < v.length * 0.7 ? Object.assign(mesh(w), { v: null, lod: m.lod }) : m.lod[k - 1] || m.lod[0];
        if (m.lod[1] && m.lod[2]) m.lod[0].v = null;
      }
      return m.lod[k];
    }
    /** what to draw of mesh m with its middle at x y z and a reach of r: itself, a twin from further away (nobody sees the difference: less than a dot), null when it is out of sight */
    const planes = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0, 0]);
    let SEE = null;   // the matrix that decides what is in sight: the camera's, or that of R.front
    const lookWith = m => { SEE = m; planes.forEach((p, i) => { const s = i & 1 ? 1 : -1, k = i >> 1; for (let c = 0; c < 4; c++) p[c] = m[c * 4 + 3] + s * m[c * 4 + k]; const l = Math.hypot(p[0], p[1], p[2]) || 1; for (let c = 0; c < 4; c++) p[c] /= l; }); };
    const version = (m, x, y, z, r) => {
      for (const p of planes) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return null;
      if (!m.v && !m.lod) return m;
      const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]) / r; return d > (R.low ? 15 : 40) ? twin(m, 2) : d > (R.low ? 4 : 10) ? twin(m, 1) : m;
    };
    /** middle and reach of mesh m at place M */
    const where = [0, 0, 0, 0], locate = (m, M) => {
      const b = m.box; for (let i = 0; i < 3; i++) where[i] = M[i] * b[0] + M[4 + i] * b[1] + M[8 + i] * b[2] + M[12 + i];
      where[3] = m.r * Math.sqrt(Math.max(M[0] * M[0] + M[1] * M[1] + M[2] * M[2], M[4] * M[4] + M[5] * M[5] + M[6] * M[6], M[8] * M[8] + M[9] * M[9] + M[10] * M[10])); return where;
    };
    /** the models that stand in a world, sorted into squares */
    function standing(list) {
      const sq = new Map();
      for (const { m, M, c, e } of list) {
        const [x, y, z, r] = locate(m, M), k = Math.floor(x / SQUARE) + ',' + Math.floor(z / SQUARE), row = new Float32Array(16); fill(row, 0, M, c, e);
        let q = sq.get(k); if (!q) sq.set(k, q = { list: [], v: [] }); q.list.push({ m, row, x, y, z, r }); q.v.push(x - r, y - r, z - r, 0, 0, 0, 0, 0, 0, x + r, y + r, z + r, 0, 0, 0, 0, 0, 0);
      }
      return [...sq.values()].map(q => ({ list: q.list, box: boxOf(q.v, 0, q.v.length) }));
    }
    const bind = m => { if (bound === m) return; bound = m; gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.enableVertexAttribArray(A.p); gl.vertexAttribPointer(A.p, 3, gl.FLOAT, false, 36, 0); gl.enableVertexAttribArray(A.n); gl.vertexAttribPointer(A.n, 3, gl.FLOAT, false, 36, 12); gl.enableVertexAttribArray(A.c); gl.vertexAttribPointer(A.c, 3, gl.FLOAT, false, 36, 24); };
    const UC = { t0: NaN, t1: NaN, t2: NaN, a: NaN, e: NaN }, BOXM = I4();
    const CUBE = (() => { const a = []; pushBox(a, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]); return mesh(a); })();
    const CUBES = {}, plate = col => {   // the cube with a surface, for R.box(…, '#hex~planks') and R.cube
      const n = col.slice(col.indexOf('~') + 1); if (CUBES[n]) return CUBES[n]; const a = []; pushBox(a, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5, '#ffffff~' + n);
      for (let i = 0; i < a.length; i += 9) { const l = Math.hypot(a[i + 3], a[i + 4], a[i + 5]), k = l > 1.001 ? (l + 64) / l : 1; a[i + 3] *= k; a[i + 4] *= k; a[i + 5] *= k; } return CUBES[n] = mesh(a);
    };
    /* a cube with bevelled edges: characters and props catch light on their edges instead of looking like plain boxes */
    const RCUBE = (() => {
      const a = [], b = 0.09, h = 0.5, i = h - b, k = 1 / Math.SQRT2, q = 1 / Math.sqrt(3), W3 = [1, 1, 1];
      const pt = (ax, u, v, d) => { const p = [0, 0, 0]; p[ax] = d; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = v; return p; };
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const n = pt(ax, 0, 0, s), c = [[-i, -i], [i, -i], [i, i], [-i, i]].map(([u, v]) => pt(ax, u, v, s * h));
        tri(a, c[0], c[1], c[2], n, W3); tri(a, c[0], c[2], c[3], n, W3);
        for (const s2 of [-1, 1]) {   // the edge shared with the next axis
          const e = l => pt(ax, s2 * i, l, s * h), f = l => pt(ax, s2 * h, l, s * i), en = pt(ax, s2 * k, 0, s * k);
          tri(a, e(-i), e(i), f(i), en, W3); tri(a, e(-i), f(i), f(-i), en, W3);
        }
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(a, [x * h, y * i, z * i], [x * i, y * h, z * i], [x * i, y * i, z * h], [x * q, y * q, z * q], W3);
      return mesh(a);
    })();
    /* Sun shadows. Games draw straight away and keep no scene, so the engine remembers what was drawn in a frame and renders
       that from the sun's side at the start of the next one: shadows are one frame behind, which nobody can see. */
    const SMAP = 2048, SRS = {}, record = k => SRS[k] || (SRS[k] = { on: false, solo: [], many: new Map(), n: 0, mute: false }); let SR = record(''), SP = null, SI = null, SF = null, STEX = null, SMAT = I4();
    if (IP && gl.getExtension('WEBGL_depth_texture') && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096) try {
      const FD = 'precision mediump float;void main(){gl_FragColor=vec4(1.);}', link = (vs, names) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FD)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (const n of names) u[n] = gl.getUniformLocation(p, n); return { p, u, a: ['iX', 'iY', 'iZ'].map(n => gl.getAttribLocation(p, n)) }; };
      SP = link('attribute vec3 aP;uniform mat4 uSM;uniform mat4 uM;void main(){gl_Position=uSM*(uM*vec4(aP,1.));}', ['uSM', 'uM']);
      SI = link('attribute vec3 aP;attribute vec4 iX;attribute vec4 iY;attribute vec4 iZ;uniform mat4 uSM;void main(){vec4 p=vec4(aP,1.);gl_Position=uSM*vec4(dot(iX,p),dot(iY,p),dot(iZ,p),1.);}', ['uSM']);
      STEX = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, STEX); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, SMAP, SMAP, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGB565, SMAP, SMAP);
      SF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, SF); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, STEX, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('shadow buffer'); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } catch (e) { console.warn('sun shadows off', e); SF = null; gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    if (!STEX) { STEX = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, STEX); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); }
    const noteOne = (m, M) => { let r = SR.solo[SR.n]; if (!r) SR.solo[SR.n] = r = { m: null, M: new Float32Array(16) }; r.m = m; r.M.set(M); SR.n++; };
    /** forgets the copies that stand too far away to throw a shadow into the picture */
    const sift = (m, q, radius) => {
      const a = q.a, [x, y, z] = m.box; let n = 0;
      for (let i = 0; i < q.n; i++) {
        const o = i * 16, X = a[o] * x + a[o + 1] * y + a[o + 2] * z + a[o + 3], Y = a[o + 4] * x + a[o + 5] * y + a[o + 6] * z + a[o + 7], Z = a[o + 8] * x + a[o + 9] * y + a[o + 10] * z + a[o + 11];
        const s = 1 + m.r / radius * Math.sqrt(Math.max(a[o] * a[o] + a[o + 4] * a[o + 4] + a[o + 8] * a[o + 8], a[o + 1] * a[o + 1] + a[o + 5] * a[o + 5] + a[o + 9] * a[o + 9], a[o + 2] * a[o + 2] + a[o + 6] * a[o + 6] + a[o + 10] * a[o + 10]));
        if (Math.abs(SMAT[0] * X + SMAT[4] * Y + SMAT[8] * Z + SMAT[12]) > s || Math.abs(SMAT[1] * X + SMAT[5] * Y + SMAT[9] * Z + SMAT[13]) > s) continue;
        if (n !== i) a.copyWithin(n * 16, o, o + 16); n++;
      }
      q.n = n;
    };
    function sunPass(eye, f, sun, radius) {
      const l = Math.hypot(...sun), d = sun.map(v => v / l), r = Math.abs(d[1]) > 0.99 ? [1, 0, 0] : (() => { const k = Math.hypot(d[2], d[0]); return [d[2] / k, 0, -d[0] / k]; })(), u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
      const h = Math.hypot(f[0], f[2]) || 1, c = [eye[0] + f[0] / h * radius * 0.6, eye[1], eye[2] + f[2] / h * radius * 0.6], tx = 2 * radius / SMAP, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const cx = Math.round(dot(c, r) / tx) * tx, cy = Math.round(dot(c, u) / tx) * tx, cz = dot(c, d), k = 1 / radius, kz = 1 / 70;   // whole-texel steps: the edges do not crawl while the camera moves
      SMAT = new Float32Array([r[0] * k, u[0] * k, -d[0] * kz, 0, r[1] * k, u[1] * k, -d[1] * kz, 0, r[2] * k, u[2] * k, -d[2] * kz, 0, -cx * k, -cy * k, cz * kz, 1]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, SF); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, SMAP, SMAP); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); gl.disable(gl.CULL_FACE);
      for (const k2 of [A.p, A.n, A.c]) gl.disableVertexAttribArray(k2); gl.enableVertexAttribArray(0);
      gl.useProgram(SP.p); gl.uniformMatrix4fv(SP.u.uSM, false, SMAT);
      for (let i = 0; i < SR.n; i++) { const o = SR.solo[i]; if (!o.m.b) continue; const m = twin(o.m, 2); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.uniformMatrix4fv(SP.u.uM, false, o.M); drawSeen(m, mul(SMAT, o.M)); }
      gl.useProgram(SI.p); gl.uniformMatrix4fv(SI.u.uSM, false, SMAT); for (const a of SI.a) { gl.enableVertexAttribArray(a); ext.vertexAttribDivisorANGLE(a, 1); }
      for (const [o, q] of SR.many) { if (!o.b || !q.n) continue; const m = twin(o, 2); if (m.n > 300) sift(m, q, radius); if (!q.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, q.a.subarray(0, q.n * 16), gl.DYNAMIC_DRAW); SI.a.forEach((a, i) => gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 64, i * 16)); ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, m.n, q.n); }
      for (const a of SI.a) { ext.vertexAttribDivisorANGLE(a, 0); gl.disableVertexAttribArray(a); } gl.disableVertexAttribArray(0);
      gl.colorMask(true, true, true, true); gl.enable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(VX, VY, W, H); if (part) gl.enable(gl.SCISSOR_TEST); gl.useProgram(prog); bound = null;
    }
    const queues = new Map(), shadows = []; let queued = 0, flushArmed = false;
    const fill = (a, o, M, c, e) => { a[o] = M[0]; a[o + 1] = M[4]; a[o + 2] = M[8]; a[o + 3] = M[12]; a[o + 4] = M[1]; a[o + 5] = M[5]; a[o + 6] = M[9]; a[o + 7] = M[13]; a[o + 8] = M[2]; a[o + 9] = M[6]; a[o + 10] = M[10]; a[o + 11] = M[14]; a[o + 12] = c[0]; a[o + 13] = c[1]; a[o + 14] = c[2]; a[o + 15] = e; };
    /** room for k more copies in the list that `map` keeps for mesh m */
    const listOf = (map, m, k = 1) => { let Q = map.get(m); if (!Q) map.set(m, Q = { a: new Float32Array(64 * 16), n: 0 }); if ((Q.n + k) * 16 > Q.a.length) { const b = new Float32Array((Q.n + k) * 32); b.set(Q.a.subarray(0, Q.n * 16)); Q.a = b; } return Q; };
    const one = new Float32Array(16);
    const lay = (m, row) => {
      const Q = listOf(queues, m); Q.a.set(row, Q.n++ * 16);
      queued++; if (!flushArmed) { flushArmed = true; queueMicrotask(() => { flushArmed = false; flush(); }); }   // safety net for games that never call R.end()
    };
    /** one copy of m, whose middle is at x y z: drawn when in sight; close by but out of sight it still throws its shadow */
    const show = (m, row, x, y, z, r) => { const q = version(m, x, y, z, r); if (q) lay(q, row); else if (SR.on && !SR.mute && Math.hypot(x - eye[0], z - eye[2]) < 90 + r) { const Q = listOf(SR.many, m); Q.a.set(row, Q.n++ * 16); } };
    const enqueue = (m, M, c, e) => { fill(one, 0, M, c, e); if (m.n < 300 || !m.box) lay(m, one); else { const [x, y, z, r] = locate(m, M); show(m, one, x, y, z, r); } };
    function flush() {
      if (queued) {
        gl.useProgram(IP);
        if (!fuSent) { for (const [n, [k, v]] of FU) k === 'uniformMatrix4fv' ? gl[k](IU[n], false, v) : gl[k](IU[n], v); gl.uniform1f(IU.uA, 1); fuSent = true; }
        for (const k of [A.p, A.n, A.c]) gl.disableVertexAttribArray(k);
        for (const n in IA) { gl.enableVertexAttribArray(IA[n]); ext.vertexAttribDivisorANGLE(IA[n], n[0] === 'i' ? 1 : 0); }
        for (const [m, Q] of queues) {
          if (!Q.n) continue; if (!m.b) { Q.n = 0; continue; }
          gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.vertexAttribPointer(IA.aP, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(IA.aN, 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(IA.aC, 3, gl.FLOAT, false, 36, 24);
          gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, Q.a.subarray(0, Q.n * 16), gl.DYNAMIC_DRAW);
          if (SR.on && !SR.mute) { const q = listOf(SR.many, m, Q.n); q.a.set(Q.a.subarray(0, Q.n * 16), q.n * 16); q.n += Q.n; }
          gl.vertexAttribPointer(IA.iX, 4, gl.FLOAT, false, 64, 0); gl.vertexAttribPointer(IA.iY, 4, gl.FLOAT, false, 64, 16); gl.vertexAttribPointer(IA.iZ, 4, gl.FLOAT, false, 64, 32); gl.vertexAttribPointer(IA.iC, 4, gl.FLOAT, false, 64, 48);
          ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, m.n, Q.n); R.calls++; Q.n = 0;
        }
        for (const n in IA) { ext.vertexAttribDivisorANGLE(IA[n], 0); gl.disableVertexAttribArray(IA[n]); }
        queued = 0; bound = null; gl.useProgram(prog);
      }
      if (shadows.length) drawShadows(shadows.splice(0));
    }
    /** soft round spots on the ground: [x, y, z, r, alpha] each */
    function drawShadows(list) {
      if (!SHADE) return;
      gl.useProgram(SHADE.p); for (const k of [A.p, A.n, A.c]) gl.disableVertexAttribArray(k);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(SHADE.a); gl.vertexAttribPointer(SHADE.a, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
      gl.uniformMatrix4fv(SHADE.u.uVP, false, VP); gl.uniform3f(SHADE.u.uRr, 1, 0, 0); gl.uniform3f(SHADE.u.uUu, 0, 0, -1);
      const [f0, f1] = (R.env && R.env.fog) || [60, 200];
      for (const [x, y, z, r, a] of list) { const f = Math.min(1, Math.max(0, (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) - f0) / (f1 - f0))); if (f === 1) continue; gl.uniform3f(SHADE.u.uC, x, y + 0.02, z); gl.uniform1f(SHADE.u.uSz, r * 1.1); gl.uniform1f(SHADE.u.uAl, a * (1 - f)); gl.drawArrays(gl.TRIANGLES, 0, 6); R.calls++; }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true); gl.disableVertexAttribArray(SHADE.a); gl.useProgram(prog); bound = null;
    }
    const ID = I4(), WHITE = [1, 1, 1];
    let cw = 0, ch = 0, seenAt = -1e9; if (window.ResizeObserver) new ResizeObserver(() => { seenAt = -1e9; }).observe(canvas);   // asking the page for the size every frame makes it lay itself out every frame
    let VP = I4(), view = I4(), proj = I4(), W = 1, H = 1, VX = 0, VY = 0, part = null, eye = [0, 0, 0];
    const R = {
      gl, mesh, CUBE, RCUBE, calls: 0, flush,
      /** Low-End Mode: the game's own setting, the desktop's setting, or a slow phone detected by fx.js */
      get low() { return PIC ? false : R.quality === 'low' || !!(window.SJFX && SJFX.low); },
      resize() { if (PIC) { W = canvas.width; H = canvas.height; gl.viewport(0, 0, W, H); return; } const d = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.5) * (R.low ? Math.min(R.scale || 1, 0.62) : R.scale || 1); const t = performance.now(); if (t - seenAt > 250) { seenAt = t; cw = canvas.clientWidth; ch = canvas.clientHeight; } const w = Math.max(1, Math.round(cw * d)), h = Math.max(1, Math.round(ch * d)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } W = w; H = h; gl.viewport(0, 0, w, h); },
      /** cam: {eye:[x,y,z], yaw, pitch, fov, view:[x,y,w,h] = one player's share of a split screen, in parts of the canvas from its top left}; env: {sky:'#hex', fog:[near,far], sun:[x,y,z], sunCol, amb, lights:[{p,c,r}], flash:{p,d,c,range}} */
      begin(cam, env = {}) {
        flush(); R.calls = twins = 0; fuSent = false; R.resize(); R.env = env;
        part = cam.view; SR = record(part ? part.join() : ''); VX = VY = 0;   // each half of a split screen remembers its own frame for the shadows
        gl.disable(gl.SCISSOR_TEST);
        if (part) { const [x, y, w, h] = part, cw = W, ch = H; VX = Math.round(cw * x); VY = Math.round(ch * (1 - y - h)); W = Math.round(cw * w); H = Math.round(ch * h); gl.viewport(VX, VY, W, H); gl.scissor(VX, VY, W, H); gl.enable(gl.SCISSOR_TEST); }
        const sky = hex(env.sky || env.skyHorizon || '#87ceeb');
        PIC ? gl.clearColor(0, 0, 0, 0) : gl.clearColor(sky[0], sky[1], sky[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        eye = cam.eye; glows = []; const glossy = !R.low;
        { const y = cam.yaw || 0, p = cam.pitch || 0, f = dirOf(y, p), r = [Math.cos(y), 0, -Math.sin(y)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; camR = r; camU = u;
          // the painted sky (only when the game asks for it with env.skyTop)
          if (SKY && env.skyTop && !PIC) {
            const th = Math.tan((cam.fov || 1.1) / 2), asp = W / H, toC = v => typeof v === 'string' ? hex(v) : v;
            gl.useProgram(SKY.p); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
            for (const k of [A.p, A.n, A.c]) gl.disableVertexAttribArray(k);
            gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.enableVertexAttribArray(SKY.a); gl.vertexAttribPointer(SKY.a, 2, gl.FLOAT, false, 0, 0);
            const sd = env.sun || [0.4, 1, 0.3], sl = Math.hypot(...sd);
            gl.uniform3fv(SKY.u.uF, f); gl.uniform3fv(SKY.u.uR, r.map(v => v * th * asp)); gl.uniform3fv(SKY.u.uU, u.map(v => v * th));
            gl.uniform3fv(SKY.u.uTop, toC(env.skyTop)); gl.uniform3fv(SKY.u.uHor, toC(env.skyHorizon || env.sky || '#bfdbfe')); gl.uniform3fv(SKY.u.uGndC, toC(env.skyGround || env.skyHorizon || '#334155'));
            gl.uniform3fv(SKY.u.uSunD, sd.map(v => v / sl)); gl.uniform3fv(SKY.u.uSunCol, toC(env.sunGlow || [1, 0.92, 0.75])); gl.uniform1f(SKY.u.uStars, env.stars || 0); gl.uniform1f(SKY.u.uClouds, R.low ? 0 : (env.clouds || 0));
            gl.uniform1f(SKY.u.uTime, (performance.now() - t0) / 1000); gl.uniform3fv(SKY.u.uCloudC, toC(env.cloudCol || [1, 1, 1]));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.disableVertexAttribArray(SKY.a); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.useProgram(prog); bound = null;
          }
        }
        proj = persp(cam.fov || 1.1, W / H, cam.near || 0.1, cam.far || 400);
        view = chain(RX(-(cam.pitch || 0)), RY(-(cam.yaw || 0)), T(-eye[0], -eye[1], -eye[2]));
        VP = mul(proj, view); lookWith(VP);
        gl.uniformMatrix4fv(U.uVP, false, VP); if (IP) FU.set('uVP', ['uniformMatrix4fv', VP]);
        setU('uniform3fv', 'uCam', eye); setU('uniform3fv', 'uFC', env.fogCol ? (typeof env.fogCol === 'string' ? hex(env.fogCol) : env.fogCol) : sky);
        const hs = env.hemi ? env.hemi[0] : env.skyTop ? [1.12, 1.12, 1.18] : [1, 1, 1], hg = env.hemi ? env.hemi[1] : env.skyTop ? [0.72, 0.68, 0.62] : [1, 1, 1];
        setU('uniform3fv', 'uHS', hs); setU('uniform3fv', 'uHG', hg); setU('uniform1f', 'uSpec', env.spec == null ? 0.18 : env.spec); setU('uniform1f', 'uRim', env.rim == null ? (env.skyTop ? 0.35 : 0) : env.rim);
        setU('uniform2fv', 'uFog', env.fog || [60, 200]);
        const col3 = v => typeof v === 'string' ? hex(v) : v, eh = col3(env.skyHorizon || env.sky || '#87ceeb');   // what shiny things mirror: the game's own sky
        setU('uniform3fv', 'uEH', eh); setU('uniform3fv', 'uER', col3(env.skyTop || env.sky || '#87ceeb')); setU('uniform3fv', 'uEG', env.skyGround ? col3(env.skyGround) : eh.map(v => v * 0.45)); setU('uniform1f', 'uHQ', glossy ? 1 : 0);
        { const sc = env.sunCol ? col3(env.sunCol) : [0.65, 0.62, 0.55], want = !!(SF && env.skyTop && env.sunShadow !== false && glossy && Math.max(...sc) > 0.2), rad = env.shadowRadius || 34;
          if (want && SR.on) sunPass(eye, dirOf(cam.yaw || 0, 0), env.sun || [0.4, 1, 0.3], rad);
          setU('uniform2fv', 'uSh', want && SR.on ? [0.85, 1 / SMAP] : [0, 0]); setU('uniformMatrix4fv', 'uSM', SMAT); setU('uniform1i', 'uMap', 0); setU('uniform1i', 'uDet', 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, DTEX[0]); setU('uniform1i', 'uGrd', 2); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, DTEX[1]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, STEX);
          SR.on = want; SR.n = 0; for (const [m, q] of SR.many) if (m.b) q.n = 0; else SR.many.delete(m); R.sunShadows = want; }
        const sd = env.sun || [0.4, 1, 0.3], sl = Math.hypot(...sd); setU('uniform3fv', 'uSun', sd.map(v => v / sl));
        setU('uniform3fv', 'uSunC', env.sunCol ? (typeof env.sunCol === 'string' ? hex(env.sunCol) : env.sunCol) : [0.65, 0.62, 0.55]);
        setU('uniform3fv', 'uAmb', env.amb ? (typeof env.amb === 'string' ? hex(env.amb) : env.amb) : [0.42, 0.44, 0.5]);
        const LP = new Float32Array(24), LC = new Float32Array(18);
        // nearest lights first
        const ls = (env.lights || []).slice().sort((a, b) => dist2(a.p, eye) - dist2(b.p, eye)).slice(0, R.low ? Math.min(3, R.maxLights == null ? 3 : R.maxLights) : R.maxLights == null ? 6 : R.maxLights);
        ls.forEach((l, i) => { LP.set([l.p[0], l.p[1], l.p[2], l.r || 8], i * 4); LC.set(typeof l.c === 'string' ? hex(l.c) : l.c, i * 3); });
        setU('uniform4fv', 'uLP', LP); setU('uniform3fv', 'uLC', LC);
        const f = env.flash;
        if (f) { setU('uniform3fv', 'uFP', f.p); const dl = Math.hypot(...f.d) || 1; setU('uniform3fv', 'uFD', f.d.map(v => v / dl)); setU('uniform4fv', 'uFL', [...(f.c || [1, 0.95, 0.8]), f.range || 22]); }
        else setU('uniform4fv', 'uFL', [0, 0, 0, 0]);
        gl.disable(gl.BLEND); gl.depthMask(true);
      },
      draw(m, model = ID, tint = WHITE, alpha = 1, emit = 0) {
        if (alpha < 1) flush();   // see-through things need everything solid behind them drawn first
        const whole = m; if (m.n > 300 && m.box) { const [x, y, z, r] = locate(m, model); m = version(m, x, y, z, r); }
        if (SR.on && !SR.mute && alpha >= 1 && emit < 0.6 && !whole.noShadow) noteOne(whole, model);
        if (whole.put) for (const q of whole.put) if (!hidden(SEE, q.box) || (SR.on && Math.hypot(q.box[0] - eye[0], q.box[2] - eye[2]) < 90 + SQUARE)) for (const o of q.list) show(o.m, o.row, o.x, o.y, o.z, o.r);
        if (!m) return; bind(m); R.calls++;
        gl.uniformMatrix4fv(U.uM, false, model);
        // only send what changed since the last draw (most props share colours/alpha)
        const tc = typeof tint === 'string' ? hex(tint) : tint;
        if (tc[0] !== UC.t0 || tc[1] !== UC.t1 || tc[2] !== UC.t2) { gl.uniform3fv(U.uT, tc); UC.t0 = tc[0]; UC.t1 = tc[1]; UC.t2 = tc[2]; }
        if (alpha !== UC.a) { gl.uniform1f(U.uA, alpha); UC.a = alpha; }
        if (emit !== UC.e) { gl.uniform1f(U.uE, emit); UC.e = emit; }
        if (alpha < 1) { gl.enable(gl.BLEND); gl.depthMask(false); }
        drawSeen(m, mul(SEE, model));
        if (alpha < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
      },
      /** release a mesh's GPU memory (it can't be drawn afterwards) */
      free(m) { if (m && m.b) { gl.deleteBuffer(m.b); m.b = m.v = null; m.n = 0; bound = null; const l = m.lod; m.lod = null; if (l) l.forEach(R.free); } },
      cube(model, col, alpha = 1, emit = 0) { const C = typeof col === 'string' && col.length > 7 ? plate(col) : CUBE; if (IP && alpha >= 1) enqueue(C, model, typeof col === 'string' ? hex(col) : col || WHITE, emit); else R.draw(C, model, col, alpha, emit); },
      /** a cube with bevelled edges (plain in Low-End Mode) */
      rcube(model, col, alpha = 1, emit = 0, part = 'u_body') { const m = R.low ? CUBE : (window.GL3DModels && GL3DModels.unit(R, part)) || RCUBE; if (IP && alpha >= 1) enqueue(m, model, typeof col === 'string' ? hex(col) : col || WHITE, emit); else R.draw(m, model, col, alpha, emit); },
      /** many copies of one mesh in a single call (falls back to one call each) */
      copies(m, model, tint = WHITE, emit = 0) { if (!m) return; if (IP) enqueue(m, model, typeof tint === 'string' ? hex(tint) : tint, emit); else R.draw(m, model, tint, 1, emit); },
      /** axis-aligned box by corners (handy for props that move) */
      box(x0, y0, z0, x1, y1, z1, col, alpha, emit) { const m = BOXM; m[0] = x1 - x0; m[5] = y1 - y0; m[10] = z1 - z0; m[12] = (x0 + x1) / 2; m[13] = (y0 + y1) / 2; m[14] = (z0 + z1) / 2; R.cube(m, col, alpha, emit); },
      /** a soft glowing sprite at p (drawn in R.end(), added on top) */
      glow(p, size, col, alpha = 1, smoke) { if (GLOW && R.quality !== 'off') glows.push([p, size, typeof col === 'string' ? hex(col) : col, alpha, smoke]); },   // smoke: covers what is behind it instead of shining
      /** a soft round shadow on the ground at (x, y, z) */
      shadow(x, y, z, r = 0.5, alpha = 0.35) { if (SR.on) alpha *= 0.45; if (IP) { shadows.push([x, y, z, r, alpha]); if (!queued && !flushArmed) { flushArmed = true; queueMicrotask(() => { flushArmed = false; flush(); }); } } else drawShadows([[x, y, z, r, alpha]]); },
      /** finish the frame: draws the glow sprites */
      end() {
        flush(); if (window.GL3DModels && !PIC) GL3DModels.sky(R, glows, eye, camR);
        if (!GLOW || !glows.length) return;
        gl.useProgram(GLOW.p); for (const k of [A.p, A.n, A.c]) gl.disableVertexAttribArray(k);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(GLOW.a); gl.vertexAttribPointer(GLOW.a, 2, gl.FLOAT, false, 0, 0);
        gl.enable(gl.BLEND); gl.depthMask(false);
        gl.uniformMatrix4fv(GLOW.u.uVP, false, VP); gl.uniform3fv(GLOW.u.uRr, camR); gl.uniform3fv(GLOW.u.uUu, camU);
        for (const [p, sz, c, a, smoke] of glows) { gl.blendFunc(gl.ONE, smoke ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); gl.uniform3fv(GLOW.u.uC, p); gl.uniform1f(GLOW.u.uSz, sz); gl.uniform3fv(GLOW.u.uCol, c); gl.uniform1f(GLOW.u.uAl, a); gl.drawArrays(gl.TRIANGLES, 0, 6); R.calls++; }
        mixing(); gl.disable(gl.BLEND); gl.depthMask(true); gl.disableVertexAttribArray(GLOW.a); gl.useProgram(prog); bound = null; glows = [];
      },
      /** what is drawn from here to the end of the frame lies in front of the world (never clips into walls) and throws no shadow: things in your own hands.
          fov: they keep their size when the camera zooms */
      front(fov) {
        flush(); gl.clear(gl.DEPTH_BUFFER_BIT); const rec = SR; rec.mute = true;
        if (fov) { const m = mul(persp(fov, W / H, 0.05, 50), view); lookWith(m); gl.uniformMatrix4fv(U.uVP, false, m); if (IP) { FU.set('uVP', ['uniformMatrix4fv', m]); fuSent = false; } }
        queueMicrotask(() => { flush(); rec.mute = false; });
      },
      /** first-person view model: your arm (and what you hold) in front of the camera. swing 0..1, bob = walk phase.
          o.item = { m: model, at, s, y, z, tint, tint2, emit, lie, thrust, pack }: at 'up' = a tool standing in the fist (default), 'gun' = its grip in the fist and the barrel ahead,
          'aim' = a stick pointing ahead (flashlight, spear), 'hang' = hangs from the hand (lantern); lie = the model lies along -z and has to stand; thrust = stabs instead of chopping;
          pack = fetched if the model is not there yet. The same item works in person(…, { item }). o.hold … = the simple bar that stands in for it */
      viewModel(cam, o = {}) {
        const sw = o.swing ? Math.sin(Math.min(1, o.swing) * Math.PI) : 0, bob = o.walk ? Math.sin(o.walk * 2) * 0.025 * (o.speed || 0) : 0;
        const it = o.item && window.GL3DModels && GL3DModels.has(o.item.m) ? o.item : null, at = it ? it.at : '', aim = at === 'aim', gun = at === 'gun', stab = it && it.thrust ? sw : 0, kick = gun ? sw - stab : 0, chop = sw - stab - kick;
        if (o.item && !it && o.item.pack && !R.low && window.GL3DModels) GL3DModels.load(o.item.pack);
        const base = chain(T(cam.eye[0], cam.eye[1], cam.eye[2]), RY(cam.yaw || 0), RX(cam.pitch || 0), T((gun ? 0.24 : 0.32) - stab * 0.1, (at === 'hang' ? -0.1 : gun || aim ? -0.24 : -0.3) + bob - chop * 0.05 + stab * 0.04 + kick * 0.03, -0.55 - stab * 0.35 + kick * 0.09), RX(0.25 - chop * 1.2 - stab * 0.12 + kick * 0.22), RY((gun ? 0 : at === 'hang' ? 0.5 : -0.15) + chop * 0.6 + stab * 0.1));
        R.front();
        const grip = !R.low && window.GL3DPeople ? GL3DPeople.forearm(R, mul(base, chain(T(0, -0.02, 0.152), RX(Math.PI / 2 - (aim ? 0.35 : 0)))), o.sleeve || '#3b82f6', o.skin || '#f8c9a0', aim ? 0.95 : 0, true, mul(T(cam.eye[0], cam.eye[1], cam.eye[2]), chain(RY(cam.yaw || 0), RX(cam.pitch || 0), T(0.3, -0.42, 0.24))).slice(12, 15)) : null;
        if (!grip) {
          R.cube(mul(base, chain(T(0, 0, 0.05), S(0.13, 0.13, 0.45))), o.sleeve || [0.23, 0.51, 0.96]);
          R.cube(mul(base, chain(T(0, 0, -0.2), S(0.12, 0.12, 0.12))), o.skin || [0.97, 0.79, 0.63]);
        }
        if (it) {
          const g = grip || mul(base, T(0, 0.02, -0.2)), k = it.s || 1;
          const m = it.at === 'hang' ? chain(T(g[12], g[13], g[14]), RY(cam.yaw || 0), RZ(bob * 2), T(0, it.y || -0.46, 0), S(k, k, k)) : gun ? chain(T(g[12], g[13], g[14]), RY(cam.yaw || 0), RX((cam.pitch || 0) + kick * 0.22), RY(0.03), S(k, k, k)) : chain(g, aim || it.lie ? RX(Math.PI / 2) : T(0, 0, 0), T(0, it.y || 0, it.z || 0), S(k, k, k));
          if (GL3DModels.draw(R, it.m, m, it)) return;
        }
        if (o.hold) { const k = o.holdLen || 0.55; R.cube(mul(base, chain(T(0, 0.05, -0.27 - k / 2), S(0.07, 0.07, k))), o.hold, 1, o.holdGlow || 0); if (o.holdHead) R.cube(mul(base, chain(T(0, 0.1, -0.27 - k), S(...o.holdHead))), o.holdHeadCol || o.hold, 1, o.holdGlow || 0); }
      },
      /** world point → {x, y, z(depth), vis} in CSS pixels of the canvas */
      project(p) {
        const m = VP, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
        if (w <= 0.01) return { vis: false };
        return { x: (VX + (x / w * 0.5 + 0.5) * W) / canvas.width * canvas.clientWidth, y: (canvas.height - VY - (y / w * 0.5 + 0.5) * H) / canvas.height * canvas.clientHeight, z: w, vis: Math.abs(x / w) < 1.1 && Math.abs(y / w) < 1.1 };
      },
      /** a SanjivramOS character as boxes. anim = {walk: phase (0 = still), speed 0..1, swing 0..1 (arm attack), hold: '#hex' item colour, item: a model in the hand (see viewModel), sit, lie} */
      person(look, x, y, z, yaw, anim = {}) {
        const L = Object.assign({ skin: '#f8c9a0', hair: '#4a2f1d', eye: '#1f2937', shirt: '#3b82f6', shirt2: '#f1f5f9', pants: '#334155', shoes: '#111827', hatColor: '#ef4444', accColor: '#111827', heldColor: '#9ca3af', petColor: '#f97316', markColor: '#ef4444', hairStyle: 0, hat: 0, acc: 0, body: 1, shirtStyle: 0, held: 0, pet: 0, faceMark: 0 }, look || {});
        const tm = performance.now() / 1000, CU = sl => window.SJLook && SJLook.custom ? SJLook.custom(L, sl) : null;
        const cS = window.SJLook && SJLook.cloth ? SJLook.cloth(L, 'shirt') : null, cP = window.SJLook && SJLook.cloth ? SJLook.cloth(L, 'pants') : null;
        if (cS) L.shirtStyle = 99;
        const k = anim.scale || 1, bw = [0.82, 1, 1.15][L.body] || 1;
        if (anim.shadow !== false) R.shadow(x, anim.groundY == null ? y : anim.groundY, z, 0.42 * k * bw, anim.groundY != null ? clamp01(0.38 - (y - anim.groundY) * 0.08) : 0.38);
        // anim.slide (0…1): a feet-first parkour slide — hips drop, legs shoot forward, body leans back, one hand trails
        const sl = clamp01(anim.slide || 0), lean = sl * 1.05, sit = clamp01(anim.sit || 0);   // sit: legs forward, hands on a steering wheel (karts)
        let base = chain(T(x, y - 0.52 * sl * k, z), RY(yaw), S(k, k, k));
        if (anim.lie) { const l = Math.min(1, +anim.lie); base = chain(base, T(0, 0.19 * l, -0.9 * l), RX(Math.PI / 2 * l)); }   // 1 = flat on the back, less = falling
        const P = (tx, ty, tz, sx, sy, sz, col, rot, part) => R.rcube(rot ? chain(base, T(tx, ty, tz), rot, T(0, -sy / 2, 0), S(sx, sy, sz)) : chain(base, T(tx, ty, tz), S(sx, sy, sz)), col, 1, 0, part || (rot && sy > 0.5 && sx < 0.3 ? 'u_limb' : 'u_body'));
        /* your own pixel items as boxes: one box per run of same-coloured pixels; m = centre of the picture, size = its width */
        const vox = (it, m, size, depth) => { const rs = window.SJLook && SJLook.runs(it); if (!rs) return; const u = size / 16; for (const r of rs) R.cube(chain(m, T((8 - r.x - r.w / 2) * u, (7.5 - r.y) * u, 0), S(r.w * u, u, depth)), r.c); };
        if (!R.low && window.GL3DPeople && window.GL3DModels && GL3DPeople.draw(R, L, base, { tm, bw, sl, sit, x, y, z, anim, vox, CU, cS, cP, far: Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > 13 * k })) return;   // the modelled figure, people3d.js
        const sw = Math.sin(anim.walk || 0) * 0.7 * (anim.speed == null ? 1 : anim.speed) * (1 - sl);
        // legs swing from the hip; shoes ride on the leg (+x = rotation brings the foot forward, i.e. towards -z)
        for (const [sx, a] of [[-0.13, sw + 1.5 * sl + 1.45 * sit], [0.13, -sw + 1.2 * sl + 1.45 * sit]]) {
          P(sx * bw, 0.8, 0, 0.22 * bw, 0.7, 0.24, L.pants, RX(a));
          R.rcube(chain(base, T(sx * bw, 0.8, 0), RX(a), T(0, -0.73, -0.05), S(0.24 * bw, 0.14, 0.34)), L.shoes);
          if (cP) { const lf = chain(base, T(sx * bw, 0.8, 0), RX(a)), cw = 0.22 * bw / 4, chh = 0.7 / 8; for (const r of SJLook.clothRuns(cP, 4, 8, sx > 0 ? 0 : 0.5, sx > 0 ? 0.5 : 1)) R.cube(chain(lf, T((2 - r.x - r.w / 2) * cw, -(r.y + 0.5) * chh, -0.122), S(r.w * cw, chh, 0.01)), r.c); }
        }
        if (sl) base = chain(base, T(0, 0.8, 0), RX(lean), T(0, -0.8, 0));   // everything above the hips leans back
        // torso (breathes a little while standing still)
        const idle = !(anim.walk && (anim.speed == null || anim.speed > 0.05)) && !sl && !sit ? 1 : 0, br = idle * Math.sin(tm * 2.1 + x + z) * 0.012;
        P(0, 1.13, 0, 0.5 * bw * (1 + br), 0.66, 0.3 * (1 + br * 2), L.shirt);
        if (cS) { const cw = 0.5 * bw / 8, chh = 0.66 / 8; for (const r of SJLook.clothRuns(cS, 8, 8)) R.cube(chain(base, T((4 - r.x - r.w / 2) * cw, 1.46 - (r.y + 0.5) * chh, -0.152), S(r.w * cw, chh, 0.01)), r.c); }
        if (L.shirtStyle === 3) for (let i = 0; i < 2; i++) P(0, 0.98 + i * 0.22, 0, 0.51 * bw, 0.07, 0.31, L.shirt2);
        if (L.shirtStyle === 2 || L.shirtStyle === 4) P(0, 1.13, -0.152, 0.12, 0.64, 0.02, L.shirt2);
        if (L.shirtStyle === 5) P(0, 1.2, -0.16, 0.42 * bw, 0.4, 0.04, L.shirt2);
        if (L.shirtStyle === 6) { P(0, 1.3, -0.152, 0.16, 0.3, 0.02, '#f8fafc'); P(0, 1.25, -0.16, 0.06, 0.3, 0.02, L.shirt2); }
        if (L.shirtStyle === 7) P(0, 0.72, 0, 0.62 * bw, 0.36, 0.44, L.shirt);
        if (L.shirtStyle === 8) { P(0, 1.02, -0.155, 0.4 * bw, 0.44, 0.02, L.pants); P(-0.16 * bw, 1.3, -0.155, 0.06, 0.3, 0.02, L.pants); P(0.16 * bw, 1.3, -0.155, 0.06, 0.3, 0.02, L.pants); }
        if (L.shirtStyle === 10 || L.shirtStyle === 12) P(0, 1.25, 0, 0.51 * bw, 0.1, 0.31, L.shirt2);
        if (L.shirtStyle === 11) P(0, 0.58, 0, 0.56 * bw, 0.66, 0.36, L.shirt);
        if (L.shirtStyle === 13) { P(0, 1.03, 0, 0.53 * bw, 0.88, 0.33, '#f1f5f9'); P(0, 1.13, -0.168, 0.14, 0.64, 0.01, L.shirt); }
        if (L.acc === 7) for (const sx of [-1, 1]) R.cube(chain(base, T(sx * 0.32, 1.3, 0.2), RY(sx * (0.5 + Math.sin(tm * 6) * 0.15)), RZ ? RZ(sx * -0.3) : I4(), S(0.5, 0.42, 0.03)), L.accColor);
        if (L.acc === 8) P(0, 1.43, -0.165, 0.18, 0.08, 0.02, L.accColor);
        if (L.acc === 9) P(0, 1.18, -0.165, 0.07, 0.38, 0.02, L.accColor);
        if (L.acc === 10) { P(0, 1.4, -0.16, 0.3, 0.03, 0.02, '#facc15'); P(0, 1.33, -0.165, 0.07, 0.08, 0.02, L.accColor); }
        if (L.acc === 13) { P(-0.11, 1.15, 0.23, 0.15, 0.44, 0.15, '#9ca3af'); P(0.11, 1.15, 0.23, 0.15, 0.44, 0.15, '#9ca3af'); }
        if (L.acc === 14) P(0, 0.78, 0.18, 0.08, 0.08, 0.45, L.accColor, RX(0.7 + Math.sin(tm * 4) * 0.15));
        { const cb = CU('back'); if (cb) vox(cb, chain(base, T(0, 1.2, 0.2)), 1.1, 0.05); const bd = CU('badge'); if (bd) vox(bd, chain(base, T(0.08 * bw, 1.25, -0.16)), 0.22, 0.02); }
        if (L.acc === 5) P(0, 1.13, 0.22, 0.38, 0.46, 0.16, L.accColor);
        if (L.acc === 6) P(0, 0.98, 0.19, 0.5 * bw, 0.9, 0.04, L.accColor, RX(0.12 + Math.abs(sw) * 0.2));
        if (L.acc === 4) P(0, 1.43, 0, 0.54 * bw, 0.1, 0.34, L.accColor);
        // arms (right arm swings for attacks)
        const armCol = [0, 4, 9, 12].includes(L.shirtStyle) ? L.skin : L.shirtStyle === 13 ? '#f1f5f9' : L.shirt, lookHeld = !anim.hold && !anim.noHeld && (L.held || CU('held'));
        // arms swing opposite to the legs; the right arm raises (+x rotation = forward) to hold or swing
        const atk = ((anim.swing ? 2.4 - anim.swing * 2.9 : anim.hold ? 0.55 : lookHeld ? 0.35 + sw * 0.2 : sw * 0.9) * (1 - sl) + 0.6 * sl) * (1 - sit) + (1.05 + (anim.steer || 0) * 0.25) * sit;   // sliding: this arm forward for balance
        P(-0.33 * bw, 1.42, 0, 0.16, 0.62, 0.18, armCol, RX((-sw * 0.9 - 1.3 * sl) * (1 - sit) + (1.05 - (anim.steer || 0) * 0.25) * sit));   // …and this hand trails along the roof
        P(0.33 * bw, 1.42, 0, 0.16, 0.62, 0.18, armCol, RX(atk));
        if (anim.hold) R.cube(chain(base, T(0.33 * bw, 1.42, 0), RX(atk), T(0, -0.62, -0.2), S(0.08, 0.08, 0.5)), anim.hold, 1, anim.holdGlow || 0);
        else if (lookHeld) {
          const hb = chain(base, T(0.33 * bw, 1.42, 0), RX(atk), T(0, -0.62, 0), RX(-atk)), Q = (tx, ty, tz, sx, sy, sz, col, g) => R.cube(chain(hb, T(tx, ty, tz), S(sx, sy, sz)), col, 1, g || 0), c = L.heldColor, ci = CU('held');
          if (ci) vox(ci, chain(hb, RY(Math.PI / 2), T(0, 0.24, 0)), 0.8, 0.05);
          else switch (L.held) {
            case 1: Q(0, 0.48, -0.05, 0.04, 0.8, 0.1, '#e5e7eb'); Q(0, 0.06, -0.05, 0.06, 0.05, 0.3, c); Q(0, -0.04, -0.05, 0.05, 0.14, 0.05, '#78350f'); break;
            case 2: Q(0, 0.2, -0.05, 0.04, 0.5, 0.04, '#3f2a1d'); Q(0, 0.5, -0.05, 0.12, 0.12, 0.12, c, 0.8); break;
            case 3: Q(0.1, 0.05, -0.05, 0.05, 0.45, 0.4, c); Q(0.13, 0.05, -0.05, 0.02, 0.2, 0.2, '#f8fafc'); break;
            case 4: Q(0, 0.6, 0, 0.01, 1.2, 0.01, '#e5e7eb'); Q(0, 1.3, 0, 0.32, 0.38, 0.32, c); break;
            case 5: Q(0, 0.1, -0.1, 0.1, 0.4, 0.32, c); Q(0, 0.5, -0.1, 0.05, 0.5, 0.06, '#78350f'); break;
            case 6: Q(0, 0.02, 0, 0.1, 0.16, 0.1, '#d97706'); Q(0, 0.16, 0, 0.14, 0.14, 0.14, c); break;
            case 7: Q(0, 0.6, 0, 0.03, 1.3, 0.03, '#9ca3af'); Q(0, 1.05, -0.2, 0.02, 0.28, 0.38, c); break;
            case 8: Q(0, 0.2, 0, 0.06, 0.5, 0.06, '#78350f'); Q(0, 0.5, 0, 0.12, 0.16 + Math.sin(tm * 18) * 0.03, 0.12, '#f97316', 1); break;
            case 9: Q(0, 0.05, -0.05, 0.03, 0.2, 0.12, c); break;
            case 10: Q(0, 0.6, 0, 0.03, 1.2, 0.03, '#334155'); Q(0, 1.2, 0, 0.9, 0.06, 0.9, c); Q(0, 1.26, 0, 0.5, 0.06, 0.5, c); break;
            case 11: Q(0, 0.25, 0, 0.05, 0.55, 0.05, '#92400e'); Q(0, 0.55, 0, 0.14, 0.14, 0.32, c); break;
            case 12: Q(0, 0.1, -0.15, 0.04, 0.7, 0.04, c); Q(0, 0.1, -0.05, 0.01, 0.6, 0.01, '#e5e7eb'); break;
            case 13: Q(0, 0.2, 0, 0.02, 0.4, 0.02, '#f8fafc'); Q(0, 0.45, 0, 0.04, 0.2, 0.2, c); break;
            case 14: R.cube(chain(hb, RX(0.6), T(0, 0.7, 0), S(0.03, 1.5, 0.03)), '#78350f'); break;
          }
        }
        // head
        const hy = 1.72;
        P(0, hy, 0, 0.44, 0.42, 0.42, L.skin, null, 'u_head');
        { const bl = (tm * 0.27 + Math.abs(x) * 0.13) % 1 < 0.035 ? 0.015 : 0.07; P(-0.09, hy + 0.02, -0.212, 0.06, bl, 0.01, L.eye); P(0.09, hy + 0.02, -0.212, 0.06, bl, 0.01, L.eye); }
        P(0, hy - 0.11, -0.212, 0.12, 0.03, 0.01, '#7f1d1d');
        if (L.acc === 1 || L.acc === 2) P(0, hy + 0.02, -0.22, 0.36, 0.09, 0.02, L.acc === 2 ? '#0a0a0a' : L.accColor);
        if (L.acc === 3) P(0, hy - 0.1, -0.22, 0.4, 0.16, 0.02, L.accColor);
        if (L.acc === 11) P(-0.09, hy + 0.02, -0.22, 0.11, 0.11, 0.02, '#0a0a0a');
        if (L.acc === 12) P(0.09, hy + 0.02, -0.22, 0.11, 0.11, 0.015, '#facc15');
        if (L.acc === 15) { P(-0.23, hy - 0.1, 0, 0.03, 0.07, 0.03, L.accColor); P(0.23, hy - 0.1, 0, 0.03, 0.07, 0.03, L.accColor); }
        if (L.faceMark === 2) { P(-0.14, hy - 0.06, -0.213, 0.08, 0.04, 0.01, '#f9a8d4'); P(0.14, hy - 0.06, -0.213, 0.08, 0.04, 0.01, '#f9a8d4'); }
        if (L.faceMark === 3) P(0, hy - 0.075, -0.216, 0.18, 0.04, 0.01, L.hair);
        if (L.faceMark === 4) { P(0, hy - 0.17, -0.1, 0.46, 0.14, 0.26, L.hair); P(0, hy - 0.075, -0.216, 0.18, 0.04, 0.01, L.hair); }
        if (L.faceMark === 7) { P(-0.15, hy - 0.05, -0.213, 0.1, 0.025, 0.01, L.markColor); P(0.15, hy - 0.05, -0.213, 0.1, 0.025, 0.01, L.markColor); }
        { const cf = CU('face'); if (cf) vox(cf, chain(base, T(0, hy, -0.218)), 0.46, 0.01); }
        if (L.hairStyle !== 7) {
          P(0, hy + 0.24, 0.01, 0.47, 0.1, 0.45, L.hair);
          if ([2, 3, 8].includes(L.hairStyle)) P(0, hy - 0.05, 0.19, 0.47, 0.52, 0.1, L.hair);
          if (L.hairStyle === 1 || L.hairStyle === 4) P(0, hy + 0.34, 0, L.hairStyle === 4 ? 0.1 : 0.4, 0.14, 0.36, L.hair);
          if (L.hairStyle === 5) P(0, hy + 0.36, 0.08, 0.18, 0.16, 0.18, L.hair);
          if (L.hairStyle === 6) P(0, hy + 0.3, 0, 0.52, 0.14, 0.5, L.hair);
          if (L.hairStyle === 8) P(0, hy - 0.08, 0.3, 0.12, 0.4, 0.12, L.hair);
          if (L.hairStyle === 10) P(0, hy + 0.12, 0.08, 0.64, 0.6, 0.52, L.hair);
          if (L.hairStyle === 11) { P(-0.2, hy - 0.22, 0.14, 0.08, 0.5, 0.08, L.hair); P(0.2, hy - 0.22, 0.14, 0.08, 0.5, 0.08, L.hair); }
          if (L.hairStyle === 12) { P(-0.3, hy + 0.06, 0.08, 0.15, 0.3, 0.15, L.hair); P(0.3, hy + 0.06, 0.08, 0.15, 0.3, 0.15, L.hair); }
          if (L.hairStyle === 13) P(0, hy + 0.36, 0, 0.46, 0.22, 0.44, L.hair);
          if (L.hairStyle === 14) { P(-0.1, hy + 0.32, 0.02, 0.2, 0.12, 0.3, L.hair, RZ ? RZ(0.4) : null); P(0.12, hy + 0.33, -0.04, 0.2, 0.12, 0.3, L.hair, RX(0.4)); }
          if (L.hairStyle === 15) P(0, hy - 0.12, 0.19, 0.5, 0.66, 0.1, L.hair);
        }
        switch (L.hat) {
          case 1: P(0, hy + 0.3, 0.02, 0.48, 0.14, 0.46, L.hatColor); P(0, hy + 0.25, -0.28, 0.42, 0.04, 0.18, L.hatColor); break;
          case 2: P(0, hy + 0.3, 0, 0.5, 0.2, 0.48, L.hatColor); break;
          case 3: P(0, hy + 0.32, 0, 0.4, 0.16, 0.4, '#facc15'); break;
          case 4: P(0, hy + 0.24, 0, 0.6, 0.04, 0.6, '#111827'); P(0, hy + 0.46, 0, 0.38, 0.42, 0.38, '#111827'); break;
          case 5: P(0, hy + 0.12, 0, 0.47, 0.07, 0.47, L.hatColor); break;
          case 6: P(0, hy + 0.08, 0.02, 0.5, 0.56, 0.5, L.hatColor); P(0, hy + 0.02, -0.25, 0.36, 0.14, 0.02, '#7dd3fc'); break;
          case 7: R.cube(chain(base, T(0, hy + 0.5, 0), RY(Math.PI / 4), S(0.32, 0.6, 0.32)), L.hatColor); P(0, hy + 0.24, 0, 0.6, 0.05, 0.6, L.hatColor); break;
          case 9: P(0, hy + 0.24, 0, 0.84, 0.04, 0.84, L.hatColor); P(0, hy + 0.36, 0, 0.42, 0.22, 0.42, L.hatColor); break;
          case 10: P(0, hy + 0.32, 0, 0.66, 0.2, 0.32, '#111827'); P(0, hy + 0.32, -0.165, 0.08, 0.08, 0.01, '#f8fafc'); break;
          case 11: R.cube(chain(base, T(0, hy + 0.48, 0), RY(Math.PI / 4), S(0.2, 0.52, 0.2)), L.hatColor); P(0, hy + 0.76, 0, 0.1, 0.1, 0.1, '#facc15'); break;
          case 12: P(-0.1, hy + 0.48, 0.02, 0.09, 0.42, 0.05, L.hatColor); P(0.1, hy + 0.48, 0.02, 0.09, 0.42, 0.05, L.hatColor); break;
          case 13: P(-0.15, hy + 0.3, 0, 0.12, 0.14, 0.06, L.hatColor); P(0.15, hy + 0.3, 0, 0.12, 0.14, 0.06, L.hatColor); break;
          case 14: for (const [a, b, w, d] of [[0, 0.18, 0.36, 0.04], [0, -0.18, 0.36, 0.04], [0.18, 0, 0.04, 0.36], [-0.18, 0, 0.04, 0.36]]) R.cube(chain(base, T(a, hy + 0.5 + Math.sin(tm * 3) * 0.02, b), S(w, 0.03, d)), '#fde047', 1, 0.9); break;
          case 15: P(-0.15, hy + 0.3, 0, 0.07, 0.18, 0.07, L.hatColor, RZ ? RZ(0.3) : null); P(0.15, hy + 0.3, 0, 0.07, 0.18, 0.07, L.hatColor, RZ ? RZ(-0.3) : null); break;
          case 16: P(0, hy + 0.42, 0, 0.46, 0.38, 0.46, '#f8fafc'); break;
          case 17: P(0.2, hy + 0.22, -0.1, 0.13, 0.13, 0.05, L.hatColor); P(0.2, hy + 0.22, -0.13, 0.05, 0.05, 0.02, '#facc15'); break;
          case 18: P(0, hy + 0.32, 0, 0.46, 0.2, 0.46, '#dc2626'); P(0, hy + 0.23, 0, 0.5, 0.07, 0.5, '#f8fafc'); P(0, hy + 0.46, 0.18, 0.1, 0.1, 0.1, '#f8fafc'); break;
          case 19: P(0, hy + 0.3, 0, 0.5, 0.22, 0.5, '#9ca3af'); P(-0.3, hy + 0.38, 0, 0.08, 0.22, 0.08, '#f5f5f4'); P(0.3, hy + 0.38, 0, 0.08, 0.22, 0.08, '#f5f5f4'); break;
          case 20: P(0, hy + 0.3, 0.02, 0.48, 0.14, 0.46, L.hatColor); R.cube(chain(base, T(0, hy + 0.42, 0), RY(tm * 12), S(0.55, 0.02, 0.07)), '#facc15'); break;
          case 21: P(0.13, hy + 0.27, 0, 0.22, 0.1, 0.06, L.hatColor); break;
          case 22: for (const sx of [-0.1, 0.1]) { P(sx, hy + 0.36, 0, 0.02, 0.2, 0.02, '#1f2937'); P(sx, hy + 0.48, 0, 0.07, 0.07, 0.07, L.hatColor); } break;
          case 23: case 24: P(0, hy + 0.23, 0, 0.68, 0.03, 0.68, L.hatColor); P(0, hy + 0.34, 0, 0.42, 0.2, 0.42, L.hatColor); P(0, hy + 0.27, 0, 0.43, 0.05, 0.43, '#111827'); if (L.hat === 24) for (let i = 0; i < 5; i++) { const a = tm * 1.5 + i * 1.256; R.cube(chain(base, T(Math.cos(a) * 0.4, hy + 0.3 + Math.sin(tm * 3 + i) * 0.08, Math.sin(a) * 0.4), RY(a), S(0.05, 0.05, 0.05)), L.hatColor, 1, 1); } break;
          case 25: { P(0, hy + 0.25, 0.02, 0.54, 0.08, 0.5, L.hatColor); P(-0.255, hy, 0.02, 0.04, 0.52, 0.5, L.hatColor); P(0.255, hy, 0.02, 0.04, 0.52, 0.5, L.hatColor); P(0, hy - 0.02, 0.255, 0.54, 0.56, 0.04, L.hatColor); P(0, hy + 0.22, -0.225, 0.54, 0.035, 0.02, '#facc15'); P(0, hy, -0.214, 0.42, 0.4, 0.004, '#050505'); const ec = L.accColor === '#111827' ? '#ef4444' : L.accColor; for (const sx of [-0.09, 0.09]) R.cube(chain(base, T(sx, hy + 0.02, -0.218), S(0.08, 0.03, 0.005)), ec, 1, 1); break; }
          case 26: P(0, hy + 0.26, 0, 0.5, 0.14, 0.5, '#cbd5e1'); P(0, hy + 0.2, 0, 0.51, 0.04, 0.51, L.hatColor); for (const sx of [-1, 1]) R.cube(chain(base, T(sx * 0.29, hy + 0.36, 0.05), RZ(sx * -0.4), S(0.04, 0.32, 0.26)), '#f8fafc'); break;
          case 27: for (const [dx, hh] of [[-0.16, 0.2], [-0.08, 0.3], [0, 0.4], [0.08, 0.3], [0.16, 0.2]]) R.cube(chain(base, T(dx, hy + 0.22 + hh / 2, -0.05), RY(Math.PI / 4), S(0.07, hh, 0.07)), L.hatColor, 1, 0.6); P(0, hy + 0.22, 0, 0.48, 0.05, 0.48, '#e5e7eb'); break;
          case 28: P(0, hy + 0.24, 0, 0.5, 0.12, 0.5, L.hatColor); P(0, hy + 0.02, -0.215, 0.36, 0.08, 0.01, '#111827'); for (let i = 0; i < 4; i++) { const fh = 0.15 + 0.08 * Math.sin(tm * 9 + i * 1.9); R.cube(chain(base, T(-0.15 + i * 0.1, hy + 0.3 + fh / 2, 0), S(0.08, fh, 0.08)), i % 2 ? '#fde047' : '#f97316', 1, 1); } break;
          case 29: for (const sx of [-1, 1]) { R.cube(chain(base, T(sx * 0.2, hy + 0.32, 0), RZ(sx * -0.5), S(0.07, 0.3, 0.07)), '#bae6fd', 1, 0.5); R.cube(chain(base, T(sx * 0.3, hy + 0.5, 0), RZ(sx * 0.2), S(0.05, 0.16, 0.05)), '#e0f2fe', 1, 0.5); } break;
          case 30: P(0, hy + 0.27, 0, 0.5, 0.16, 0.5, '#facc15'); P(0, hy + 0.21, 0, 0.51, 0.04, 0.51, '#b45309'); P(0, hy + 0.5, 0.1, 0.06, 0.3, 0.34, L.hatColor); R.cube(chain(base, T(0, hy + 0.3, -0.255), S(0.07, 0.07, 0.02)), '#ef4444', 1, 0.8); break;
          case 31: case 32: { const ang = L.hat === 32; P(0, hy + 0.27, 0, 0.5, 0.14, 0.5, ang ? '#facc15' : L.hatColor); P(0, hy + 0.21, 0, 0.51, 0.04, 0.51, '#facc15'); P(0, hy + 0.1, -0.22, 0.05, 0.2, 0.02, '#facc15'); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) R.cube(chain(base, T(sx * 0.27, hy + 0.3, 0.05 + k * 0.08), RZ(sx * -(ang ? 0.15 : 0.45) - sx * k * 0.15), RX(ang ? 0 : 0.35), T(0, (ang ? 0.3 : 0.22) - k * 0.03, 0), S(0.03, (ang ? 0.62 : 0.46) - k * 0.08, 0.1)), ang ? '#f8fafc' : k % 2 ? '#e0f2fe' : '#bae6fd'); break; }
          case 33: P(0, hy + 0.27, 0, 0.5, 0.14, 0.5, L.hatColor); for (const sx of [-1, 1]) R.cube(chain(base, T(sx * 0.24, hy + 0.36, 0.05), RZ(sx * -0.6), RX(0.5), S(0.07, 0.32, 0.07)), '#f5f5f4'); for (let i = 0; i < 3; i++) P(0, hy + 0.38, -0.12 + i * 0.12, 0.04, 0.1, 0.06, '#7f1d1d'); break;
          case 34: P(0, hy + 0.02, 0, 0.5, 0.5, 0.5, '#9ca3af'); P(0, hy + 0.04, -0.252, 0.36, 0.03, 0.01, '#111827'); P(0, hy - 0.04, -0.252, 0.36, 0.03, 0.01, '#111827'); P(0, hy + 0.4, 0.05, 0.06, 0.28, 0.32, L.hatColor); break;
          case 35: P(0, hy + 0.27, 0, 0.52, 0.14, 0.52, '#1f2937'); P(0, hy + 0.05, 0.05, 0.6, 0.18, 0.42, '#1f2937'); for (const sx of [-1, 1]) R.cube(chain(base, T(sx * 0.12, hy + 0.42, -0.26), RZ(sx * -0.5), S(0.04, 0.32, 0.02)), '#facc15', 1, 0.3); break;
          case 36: P(0, hy, 0, 0.56, 0.5, 0.52, '#ea580c'); P(0, hy + 0.3, 0, 0.06, 0.1, 0.06, '#16a34a'); for (const sx of [-0.1, 0.1]) R.cube(chain(base, T(sx, hy + 0.06, -0.262), S(0.08, 0.06, 0.005)), '#fde047', 1, 1); R.cube(chain(base, T(0, hy - 0.1, -0.262), S(0.24, 0.05, 0.005)), '#fde047', 1, 1); break;
          case 37: P(0, hy + 0.23, -0.05, 0.4, 0.05, 0.38, '#facc15'); R.cube(chain(base, T(0, hy + 0.3, -0.2), RY(Math.PI / 4), S(0.08, 0.12, 0.08)), L.hatColor, 1, 0.7); break;
          case 38: P(0, hy + 0.24, 0, 0.55, 0.05, 0.55, '#ea580c'); P(0, hy + 0.36, 0, 0.34, 0.2, 0.34, '#f97316'); P(0, hy + 0.48, 0, 0.24, 0.06, 0.24, '#f8fafc'); P(0, hy + 0.58, 0, 0.16, 0.16, 0.16, '#f97316'); break;
          case 39: R.cube(chain(base, T(0, hy, 0), S(0.66, 0.62, 0.62)), '#bae6fd', 0.3); P(0, hy - 0.3, 0, 0.62, 0.06, 0.58, L.hatColor); break;
          case 40: P(0, hy + 0.12, 0.01, 0.48, 0.2, 0.46, L.hatColor); P(0, hy - 0.1, 0.01, 0.48, 0.18, 0.46, L.hatColor); P(0, hy + 0.1, 0.3, 0.06, 0.06, 0.3, L.hatColor, RX(-0.4)); break;
          case 41: P(0, hy + 0.24, 0, 0.62, 0.04, 0.62, '#78350f'); P(0, hy + 0.46, 0, 0.4, 0.42, 0.4, '#78350f'); P(0, hy + 0.32, 0, 0.41, 0.06, 0.41, '#d97706'); R.cube(chain(base, T(0.1, hy + 0.5, -0.205), RZ(tm), S(0.14, 0.14, 0.01)), '#facc15'); P(0, hy + 0.17, -0.22, 0.4, 0.06, 0.02, L.hatColor); break;
          case 42: for (const [dx, hh] of [[-0.18, 0.18], [-0.06, 0.26], [0.06, 0.26], [0.18, 0.18]]) P(dx, hy + 0.22 + hh / 2, -0.15, 0.06, hh, 0.04, '#111827'); P(0, hy + 0.24, 0, 0.48, 0.07, 0.48, '#111827'); R.cube(chain(base, T(0, hy + 0.25, -0.245), S(0.07, 0.05, 0.01)), L.hatColor === '#ef4444' ? '#a855f7' : L.hatColor, 1, 1); break;
          case 43: P(0, hy + 0.23, 0, 0.84, 0.04, 0.84, L.hatColor); P(0, hy + 0.38, 0, 0.36, 0.28, 0.36, L.hatColor); R.cube(chain(base, T(0, hy + 0.5, 0), RX(-0.5), T(0, 0.15, 0), S(0.18, 0.32, 0.18)), L.hatColor); P(0, hy + 0.28, 0, 0.37, 0.06, 0.37, '#111827'); break;
          case 44: P(0, hy + 0.26, 0, 0.5, 0.12, 0.5, L.hatColor); P(0, hy + 0.3, 0, 0.51, 0.03, 0.51, '#facc15'); for (const sx of [-1, 1]) { P(sx * 0.27, hy - 0.08, 0, 0.06, 0.5, 0.3, L.hatColor); P(sx * 0.27, hy - 0.08, 0, 0.065, 0.04, 0.31, '#facc15'); } break;
          case 8: P(-0.25, hy, 0, 0.08, 0.2, 0.2, L.hatColor); P(0.25, hy, 0, 0.08, 0.2, 0.2, L.hatColor); P(0, hy + 0.27, 0, 0.5, 0.04, 0.06, L.hatColor); break;
        }
        { const ch = CU('hat'); if (ch) vox(ch, chain(base, T(0, hy + 0.2 + 0.3, 0)), 0.6, 0.46); }
        // pet: trots/floats beside you
        if (!anim.noPet) {
          const ci = CU('pet'), fly = [3, 5, 6, 7].includes(L.pet), py = (fly ? 1.1 + Math.sin(tm * 3) * 0.08 : Math.abs(Math.sin(tm * 4)) * (L.pet === 8 ? 0.15 : 0.03)), pb = chain(base, T(-0.62, py, 0.35)), c = L.petColor;
          const Q = (tx, ty, tz, sx, sy, sz, col, g) => R.cube(chain(pb, T(tx, ty, tz), S(sx, sy, sz)), col, 1, g || 0);
          if (ci) vox(ci, chain(pb, T(0, 0.3, 0)), 0.6, 0.18);
          else if (L.pet) {
            Q(0, 0.2, 0, 0.26, 0.2, 0.4, c); Q(0, 0.38, -0.24, 0.24, 0.22, 0.2, c); Q(-0.06, 0.4, -0.345, 0.04, 0.04, 0.01, '#111'); Q(0.06, 0.4, -0.345, 0.04, 0.04, 0.01, '#111');
            if (L.pet === 1 || L.pet === 8 || L.pet === 13) { const tall = L.pet === 8 ? 0.22 : 0.08; Q(-0.07, 0.52 + tall / 2, -0.24, 0.06, tall, 0.04, c); Q(0.07, 0.52 + tall / 2, -0.24, 0.06, tall, 0.04, c); }
            if (L.pet === 2) { Q(-0.13, 0.36, -0.24, 0.04, 0.16, 0.08, '#78350f'); Q(0.13, 0.36, -0.24, 0.04, 0.16, 0.08, '#78350f'); Q(0, 0.33, -0.36, 0.1, 0.07, 0.06, '#f5f5f4'); }
            if (L.pet !== 4 && L.pet !== 6 && L.pet !== 3 && L.pet !== 7) for (const [a, b] of [[-0.09, -0.13], [0.09, -0.13], [-0.09, 0.13], [0.09, 0.13]]) Q(a, 0.06, b, 0.06, 0.12, 0.06, c);
            if (L.pet === 3 || L.pet === 7) { const f = Math.sin(tm * 14) * 0.5; R.cube(chain(pb, T(-0.14, 0.26, 0), RZ ? RZ(f) : I4(), T(-0.14, 0, 0), S(0.28, 0.03, 0.2)), L.pet === 7 ? '#7c2d12' : c); R.cube(chain(pb, T(0.14, 0.26, 0), RZ ? RZ(-f) : I4(), T(0.14, 0, 0), S(0.28, 0.03, 0.2)), L.pet === 7 ? '#7c2d12' : c); }
            if (L.pet === 5) Q(0, 0.58, -0.24, 0.03, 0.12, 0.03, '#ef4444', 1);
            if (L.pet === 1 || L.pet === 2 || L.pet === 7) R.cube(chain(pb, T(0, 0.28, 0.22), RX(-0.7 + Math.sin(tm * 8) * 0.2), T(0, 0, 0.1), S(0.05, 0.05, 0.22)), c);
          }
        }
      },
    };
    return R;
  }
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  /* ---------- input: keys, mouse look (drag or pointer lock), touch stick + look pad + buttons ---------- */
  function Input(canvas, o = {}) {
    const keys = {}, I = { keys, look: [0, 0], move: [0, 0], touch: matchMedia('(pointer:coarse)').matches, pressed: new Set(), btn: {} };
    addEventListener('keydown', e => { if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (!keys[e.code]) I.pressed.add(e.code); keys[e.code] = true; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    let drag = null;
    canvas.addEventListener('mousedown', e => { if (I.touch) return; if (o.lock !== false && canvas.requestPointerLock && !document.pointerLockElement) { try { canvas.requestPointerLock(); } catch {} } drag = { x: e.clientX, y: e.clientY }; if (e.button === 0) I.pressed.add('Mouse0'); if (e.button === 2) I.pressed.add('Mouse2'); keys['Mouse' + e.button] = true; });
    addEventListener('mouseup', e => { drag = null; keys['Mouse' + e.button] = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) { I.look[0] += e.movementX; I.look[1] += e.movementY; } else if (drag) { I.look[0] += e.clientX - drag.x; I.look[1] += e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; } });
    canvas.addEventListener('wheel', e => { I.wheel = (I.wheel || 0) + Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    // touch: left half = movement stick, right half = look; buttons are elements with data-btn
    const tp = new Map();
    canvas.addEventListener('touchstart', e => { I.touch = true; for (const t of e.changedTouches) { const left = t.clientX < innerWidth * 0.45; tp.set(t.identifier, { left, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY }); } e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) { const p = tp.get(t.identifier); if (!p) continue; if (!p.left) { I.look[0] += (t.clientX - p.x) * 1.6; I.look[1] += (t.clientY - p.y) * 1.6; } p.x = t.clientX; p.y = t.clientY; } e.preventDefault(); }, { passive: false });
    const end = e => { for (const t of e.changedTouches) { const p = tp.get(t.identifier); if (p && !p.left && Math.hypot(p.x - p.x0, p.y - p.y0) < 10) I.pressed.add('Tap'); tp.delete(t.identifier); } };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
    I.bindButtons = root => root.querySelectorAll('[data-btn]').forEach(b => {
      const k = b.dataset.btn;
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); I.btn[k] = true; I.pressed.add('Btn' + k); b.classList.add('on'); });
      const up = () => { I.btn[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    });
    /** call once per frame: returns {mx, mz (−1..1, camera-relative), lookX, lookY, run, jump} and clears one-shot presses after */
    I.frame = () => {
      let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      for (const p of tp.values()) if (p.left) { const dx = (p.x - p.x0) / 50, dy = (p.y - p.y0) / 50; mx = Math.max(-1, Math.min(1, dx)); mz = Math.max(-1, Math.min(1, dy)); }
      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      if (pads[0]) { window.__padGame = performance.now(); const a = pads[0].axes; if (Math.abs(a[0]) > 0.2) mx = a[0]; if (Math.abs(a[1]) > 0.2) mz = a[1]; if (Math.abs(a[2]) > 0.15) I.look[0] += a[2] * 14; if (Math.abs(a[3]) > 0.15) I.look[1] += a[3] * 10; const bt = pads[0].buttons; ['Space', 'KeyE', 'KeyQ', 'KeyF', 'Mouse0', 'KeyC'].forEach((k, i) => { const on = bt[[0, 2, 3, 1, 7, 5][i]] && bt[[0, 2, 3, 1, 7, 5][i]].pressed; if (on && !I['gp' + k]) I.pressed.add(k); I['gp' + k] = on; keys['Pad' + k] = on; }); }
      const out = { mx, mz, lookX: I.look[0], lookY: I.look[1], run: !!(keys.ShiftLeft || keys.ShiftRight || I.btn.run), wheel: I.wheel || 0 };
      I.look[0] = I.look[1] = 0; I.wheel = 0;
      return out;
    };
    I.hit = k => I.pressed.has(k);
    I.down = k => !!(keys[k] || keys['Pad' + k] || I.btn[k]);
    I.endFrame = () => I.pressed.clear();
    return I;
  }

  /* ---------- simple physics: a cylinder-ish body against AABB boxes + a ground height function ---------- */
  function Body(x, y, z, r = 0.35, h = 1.8) { return { x, y, z, vx: 0, vy: 0, vz: 0, r, h, ground: true }; }
  /** boxes: [[x0,y0,z0,x1,y1,z1], …]; groundFn(x,z) → height. Steps up ledges ≤ 0.45. */
  function moveBody(b, dt, boxes, groundFn, g = 22) {
    b.vy -= g * dt;
    const tryAxis = (ax, d) => {
      if (!d) return;
      const old = b[ax]; b[ax] += d;
      for (const k of boxes) {
        if (b.x + b.r <= k[0] || b.x - b.r >= k[3] || b.z + b.r <= k[2] || b.z - b.r >= k[5] || b.y + b.h <= k[1] || b.y >= k[4]) continue;
        if (k[4] - b.y <= 0.45 && b.ground) { b.y = k[4]; continue; }   // step up
        b[ax] = old; if (ax === 'x') b.vx = 0; else b.vz = 0; return;
      }
    };
    tryAxis('x', b.vx * dt); tryAxis('z', b.vz * dt);
    b.y += b.vy * dt; b.ground = false;
    let floor = groundFn ? groundFn(b.x, b.z) : 0;
    for (const k of boxes) if (b.x + b.r > k[0] && b.x - b.r < k[3] && b.z + b.r > k[2] && b.z - b.r < k[5]) {
      if (b.y >= k[4] - 0.5 && k[4] > floor && b.y - b.vy * dt >= k[4] - 0.5) floor = Math.max(floor, k[4]);
      else if (b.vy > 0 && b.y + b.h > k[1] && b.y < k[1]) { b.y = k[1] - b.h; b.vy = 0; }
    }
    if (b.y <= floor) { b.y = floor; b.vy = 0; b.ground = true; }
  }
  /** line of sight / ray against boxes; returns distance or max */
  function rayBoxes(o, d, boxes, max) {
    let best = max;
    for (const k of boxes) {
      let t0 = 0, t1 = best, ok = true;
      for (let a = 0; a < 3 && ok; a++) {
        const inv = 1 / (d[a] || 1e-9), ta = (k[a] - o[a]) * inv, tb = (k[a + 3] - o[a]) * inv;
        t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); if (t1 < t0) ok = false;
      }
      if (ok && t0 < best) best = t0;
    }
    return best;
  }
  /** tiny sound synth for 3D games (footsteps, wind, hits) */
  let ac = null;
  function tone(f, d = 0.1, type = 'sine', vol = 0.06, f2) {
    try { if (window.SJG && SJG.muted) return; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); } catch {}
  }
  function noise(d = 0.2, vol = 0.05, hp = 800) {
    try { if (window.SJG && SJG.muted) return; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * d | 0, buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = buf; s.connect(f).connect(g).connect(ac.destination); s.start(); } catch {}
  }
  /** seeded random */
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  /** smooth value noise for terrain */
  function noise2(seed) { const R = rng(seed), P = new Float32Array(256 * 256); for (let i = 0; i < P.length; i++) P[i] = R(); const at = (x, z) => P[((x & 255) << 8) | (z & 255)]; const sm = t => t * t * (3 - 2 * t); return (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = sm(x - xi), fz = sm(z - zi); const a = at(xi, zi), b = at(xi + 1, zi), c = at(xi, zi + 1), d = at(xi + 1, zi + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }; }

  /** a ⛶ button that makes the game fill the screen. Inside a SanjivramOS window it also asks the desktop to make the
      window fullscreen (some browsers don't allow fullscreen from inside a frame). opts: { style: 'css', parent: element } */
  /* first-person / third-person view, shared by every 3D game and remembered (V or the 👁 button switches) */
  const view = { fp: (() => { try { return localStorage.getItem('sj3d.fp') === '1'; } catch { return false; } })(), subs: [],
    set(v) { view.fp = !!v; try { localStorage.setItem('sj3d.fp', view.fp ? '1' : '0'); } catch {} for (const f of view.subs) try { f(view.fp); } catch {} },
    toggle() { view.set(!view.fp); } };
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) view.toggle(); });
  function viewButton(opts = {}) {
    const b = document.createElement('button');
    b.className = 'gl3d-view'; b.setAttribute('aria-label', 'Switch first-person / third-person view');
    b.style.cssText = 'position:fixed;z-index:20;top:12px;left:calc(50% + 194px);width:38px;height:38px;border-radius:10px;border:none;background:rgba(0,0,0,.45);color:#fff;font:19px/1 system-ui;cursor:pointer;backdrop-filter:blur(6px);' + (opts.style || '');
    const icon = () => { b.textContent = view.fp ? '🎥' : '👁'; b.title = view.fp ? 'Third-person view (V)' : 'First-person view (V)'; };
    b.onclick = e => { e.stopPropagation(); view.toggle(); };
    b.addEventListener('pointerdown', e => e.stopPropagation());
    view.subs.push(icon); icon(); (opts.parent || document.body).appendChild(b);
    return b;
  }
  function fullscreenButton(opts = {}) {
    const b = document.createElement('button');
    b.className = 'gl3d-fs'; b.title = 'Fullscreen (F11 also works)'; b.setAttribute('aria-label', 'Fullscreen');
    b.style.cssText = 'position:fixed;z-index:20;top:12px;left:calc(50% + 150px);width:38px;height:38px;border-radius:10px;border:none;background:rgba(0,0,0,.45);color:#fff;font:20px/1 system-ui;cursor:pointer;backdrop-filter:blur(6px);' + (opts.style || '');
    const icon = () => { b.textContent = document.fullscreenElement || document.webkitFullscreenElement ? '🗗' : '⛶'; };
    const embedded = (() => { try { return window.parent !== window; } catch { return true; } })();
    b.onclick = async e => {
      e.stopPropagation();
      const el = document.documentElement;
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else if (el.requestFullscreen || el.webkitRequestFullscreen) await (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
        else throw new Error('no fullscreen');
      } catch { if (embedded) window.parent.postMessage({ sjg: 1, type: 'fullscreen' }, location.origin); }
      setTimeout(icon, 200);
    };
    b.addEventListener('pointerdown', e => e.stopPropagation());
    document.addEventListener('fullscreenchange', icon); document.addEventListener('webkitfullscreenchange', icon);
    icon(); (opts.parent || document.body).appendChild(b);
    return b;
  }
  { const st = document.createElement('style'); st.textContent = '@media (max-width:480px){.gl3d-fs,.gl3d-view{left:auto!important;right:4px!important;width:40px!important;height:40px!important;opacity:.72}.gl3d-fs{top:calc(36% - 92px)!important}.gl3d-view{top:calc(36% - 46px)!important}}'; (document.head || document.documentElement).appendChild(st); }
  window.GL3D = { view, viewButton, fullscreenButton, create, thin, M, hex, on, surface, dirOf, pushBox, pushWall, pushRoof, pushBeam, pushTube, pushRock, pushBlob, pushCone, pushTerrain, tri, Input, Body, moveBody, rayBoxes, tone, noise, rng, noise2 };
})();

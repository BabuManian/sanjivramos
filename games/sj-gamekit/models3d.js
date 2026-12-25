/* The Blender-made props (sj-gamekit/models/*.glb) for the 3D games. Load it after gl3d.js, then the packs a game needs:
     <script src="../sj-gamekit/models3d.js"></script><script src="../sj-gamekit/models/nature.js"></script>
   Packs: nature, built, indoor, items (pick-ups), cars, life (creatures), guns, tools, people, hats, wear (clothes, pets, things in the hand).
   The .js files carry the .glb as text, so models are ready before the game starts. A pack that is not always needed can come later:
     GL3DModels.load('guns')   → Promise<true | false>; name it in <link rel="offline" href="../sj-gamekit/models/guns.js"> so it is saved for offline play

   GL3DModels.push(arr, 'pine', x, y, z, { s, sx, sy, sz, ry, tint, tint2, glow })   adds a copy to a static mesh being built
   GL3DModels.fit(arr, 'crate', x0, y0, z0, x1, y1, z1, { face, tint, … })           the same, stretched to fill a box
     for a big world give arr a `put` list, Object.assign([], { put: [] }): each model is then kept in memory once, however often it stands there
   GL3DModels.draw(R, 'coin', matrix, { tint, tint2, alpha, emit })                  draws one moving copy (batched by gl3d)
   GL3DModels.drawer(mesh, draw)                                                     the same for games with their own renderer
   Every call returns false when the model is not there (or, for push/fit, in Low-End Mode); the game then draws its simple boxes:
     if (!GL3DModels.push(a, 'pine', x, y, z)) pushCone(…);
   Each model brings its baked shading (creases, worn edges) in the vertex colours, and its surface (matt, gloss, metal, wood, stone …) in the
   LENGTH of the normal, which gl3d.js turns into highlights, reflections, patterns, worn edges and dirt (see SURF_FS there); a renderer that normalises its normals simply ignores it.
   Materials decide what can be recoloured: T_ = tint, U_ = tint2, G_ = glows, GT_ = glows in the tint. */
(() => {
  'use strict';
  const packs = [], where = new Map(), cache = new Map(), WHITE = [1, 1, 1]; let version = 0;   // version: goes up when a pack arrives, so models that were missing are looked up again
  const HERE = ((document.currentScript || {}).src || '').replace(/models3d\.js.*$/, '') || '../sj-gamekit/', coming = new Map();
  const hex = c => { if (typeof c !== 'string') return c || WHITE; const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const srgb = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  const KIND = n => n.startsWith('GT') ? 'H' : n.startsWith('G_') ? 'G' : n.startsWith('T_') ? 'T' : n.startsWith('U_') ? 'U' : 'S';

  /** reads a binary glTF; the triangles of a model are unpacked the first time a game asks for it */
  function add(b64) {
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const dv = new DataView(u.buffer); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb');
    const jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(u.subarray(20, 20 + jl))), pack = { J, dv, bin: 28 + jl };
    packs.push(pack); J.nodes.forEach((n, i) => { if (n.mesh != null) where.set(n.name, [pack, i]); });
    version++; for (const [k, v] of cache) if (!v) cache.delete(k);
  }
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, DIV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  function read({ J, dv, bin }, i) {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = a.type === 'VEC3' ? 3 : 1, z = SIZE[a.componentType], st = v.byteStride || n * z, o = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * n), d = a.normalized ? DIV[a.componentType] : 1;
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](o + k * st + c * z, true) / d;
    return out;
  }
  /** 'name~' is the model seen in a mirror: left hands, left shoes, left legs of creatures */
  function mirrored(d) {
    if (!d) return null; const m = { lo: [-d.hi[0], d.lo[1], d.lo[2]], hi: [-d.lo[0], d.hi[1], d.hi[2]] };
    for (const k of 'STUGH') { const v = d[k]; if (!v) continue; const w = m[k] = new Float32Array(v.length);
      for (let r = 0; r < v.length; r += 27) for (let c = 0; c < 27; c++) { const from = r + (c < 9 ? c : c < 18 ? c + 9 : c - 9); w[r + c] = c % 9 === 0 || c % 9 === 3 ? -v[from] : v[from]; } }
    return m;
  }
  /** { S, T, U, G, H: Float32Array of position/normal/colour rows (or null), lo, hi } */
  function data(name) {
    let m = cache.get(name); if (m !== undefined) return m;
    if (name.endsWith('~')) { m = mirrored(data(name.slice(0, -1))); cache.set(name, m); return m; }
    const w = where.get(name); if (!w) { cache.set(name, null); return null; }
    const [pack, ni] = w, node = pack.J.nodes[ni], t = node.translation || [0, 0, 0], sc = node.scale || [1, 1, 1], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], prims = [];
    for (const p of pack.J.meshes[node.mesh].primitives) {
      const pos = read(pack, p.attributes.POSITION), nor = read(pack, p.attributes.NORMAL), idx = read(pack, p.indices), shade = p.attributes._SHADE == null ? null : read(pack, p.attributes._SHADE), mat = pack.J.materials[p.material], pb = mat.pbrMetallicRoughness || {}, bc = pb.baseColorFactor || [1, 1, 1], wear = p.attributes._EDGE == null ? null : read(pack, p.attributes._EDGE), len = 1 + Math.max(1, Math.min(62, Math.round(64 * (1 - (pb.roughnessFactor == null ? 1 : pb.roughnessFactor))))) / 64 + (pb.metallicFactor > 0.5 ? 1 : 0) + 2 * ((mat.extras || {}).surf || 0);
      for (let k = 0; k < pos.length; k++) { const a = k % 3; pos[k] = pos[k] * sc[a] + t[a]; if (pos[k] < lo[a]) lo[a] = pos[k]; if (pos[k] > hi[a]) hi[a] = pos[k]; }
      prims.push([KIND(mat.name), pos, nor, idx, bc.map(srgb), shade, len, wear]);
    }
    const out = { S: [], T: [], U: [], G: [], H: [], lo, hi }, H = hi[1] - lo[1] || 1;
    for (const [k, pos, nor, idx, c, shade, len, wear] of prims) {
      const o = out[k], lit = k === 'G' || k === 'H', col = k === 'S' || k === 'G' ? c : WHITE;
      for (const i of idx) { const q = i * 3, sh = lit ? 1 : shade ? shade[i] * 1.27 : 0.82 + 0.18 * Math.sqrt((pos[q + 1] - lo[1]) / H), nl = (lit ? 1 : len + (0.5 + (wear ? wear[i] * 0.45 : 0)) / 64) / (Math.hypot(nor[q], nor[q + 1], nor[q + 2]) || 1); o.push(pos[q], pos[q + 1], pos[q + 2], nor[q] * nl, nor[q + 1] * nl, nor[q + 2] * nl, col[0] * sh, col[1] * sh, col[2] * sh); }
    }
    for (const k of 'STUGH') out[k] = out[k].length ? new Float32Array(out[k]) : null;
    cache.set(name, out); return out;
  }
  const simple = () => !!(window.SJFX && SJFX.low);
  /** fetches a pack while the game runs; until it is there its models are not drawn (the game shows its simple boxes) */
  function load(pack) {
    if (coming.has(pack)) return coming.get(pack);
    const tag = [...document.scripts].some(s => s.src.split('?')[0].endsWith('/models/' + pack + '.js')), p = tag ? Promise.resolve(true) : new Promise(ok => {
      const s = document.createElement('script'); s.src = HERE + 'models/' + pack + '.js'; s.onload = () => ok(true); s.onerror = () => { coming.delete(pack); s.remove(); ok(false); }; document.head.appendChild(s);
    });
    coming.set(pack, p); return p;
  }

  /* one copy into a plain array of rows; gx…: scale, c/s: turn around y */
  function stamp(arr, d, x, y, z, gx, gy, gz, ry, o) {
    const c = Math.cos(ry), s = Math.sin(ry), t = hex(o.tint), u = hex(o.tint2 || o.tint), swap = Math.abs(s) > 0.7072;   // swap: a quarter turn makes grain along x run along z
    for (const k of 'STUGH') {
      const v = d[k]; if (!v) continue;
      const lit = k === 'G' || k === 'H', tc = k === 'T' || k === 'H' ? t : k === 'U' ? u : WHITE, to = lit && o.glow ? o.glow : arr, b = lit && !o.glow ? 1.45 : 1, flip = gx * gy * gz < 0;
      for (let r = 0; r < v.length; r += 9) {
        const w = (r / 9) % 3, i = flip && w ? r + (w === 1 ? 9 : -9) : r;   // mirrored: swap two corners so the front stays the front
        const px = v[i] * gx, pz = v[i + 2] * gz; let nx = v[i + 3] / gx, ny = v[i + 4] / gy, nz = v[i + 5] / gz; let L = Math.hypot(v[i + 3], v[i + 4], v[i + 5]) || 1; if (swap && L >= 3 && L < 9) L += L < 5 ? 4 : L >= 7 ? -4 : 0; const l = (Math.hypot(nx, ny, nz) || 1) / L; nx /= l; ny /= l; nz /= l;
        to.push(x + px * c + pz * s, y + v[i + 1] * gy, z - px * s + pz * c, nx * c + nz * s, ny, -nx * s + nz * c, v[i + 6] * tc[0] * b, v[i + 7] * tc[1] * b, v[i + 8] * tc[2] * b);
      }
    }
    return true;
  }
  const NONE = {};
  /** a world with a list arr.put (R.mesh knows about it) keeps models as places instead of a copy of every triangle */
  function place(arr, name, d, x, y, z, gx, gy, gz, ry, o) {
    if (!arr.put || gx * gy * gz < 0) return stamp(arr, d, x, y, z, gx, gy, gz, ry, o);
    const c = Math.cos(ry), s = Math.sin(ry); arr.put.push({ name, t: [...hex(o.tint)], u: [...hex(o.tint2 || o.tint)], M: [gx * c, 0, -gx * s, 0, 0, gy, 0, 0, gz * s, 0, gz * c, 0, x, y, z, 1] }); return true;
  }
  /** the meshes of the placed models: [{ m, M, c, e }] */
  const pieces = (R, list) => list.flatMap(({ name, t, u, M }) => engine(R).parts(name).map(([k, m]) => ({ m, M, c: k === 'T' || k === 'H' ? t : k === 'U' ? u : WHITE, e: k === 'G' || k === 'H' ? 1 : 0 })));
  function push(arr, name, x, y, z, o = NONE) { if (simple() && !o.always) return false; const d = data(name); if (!d) return false; const s = o.s || 1; return place(arr, name, d, x, y, z, s * (o.sx || 1), s * (o.sy || 1), s * (o.sz || 1), o.ry || 0, o); }
  const FACE = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 };   // which way the front looks: n = -z, s = +z, e = +x, w = -x
  function fit(arr, name, x0, y0, z0, x1, y1, z1, o = NONE) {
    if (simple() && !o.always) return false; const d = data(name); if (!d) return false;
    const ry = FACE[o.face || 'n'], side = o.face === 'e' || o.face === 'w', W = side ? z1 - z0 : x1 - x0, D = side ? x1 - x0 : z1 - z0, { lo, hi } = d;
    const gx = W / (hi[0] - lo[0]), gy = (y1 - y0) / (hi[1] - lo[1]), gz = D / (hi[2] - lo[2]), mx = (lo[0] + hi[0]) / 2 * gx, mz = (lo[2] + hi[2]) / 2 * gz, c = Math.cos(ry), s = Math.sin(ry);
    return place(arr, name, d, (x0 + x1) / 2 - (mx * c + mz * s), y0 - lo[1] * gy, (z0 + z1) / 2 - (-mx * s + mz * c), gx, gy, gz, ry, o);
  }

  /** (name, matrix, { tint, tint2, alpha, emit }) => true/false, using a game's own mesh(data) and draw(mesh, matrix, colour, alpha, emit) */
  function drawer(mesh, draw) {
    const gpu = new Map(); let seen = version;
    const parts = name => {
      if (seen !== version) { seen = version; for (const [k, v] of gpu) if (!v) gpu.delete(k); }
      let g = gpu.get(name); if (g !== undefined) return g;
      const d = data(name), l = d && where.has(name + '_lo') ? data(name + '_lo') : NONE; g = d ? [...'STUGH'].filter(k => d[k]).map(k => [k, mesh(d[k])]) : null; gpu.set(name, g);
      if (g) for (const [k, m] of g) if (l[k] && m && m.box) { const w = mesh(l[k]); w.v = m.v = null; m.lod = w.lod = [m, w, w]; }   // trees have a light twin made by hand
      return g;
    };
    const f = (name, m, o = NONE) => {
      const g = parts(name); if (!g) return false;
      const t = hex(o.tint), u = hex(o.tint2 || o.tint), a = o.alpha == null ? 1 : o.alpha, e = o.emit || 0;
      for (const [k, b] of g) draw(b, m, k === 'T' || k === 'H' ? t : k === 'U' ? u : WHITE, a, k === 'G' || k === 'H' ? 1 : e);
      return true;
    };
    f.parts = parts;
    f.clear = free => { for (const g of gpu.values()) if (g) for (const [, b] of g) free(b); gpu.clear(); };   // give the graphics memory back
    return f;
  }
  const engines = new WeakMap();
  const engine = R => { let f = engines.get(R); if (!f) engines.set(R, f = drawer(R.mesh, (b, mm, c, a, e) => a < 1 ? R.draw(b, mm, c, a, e) : R.copies(b, mm, c, e))); return f; };
  function draw(R, name, m, o) { return engine(R)(name, m, o); }
  /** the same, stretched into a box w x h x d that stands on the ground of m, its middle over the origin */
  function into(R, name, m, w, h, d, o) {
    const q = data(name); if (!q) return false;
    const c = [w, h, d].map((v, i) => v / (q.hi[i] - q.lo[i] || 1)), t = [-(q.lo[0] + q.hi[0]) / 2, -q.lo[1], -(q.lo[2] + q.hi[2]) / 2], r = Array.from(m);
    for (let i = 0; i < 4; i++) { r[12 + i] += m[i] * c[0] * t[0] + m[4 + i] * c[1] * t[1] + m[8 + i] * c[2] * t[2]; for (let k = 0; k < 3; k++) r[k * 4 + i] = m[k * 4 + i] * c[k]; }
    return draw(R, name, r, o);
  }
  /** forget the unpacked models and one renderer's copies of them (a page that shows hundreds of models one after the other); they come back when asked for */
  function release(R) { if (R) engine(R).clear(R.free); cache.clear(); }
  /** the single tinted mesh of a one-material model (character parts) */
  const parts = new WeakMap();
  function unit(R, name) { let p = parts.get(R); if (!p) parts.set(R, p = {}); if (p[name] === undefined || (p[name] === null && where.has(name))) { const d = data(name); p[name] = d && d.T ? R.mesh(d.T) : null; } return p[name]; }

  /* ---------- New Year theme: small fireworks far away in the sky of outdoor games (a fixed number of light sprites) ---------- */
  const bursts = [], HUES = [[1, 0.82, 0.42], [0.45, 0.9, 1], [1, 0.95, 0.8]]; let last = 0, next = 1.2;
  function sky(R, glows, eye, right) {
    if (!window.SJFX || !SJFX.ny || !R.env || !(R.env.skyTop || R.env.fireworks)) return;
    const t = performance.now() / 1000, dt = Math.min(0.1, t - last); last = t; next -= dt;
    const max = SJFX.low ? 1 : 3, n = SJFX.low ? 8 : 16;
    if (next <= 0 && bursts.length < max) { next = 0.7 + Math.random() * 1.6; const a = Math.random() * 6.283, d = 85 + Math.random() * 40; bursts.push({ a, d, h: 28 + Math.random() * 26, t: 0, c: HUES[(Math.random() * 3) | 0], r: 9 + Math.random() * 7, k: Math.random() * 6 }); }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.t += dt; if (b.t > 1.7) { bursts.splice(i, 1); continue; }
      const grow = 1 - Math.pow(1 - Math.min(1, b.t / 1.1), 3), fade = Math.max(0, 1 - b.t / 1.7), cx = eye[0] + Math.cos(b.a) * b.d, cz = eye[2] + Math.sin(b.a) * b.d, sx = -Math.sin(b.a), sz = Math.cos(b.a), cy = eye[1] + b.h - b.t * b.t * 2.2;
      for (let k = 0; k < n; k++) { const q = k / n * 6.283 + b.k, rr = b.r * grow * (k % 2 ? 1 : 0.62), u = Math.cos(q) * rr; glows.push([[cx + sx * u, cy + Math.sin(q) * rr, cz + sz * u], 2.6 * fade + 0.6, b.c, fade]); }
      if (b.t < 0.25) glows.push([[cx, cy, cz], 16, b.c, 0.6 * (1 - b.t * 4)]);
    }
  }
  window.GL3DModels = { add, load, pieces, push, fit, draw, into, drawer, release, unit, sky, data, has: n => where.has(n.endsWith('~') ? n.slice(0, -1) : n), get names() { return [...where.keys()]; }, get version() { return version; } };
})();

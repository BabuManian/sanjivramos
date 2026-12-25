/* The character of look.js as a modelled figure with knees and elbows. R.person() in gl3d.js hands over here, except in Low-End Mode. Load it after models3d.js;
   it fetches models/people.js itself, and hats.js or wear.js as soon as somebody wears something from them (boxes stand in until then). Each rigid piece of a look (head with hair and hat, chest, thigh, …) is baked once into one coloured mesh, so a person costs about 15 draw calls. */
(() => {
  if (!window.GL3D || window.GL3DPeople) return;
  const { T, S, RX, RY, RZ, chain } = GL3D.M, hex = GL3D.hex, WHITE = [1, 1, 1], I = T(0, 0, 0), sin = Math.sin, cos = Math.cos;
  const clamp = v => Math.max(0, Math.min(1, v)), mix = (a, b, k) => a + (b - a) * k;
  const HIP = 0.8, KNEE = 0.385, SHOULDER = 1.35, ELBOW = 0.29, HEAD = 1.72, NECK = 1.45;                       // joints of the models in props_people.py
  const rgb = c => Array.isArray(c) ? c : hex(c);
  const shade = (c, k) => hex(c).map(v => clamp(k < 0 ? v * (1 + k) : v + (1 - v) * k)), light = c => { const h = hex(c); return h[0] * 0.3 + h[1] * 0.6 + h[2] * 0.1; };

  /* ---------- baking ---------- */
  const piece = far => ({ v: [], g: [], miss: false, far });
  /* far away: corners of a model that lie close together become one. Faces keep their drawing */
  const lite = new Map(), FACE = /^p_(eye|mouth|brow|mark)/;
  function coarse(v, cell) {
    const seat = new Map(), out = [], at = n => { const k = Math.round(v[n] / cell) + ',' + Math.round(v[n + 1] / cell) + ',' + Math.round(v[n + 2] / cell); let c = seat.get(k); if (!c) seat.set(k, c = [v[n], v[n + 1], v[n + 2]]); return c; };
    for (let n = 0; n < v.length; n += 27) {
      const a = at(n), b = at(n + 9), c = at(n + 18); if (a === b || b === c || a === c) continue;
      a.forEach(x => out.push(x)); for (let i = 3; i < 9; i++) out.push(v[n + i]); b.forEach(x => out.push(x)); for (let i = 12; i < 18; i++) out.push(v[n + i]); c.forEach(x => out.push(x)); for (let i = 21; i < 27; i++) out.push(v[n + i]);
    }
    return out;
  }
  function source(name, far) {
    if (!far || FACE.test(name)) return GL3DModels.data(name);
    let d = lite.get(name); if (d) return d;
    const full = GL3DModels.data(name); if (!full) return null;
    d = {}; for (const q of 'STUGH') if (full[q]) d[q] = coarse(full[q], name === 'p_head' ? 0.022 : 0.032);
    lite.set(name, d); return d;
  }
  /** adds a model to a piece. at: where; t, u: its two colours; bend(p): moves single points (p = [x, y, z]) */
  function put(out, name, at, t, u, bend) {
    const d = source(name, out.far); if (!d) { out.miss = true; return false; }
    const m = at || I, ct = rgb(t || '#ffffff'), cu = rgb(u || t || '#ffffff');
    const [a, b, c, , e, f, g, , i, j, k] = m, X = [f * k - g * j, g * i - e * k, e * j - f * i], Y = [j * c - k * b, k * a - i * c, i * b - j * a], Z = [b * g - c * f, c * e - a * g, a * f - b * e];
    for (const q of 'STUGH') {
      const s = d[q]; if (!s) continue;
      const col = q === 'T' || q === 'H' ? ct : q === 'U' ? cu : WHITE, o = q === 'G' || q === 'H' ? out.g : out.v;
      for (let n = 0; n < s.length; n += 9) {
        let p = [s[n], s[n + 1], s[n + 2]]; if (bend) p = bend(p) || p;
        const x = s[n + 3], y = s[n + 4], z = s[n + 5], nx = X[0] * x + Y[0] * y + Z[0] * z, ny = X[1] * x + Y[1] * y + Z[1] * z, nz = X[2] * x + Y[2] * y + Z[2] * z;
        const l = Math.hypot(x, y, z) / (Math.hypot(nx, ny, nz) || 1);                              // the length of a normal is its material: keep it
        o.push(a * p[0] + e * p[1] + i * p[2] + m[12], b * p[0] + f * p[1] + j * p[2] + m[13], c * p[0] + g * p[1] + k * p[2] + m[14], nx * l, ny * l, nz * l, s[n + 6] * col[0], s[n + 7] * col[1], s[n + 8] * col[2]);
      }
    }
    return true;
  }
  /** both sides of the body: the model and its mirror image */
  const pair = (out, name, t, u, at) => { put(out, name, at, t, u); put(out, name + '~', at, t, u); };
  /** paints rectangles of colour on the front of a piece (custom pixel art): cells = [x0, y0, x1, y1, colour] */
  function paint(out, cells, lift) {
    const v = out.v, tri = [];
    for (let n = 0; n < v.length; n += 27) if (v[n + 5] < 0) tri.push(n);
    const front = (x, y) => {
      let best = 9, len = 1;
      for (const n of tri) {
        const ax = v[n], ay = v[n + 1], bx = v[n + 9] - ax, by = v[n + 10] - ay, cx = v[n + 18] - ax, cy = v[n + 19] - ay, d = bx * cy - by * cx; if (!d) continue;
        const p = ((x - ax) * cy - (y - ay) * cx) / d, q = (bx * (y - ay) - by * (x - ax)) / d; if (p < 0 || q < 0 || p + q > 1) continue;
        const z = v[n + 2] + p * (v[n + 11] - v[n + 2]) + q * (v[n + 20] - v[n + 2]); if (z < best) { best = z; len = Math.hypot(v[n + 3], v[n + 4], v[n + 5]); }
      }
      return best < 9 && [x, y, best - lift, len];
    };
    for (const [x0, y0, x1, y1, col] of cells) {
      const q = [front(x0, y0), front(x1, y0), front(x1, y1), front(x0, y1)]; if (!q.every(Boolean)) continue;
      const c = hex(col), e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], f = [q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]];
      let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const turn = n[2] > 0, l = (turn ? -1 : 1) * q[0][3] / (Math.hypot(...n) || 1); n = n.map(w => w * l);
      for (const r of turn ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) out.v.push(q[r][0], q[r][1], q[r][2], ...n, ...c);
    }
  }

  /* ---------- a look ---------- */
  const ARMS = { 0: ['0', '0'], 4: ['0', '0'], 5: ['5', '5'], 6: ['1', '6'], 7: ['7', '0'], 9: ['9', '0'], 10: ['10', '10'], 11: ['1', '11'], 12: ['12', '0'] };
  const CLOSED = { 6: 1, 25: 1, 39: 0, 34: 1, 36: 1, 40: 1 };                                                // these hats hide the hair
  const NOFACE = { 25: 1, 34: 1, 36: 1 };
  /* how far down a hat covers the hair: everything above is pressed flat under it */
  const RIM = { 27: 0.17, 29: 0.14, 42: 0.15, 1: 0.1, 2: 0.07, 3: 0.17, 4: 0.19, 7: 0.19, 9: 0.17, 10: 0.17, 11: 0.2, 16: 0.13, 18: 0.1, 19: 0.11, 20: 0.1, 23: 0.17, 24: 0.17, 26: 0.11, 28: 0.06, 30: 0.09, 31: 0.09, 32: 0.09, 33: 0.09, 35: 0.1, 38: 0.2, 41: 0.18, 43: 0.18, 44: 0.12 };
  const under = rim => p => {
    const k = clamp((p[1] - rim + 0.05) / 0.05); if (!k) return p;
    const l = Math.hypot(p[0] / 0.214, (p[1] - 0.04) / 0.203, (p[2] - 0.012) / 0.208); if (l <= 1) return p;
    const s = 1 + (1 / l - 1) * k; return [p[0] * s, 0.04 + (p[1] - 0.04) * s, 0.012 + (p[2] - 0.012) * s];
  };
  const ids = new WeakMap(); let next = 1;
  const id = o => { if (!o || typeof o !== 'object') return o || 0; if (!ids.has(o)) ids.set(o, next++); return ids.get(o); };
  const FIELDS = ['skin', 'hair', 'eye', 'shirt', 'shirt2', 'pants', 'shoes', 'hatColor', 'accColor', 'heldColor', 'markColor', 'hairStyle', 'eyes', 'brows', 'mouth', 'faceMark', 'shirtStyle', 'hat', 'acc', 'body', 'held'];
  const engines = new WeakMap();

  function bake(R, L, a, face) {
    const F = { late: false, seen: 0 }, st = L.shirtStyle | 0, bw = a.bw, bd = 1 + (bw - 1) * 0.55, lw = 1 + (bw - 1) * 0.75, W = S(bw, 1, bd), LW = S(lw, 1, lw), eye = L.eyes | 0;
    const make = (name, fn) => { const o = piece(a.far); fn(o); if (o.miss) F.late = true; F[name] = o.v.length ? R.mesh(o.v) : null; F[name + 'G'] = o.g.length ? R.mesh(o.g) : null; };
    const skirt = st === 7 || st === 11, tight = st === 7, arm = ARMS[st] || ['1', '1'], sleeve = st === 13 ? '#f1f5f9' : st === 4 ? L.shirt2 : L.shirt;
    // trousers: pixel art of the two legs, 4 columns each, 8 rows from the hip down
    const legArt = sx => a.cP ? SJLook.clothRuns(a.cP, 4, 8, sx > 0 ? 0 : 0.5, sx > 0 ? 0.5 : 1).flatMap(r => Array.from({ length: r.w }, (_, i) => { const cw = 0.18 * lw / 4, x = (1 - r.x - i) * cw; return [x, -(r.y + 1) * 0.0875, x + cw, -r.y * 0.0875, r.c]; })) : null;
    make('hips', o => put(o, 'p_hips', W, L.pants));
    for (const [side, sx] of [['L', -1], ['R', 1]]) {
      const m = sx < 0 ? '~' : '', art = legArt(sx);
      make('thigh' + side, o => { put(o, (tight ? 'p_leg7' : 'p_leg') + m, LW, L.pants); if (art) paint(o, art.filter(c => c[1] > -0.4), 0.004); });
      make('shin' + side, o => { put(o, (tight ? 'p_shin7' : 'p_shin') + m, LW, L.pants); if (art) paint(o, art.filter(c => c[1] <= -0.4).map(c => [c[0], c[1] + KNEE, c[2], c[3] + KNEE, c[4]]), 0.004); put(o, 'p_shoe' + m, chain(T(0, KNEE, 0), S(1 + (lw - 1) * 0.6, 1, 1)), L.shoes); });
      make('arm' + side, o => put(o, 'p_arm' + arm[0] + m, LW, sleeve, st === 5 ? L.shirt2 : L.skin));
      for (const [n, hand] of [['fore', 'p_palm'], ['fist', 'p_hand']]) if (n === 'fist' || st !== 5) make(n + side, o => { put(o, 'p_fore' + arm[1] + m, LW, sleeve, st === 5 ? L.shirt2 : L.skin); put(o, (st === 5 ? 'p_glove' : hand) + m, null, st === 5 ? L.shirt2 : L.skin); });
    }
    make('chest', o => {
      put(o, 'p_shirt' + (st > 13 ? 0 : st), W, L.shirt, st === 8 ? L.pants : st === 9 ? L.skin : L.shirt2);
      if (a.cS) { const cw = 0.44 * bw / 8, ch = 0.66 / 8; paint(o, SJLook.clothRuns(a.cS, 8, 8).flatMap(r => Array.from({ length: r.w }, (_, i) => { const x = (3 - r.x - i) * cw, y = 1.45 - (r.y + 1) * ch; return [x, y, x + cw, y + ch, r.c]; })), 0.004); }
      if ([4, 5, 8, 9, 10, 13].includes(L.acc)) put(o, 'w_acc' + L.acc, W, L.accColor, shade(L.accColor, light(L.accColor) > 0.5 ? -0.35 : 0.35));
    });
    if (skirt) make('skirt', o => put(o, 'p_skirt' + st, chain(W, T(0, -HIP, 0)), L.shirt, L.shirt2));
    if (st === 13) make('skirt', o => put(o, 'p_skirt13', chain(W, T(0, -HIP, 0)), L.shirt));
    const hat = L.hat | 0, hidden = NOFACE[hat], tone = shade(L.hatColor, light(L.hatColor) > 0.55 ? -0.45 : 0.45);
    make('head', o => {
      put(o, 'p_head', null, L.skin);
      if (face) { const u = 0.46 / 16; paint(o, SJLook.runs(face).flatMap(r => Array.from({ length: r.w }, (_, i) => { const x = (7 - r.x - i) * u, y = (7 - r.y) * u; return [x, y, x + u, y + u, r.c]; })), 0.003); }
      if (!hidden) {
        if ((L.brows | 0) !== 3) pair(o, 'p_brow' + (L.brows | 0), shade(L.hair, -0.1));
        put(o, 'p_mouth' + (L.mouth | 0), null, L.skin);
        const mk = L.faceMark | 0; if (mk) put(o, 'p_mark' + mk, null, mk === 7 || mk === 9 ? L.markColor : L.hair);
        if (eye === 1 || eye === 6 || eye === 7 || eye === 10) pair(o, 'p_eye' + eye, L.eye, L.skin);     // these never blink
        else if (eye === 4) put(o, 'p_eye10~');
        if ([1, 2, 3, 11, 12, 15].includes(L.acc)) put(o, 'w_acc' + L.acc, null, L.accColor, shade(L.accColor, 0.4));
      }
      if ((L.hairStyle | 0) !== 7 && !CLOSED[hat]) put(o, 'p_hair' + (L.hairStyle | 0), null, L.hair, null, RIM[hat] ? under(RIM[hat]) : null);
      if (hat && hat !== 14) put(o, 'w_hat' + hat, null, hat === 42 && L.hatColor === '#ef4444' ? '#a855f7' : L.hatColor, tone);
      if (hat === 25) put(o, 'w_glare', null, L.accColor === '#111827' ? '#ef4444' : L.accColor);
    });
    if (!hidden && ![1, 6, 7, 10].includes(eye)) {
      const n = eye === 4 ? 0 : eye;
      make('open', o => { put(o, 'p_eye' + n, null, L.eye, L.skin); if (eye !== 4) put(o, 'p_eye' + n + '~', null, L.eye, L.skin); });
      make('shut', o => { put(o, 'p_eye10'); if (eye !== 4) put(o, 'p_eye10~'); });
    }
    return F;
  }
  function figure(R, L, a, face) {
    let E = engines.get(R); if (!E) engines.set(R, E = new Map());
    let key = (a.far ? 'far|' : '') + id(a.cS) + '|' + id(a.cP) + '|' + id(face); for (const k of FIELDS) key += '|' + (Array.isArray(L[k]) ? L[k].join() : L[k]);
    let F = E.get(key); const now = performance.now();
    if (F && F.late && F.seen !== GL3DModels.version) { drop(R, F); F = null; }                                   // a pack came in late: once more, complete
    if (!F) {
      if (E.size > 40) { let old = null, k0; for (const [k, f] of E) if (!old || f.used < old.used) { old = f; k0 = k; } drop(R, old); E.delete(k0); }
      E.set(key, F = bake(R, L, a, face)); F.seen = GL3DModels.version;
    }
    F.used = now; return F;
  }
  const drop = (R, F) => { for (const k in F) if (F[k] && F[k].b) R.free(F[k]); };

  /* ---------- movement ---------- */
  const FORE = 0.352, UP = [0, 1, -1], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /** where a limb stands that hangs from point a and ends at b; f: about where its front looks */
  const bone = (a, b, f = UP) => { const y = unit(sub(a, b)), x = unit(cross(f, y)), z = cross(x, y); return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...a, 1]); };
  /** upper arm and forearm from the shoulder s to a hand at h, the elbow sinks towards p */
  function armTo(s, h, p) {
    const u = unit(sub(h, s)), d = Math.min(Math.hypot(...sub(h, s)), (ELBOW + FORE) * 0.999), k = (ELBOW * ELBOW - FORE * FORE + d * d) / (2 * d), q = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], v = unit(p.map((c, i) => c - u[i] * q)), r = Math.sqrt(Math.max(0, ELBOW * ELBOW - k * k)), e = s.map((c, i) => c + u[i] * k + v[i] * r);
    return [bone(s, e), bone(e, h)];
  }
  /** a: what person() worked out: tm time, bw body width, sl slide, sit, y, anim, vox and CU (pixel items), cS and cP (pixel clothes) */
  /** the packs somebody with this look needs */
  function fetchFor(L, an = {}) {
    if (!GL3DModels.has('p_head')) GL3DModels.load('people');
    if (L.hat && !GL3DModels.has('w_hat1')) GL3DModels.load('hats');
    if ((L.acc || (L.pet && !an.noPet) || L.hat === 28 || (L.held && !an.item && !an.hold && !an.noHeld)) && !GL3DModels.has('w_held1')) GL3DModels.load('wear');
  }
  function draw(R, L, base, a) {
    fetchFor(L, a.anim);
    if (!GL3DModels.has('p_head')) return false;
    const an = a.anim, t = a.tm, F = figure(R, L, a, a.CU('face')), ph = an.walk || 0, still = (1 - a.sl) * (1 - a.sit), run = ph ? clamp(an.speed == null ? 1 : an.speed) * still : 0;
    const air = an.groundY == null || a.sl || a.sit ? 0 : clamp((a.y - an.groundY - 0.15) * 4), seed = Math.abs(a.x * 1.7 + a.z * 2.3) % 6, idle = still * (1 - run) * (1 - air), sw = sin(ph) * run;
    const show = (n, m) => { if (F[n]) R.copies(F[n], m, WHITE, 0); if (F[n + 'G']) R.copies(F[n + 'G'], m, WHITE, 1); };
    const pose = (r, up, seated, slide) => mix(mix(mix(r, up, air), seated, a.sit), slide, a.sl);
    const dip = 0.3 * (1 - cos(0.62 * sw)) + run * 0.02 * (1 - cos(ph * 2)), low = chain(base, T(0, -dip, 0));
    // legs: the knee folds while the leg comes forward and stretches again before the foot lands
    show('hips', low);
    for (const s of [-1, 1]) {
      const q = s < 0 ? ph : ph + Math.PI, side = s < 0 ? 'L' : 'R';
      const hip = pose(run * (0.64 * sin(q) + 0.12), s < 0 ? 0.95 : 0.18, 1.38, s < 0 ? 1.5 : 1.2), knee = pose(run * (0.14 + 1.2 * Math.max(0, cos(q - 0.3)) ** 1.4), s < 0 ? 1.35 : 0.8, 0.7, s < 0 ? 0.1 : 0.9);
      const leg = chain(low, T(s * 0.109 * a.bw, HIP, 0), RZ(s * (0.015 + 0.05 * air + 0.06 * a.sit)), RX(hip));
      show('thigh' + side, leg); show('shin' + side, chain(leg, T(0, -KNEE, -0.012), RX(-knee), T(0, 0, 0.012)));
    }
    if (F.skirt) show('skirt', chain(low, T(0, HIP, 0), RX(1.1 * a.sit + 1.0 * a.sl + 0.06 * sw), S(1 + 0.08 * Math.abs(sw), 1, 1 + (L.shirtStyle === 11 ? 0.75 : 0.3) * Math.max(Math.abs(sw), air * 0.6))));
    // chest: leans into the run, turns against the hips, breathes at rest
    const br = idle * sin(t * 2.1 + seed) * 0.012, top = chain(low, T(0, 0.86, 0), RX(1.05 * a.sl - 0.13 * run + 0.05 * air), RY(0.16 * sw), S(1 + br, 1 + br * 0.4, 1 + br * 2), T(0, -0.86, 0));
    show('chest', top);
    const head = chain(top, T(0, NECK, 0), RX(0.1 * run - 0.5 * a.sl), RY(-0.13 * sw + idle * 0.32 * sin(t * 0.45 + seed) * clamp(sin(t * 0.21 + seed * 2) * 3)), RZ(-0.12 * a.sit * (an.steer || 0)), T(0, HEAD - NECK, 0));
    show('head', head); if (F.open) show((t * 0.27 + seed) % 1 < 0.032 ? 'shut' : 'open', head);
    // arms
    const cu = a.CU('held'), it = an.item && GL3DModels.has(an.item.m) ? an.item : null, hold = it || an.hold, item = !hold && !an.noHeld && (L.held || cu), grip = [];   // it: a model the game puts in the hand, see viewModel() in gl3d.js
    if (an.item && !it && an.item.pack) GL3DModels.load(an.item.pack);
    const ahead = it && (it.at === 'gun' || it.at === 'aim');
    // a gun is held with both hands: a long one at the shoulder, a short one out in front. an.pitch = up or down
    let gun = null; if (it && it.at === 'gun' && still > 0.5) { const reach = -GL3DModels.data(it.m).lo[2] * (it.s || 1), short = reach < 0.36, G = chain(T(...(short ? [0.05, 1.3, -0.47] : [0.14, 1.23, -0.27])), RX((an.pitch || 0) + 0.12 * run)); gun = { G, hands: [short ? [-0.03, -0.03, 0.01] : [0, 0.01, -Math.min(0.33, reach * 0.42)], [0, 0, 0]].map(p => [...chain(G, T(...p))].slice(12, 15)) }; }
    for (const s of [-1, 1]) {
      const busy = s > 0, q = s < 0 ? ph + Math.PI : ph, side = s < 0 ? 'L' : 'R', st = (an.steer || 0) * s;
      let sho = run * (0.85 * sin(q) - 0.1) + idle * (0.04 + 0.03 * sin(t * 1.4 + seed + s)), elb = run * (1.05 + 0.4 * Math.max(0, sin(q))) + idle * 0.18, out = 0.09 + 0.02 * idle * sin(t * 2.1 + seed);
      sho = pose(sho, 0.35, 0.78 + st * 0.22, s < 0 ? -1.0 : 0.6); elb = pose(elb, 0.75, 0.72, 0.35); out = pose(out, 0.75, -0.16, 0.25);
      if (an.reach) { sho = 1.36 + 0.09 * sin(t * 2.6 + seed + s * 1.4); elb = 0.2; out = 0.02; }   // both arms stretched out, as zombies do
      else if (busy && an.swing) { sho = mix(2.4 - an.swing * 2.9, 1.0, a.sit); elb = 0.35; out = 0.05; }
      else if (busy && hold) { sho = mix((ahead ? 0.45 : it && it.at === 'hang' ? 0.75 : 0.5) + sw * (ahead ? 0.06 : 0.25), 1.0, a.sit); elb = ahead ? 1.05 : it && it.at === 'hang' ? 0.25 : 0.7; out = 0.06; }
      else if (busy && item && still > 0.5) { sho = 0.12 + sw * 0.18; elb = 1.36; out = 0.06; }
      let up = chain(top, T(s * 0.268 * a.bw, SHOULDER, 0), RZ(s * out), RX(sho)), fore = chain(up, T(0, -ELBOW, 0.012), RX(elb), T(0, 0, -0.012));
      if (gun) { const [u, f] = armTo([s * 0.268 * a.bw, SHOULDER, 0], gun.hands[s < 0 ? 0 : 1], [s * 0.7, -1, 0.1]); up = chain(top, u); fore = chain(top, f); }
      show('arm' + side, up); show((F['fore' + side] && run < 0.5 && !a.sit && !gun && !(busy && (an.swing || hold || item)) ? 'fore' : 'fist') + side, fore); grip[s < 0 ? 0 : 1] = chain(fore, T(0, -0.352, -0.008), RX(-Math.PI / 2));   // +y of the grip points out of the thumb side
    }
    const G3 = (n, m, o) => GL3DModels.draw(R, n, m, o), glass = [];
    if (it) {
      const g = grip[1], k = it.s || 1; let m = gun ? chain(top, gun.G) : chain(g, it.lie ? RX(Math.PI / 2) : I);
      if (gun) ; else if (ahead || it.at === 'hang') { m = [...base]; m[12] = g[12]; m[13] = g[13]; m[14] = g[14]; if (it.at === 'hang') m = chain(m, RX(0.12 * sw), T(0, it.y || -0.46, 0)); }   // guns and lights point ahead, a lantern hangs down
      G3(it.m, chain(m, S(k, k, k)), it);
    } else if (an.hold) { if (!G3('w_stick', grip[1], { tint: an.hold, emit: an.holdGlow || 0 })) R.cube(chain(grip[1], T(0, 0.2, 0), S(0.08, 0.5, 0.08)), an.hold, 1, an.holdGlow || 0); }
    else if (cu && item) a.vox(cu, chain(grip[1], RY(Math.PI / 2), T(0, 0.24, 0)), 0.8, 0.05);
    else if (item) {
      const h = L.held, c = { tint: L.heldColor, tint2: shade(L.heldColor, light(L.heldColor) > 0.55 ? -0.4 : 0.45) };
      G3('w_held' + h, h === 4 ? chain(grip[1], RX(0.06 * sin(t * 1.3)), RZ(0.05 * sin(t * 1.7))) : grip[1], c);
      if (h === 8) for (let i = 0; i < 2; i++) G3('w_flame', chain(grip[1], T(0, 0.36, 0), RY(t * (i ? 5 : -4)), S(1 - i * 0.3, (1 + 0.22 * sin(t * 17 + i * 2)) * (1 - i * 0.25), 1 - i * 0.3)), { tint: i ? '#fde047' : '#f97316', emit: 1 });
    }
    // things on the back
    if (L.acc === 6) G3('w_acc6', chain(top, T(0, 1.42, 0.12), RX(-(0.07 + 0.62 * run + 0.35 * air + 0.04 * sin(t * 2.3 + seed) + 0.07 * run * sin(t * 9))), RY(0.05 * sin(t * 1.7))), { tint: L.accColor, tint2: shade(L.accColor, -0.35) });
    if (L.acc === 7) for (const s of [-1, 1]) G3(s < 0 ? 'w_acc7~' : 'w_acc7', chain(top, T(s * 0.07, 1.26, 0.16), RY(-s * (0.35 + sin(t * (air ? 14 : 3.2)) * (air ? 0.45 : 0.16)))), { tint: L.accColor, tint2: shade(L.accColor, light(L.accColor) > 0.6 ? -0.25 : 0.4) });
    if (L.acc === 14) G3('w_acc14', chain(low, T(0, 0.83, 0.12), RY(0.35 * sin(t * 3.1 + seed)), RX(0.1 * sin(t * 2.2) - 0.25 * run)), { tint: L.accColor, tint2: shade(L.accColor, 0.6) });
    if (L.acc === 13 && (air || run > 0.8)) for (const s of [-1, 1]) G3('w_flame', chain(top, T(s * 0.11, 0.9, 0.24), RX(Math.PI), S(0.75, (0.6 + air) * (1 + 0.25 * sin(t * 23 + s)), 0.75)), { tint: '#fb923c', emit: 1 });
    // moving parts of hats
    const hat = L.hat | 0, hm = (...m) => chain(head, ...m);
    if (hat === 14) G3('w_hat14', hm(T(0, 0.4 + 0.02 * sin(t * 3), 0), RX(0.12)), {});
    if (hat === 20) G3('w_prop', hm(T(0, 0.35, 0.01), RY(t * (12 + run * 14))), { tint: '#facc15' });
    if (hat === 24) for (let i = 0; i < 5; i++) { const q = t * 1.5 + i * 1.256; G3('w_spark', hm(T(cos(q) * 0.42, 0.28 + sin(t * 3 + i) * 0.08, sin(q) * 0.42), RY(q)), { tint: L.hatColor, emit: 1 }); }
    if (hat === 28) for (let i = 0; i < 5; i++) G3('w_flame', hm(T((i - 2) * 0.075, 0.24 - Math.abs(i - 2) * 0.03, 0.02), RY(i * 2 + t * 3), S(0.8, 0.8 + 0.3 * sin(t * 9 + i * 1.9), 0.8)), { tint: i % 2 ? '#fde047' : '#f97316', emit: 1 });
    if (hat === 39) glass.push([hm()]);
    if (hat === 41) G3('w_gear', hm(T(0.09, 0.42, -0.2), RZ(t)), {});
    const hc = a.CU('hat'), bc = a.CU('back'), bd = a.CU('badge');
    if (hc) a.vox(hc, hm(T(0, 0.5, 0)), 0.9, 0.3); if (bc) a.vox(bc, chain(top, T(0, 1.2, 0.2)), 1.1, 0.05); if (bd) a.vox(bd, chain(top, T(0.08 * a.bw, 1.25, -0.172)), 0.22, 0.02);
    // pet: trots or floats beside you
    if (!an.noPet) {
      const pc = a.CU('pet'), p = L.pet | 0, fly = [3, 5, 6, 7].includes(p), at = chain(base, T(-0.68, fly ? 0.95 + sin(t * 3) * 0.08 : Math.abs(sin(t * 4 + run * ph)) * (p === 8 || p === 4 ? 0.13 : 0.025), 0.35));
      if (pc) a.vox(pc, chain(at, T(0, 0.3, 0)), 0.6, 0.18);
      else if (p) {
        const c = { tint: L.petColor, tint2: shade(L.petColor, light(L.petColor) > 0.5 ? -0.35 : 0.4) }, sq = p === 4 ? 1 + 0.08 * sin(t * 8) : 1;
        G3('w_pet' + p, chain(at, S(1 / sq, sq, 1 / sq)), c);
        if (p === 3 || p === 7) for (const s of [-1, 1]) G3((p === 3 ? 'w_wing3' : 'w_wing7') + (s < 0 ? '~' : ''), chain(at, T(s * 0.07, 0.24, 0), RZ(s * sin(t * (p === 3 ? 15 : 8)) * 0.6)), c);
      }
    }
    for (const [m] of glass) G3('w_bubble', m, { alpha: 0.26 });                                   // last: everything behind the glass is there already
    return true;
  }
  /** the arm in first-person view: at = the elbow, the forearm hangs down from it; wrist = how far the fist is turned towards the
      fingers (0 = a held stick stands across the arm), shoulder = [x, y, z] in the world: the upper arm reaches from there to the elbow.
      Gives back the place of the grip, +y out of the thumb side */
  const armLooks = new WeakMap();
  function forearm(R, at, sleeve, skin, wrist = 0, long = true, shoulder = null) {
    if (!GL3DModels.has('p_hand')) { GL3DModels.load('people'); return null; }
    let E = armLooks.get(R); if (!E) armLooks.set(R, E = new Map());
    const key = String(sleeve) + skin + long; let m = E.get(key);
    if (!m) { const o = piece(), h = piece(), u = piece(); put(o, long ? 'p_fore1' : 'p_fore0', null, sleeve, skin); put(h, 'p_hand', null, skin); put(u, long ? 'p_arm1' : 'p_arm0', null, sleeve, skin); E.set(key, m = [o, h, u].map(q => R.mesh(q.v))); }
    const hand = wrist ? chain(at, T(0, -0.27, 0), RX(-wrist), T(0, 0.27, 0)) : at;
    R.copies(m[0], at, WHITE, 0); R.copies(m[1], hand, WHITE, 0);
    if (shoulder) {                                                                                       // y axis from the elbow to the shoulder, z axis as near to the forearm's as it gets
      const y = [shoulder[0] - at[12], shoulder[1] - at[13], shoulder[2] - at[14]], l = Math.hypot(...y) || 1;
      for (let i = 0; i < 3; i++) y[i] /= l;
      const x = cross(y, [at[8], at[9], at[10]]), n = Math.hypot(...x) || 1; for (let i = 0; i < 3; i++) x[i] /= n;
      const z = cross(x, y), k = l / ELBOW;
      R.copies(m[2], [x[0], x[1], x[2], 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0], z[1], z[2], 0, ...shoulder, 1], WHITE, 0);
    }
    return chain(hand, T(0, -0.352, -0.008), RX(-Math.PI / 2));
  }
  if (!(window.SJFX && SJFX.low)) fetchFor((window.SJLook && SJLook.cached) || {});   // so your own character is there from the start
  window.GL3DPeople = { draw, forearm, bone };
})();

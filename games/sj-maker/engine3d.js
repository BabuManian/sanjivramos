/* Game Maker — 3D games. The level grid you paint is the map seen from above; it becomes a 3D world:
   . floor   O hole (fall!)   # block (jump on it)   = tall wall   - raised ledge   I ice floor   B crumbling floor
   W water (low floor)   L lava   S spikes   J spring   X checkpoint   G goal   C coin   K key   D locked door
   H extra life   N sign   E spinning bar   F lift (goes up and down)   Z laser fence   T teleporter   P start
   MakerEngine3D.run(playElement, game, { hud, sign, onWin, onLose, onPos, ghosts, sfx, countdown, startLevel, nogl }) */
(() => {
  'use strict';
  const G3 = window.GL3D, { M } = G3;
  const T = 2;   // world units per tile
  const TILE_COL = { r: '#6b7280', w: '#b45309', m: '#94a3b8', a: '#fcd34d', q: '#bae6fd', u: '#facc15', R: '#ef4444', h: '#a16207', '.': '#7c9a5e', I: '#bae6fd', W: '#2563eb', '#': '#a16207', '=': '#78716c', '-': '#f59e0b', X: '#22c55e', S: '#9ca3af', D: '#7c2d12' };
  const SKIES = [
    { skyTop: '#2563eb', skyHorizon: '#bfdbfe', clouds: 0.6 }, { skyTop: '#9a3412', skyHorizon: '#fde68a', clouds: 0.5, sunGlow: [1, 0.6, 0.3] },
    { skyTop: '#020617', skyHorizon: '#312e81', stars: 1, amb: [0.25, 0.27, 0.4], sunCol: [0.3, 0.32, 0.5] }, { skyTop: '#1c1917', skyHorizon: '#44403c', amb: [0.3, 0.28, 0.26], sunCol: [0.35, 0.3, 0.25] },
    { skyTop: '#000000', skyHorizon: '#0f172a', stars: 1, amb: [0.28, 0.3, 0.45], sunCol: [0.4, 0.42, 0.6] }, { skyTop: '#db2777', skyHorizon: '#fce7f3', clouds: 0.5, cloudCol: [1, 0.9, 0.95] },
    { skyTop: '#14532d', skyHorizon: '#bbf7d0', clouds: 0.4 }, { skyTop: '#94a3b8', skyHorizon: '#f8fafc', clouds: 0.8 },
  ];
  function example() {
    const rows = [
      'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
      'O.P....C...OOOO....C....#.C..O',
      'O.......N..OOOO.........#....O',
      'O..........J..........E......O',
      'O.....###..OOOO....C.........O',
      'O..C..#C#..OOOOLLLLL...C.....O',
      'O.....###..OOOO..........X...O',
      'OOOO.OOOOOOOOOO..==D==..OOOOOO',
      'OOOO.OOOOOOOOOO..=...=..OOOOOO',
      'O....--...BBBB...=.G.=..ZZZ..O',
      'O.K.......BBBB...=====.....C.O',
      'O....F....OOOO..........H....O',
      'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOO',
    ];
    const w = rows[0].length;
    return { v: 1, title: 'Sky Steps 3D', template: '3d', settings: { gravity: 1, speed: 2, jump: 2, doubleJump: false, lives: 3, timer: 0, win: 'goal', stomp: false, shoot: false, theme: 0, enemySpeed: 2 }, sprites: {},
      levels: [{ w, h: rows.length, tiles: rows.join(''), signs: { [2 * w + 8]: 'WASD to move, Space to jump, drag the mouse to look around.\nFind the key 🔑 to open the castle door!' } }] };
  }
  // looks for the characters you can talk to (same format as SanjivramOS avatars; missing fields use the defaults)
  const NPC_LOOK = { n: { shirt: '#2563eb', pants: '#1f2937', hair: '#78350f' }, z: { shirt: '#7c3aed', pants: '#5b21b6', hair: '#e5e7eb' }, '@': { shirt: '#94a3b8', pants: '#475569', skin: '#cbd5e1', hair: '#64748b' }, k: { shirt: '#94a3b8', pants: '#334155', hair: '#cbd5e1' } };
  /* ---------- finished 3D models (sj-gamekit/library3d.js) ----------
     A block with a 3D model as its look works the same as before, only what you see changes. Models placed on the map
     (level.props) stand on the floor, or on top of the block in their cell. */
  const L3 = window.GL3DLibrary || null, PI = Math.PI;
  const WHO = { n: 'villager', z: 'wizard', '@': 'robot', k: 'knight', 'é': 'queen', 'í': 'alien', 'ó': 'chef', d: 'dog', 'á': 'cat', 'ú': 'bird' };
  // what stands there when a block has no look of its own: model, height in metres, colour
  const STAND = { t: ['oak', 3.7], o: ['bush', 1], '*': ['flower', 0.7], p: ['grass', 0.6], '~': ['cloud', 0.9], 1: ['mushroom', 0.95], 2: ['crystal', 1.45], 3: ['rock', 0.8], x: ['lantern', 0.55], 'à': ['palm', 4.2], 'è': ['snowman', 1.8], 'ì': ['pumpkin', 0.9], 'ò': ['statue', 2], 'ù': ['flag', 2.4], 'ê': ['lantern', 0.9], 'û': ['flower', 1.3, '#facc15'], ',': ['rock', 0.3] };
  const TAKE = { G: ['trophy', '#facc15'], H: ['heart', '#ef4444'], K: ['key', '#fde047'], $: ['gem', '#22d3ee'], '+': ['star', '#facc15'], s: ['battery', '#38bdf8'], j: ['w_acc7', '#f8fafc'], b: ['w_pistol', '#a855f7'], 0: ['w_held3', '#38bdf8'] };   // things you pick up
  const LIT = { lamp: [1.15, 5.75, 0], pole_light: [0, 5.3, 0], lantern: [0, 0.25, 0], w_held8: [0, 0.6, 0], fireplace: [0, 0.5, -0.4], pumpkin: [0, 0.45, 0], crystal: [0, 0.9, 0], festive_tree: [0, 2.2, 0], ball_orb: [0, 0.5, 0], power: [0, 0.4, 0], campfire: [0, 0.7, 0], fire: [0, 0.6, 0], beacon: [0, 3.6, 0], candle: [0, 0.42, 0], solar_lamp: [0, 2.2, 0], marker: [0, 0.3, 0], terminal: [0, 0.25, -0.3] };   // the shining spot of models with a light
  const sizeOf = id => { const b = L3.box(id); return [b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]]; };
  const near1 = r => r > 0.74 && r < 1.35, blocky = d => near1(d[0] / d[2]) && near1(d[1] / Math.max(d[0], d[2]));   // about as wide as high: fills a whole block
  /** puts the middle of a model on (x, z), its feet at y; ry: turn, k: times its natural size */
  const place = (id, x, y, z, ry, k) => { const b = L3.box(id); return M.chain(M.T(x, y, z), M.RY(ry), M.S(k), M.T(-(b.lo[0] + b.hi[0]) / 2, 0, -(b.lo[2] + b.hi[2]) / 2)); };
  /** stretches a model into a box; turns in steps of a quarter */
  function fill(id, b, ry) {
    const n = L3.box(id), d = sizeOf(id), q = Math.round(ry / (PI / 2)), w = b[3] - b[0], l = b[5] - b[2], odd = q & 1;
    return M.chain(M.T((b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2), M.RY(q * PI / 2), M.S((odd ? l : w) / d[0], (b[4] - b[1]) / d[1], (odd ? w : l) / d[2]), M.T(-(n.lo[0] + n.hi[0]) / 2, -n.lo[1], -(n.lo[2] + n.hi[2]) / 2));
  }
  const trisOf = id => { const X = window.GL3DIndex || {}, it = L3.items.get(id); return it.look ? 9000 : it.parts ? it.parts(0, 0).reduce((n, p) => n + ((X[p[0].replace('~', '')] || [])[4] || 0), 0) : (X[id] || [])[4] || 500; };
  /** the average colour of a model: far away its blocks are drawn as plain boxes */
  const tones = new Map();
  function toneOf(id, t) {
    const key = id + (t || ''); if (tones.has(key)) return tones.get(key); const d = window.GL3DModels && GL3DModels.data(id), it = L3.items.get(id), tint = G3.hex(t || it.t || '#ffffff'), c = [0, 0, 0]; let n = 0;
    if (d) for (const l of 'STUGH') { const v = d[l], own = l === 'S' || l === 'G'; if (v) for (let i = 0; i < v.length; i += 27) { n++; for (let a = 0; a < 3; a++) c[a] += v[i + 6 + a] * (own ? 1 : tint[a]); } }
    const out = c.map(v => (n ? v / n : 0.6)); tones.set(key, out); return out;
  }
  function run(host, game, o = {}) {
    MakerEngine.tidyModels(game);
    const cv = document.createElement('canvas'); cv.className = 'pc3d'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    host.insertBefore(cv, host.firstChild);
    const tags = document.createElement('div'); tags.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'; host.insertBefore(tags, cv.nextSibling);
    let R = null; if (!o.nogl) try { R = G3.create(cv, { maxDpr: 1.5 }); } catch (e) { console.warn(e); }
    const IN = G3.Input(cv, o.preview ? { lock: false } : {});
    const set = Object.assign({ speed: 2, jump: 2, lives: 3, timer: 0, win: 'goal', theme: 0, enemySpeed: 2, doubleJump: false }, game.settings || {});
    const input = { l: false, r: false, u: false, d: false, a: false, b: false, aPressed: false, bPressed: false };
    let li = o.startLevel || 0, W = null, coins = 0, totalCoins = 0, keys = 0, lives = set.lives || Infinity, deaths = 0, levelT = 0, totalT = 0, state = 'count', countT = o.countdown || 0, raf = 0, last = performance.now(), doors = [], teles = [], signs = [], npcs = [], tpCool = 0, speedT = 0, timeLeft = 0, signShown = null;
    const look = () => window.SJLook ? SJLook.cached : null, low = !!(window.SJFX && SJFX.low);
    let stands = [], shown = [], plain = [], sortT = 0, alive = true, asked = '';
    const lookFor = ch => { const spr = game.sprites && game.sprites[ch]; return L3 && spr && spr.lib && L3.items.has(spr.lib) && L3.ready(spr.lib) ? spr : null; };
    const takeFor = ch => { const d = !low && R && L3 && TAKE[ch]; return d && L3.ready(d[0]) ? { lib: d[0], t: d[1] } : null; };
    /** models this game still has to load: the ones you chose, and people, animals and plants for the blocks that have no look */
    function missing() {
      if (!L3) return []; const ids = MakerEngine.modelIds(game);
      if (!low && R) {
        const seen = new Set(); for (const l of game.levels) for (const c of l.tiles) seen.add(c);
        for (const c of seen) { if (WHO[c]) ids.push(WHO[c]); if (STAND[c]) ids.push(...defaultFor(c, 0, 0, 1)); if (TAKE[c]) ids.push(TAKE[c][0]); }
        ids.push('boy'); const me = look(); if ((me && (me.hat || me.acc || me.held)) || (window.Obby3D && Obby3D.xmasOn())) ids.push('w_hat1');
      }
      return ids.filter(id => L3.items.has(id) && !L3.ready(id));
    }
    function defaultFor(ch, x, y, all) {
      const th = +set.theme || 0, d = STAND[ch]; if (!d) return []; let id = d[0];
      if (ch === 't') id = th === 5 ? 'lollipop' : th === 7 ? 'pine_snow' : th === 6 && (all || (x * 7 + y * 3) % 5 < 3) ? 'pine' : 'oak';
      if (ch === '3' || ch === ',') id = th === 7 ? 'rock_snow' : th === 6 ? 'rock_moss' : 'rock';
      return all ? [id, d[0]] : [id, d[1], d[2]];
    }
    const spinOf = (x, y) => ((x * 73 + y * 151) % 63) / 10;   // plants do not all look the same way
    function stand(id, m, q = {}, more) { const d = sizeOf(id), k = Math.hypot(m[0], m[1], m[2]); const s = Object.assign({ id, m, t: q.t, u: q.u, a: q.a || '', x: m[12], y: m[13], z: m[14], r: Math.hypot(d[0], d[1], d[2]) * k / 2, tri: trisOf(id), ph: (m[12] * 3 + m[14] * 7) % 6 }, more); stands.push(s); return s; }
    const hideAll = cell => { for (const ob of cell) if (!ob.base) { ob.hidden = true; ob.trim = false; } };
    /** shows a cell's block as a 3D model without changing how it works */
    function dress(ch, cell, x, y, chunk) {
      if (!L3) return; const spr = lookFor(ch) || (game.sprites && game.sprites[ch] ? null : takeFor(ch)), x0 = x * T, z0 = y * T, cx = x0 + T / 2, cz = z0 + T / 2;
      if (!spr) {   // no look of its own: plants, rocks and lamps get a fitting model
        const [id, h, t] = low || !R ? [] : defaultFor(ch, x, y); if (!id || !L3.ready(id)) return;
        const k = h / sizeOf(id)[1];
        if (ch === 'x') { stand(id, place(id, cx, 1.4, cz, 0, k), { t }); return; }
        if (ch === '~') { hideAll(cell); stand(id, M.chain(M.T(0, 3.85, 0), place(id, cx, 0, cz, 0, k)), { a: 'bob' }); return; }
        if (ch === 'p' || ch === ',') { for (let i = 0; i < 3; i++) { const a = spinOf(x, y) + i * 2.1; stand(id, place(id, cx + Math.cos(a) * 0.55, 0, cz + Math.sin(a) * 0.55, a, k * (1 - i * 0.18)), { t }); } return; }
        if (ch !== 'o' && ch !== 't' && ch !== '1' && ch !== '2' && ch !== '3' && cell.length > 1) return;
        hideAll(cell); stand(id, place(id, cx, 0, cz, /[èòùê]/.test(ch) ? PI : spinOf(x, y), k), { t }); return;
      }
      const id = spr.lib, d = sizeOf(id), size = spr.s || 1, ry = spr.ry || 0, most = Math.max(...d), q = { t: spr.t, u: spr.u, a: spr.anim === 'spin' || spr.anim === 'bob' ? spr.anim : '' };
      const cube = size === 1 && blocky(d), base = cell.find(ob => ob.base), main = cell.find(ob => !ob.base), draw = (m, more) => L3.draw(R, id, m, Object.assign({ t: q.t, u: q.u, time: W.t }, more));
      const onFloor = (k, extra, floorY = 0) => stand(id, place(id, cx, floorY, cz, ry, k), q, extra), bodies = m => { if (!o.preview) for (const b of L3.solids(id, Math.hypot(m[0], m[1], m[2]), ry)) cell.push({ k: 'solid', hidden: true, trim: false, chunk, b: [b[0] + m[12], b[1] + m[13], b[2] + m[14], b[3] + m[12], b[4] + m[13], b[5] + m[14]] }); };
      const kind = main && main.k;
      if (WHO[ch] || ch === 'P' || ch === 'O') return;   // characters are drawn where they stand now
      if (!main && ('IU!W'.includes(ch) || !MakerEngine.SOLID.has(ch))) {
        if ('IU!W'.includes(ch) && base) { base.hidden = true; const top = base.b[4]; stand(id, cube ? fill(id, [x0, top - T, z0, x0 + T, top, z0 + T], ry) : place(id, cx, top - d[1] * T * size / Math.max(d[0], d[2]), cz, ry, T * size / Math.max(d[0], d[2])), q); }
        else onFloor(ch === 'T' ? 1.7 * size / most : T * size / most);
        return;
      }
      if (!main || (kind === 'solid' && main.b[4] <= 3.6 && main.b[1] === -1)) {   // a block you can stand on
        const top = main ? main.b[4] : 1.2; if (!base) cell.push({ k: 'solid', b: [x0, -1, z0, x0 + T, 0, z0 + T], col: (x + y) % 2 ? '#7c9a5e' : '#86a868', chunk, base: true });
        if (cube) {
          if (main) hideAll([main]); else cell.push({ k: 'solid', hidden: true, trim: false, chunk, b: [x0, 0, z0, x0 + T, top, z0 + T] });
          for (let t = top; t > 0.05; t -= T) stand(id, fill(id, [x0, t - T, z0, x0 + T, t, z0 + T], ry), q, { cube: M.chain(M.T(cx, t - T / 2, cz), M.S(T)) });
        } else { if (main) cell.splice(cell.indexOf(main), 1); const s = onFloor(size * Math.min(T / d[0], T / d[2], Math.max(T, top) / d[1])); bodies(s.m); }
        return;
      }
      if (ch === 'D') { hideAll(cell); const door = doors[doors.length - 1]; stand(id, place(id, cx, 0, cz, ry, size * Math.min(T / d[0], T / d[2], 3.6 / d[1])), q, { when: () => !door.open }); return; }
      if (kind === 'solid') {
        if (ch === '-' || ch === 'c') { hideAll(cell); const b = main.b, k = T * size / Math.max(d[0], d[2]); stand(id, cube ? fill(id, b, ry) : place(id, cx, b[4] - d[1] * k, cz, ry, k), q); return; }
        for (let i = cell.length - 1; i >= 0; i--) if (!cell[i].base) cell.splice(i, 1);
        const s = onFloor(T * size / most); bodies(s.m); return;
      }
      if (kind === 'kill') { hideAll(cell); const wide = Math.max(d[0], d[2]); if (ch === 'L') stand(id, cube ? fill(id, [x0, 0.05 - T, z0, x0 + T, 0.05, z0 + T], ry) : place(id, cx, 0.05 - d[1] * T / wide, cz, ry, T * size / wide), q); else onFloor(size * Math.min(T * 0.95 / wide, 1.4 / d[1])); return; }
      if (kind === 'coin' || kind === 'power') {
        const k = size * (ch === 'G' ? 1.5 : 0.95) / most, col = G3.hex(q.t || main.col || '#facc15');
        main.paint = (r, ob) => { if (ob.taken) return true; const c = ob.cur, px = (c[0] + c[3]) / 2, py = (c[1] + c[4]) / 2 + Math.sin((ob.ang || W.t * 2) * 1.3) * 0.1, pz = (c[2] + c[5]) / 2; if (!draw(place(id, px, py - d[1] * k / 2, pz, W.t * 1.6 + (ob.phase || 0), k), { emit: 0.12 })) return false; r.glow([px, py, pz], ch === 'G' ? 1.7 : 1, col, 0.32); return true; };
        return;
      }
      if (kind === 'spin' || kind === 'laser') {   // the bar or beam stays: that is what hurts
        const k = size * (ch === '%' ? 2.6 : ch === 'Y' ? 1.1 : 1.5) / most;
        main.paint = () => { const P = W.P, at = kind === 'laser' ? (ch === 'Q' ? [cx, z0 + 0.25] : [x0 + 0.25, cz]) : [cx, cz]; draw(place(id, at[0], 0, at[1], o.preview ? ry : Math.atan2(at[0] - P.x, at[1] - P.z), k), { walk: W.t * 7 }); return false; };
        return;
      }
      // something you stand on that moves, falls away or does something: the model's top is the top of the platform
      const wide = Math.max(d[0], d[2]), k = T * size / wide;
      main.paint = (r, ob) => {
        const c = ob.cur; if (kind === 'vanish' && !(ob.vis > 0)) return true; const down = kind === 'vanish' ? (1 - ob.vis) * 0.6 : 0, a = kind === 'vanish' && ob.vis < 1 ? Math.max(0.15, ob.vis) : 1;
        if (kind === 'cp') { const on = W.cpStage != null && ob.stage <= W.cpStage; r.box(c[0], c[1], c[2], c[3], c[4], c[5], on ? '#16a34a' : '#64748b'); draw(place(id, cx, c[4], cz, ry, T * 0.9 * size / most), { emit: on ? 0.25 : 0 }); if (on) r.glow([cx, c[4] + 0.6, cz], 1.4, [0.3, 1, 0.5], 0.3); return true; }
        const mx = (c[0] + c[3]) / 2, mz = (c[2] + c[5]) / 2, top = c[4] - down, m = cube ? fill(id, [c[0], top - T, c[2], c[3], top, c[5]], ry) : place(id, mx, top - d[1] * k, mz, ry, k);
        if (!draw(m, { alpha: a })) return false; if (kind === 'tramp') r.glow([mx, c[4] + 0.2, mz], 1.2, [0.3, 1, 0.5], 0.3); return kind !== 'conv';
      };
    }
    /** the models placed on the map */
    function addProps(L, tops, start) {
      for (const no of Object.keys(L.props || {})) {
        const p = L.props[no]; if (!p || !L3 || !L3.items.has(p.m) || !L3.ready(p.m)) continue;
        const x = no % L.w, y = Math.floor(no / L.w), k = p.s || 1, ry = p.ry || 0, m = place(p.m, (x + 0.5) * T, (tops[no] || 0) + (p.y || 0), (y + 0.5) * T, ry, k); stand(p.m, m, p);
        if (p.solid && !o.preview) for (const b of L3.solids(p.m, k, ry)) {
          const c = [b[0] + m[12], b[1] + m[13], b[2] + m[14], b[3] + m[12], b[4] + m[13], b[5] + m[14]];
          if (start[0] > c[0] - 0.4 && start[0] < c[3] + 0.4 && start[2] > c[2] - 0.4 && start[2] < c[5] + 0.4 && c[1] < 1.9 && c[4] > 0.4) continue;   // never build around the player
          W.add({ k: 'solid', hidden: true, trim: false, b: c, chunk: Math.floor(y / 6) });
        }
      }
    }
    const DO = { t: null, u: null, time: 0, walk: 0, far: false, shadow: true };
    /** draws the models that stand still: the nearest and biggest first, until there are enough triangles for one picture */
    function drawStands(r, cam, all) {
      const now = performance.now(), e = cam.eye, f = G3.dirOf(cam.yaw || 0, cam.pitch || 0);
      if (now > sortT) {
        sortT = now + 260; shown.length = plain.length = 0; let left = r.low ? 130000 : 460000;
        for (const s of stands) { s.d = Math.max(0, Math.hypot(s.x - e[0], s.y - e[1], s.z - e[2]) - s.r); s.key = s.d / (s.r + 0.6); }
        stands.sort((a, b) => a.key - b.key);
        for (const s of stands) { if (!all && s.d > 34 + s.r * 38) continue; if (left > 0 && !(s.cube && s.d > (r.low ? 14 : 46))) { shown.push(s); left -= s.tri * (s.d > 40 && window.GL3DIndex && GL3DIndex[s.id + '_lo'] ? 0.25 : 1); } else if (s.cube) plain.push(s); }
      }
      for (const s of shown) {
        if (s.when && !s.when()) continue; const dx = s.x - e[0], dy = s.y - e[1], dz = s.z - e[2]; if (dx * f[0] + dy * f[1] + dz * f[2] < -s.r - 7) continue;
        DO.t = s.t; DO.u = s.u; DO.time = W.t + s.ph; DO.walk = s.a === 'walk' ? W.t * 7 + s.ph : 0; DO.far = s.d > 40;
        const m = s.a === 'spin' ? turned(s, W.t * 0.8) : s.a === 'bob' ? M.chain(M.T(0, Math.sin(W.t * 1.7 + s.ph) * 0.14, 0), s.m) : s.a === 'wobble' ? M.chain(M.T(s.x, s.y, s.z), M.RZ(Math.sin(W.t * 2.4 + s.ph) * 0.09), M.T(-s.x, -s.y, -s.z), s.m) : s.a === 'pulse' ? grown(s, 1 + Math.sin(W.t * 4 + s.ph) * 0.06) : s.m;
        L3.draw(r, s.id, m, DO); const l = LIT[s.id]; if (l && s.d < 60) { const k = Math.hypot(m[0], m[1], m[2]); r.glow([m[0] * l[0] + m[4] * l[1] + m[8] * l[2] + m[12], m[1] * l[0] + m[5] * l[1] + m[9] * l[2] + m[13], m[2] * l[0] + m[6] * l[1] + m[10] * l[2] + m[14]], Math.min(2.6, 0.5 + 0.55 * k), [1, 0.8, 0.45], 0.4); }
      }
      for (const s of plain) if (!s.when || s.when()) r.cube(s.cube, s.tone || (s.tone = toneOf(s.id, s.t)));
    }
    const middle = s => { const b = L3.box(s.id), x = (b.lo[0] + b.hi[0]) / 2, z = (b.lo[2] + b.hi[2]) / 2, m = s.m; return [m[0] * x + m[8] * z + m[12], m[1] * x + m[9] * z + m[13], m[2] * x + m[10] * z + m[14]]; };
    const turned = (s, a) => { const c = s.mid || (s.mid = middle(s)); return M.chain(M.T(c[0], 0, c[2]), M.RY(a), M.T(-c[0], 0, -c[2]), s.m); };
    const grown = (s, k) => { const c = s.mid || (s.mid = middle(s)); return M.chain(M.T(...c), M.S(k), M.T(-c[0], -c[1], -c[2]), s.m); };
    /** people and animals of the level */
    function drawWho(r, n, yaw, walk) {
      const spr = lookFor(n.ch), id = spr ? spr.lib : L3 && !low && WHO[n.ch] && L3.ready(WHO[n.ch]) ? WHO[n.ch] : null;
      if (id) { const k = spr ? T * 0.97 * (spr.s || 1) / Math.max(...sizeOf(id)) : 'dáú'.includes(n.ch) ? 1.3 : 1; if (L3.draw(r, id, place(id, n.x, n.y, n.z, yaw, k), { t: spr && spr.t, u: spr && spr.u, time: W.t + n.x, walk, shadow: true })) return; }
      if ('dáú'.includes(n.ch)) { const s = -Math.sin(yaw), c = -Math.cos(yaw); r.box(n.x - 0.35, n.y + 0.25, n.z - 0.35, n.x + 0.35, n.y + 0.7, n.z + 0.35, '#b45309'); r.box(n.x + s * 0.45 - 0.22, n.y + 0.55, n.z + c * 0.45 - 0.22, n.x + s * 0.45 + 0.22, n.y + 0.95, n.z + c * 0.45 + 0.22, '#92400e'); return; }
      r.person(NPC_LOOK[n.ch] || null, n.x, n.y, n.z, yaw, { walk, speed: walk ? 1 : 0 });
    }
    function drawHero(r, P) {
      const spr = lookFor('P'); if (!spr) return false; const id = spr.lib, k = T * 0.95 * (spr.s || 1) / Math.max(...sizeOf(id)), go = P.ground && Math.hypot(P.vx, P.vz) > 0.4;
      return L3.draw(r, id, place(id, P.x, P.y, P.z, P.yaw, k), { t: spr.t, u: spr.u, time: W.t, walk: go ? P.walk || 0.01 : 0, shadow: true });
    }
    function loadLevel(i) {
      li = i; const L = game.levels[i]; doors = []; teles = []; signs = []; npcs = []; stands = []; sortT = 0; speedT = 0; keys = 0; levelT = 0; timeLeft = set.timer || 0;
      if (W) W.clear();
      W = Obby3D.create({ R, input: IN, look, drawYou: lookFor('P') ? drawHero : null, onDie, onCoin: () => { coins++; o.sfx && o.sfx('coin'); }, onPower, onCheckpoint: () => o.sfx && o.sfx('power') });
      W.speedMul = [0.75, 0.75, 1, 1.3][set.speed] || 1; W.jumpMul = [0.85, 0.85, 1, 1.15][set.jump] || 1; W.doubleJump = !!set.doubleJump;
      let start = [T / 2, 0, T / 2], cpN = 0; totalCoins = 0; coins = 0;
      const espd = [0.8, 0.8, 1.4, 2.2][set.enemySpeed] || 1.4;
      let cell = []; const put = ob => { cell.push(ob); return ob; }, tops = {};
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        cell = []; const ch = L.tiles[y * L.w + x], x0 = x * T, z0 = y * T, x1 = x0 + T, z1 = z0 + T, cx = x0 + T / 2, cz = z0 + T / 2, chunk = Math.floor(y / 6);
        const floor = (top = 0, col) => put({ base: true, k: 'solid', b: [x0, top - 1, z0, x1, top, z1], col: col || ((x + y) % 2 ? '#7c9a5e' : '#86a868'), chunk });
        { const spr = game.sprites && game.sprites[ch];   // a block with a model look: a solid block built from the model's cubes
          if (spr && spr.vox && window.MakerModels && MakerEngine.SOLID.has(ch)) { floor(); W.add({ k: 'solid', b: [x0, 0, z0, x1, T, z1], vox: spr.vox, chunk, trim: false }); continue; } }
        switch (ch) {
          case 'O': break;
          case '#': put({ k: 'solid', b: [x0, -1, z0, x1, 1.2, z1], col: TILE_COL['#'], chunk }); break;
          case '=': put({ k: 'solid', b: [x0, -1, z0, x1, 3.6, z1], col: TILE_COL['='], chunk }); break;
          case '-': floor(); put({ k: 'solid', b: [x0, 1.6, z0, x1, 2.1, z1], col: TILE_COL['-'], chunk }); break;
          case 'I': floor(0, TILE_COL.I); break;
          case 'W': floor(-0.5, TILE_COL.W); break;
          case 'B': put({ k: 'vanish', b: [x0, -0.6, z0, x1, 0, z1], col: '#fde68a', chunk }); break;
          case 'L': put({ k: 'kill', b: [x0, -1, z0, x1, 0.05, z1], col: '#f97316', chunk }); break;
          case 'S': floor(); put({ k: 'kill', b: [x0 + 0.2, 0, z0 + 0.2, x1 - 0.2, 0.45, z1 - 0.2], col: '#9ca3af', chunk, glow: false }); break;
          case 'J': put({ k: 'tramp', b: [x0, -0.6, z0, x1, 0, z1], chunk, power: 16 }); break;
          case 'X': put({ k: 'cp', b: [x0, -0.8, z0, x1, 0, z1], chunk, stage: ++cpN }); break;
          case 'F': put({ k: 'move', b: [x0, -0.6, z0, x1, 0, z1], chunk, axis: 'y', amp: 1.6, speed: espd * 0.8, phase: x + y }); break;
          case 'G': floor(); put({ k: 'power', b: [cx - 0.5, 0.6, cz - 0.5, cx + 0.5, 1.6, cz + 0.5], chunk, type: 'goal', col: '#facc15' }); break;
          case 'C': floor(); put({ k: 'coin', b: [cx - 0.3, 0.6, cz - 0.3, cx + 0.3, 1.2, cz + 0.3], chunk }); totalCoins++; break;
          case 'H': floor(); put({ k: 'power', b: [cx - 0.3, 0.6, cz - 0.3, cx + 0.3, 1.4, cz + 0.3], chunk, type: 'heart', col: '#ef4444' }); break;
          case 'K': floor(); put({ k: 'power', b: [cx - 0.3, 0.6, cz - 0.3, cx + 0.3, 1.4, cz + 0.3], chunk, type: 'key', col: '#fde047' }); break;
          case 'D': floor(); { const id = 'door' + doors.length; put({ k: 'solid', b: [x0, 0, z0, x1, 3.6, z1], col: TILE_COL.D, chunk: id, trim: '#fbbf24' }); doors.push({ id, x: cx, z: cz }); } break;
          case 'N': floor(); put({ k: 'solid', b: [cx - 0.08, 0, cz - 0.08, cx + 0.08, 1.4, cz + 0.08], col: '#78350f', chunk, trim: false }); put({ k: 'solid', b: [cx - 0.6, 1.1, cz - 0.06, cx + 0.6, 1.7, cz + 0.06], col: '#d6a756', chunk, trim: false }); signs.push({ x: cx, z: cz, text: (L.signs || {})[y * L.w + x] || '' }); break;
          case 'E': floor(); put({ k: 'spin', b: [cx - 0.1, 0, cz - 0.1, cx + 0.1, 1, cz + 0.1], chunk, len: T * 0.9, speed: espd, y: 0.55, phase: x * 1.3 + y }); break;
          case 'Z': floor(); put({ k: 'laser', b: [x0, 0, cz - 0.1, x1, 2, cz + 0.1], chunk, period: 2.4 / espd * 1.4, on: 0.45, phase: x * 0.3 }); break;
          case 'T': floor(0, '#6d28d9'); teles.push({ x: cx, z: cz }); break;
          case 'P': floor(); start = [cx, 0.05, cz]; break;
          case 'r': case 'w': case 'm': case 'a': case 'q': case 'u': case 'R': case 'h': put({ k: 'solid', b: [x0, -1, z0, x1, 1.2, z1], col: TILE_COL[ch], chunk }); break;
          case 'U': floor(0, '#3b82f6'); break;
          case '!': floor(0, '#ef4444'); break;
          case 'c': floor(); put({ k: 'solid', b: [x0, 1.6, z0, x1, 2.1, z1], col: '#f8fafc', chunk }); break;
          case '?': put({ k: 'solid', b: [x0, -1, z0, x1, 1.2, z1], col: '#f59e0b', chunk }); put({ k: 'coin', b: [cx - 0.3, 1.7, cz - 0.3, cx + 0.3, 2.3, cz + 0.3], chunk }); totalCoins++; break;
          case '>': case '<': put({ k: 'conv', b: [x0, -1, z0, x1, 0, z1], chunk, dir: [ch === '>' ? 1 : -1, 0], speed: 3 }); break;
          case 'M': put({ k: 'move', b: [x0, -0.6, z0, x1, 0, z1], chunk, axis: 'x', amp: 3, speed: espd * 0.6, phase: x + y }); break;
          case 'V': put({ k: 'move', b: [x0, -0.6, z0, x1, 0, z1], chunk, axis: 'y', amp: 1.6, speed: espd * 0.8, phase: x + y }); break;
          case '$': floor(); put({ k: 'coin', b: [cx - 0.3, 0.6, cz - 0.3, cx + 0.3, 1.2, cz + 0.3], chunk }); totalCoins++; break;
          case '+': case 'j': case 's': case 'b': case '0': floor(); put({ k: 'power', b: [cx - 0.3, 0.6, cz - 0.3, cx + 0.3, 1.4, cz + 0.3], chunk, type: { '+': 'star', j: 'wings', s: 'speed', b: 'blaster', 0: 'shield' }[ch], col: { '+': '#fde047', j: '#f8fafc', s: '#ef4444', b: '#475569', 0: '#38bdf8' }[ch] }); break;
          case 'e': case 'i': floor(); put({ k: 'kill', b: [x0 + 0.3, 0, z0 + 0.3, x1 - 0.3, 0.7, z1 - 0.3], col: ch === 'i' ? '#bae6fd' : '#16a34a', chunk, glow: false }); break;
          case 'Y': case 'A': case 'f': case '%': floor(); put({ k: 'spin', b: [cx - 0.1, 0, cz - 0.1, cx + 0.1, 1, cz + 0.1], chunk, len: T * { Y: 0.7, A: 0.9, f: 1.3, '%': 1.7 }[ch], speed: espd * { Y: 1, A: 1.6, f: 0.9, '%': 0.7 }[ch], y: 0.55, phase: x * 1.3 + y }); break;
          case 'Q': floor(); put({ k: 'laser', b: [cx - 0.1, 0, z0, cx + 0.1, 2, z1], chunk, period: 2.4 / espd * 1.4, on: 0.45, phase: y * 0.4 }); break;
          case 'n': case 'z': case '@': case 'k': case 'd': { floor(); const text = (L.signs || {})[y * L.w + x] || (ch === 'd' ? 'Woof! 🐶' : ''); npcs.push({ ch, x: cx, z: cz, y: 0 }); if (text && ch !== 'd') signs.push({ x: cx, z: cz, text, npc: npcs[npcs.length - 1] }); break; }
          case 't': floor(); put({ k: 'solid', b: [cx - 0.2, 0, cz - 0.2, cx + 0.2, 2.2, cz + 0.2], col: '#78350f', chunk, trim: false }); put({ k: 'solid', b: [cx - 0.9, 2, cz - 0.9, cx + 0.9, 3.4, cz + 0.9], col: '#16a34a', chunk, trim: false }); break;
          case 'o': floor(); put({ k: 'solid', b: [x0 + 0.2, 0, z0 + 0.2, x1 - 0.2, 0.8, z1 - 0.2], col: '#16a34a', chunk, trim: false }); break;
          case '3': floor(); put({ k: 'solid', b: [x0 + 0.3, 0, z0 + 0.3, x1 - 0.3, 0.6, z1 - 0.3], col: '#78716c', chunk, trim: false }); break;
          case '4': floor(); put({ k: 'solid', b: [x0, 0, cz - 0.08, x1, 0.9, cz + 0.08], col: '#d6a756', chunk, trim: false }); break;
          case '2': floor(); put({ k: 'solid', b: [cx - 0.25, 0, cz - 0.25, cx + 0.25, 1.3, cz + 0.25], col: '#a855f7', chunk, trim: false }); break;
          case '1': floor(); put({ k: 'solid', b: [cx - 0.1, 0, cz - 0.1, cx + 0.1, 0.5, cz + 0.1], col: '#fef3c7', chunk, trim: false }); put({ k: 'solid', b: [cx - 0.4, 0.5, cz - 0.4, cx + 0.4, 0.8, cz + 0.4], col: '#dc2626', chunk, trim: false }); break;
          case 'x': floor(); put({ k: 'solid', b: [cx - 0.08, 0, cz - 0.08, cx + 0.08, 1.4, cz + 0.08], col: '#78350f', chunk, trim: false }); break;
          case '~': floor(); put({ k: 'solid', b: [x0, 4, z0 + 0.3, x1, 4.6, z1 - 0.3], col: '#f8fafc', chunk, trim: false }); break;
          case 'é': case 'í': case 'ó': case 'á': case 'ú': { floor(); const text = (L.signs || {})[y * L.w + x] || ''; npcs.push({ ch, x: cx, z: cz, y: 0 }); if (text) signs.push({ x: cx, z: cz, text, npc: npcs[npcs.length - 1] }); break; }
          default: floor();
        }
        if (L.props && L.props[y * L.w + x]) { let t = -9; for (const ob of cell) if (ob.k === 'solid' && ob.trim !== false) t = Math.max(t, ob.b[4]); tops[y * L.w + x] = t > -9 ? t : 0; }
        dress(ch, cell, x, y, chunk); for (const ob of cell) W.add(ob);
      }
      addProps(L, tops, start);
      W.build(); W.place(...start); W.cpStage = 0;
      W.cam.yaw = Math.PI; W.cam.pitch = -0.45; W.cam.dist = 8;
      W.killY = -12;
      o.onLevel && o.onLevel(i);
    }
    function onPower(ob) {
      if (ob.type === 'goal') { if (set.win === 'coins' && coins < totalCoins) { ob.taken = false; banner(`Collect all the coins first (${coins}/${totalCoins})`); return; } levelDone(); }
      if (ob.type === 'heart') { if (lives !== Infinity) lives++; o.sfx && o.sfx('power'); }
      if (ob.type === 'key') { keys++; banner('🔑 Got a key — find a locked door'); }
      if (ob.type === 'star' || ob.type === 'shield') { if (lives !== Infinity) lives++; banner(ob.type === 'star' ? '⭐ Super star — extra life!' : '🛡️ Shield — extra life!'); o.sfx && o.sfx('power'); }
      if (ob.type === 'wings') { W.doubleJump = true; banner('🪽 Double jump!'); o.sfx && o.sfx('power'); }
      if (ob.type === 'speed') { if (!speedT) W.speedMul *= 1.35; speedT = 8; banner('👟 Super speed!'); o.sfx && o.sfx('power'); }
      if (ob.type === 'blaster') { coins += 5; banner('🔫 +5 coins'); o.sfx && o.sfx('coin'); }
    }
    let bannerT = 0, bannerTxt = '';
    const banner = t => { bannerTxt = t; bannerT = 2.5; };
    function onDie() { if (o.preview) { W.respawn && setTimeout(() => W.respawn(), 300); return; } deaths++; o.sfx && o.sfx('hurt'); if (lives !== Infinity) { lives--; if (lives <= 0) { state = 'over'; setTimeout(() => o.onLose && o.onLose(stats()), 700); } } }
    function levelDone() {
      if (state !== 'play') return;
      o.sfx && o.sfx('win');
      if (li + 1 < game.levels.length) { banner(`Level ${li + 2}!`); state = 'next'; setTimeout(() => { loadLevel(li + 1); state = 'play'; }, 900); }
      else { state = 'won'; setTimeout(() => o.onWin && o.onWin(stats()), 600); }
    }
    const stats = () => ({ ms: Math.round(totalT * 1000), time: totalT, coins, deaths, levels: game.levels.length, level: li });
    // Editor preview: no player control, a camera that orbits the level (drag to turn, wheel to zoom, slowly spins by itself).
    const pv = { yaw: 0.7, pitch: -0.78, dist: 0, idle: 0 };
    function previewFrame(dt, raw) {
      W.update(dt, { mx: 0, mz: 0, jump: false, lookX: 0, lookY: 0 });
      const L = game.levels[li] || { w: 10, h: 10 };
      if (!pv.dist) pv.dist = Math.max(L.w, L.h) * T * 0.75 + 6;
      if (raw.lookX || raw.lookY) { pv.yaw -= raw.lookX * 0.006; pv.pitch = Math.max(-1.45, Math.min(-0.15, pv.pitch - raw.lookY * 0.005)); pv.idle = 0; }
      else if ((pv.idle += dt) > 2.5) pv.yaw += dt * 0.12;
      if (raw.wheel) { pv.dist = Math.max(6, Math.min(Math.max(L.w, L.h) * T * 2.2 + 20, pv.dist * (1 + raw.wheel * 0.08))); pv.idle = 0; }
      const tgt = [L.w * T / 2, 0, L.h * T / 2], f = GL3D.dirOf(pv.yaw, pv.pitch);
      const cam = { eye: [tgt[0] - f[0] * pv.dist, tgt[1] - f[1] * pv.dist, tgt[2] - f[2] * pv.dist], yaw: pv.yaw, pitch: pv.pitch, fov: 1.05, far: 600 };
      if (R) W.render(cam, Object.assign({ fog: [pv.dist * 1.2, pv.dist * 3], view: 400 }, SKIES[set.theme] || SKIES[0]), r => {
        for (const t of teles) { r.box(t.x - 0.7, 0.01, t.z - 0.7, t.x + 0.7, 0.08, t.z + 0.7, '#a78bfa', 1, 0.8); }
        for (const n of npcs) drawWho(r, n, PI, 0);
        drawStands(r, cam, true);
      });
      IN.endFrame();
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const raw = IN.frame();
      if (o.preview) return previewFrame(dt, raw);
      const mx = raw.mx + (input.r ? 1 : 0) - (input.l ? 1 : 0), mz = raw.mz + (input.d ? 1 : 0) - (input.u ? 1 : 0);
      const jump = IN.hit('Space') || input.aPressed || IN.hit('Tap'); input.aPressed = false;
      const inp = { mx: Math.max(-1, Math.min(1, mx)), mz: Math.max(-1, Math.min(1, mz)), run: raw.run, jump: state === 'play' && jump, jumpHeld: IN.down('Space') || input.a, lookX: raw.lookX, lookY: raw.lookY, wheel: raw.wheel };
      if (state === 'count') { countT -= dt; if (countT <= 0) state = 'play'; inp.mx = inp.mz = 0; inp.jump = false; }
      if (state === 'play') { W.update(dt, inp); levelT += dt; totalT += dt; if (timeLeft) { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; state = 'over'; o.onLose && o.onLose(stats()); } } }
      else W.update(dt, { mx: 0, mz: 0, jump: false, lookX: 0, lookY: 0 });
      const cam = W.camera(inp, dt);
      // doors open when you walk up with a key; teleporters send you to the next pad; signs show their text
      for (const d of doors) if (!d.open && keys > 0 && Math.hypot(W.P.x - d.x, W.P.z - d.z) < 2.4) { d.open = true; keys--; W.dropChunk(d.id); o.sfx && o.sfx('power'); banner('🚪 Unlocked!'); }
      if (speedT > 0) { speedT -= dt; if (speedT <= 0) { speedT = 0; W.speedMul /= 1.35; } }
      for (const n of npcs) if (n.ch === 'd' || n.ch === 'á') { const tx = W.P.x - Math.sin(W.P.yaw || 0) * 1.4, tz = W.P.z - Math.cos(W.P.yaw || 0) * 1.4, k = Math.min(1, dt * 3); n.moving = Math.hypot(tx - n.x, tz - n.z) > 0.4; n.x += (tx - n.x) * k; n.z += (tz - n.z) * k; n.y += ((W.P.y || 0) - n.y) * k; }
      tpCool -= dt;
      if (teles.length > 1 && tpCool <= 0 && W.P.ground) { const i = teles.findIndex(t => Math.hypot(W.P.x - t.x, W.P.z - t.z) < 0.9); if (i >= 0) { const t = teles[(i + 1) % teles.length]; W.P.x = t.x; W.P.z = t.z; W.P.y = 0.1; tpCool = 1.2; o.sfx && o.sfx('power'); } }
      const sg = signs.find(s => Math.hypot(W.P.x - s.x, W.P.z - s.z) < 2.6 && s.text);
      if ((sg && sg.text) !== signShown) { signShown = sg && sg.text; o.sign && o.sign(signShown || ''); }
      if (o.onPos) o.onPos({ l: li, x: W.P.x, y: W.P.y, z: W.P.z, f: W.P.yaw, d3: 1 });
      bannerT -= dt;
      o.hud && o.hud(`Level ${li + 1}/${game.levels.length} · 🪙 ${coins}${set.win === 'coins' ? '/' + totalCoins : ''}${keys ? ' · 🔑 ' + keys : ''}`, `${lives === Infinity ? '' : '❤️ ' + lives + ' · '}⏱ ${timeLeft ? Math.ceil(timeLeft) + 's' : Math.floor(levelT) + 's'}`, state === 'count' ? (countT > 0 ? Math.ceil(countT) : 'GO!') : bannerT > 0 ? bannerTxt : state === 'load' ? 'Loading 3D models…' : '');
      if (R) {
        const lvd = game.levels[li] && game.levels[li].dark, dk = lvd != null && lvd !== '' ? +lvd : (+set.dark || 0);
        let th = SKIES[set.theme] || SKIES[0];
        if (dk > 0) { const f = GL3D.dirOf(cam.yaw || 0, cam.pitch || 0), k = [1, .55, .3, .14][dk]; th = Object.assign({}, th, { skyTop: '#020208', skyHorizon: '#0b0a18', sky: '#05040c', stars: 1, clouds: 0, amb: [.4 * k, .4 * k, .5 * k], sunCol: [.3 * k, .3 * k, .4 * k], fog: [3, [160, 60, 34, 20][dk]], fogCol: '#05040c', flash: { p: cam.eye, d: f, c: [1.2, 1.1, .9], range: 26 } }); }
        W.render(cam, Object.assign({ fog: [60, 160], view: 120 }, th), r => {
          for (const t of teles) { r.box(t.x - 0.7, 0.01, t.z - 0.7, t.x + 0.7, 0.08, t.z + 0.7, '#a78bfa', 1, 0.8); r.glow([t.x, 0.6, t.z], 1.4, [0.6, 0.4, 1], 0.5); }
          for (const d of doors) if (!d.open) r.glow([d.x, 2.2, d.z], 1.2, [1, 0.8, 0.3], 0.25);
          for (const n of npcs) if (Math.hypot(n.x - cam.eye[0], n.z - cam.eye[2]) < 90) drawWho(r, n, Math.atan2(n.x - W.P.x, n.z - W.P.z), n.moving ? W.t * 11 : 0);
          drawStands(r, cam, false);
          if (o.ghosts) for (const g of o.ghosts()) if (g.l === li && g.d3) { r.person(g.look || null, g.x, g.y, g.z, g.f || 0, { walk: performance.now() / 120, speed: g.moving ? 1 : 0 }); }
        });
        // name tags over other players
        if (o.ghosts) { const list = o.ghosts().filter(g => g.l === li && g.d3); tags.innerHTML = list.map(g => { const p = R.project([g.x, g.y + 2.4, g.z]); return p.vis ? `<div style="position:absolute;left:${p.x}px;top:${p.y}px;transform:translate(-50%,-100%);padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:600 12px system-ui;white-space:nowrap">${String(g.name || '').replace(/[<>&"]/g, '')}</div>` : ''; }).join(''); }
      }
      IN.endFrame();
    }
    loadLevel(li);
    /** fetches the models that are not here yet, then builds the level again with them */
    function fetchModels(then) { const ids = missing(), key = ids.join(); if (!ids.length || key === asked) return false; asked = key; L3.load(ids).then(then, then); return true; }
    const begin = () => { state = countT > 0 ? 'count' : 'play'; }, again = () => { if (alive) try { loadLevel(li); } catch (e) { console.warn(e); } };
    if (o.preview) { begin(); fetchModels(again); }
    else {
      const t0 = performance.now(), go = () => { if (!alive || state !== 'load') return; countT = Math.max(0, countT - (performance.now() - t0) / 1000); again(); begin(); };
      if (fetchModels(go)) { state = 'load'; setTimeout(go, 9000); } else begin();
    }
    raf = requestAnimationFrame(frame);
    if (window.SJLook) SJLook.get();
    return {
      input,
      stop() { alive = false; cancelAnimationFrame(raf); cv.remove(); tags.remove(); if (W) W.clear(); if (R) { window.GL3DModels && GL3DModels.release(R); const x = R.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } if (document.pointerLockElement) document.exitPointerLock(); },
      restartLevel() { lives = set.lives || Infinity; loadLevel(li); state = 'play'; },
      // editor preview: rebuild after an edit (keeps the camera where you left it)
      reload(g, i = li) { game = g; Object.assign(set, g.settings || {}); try { loadLevel(Math.min(i, g.levels.length - 1)); } catch (e) { console.warn(e); } fetchModels(again); },
      resetView() { pv.dist = 0; pv.yaw = 0.7; pv.pitch = -0.78; }, get hasGL() { return !!R; }, get W() { return W; }, get stands() { return stands; }, get R() { return R; }, get state() { return state; }, step(n, dt = 1 / 60, inp = {}) { for (let i = 0; i < n; i++) { W.update(dt, Object.assign({ mx: 0, mz: 0, jump: false, lookX: 0, lookY: 0 }, inp)); } }, stats, levelDone,
    };
  }
  window.MakerEngine3D = { run, example, T };
})();

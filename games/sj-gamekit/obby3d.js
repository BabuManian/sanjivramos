/* SanjivramOS 3D obstacle-course kit (used by Sky Obby and Lava Rise). Needs gl3d.js.
   const W = Obby3D.create({ R, input, look: () => look, onDie, onCheckpoint, onCoin, onPower })
   W.add({ k, b:[x0,y0,z0,x1,y1,z1], col, chunk, ... })  kinds:
     solid · kill (red, deadly) · move {axis:'x'|'y'|'z', amp, speed, phase} · vanish (falls away after you touch it)
     tramp {power} · conv {dir:[x,z], speed} · spin {len, speed, y} (deadly spinning bar, b = its hub) · laser {period, on} (deadly when on)
     cp {stage} checkpoint pad · coin · power {type}
     ice (slippery solid) · fake (looks solid, isn't) · ghost (invisible solid, shows when touched; {hint} = faint)
     blink {period, on, phase} (solid only while shown) · killmove (deadly mover, like move) · swing {len, speed, axis, r} (pendulum ball, b = pivot)
     wind {dir:[x,y,z], force} (pushes you inside its box) · boost (speed pad) · color {ci} (solid only while W.colorOn === ci)
     cswitch {ci} (step on it → W.colorOn = ci) · msg {text} (shows a hint once you walk in: o.onMsg)
   W.build(chunk?) makes the static meshes · W.update(dt) moves everything · W.render(env, extra) draws               */
(() => {
  'use strict';
  if (window.Obby3D) return;
  const { M, hex, dirOf, pushBox } = GL3D;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const NOFLOOR = () => -1e9;   // no ground plane: fall off and you're out
  const md = (k, d) => MOD.on ? MOD.v[k] : d;   // the owner mod menu's value (or d when it's not on)
  const STATIC = new Set(['solid', 'kill', 'ice', 'fake']);
  const COLORS = ['#ef4444', '#22c55e', '#3b82f6'];   // color platforms: red, green, blue
  function create(o) {
    const R = o.R, IN = o.input;
    const objs = [], chunks = new Map();   // chunk id → {static:[...], dyn:[...], mesh, box}
    const P = Object.assign(GL3D.Body(0, 2, 0, 0.32, 1.8), { yaw: Math.PI, face: Math.PI, walk: 0, jumps: 0, coyote: 0, buffer: 0, dead: 0, on: null, air: 0 });
    const W = { objs, chunks, P, cam: { yaw: Math.PI, pitch: -0.32, dist: 7 }, t: 0, spawn: [0, 2, 0], doubleJump: false, speedMul: 1, jumpMul: 1, trail: null, trailPts: [], frozen: false, xmas: Obby3D.xmasOn() };
    const chunkOf = id => { if (!chunks.has(id)) chunks.set(id, { id, stat: [], dyn: [], mesh: null, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], dirty: true }); return chunks.get(id); };
    W.add = ob => {
      ob.chunk = ob.chunk || 0; ob.cur = ob.b.slice(); ob.vis = 1; ob.t = 0;
      const c = chunkOf(ob.chunk);
      (STATIC.has(ob.k) ? c.stat : c.dyn).push(ob); objs.push(ob);
      if (ob.k === 'ice') ob.b.ob = ob;   // so standing on it is noticed
      const bb = ob.k === 'spin' ? [ob.b[0] - ob.len, ob.b[1] - 1, ob.b[2] - ob.len, ob.b[3] + ob.len, ob.b[4] + 1, ob.b[5] + ob.len]
        : ob.k === 'swing' ? [ob.b[0] - ob.len - 1, ob.b[1] - ob.len - 1, ob.b[2] - ob.len - 1, ob.b[3] + ob.len + 1, ob.b[4] + 1, ob.b[5] + ob.len + 1]
        : ob.k === 'move' || ob.k === 'killmove' ? grow(ob.b, ob.axis, ob.amp) : ob.b;
      for (let i = 0; i < 3; i++) { c.box[i] = Math.min(c.box[i], bb[i]); c.box[i + 3] = Math.max(c.box[i + 3], bb[i + 3]); }
      c.dirty = true; return ob;
    };
    const grow = (b, ax, a) => { const i = { x: 0, y: 1, z: 2 }[ax]; const g = b.slice(); g[i] -= a; g[i + 3] += a; return g; };
    W.dropChunk = id => { const c = chunks.get(id); if (!c) return; if (c.mesh && R) R.free(c.mesh); chunks.delete(id); for (let i = objs.length - 1; i >= 0; i--) if (objs[i].chunk === id) objs.splice(i, 1); };
    W.clear = () => { for (const id of [...chunks.keys()]) W.dropChunk(id); W.trailPts = []; };
    /* W.skin(chunk) = [sides, top]: the surfaces a stage is made of (gl3d.js); without it, as in Game Maker, colours stay plain */
    const made = (col, skin) => !skin || (typeof col === 'string' && col.length > 7) ? col : GL3D.on(col, skin);
    W.build = () => {
      if (!R) { for (const c of chunks.values()) c.dirty = false; return; }
      for (const c of chunks.values()) if (c.dirty) {
        const a = [];
        const sk = W.skin && W.skin(c.id);
        for (const ob of c.stat) { const b = ob.b; if (ob.hidden) continue; if (ob.vox && window.MakerModels) { for (const v of MakerModels.boxes(ob.vox, b)) pushBox(a, v[0], v[1], v[2], v[3], v[4], v[5], v[6]); continue; } if (ob.k === 'kill' && spikes(a, b, ob.col || '#ef4444')) continue; pushBox(a, b[0], b[1], b[2], b[3], b[4], b[5], ob.k === 'kill' ? ob.col || '#ef4444' : made(ob.col || (ob.k === 'ice' ? '#bae6fd' : '#94a3b8'), ob.k === 'ice' ? sk && 'ice' : sk && sk[0])); if ((ob.k === 'solid' || ob.k === 'fake' || ob.k === 'ice') && ob.trim !== false && b[4] - b[1] < 3) pushBox(a, b[0] - 0.02, b[4] - 0.08, b[2] - 0.02, b[3] + 0.02, b[4] + 0.01, b[5] + 0.02, made(ob.trim || shade(ob.col || '#94a3b8', 0.18), ob.k === 'ice' ? sk && 'ice' : sk && sk[1])); }
        if (W.decor) scenery(a, c);
        if (c.mesh) R.free(c.mesh);
        c.mesh = a.length ? R.mesh(a) : null; c.dirty = false;
      }
    };
    /* Blender models (models3d.js); without them everything is drawn as boxes */
    const NOTHING = {}, ny = () => !!(window.SJFX && SJFX.ny), DR = (n, m, opt) => !!window.GL3DModels && GL3DModels.draw(R, n, m, opt);
    function spikes(a, b, col) {
      const w = b[3] - b[0], d = b[5] - b[2], nx = Math.max(1, Math.round(w)), nz = Math.max(1, Math.round(d)); if (!window.GL3DModels || nx * nz > 40 || b[4] - b[1] < 0.15 || b[4] - b[1] > 2.5) return false;
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (!GL3DModels.fit(a, 'spike', b[0] + w * i / nx, b[1], b[2] + d * k / nz, b[0] + w * (i + 1) / nx, b[4], b[2] + d * (k + 1) / nz, { tint: col })) return false;
      return true;
    }
    /** small floating islands with trees, sweets, planets… below and beside the course (only to look at; never in the way).
        W.decor = { models: [[name, scale, tints?], …], ground: '#hex' | null (null: the models float by themselves) } */
    function scenery(a, c) {
      if (!window.GL3DModels || R.low || !c.dyn.some(ob => ob.k === 'cp')) return;
      const rnd = GL3D.rng((typeof c.id === 'number' ? c.id : 7) * 7919 + 13), D = W.decor, pickOf = l => l[(rnd() * l.length) | 0];
      for (let n = 0; n < 4; n++) {
        const side = n % 2 ? 1 : -1, x = (side > 0 ? c.box[3] + 13 + rnd() * 20 : c.box[0] - 13 - rnd() * 20), z = c.box[2] + rnd() * (c.box[5] - c.box[2]), y = c.box[1] - 4 - rnd() * 13;
        let hit = false; for (const q of chunks.values()) if (near(q, x, y + 4, z, 8)) hit = true; if (hit) continue;
        if (D.ground) { const s = 2.4 + rnd() * 2.6; if (!GL3DModels.push(a, 'island', x, y, z, { s, tint: D.ground, ry: rnd() * 6 })) return; for (let k = 0, m = 2 + (rnd() * 3 | 0); k < m; k++) { const t = pickOf(D.models), an = rnd() * 6.28, r = rnd() * s * 0.6; GL3DModels.push(a, t[0], x + Math.cos(an) * r, y + 0.02, z + Math.sin(an) * r, { s: t[1] * (0.7 + rnd() * 0.6), ry: rnd() * 6.28, tint: t[2] && pickOf(t[2]) }); } }
        else { const t = pickOf(D.models); GL3DModels.push(a, t[0], x, y + 6 + rnd() * 14, z, { s: t[1] * (0.6 + rnd() * 0.9), ry: rnd() * 6.28, tint: t[2] && pickOf(t[2]) }); }
      }
    }
    function shade(h, k) { const c = typeof h === 'string' ? hex(h) : h; return c.map(v => clamp(v + (1 - v) * k, 0, 1)); }
    const near = (c, x, y, z, r) => x > c.box[0] - r && x < c.box[3] + r && z > c.box[2] - r && z < c.box[5] + r && y > c.box[1] - r && y < c.box[4] + r;

    /* ---------- dynamic objects ---------- */
    function animate(dt) {
      W.t += dt * (W.worldSpeed != null ? W.worldSpeed : 1) * (MOD.on ? MOD.v.worldSpeed : 1);   // mod menu: slow down / freeze the obstacles
      if (W.colorPeriod && !W.colorLock) W.colorOn = Math.floor(W.t / W.colorPeriod) % 3;   // timed colour platforms
      for (const c of chunks.values()) for (const ob of c.dyn) {
        const b = ob.b, cur = ob.cur;
        if (ob.k === 'blink') { const ph = ((((W.t + (ob.phase || 0)) % ob.period) + ob.period) % ob.period) / ob.period, on = ob.on || 0.6; ob.vis = ph < on ? 1 : 0; ob.warn = ph < on && ph > on - 0.12; }
        if (ob.k === 'ghost') { if (ob.touched) { ob.t += dt; if (ob.t > 2.5) ob.touched = false; } ob.vis = ob.touched ? 1 : 0; }
        if (ob.k === 'color') ob.vis = W.colorOn === ob.ci ? 1 : 0;
        if (ob.k === 'swing') { ob.ang = Math.sin(W.t * ob.speed + (ob.phase || 0)) * (ob.arc || 1.15); const px = (ob.b[0] + ob.b[3]) / 2, py = ob.b[4], pz = (ob.b[2] + ob.b[5]) / 2, s1 = Math.sin(ob.ang) * ob.len, c1 = Math.cos(ob.ang) * ob.len; ob.ball = ob.axis === 'x' ? [px + s1, py - c1, pz] : [px, py - c1, pz + s1]; }
        if (ob.k === 'move' || ob.k === 'killmove') { const i = { x: 0, y: 1, z: 2 }[ob.axis], off = Math.sin(W.t * ob.speed + (ob.phase || 0)) * ob.amp; ob.dx = ob.dy = ob.dz = 0; const prev = cur[i]; for (let k = 0; k < 6; k++) cur[k] = b[k]; cur[i] += off; cur[i + 3] += off; ob['d' + ob.axis] = cur[i] - prev; }
        if (ob.k === 'vanish') { if (ob.touched) { ob.t += dt; ob.vis = ob.t < 0.55 ? 1 - ob.t / 0.55 * 0.5 : 0; if (ob.t > 3.2) { ob.touched = false; ob.t = 0; ob.vis = 1; } } }
        if (ob.k === 'laser') ob.vis = ((W.t + (ob.phase || 0)) % ob.period) < ob.period * (ob.on || 0.5) ? 1 : 0;
        if (ob.k === 'spin') ob.ang = W.t * ob.speed + (ob.phase || 0);
        if (ob.k === 'coin' || ob.k === 'power') ob.ang = W.t * 2.5;
      }
    }
    function solidsNear(x, y, z) {
      const out = [];
      for (const c of chunks.values()) { if (!near(c, x, y, z, 4)) continue;
        for (const ob of c.stat) if ((ob.k === 'solid' || ob.k === 'ice') && Math.abs((ob.b[0] + ob.b[3]) / 2 - x) < (ob.b[3] - ob.b[0]) / 2 + 3 && Math.abs((ob.b[2] + ob.b[5]) / 2 - z) < (ob.b[5] - ob.b[2]) / 2 + 3) out.push(ob.b);
        for (const ob of c.dyn) if ((ob.k === 'move' || ob.k === 'tramp' || ob.k === 'conv' || ob.k === 'cp' || (ob.k === 'vanish' && ob.vis > 0.4) || ob.k === 'ghost' || ob.k === 'boost' || ob.k === 'cswitch' || ((ob.k === 'blink' || ob.k === 'color') && ob.vis > 0.5))) { const k = ob.cur; if (x > k[0] - 3 && x < k[3] + 3 && z > k[2] - 3 && z < k[5] + 3) { k.ob = ob; out.push(k); } }
      }
      return out;
    }
    function deadly(x, y, z) {
      const pb = [x - P.r * 0.8, y + 0.05, z - P.r * 0.8, x + P.r * 0.8, y + P.h - 0.1, z + P.r * 0.8];
      const hit = b => pb[0] < b[3] && pb[3] > b[0] && pb[1] < b[4] + 0.06 && pb[4] > b[1] && pb[2] < b[5] && pb[5] > b[2];
      for (const c of chunks.values()) { if (!near(c, x, y, z, 6)) continue;
        for (const ob of c.stat) if (ob.k === 'kill' && hit(ob.b)) return true;
        for (const ob of c.dyn) {
          if (ob.k === 'laser' && ob.vis && hit(ob.b)) return true;
          if (ob.k === 'killmove' && hit(ob.cur)) return true;
          if (ob.k === 'swing' && ob.ball) { const r = (ob.r || 0.9) + P.r * 0.7, by = ob.ball[1]; const dy = by < y ? y - by : by > y + P.h ? by - (y + P.h) : 0; if (Math.hypot(ob.ball[0] - x, dy, ob.ball[2] - z) < r) return true; }
          if (ob.k === 'spin') { const cx = (ob.b[0] + ob.b[3]) / 2, cz = (ob.b[2] + ob.b[5]) / 2, by = ob.y; if (y > by + 0.25 || y + P.h < by - 0.25) continue; const ex = Math.cos(ob.ang), ez = Math.sin(ob.ang), px = x - cx, pz = z - cz, t = clamp(px * ex + pz * ez, -ob.len, ob.len); if (Math.hypot(px - ex * t, pz - ez * t) < 0.32 + P.r) return true; }
        }
      }
      return false;
    }

    /* ---------- the player ---------- */
    /* fixed steps of at most 1/90 s: jumps reach the same height at 30, 60 and 120 frames a second */
    W.update = (dt, inp) => {
      const n = Math.max(1, Math.ceil(dt * 90 - 1e-6)), ev = [];
      for (let i = 0; i < n; i++) { const e = stepWorld(dt / n, i ? Object.assign({}, inp, { jump: false, slide: false }) : inp); if (e.length) ev.push(...e); }
      return ev;
    };
    const stepWorld = (dt, inp) => {
      // mod menu values combine with the game's own (e.g. a low-gravity world): see md() below
      animate(dt);
      if (W.frozen) return [];
      const ev = [];
      if (P.dead > 0) { P.dead -= dt; if (P.dead <= 0) respawn(); return ev; }
      // parkour: climbing over a ledge takes a moment
      if (P.climb) { const c = P.climb; c.t += dt; const k = Math.min(1, c.t / c.d), e = k * k * (3 - 2 * k); P.y = c.from[1] + (c.to[1] - c.from[1]) * Math.min(1, e * 1.5); P.x = c.from[0] + (c.to[0] - c.from[0]) * e; P.z = c.from[2] + (c.to[2] - c.from[2]) * e; P.vy = 0; if (k >= 1) { P.climb = null; P.y = c.to[1]; P.ground = true; } return ev; }
      // ride moving platforms
      if (P.on && P.on.k === 'move') { P.x += P.on.dx || 0; P.y += P.on.dy || 0; P.z += P.on.dz || 0; }
      if (P.on && P.on.k === 'conv') { P.x += P.on.dir[0] * P.on.speed * dt; P.z += P.on.dir[1] * P.on.speed * dt; }
      const f = dirOf(W.cam.yaw), rx = Math.cos(W.cam.yaw), rz = -Math.sin(W.cam.yaw);
      let mx = rx * inp.mx + f[0] * -inp.mz, mz = rz * inp.mx + f[2] * -inp.mz; const ml = Math.hypot(mx, mz);
      if (P.boostT > 0) P.boostT -= dt;
      const spd = 7.2 * W.speedMul * md('speedMul', 1) * (inp.run ? 1.25 : 1) * (P.boostT > 0 ? 1.75 : 1);
      if (ml > 0.05) { mx /= Math.max(1, ml); mz /= Math.max(1, ml); P.face = Math.atan2(-mx, -mz); P.walk += dt * 11; }
      const accel = P.ground ? (P.on && P.on.k === 'ice' ? 1.4 : 14) : (P.boostT > 0 ? 2.5 : 6);   // ice: slippery · boost: keep your speed in the air
      P.vx += (mx * spd - P.vx) * Math.min(1, dt * accel); P.vz += (mz * spd - P.vz) * Math.min(1, dt * accel);
      // jumping: coyote time + jump buffering + optional double jump
      P.coyote = P.ground ? 0.12 : Math.max(0, P.coyote - dt);
      P.buffer = inp.jump ? 0.14 : Math.max(0, P.buffer - dt);
      if (P.ground) { P.jumps = 0; P.bounced = false; }
      if (P.buffer > 0 && (P.coyote > 0 || W.infJump || md('infJump') || (W.doubleJump && P.jumps < 2 && !P.ground))) { P.vy = 9.6 * W.jumpMul * md('jumpMul', 1); P.buffer = 0; P.coyote = 0; P.jumps = P.ground || P.jumps === 0 ? 1 : 2; ev.push('jump'); GL3D.tone(P.jumps === 2 ? 520 : 300, 0.09, 'triangle', 0.04, P.jumps === 2 ? 900 : 560); }
      if (!inp.jumpHeld && P.vy > 3 && !P.bounced && !P.wallT) P.vy -= 30 * dt;   // short hop when you let go (not on trampolines)
      if (W.parkour) parkour(dt, inp, mx, mz, ml, ev);
      const wasGround = P.ground, vyBefore = P.vy;
      const fly = W.fly || md('fly');
      if (fly) {   // mod menu: fly (jump = up, C / Ctrl = down), optionally through walls
        P.vy = ((inp.jumpHeld ? 1 : 0) - (inp.down ? 1 : 0)) * spd;
        if (W.noclip || md('noclip')) { P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt; P.ground = false; }
        else GL3D.moveBody(P, dt, solidsNear(P.x, P.y, P.z), NOFLOOR, 0);
      } else GL3D.moveBody(P, dt, solidsNear(P.x, P.y, P.z), NOFLOOR, MOD.on && MOD.v.gravity !== 26 ? MOD.v.gravity : W.gravity != null ? W.gravity : 26);
      // what are we standing on?
      P.on = null;
      if (P.ground) for (const k of solidsNear(P.x, P.y, P.z)) if (Math.abs(k[4] - P.y) < 0.06 && P.x + P.r > k[0] && P.x - P.r < k[3] && P.z + P.r > k[2] && P.z - P.r < k[5]) { P.on = k.ob || null; if (k.ob) break; }
      if (P.ground && !wasGround && vyBefore < -6) { ev.push('land'); GL3D.noise(0.05, 0.03, 1500); }
      const on = P.on;
      if (on) {
        if (on.k === 'tramp') { P.vy = on.power || 17; P.ground = false; P.bounced = true; ev.push('bounce'); GL3D.tone(220, 0.25, 'sine', 0.06, 880); }
        if (on.k === 'ghost') { on.touched = true; on.t = 0; }
        if (on.k === 'boost') { if (!(P.boostT > 0.9)) GL3D.tone(520, 0.12, 'sawtooth', 0.04, 1040); P.boostT = 1.3; }
        if (on.k === 'cswitch' && W.colorOn !== on.ci) { W.colorOn = on.ci; W.colorLock = true; GL3D.tone(660 + on.ci * 120, 0.08, 'square', 0.04); }
        if (on.k === 'vanish' && !on.touched) { on.touched = true; on.t = 0; GL3D.tone(700, 0.05, 'square', 0.03); }
        if (on.k === 'cp' && W.cpStage !== on.stage && (W.cpStage == null || on.stage > W.cpStage)) { W.cpStage = on.stage; W.spawn = [(on.cur[0] + on.cur[3]) / 2, on.cur[4], (on.cur[2] + on.cur[5]) / 2]; ev.push('cp'); o.onCheckpoint && o.onCheckpoint(on.stage); }
      }
      // wind zones push you · hint zones show their message once
      for (const c of chunks.values()) { if (!near(c, P.x, P.y, P.z, 1)) continue; for (const ob of c.dyn) {
        if (ob.k !== 'wind' && ob.k !== 'msg') continue; const b = ob.b;
        if (P.x < b[0] || P.x > b[3] || P.z < b[2] || P.z > b[5] || P.y + P.h < b[1] || P.y > b[4]) { if (ob.k === 'msg') ob.inside = false; continue; }
        if (ob.k === 'wind') { const f = ob.force || 9; P.vx += ob.dir[0] * f * dt; P.vz += ob.dir[2] * f * dt; if (ob.dir[1]) { P.vy += ob.dir[1] * f * dt; P.ground = false; } }
        else if (!ob.inside) { ob.inside = true; o.onMsg && o.onMsg(ob.text, ob); }
      } }
      // coins / power-ups
      for (const c of chunks.values()) { if (!near(c, P.x, P.y, P.z, 2)) continue; for (const ob of c.dyn) if ((ob.k === 'coin' || ob.k === 'power') && !ob.taken && Math.abs((ob.b[0] + ob.b[3]) / 2 - P.x) < 0.9 && Math.abs((ob.b[2] + ob.b[5]) / 2 - P.z) < 0.9 && P.y + 1 > ob.b[1] - 0.6 && P.y < ob.b[4] + 0.4) { ob.taken = true; if (ob.k === 'coin') { o.onCoin && o.onCoin(ob); GL3D.tone(988, 0.06, 'square', 0.04); setTimeout(() => GL3D.tone(1319, 0.1, 'square', 0.04), 70); } else { o.onPower && o.onPower(ob); GL3D.tone(500, 0.3, 'square', 0.05, 1200); } } }
      if ((!W.god && !md('god') && deadly(P.x, P.y, P.z)) || (!fly && P.y < (W.killY != null ? W.killY : W.spawn[1] - 30))) die();
      P.yaw += Math.atan2(Math.sin(P.face - P.yaw), Math.cos(P.face - P.yaw)) * Math.min(1, dt * 14);
      P.slideA = (P.slideA || 0) + ((P.slideT > 0 ? 1 : 0) - (P.slideA || 0)) * Math.min(1, dt * (P.slideT > 0 ? 18 : 9));   // slide pose blends in fast, out a bit slower
      if (P.slideA < 0.01) P.slideA = 0;
      W.dust = W.dust || []; if (P.slideT > 0 && P.ground && Math.random() < 0.8) W.dust.push([P.x + (Math.random() - 0.5) * 0.5, P.y + 0.08, P.z + (Math.random() - 0.5) * 0.5, 1]);
      for (const d of W.dust) { d[3] -= dt * 2.2; d[1] += dt * 0.5; } if (W.dust.length) W.dust = W.dust.filter(d => d[3] > 0).slice(-40);
      P.air = P.ground ? 0 : P.air + dt;
      if (W.trail && Math.hypot(P.vx, P.vz) > 1) { W.trailPts.push([P.x, P.y + 0.3, P.z, 1]); if (W.trailPts.length > 40) W.trailPts.shift(); }
      for (const t of W.trailPts) t[3] -= dt * 1.6; W.trailPts = W.trailPts.filter(t => t[3] > 0);
      return ev;
    };
    /* ---------- parkour moves (W.parkour = true): slide, vault/mantle, wall-run + wall-jump ---------- */
    function parkour(dt, inp, mx, mz, ml, ev) {
      const boxes = solidsNear(P.x, P.y, P.z);
      const inBox = (x, y, z) => boxes.find(b => x > b[0] && x < b[3] && z > b[2] && z < b[5] && y > b[1] && y < b[4]);
      const hs = Math.hypot(P.vx, P.vz);
      if (inp.slide && P.ground && !(P.slideT > 0)) {   // works from a standstill too (in the direction you're pushing / facing)
        const d = hs > 1 ? [P.vx / hs, P.vz / hs] : ml > 0.1 ? [mx / ml, mz / ml] : [-Math.sin(P.face), -Math.cos(P.face)], v = Math.max(hs, 9.5);
        P.slideT = 0.8; P.slideV = [d[0] * v, d[1] * v]; P.face = Math.atan2(-d[0], -d[1]); P.h = 0.9; ev.push('slide'); GL3D.noise(0.4, 0.04, 1200);
      }
      if (P.slideT > 0) { P.slideT -= dt; const k = Math.max(0.55, P.slideT / 0.8); P.vx = P.slideV[0] * k; P.vz = P.slideV[1] * k; if (P.slideT <= 0) { if (inBox(P.x, P.y + 1.3, P.z)) P.slideT = 0.05; else P.h = 1.8; } return; }
      if (ml > 0.3) {   // a ledge in front: vault it from the ground, mantle it from the air
        const px = P.x + mx / ml * (P.r + 0.35), pz = P.z + mz / ml * (P.r + 0.35);
        for (const b of boxes) {
          if (!(px > b[0] && px < b[3] && pz > b[2] && pz < b[5])) continue;
          const up = b[4] - P.y, lim = P.ground ? 1.15 : 2.6;
          if (up > 0.45 && up < lim && !inBox(px, b[4] + 1, pz) && (P.ground || P.vy < 7)) { P.climb = { t: 0, d: P.ground ? 0.22 : 0.4, from: [P.x, P.y, P.z], to: [px + mx / ml * 0.3, b[4], pz + mz / ml * 0.3] }; P.wallT = 0; ev.push(P.ground ? 'vault' : 'mantle'); GL3D.tone(P.ground ? 380 : 260, 0.12, 'triangle', 0.04, 520); return; }
        }
      }
      if (!P.ground && hs > 4.5 && ml > 0.3) {   // wall-run
        const rxs = -P.vz / hs, rzs = P.vx / hs; let side = 0;
        for (const sd of [1, -1]) { const b = inBox(P.x + rxs * sd * (P.r + 0.32), P.y + 0.9, P.z + rzs * sd * (P.r + 0.32)); if (b && b[4] > P.y + 1.4) { side = sd; break; } }
        if (side) {
          if (!P.wallT) { P.wallT = 0.001; P.vy = Math.max(P.vy, 2.5); ev.push('wallrun'); GL3D.noise(0.3, 0.03, 2500); }
          P.wallT += dt; P.wallSide = side; const nx = -rxs * side, nz = -rzs * side;
          if (P.wallT < 1.5) P.vy = Math.max(P.vy, -0.8 - P.wallT * 1.2);
          if (inp.jump) { P.vy = 9.4; P.vx += nx * 6.5; P.vz += nz * 6.5; P.wallT = 0; P.jumps = 1; P.buffer = 0; ev.push('walljump'); GL3D.tone(420, 0.1, 'triangle', 0.05, 760); }
        } else P.wallT = 0;
      } else if (P.ground) P.wallT = 0;
    }
    function die() { if (P.dead > 0) return; P.dead = 0.6; P.vx = P.vy = P.vz = 0; W.deathAt = [P.x, P.y, P.z]; GL3D.tone(200, 0.3, 'sawtooth', 0.06, 70); o.onDie && o.onDie(); }
    function respawn() { P.climb = null; P.slideT = 0; P.slideA = 0; P.h = 1.8; P.wallT = 0; P.x = W.spawn[0]; P.y = W.spawn[1] + 0.05; P.z = W.spawn[2]; P.vx = P.vy = P.vz = 0; P.on = null; W.trailPts = []; for (const ob of objs) if (ob.k === 'vanish') { ob.touched = false; ob.vis = 1; ob.t = 0; } }
    W.die = die; W.respawn = respawn;
    W.place = (x, y, z) => { P.x = x; P.y = y; P.z = z; P.vx = P.vy = P.vz = 0; W.spawn = [x, y, z]; };

    /* ---------- camera ---------- */
    W.camera = (inp, dt) => {
      const fp = GL3D.view.fp;
      W.cam.yaw -= inp.lookX * 0.0042; W.cam.pitch = clamp(W.cam.pitch - inp.lookY * 0.0036, fp ? -1.45 : -1.25, fp ? 1.3 : 0.5);
      const dip = (P.slideA || 0);
      if (fp) { P.face = W.cam.yaw; return { eye: [P.x, P.y + 1.62 - 0.85 * dip, P.z], yaw: W.cam.yaw, pitch: W.cam.pitch, fov: 1.25, far: 260, fp: true }; }
      if (inp.wheel) W.cam.dist = clamp(W.cam.dist + inp.wheel * 0.7, 3, 14);
      const tgt = [P.x, P.y + 1.4 - 0.55 * dip, P.z], f = dirOf(W.cam.yaw, W.cam.pitch), d = W.cam.dist;
      return { eye: [tgt[0] - f[0] * d, tgt[1] - f[1] * d + 0.5, tgt[2] - f[2] * d], yaw: W.cam.yaw, pitch: W.cam.pitch - 0.06, fov: 1.15, far: 260 };
    };

    /* ---------- drawing ---------- */
    W.render = (cam, env, extra) => {
      if (!R) return;
      W.build();
      R.begin(cam, env);
      const ex = cam.eye[0], ez = cam.eye[2], ey = cam.eye[1], viewD = env.view || 140;
      for (const c of chunks.values()) {
        const cx = clamp(ex, c.box[0], c.box[3]), cy = clamp(ey, c.box[1], c.box[4]), cz = clamp(ez, c.box[2], c.box[5]);
        if (Math.hypot(cx - ex, cy - ey, cz - ez) > viewD) continue;
        if (c.mesh) R.draw(c.mesh);
        for (const ob of c.dyn) drawDyn(ob);
        for (const ob of c.stat) if (ob.k === 'kill' && ob.glow !== false && Math.hypot((ob.b[0] + ob.b[3]) / 2 - ex, (ob.b[2] + ob.b[5]) / 2 - ez) < 40) R.glow([(ob.b[0] + ob.b[3]) / 2, ob.b[4] + 0.1, (ob.b[2] + ob.b[5]) / 2], Math.max(ob.b[3] - ob.b[0], ob.b[5] - ob.b[2]) * 0.7, [1, 0.25, 0.15], 0.22);
      }
      if (ny()) nyDraw(cam); else if (W.xmas) xmasDraw(cam);
      if (extra) extra(R);
      // you
      if (cam.fp) {}
      else if (P.dead <= 0 && o.drawYou && o.drawYou(R, P, W)) {}
      else if (P.dead <= 0) R.person(myLook(), P.x, P.y, P.z, P.yaw, { walk: P.ground ? P.walk : 0, speed: Math.min(1, Math.hypot(P.vx, P.vz) / 5), groundY: groundBelow(), slide: P.slideA || 0, swing: !P.ground && P.jumps === 2 ? Math.min(1, P.air * 3) : 0 });
      else for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, k = 0.6 - P.dead; R.cube(M.chain(M.T(W.deathAt[0] + Math.cos(a) * k * 3, W.deathAt[1] + 1 + Math.sin(i) * k, W.deathAt[2] + Math.sin(a) * k * 3), M.S(0.25)), '#f8fafc', 1, 0.6); }
      if (W.dust) for (const d of W.dust) R.glow([d[0], d[1], d[2]], 0.25 + (1 - d[3]) * 0.45, [0.82, 0.8, 0.76], d[3] * 0.5);
      if (W.trail) for (const t of W.trailPts) R.glow([t[0], t[1], t[2]], 0.35 + t[3] * 0.3, typeof W.trail === 'function' ? W.trail(t) : W.trail, t[3] * 0.8);
      R.end();
      if (cam.fp) { if (P.dead <= 0) R.viewModel(cam, { walk: P.walk, speed: P.ground ? Math.min(1, Math.hypot(P.vx, P.vz) / 5) : 0, sleeve: (o.look && o.look() && o.look().shirt) || '#3b82f6', skin: (o.look && o.look() && o.look().skin) || '#f8c9a0' }); }
    };
    /* in December and at New Year you wear a Santa hat or a party hat, unless you have a hat of your own on */
    const dressed = new WeakMap();
    function myLook() {
      const l = (o.look && o.look()) || null, h = ny() ? 11 : W.xmas ? 18 : 0; if (!h || (l && l.hat)) return l;
      if (!hatModel(h)) { if (!R.low && window.GL3DModels) GL3DModels.load('hats'); return l; }   // nobody else asks for the hats while you wear none
      const key = l || NOTHING; let d = dressed.get(key); if (!d || d.hat !== h) dressed.set(key, d = Object.assign({}, l, { hat: h, hatColor: h === 11 ? '#e0b760' : '#dc2626' })); return d;
    }
    const hatModel = h => !R.low && !!window.GL3DPeople && !!window.GL3DModels && GL3DModels.has('p_head') && GL3DModels.has('w_hat' + h);
    function groundBelow() { let best = -1e9; for (const k of solidsNear(P.x, P.y, P.z)) if (P.x > k[0] && P.x < k[3] && P.z > k[2] && P.z < k[5] && k[4] <= P.y + 0.05 && k[4] > best) best = k[4]; return best > -1e8 ? best : P.y - 50; }
    /* ---------- Christmas (December, or Obby3D.xmas): snow around you, a snowman + tree at checkpoints, a Santa hat ---------- */
    const FLAKES = [];
    function xmasDraw(cam) {
      // snowfall in a box around the camera
      if (!FLAKES.length) for (let i = 0; i < (R.low ? 18 : 55); i++) FLAKES.push([Math.random() * 40 - 20, Math.random() * 24 - 8, Math.random() * 40 - 20, Math.random() * 6]);
      const fdt = Math.min(0.05, Math.max(0, W.t - (W.flakeT == null ? W.t : W.flakeT))) * 60; W.flakeT = W.t;
      for (const f of FLAKES) { f[1] -= 0.035 * fdt; f[0] += Math.sin(W.t + f[3]) * 0.01 * fdt; if (f[1] < -8) f[1] = 16; R.glow([cam.eye[0] + f[0], cam.eye[1] + f[1], cam.eye[2] + f[2]], 0.16, [1, 1, 1], 0.9); }
      // decorations on the checkpoints near you
      for (const c of chunks.values()) for (const ob of c.dyn) if (ob.k === 'cp') {
        const b = ob.b; if (Math.hypot((b[0] + b[3]) / 2 - cam.eye[0], (b[2] + b[5]) / 2 - cam.eye[2]) > 70) continue;
        snowman(b[0] + 0.7, b[4], b[2] + 0.7); xtree(b[3] - 0.8, b[4], b[5] - 0.8);
      }
      // Santa hat on you
      if (P.dead <= 0 && !cam.fp && !o.drawYou && !hatModel(18)) { const sa = P.slideA || 0, Hd = M.chain(M.T(P.x, P.y - 0.52 * sa, P.z), M.RY(P.yaw), M.T(0, 0.8, 0), M.RX(sa * 1.05), M.T(0, 0.98, 0)); R.cube(M.chain(Hd, M.S(0.5, 0.1, 0.5)), '#f8fafc'); R.cube(M.chain(Hd, M.T(0, 0.17, 0), M.S(0.4, 0.26, 0.4)), '#dc2626'); R.cube(M.chain(Hd, M.T(0, 0.36, 0.05), M.RX(0.4), M.S(0.24, 0.2, 0.24)), '#dc2626'); R.cube(M.chain(Hd, M.T(0, 0.47, 0.12), M.S(0.14)), '#f8fafc', 1, 0.3); }
    }
    /* ---------- New Year 2027 theme: gold and ice dust around you, a lit tree at the checkpoints, a gold party hat ---------- */
    function nyDraw(cam) {
      if (!FLAKES.length) for (let i = 0; i < (R.low ? 18 : 55); i++) FLAKES.push([Math.random() * 40 - 20, Math.random() * 24 - 8, Math.random() * 40 - 20, Math.random() * 6]);
      const fdt = Math.min(0.05, Math.max(0, W.t - (W.flakeT == null ? W.t : W.flakeT))) * 60; W.flakeT = W.t;
      for (let i = 0; i < FLAKES.length; i++) { const f = FLAKES[i]; f[1] -= 0.018 * fdt; f[0] += Math.sin(W.t + f[3]) * 0.012 * fdt; if (f[1] < -8) f[1] = 16; R.glow([cam.eye[0] + f[0], cam.eye[1] + f[1], cam.eye[2] + f[2]], 0.17, i % 3 ? [1, 0.82, 0.45] : [0.5, 0.92, 1], 0.45 + 0.45 * Math.sin(W.t * 3 + f[3] * 5)); }
      for (const c of chunks.values()) for (const ob of c.dyn) if (ob.k === 'cp') { const b = ob.b; if (Math.hypot((b[0] + b[3]) / 2 - cam.eye[0], (b[2] + b[5]) / 2 - cam.eye[2]) > 70) continue; xtree(b[3] - 0.8, b[4], b[5] - 0.8); DR('lantern', M.chain(M.T(b[0] + 0.6, b[4], b[2] + 0.6), M.S(1.5)), { tint: [1, 0.8, 0.4] }); R.glow([b[0] + 0.6, b[4] + 0.3, b[2] + 0.6], 1.1, [1, 0.75, 0.35], 0.5); }
      if (P.dead <= 0 && !cam.fp && !o.drawYou && !hatModel(11)) { const sa = P.slideA || 0, Hd = M.chain(M.T(P.x, P.y - 0.52 * sa, P.z), M.RY(P.yaw), M.T(0, 0.8, 0), M.RX(sa * 1.05), M.T(0, 0.98 + 0.2, 0)); for (let i = 0; i < 4; i++) R.rcube(M.chain(Hd, M.T(0, 0.02 + i * 0.11, 0), M.S(0.34 - i * 0.085, 0.12, 0.34 - i * 0.085)), i % 2 ? '#0f1c42' : '#e0b760', 1, 0.2); R.glow([P.x, P.y + 2.42 - 0.52 * sa, P.z], 0.35, [1, 0.9, 0.6], 0.8); }
    }
    function snowman(x, y, z) {
      if (DR('snowman', M.chain(M.T(x, y, z), M.RY(Math.PI)), { tint: '#dc2626', emit: 0.1 })) return;
      R.cube(M.chain(M.T(x, y + 0.35, z), M.S(0.7)), '#f8fafc', 1, 0.15); R.cube(M.chain(M.T(x, y + 0.95, z), M.S(0.52)), '#f8fafc', 1, 0.15); R.cube(M.chain(M.T(x, y + 1.4, z), M.S(0.38)), '#f8fafc', 1, 0.15);
      R.cube(M.chain(M.T(x, y + 1.42, z + 0.25), M.S(0.07, 0.07, 0.22)), '#f97316'); R.cube(M.chain(M.T(x, y + 1.15, z), M.S(0.56, 0.08, 0.56)), '#dc2626');
      R.cube(M.chain(M.T(x, y + 1.62, z), M.S(0.42, 0.05, 0.42)), '#111827'); R.cube(M.chain(M.T(x, y + 1.76, z), M.S(0.28, 0.26, 0.28)), '#111827');
    }
    function xtree(x, y, z) {
      if (DR('festive_tree', M.chain(M.T(x, y, z), M.RY(x)), NOTHING)) { R.glow([x, y + 2.25, z], 0.7, [1, 0.88, 0.4], 0.6); return; }
      R.cube(M.chain(M.T(x, y + 0.2, z), M.S(0.2, 0.4, 0.2)), '#78350f');
      for (let i = 0; i < 3; i++) R.cube(M.chain(M.T(x, y + 0.6 + i * 0.42, z), M.RY(i * 0.5), M.S(1.1 - i * 0.3, 0.42, 1.1 - i * 0.3)), '#15803d');
      R.glow([x, y + 1.95, z], 0.5, [1, 0.9, 0.3], 0.8); R.glow([x + 0.3, y + 0.8, z + 0.3], 0.22, [1, 0.2, 0.2], 0.8); R.glow([x - 0.25, y + 1.2, z - 0.2], 0.22, [0.3, 0.6, 1], 0.8);
    }
    const topped = (ob, col) => { const sk = W.skin && W.skin(ob.chunk); return sk ? col + '~' + sk[1] : col; };   // moving platforms, made like the rest of their stage
    function drawDyn(ob) {
      if (ob.paint && ob.paint(R, ob, W)) return;   // a game's own look for this thing (true: nothing else to draw)
      const c = ob.cur, col = ob.col;
      switch (ob.k) {
        case 'move': R.box(c[0], c[1], c[2], c[3], c[4], c[5], topped(ob, col || '#38bdf8')); R.box(c[0] - 0.02, c[4] - 0.08, c[2] - 0.02, c[3] + 0.02, c[4] + 0.01, c[5] + 0.02, '#e0f2fe'); break;
        case 'vanish': if (ob.vis > 0) R.box(c[0], c[1] - (1 - ob.vis) * 0.6, c[2], c[3], c[4] - (1 - ob.vis) * 0.6, c[5], topped(ob, col || '#fde68a'), ob.vis < 1 ? Math.max(0.15, ob.vis) : 1); break;
        case 'tramp': R.box(c[0], c[1], c[2], c[3], c[4] - 0.15, c[5], '#334155'); R.box(c[0] + 0.1, c[4] - 0.15, c[2] + 0.1, c[3] - 0.1, c[4], c[5] - 0.1, col || '#22c55e', 1, 0.35); R.glow([(c[0] + c[3]) / 2, c[4] + 0.2, (c[2] + c[5]) / 2], 1.2, [0.3, 1, 0.5], 0.25); break;
        case 'conv': { R.box(c[0], c[1], c[2], c[3], c[4], c[5], '#475569'); const n = 6, off = (W.t * ob.speed * 0.5) % 1; for (let i = 0; i < n; i++) { const k = (i + off) / n; const x = c[0] + (c[3] - c[0]) * (ob.dir[0] ? k : 0.5), z = c[2] + (c[5] - c[2]) * (ob.dir[1] ? k : 0.5); R.cube(M.chain(M.T(x, c[4] + 0.02, z), M.RY(Math.atan2(-ob.dir[0], -ob.dir[1])), M.S(0.5, 0.04, 0.25)), '#facc15', 1, 0.6); } break; }
        case 'spin': { const cx = (ob.b[0] + ob.b[3]) / 2, cz = (ob.b[2] + ob.b[5]) / 2; R.box(cx - 0.25, ob.b[1], cz - 0.25, cx + 0.25, ob.y + 0.3, cz + 0.25, '#334155'); R.cube(M.chain(M.T(cx, ob.y, cz), M.RY(-ob.ang), M.S(ob.len * 2, 0.35, 0.35)), col || '#ef4444', 1, 0.45); R.glow([cx + Math.cos(ob.ang) * ob.len, ob.y, cz + Math.sin(ob.ang) * ob.len], 0.9, [1, 0.3, 0.2], 0.5); R.glow([cx - Math.cos(ob.ang) * ob.len, ob.y, cz - Math.sin(ob.ang) * ob.len], 0.9, [1, 0.3, 0.2], 0.5); break; }
        case 'laser': { const on = ob.vis; R.box(c[0], c[1], c[2], c[3], c[4], c[5], on ? (col || '#f43f5e') : '#3f3f46', on ? 0.85 : 0.25, on ? 1 : 0); if (on) R.glow([(c[0] + c[3]) / 2, (c[1] + c[4]) / 2, (c[2] + c[5]) / 2], 1.6, [1, 0.2, 0.35], 0.4); break; }
        case 'cp': { const reached = W.cpStage != null && ob.stage <= W.cpStage; R.box(c[0], c[1], c[2], c[3], c[4], c[5], reached ? '#16a34a~panel' : '#64748b~panel'); R.box(c[0] + 0.2, c[4], c[2] + 0.2, c[3] - 0.2, c[4] + 0.05, c[5] - 0.2, reached ? '#4ade80~panel' : '#cbd5e1~panel', 1, 0.5); const px = c[3] - 0.4, pz = c[2] + 0.4; if (!DR('flag', M.chain(M.T(px, c[4], pz), M.RY(Math.sin(W.t * 2) * 0.22)), { tint: reached ? '#22c55e' : ny() ? '#e0b760' : '#f97316', emit: 0.25 })) { R.box(px - 0.06, c[4], pz - 0.06, px + 0.06, c[4] + 2.6, pz + 0.06, '#e5e7eb'); R.cube(M.chain(M.T(px - 0.5, c[4] + 2.2 + Math.sin(W.t * 3) * 0.03, pz), M.RY(Math.sin(W.t * 2) * 0.2), M.S(0.9, 0.55, 0.05)), reached ? '#22c55e' : '#f97316', 1, 0.3); } if (!reached) R.glow([(c[0] + c[3]) / 2, c[4] + 0.4, (c[2] + c[5]) / 2], 1.8, [1, 0.6, 0.2], 0.3); break; }
        case 'coin': if (ob.taken) break; {
          const x = (c[0] + c[3]) / 2, y = (c[1] + c[4]) / 2 + Math.sin(ob.ang * 1.3) * 0.12, z = (c[2] + c[5]) / 2;
          if (ny()) { if (DR('star', M.chain(M.T(x, y, z), M.RY(ob.ang)), { tint: [1, 0.8, 0.36], emit: 0.45 })) { R.glow([x, y, z], 1, [1, 0.8, 0.4], 0.4); break; } }
          else if (W.xmas) { const g = PRESENTS[(ob.id ? ob.id.length + ob.id.charCodeAt(ob.id.length - 1) : 0) % PRESENTS.length]; if (DR('gift', M.chain(M.T(x, y, z), M.RY(ob.ang * 0.5)), { tint: g[0], tint2: g[1], emit: 0.25 })) { R.glow([x, y, z], 0.8, [1, 0.85, 0.5], 0.3); break; } }
          else if (DR('coin', M.chain(M.T(x, y, z), M.RY(ob.ang)), { tint: '#facc15', emit: 0.4 })) { R.glow([x, y, z], 0.9, [1, 0.8, 0.2], 0.35); break; }
        }
          if (!ob.taken && W.xmas) { const x = (c[0] + c[3]) / 2, y = (c[1] + c[4]) / 2 + Math.sin(ob.ang * 1.3) * 0.12, z = (c[2] + c[5]) / 2, col = PRESENTS[(ob.id ? ob.id.length + ob.id.charCodeAt(ob.id.length - 1) : 0) % PRESENTS.length];   // Christmas: presents instead of coins
            R.cube(M.chain(M.T(x, y, z), M.RY(ob.ang * 0.5), M.S(0.5)), col[0], 1, 0.25); R.cube(M.chain(M.T(x, y, z), M.RY(ob.ang * 0.5), M.S(0.12, 0.52, 0.52)), col[1], 1, 0.4); R.cube(M.chain(M.T(x, y, z), M.RY(ob.ang * 0.5), M.S(0.52, 0.52, 0.12)), col[1], 1, 0.4); R.glow([x, y, z], 0.8, [1, 0.85, 0.5], 0.3); break; }
          if (!ob.taken) { const x = (c[0] + c[3]) / 2, y = (c[1] + c[4]) / 2 + Math.sin(ob.ang * 1.3) * 0.12, z = (c[2] + c[5]) / 2; R.cube(M.chain(M.T(x, y, z), M.RY(ob.ang), M.S(0.5, 0.5, 0.12)), '#facc15', 1, 0.5); R.glow([x, y, z], 0.9, [1, 0.8, 0.2], 0.45); } break;
        case 'ghost': if (ob.vis || ob.hint) R.box(c[0], c[1], c[2], c[3], c[4], c[5], col || '#e0f2fe', ob.vis ? 0.85 : 0.12, ob.vis ? 0.4 : 0.2); break;
        case 'blink': { const on = ob.vis, fl = ob.warn && Math.sin(W.t * 40) > 0; R.box(c[0], c[1], c[2], c[3], c[4], c[5], col || '#c084fc', on ? (fl ? 0.45 : 1) : 0.12, on ? 0.15 : 0); break; }
        case 'killmove': R.box(c[0], c[1], c[2], c[3], c[4], c[5], col || '#ef4444', 1, 0.35); R.glow([(c[0] + c[3]) / 2, (c[1] + c[4]) / 2, (c[2] + c[5]) / 2], Math.max(c[3] - c[0], c[5] - c[2]) * 0.6, [1, 0.25, 0.15], 0.3); break;
        case 'swing': if (ob.ball) { const px = (ob.b[0] + ob.b[3]) / 2, py = ob.b[4], pz = (ob.b[2] + ob.b[5]) / 2, n = 6; R.box(px - 0.3, py, pz - 0.3, px + 0.3, py + 0.3, pz + 0.3, '#334155'); for (let i = 1; i < n; i++) { const k = i / n; R.cube(M.chain(M.T(px + (ob.ball[0] - px) * k, py + (ob.ball[1] - py) * k, pz + (ob.ball[2] - pz) * k), M.S(0.12)), '#94a3b8'); } const r = ob.r || 0.9; if (!DR('ball_orb', M.chain(M.T(ob.ball[0], ob.ball[1], ob.ball[2]), M.RY(W.t * 2), M.RX(0.6), M.S(r * 2)), { tint: col || '#f97316', emit: 0.3 })) R.cube(M.chain(M.T(ob.ball[0], ob.ball[1], ob.ball[2]), M.RY(W.t * 2), M.RX(0.6), M.S(r * 1.6)), col || '#f97316', 1, 0.35); R.glow(ob.ball, r * 2, [1, 0.45, 0.15], 0.3); } break;
        case 'wind': { const b = ob.b, n = 7; for (let i = 0; i < n; i++) { const k = ((W.t * 0.8 + i / n) % 1), x = b[0] + (b[3] - b[0]) * (ob.dir[0] ? (ob.dir[0] > 0 ? k : 1 - k) : (i + 0.5) / n), z = b[2] + (b[5] - b[2]) * (ob.dir[2] ? (ob.dir[2] > 0 ? k : 1 - k) : (i + 0.5) / n), y = b[1] + (b[4] - b[1]) * (ob.dir[1] ? k : ((i * 37) % 10) / 10); R.glow([x, y, z], 0.45, [0.8, 0.9, 1], 0.35); } break; }
        case 'boost': { R.box(c[0], c[1], c[2], c[3], c[4], c[5], '#0f172a'); const ch = 3; for (let i = 0; i < ch; i++) { const k = ((W.t * 1.5 + i / ch) % 1); const x = (c[0] + c[3]) / 2 + (ob.dir ? ob.dir[0] * (k - 0.5) * (c[3] - c[0]) * 0.8 : 0), z = (c[2] + c[5]) / 2 + (ob.dir ? ob.dir[1] * (k - 0.5) * (c[5] - c[2]) * 0.8 : 0); R.glow([x, c[4] + 0.08, z], 0.7, [1, 0.8, 0.1], 0.7 * (1 - Math.abs(k - 0.5))); } R.box(c[0] + 0.1, c[4] - 0.02, c[2] + 0.1, c[3] - 0.1, c[4] + 0.01, c[5] - 0.1, '#facc15', 1, 0.6); break; }
        case 'color': { const cc = COLORS[ob.ci] || '#fff'; R.box(c[0], c[1], c[2], c[3], c[4], c[5], cc, ob.vis ? 1 : 0.16, ob.vis ? 0.25 : 0.1); break; }
        case 'cswitch': { const cc = COLORS[ob.ci] || '#fff', act = W.colorOn === ob.ci; R.box(c[0], c[1], c[2], c[3], c[4], c[5], '#1e293b'); R.box(c[0] + 0.15, c[4], c[2] + 0.15, c[3] - 0.15, c[4] + (act ? 0.04 : 0.14), c[5] - 0.15, cc, 1, act ? 0.8 : 0.3); if (act) R.glow([(c[0] + c[3]) / 2, c[4] + 0.2, (c[2] + c[5]) / 2], 1.3, GL3D.hex(cc), 0.4); break; }
        case 'power': if (!ob.taken) { const x = (c[0] + c[3]) / 2, y = (c[1] + c[4]) / 2 + Math.sin(ob.ang) * 0.15, z = (c[2] + c[5]) / 2; if (!DR('power', M.chain(M.T(x, y, z), M.RY(ob.ang), M.RX(0.5), M.S(1.25)), { tint: col || '#a855f7', emit: 0.5 })) R.cube(M.chain(M.T(x, y, z), M.RY(ob.ang), M.RX(0.6), M.S(0.55)), col || '#a855f7', 1, 0.7); R.glow([x, y, z], 1.4, hex(col || '#a855f7'), 0.6); } break;
      }
    }
    return W;
  }
  /* owner mod menu (sj-gamekit/modmenu.js): the player mods every obby game gets */
  const MOD = { on: false, v: { god: false, fly: false, noclip: false, infJump: false, speedMul: 1, jumpMul: 1, gravity: 26, worldSpeed: 1 } };
  (window.SJModQ = window.SJModQ || []).push(S => {
    MOD.on = true; const set = (k, v) => { MOD.v[k] = v; };
    S.add('🧗 Player', [
      { t: 'toggle', id: 'god', label: 'God mode (nothing kills you)', on: v => set('god', !!v) },
      { t: 'toggle', id: 'fly', label: 'Fly (Space up, C down)', on: v => set('fly', !!v) },
      { t: 'toggle', id: 'noclip', label: 'Noclip (fly through walls)', on: v => { set('noclip', !!v); if (v) set('fly', true); } },
      { t: 'toggle', id: 'infJump', label: 'Infinite jumps', on: v => set('infJump', !!v) },
      { t: 'slider', id: 'speedMul', label: 'Speed', min: 0.5, max: 5, step: 0.1, value: 1, fmt: v => v.toFixed(1) + '×', on: v => set('speedMul', v) },
      { t: 'slider', id: 'jumpMul', label: 'Jump power', min: 0.5, max: 4, step: 0.1, value: 1, fmt: v => v.toFixed(1) + '×', on: v => set('jumpMul', v) },
      { t: 'slider', id: 'gravity', label: 'Gravity', min: 3, max: 60, step: 1, value: 26, fmt: v => v === 26 ? 'normal' : String(v), on: v => set('gravity', v) },
      { t: 'slider', id: 'worldSpeed', label: 'Obstacle speed', min: 0, max: 3, step: 0.05, value: 1, fmt: v => v === 0 ? 'stopped' : v.toFixed(2) + '×', on: v => set('worldSpeed', v) },
    ]);
  });
  const PRESENTS = [['#dc2626', '#facc15'], ['#16a34a', '#f8fafc'], ['#2563eb', '#f472b6'], ['#a855f7', '#facc15']];
  /** Christmas mode: on in December unless turned off (localStorage 'sjobby.xmas' = 'on' / 'off') */
  const xmasOn = () => { let v = null; try { v = localStorage.getItem('sjobby.xmas'); } catch {} return v ? v === 'on' : new Date().getMonth() === 11; };
  window.Obby3D = { create, MOD, xmasOn };
})();

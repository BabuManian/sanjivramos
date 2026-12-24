/* SanjivramOS obby course builder: a library of obstacle "pieces" for ObbyGame (obbygame.js) courses.
   ObbyPieces.course(api, {
     seed, stages, worldSize, worlds,                // worlds[i]: { cols:[…], kill, pieces:['hops', …] (this world's mix), tile? }
     pieces(stage, world, wi) → names,               // optional: override the mix for a stage
     count(stage) → how many pieces a stage has,     // optional (default 2 → 4 as you go)
     tips: { piece: 'text' },                        // shown the first time a piece appears (defaults below)
     finalCol: '#facc15',
   })
   Pieces: hops stairs movers elevator conveyor tramp spinner lasers swing wind crushers blink ghost ice vanish boost beam lavatiles zigzag
   Every piece starts after a small gap and ends on a solid landing pad, so they can be mixed freely. */
(() => {
  'use strict';
  if (window.ObbyPieces) return;
  const TIPS = {
    hops: '🦘 Jump from platform to platform', stairs: '🪜 Climb the floating steps', movers: '↔️ Ride the moving platforms — time your jumps',
    elevator: '⬆️ Hop on the lift and jump off at the top', conveyor: '➡️ Conveyor belts push you sideways — walk against them',
    tramp: '🟢 Trampolines throw you high — keep moving forward', spinner: '🌀 Jump over the spinning bar', lasers: '🔴 Lasers switch on and off — run through while they’re off',
    swing: '🔨 Dodge the swinging hammers', wind: '💨 Strong wind pushes you sideways', crushers: '⬇️ Crushers slam down — wait, then run', blink: '💡 Blinking platforms vanish — go while they’re lit',
    ghost: '👻 Invisible platforms appear when you stand on them — follow the faint outline', ice: '🧊 Ice is slippery — no sudden turns', vanish: '⏳ These platforms fall away after you touch them — keep going',
    boost: '🚀 Speed pads launch you across the gap', beam: '🎯 Walk the narrow beam', lavatiles: '🔥 Don’t touch the glowing strips', zigzag: '〰️ Zig-zag along the path',
  };
  function course(api, o) {
    const rng = GL3D.rng(o.seed || 1234), tips = Object.assign({}, TIPS, o.tips || {}), seen = new Set();
    const FWD = [[0, -1], [-1, 0], [0, 1], [1, 0]], RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    const STAGES = o.stages, WS = o.worldSize || 10;
    let ox = 0, oy = 10, oz = 0, h = 0;
    const deal = ObbySets.deck(GL3D.rng(90210), null), told = new Set();   // set pieces, dealt so none repeats soon
    for (let s = 0; s <= STAGES; s++) {
      const wi = Math.min(o.worlds.length - 1, Math.floor(s / WS)), w = o.worlds[wi], chunk = s;
      const df = Math.min(1, 0.15 + (s % WS) / Math.max(1, WS - 1) * 0.45 + wi / Math.max(1, o.worlds.length - 1) * 0.4);
      let f = FWD[h], r = RIGHT[h], lat = r[0] !== 0 ? 'x' : 'z';
      const wb = (u0, y0, v0, u1, y1, v1) => { const a = [ox + r[0] * u0 + f[0] * v0, oz + r[1] * u0 + f[1] * v0], b = [ox + r[0] * u1 + f[0] * v1, oz + r[1] * u1 + f[1] * v1]; return [Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1])]; };
      const col = () => w.cols[(rng() * w.cols.length) | 0];
      const add = (k, u, y, v, wd, dp, extra = {}, th = 0.8) => api.add(Object.assign({ k, b: wb(u - wd / 2, y - th, v, u + wd / 2, y, v + dp), col: k === 'kill' ? w.kill : extra.col || col(), chunk }, extra));
      const coin = (u, y, v) => api.add({ k: 'coin', b: wb(u - 0.3, y + 0.9, v + 0.3, u + 0.3, y + 1.5, v + 0.9), chunk, id: api.coinId(s) });
      api.add({ k: 'cp', b: wb(-3, oy - 0.8, 0, 3, oy, 6), chunk, stage: s });
      if (s === STAGES) { add('solid', 0, oy, 6, 10, 8, { col: o.finalCol || '#facc15' }); api.add({ k: 'power', b: wb(-0.5, oy + 0.6, 9.5, 0.5, oy + 1.6, 10.5), chunk, col: o.finalCol || '#facc15', trophy: true }); break; }
      const pool = (o.pieces ? o.pieces(s, w, wi) : w.pieces).slice();
      const n = o.count ? o.count(s) : 2 + (s % WS >= 3 ? 1 : 0) + (s % WS >= 7 ? 1 : 0);
      const kinds = []; for (let p = 0; p < n; p++) kinds.push(pool[(rng() * pool.length) | 0]);
      const fresh = kinds.find(k => !seen.has(k)); kinds.forEach(k => seen.add(k));
      if (fresh && tips[fresh]) api.add({ k: 'msg', b: wb(-4, oy - 1, 0, 4, oy + 4, 3), chunk, text: tips[fresh] });
      let u = 0, y = oy, v = 6;
      const pad = (len = 3, wd = 3.6) => { add('solid', u, y, v, wd, len); v += len; };
      const plan = s < 1 ? ['p', 'p'] : s % WS === WS - 1 ? ['p', 'set', 'p', 'turn', 'p', 'set', 'p', 'set', 'p'] : s < 5 ? ['p', 'set', 'p'] : [['p', 'set', 'p', 'turn', 'p'], ['p', 'turn', 'p', 'set', 'p'], ['p', 'set', 'p', 'set', 'p'], ['p', 'set', 'p', 'turn', 'p', 'set', 'p']][wi ? (s * 3 + wi) % 4 : s % 3];
      const sc = ObbySets.frame({ api, chunk, rng, cols: w.cols, kill: w.kill, coinId: () => api.coinId(s), frame: () => ({ wb, f, r, lat: r[0] !== 0 ? 'x' : 'z' }) });
      const special = step => {
        if (step === 'set') { const n = deal(); sc.u = u; sc.y = y; sc.v = v; if (!told.has(n)) { told.add(n); api.add({ k: 'msg', b: wb(u - 4, y - 1, v - 3, u + 4, y + 4, v + 1), chunk, text: ObbySets.TIPS[n] }); } ObbySets.build(n, sc, df, Math.min(3, wi)); u = sc.u; y = sc.y; v = sc.v; return true; }
        if (step === 'turn') {   // a corner: the stage carries on to the side
          v += 0.9; add('solid', u, y, v, 4, 4); ox += r[0] * u + f[0] * (v + 2); oz += r[1] * u + f[1] * (v + 2); h = h ? 0 : rng() < 0.5 ? 1 : 3; f = FWD[h]; r = RIGHT[h]; lat = r[0] !== 0 ? 'x' : 'z'; u = 0; v = 2; return true;
        }
        return false;
      };
      let ki = 0;
      for (const step of plan) {
        if (special(step)) continue;
        const kind = kinds[ki++ % kinds.length];
        switch (kind) {
          case 'hops': { const m = 3 + (rng() * 2 | 0), sz = 2.6 - df * 0.6; for (let i = 0; i < m; i++) { v += 1.1 + df * 0.9; u = Math.max(-3, Math.min(3, u + (rng() - 0.5) * 2.4)); add('solid', u, y, v, sz, sz); if (i === 1) coin(u, y, v + sz / 2 - 0.6); v += sz; } v += 1.2; pad(); break; }
          case 'stairs': { const m = 4; for (let i = 0; i < m; i++) { v += 1.1 + df * 0.5; y += 0.9; u = Math.max(-2.5, Math.min(2.5, u + (rng() - 0.5) * 1.6)); add('solid', u, y, v, 2.4, 2.4); v += 2.4; } coin(u, y, v - 1.6); v += 1.1; pad(); break; }
          case 'zigzag': { const m = 5; for (let i = 0; i < m; i++) { const uu = i % 2 ? 2.2 : -2.2; add('solid', uu, y, v, 2.4, 2.6); add('solid', 0, y, v + 2.2, 6.8, 0.8); if (i === 2) coin(uu, y, v + 0.6); v += 3; } pad(); break; }
          case 'movers': { const m = 3; for (let i = 0; i < m; i++) { v += 1.3; api.add({ k: 'move', b: wb(u - 1.4, y - 0.6, v, u + 1.4, y, v + 2.8), chunk, axis: lat, amp: 1.8 + df * 1.4, speed: 0.9 + df * 0.8, phase: i * 1.9 + rng(), col: col() }); v += 2.8; } v += 1.3; pad(); coin(u, y, v - 2.2); break; }
          case 'elevator': { v += 0.4; pad(2.4); v += 1; api.add({ k: 'move', b: wb(u - 1.5, y + 2.4, v, u + 1.5, y + 3, v + 3), chunk, axis: 'y', amp: 2.6, speed: 0.9 + df * 0.4, phase: rng() * 6, col: col() }); v += 3; v += 1.1; y += 5; pad(3.5); coin(u, y, v - 2.4); break; }
          case 'conveyor': { v += 1.2; const len = 8 + df * 4, dir = rng() < 0.5 ? 1 : -1; api.add({ k: 'conv', b: wb(u - 2, y - 0.6, v, u + 2, y, v + len), chunk, dir: [r[0] * dir, r[1] * dir], speed: 2.2 + df * 2.4 }); coin(u, y, v + len / 2); v += len; v += 1.1; pad(); break; }
          case 'tramp': { v += 1.2; api.add({ k: 'tramp', b: wb(u - 1.3, y - 0.6, v, u + 1.3, y - 0.1, v + 2.6), chunk, power: 16 }); v += 2.6; v += 2.4; y += 3; coin(u, y + 0.6, v - 1.4); pad(4, 4); break; }
          case 'spinner': { v += 1.1; const len = 7; add('solid', u, y, v, 7, len); api.add({ k: 'spin', b: wb(u - 0.12, y, v + len / 2 - 0.12, u + 0.12, y + 1.2, v + len / 2 + 0.12), chunk, len: 3.2, speed: 1.3 + df * 1.6, y: y + 0.55, phase: rng() * 6, col: w.kill }); coin(u + 2.4, y, v + 1); v += len; break; }
          case 'lasers': { v += 1.1; const m = 2 + (df > 0.5 ? 1 : 0), len = 3 + m * 3.3; add('solid', u, y, v, 4.5, len); for (let i = 0; i < m; i++) api.add({ k: 'laser', b: wb(u - 2.25, y, v + 2.5 + i * 3.3, u + 2.25, y + 2.2, v + 2.7 + i * 3.3), chunk, period: Math.max(1.6, 2.4 - df * 0.6), on: 0.45, phase: i * 0.8 }); v += len; break; }
          case 'swing': { v += 1.1; const m = 2 + (df > 0.45 ? 1 : 0), len = 3 + m * 3.5; add('solid', u, y, v, 3, len); for (let i = 0; i < m; i++) api.add({ k: 'swing', b: wb(u - 0.2, y + 6, v + 2.5 + i * 3.5, u + 0.2, y + 6.2, v + 2.9 + i * 3.5), chunk, len: 5, r: 0.85, axis: lat, speed: 1.6 + df * 0.6, phase: i * 1.9, col: w.kill }); coin(u, y, v + len - 1.6); v += len; break; }
          case 'wind': { v += 1.1; const len = 10, dir = rng() < 0.5 ? 1 : -1; add('solid', u, y, v, 2.4 - df * 0.4, len); api.add({ k: 'wind', b: wb(u - 4, y - 0.5, v, u + 4, y + 4, v + len), chunk, dir: [r[0] * dir, 0, r[1] * dir], force: 7 + df * 5 }); coin(u, y, v + len / 2); v += len; v += 0.8; pad(); break; }
          case 'crushers': { v += 1.1; const m = 2 + (df > 0.5 ? 1 : 0), len = 2 + m * 3; add('solid', u, y, v, 4, len); for (let i = 0; i < m; i++) api.add({ k: 'killmove', b: wb(u - 2, y + 1.225, v + 2 + i * 3, u + 2, y + 2.425, v + 3 + i * 3), chunk, axis: 'y', amp: 1.175, speed: 1.4 + df * 0.5, phase: i * 1.6, col: w.kill }); v += len; break; }
          case 'blink': { const m = 4, per = 2.6 - df * 0.5; for (let i = 0; i < m; i++) { v += 1.0 + df * 0.4; api.add({ k: 'blink', b: wb(u - 1.25, y - 0.5, v, u + 1.25, y, v + 2.5), chunk, period: per, on: 0.62, phase: per * 5 - i * per * 0.2, col: w.cols[i % w.cols.length] }); v += 2.5; } v += 1.1; pad(); break; }
          case 'ghost': { const m = 3; for (let i = 0; i < m; i++) { v += 1.1; u = Math.max(-2.5, Math.min(2.5, u + (rng() - 0.5) * 2)); api.add({ k: 'ghost', b: wb(u - 1.2, y - 0.6, v, u + 1.2, y, v + 2.4), chunk, hint: true, col: '#e0e7ff' }); v += 2.4; } v += 1.1; pad(); coin(u, y, v - 2.2); break; }
          case 'ice': { v += 1.2; const len = 9; add('ice', u, y, v, 2.4, len, { col: '#e0f2fe' }); coin(u, y, v + len / 2); v += len; v += 0.6; pad(); break; }
          case 'vanish': { const m = 4; for (let i = 0; i < m; i++) { v += 1.1 + df * 0.5; u = Math.max(-2.5, Math.min(2.5, u + (rng() - 0.5) * 2)); api.add({ k: 'vanish', b: wb(u - 1.1, y - 0.5, v, u + 1.1, y, v + 2.2), chunk, col: w.vanishCol || '#fde68a' }); v += 2.2; } v += 1.1; pad(); break; }
          case 'boost': { v += 1.2; add('solid', u, y, v, 4, 6); api.add({ k: 'boost', b: wb(u - 1.5, y - 0.2, v + 0.8, u + 1.5, y, v + 4.8), chunk, dir: [f[0], f[1]] }); v += 6; v += 5.6; add('solid', u, y, v, 4.5, 5); coin(u, y, v + 2); v += 5; break; }
          case 'beam': { v += 1.1; const len = 8 + df * 3; add('solid', u, y, v, 0.9, len, { col: w.beamCol || col() }); coin(u, y, v + len / 2); v += len; v += 0.4; pad(); break; }
          case 'lavatiles': { v += 1.1; const m = 4; for (let i = 0; i < m; i++) { add('solid', u, y, v, 3.4, 2.2); v += 2.2; if (i < m - 1) { add('kill', u, y + 0.02, v, 3.4, 1.1 + df * 0.5, {}, 0.8); v += 1.1 + df * 0.5; } } coin(u, y, v - 1.6); pad(2.5); break; }
        }
      }
      v += 1.6 + df * 0.6;
      const end = [ox + r[0] * u + f[0] * v, oz + r[1] * u + f[1] * v];
      ox = end[0]; oz = end[1]; oy = y;
      const turn = rng(); if (h === 0) h = turn < 0.25 ? 1 : turn < 0.5 ? 3 : 0; else h = 0;
    }
  }
  window.ObbyPieces = { course, TIPS };
})();

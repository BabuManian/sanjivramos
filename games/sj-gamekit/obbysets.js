/* SanjivramOS obby set pieces: big obstacle sections shared by every obby. Each has its own shape and its own trick.
     ObbySets.build(name, c, df, tier)   lays one down; c is the stage's drawing frame:
       c.u c.y c.v      where the path is now (sideways, height, forward) and where the set leaves it
       c.add(kind, u, y, v, width, depth, extra, thick)   a part centred on u, starting at v
       c.raw(kind, u0, y0, v0, u1, y1, v1, extra)         a part from corner to corner
       c.coin(u, y, v)  c.rng()  c.lat ('x' or 'z')  c.side(s) world direction to the right × s  c.ahead(s) world direction forward × s
     df 0 to 1 is how hard; tier 0 to 4 adds a second trick to the same shape.
     ObbySets.deck(rng, names) deals sets so that none comes back until all the others have been used. */
(() => {
  'use strict';
  if (window.ObbySets) return;
  const L = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = (c, len = 3.4, wd = 4) => { c.add('solid', c.u, c.y, c.v, wd, len); c.v += len; };
  const kill = (c, u, y, v, wd, dp, extra) => c.add('kill', u, y + 0.22, v, wd, dp, extra, 0.32);
  const swing = (c, u, y, v, df, ph, more) => c.raw('swing', u - 0.2, y + 6, v - 0.2, u + 0.2, y + 6.2, v + 0.2, Object.assign({ len: 5, r: 0.85, axis: c.lat, speed: 1.55 + df * 0.7, phase: ph }, more));
  const spin = (c, u, y, v, len, sp, ph) => c.raw('spin', u - 0.12, y, v - 0.12, u + 0.12, y + 1.2, v + 0.12, { len, speed: sp, y: y + 0.55, phase: ph });
  const S = {
    /* a covered hall: ribs overhead, laser gates, then a wave of crushers */
    tunnel(c, df, tier) {
      c.v += 1.4; const len = 24, w = 5, v0 = c.v, y = c.y; c.add('solid', c.u, y, v0, w, len);
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) c.raw('solid', c.u + s * (w / 2) - 0.25, y, v0 + k * 4, c.u + s * (w / 2) + 0.25, y + (k % 2 ? 2.2 : 3.4), v0 + k * 4 + 3.4);
      for (let k = 0; k <= 6; k++) c.raw('solid', c.u - w / 2 - 0.3, y + 4.2, v0 + k * 4 - 0.35, c.u + w / 2 + 0.3, y + 4.7, v0 + k * 4 + 0.35);
      const n = 3 + (df > 0.6 ? 1 : 0); for (let i = 0; i < n; i++) c.raw('laser', c.u - w / 2, y, v0 + 4 + i * 4.6, c.u + w / 2, y + 2.2, v0 + 4.2 + i * 4.6, { period: 2.3 - df * 0.5, on: 0.42, phase: i * 0.7 });
      if (tier > 0) kill(c, c.u, y, v0 + 21, w, 0.9); c.coin(c.u, y, v0 + 10.4); c.v += len;
    },
    /* two ways across: a short beam under swinging hammers with the coins, or the long way round over the blocks */
    fork(c, df) {
      c.v += 1.4; const y = c.y, v0 = c.v, s = c.rng() < 0.5 ? -1 : 1; c.add('solid', c.u, y, v0, 12, 3.4);
      const a = c.u - s * 4, b = c.u + s * 4, v1 = v0 + 3.4, L1 = 17;
      c.add('solid', a, y, v1 + 0.9, 1.15 - df * 0.35, L1 - 1.8); for (let i = 0; i < 2 + (df > 0.5 ? 1 : 0); i++) swing(c, a, y, v1 + 4 + i * 4.6, df, i * 2.1); for (let i = 0; i < 3; i++) c.coin(a, y, v1 + 3 + i * 5);
      const hs = [0.7, 1.4, 0.6, 1.3, 0.5]; for (let i = 0; i < 5; i++) c.add('solid', b + (i % 2 ? 0.8 : -0.8), y + hs[i], v1 + 1 + i * 3.3, 2.5 - df * 0.4, 2.1);
      c.v = v1 + L1; c.add('solid', c.u, y, c.v, 12, 3.4); c.v += 3.4;
    },
    /* steps winding up round a pillar */
    helix(c, df, tier) {
      c.v += 1.2; pad(c, 2.4, 3.4); const R = 4.3, n = 13, cx = c.u, cv = c.v + R + 0.4, y0 = c.y, dir = c.rng() < 0.5 ? 1 : -1, rise = 0.72 + df * 0.12;
      c.raw('solid', cx - 1.3, y0 - 3, cv - 1.3, cx + 1.3, y0 + n * rise + 2, cv + 1.3);
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + dir * (i + 0.35) / (n - 0.65) * Math.PI * 3, u = cx + Math.cos(a) * R, v = cv + Math.sin(a) * R, y = y0 + (i + 1) * rise, sz = 2.25 - df * 0.3; const odd = i % 4 === 2 && (df > 0.35 || tier > 0); c.add(odd ? 'vanish' : 'solid', u, y, v - sz / 2, sz, sz, odd ? { col: '#fde68a' } : {}, 0.5); if (i === 6) c.coin(u, y, v - 0.6); }
      if (tier > 1) for (const k of [4, 9]) { const yy = y0 + k * rise + 0.9; c.raw('killmove', cx - 0.5, yy, cv - R - 1.6, cx + 0.5, yy + 0.7, cv - R + 1.6, { axis: c.lat, amp: 3.2, speed: 1.1, phase: k }); }
      c.y = y0 + n * rise; c.v = cv + R + 1.1; c.v += 0.7; pad(c, 3.4);
    },
    /* a long way down: drop from ledge to ledge, round the glowing plates */
    plunge(c, df, tier) {
      c.v += 1.2; pad(c, 3, 4); const s = c.rng() < 0.5 ? -1 : 1, n = 5 + (tier > 1 ? 1 : 0);
      for (let i = 0; i < n; i++) { c.y -= 2.7; const u = c.u + (i % 2 ? -s : s) * 2.3, w = 3.2 - df * 0.7; c.v += 1.2; c.add('solid', u, c.y, c.v, w, 2.6); kill(c, c.u + (i % 2 ? s : -s) * 2.2, c.y - 0.6, c.v, 3, 2.6); if (i === 2) c.coin(u, c.y, c.v + 0.8); c.v += 2.6; }
      c.y -= 1.2; c.v += 1.4; pad(c, 3.6, 6);
    },
    /* planks on ropes, sagging in the middle; some crack */
    ropebridge(c, df, tier) {
      c.v += 0.8; const n = 13, y0 = c.y, gap = 0.7 + df * 0.5, v0 = c.v; let y = y0;
      for (let i = 0; i < n; i++) { y = y0 - Math.sin((i + 1) / (n + 1) * Math.PI) * 2; c.v += gap; const weak = i % 3 === 1 && (tier > 0 || df > 0.3); c.add(weak ? 'vanish' : 'solid', c.u, y, c.v, 2.1 - df * 0.4, 0.95, weak ? { col: '#fcd34d' } : { col: '#a16207' }, 0.25); if (i === 6) c.coin(c.u, y, c.v); c.v += 0.95; }
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6, yy = y0 - Math.sin(a * Math.PI) * 2 + 1.3, vv = L(v0, c.v, a); c.raw('solid', c.u + s * 1.75 - 0.06, yy, vv - (c.v - v0) / 12, c.u + s * 1.75 + 0.06, yy + 0.12, vv + (c.v - v0) / 12, { col: '#78350f' }); }
      if (df > 0.55) c.raw('wind', c.u - 4, y0 - 3, v0 + 3, c.u + 4, y0 + 3, c.v - 3, { dir3: c.rng() < 0.5 ? 1 : -1, force: 4 + df * 3 });
      c.v += 0.9; pad(c);
    },
    /* four lifts out of step, like the cabins of a wheel */
    ferris(c, df, tier) {
      const n = 4 + (tier > 1 ? 1 : 0), y = c.y; for (let i = 0; i < n; i++) { c.v += 1.3 + df * 0.5; c.raw('move', c.u - 1.45, y + 0.4 - 0.5, c.v, c.u + 1.45, y + 0.4, c.v + 2.7, { axis: 'y', amp: 1.7 + df * 0.5, speed: 1.05 + df * 0.35, phase: i * Math.PI / 2, col: c.col() }); if (i === 1) c.coin(c.u, y + 1.4, c.v + 0.8); c.v += 2.7; }
      c.v += 1.3; pad(c, 3.4);
    },
    /* a belt that runs against you, with bars to jump */
    beltrun(c, df, tier) {
      c.v += 1.3; const len = 17, y = c.y, v0 = c.v; c.raw('conv', c.u - 1.9, y - 0.6, v0, c.u + 1.9, y, v0 + len, { way: -1, speed: 2.2 + df * 1.6 });
      const n = 3 + (tier > 0 ? 1 : 0); for (let i = 0; i < n; i++) kill(c, c.u, y, v0 + 3 + i * (13 / n), 3.8, 0.6 + df * 0.25); c.coin(c.u, y, v0 + 9.4); c.v += len + 1; pad(c);
    },
    /* a road to cross: traffic both ways, with narrow kerbs to wait on */
    traffic(c, df, tier) {
      c.v += 1.2; const n = 3 + (df > 0.5 ? 1 : 0) + (tier > 2 ? 1 : 0), y = c.y, ln = 3.6; c.add('solid', c.u, y, c.v, 13, n * ln + 2, { col: '#475569' }); 
      for (let i = 0; i < n; i++) { const v = c.v + 1.9 + i * ln; c.add('solid', c.u, y + 0.04, v - 1.1, 13, 0.9, { col: '#f8fafc' }, 0.06); for (let q = 0; q < 2; q++) c.raw('killmove', c.u - 1.1, y + 0.15, v + 0.2, c.u + 1.1, y + 1.35, v + 1.7, { axis: c.lat, amp: 5.2, speed: (0.75 + df * 0.45 + i * 0.06) * (i % 2 ? -1 : 1), phase: q * Math.PI * 0.55 + i * 1.3 }); }
      c.coin(c.u + 4.5, y, c.v + 1.9 + ln - 1); c.v += n * ln + 2;
    },
    /* rafts that swing wide in turn */
    rafts(c, df, tier) {
      const n = 3 + (tier > 0 ? 1 : 0); for (let i = 0; i < n; i++) { c.v += 1.2; c.raw('move', c.u - 1.7, c.y - 0.5, c.v, c.u + 1.7, c.y, c.v + 3, { axis: c.lat, amp: 3 + df * 1.6, speed: (0.8 + df * 0.45) * (i % 2 ? -1 : 1), phase: i * 0.8, col: c.col() }); if (i === 1) c.coin(c.u, c.y, c.v + 1); c.v += 3; }
      c.v += 1.2; pad(c, 3.4);
    },
    /* saw blade hills: crest to crest, with a hot gutter between */
    sawtooth(c, df, tier) {
      const n = 5; for (let i = 0; i < n; i++) { c.v += 1.2 + df * 0.7; const hi = i % 2 === 0, y = c.y + (hi ? 1.1 : 0.1); c.add(hi || tier < 1 ? 'solid' : 'ice', c.u + (i % 3 - 1) * 0.9, y, c.v, 2.6 - df * 0.5, 2.1, hi ? {} : { col: '#bae6fd' }); if (i === 2) c.coin(c.u + (i % 3 - 1) * 0.9, y, c.v + 0.6); c.v += 2.1; if (i < n - 1) c.raw('kill', c.u - 2.8, c.y - 1.6, c.v, c.u + 2.8, c.y - 1.1, c.v + 1.2 + df * 0.7); }
      c.v += 1.4; pad(c);
    },
    /* trampoline canyon: bounce, land small, bounce again, higher every time */
    canyon(c, df, tier) {
      const n = 2 + (df > 0.45 || tier > 0 ? 1 : 0); for (let i = 0; i < n; i++) { c.v += 1.1; c.raw('tramp', c.u - 1.25, c.y - 0.6, c.v, c.u + 1.25, c.y - 0.1, c.v + 2.4, { power: 16 }); c.v += 2.4 + 1.8; c.y += 2.9; c.u = clamp(c.u + (c.rng() - 0.5) * 2, -2.5, 2.5); const sz = 3.4 - df * 0.8; c.add('solid', c.u, c.y, c.v, sz, sz); if (i === n - 1) c.coin(c.u, c.y + 0.4, c.v + 1); c.v += sz; }
      c.v += 1.2; pad(c);
    },
    /* an ice rink with a turning bar and hot posts */
    rink(c, df, tier) {
      c.v += 1.3; const len = 16, y = c.y, v0 = c.v; c.add('ice', c.u, y, v0, 9, len, { col: '#dbeafe' }); spin(c, c.u, y, v0 + len / 2, 3.6, (1.1 + df) * (c.rng() < 0.5 ? -1 : 1), c.rng() * 6);
      for (const [a, b] of [[-3, 3], [3, 3.6], [-2.6, len - 3.4], [2.8, len - 3]]) c.raw('kill', c.u + a - 0.45, y, v0 + b - 0.45, c.u + a + 0.45, y + 2, v0 + b + 0.45); if (tier > 1) spin(c, c.u + 2.6, y, v0 + 4, 1.4, 1.6, 1);
      c.coin(c.u - 3.4, y, v0 + len / 2); c.v += len;
    },
    /* the glass floor: two of every three panes crack */
    glass(c, df, tier) {
      c.v += 0.6; const rows = 5 + (tier > 0 ? 1 : 0); let good = 1; for (let i = 0; i < rows; i++) { c.v += 0.9 + df * 0.35; good = clamp(good + ((c.rng() * 3) | 0) - 1, 0, 2); for (let q = 0; q < 3; q++) c.add(q === good ? 'solid' : 'vanish', c.u + (q - 1) * 2.4, c.y, c.v, 2.1, 2.1, { col: '#a5f3fc' }, 0.3); if (i === 2) c.coin(c.u + (good - 1) * 2.4, c.y, c.v + 0.7); c.v += 2.1; }
      c.v += 1.2; pad(c, 3.4, 5);
    },
    /* crushers rolling like a wave down the hall */
    crusherwave(c, df, tier) {
      c.v += 1.2; const n = 4 + (tier > 1 ? 1 : 0), st = 3.6, len = n * st + 2.4, y = c.y, v0 = c.v; c.add('solid', c.u, y, v0, 4.4, len);
      for (let i = 0; i < n; i++) { const v = v0 + 2 + i * st; c.raw('killmove', c.u - 2.2, y + 1.225, v, c.u + 2.2, y + 2.425, v + 1.1, { axis: 'y', amp: 1.175, speed: 1.4 + df * 0.5, phase: -i * 0.9 }); for (const s of [-1, 1]) c.raw('solid', c.u + s * 2.55 - 0.3, y - 0.6, v - 0.1, c.u + s * 2.55 + 0.3, y + 4.6, v + 1.2); }
      c.coin(c.u, y, v0 + 2 + st * 1.45); c.v += len;
    },
    /* lasers take turns on the left and right half */
    checkers(c, df, tier) {
      c.v += 1.2; const n = 4 + (tier > 0 ? 1 : 0), st = 3.4, len = n * st + 2, y = c.y, v0 = c.v, w = 7; c.add('solid', c.u, y, v0, w, len); const per = 2.8 - df * 0.6;
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) c.raw('laser', c.u + (s < 0 ? -w / 2 : 0.1), y, v0 + 2 + i * st, c.u + (s < 0 ? -0.1 : w / 2), y + 2.2, v0 + 2.2 + i * st, { period: per, on: 0.5, phase: (i % 2 ? 1 : 0) * per / 2 + (s > 0 ? per / 2 : 0) });
      c.coin(c.u + 2.6, y, v0 + 2 + st * 1.5); c.v += len;
    },
    /* three islands, each with its own turning bar, joined by blinking tiles */
    islands(c, df, tier) {
      const n = 3; for (let i = 0; i < n; i++) { c.v += 1.1; c.add('solid', c.u, c.y, c.v, 6.4, 6.4); spin(c, c.u, c.y, c.v + 3.2, 2.9, (1.2 + df * 1.1) * (i % 2 ? -1 : 1), i * 2); c.coin(c.u + (i % 2 ? -2.6 : 2.6), c.y, c.v + 2.6); c.v += 6.4; if (i < n - 1) { c.v += 1; const per = 2.7; c.raw('blink', c.u - 1.2, c.y - 0.4, c.v, c.u + 1.2, c.y, c.v + 2.4, { period: per, on: 0.62 - tier * 0.02, phase: i * 1.1, col: c.col() }); c.v += 2.4; c.y += 0.5; } }
    },
    /* two decks: hammers below, a thin beam with the coins above */
    decks(c, df, tier) {
      c.v += 1.2; const y = c.y, v0 = c.v, len = 20; c.add('solid', c.u, y, v0, 6, len); for (let i = 0; i < 3; i++) swing(c, c.u + 1.3, y, v0 + 6 + i * 4.4, df, i * 1.7, { arc: 1 });
      c.raw('tramp', c.u - 2.8, y - 0.02, v0 + 0.8, c.u - 1, y + 0.12, v0 + 2.6, { power: 14.5 }); c.add('solid', c.u - 2.1, y + 2.9, v0 + 4.4, 1.3 - df * 0.3, len - 6.4, { col: '#fde047' }, 0.4); for (let i = 0; i < 4; i++) c.coin(c.u - 2.1, y + 2.9, v0 + 6 + i * 3.2);
      if (tier > 0) for (const v of [8, 13]) kill(c, c.u + 1.3, y, v0 + v, 3.4, 0.9); c.v += len;
    },
    /* speed pads and long gaps, each landing smaller */
    boostleap(c, df, tier) {
      const n = 2; for (let i = 0; i < n; i++) { c.v += 1.2; c.add('solid', c.u, c.y, c.v, 4, 6); c.raw('boost', c.u - 1.5, c.y - 0.2, c.v + 0.8, c.u + 1.5, c.y, c.v + 4.8, { fwd: 1 }); c.v += 6 + 5.2 + df * 0.8; const w = 4.6 - df - i * 0.5; c.add('solid', c.u, c.y, c.v, w, 4.4); if (tier > 1) kill(c, c.u, c.y, c.v + 3.5, w, 0.6); c.coin(c.u, c.y, c.v + 1.8); c.v += 4.4; }
    },
    /* a beam that turns corner after corner */
    crookedbeam(c, df, tier) {
      c.v += 1.1; const w = 1.15 - df * 0.35, k = 3.1; let s = c.rng() < 0.5 ? -1 : 1; for (let i = 0; i < 4; i++) { const u0 = c.u, u1 = i === 3 ? 0 : s * k; c.add('solid', u0, c.y, c.v, w, 3.6); c.v += 3.6; c.raw('solid', Math.min(u0, u1) - w / 2, c.y - 0.8, c.v - w, Math.max(u0, u1) + w / 2, c.y, c.v); if (tier > 0 && i === 1) swing(c, (u0 + u1) / 2, c.y, c.v - w / 2, df, 0, { axis: c.lat === 'x' ? 'z' : 'x' }); c.u = u1; s = -s; if (i === 1) c.coin(u1, c.y, c.v - 0.9); }
      c.add('solid', c.u, c.y, c.v, w, 1.6); c.v += 1.6; pad(c);
    },
    /* left foot, right foot: tiles that light up in turn */
    footsteps(c, df, tier) {
      c.v += 0.4; const n = 6 + (tier > 1 ? 2 : 0), per = 2.5 - df * 0.3; for (let i = 0; i < n; i++) { c.v += 0.75 + df * 0.35; const u = c.u + (i % 2 ? 1.25 : -1.25); c.raw('blink', u - 1.15, c.y - 0.45, c.v, u + 1.15, c.y, c.v + 1.9, { period: per, on: 0.6, phase: (i % 2 ? per / 2 : 0) - i * 0.1, col: c.cols[i % 2 % c.cols.length] }); if (i === 3) c.coin(u, c.y, c.v + 0.6); c.v += 1.9; if (i % 3 === 2 && i < n - 1) { c.v += 0.9; c.add('solid', c.u, c.y, c.v, 3.4, 1.8); c.v += 1.8; } }
      c.v += 1; pad(c);
    },
    /* a shaft of lifts, side to side and up */
    liftshaft(c, df, tier) {
      const n = 2 + (df > 0.4 ? 1 : 0) + (tier > 2 ? 1 : 0); let s = c.rng() < 0.5 ? -1 : 1; for (let i = 0; i < n; i++) { c.v += 0.9; const u = c.u; c.raw('move', u - 1.5, c.y + 2, c.v, u + 1.5, c.y + 2.6, c.v + 3, { axis: 'y', amp: 2.3, speed: 0.95 + df * 0.35, phase: c.rng() * 6, col: c.col() }); c.v += 3 + 1; c.y += 4.4; c.u = clamp(u + s * 1.6, -2, 2); s = -s; c.add('solid', c.u, c.y, c.v, 3.2 - df * 0.5, 2.8); if (i === 0) c.coin(c.u, c.y, c.v + 1); c.v += 2.8; }
      c.v += 1.1; pad(c);
    },
    /* a thin path where the wind keeps changing its mind */
    crosswind(c, df, tier) {
      c.v += 1.1; const n = 3 + (tier > 0 ? 1 : 0), st = 6, w = 2.3 - df * 0.6; let s = c.rng() < 0.5 ? -1 : 1; for (let i = 0; i < n; i++) { c.add('solid', c.u, c.y, c.v, w, st - 0.9); c.raw('wind', c.u - 4, c.y - 0.5, c.v, c.u + 4, c.y + 4, c.v + st - 0.9, { dir3: s, force: 6 + df * 4 }); if (i === 1) c.coin(c.u, c.y, c.v + 2.4); if (tier > 1 && i > 0) kill(c, c.u + s * w * 0.3, c.y, c.v + 2.6, w * 0.35, 0.8); c.v += st; s = -s; }
      c.v += 0.3; pad(c);
    },
    /* a crumbling floor with holes in it: never stand still */
    crumble(c, df, tier) {
      c.v += 1; const rows = 6 + (tier > 0 ? 1 : 0); let ok = 1; for (let i = 0; i < rows; i++) { ok = clamp(ok + ((c.rng() * 3) | 0) - 1, 0, 3); for (let q = 0; q < 4; q++) { if (q !== ok && c.rng() < 0.3 + df * 0.25) continue; c.add('vanish', c.u + (q - 1.5) * 2.15, c.y, c.v + i * 2.15, 2.1, 2.1, { col: (i + q) % 2 ? '#fdba74' : '#fed7aa' }, 0.4); } if (i === 3) c.coin(c.u + (ok - 1.5) * 2.15, c.y, c.v + i * 2.15 + 0.7); }
      if (tier > 1) c.raw('killmove', c.u - 0.8, c.y + 0.1, c.v + rows * 1.1, c.u + 0.8, c.y + 1.1, c.v + rows * 1.1 + 0.8, { axis: c.lat, amp: 3.2, speed: 1.2, phase: 0 }); c.v += rows * 2.15 + 0.9; pad(c, 3.4, 5);
    },
    /* rams punch in from both walls */
    rams(c, df, tier) {
      c.v += 1.1; const n = 4 + (tier > 1 ? 1 : 0), st = 3.5, len = n * st + 1.8, y = c.y, v0 = c.v; c.add('solid', c.u, y, v0, 4.6, len);
      for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, v = v0 + 1.9 + i * st; c.raw('killmove', c.u + s * 3 - 1.9, y + 0.2, v, c.u + s * 3 + 1.9, y + 1.9, v + 1.3, { axis: c.lat, amp: 2.3, speed: (1.25 + df * 0.6), phase: i * 1.35 }); }
      c.coin(c.u, y, v0 + 1.9 + st * 1.5); c.v += len;
    },
    /* small platforms, and a hammer over every one */
    hammers(c, df, tier) {
      const n = 4 + (tier > 0 ? 1 : 0); for (let i = 0; i < n; i++) { c.v += 1 + df * 0.7; const y = c.y + (i % 2 ? 0.4 : 0); c.add('solid', c.u, y, c.v, 3.4, 3); swing(c, c.u, y, c.v + 1.5, df, i * 1.45); if (i === 2) c.coin(c.u, y, c.v + 1); c.v += 3; }
      c.v += 1.1; pad(c);
    },
    /* three belts side by side: two carry you on, one carries you back, and the bars decide where you change */
    beltmaze(c, df, tier) {
      c.v += 1.2; const y = c.y, v0 = c.v, seg = 6, n = 3; for (let i = 0; i < n; i++) { const back = (c.rng() * 3) | 0; for (let q = 0; q < 3; q++) c.raw('conv', c.u + (q - 1.5) * 2.2 + 0.05, y - 0.6, v0 + i * seg, c.u + (q - 0.5) * 2.2 - 0.05, y, v0 + (i + 1) * seg - 0.02, { way: q === back ? -1 : 1, speed: 2.4 + df * 1.6 }); const open = (back + 1 + (c.rng() < 0.5 ? 0 : 1)) % 3; for (let q = 0; q < 3; q++) if (q !== open) kill(c, c.u + (q - 1) * 2.2, y, v0 + i * seg + 3.9, 2.1, 0.7 + (tier > 0 ? 0.2 : 0)); if (i === 1) c.coin(c.u + (open - 1) * 2.2, y, v0 + i * seg + 4); }
      c.v += n * seg + 0.9; pad(c, 3.4, 5);
    },
    /* an icy S over nothing */
    icebend(c, df, tier) {
      c.v += 1.1; const w = 2.7 - df * 0.6; let s = c.rng() < 0.5 ? -1 : 1; for (let i = 0; i < 4; i++) { const u1 = i === 3 ? 0 : s * 2.4; c.add('ice', c.u, c.y, c.v, w, 3.8, { col: '#bae6fd' }); c.v += 3.8; c.raw('ice', Math.min(c.u, u1) - w / 2, c.y - 0.8, c.v - 0.02, Math.max(c.u, u1) + w / 2, c.y, c.v + w * 0.8, { col: '#e0f2fe' }); if (tier > 0 && i === 1) c.raw('kill', (c.u + u1) / 2 - 0.35, c.y, c.v + w * 0.8 - 0.5, (c.u + u1) / 2 + 0.35, c.y + 1.4, c.v + w * 0.8 - 0.1); if (i === 2) c.coin(u1, c.y, c.v + 0.5); c.v += w * 0.8; c.u = u1; s = -s; }
      c.v += 0.7; pad(c);
    },
  };
  const TIPS = { tunnel: '🚇 Tunnel: cross each gate while its laser is off', fork: '🔀 Two ways: the beam is quick and has the coins, the blocks are safe', helix: '🌀 Climb round the pillar', plunge: '⬇️ Drop from ledge to ledge, away from the glowing plates', ropebridge: '🌉 Rope bridge: the yellow planks crack', ferris: '🎡 Catch each lift on its way up', beltrun: '⬅️ This belt runs against you. Jump the bars', traffic: '🚗 Wait on the white kerb, then cross', rafts: '🛶 The rafts swing wide: jump as they cross', sawtooth: '⛰️ Crest to crest', canyon: '🟢 Bounce, land, bounce again', rink: '⛸️ Ice, a turning bar and hot posts: steer early', glass: '🪟 Some panes crack: keep moving', crusherwave: '⬇️ The crushers fall in a wave. Run with it', checkers: '🔴 One half is always safe: switch sides', islands: '🏝️ Jump the bars, then catch the blinking tile', decks: '🥞 Hammers below, coins on the thin beam above', boostleap: '🚀 Hit the speed pad and jump at the edge', crookedbeam: '📐 The beam turns corners', footsteps: '👣 Left, right, left: step in time', liftshaft: '🛗 Lift after lift, all the way up', crosswind: '💨 The wind keeps turning round', crumble: '🧱 The floor crumbles: do not stop', rams: '👊 Rams punch in from both sides', hammers: '🔨 One hammer over every step', beltmaze: '↕️ Find the belt that carries you on', icebend: '🧊 Icy corners: slow down first' };
  const NAMES = Object.keys(S);
  function deck(rng, names) { let d = []; const all = names && names.length ? names : NAMES, last = []; return () => { if (!d.length) { d = all.slice(); for (let i = d.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; } for (const l of last) { const i = d.indexOf(l); if (i > d.length - 6 && d.length > 8) { d.splice(i, 1); d.unshift(l); } } last.length = 0; } const k = d.pop(); last.push(k); if (last.length > 4) last.shift(); return k; }; }
  /** o: { api, chunk, rng, cols, kill, coinId, frame: () => ({ wb, f, r, lat }) }: wraps a game's own stage frame */
  function frame(o) {
    const c = { u: 0, y: 0, v: 0, rng: o.rng, cols: o.cols, col: () => o.cols[(o.rng() * o.cols.length) | 0] };
    Object.defineProperty(c, 'lat', { get: () => o.frame().lat });
    c.raw = (k, u0, y0, v0, u1, y1, v1, extra = {}) => { const fr = o.frame(), e = Object.assign({}, extra); if (e.dir3) { e.dir = [fr.r[0] * e.dir3, 0, fr.r[1] * e.dir3]; delete e.dir3; } if (e.way) { e.dir = [fr.f[0] * e.way, fr.f[1] * e.way]; delete e.way; } if (e.fwd) { e.dir = [fr.f[0], fr.f[1]]; delete e.fwd; } return o.api.add(Object.assign({ k, b: fr.wb(u0, y0, v0, u1, y1, v1), col: k === 'kill' || k === 'killmove' || k === 'spin' || k === 'swing' ? o.kill : e.col || c.col(), chunk: o.chunk }, e)); };
    c.add = (k, u, y, v, wd, dp, extra = {}, th = 0.8) => c.raw(k, u - wd / 2, y - th, v, u + wd / 2, y, v + dp, extra);
    c.coin = (u, y, v) => o.api.add({ k: 'coin', b: o.frame().wb(u - 0.3, y + 0.9, v + 0.3, u + 0.3, y + 1.5, v + 0.9), chunk: o.chunk, id: o.coinId() });
    return c;
  }
  window.ObbySets = { names: NAMES, TIPS, deck, frame, build: (n, c, df, tier) => S[n](c, clamp(df, 0, 1), tier | 0) };
})();

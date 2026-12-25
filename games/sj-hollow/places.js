/* Hollow Halls: five places, each laid out by its own rules. Every generator returns
   { grid (1 wall, 0 open), rooms, start, feat (Map "x,y" to w water, c loose stones, b trip wire), lamps, gates } */
(() => {
  const N = 29, inside = (x, y) => x > 0 && y > 0 && x < N - 1 && y < N - 1;
  const solid = () => Array.from({ length: N }, () => new Array(N).fill(1));
  const carve = (g, x0, y0, x1, y1) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (inside(x, y)) g[y][x] = 0; };
  const reach = (g, s, shut) => { const seen = new Set([s[1] * N + s[0]]), q = [s]; while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy, k = b * N + a; if (g[b][a] || seen.has(k) || (shut && shut.has(k))) continue; seen.add(k); q.push([a, b]); } } return seen; };
  // anything cut off from the start becomes wall again
  const tidy = o => { const r = reach(o.grid, o.start); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!o.grid[y][x] && !r.has(y * N + x)) o.grid[y][x] = 1; o.feat = o.feat || new Map(); o.rooms = (o.rooms || []).filter(m => !o.grid[m.y + 1][m.x + 1]); o.lamps = o.lamps || o.rooms.map(m => [m.x + m.w / 2, m.y + m.h / 2]); o.gates = o.gates || [[], []]; return o; };
  const R = (rnd, a, b) => a + (rnd() * (b - a + 1) | 0);

  function hospital(rnd) {   // long corridors in a grid, wards with two doors each
    const g = solid(), rooms = [];
    for (const y of [5, 14, 23]) carve(g, 1, y, 27, y); for (const x of [1, 10, 18, 27]) carve(g, x, 1, x, 27);
    for (const [x0, x1] of [[3, 8], [12, 16], [20, 25]]) for (const [y0, y1, top] of [[1, 3], [7, 9], [11, 12], [16, 18], [20, 21], [25, 27]].map((r, i) => [...r, i % 2])) {
      carve(g, x0, y0, x1, y1); rooms.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      const dx = R(rnd, x0, x1); if (top) g[y0 - 1][dx] = 0; else g[y1 + 1][dx] = 0; const side = rnd() < .5 ? x0 - 1 : x1 + 1; g[R(rnd, y0, y1)][side] = 0;
    }
    return tidy({ grid: g, rooms, start: [1, 1], lamps: rooms.filter((_, i) => i % 2 === 0).map(m => [m.x + m.w / 2, m.y + m.h / 2]) });
  }
  function sewers(rnd) {     // three great canals joined by crawl tunnels
    const g = solid(), feat = new Map(), lamps = [];
    const canal = (x0, y0, x1, y1) => { carve(g, x0, y0, x1, y1); const v = x1 - x0 < y1 - y0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (v ? x === x0 + 1 : y === y0 + 1) feat.set(x + ',' + y, 'w'); };
    canal(3, 1, 5, 27); canal(13, 1, 15, 27); canal(23, 1, 25, 27); canal(3, 13, 25, 15);
    for (const [a, b] of [[5, 13], [15, 23]]) for (let y = 2; y < 27; y += 3) if (Math.abs(y - 14) > 1 && rnd() < .72) { const bend = R(rnd, a + 2, b - 2), y2 = Math.max(1, Math.min(27, y + R(rnd, -1, 1))); carve(g, a, y, bend, y); carve(g, bend, y, bend, y2); carve(g, bend, y2, b, y2); if (rnd() < .5) { carve(g, bend, y, bend, y + 1); } }
    for (let y = 3; y < 27; y += 5) { carve(g, 1, y, 3, y); carve(g, 25, y, 27, y); if (rnd() < .6) { carve(g, 1, y, 1, y + 3); carve(g, 27, y - 2, 27, y); } }
    for (const x of [4, 14, 24]) for (const y of [4, 14, 24]) lamps.push([x + .5, y + .5]);
    return tidy({ grid: g, feat, start: [3, 1], lamps });
  }
  function mine(rnd) {       // natural caverns: no straight lines, almost no light
    let g; for (let tries = 0; tries < 30; tries++) {
      g = solid(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) g[y][x] = rnd() < .43 ? 1 : 0;
      for (let k = 0; k < 4; k++) { const n = g.map(r => r.slice()); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { let c = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (a || b) c += g[y + a][x + b]; n[y][x] = c > 4 ? 1 : c < 3 ? 0 : g[y][x]; } g = n; }
      // rail tunnels tie the caverns together
      const y1 = R(rnd, 6, 10), y2 = R(rnd, 18, 23), x1 = R(rnd, 8, 20); carve(g, 1, 1, 2, 3); carve(g, 1, 3, 1, y1); carve(g, 1, y1, 27, y1); carve(g, x1, y1, x1, y2); carve(g, 2, y2, 26, y2);
      if (reach(g, [1, 1]).size > 330) break;
    }
    const feat = new Map(), lamps = []; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (!g[y][x] && rnd() < .16 && x + y > 6) feat.set(x + ',' + y, 'c');
    for (const p of [[2, 2], [14, 8], [22, 20], [6, 21]]) lamps.push([p[0] + .5, p[1] + .5]);
    return tidy({ grid: g, feat, start: [1, 1], lamps });
  }
  function school(rnd) {     // two ring corridors round a courtyard, classrooms on both sides
    const g = solid(), rooms = [], feat = new Map(); const ring = (a, b) => { carve(g, a, a, b, a); carve(g, a, b, b, b); carve(g, a, a, a, b); carve(g, b, a, b, b); };
    ring(5, 23); carve(g, 10, 10, 18, 18); for (const [x, y] of [[12, 12], [16, 12], [12, 16], [16, 16], [14, 14]]) g[y][x] = 1;
    for (const m of [14]) { carve(g, 5, m, 10, m); carve(g, 18, m, 23, m); carve(g, m, 5, m, 10); carve(g, m, 18, m, 23); }
    const cls = (x, y, w, h, dx, dy) => { carve(g, x, y, x + w - 1, y + h - 1); rooms.push({ x, y, w, h }); g[dy][dx] = 0; };
    for (const x of [1, 7, 13, 19]) { const w = x === 1 ? 5 : x === 19 ? 6 : 5; cls(x, 1, w, 3, Math.max(5, Math.min(23, x + R(rnd, 0, w - 1))), 4); cls(x, 25, w, 3, Math.max(5, Math.min(23, x + R(rnd, 0, w - 1))), 24); }
    for (const y of [7, 13, 18]) { cls(1, y, 3, 4, 4, y + R(rnd, 0, 3)); cls(25, y, 3, 4, 24, y + R(rnd, 0, 3)); }
    for (const [x, y] of [[7, 7], [16, 7], [7, 16], [16, 16]]) { const w = x === 7 ? 2 : 6, h = 2; if (x === 7) { carve(g, 7, y, 8, y + 5); g[y + 2][6] = 0; } else { carve(g, 20, y, 21, y + 5); g[y + 3][22] = 0; } }
    let k = 0; for (let y = 5; y <= 23; y++) for (let x = 5; x <= 23; x++) if (!g[y][x] && (x === 5 || x === 23 || y === 5 || y === 23) && ++k % 9 === 0) feat.set(x + ',' + y, 'b');
    return tidy({ grid: g, rooms, feat, start: [14, 14 + 1], lamps: rooms.filter((_, i) => i % 2).map(m => [m.x + m.w / 2, m.y + m.h / 2]).concat([[14.5, 10.5]]) });
  }
  function between(rnd) {    // a maze whose walls trade places
    const g = solid(), st = [[1, 1]], feat = new Map(), rooms = []; g[1][1] = 0;
    while (st.length) { const [x, y] = st[st.length - 1], d = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => inside(x + a, y + b) && g[y + b][x + a]); if (!d.length) { st.pop(); continue; } const [a, b] = d[rnd() * d.length | 0]; g[y + b / 2][x + a / 2] = 0; g[y + b][x + a] = 0; st.push([x + a, y + b]); }
    for (let i = 0; i < 230; i++) { const x = R(rnd, 1, N - 2), y = R(rnd, 1, N - 2); if (g[y][x] && ((!g[y][x - 1] && !g[y][x + 1]) !== (!g[y - 1][x] && !g[y + 1][x]))) g[y][x] = 0; }
    for (const [x, y] of [[13, 13], [5, 19], [21, 5]]) { carve(g, x, y, x + 2, y + 2); rooms.push({ x, y, w: 3, h: 3 }); }
    const gates = [[], []], sets = [new Set(), new Set()], all = reach(g, [1, 1]).size;
    for (let i = 0; i < 900 && gates[0].length + gates[1].length < 44; i++) { const x = R(rnd, 1, N - 2), y = R(rnd, 1, N - 2), k = y * N + x, w = gates[0].length <= gates[1].length ? 0 : 1; if (g[y][x] || x + y < 6 || sets[0].has(k) || sets[1].has(k) || (g[y][x - 1] && g[y][x + 1]) === (g[y - 1][x] && g[y + 1][x])) continue; sets[w].add(k); if (reach(g, [1, 1], sets[w]).size + sets[w].size < all) sets[w].delete(k); else gates[w].push([x, y]); }
    return tidy({ grid: g, rooms, feat, start: [1, 1], gates });
  }
  window.HollowPlaces = [
    { name: 'Greywater Hospital', rule: 'Long corridors, and wards with two ways out.', gen: hospital, wall: [.36, .38, .35], floor: ['#45453f~tiles', '#3d3d38~tiles'], roof: '#2b2b29~tiles', trim: '#1f2a24~paint', look: { wall: 'plaster', low: 'tiles', tone: [.8, 1, .92], rail: '#26332c~paint', split: 1.35 }, lockers: 16, cells: 6, hunters: 1, speed: 1, exit: 'Behind you, the doors of Greywater Hospital swing shut on their own.' },
    { name: 'The Drowned Tunnels', rule: 'Water slows you and splashes. Stay on the ledges, or crouch.', gen: sewers, wall: [.29, .33, .28], floor: ['#343b35~stone', '#2f3630~stone'], roof: '#20271f~brick', trim: '#1a261f~stone', look: { wall: 'brick', pipe: '#3f4a3c~metal' }, lockers: 13, cells: 6, hunters: 1, speed: 1.05, exit: 'You climb out through a storm drain into the rain.' },
    { name: 'Blackwood Mine', rule: 'Hardly any lamps. Loose stones give you away.', gen: mine, wall: [.31, .25, .2], floor: ['#352c23~stone', '#30281f~stone'], roof: '#1f1914~stone', trim: '', look: { wall: 'stone', prop: '#4a3420' }, lockers: 10, cells: 9, hunters: 1, speed: 1.1, exit: 'Daylight. The lift cage falls behind you.' },
    { name: 'St. Agnes School', rule: 'Two of them. Trip wires ring the bell: crouch over them.', gen: school, wall: [.4, .34, .29], floor: ['#4a3c31~planks', '#463829~planks'], roof: '#2b2420~plaster', trim: '#3b1f1a~wood', look: { wall: 'plaster', low: 'planks', tone: [.62, .5, .42], rail: '#3b1f1a~wood', split: 1.2 }, lockers: 14, cells: 6, hunters: 2, speed: .98, exit: 'The bell rings once more as you cross the yard.' },
    { name: 'The Between', rule: 'The walls trade places. Two of them hunt together.', gen: between, wall: [.33, .26, .38], floor: ['#33293d~cloth', '#2d2436~cloth'], roof: '#1c1622~planks', trim: '#3b0764~wood', look: { wall: 'paper', crown: '#3b0764~wood' }, lockers: 12, cells: 7, hunters: 2, speed: 1.05, exit: 'You wake at home. The pages are on your bed.' },
  ];
  window.HollowPlaces.reach = reach;
})();

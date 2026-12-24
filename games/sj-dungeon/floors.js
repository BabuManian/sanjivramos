// Deep Dungeon floor plans. Each of the ten floors is built in its own way and brings its own danger.
// Tiles: # wall, . floor, + door, ~ water (slow), i ice (you slide), L lava (burns), ^ trap, < > belt, O portal, P pillar (blocks the way, not the sight line of a floor plan)
window.DungeonFloors = (W, H) => {
  const R = n => Math.random() * n | 0, pick = a => a[R(a.length)];
  const NAMES = ['The Cellars', 'The Crypt', 'Flooded Caves', 'The Barracks', 'Ice Cavern', 'The Labyrinth', 'The Foundry', 'Two Roads', 'The Void', "Dragon's Lair"];
  const TIPS = ['Find the stairs ▼', 'Plates in the floor hide spikes', 'Wading through water gives them a free move', 'Archers. Break their line of sight', 'You slide on ice until something stops you', 'Tight corners. Something fast is in here', 'Belts carry you. Lava burns', 'North road: traps and treasure. South road: guards', 'Rings of the same colour are joined', 'Get out of the red squares before it breathes'];
  function build(depth) {
    let m, rooms, portals; const set = (x, y, c) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) m[y][x] = c; }, get = (x, y) => m[y] && m[y][x] || '#';
    const rect = (x, y, w, h, c = '.') => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c); };
    const hall = (a, b, w = 1) => { const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]); if (R(2)) { rect(x0, a[1], Math.abs(a[0] - b[0]) + w, w); rect(b[0], y0, w, Math.abs(a[1] - b[1]) + w); } else { rect(a[0], y0, w, Math.abs(a[1] - b[1]) + w); rect(x0, b[1], Math.abs(a[0] - b[0]) + w, w); } };
    const room = (x, y, w, h) => { rect(x, y, w, h); const r = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) }; rooms.push(r); return r; };
    const caves = (fill, steps) => { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) m[y][x] = Math.random() < fill ? '#' : '.'; for (let s = 0; s < steps; s++) { const n = m.map(r => r.slice()); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (get(x + i, y + j) === '#') k++; n[y][x] = k >= 5 ? '#' : '.'; } m = n; } };
    const pools = (c, n, r) => { for (let k = 0; k < n; k++) { const x = 4 + R(W - 8), y = 3 + R(H - 6), rx = 1.5 + Math.random() * r, ry = 1 + Math.random() * r * .6; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 <= 1 && get(i, j) === '.') set(i, j, c); } };
    const spread = n => { for (let k = 0, t = 0; k < n && t < 400; t++) { const x = 2 + R(W - 4), y = 2 + R(H - 4); if (get(x, y) !== '.' || rooms.some(r => Math.abs(r.cx - x) < 4 && Math.abs(r.cy - y) < 3)) continue; rooms.push({ x: x - 1, y: y - 1, w: 3, h: 3, cx: x, cy: y }); k++; } rooms.sort((a, b) => a.cx - b.cx); };
    const traps = n => { for (let k = 0, t = 0; k < n && t < 500; t++) { const x = 1 + R(W - 2), y = 1 + R(H - 2); if (get(x, y) === '.') { set(x, y, '^'); k++; } } };
    const PLAN = {
      1() { for (let t = 0; t < 200 && rooms.length < 9; t++) { const w = 4 + R(7), h = 3 + R(4), x = 1 + R(W - w - 2), y = 1 + R(H - h - 2); if (!rooms.some(r => x <= r.x + r.w + 1 && x + w + 1 >= r.x && y <= r.y + r.h + 1 && y + h + 1 >= r.y)) room(x, y, w, h); } rooms.sort((a, b) => a.cx - b.cx); for (let i = 1; i < rooms.length; i++) hall([rooms[i - 1].cx, rooms[i - 1].cy], [rooms[i].cx, rooms[i].cy]); for (let k = 0; k < 2; k++) { const a = pick(rooms), b = pick(rooms); hall([a.cx, a.cy], [b.cx, b.cy]); } },
      2() {   // a mirrored burial hall: long nave with pillars, chapels up and down
        room(1, 9, 6, 6); rect(6, 10, 28, 4); for (let x = 9; x < 33; x += 4) { set(x, 10, 'P'); set(x, 13, 'P'); } for (let k = 0; k < 4; k++) { const x = 8 + k * 7; room(x, 2, 5, 5); room(x, 17, 5, 5); rect(x + 2, 7, 1, 3, '.'); rect(x + 2, 14, 1, 3, '.'); set(x + 2, 7, '+'); set(x + 2, 16, '+'); } rect(12, 4, 24, 1); room(33, 8, 6, 8); traps(15); },
      3() { caves(.43, 4); pools('~', 7, 5); spread(9); },
      4() {   // cells on both sides of two corridors, a yard in the middle
        rect(1, 6, 38, 2); rect(1, 16, 38, 2); for (let k = 0; k < 6; k++) { const x = 1 + k * 6 + (k > 2 ? 2 : 0); room(x, 1, 5, 4); set(x + 2, 5, '+'); room(x, 19, 5, 4); set(x + 2, 18, '+'); } room(12, 10, 16, 4); set(15, 8, '+'); set(15, 9, '.'); set(24, 8, '+'); set(24, 9, '.'); set(15, 14, '.'); set(15, 15, '+'); set(24, 14, '.'); set(24, 15, '+'); rect(1, 8, 1, 8); rect(38, 8, 1, 8); for (let x = 14; x < 27; x += 4) { set(x, 11, 'P'); set(x + 1, 12, 'P'); } rooms.sort((a, b) => a.cx - b.cx); },
      5() { caves(.41, 4); pools('i', 9, 7); spread(9); },
      6() {   // a maze with some walls knocked out, and three small rooms
        const st = [[1, 1]]; m[1][1] = '.'; while (st.length) { const [x, y] = st[st.length - 1], o = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => x + a > 0 && y + b > 0 && x + a < W - 1 && y + b < H - 1 && m[y + b][x + a] === '#'); if (!o.length) { st.pop(); continue; } const [a, b] = pick(o); m[y + b / 2][x + a / 2] = '.'; m[y + b][x + a] = '.'; st.push([x + a, y + b]); }
        for (let k = 0; k < 46; k++) { const x = 2 + R(W - 5), y = 2 + R(H - 5); if ((x + y) % 2) set(x, y, '.'); } room(1, 1, 3, 3); room(18, 9, 5, 5); room(33, 17, 5, 5); room(32, 2, 5, 3); room(4, 17, 5, 5); traps(6); rooms.sort((a, b) => a.cx - b.cx); },
      7() {   // lava channels crossed by belts and plates
        room(1, 8, 6, 8); room(33, 8, 6, 8); rect(7, 2, 26, 20, '.'); for (let k = 0; k < 4; k++) { const x = 9 + k * 6; rect(x, 2, 3, 20, 'L'); const g = k % 2 ? [3, 13, 20] : [5, 11, 18]; for (const y of g) rect(x, y, 3, 2, y === g[1] ? (k % 2 ? '<' : '>') : '.'); } for (const [x, y] of [[13, 4], [19, 16], [25, 6], [13, 17], [19, 4], [25, 17]]) room(x, y, 2, 3); for (let y = 2; y < 21; y++) if (R(3) === 0) set(13 + 6 * R(3), y, 'P'); rooms.sort((a, b) => a.cx - b.cx); },
      8() {   // two roads between the same two halls
        room(1, 8, 5, 8); room(34, 8, 5, 8); let y = 5; rect(3, 4, 2, 5); for (let x = 3; x < 37; x++) { if (x % 4 === 0) y = Math.max(2, Math.min(6, y + R(3) - 1)); rect(x, y, 1, 2); if (x % 4 === 0) rect(x, 2, 1, 6); } rect(35, 2, 2, 7); for (let x = 6; x < 34; x += 2) { const j = [2, 3, 4, 5, 6, 7].filter(q => get(x, q) === '.'); if (j.length > 1) set(x, pick(j), '^'); }
        rect(3, 15, 2, 4); rect(35, 15, 2, 4); for (let k = 0; k < 4; k++) { room(5 + k * 8, 15, 6, 7); rect(3 + k * 8, 18, 3, 1); set(4 + k * 8, 18, '+'); } rect(34, 18, 3, 1); rect(9, 11, 21, 2); set(6, 11, '#'); rect(9, 13, 1, 3); rect(29, 8, 1, 4); rooms.sort((a, b) => a.cx - b.cx); },
      9() {   // islands joined by bridges and rings
        const at = [[2, 2, 7, 5], [2, 16, 7, 6], [13, 9, 6, 6], [15, 1, 7, 4], [16, 18, 7, 4], [25, 8, 5, 7], [31, 2, 7, 5], [32, 16, 7, 6]]; at.forEach(a => room(...a)); const c = i => [rooms[i].cx, rooms[i].cy]; hall(c(0), c(2)); hall(c(2), c(4)); hall(c(3), c(5)); hall(c(5), c(7)); hall(c(1), c(4));
        const put = (k, a, b) => { set(...a, 'O'); set(...b, 'O'); portals[a] = [b, k]; portals[b] = [a, k]; }; put(0, [3, 3], [21, 2]); put(1, [3, 20], [36, 3]); put(2, [14, 13], [33, 20]); put(3, [32, 5], [21, 20]); rooms.sort((a, b) => a.cx - b.cx); },
      10() { room(1, 9, 5, 6); rect(6, 11, 4, 2); set(9, 11, '+'); set(9, 12, '+'); const r = room(10, 2, 28, 20); for (const [x, y] of [[15, 6], [15, 17], [21, 9], [21, 14], [27, 5], [27, 18], [32, 9], [32, 14]]) rect(x, y, 2, 1, 'P'); rect(18, 3, 4, 2, 'L'); rect(18, 19, 4, 2, 'L'); rect(29, 11, 2, 2, 'L'); r.cx = 34; r.cy = 11; },
    };
    /** with sliding and belts: from every place you can end up in, the stairs must still be reachable */
    const noDeadEnd = (a, b) => {
      const goal = b.cx + ',' + b.cy, back = new Map(), seen = new Set([a.cx + ',' + a.cy]), q = [[a.cx, a.cy]];
      while (q.length) { const [x, y] = q.pop(); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j || '#PL'.includes(get(x + i, y + j))) continue; let X = x + i, Y = y + j, dx = i, dy = j, over = false; for (let k = 0; k < 30; k++) { if (X + ',' + Y === goal) over = true; const c = get(X, Y); let t; if (c === 'i' && (dx || dy)) t = [X + dx, Y + dy]; else if (c === '<' || c === '>') { t = [X + (c === '>' ? 1 : -1), Y]; dx = dy = 0; } if (c === 'O') { [X, Y] = portals[[X, Y]][0]; break; } if (!t || '#P'.includes(get(...t))) break; [X, Y] = t; } const k = X + ',' + Y; if (!back.has(k)) back.set(k, []); back.get(k).push(x + ',' + y); if (!seen.has(k)) { seen.add(k); q.push([X, Y]); } } }
      if (!seen.has(goal)) return false; const ok = new Set([goal]), w = [goal]; while (w.length) for (const p of back.get(w.pop()) || []) if (!ok.has(p)) { ok.add(p); w.push(p); } return [...seen].every(k => ok.has(k));
    };
    for (let tries = 0; ; tries++) {
      m = Array.from({ length: H }, () => Array(W).fill('#')); rooms = []; portals = {}; (PLAN[depth] || PLAN[1 + (depth - 1) % 9])();
      const a = rooms[0], b = rooms[rooms.length - 1]; if (!a || rooms.length < 2) continue; m[a.cy][a.cx] = '.'; m[b.cy][b.cx] = '.';
      // everything important must be reachable on foot without lava
      const seen = new Set([a.cx + ',' + a.cy]), q = [[a.cx, a.cy]]; while (q.length) { const [x, y] = q.shift(), o = portals[[x, y]], next = o ? [o[0]] : []; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) next.push([x + i, y + j]); for (const [i, j] of next) if (!seen.has(i + ',' + j) && !'#PL'.includes(get(i, j))) { seen.add(i + ',' + j); q.push([i, j]); } }
      rooms = rooms.filter(r => seen.has(r.cx + ',' + r.cy)); const okay = seen.has(b.cx + ',' + b.cy) && noDeadEnd(a, b) && rooms.length >= (depth === 10 ? 2 : 5) && Math.abs(b.cx - a.cx) > 18; if (okay || tries > 300) return { map: m, rooms, portals, reach: seen, name: NAMES[(depth - 1) % 10], tip: TIPS[(depth - 1) % 10], tries };
    }
  }
  return { build, NAMES };
};

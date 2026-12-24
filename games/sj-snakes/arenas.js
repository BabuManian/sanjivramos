// Snake Brawl arenas. Every arena is a 64 x 40 field of cells:
// 0 floor, 1 wall, 2 ice (no turning), 3 mud (half speed), 4-7 belts (up, down, left, right), 8/9 gates that open in turn, 20+ portals in pairs
window.SnakeArenas = (() => {
  const W = 64, H = 40, make = draw => {
    const c = new Uint8Array(W * H), portals = {}, set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) c[y * W + x] = v; };
    const rect = (x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, v); };
    const box = (x, y, w, h, v) => { rect(x, y, w, 1, v); rect(x, y + h - 1, w, 1, v); rect(x, y, 1, h, v); rect(x + w - 1, y, 1, h, v); };
    const disc = (x, y, rx, ry, v) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 <= 1) set(i, j, v); };
    const portal = (k, a, b) => { set(...a, 20 + k); set(...b, 20 + k); portals[a[1] * W + a[0]] = b; portals[b[1] * W + b[0]] = a; };
    draw({ set, rect, box, disc, portal }); return { c, portals };
  };
  const LIST = [
    { name: 'Meadow', tip: 'Open field. Leave one side, come back on the other', floor: ['#04140c', '#0a2416'], wall: '#166534', draw() {} },
    { name: 'The Keep', tip: 'Four doors lead to the gold in the middle', floor: ['#0f0d0a', '#1c1814'], wall: '#78716c', gold: [32, 20, 5, 4], draw({ rect, box }) {
      box(0, 0, 64, 40, 1); rect(30, 0, 4, 1, 0); rect(30, 39, 4, 1, 0); box(22, 12, 20, 16, 1); rect(31, 12, 2, 1, 0); rect(31, 27, 2, 1, 0); rect(22, 19, 1, 2, 0); rect(41, 19, 1, 2, 0);
      for (const [x, y] of [[8, 7], [52, 7], [8, 29], [52, 29]]) rect(x, y, 4, 4, 1); } },
    { name: 'Frozen Lake', tip: 'You cannot turn on ice. Line it up first', floor: ['#0a1626', '#10233a'], wall: '#cbd5e1', gold: [32, 20, 12, 8], draw({ disc, rect }) {
      disc(32, 20, 21, 14, 2); disc(32, 20, 3, 2.2, 0); disc(9, 8, 5, 4, 2); disc(55, 32, 5, 4, 2); for (const [x, y] of [[22, 13], [42, 27], [44, 12], [20, 28]]) rect(x, y, 2, 2, 1); rect(0, 18, 4, 4, 1); rect(60, 18, 4, 4, 1); } },
    { name: 'Switchyard', tip: 'Belts turn you around. Ride them, do not fight them', floor: ['#121212', '#1d1d1f'], wall: '#ca8a04', draw({ rect }) {
      const ring = (x, y, w, h, cw) => { rect(x, y, w, 2, cw ? 7 : 6); rect(x, y + h - 2, w, 2, cw ? 6 : 7); rect(x, y, 2, h, cw ? 4 : 5); rect(x + w - 2, y, 2, h, cw ? 5 : 4); if (cw) { rect(x, y, 2, 2, 7); rect(x + w - 2, y + h - 2, 2, 2, 6); } else { rect(x + w - 2, y, 2, 2, 6); rect(x, y + h - 2, 2, 2, 7); } };
      ring(5, 5, 22, 30, true); ring(37, 5, 22, 30, false); rect(13, 13, 6, 14, 1); rect(45, 13, 6, 14, 1); rect(31, 8, 2, 8, 1); rect(31, 24, 2, 8, 1); } },
    { name: 'Portal Rooms', tip: 'Six rooms. Rings of one colour are joined', floor: ['#0c0718', '#160e2b'], wall: '#7c3aed', draw({ box, rect, portal }) {
      box(0, 0, 64, 40, 1); rect(21, 0, 1, 40, 1); rect(42, 0, 1, 40, 1); rect(0, 19, 64, 1, 1); rect(21, 8, 1, 3, 0); rect(42, 29, 1, 3, 0); rect(9, 19, 3, 1, 0); rect(52, 19, 3, 1, 0);
      portal(0, [5, 5], [36, 33]); portal(1, [31, 5], [5, 33]); portal(2, [58, 5], [27, 27]); portal(3, [48, 14], [15, 26]); portal(4, [58, 34], [15, 13]); portal(5, [26, 14], [48, 25]); } },
    { name: 'Mud Delta', tip: 'Mud halves your speed. Bridges are quick, and crowded', floor: ['#0d1508', '#16210e'], wall: '#365314', gold: [32, 20, 4, 16], draw({ set, rect }) {
      for (let y = 0; y < 40; y++) { const a = Math.round(18 + Math.sin(y * .22) * 6), b = Math.round(45 + Math.cos(y * .19) * 7); for (let k = -3; k <= 3; k++) { set(a + k, y, 3); set(b + k, y, 3); } } for (const y of [6, 20, 33]) rect(8, y, 48, 2, 0);
      for (const [x, y] of [[31, 11], [31, 26], [4, 14], [58, 14], [4, 27], [58, 27]]) rect(x, y, 3, 3, 1); } },
    { name: 'Gatehouse', tip: 'Red and blue gates take turns. Do not be under one', floor: ['#10080a', '#1e1013'], wall: '#9f1239', gold: [32, 20, 4, 3], draw({ rect, box }) {
      box(3, 3, 58, 34, 1); box(12, 8, 40, 24, 1); box(22, 14, 20, 12, 1);
      for (const [x, y, w, h, v] of [[14, 3, 5, 1, 8], [45, 36, 5, 1, 8], [3, 18, 1, 5, 9], [60, 18, 1, 5, 9], [30, 8, 5, 1, 9], [30, 31, 5, 1, 9], [12, 11, 1, 5, 8], [51, 24, 1, 5, 8], [22, 18, 1, 4, 9], [41, 18, 1, 4, 8], [30, 14, 4, 1, 8], [30, 25, 4, 1, 9]]) rect(x, y, w, h, v); } },
    { name: 'Shrinking Isle', tip: 'The sea is rising. The island gets smaller', floor: ['#04121c', '#0a2233'], wall: '#0e7490', shrink: true, draw({ rect, disc }) { disc(16, 10, 5, 3, 3); disc(48, 30, 5, 3, 3); disc(48, 10, 5, 3, 2); disc(16, 30, 5, 3, 2); for (const [x, y] of [[26, 15], [36, 15], [26, 24], [36, 24]]) rect(x, y, 2, 2, 1); rect(31, 7, 2, 4, 1); rect(31, 29, 2, 4, 1); } },
  ].map(a => Object.assign(a, make(a.draw)));
  /** which gate colour is shut at a time t (seconds): 8 or 9, and whether the change is close */
  const gate = t => ({ shut: Math.floor(t / 7) % 2 ? 9 : 8, soon: t % 7 > 5.3 });
  /** how far the sea has come in, in cells */
  const sea = (a, gone, total) => a.shrink ? Math.min(12, Math.floor(gone / total * 15)) : 0;
  function cell(a, x, y, gone, total) { const k = sea(a, gone, total); if (k && (x < k * 1.5 || x >= W - k * 1.5 || y < k || y >= H - k)) return 1; const v = a.c[y * W + x]; if (v === 8 || v === 9) return v === gate(gone).shut ? 1 : 0; return v; }
  return { LIST, W, H, cell, gate, sea };
})();

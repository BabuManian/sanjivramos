/* Pixel Quest, levels 13 to 22. Drawn with a small brush instead of text so they can be tall, layered and long.
   Tiles: # ground  = one-way  ^ spikes  o coin  B spring  X crumbling  I ice  > < belts  K key  D door (needs the key)  C checkpoint
   Things: E walker  J hopper (jumps at you)  G ghost (drifts after you)  T turret  M platform side to side  V platform up and down
           S saw on a track  Z laser (on and off, down to the next floor)  Q the boss  P start  F flag */
(() => {
  const make = (name, sky, w, h, draw, extra = {}) => {
    const m = Array.from({ length: h }, () => Array(w).fill(' ')), set = (c, r, t) => { if (r >= 0 && r < h && c >= 0 && c < w) m[r][c] = t; };
    const p = { box: (c, r, a, b, t = '#') => { for (let y = r; y < r + b; y++) for (let x = c; x < c + a; x++) set(x, y, t); }, row: (c, r, str) => [...str].forEach((t, i) => t !== '.' && set(c + i, r, t)), put: set };
    draw(p, h); return Object.assign({ name, sky, map: m.map(r => r.join('').replace(/ +$/, '')) }, extra);
  };
  window.QuestLevels = [
    // a frozen lake in three floors: over the ice, or through the cave below for the coins
    make('Frozen Lake', ['#7dd3fc', '#f0f9ff'], 96, 15, p => {
      p.box(0, 12, 14, 3); p.row(2, 11, 'P'); p.box(14, 12, 18, 3, 'I'); p.put(24, 11, 'E'); p.box(35, 12, 9, 3, 'I'); p.put(40, 11, '^'); p.box(47, 11, 7, 4, 'I'); p.row(48, 8, 'o o o');
      p.box(57, 9, 6, 1, 'I'); p.box(66, 7, 6, 1, 'I'); p.put(69, 6, 'E'); p.row(67, 4, 'o o'); p.box(56, 13, 20, 2); p.row(60, 12, '^^..o.o..^^'); p.put(74, 12, 'B'); p.box(76, 9, 8, 6, 'I'); p.put(80, 8, 'J'); p.box(87, 11, 9, 4); p.put(92, 10, 'F'); }),
    // belts drag you towards the spikes; saws slide between them
    make('Conveyor Mill', ['#94a3b8', '#e2e8f0'], 104, 15, p => {
      p.box(0, 12, 10, 3); p.put(2, 11, 'P'); p.box(10, 12, 12, 1, '<'); p.box(10, 13, 12, 2); p.put(16, 11, 'S'); p.box(22, 12, 4, 3); p.put(23, 11, 'o'); p.box(29, 11, 12, 1, '>'); p.box(29, 12, 12, 3); p.row(41, 14, '^^^^^'); p.box(46, 10, 5, 5); p.put(48, 9, 'C');
      p.box(54, 8, 9, 1, '<'); p.row(55, 5, 'o..o..o'); p.put(58, 7, 'S'); p.box(66, 6, 5, 1); p.box(74, 9, 10, 1, '>'); p.put(79, 8, 'E'); p.box(74, 13, 14, 2); p.row(76, 12, '^^^^^^^^'); p.box(88, 11, 4, 4, '<'); p.box(92, 11, 12, 4); p.put(96, 10, 'J'); p.put(101, 10, 'F'); }),
    // straight up: a tower with lifts, one-way floors and a rising zigzag
    make('The Shaft', ['#1e1b4b', '#7c3aed'], 30, 48, (p, h) => {
      p.box(0, 0, 1, h); p.box(29, 0, 1, h); p.box(0, h - 3, 30, 3); p.put(3, h - 4, 'P'); p.box(12, h - 6, 6, 1, '='); p.box(20, h - 9, 8, 1, '='); p.put(24, h - 10, 'E'); p.put(16, h - 13, 'M'); p.box(3, h - 16, 7, 1); p.put(6, h - 17, 'C'); p.row(4, h - 20, 'o.o.o');
      p.put(13, h - 18, 'V'); p.box(18, h - 23, 10, 1); p.put(23, h - 24, '^'); p.put(27, h - 24, 'B'); p.box(17, h - 30, 7, 1, '='); p.put(12, h - 32, 'M'); p.box(2, h - 34, 6, 1); p.put(4, h - 35, 'T'); p.box(10, h - 37, 5, 1, 'X'); p.box(18, h - 39, 9, 1); p.put(22, h - 40, 'C'); p.put(14, h - 41, 'V'); p.box(4, h - 44, 8, 1); p.put(6, h - 45, 'F'); }),
    // find the key on the upper road, come back to the door below
    make('Locked Garden', ['#86efac', '#fefce8'], 92, 22, (p, h) => {
      p.box(0, 18, 20, 4); p.put(2, 17, 'P'); p.put(12, 17, 'E'); p.box(23, 18, 14, 4); p.put(30, 17, 'J'); p.box(24, 14, 4, 1, '='); p.box(30, 11, 5, 1, '='); p.box(38, 8, 8, 1); p.put(42, 7, 'T'); p.box(49, 6, 5, 1, 'X'); p.box(57, 5, 7, 1); p.put(61, 4, 'K'); p.row(58, 2, 'o.o.o');
      p.box(40, 18, 30, 4); p.put(46, 17, 'S'); p.put(56, 17, 'E'); p.put(50, 17, 'C'); p.box(68, 10, 2, 5); p.box(68, 0, 2, 10); p.box(68, 15, 1, 3, 'D'); p.box(69, 15, 1, 3, 'D'); p.box(70, 18, 6, 4); p.put(78, 17, 'M'); p.box(84, 16, 8, 6); p.put(89, 15, 'F'); }),
    // lasers in a museum at night; low roofs, so the timing is all you have
    make('Laser Vault', ['#0f172a', '#334155'], 100, 15, p => {
      p.box(0, 12, 100, 3); p.box(8, 0, 72, 5); p.put(2, 11, 'P'); for (const c of [14, 20, 23]) p.put(c, 5, 'Z'); p.box(27, 9, 4, 3); p.put(33, 5, 'Z'); p.row(35, 11, '^^'); p.box(39, 10, 6, 2, '>'); p.put(47, 5, 'Z'); p.put(49, 5, 'Z'); p.put(52, 11, 'C'); p.row(27, 7, 'o.o');
      p.put(57, 11, 'S'); p.put(62, 5, 'Z'); p.box(65, 9, 3, 3); p.put(66, 8, 'T'); p.put(72, 5, 'Z'); p.put(75, 5, 'Z'); p.put(78, 5, 'Z'); p.box(82, 12, 6, 3, ' '); p.row(82, 14, '^^^^^^'); p.put(84, 10, 'M'); p.put(94, 11, 'J'); p.put(98, 11, 'F'); }),
    // two routes: over the roofs on moving decks (short, coins, deadly) or down through the cellars
    make('High Road, Low Road', ['#fdba74', '#7c2d12'], 118, 26, p => {
      p.box(0, 16, 14, 10); p.put(2, 15, 'P'); p.box(14, 13, 4, 13); p.put(16, 12, 'B'); p.put(24, 6, 'M'); p.row(23, 3, 'o.o.o'); p.box(31, 7, 4, 1); p.put(41, 7, 'M'); p.put(49, 5, 'M'); p.row(40, 4, 'o.o..o.o'); p.box(56, 6, 5, 1, 'X'); p.put(58, 3, 'G'); p.box(64, 7, 6, 1); p.put(67, 6, 'T'); p.put(76, 7, 'V'); p.box(82, 6, 10, 1);
      p.box(18, 23, 70, 3); p.box(18, 17, 9, 1, '='); p.box(29, 19, 6, 1, '='); p.put(33, 22, 'E'); p.row(38, 22, '^^^'); p.box(44, 20, 5, 3); p.put(46, 19, 'C'); p.put(54, 22, 'J'); p.box(60, 20, 8, 1, '<'); p.put(63, 22, 'S'); p.put(72, 22, 'E'); p.box(78, 20, 4, 3); p.box(84, 17, 4, 6); p.box(80, 14, 3, 1, '='); p.box(84, 11, 5, 1, '='); p.box(92, 9, 26, 17); p.put(98, 8, 'E'); p.put(104, 8, 'J'); p.put(114, 8, 'F'); }),
    // it falls apart as you run: no way back
    make('Falling City', ['#fb7185', '#1e1b4b'], 120, 16, p => {
      p.box(0, 12, 8, 4); p.put(2, 11, 'P'); p.box(8, 12, 12, 1, 'X'); p.box(22, 11, 8, 1, 'X'); p.put(26, 7, 'G'); p.box(32, 9, 5, 1, 'X'); p.box(40, 7, 4, 1, 'X'); p.row(40, 4, 'o.oo'); p.box(47, 10, 9, 1, 'X'); p.box(58, 12, 5, 4); p.put(60, 11, 'C'); p.box(66, 10, 3, 1, 'X'); p.box(72, 8, 3, 1, 'X'); p.put(77, 7, 'V'); p.box(83, 5, 8, 1, 'X'); p.put(86, 2, 'G'); p.row(84, 3, 'o.o.o'); p.box(94, 8, 4, 1, 'X'); p.put(100, 9, 'M'); p.box(106, 11, 14, 5); p.put(110, 10, 'J'); p.put(117, 10, 'F'); }),
    // ice, belts and saws at once, going down
    make('Ice Works', ['#0e7490', '#cffafe'], 88, 34, p => {
      p.box(0, 6, 10, 2); p.put(2, 5, 'P'); p.box(10, 6, 14, 2, 'I'); p.put(17, 5, 'S'); p.box(27, 9, 9, 1, '>'); p.box(40, 12, 10, 1, 'I'); p.put(45, 11, 'E'); p.box(54, 15, 12, 1, '<'); p.put(60, 14, 'S'); p.box(70, 18, 14, 1, 'I'); p.put(76, 17, 'C'); p.box(84, 8, 2, 11); p.put(81, 17, '^');
      p.box(56, 22, 10, 1, '<'); p.put(61, 21, 'J'); p.row(58, 19, 'o.o.o'); p.box(42, 25, 10, 1, 'I'); p.put(46, 24, '^'); p.box(28, 28, 10, 1, '<'); p.put(33, 27, 'S'); p.box(4, 31, 20, 3); p.put(18, 30, 'E'); p.put(12, 30, 'T'); p.put(6, 30, 'F'); }),
    // every trick, long, with two checkpoints
    make('Clockwork Heart', ['#312e81', '#f59e0b'], 150, 20, p => {
      p.box(0, 16, 9, 4); p.put(2, 15, 'P'); p.box(9, 16, 10, 4, '<'); p.put(14, 15, 'S'); p.put(24, 14, 'M'); p.put(32, 12, 'V'); p.box(37, 9, 8, 1); p.box(37, 0, 8, 4); p.put(40, 4, 'Z'); p.put(42, 4, 'Z'); p.box(48, 11, 5, 1, 'X'); p.box(56, 13, 8, 7); p.put(60, 12, 'C'); p.box(67, 12, 7, 1, 'I'); p.put(70, 9, 'G'); p.put(79, 11, 'M'); p.box(86, 10, 6, 1); p.put(89, 9, 'T');
      p.row(87, 6, 'o.o.o'); p.box(95, 13, 10, 7); p.row(98, 12, '^^^^'); p.box(107, 11, 7, 1, '>'); p.put(110, 10, 'S'); p.box(117, 13, 7, 7); p.put(120, 12, 'C'); p.put(128, 11, 'V'); p.box(133, 8, 6, 1, 'X'); p.put(136, 5, 'G'); p.box(140, 13, 10, 7); p.put(143, 12, 'J'); p.put(147, 12, 'F'); }),
    // the boss: three phases, one stomp each phase breaks a crown spike
    make('King Blob', ['#450a0a', '#fb7185'], 34, 15, p => {
      p.box(0, 12, 34, 3); p.box(0, 0, 1, 12); p.box(33, 0, 1, 12); p.put(3, 11, 'P'); p.box(5, 8, 5, 1, '='); p.box(24, 8, 5, 1, '='); p.box(14, 5, 6, 1, '='); p.put(24, 11, 'Q'); p.row(15, 4, 'o.oo'); }, { boss: true }),
  ];
})();

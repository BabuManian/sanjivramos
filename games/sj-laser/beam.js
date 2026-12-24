/* How light moves in Laser Lab. Shared by the game and the level maker.
   # block  / \ mirror  ( ) splitter leaning / or \ (half goes through, half bounces)  l j mirror locked as / or \
   1 2 portal pairs  r b filter: paints the light red or blue  T target, any light  R B target, red or blue light only  X crystal: keep light off it */
(window => {
  const LEAN = { '/': 0, '(': 0, l: 0, '\\': 1, ')': 1, j: 1 }, bend = (k, dx, dy) => k ? [dy, dx] : [-dy, -dx];
  window.traceLight = (g, emitters) => {
    const h = g.length, w = g[0].length, seen = new Set(), hit = new Map(), segs = [], q = emitters.map(e => [...e]); let bad = false;
    while (q.length && segs.length < 900) {
      let [x, y, dx, dy, c] = q.pop(), sx = x, sy = y; const end = (a, b) => segs.push([sx, sy, a, b, c]);
      for (;;) {
        x += dx; y += dy;
        if (x < 0 || y < 0 || x >= w || y >= h) { end(x, y); break; }
        const k = ((y * w + x) * 3 + c) * 9 + (dx + 1) * 3 + dy + 1; if (seen.has(k)) { end(x, y); break; } seen.add(k);
        const t = g[y][x]; if (t === '.') { hit.set(y * w + x, (hit.get(y * w + x) || 0) | 1 << c); continue; }
        if (t === '#') { end(x - dx * .5, y - dy * .5); break; }
        hit.set(y * w + x, (hit.get(y * w + x) || 0) | 1 << c);
        if (t === 'X') bad = true;
        if (t in LEAN) { end(x, y); if (t === '(' || t === ')') q.push([x, y, dx, dy, c]); [dx, dy] = bend(LEAN[t], dx, dy); sx = x; sy = y; }
        else if (t === 'r' || t === 'b') { end(x, y); c = t === 'r' ? 1 : 2; sx = x; sy = y; }
        else if (t === '1' || t === '2') { end(x, y); let f = 0; for (let j = 0; j < h && !f; j++) for (let i = 0; i < w; i++) if (g[j][i] === t && (i !== x || j !== y)) { x = i; y = j; f = 1; break; } sx = x; sy = y; }
      }
    }
    let need = 0, lit = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = g[y][x]; if (t === 'T' || t === 'R' || t === 'B') { need++; const m = hit.get(y * w + x) || 0; if (t === 'T' ? m : m & (t === 'R' ? 2 : 4)) lit++; } }
    return { segs, hit, need, lit, bad, done: lit === need && !bad };
  };
})(globalThis);

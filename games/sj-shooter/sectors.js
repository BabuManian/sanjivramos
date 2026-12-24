// The eight sectors of the space shooter. Each one has its own terrain, its own order of attacks and its own boss.
// env gives access to the running game: W, H, g, P(), bullets(), ebullets(), enemies(), pickups(), boss(), hurt(), ebullet(), boom(), shake(), sfx(), diff()
window.NovaSectors = env => {
  const { W, H, g } = env, R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const LIST = [
    { name: 'Open Space', tip: 'Learn their formations', sky: ['#030412', '#0b1030'], waves: ['darts', 'snake', 'swarm', 'spinners', 'pincer', 'tanks', 'darts', 'snipers'] },
    { name: 'Asteroid Belt', tip: 'Rocks stop shots, yours and theirs', sky: ['#0d0a08', '#241a12'], terrain: 'rocks', waves: ['swarm', 'darts', 'snipers', 'snake', 'tanks', 'pincer', 'spinners', 'divers', 'swarm'] },
    { name: 'Crystal Canyon', tip: 'Do not touch the walls', sky: ['#04121a', '#0a2a38'], terrain: 'canyon', waves: ['darts', 'divers', 'swarm', 'spinners', 'divers', 'snipers', 'swarm', 'tanks', 'darts', 'divers'] },
    { name: 'Laser Station', tip: 'Find the gap in every gate', sky: ['#0c0612', '#26102e'], terrain: 'gates', waves: ['snipers', 'lancers', 'darts', 'shields', 'swarm', 'lancers', 'pincer', 'tanks', 'shields', 'divers', 'lancers'] },
    { name: 'Storm Nebula', tip: 'Leave the column when it glows', sky: ['#0a0718', '#2b1650'], terrain: 'storm', waves: ['snake', 'lancers', 'swarm', 'spinners', 'pincer', 'shields', 'divers', 'snipers', 'snake', 'lancers', 'swarm', 'tanks'] },
    { name: 'The Fork', tip: 'Left: mines and loot. Right: safe and empty', sky: ['#0a1208', '#1a2d14'], terrain: 'fork', waves: ['divers', 'swarm', 'shields', 'darts', 'lancers', 'tanks', 'swarm', 'pincer', 'divers', 'snipers', 'shields', 'swarm', 'lancers'] },
    { name: 'Dark Tunnel', tip: 'Guns on the walls, and no light', sky: ['#020203', '#07070c'], terrain: 'tunnel', waves: ['swarm', 'divers', 'darts', 'shields', 'swarm', 'divers', 'lancers', 'spinners', 'swarm', 'divers', 'shields', 'darts', 'divers', 'swarm'] },
    { name: 'Fortress Core', tip: 'Presses, gates and everything you have met', sky: ['#160406', '#3a0b10'], terrain: 'core', waves: ['pincer', 'lancers', 'shields', 'divers', 'tanks', 'snipers', 'swarm', 'lancers', 'spinners', 'shields', 'pincer', 'divers', 'snake', 'lancers', 'tanks'] },
  ];
  const BOSSES = [['Dreadnought', '#ef4444'], ['Hive Queen', '#eab308'], ['Prism Core', '#22d3ee'], ['The Warden', '#a855f7'], ['Storm Eye', '#818cf8'], ['Mine Layer', '#84cc16'], ['The Hydra', '#f97316'], ['Nova Heart', '#f43f5e']];
  let S = LIST[0], t = 0, scroll = 0, rocks = [], gates = [], bolts = [], mines = [], walls = [], press = [], next = 0, turretAt = 0, open = 0, beams = [], wind = 0, hard = 1;

  function begin(sector) { S = LIST[(sector - 1) % 8]; hard = 1 + Math.floor((sector - 1) / 8) * 0.35; t = scroll = 0; rocks = []; gates = []; bolts = []; mines = []; walls = []; press = []; beams = []; next = 2.5; turretAt = 4; open = 1; wind = 0; }
  // half width and centre of the passage at screen height y
  const passage = y => { const s = scroll - y, dark = S.terrain === 'tunnel', half = (dark ? 128 : 150) - Math.sin(s * 0.0031) * 22 + open * 130; return { c: W / 2 + (Math.sin(s * 0.0042) * 62 + Math.sin(s * 0.0097 + 1) * 24) * (1 - open * 0.8), half: Math.min(half, W / 2 + 40) }; };
  const hasWalls = () => S.terrain === 'canyon' || S.terrain === 'tunnel';
  const rock = (x, y, r, vx, vy) => rocks.push({ x, y, r, vx, vy, hp: Math.ceil(r / 3.2), a: R() * 7, va: (R() - .5) * 2, sh: Array.from({ length: 9 }, () => .78 + R() * .3), fl: 0 });
  const mine = (x, y) => mines.push({ x, y, r: 11, t: R() * 5, hp: 3, vy: 85 });
  function blast(m) { env.boom(m.x, m.y, '#a3e635', 18); env.sfx('boom'); for (let i = 0; i < 8; i++) env.ebullet(m.x, m.y, i * Math.PI / 4 + m.t, 150, '#bef264', 4); }

  function update(dt) {
    const P = env.P(), boss = env.boss(), calm = boss ? 1.9 : 1, tr = S.terrain; t += dt; next -= dt; scroll += (hasWalls() ? 150 : 100) * hard * dt;
    // the passage opens up for the boss fight and for the first seconds of the sector
    const want = boss || t < 2 ? 1 : 0; open += clamp(want - open, -dt * 0.4, dt * 0.8);
    if (hasWalls()) {
      const w = passage(P.y); if (P.x < w.c - w.half + 11) { P.x = w.c - w.half + 11; env.hurt(); } if (P.x > w.c + w.half - 11) { P.x = w.c + w.half - 11; env.hurt(); }
      for (const list of [env.bullets(), env.ebullets()]) for (let i = list.length - 1; i >= 0; i--) { const b = list[i], q = passage(b.y); if (b.x < q.c - q.half || b.x > q.c + q.half) list.splice(i, 1); }
      if (tr === 'tunnel' && !boss && (turretAt -= dt) <= 0) { turretAt = 2.6 / hard; const side = R() < .5 ? -1 : 1; env.spawn('turret', 0, -30, { side }); }
    }
    if (tr === 'rocks' && next <= 0) { next = (0.75 + R() * 0.7) * calm / hard; const big = R() < .4; rock(20 + R() * (W - 40), -50, big ? 34 : 15 + R() * 10, (R() - .5) * 70, 80 + R() * 90); }
    if ((tr === 'gates' || tr === 'core') && next <= 0) { next = (tr === 'core' ? 5.2 : 3.6) * calm / hard; const n = 1 + (t > 14 && R() < .4 ? 1 : 0), gap = 118 - Math.min(26, t * 0.5); gates.push({ y: -10, gap, x: 60 + R() * (W - 120), blink: t > 10 && R() < .4, slide: t > 20 && R() < .5 ? (R() < .5 ? -1 : 1) * 55 : 0, two: n === 2 }); }
    if (tr === 'storm') { wind = Math.sin(t * 0.5) * 75; P.x = clamp(P.x + wind * dt, 12, W - 12); if (next <= 0) { next = 1.7 * calm / hard; const n = t > 18 ? 2 : 1; for (let i = 0; i < n; i++) bolts.push({ x: i ? 30 + R() * (W - 60) : clamp(P.x + (R() - .5) * 90, 30, W - 30), t: 0 }); } }
    if (tr === 'fork') {
      if (!boss && t > 3 && !walls.length) walls.push({ y: -H * 0.9, h: H * 0.9 });
      for (const w of walls) { w.y += 95 * dt; const on = P.y > w.y - 8 && P.y < w.y + w.h + 8; if (on && Math.abs(P.x - W / 2) < 22) { P.x = W / 2 + (P.x < W / 2 ? -22 : 22); }
        for (const list of [env.bullets(), env.ebullets()]) for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; if (Math.abs(b.x - W / 2) < 13 && b.y > w.y && b.y < w.y + w.h) list.splice(i, 1); } }
      if (walls.length && walls[0].y > H) { walls = []; t = 0.5; }
      if (next <= 0) { next = 0.62 * calm / hard; mine(24 + R() * (W / 2 - 60), -20); if (R() < .16) env.pickups().push({ x: 30 + R() * (W / 2 - 70), y: -20, k: R() < .5 ? 'P' : R() < .6 ? 'B' : '★' }); else if (R() < .5) env.pickups().push({ x: 30 + R() * (W / 2 - 70), y: -20, k: '★' }); }
    }
    if (tr === 'core') { if (!press.length && t > 6 && !boss) press.push({ y: -60, h: 74, t: 0, side: R() < .5 ? -1 : 1 }); for (const p of press) { p.y += 80 * dt; p.t += dt; p.w = (0.5 - 0.5 * Math.cos(p.t * 1.7)) * (W - 95) ; const x0 = p.side < 0 ? 0 : W - p.w; if (P.y > p.y - 10 && P.y < p.y + p.h + 10 && P.x > x0 - 10 && P.x < x0 + p.w + 10) { P.x = clamp(p.side < 0 ? p.w + 12 : W - p.w - 12, 12, W - 12); env.hurt(); } for (const list of [env.bullets(), env.ebullets()]) for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; if (b.y > p.y && b.y < p.y + p.h && b.x > x0 && b.x < x0 + p.w) list.splice(i, 1); } } press = press.filter(p => p.y < H + 20); }

    for (const r of rocks) {
      r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.va * dt; r.fl = Math.max(0, r.fl - dt); if (r.x < r.r || r.x > W - r.r) r.vx = -r.vx * Math.sign((r.x < r.r ? -1 : 1) * r.vx || 1);
      const bs = env.bullets(), es = env.ebullets(); for (let i = bs.length - 1; i >= 0; i--) if (Math.hypot(bs[i].x - r.x, bs[i].y - r.y) < r.r + 2) { r.hp -= bs[i].dmg; r.fl = .06; bs.splice(i, 1); }
      for (let i = es.length - 1; i >= 0; i--) if (Math.hypot(es[i].x - r.x, es[i].y - r.y) < r.r) es.splice(i, 1);
      if (Math.hypot(P.x - r.x, P.y - r.y) < r.r + 7) { env.hurt(); r.hp = 0; }
      if (r.hp <= 0) { r.gone = 1; env.boom(r.x, r.y, '#a8a29e', r.r | 0); env.score(30); env.sfx('pop'); }
    }
    for (const r of rocks.filter(r => r.gone && r.r > 24)) for (let i = 0; i < 3; i++) rock(r.x + (i - 1) * 14, r.y, 12, (i - 1) * 95 + r.vx, r.vy * (.8 + R() * .5));
    rocks = rocks.filter(r => !r.gone && r.y < H + 60);
    for (const q of gates) { q.y += 105 * hard * dt; q.t = (q.t || 0) + dt; q.x += q.slide * dt; if (q.x < 60 || q.x > W - 60) q.slide = -q.slide; q.on = !q.blink || q.t % 1.9 < 1.25; if (q.on && Math.abs(P.y - q.y) < 11 && Math.abs(P.x - q.x) > q.gap / 2 - 6 && !(q.two && Math.abs(P.x - (W - q.x)) < q.gap / 2 - 6)) env.hurt(); }
    gates = gates.filter(q => q.y < H + 20);
    for (const b of bolts) { b.t += dt; if (b.t > 0.95 && !b.hit) { b.hit = 1; env.shake(.25); env.sfx('hit'); } if (b.t > .95 && b.t < 1.25 && Math.abs(P.x - b.x) < 27) env.hurt(); }
    bolts = bolts.filter(b => b.t < 1.35);
    for (const m of mines) {
      m.t += dt; m.y += m.vy * dt; const d = Math.hypot(P.x - m.x, P.y - m.y); m.near = d < 130; if (m.near) { m.x += (P.x - m.x) / d * 62 * dt; m.y += (P.y - m.y) / d * 62 * dt; }
      if (S.terrain === 'fork' && walls.length && Math.abs(m.x - W / 2) < 26 && m.y > walls[0].y) m.x = W / 2 + (m.x < W / 2 ? -26 : 26);
      const bs = env.bullets(); for (let i = bs.length - 1; i >= 0; i--) if (Math.hypot(bs[i].x - m.x, bs[i].y - m.y) < m.r + 4) { m.hp -= bs[i].dmg; bs.splice(i, 1); }
      if (d < m.r + 8) { env.hurt(); m.hp = 0; } if (m.hp <= 0) { m.gone = 1; env.score(40); if (d > 60) blast(m); else env.boom(m.x, m.y, '#a3e635', 18); }
    }
    mines = mines.filter(m => !m.gone && m.y < H + 30);
    for (const b of beams) { b.t += dt; if (b.src && b.src.hp <= 0) b.t = 99; if (b.src) b.x = b.lock ?? b.src.x; if (b.t > b.warn && b.lock === undefined) b.lock = b.x; if (b.t > b.warn && b.t < b.warn + b.dur && Math.abs(P.x - b.x) < b.w / 2 + 5 && P.y > b.y) env.hurt(); }
    beams = beams.filter(b => b.t < b.warn + b.dur);
  }
  /** a telegraphed beam straight down from x, y */
  const beam = (x, y, src, warn = 0.9, dur = 0.45, w = 22) => beams.push({ x, y, src, warn, dur, w, t: 0 });

  function under() {   // drawn behind ships
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, S.sky[1]); gr.addColorStop(1, S.sky[0]); g.fillStyle = gr; g.globalAlpha = .85; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1;
    for (const w of walls) { g.fillStyle = '#365314'; g.fillRect(W / 2 - 13, w.y, 26, w.h); g.fillStyle = '#4d7c0f'; g.fillRect(W / 2 - 13, w.y, 5, w.h); g.fillStyle = '#1a2e05'; for (let y = 0; y < w.h; y += 40) g.fillRect(W / 2 - 13, w.y + y, 26, 3); g.fillStyle = '#facc15'; g.beginPath(); g.moveTo(W / 2 - 13, w.y + w.h); g.lineTo(W / 2 + 13, w.y + w.h); g.lineTo(W / 2, w.y + w.h + 22); g.fill(); }
    for (const p of press) { const x0 = p.side < 0 ? 0 : W - p.w; g.fillStyle = '#7f1d1d'; g.fillRect(x0, p.y, p.w, p.h); g.fillStyle = '#b91c1c'; g.fillRect(x0, p.y, p.w, 8); g.fillStyle = '#facc15'; const e = p.side < 0 ? p.w - 12 : W - p.w; for (let y = 0; y < p.h; y += 16) g.fillRect(e, p.y + y, 12, 8); }
    for (const r of rocks) { g.save(); g.translate(r.x, r.y); g.rotate(r.a); g.fillStyle = r.fl ? '#fff' : '#57534e'; g.beginPath(); r.sh.forEach((k, i) => g.lineTo(Math.cos(i / 9 * 6.283) * r.r * k, Math.sin(i / 9 * 6.283) * r.r * k)); g.closePath(); g.fill(); g.fillStyle = 'rgba(214,211,209,.35)'; g.beginPath(); g.arc(-r.r * .3, -r.r * .3, r.r * .35, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(r.r * .3, r.r * .2, r.r * .22, 0, 7); g.fill(); g.restore(); }
    for (const m of mines) { g.save(); g.translate(m.x, m.y); g.rotate(m.t); g.fillStyle = '#3f6212'; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-2, -16, 4, 8); } g.beginPath(); g.arc(0, 0, m.r, 0, 7); g.fill(); g.fillStyle = m.near && m.t * 8 % 2 < 1 ? '#fff' : '#ef4444'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); g.restore(); }
    for (const q of gates) { const col = q.blink ? '250,204,21' : '244,63,94', segs = q.two ? [[0, Math.min(q.x, W - q.x) - q.gap / 2], [Math.min(q.x, W - q.x) + q.gap / 2, Math.max(q.x, W - q.x) - q.gap / 2], [Math.max(q.x, W - q.x) + q.gap / 2, W]] : [[0, q.x - q.gap / 2], [q.x + q.gap / 2, W]]; for (const [a, b] of segs) if (b > a) { g.fillStyle = `rgba(${col},${q.on ? .25 : .06})`; g.fillRect(a, q.y - 9, b - a, 18); if (q.on) { g.fillStyle = `rgb(${col})`; g.fillRect(a, q.y - 3, b - a, 6); g.fillStyle = '#fff'; g.fillRect(a, q.y - 1, b - a, 2); } g.fillStyle = '#94a3b8'; g.fillRect(a > 0 ? a : b - 8, q.y - 11, 8, 22); if (a > 0 && b < W) g.fillRect(b - 8, q.y - 11, 8, 22); } }
    if (hasWalls()) { const dark = S.terrain === 'tunnel'; for (const side of [-1, 1]) { g.beginPath(); g.moveTo(side < 0 ? -20 : W + 20, -20); for (let y = -20; y <= H + 20; y += 16) { const q = passage(y); g.lineTo(q.c + side * (q.half + (Math.sin((scroll - y) * .11) + 1) * 4), y); } g.lineTo(side < 0 ? -20 : W + 20, H + 20); g.closePath(); g.fillStyle = dark ? '#1c1917' : '#155e75'; g.fill(); g.strokeStyle = dark ? '#57534e' : '#67e8f9'; g.lineWidth = 3; g.stroke();
      if (!dark) for (let k = Math.floor(scroll / 90) - 9; k <= Math.floor(scroll / 90) + 1; k++) { const y = scroll - k * 90, q = passage(y), x = q.c + side * (q.half + 2); g.fillStyle = 'rgba(165,243,252,.55)'; g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x - side * 9, y); g.lineTo(x, y + 13); g.lineTo(x + side * 26, y); g.fill(); } } }
  }
  function over() {   // drawn on top of ships
    for (const b of beams) { const hot = b.t > b.warn; g.fillStyle = hot ? 'rgba(248,113,113,.35)' : 'rgba(248,113,113,.12)'; g.fillRect(b.x - b.w / 2, b.y, b.w, H); g.fillStyle = hot ? '#fff' : `rgba(248,113,113,${.3 + .5 * (b.t * 9 % 2 < 1)})`; const w = hot ? b.w * .4 : 2; g.fillRect(b.x - w / 2, b.y, w, H); }
    for (const b of bolts) { if (b.t < .95) { g.fillStyle = `rgba(196,181,253,${.08 + b.t * .22})`; g.fillRect(b.x - 27, 0, 54, H); } else { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); for (let y = 0; y <= H; y += 30) g.lineTo(b.x + (R() - .5) * 34, y); g.stroke(); g.fillStyle = 'rgba(167,139,250,.35)'; g.fillRect(b.x - 27, 0, 54, H); } }
    if (S.terrain === 'storm') { for (let i = 0; i < 6; i++) { const x = (i * 173 + t * (16 + i * 5) + wind) % (W + 260) - 130, y = (i * 237 + t * (34 + i * 7)) % (H + 260) - 130, c = g.createRadialGradient(x, y, 10, x, y, 120); c.addColorStop(0, 'rgba(109,40,217,.34)'); c.addColorStop(1, 'rgba(109,40,217,0)'); g.fillStyle = c; g.fillRect(x - 120, y - 120, 240, 240); } g.strokeStyle = 'rgba(221,214,254,.25)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 16; i++) { const y = (i * 97 + t * 420) % H, x = (i * 151 + t * wind * 3) % W; g.moveTo(x, y); g.lineTo(x + wind * .2, y + 26); } g.stroke(); }
    if (S.terrain === 'tunnel') { const P = env.P(), k = 1 - open * .75, c = g.createRadialGradient(P.x, P.y - 110, 40, P.x, P.y - 130, 330); c.addColorStop(0, 'rgba(0,0,0,0)'); c.addColorStop(.55, `rgba(0,0,0,${.35 * k})`); c.addColorStop(1, `rgba(0,0,0,${.88 * k})`); g.fillStyle = c; g.fillRect(-20, -20, W + 40, H + 40); }
  }
  return { LIST, BOSSES, begin, update, under, over, beam, mine, rock, passage, hasWalls, bolt: x => bolts.push({ x, t: 0 }), get S() { return S; }, get state() { return { rocks, gates, bolts, mines, walls, press, beams, open, t }; } };
};

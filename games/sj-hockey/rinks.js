/* The Puck Rush rinks: each one has its own shape and trick. Halves are turned round so both ends are equal. */
window.HockeyRinks = (() => {
  const W = 600, H = 900, two = l => SJField.twin(W, H, l);
  const cut = d => two([{ k: 'bar', x1: 0, y1: d, x2: d, y2: 0, w: 5 }, { k: 'bar', x1: W, y1: d, x2: W - d, y2: 0, w: 5 }]);
  const list = [
    { name: 'Classic', tip: 'Clean ice, cut corners', bg: '#e0f2fe', line: '#38bdf8', solids: cut(56) },
    { name: 'Bumper Rink', tip: 'Bank your shots off the bumpers', bg: '#fae8ff', line: '#c026d3', solids: two([{ k: 'bump', x: 120, y: 330, r: 26 }, { k: 'bump', x: 430, y: 390, r: 20 }]).concat(cut(80)) },
    { name: 'The Narrows', tip: 'Three gaps: a tight middle, two wide lanes', bg: '#e2e8f0', line: '#475569', solids: [{ k: 'block', x: 150, y: 420, w: 95, h: 60 }, { k: 'block', x: 355, y: 420, w: 95, h: 60 }], zones: [{ k: 'boost', x: 245, y: 330, w: 110, h: 90, vx: 0, vy: -500 }, { k: 'boost', x: 245, y: 480, w: 110, h: 90, vx: 0, vy: 500 }] },
    { name: 'Slush', tip: 'Slush swallows slow shots. Use the fast lanes', bg: '#ecfeff', line: '#0891b2', light: true, mudCol: '#9db7c6', zones: two([{ k: 'mud', x: 170, y: 270, w: 260, h: 130 }, { k: 'boost', x: 20, y: 200, w: 90, h: 420, vx: 0, vy: 700 }]) },
    { name: 'Sawmill', tip: 'The arms sweep the middle', bg: '#ffedd5', line: '#ea580c', solids: [{ k: 'spin', x: 160, y: 450, len: 90, w: 10, sp: 1.7 }, { k: 'spin', x: 440, y: 450, len: 90, w: 10, sp: 1.7, ph: 1.57 }] },
    { name: 'Ring Rink', tip: 'In one ring, out of the other', bg: '#ede9fe', line: '#7c3aed', solids: [{ k: 'block', x: 210, y: 435, w: 180, h: 30 }], zones: [{ k: 'port', id: 'a', to: 'b', x: 80, y: 250, r: 34, col: '#0891b2' }, { k: 'port', id: 'b', to: 'a', x: 520, y: 650, r: 34, col: '#0891b2' }, { k: 'port', id: 'c', to: 'd', x: 520, y: 250, r: 34, col: '#e11d48' }, { k: 'port', id: 'd', to: 'c', x: 80, y: 650, r: 34, col: '#e11d48' }] },
    { name: 'Crate Fort', tip: 'Each goal is walled in. Break the wall first', bg: '#fef3c7', line: '#b45309', solids: two([0, 1, 2, 3, 4].map(i => ({ k: 'crate', x: 172 + i * 52, y: 205 + Math.abs(i - 2) * -22, w: 48, h: 34, hp: 2 }))) },
    { name: 'Power Play', tip: 'The goals slide and the gates open and shut', bg: '#dcfce7', line: '#16a34a', goal: { amp: 130, per: 6 }, solids: [{ k: 'gate', x1: 90, y1: 450, x2: 260, y2: 450, w: 9, per: 5, on: .5 }, { k: 'gate', x1: 340, y1: 450, x2: 510, y2: 450, w: 9, per: 5, on: .5, ph: 2.5 }] },
    { name: 'Vortex', tip: 'The middle pulls, the bars slide, the goals move', bg: '#1e1b4b', line: '#a78bfa', dark: true, goal: { amp: 110, per: 5 }, solids: two([{ k: 'slide', x1: 250, y1: 300, x2: 350, y2: 300, w: 11, dx: 150, dy: 0, per: 3.4 }]).concat(cut(90)), zones: [{ k: 'pull', x: 300, y: 450, r: 170, f: 900 }] },
  ];
  for (const a of list) { a.W = W; a.H = H; }
  list.goalX = (A, side, t) => A.goal ? W / 2 + (side ? -1 : 1) * A.goal.amp * Math.sin(t * Math.PI * 2 / A.goal.per) : W / 2;
  return list;
})();

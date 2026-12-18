/* Game Maker scripting: block code (Scratch-style) and JavaScript.
   game.scripts = { mode: 'blocks'|'js', stacks: [{ id, hat: { type, args }, body: [block] }], js: '', vars: ['score'] }
   block = { type, args: [...], body?: [block], else?: [block] }

   Blocks are compiled to JavaScript from FIXED templates only — every number goes through a tiny whitelisted expression
   parser, every text through JSON.stringify, every dropdown is checked against its list — so a published game's blocks
   can never run code of their own. Hand-written JavaScript is different: it runs in a Worker started from a data: URL
   (its own opaque origin: no page, no cookies, no account) and talks to the game only through messages; if it gets
   stuck the worker is stopped.                                                                                    */
(() => {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEYS = [['KeyQ', 'Q'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyZ', 'Z'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Enter', 'Enter'], ['ShiftLeft', 'Shift']];
const SOUNDS = ['coin', 'jump', 'hit', 'power', 'win', 'hurt', 'pop'];
const OPS = [['=', '=='], ['≠', '!='], ['<', '<'], ['>', '>'], ['≤', '<='], ['≥', '>=']];
const ENEMIES = [['E', 'Walker'], ['F', 'Flyer'], ['e', 'Slime'], ['Y', 'Hopper'], ['Q', 'Shooter'], ['A', 'Spiky ball'], ['C', 'Coin'], ['H', 'Heart'], ['$', 'Gem'], ['K', 'Key'], ['+', 'Star']];
const WEATHER = [['', 'clear'], ['rain', 'rain'], ['snow', 'snow'], ['fog', 'fog'], ['leaves', 'falling leaves'], ['embers', 'embers']];
const POWERS = [['wings', 'wings (double jump)'], ['blaster', 'blaster'], ['magnet', 'coin magnet'], ['feather', 'feather (float)'], ['light', 'lantern'], ['shield', 'shield'], ['star', 'star']];
const COLORS = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#a855f7', '#ffffff', '#f97316'];

/* ---------- the blocks ---------- */
const CATS = [
  ['events', '⚡ Events', '#f59e0b'], ['player', '🏃 Player', '#3b82f6'], ['game', '🎮 Game', '#8b5cf6'], ['world', '🧱 World', '#10b981'],
  ['control', '🔁 Control', '#f97316'], ['vars', '📦 Variables', '#ec4899'],
];
// arg types: n = number/expression · s = text (use {expr} inside) · tile · key · sound · op · var · enemy · color
const B = {
  // hats (events)
  start: { cat: 'events', hat: 1, text: 'when the game starts' },
  level: { cat: 'events', hat: 1, text: 'when a level starts' },
  tick: { cat: 'events', hat: 1, text: 'every frame' },
  every: { cat: 'events', hat: 1, text: 'every %n seconds', args: [{ t: 'n', d: '2' }] },
  key: { cat: 'events', hat: 1, text: 'when key %key is pressed', args: [{ t: 'key', d: 'KeyQ' }] },
  coin: { cat: 'events', hat: 1, text: 'when I collect a coin' },
  jumped: { cat: 'events', hat: 1, text: 'when the player jumps' },
  hurt: { cat: 'events', hat: 1, text: 'when the player gets hurt' },
  kill: { cat: 'events', hat: 1, text: 'when an enemy is defeated' },
  touch: { cat: 'events', hat: 1, text: 'when the player touches %tile', args: [{ t: 'tile', d: 'G' }] },
  win: { cat: 'events', hat: 1, text: 'when the player wins' },
  recv: { cat: 'events', hat: 1, text: 'when I receive %name', args: [{ t: 'name', d: 'boss' }] },
  // player
  go: { cat: 'player', text: 'move player to x %n y %n', args: [{ t: 'n', d: '2' }, { t: 'n', d: '2' }], js: a => `api.setPlayer(${a[0]}, ${a[1]});` },
  move: { cat: 'player', text: 'move player by x %n y %n', args: [{ t: 'n', d: '1' }, { t: 'n', d: '0' }], js: a => `api.movePlayer(${a[0]}, ${a[1]});` },
  vel: { cat: 'player', text: 'set speed x %n y %n', args: [{ t: 'n', d: '0' }, { t: 'n', d: '-10' }], js: a => `api.setVel(${a[0]}, ${a[1]});` },
  jump: { cat: 'player', text: 'jump with power %n', args: [{ t: 'n', d: '1.5' }], js: a => `api.jump(${a[0]});` },
  grav: { cat: 'player', text: 'set gravity to %n ×', args: [{ t: 'n', d: '0.5' }], js: a => `api.setGravity(${a[0]});` },
  speed: { cat: 'player', text: 'set run speed to %n ×', args: [{ t: 'n', d: '1.5' }], js: a => `api.setSpeed(${a[0]});` },
  jumpm: { cat: 'player', text: 'set jump height to %n ×', args: [{ t: 'n', d: '1.3' }], js: a => `api.setJump(${a[0]});` },
  star: { cat: 'player', text: 'make player invincible for %n s', args: [{ t: 'n', d: '5' }], js: a => `api.star(${a[0]});` },
  shield: { cat: 'player', text: 'give the player a shield', js: () => `api.shield();` },
  ouch: { cat: 'player', text: 'hurt the player', js: () => `api.hurt();` },
  power: { cat: 'player', text: 'give power-up %power', args: [{ t: 'power', d: 'wings' }], js: a => `api.power(${a[0]});` },
  dj: { cat: 'player', text: 'double jump %onoff', args: [{ t: 'onoff', d: 'on' }], js: a => `api.doubleJump(${a[0]});` },
  keyg: { cat: 'player', text: 'give %n keys', args: [{ t: 'n', d: '1' }], js: a => `api.giveKeys(${a[0]});` },
  cpb: { cat: 'player', text: 'send player back to the checkpoint', js: () => `api.toCheckpoint();` },
  // game
  say: { cat: 'game', text: 'say %s for %n s', args: [{ t: 's', d: 'Hello!' }, { t: 'n', d: '2' }], js: a => `api.say(${a[0]}, ${a[1]});` },
  coins: { cat: 'game', text: 'give %n coins', args: [{ t: 'n', d: '1' }], js: a => `api.addCoins(${a[0]});` },
  lives: { cat: 'game', text: 'give %n lives', args: [{ t: 'n', d: '1' }], js: a => `api.addLives(${a[0]});` },
  sound: { cat: 'game', text: 'play sound %sound', args: [{ t: 'sound', d: 'coin' }], js: a => `api.sound(${a[0]});` },
  shake: { cat: 'game', text: 'shake the screen', js: () => `api.shake(0.4);` },
  flash: { cat: 'game', text: 'flash the screen %color', args: [{ t: 'color', d: '#ffffff' }], js: a => `api.flash(${a[0]});` },
  send: { cat: 'game', text: 'send message %name', args: [{ t: 'name', d: 'boss' }], js: a => `api.broadcast(${a[0]});` },
  weather: { cat: 'game', text: 'set weather to %weather', args: [{ t: 'weather', d: 'snow' }], js: a => `api.setWeather(${a[0]});` },
  dark: { cat: 'game', text: 'set darkness to %n (0–3)', args: [{ t: 'n', d: '2' }], js: a => `api.setDark(${a[0]});` },
  theme: { cat: 'game', text: 'change background to %theme', args: [{ t: 'theme', d: '1' }], js: a => `api.setTheme(${a[0]});` },
  confetti: { cat: 'game', text: 'confetti! 🎉', js: () => `api.confetti();` },
  time: { cat: 'game', text: 'add %n seconds to the timer', args: [{ t: 'n', d: '10' }], js: a => `api.addTime(${a[0]});` },
  winb: { cat: 'game', text: 'win the level', js: () => `api.win(); return;` },
  lose: { cat: 'game', text: 'game over', js: () => `api.lose(); return;` },
  golevel: { cat: 'game', text: 'go to level %n', args: [{ t: 'n', d: '2' }], js: a => `api.goLevel(${a[0]}); return;` },
  // world
  tileat: { cat: 'world', text: 'set block at x %n y %n to %tile', args: [{ t: 'n', d: 'x + 2' }, { t: 'n', d: 'y' }, { t: 'tile', d: '#' }], js: a => `api.setTile(${a[0]}, ${a[1]}, ${a[2]});` },
  spawn: { cat: 'world', text: 'spawn %enemy at x %n y %n', args: [{ t: 'enemy', d: 'E' }, { t: 'n', d: 'x + 4' }, { t: 'n', d: 'y - 2' }], js: a => `api.spawn(${a[0]}, ${a[1]}, ${a[2]});` },
  boom: { cat: 'world', text: 'explode at x %n y %n', args: [{ t: 'n', d: 'x' }, { t: 'n', d: 'y' }], js: a => `api.explode(${a[0]}, ${a[1]});` },
  rain: { cat: 'world', text: 'rain %n coins from the sky', args: [{ t: 'n', d: '5' }], js: a => `api.rainCoins(${a[0]});` },
  // control
  wait: { cat: 'control', text: 'wait %n seconds', args: [{ t: 'n', d: '1' }], js: a => `yield (${a[0]});` },
  repeat: { cat: 'control', c: 1, text: 'repeat %n times', args: [{ t: 'n', d: '3' }] },
  forever: { cat: 'control', c: 1, text: 'forever' },
  if: { cat: 'control', c: 1, text: 'if %n %op %n', args: [{ t: 'n', d: 'coins' }, { t: 'op', d: '>' }, { t: 'n', d: '10' }] },
  ifelse: { cat: 'control', c: 2, text: 'if %n %op %n', args: [{ t: 'n', d: 'lives' }, { t: 'op', d: '<' }, { t: 'n', d: '2' }] },
  chance: { cat: 'control', c: 1, text: 'with %n % chance', args: [{ t: 'n', d: '50' }] },
  stop: { cat: 'control', text: 'stop this script', js: () => `return;` },
  // variables
  setv: { cat: 'vars', text: 'set %var to %n', args: [{ t: 'var', d: 'score' }, { t: 'n', d: '0' }], js: a => `V[${a[0]}] = (${a[1]});` },
  chv: { cat: 'vars', text: 'change %var by %n', args: [{ t: 'var', d: 'score' }, { t: 'n', d: '1' }], js: a => `V[${a[0]}] = (+V[${a[0]}] || 0) + (${a[1]});` },
  showv: { cat: 'vars', text: 'show %var on screen', args: [{ t: 'var', d: 'score' }], js: a => `api.showVar(${a[0]}, true);` },
  hidev: { cat: 'vars', text: 'hide %var', args: [{ t: 'var', d: 'score' }], js: a => `api.showVar(${a[0]}, false);` },
};
for (const o of [B]) Object.setPrototypeOf(o, null);
const HAT_EVENT = { recv: 'msg', start: 'start', level: 'level', tick: 'tick', every: 'every', key: 'key', coin: 'coin', jumped: 'jump', hurt: 'hurt', kill: 'kill', touch: 'touch', win: 'win' };

/* ---------- safe expressions: numbers, + - * / % ( ), comparisons not allowed, names from a whitelist ---------- */
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const NAMES = { x: 'S.x', y: 'S.y', vx: 'S.vx', vy: 'S.vy', coins: 'S.coins', lives: 'S.lives', time: 'S.time', level: 'S.level', gems: 'S.gems', keys: 'S.keys', pi: 'Math.PI' };
const FUNCS = { random: 'R.rand', abs: 'Math.abs', round: 'Math.round', floor: 'Math.floor', ceil: 'Math.ceil', min: 'Math.min', max: 'Math.max', sin: 'Math.sin', cos: 'Math.cos', sqrt: 'Math.sqrt' };
function expr(src, vars) {
  const s = String(src == null ? '' : src).slice(0, 200), toks = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i)); if (num) { toks.push(['n', num[0]]); i += num[0].length; continue; }
    const id = /^\$?[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i)); if (id) { toks.push(['id', id[0]]); i += id[0].length; continue; }
    if ('+-*/%(),'.includes(c)) { toks.push(['p', c]); i++; continue; }
    i++;   // anything else is dropped
  }
  let p = 0;
  const peek = () => toks[p], eat = v => { if (toks[p] && toks[p][1] === v) { p++; return true; } return false; };
  const prim = () => {
    const t = toks[p++]; if (!t) return '0';
    if (t[0] === 'n') return String(+t[1]);
    if (t[1] === '(') { const e = add(); eat(')'); return '(' + e + ')'; }
    if (t[1] === '-') return '(-' + prim() + ')';
    if (t[1] === '+') return prim();
    if (t[0] === 'id') {
      const name = t[1].replace(/^\$/, '');
      if (own(FUNCS, name) && eat('(')) { const a = []; if (!eat(')')) { do a.push(add()); while (eat(',')); eat(')'); } return FUNCS[name] + '(' + a.slice(0, 4).join(',') + ')'; }
      if (own(NAMES, name) && !t[1].startsWith('$')) return NAMES[name];
      if (t[1].startsWith('$') || (vars || []).includes(name)) return '(+V[' + JSON.stringify(name) + ']||0)';
      return '0';
    }
    return '0';
  };
  const mul = () => { let a = prim(); for (;;) { const t = peek(); if (t && (t[1] === '*' || t[1] === '/' || t[1] === '%')) { p++; a = '(' + a + t[1] + prim() + ')'; } else return a; } };
  const add = () => { let a = mul(); for (;;) { const t = peek(); if (t && (t[1] === '+' || t[1] === '-')) { p++; a = '(' + a + t[1] + mul() + ')'; } else return a; } };
  const out = toks.length ? add() : '0';
  return '(+' + out + '||0)';
}
// text with {expressions} inside: "Score: {$score}"
function text(src, vars) { const parts = String(src == null ? '' : src).slice(0, 300).split(/(\{[^{}]*\})/); return parts.map(x => /^\{.*\}$/.test(x) ? 'R.fmt(' + expr(x.slice(1, -1), vars) + ')' : JSON.stringify(x)).filter(x => x !== '""').join(' + ') || '""'; }
const pick = (v, list, d) => list.includes(v) ? v : d;
const TILE_RE = /^[^\s"'\\`]$/u;
function argJs(def, v, vars) {
  switch (def.t) {
    case 'n': return expr(v, vars);
    case 's': return text(v, vars);
    case 'tile': return JSON.stringify(TILE_RE.test(String(v)) ? String(v) : '.');
    case 'key': return JSON.stringify(pick(v, KEYS.map(k => k[0]), 'KeyQ'));
    case 'sound': return JSON.stringify(pick(v, SOUNDS, 'coin'));
    case 'op': return (OPS.find(o => o[1] === v) || OPS[0])[1];
    case 'var': return JSON.stringify(String(v || 'score').replace(/[^\w]/g, '').slice(0, 24) || 'score');
    case 'enemy': return JSON.stringify(pick(v, ENEMIES.map(e => e[0]), 'E'));
    case 'color': return JSON.stringify(/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff');
    case 'name': return JSON.stringify(String(v || 'go').replace(/[^\w ]/g, '').trim().slice(0, 24) || 'go');
    case 'weather': return JSON.stringify(pick(v, WEATHER.map(w => w[0]), ''));
    case 'power': return JSON.stringify(pick(v, POWERS.map(w => w[0]), 'wings'));
    case 'onoff': return v === 'off' ? 'false' : 'true';
    case 'theme': return String(Math.max(0, Math.min(40, Math.round(+v || 0))));
  }
  return '0';
}
let uidN = 0;
function stmts(list, vars, depth = 0) {
  if (!Array.isArray(list) || depth > 12) return '';
  let out = '';
  for (const b of list) {
    const d = b && typeof b.type === 'string' && own(B, b.type) ? B[b.type] : null; if (!d || d.hat) continue;
    const a = (d.args || []).map((def, i) => argJs(def, b.args ? b.args[i] : def.d, vars));
    const pad = '  '.repeat(depth + 1);
    if (b.type === 'repeat') { const k = ++uidN; out += `${pad}for (let i${k} = 0, n${k} = Math.min(${a[0]}, 100000); i${k} < n${k}; i${k}++) {\n${stmts(b.body, vars, depth + 1)}${pad}  yield 0;\n${pad}}\n`; }
    else if (b.type === 'forever') out += `${pad}while (true) {\n${stmts(b.body, vars, depth + 1)}${pad}  yield 0;\n${pad}}\n`;
    else if (b.type === 'chance') out += `${pad}if (Math.random() * 100 < ${a[0]}) {\n${stmts(b.body, vars, depth + 1)}${pad}}\n`;
    else if (b.type === 'if') out += `${pad}if (${a[0]} ${a[1]} ${a[2]}) {\n${stmts(b.body, vars, depth + 1)}${pad}}\n`;
    else if (b.type === 'ifelse') out += `${pad}if (${a[0]} ${a[1]} ${a[2]}) {\n${stmts(b.body, vars, depth + 1)}${pad}} else {\n${stmts(b.else, vars, depth + 1)}${pad}}\n`;
    else out += pad + d.js(a) + '\n';
  }
  return out;
}
/** blocks → JavaScript source of an array of handlers (only ever made from the templates above) */
function compile(sc) {
  uidN = 0;
  const vars = (sc && sc.vars) || [], hs = [];
  for (const st of (sc && sc.stacks) || []) {
    const h = st && st.hat && typeof st.hat.type === 'string' && own(B, st.hat.type) ? B[st.hat.type] : null; if (!h || !h.hat) continue;
    const a = (h.args || []).map((def, i) => argJs(def, st.hat.args ? st.hat.args[i] : def.d, vars));
    const extra = st.hat.type === 'every' ? `, sec: ${a[0]}` : st.hat.type === 'key' ? `, key: ${a[0]}` : st.hat.type === 'touch' ? `, tile: ${a[0]}` : st.hat.type === 'recv' ? `, name: ${a[0]}` : '';
    hs.push(`  { ev: ${JSON.stringify(HAT_EVENT[st.hat.type])}${extra}, fn: function* (api, S, V, R) {\n${stmts(st.body, vars, 1)}  } }`);
  }
  return `"use strict";\nreturn [\n${hs.join(',\n')}\n];`;
}
/** what the blocks look like as JavaScript you could write yourself (for "View as JS" / "Convert to JS") */
function toUserJs(sc) {
  uidN = 0;
  const vars = (sc && sc.vars) || [], out = ['// Converted from blocks. game.* is the Game Maker API — see the list on the right.', ''];
  const conv = s => s.replace(/yield \((.*?)\);/g, 'await game.wait($1);').replace(/\bS\.(\w+)/g, 'game.$1').replace(/\(\+V\[("[\w]+")\]\|\|0\)/g, '(+game.vars[$1] || 0)').replace(/\bV\[/g, 'game.vars[').replace(/R\.rand/g, 'game.random').replace(/R\.fmt/g, 'String').replace(/\bapi\./g, 'game.').replace(/\n\s*yield 0;/g, '\n    await game.frame();');
  for (const st of (sc && sc.stacks) || []) {
    const h = st && st.hat && typeof st.hat.type === 'string' && own(B, st.hat.type) ? B[st.hat.type] : null; if (!h || !h.hat) continue;
    const a = (h.args || []).map((def, i) => argJs(def, st.hat.args ? st.hat.args[i] : def.d, vars));
    const body = conv(stmts(st.body, vars, 0));
    const head = st.hat.type === 'every' ? `game.every(${conv(a[0])}, async () => {` : st.hat.type === 'key' ? `game.on('key', async e => { if (e.key !== ${a[0]}) return;` : st.hat.type === 'touch' ? `game.on('touch', async e => { if (e.tile !== ${a[0]}) return;` : st.hat.type === 'recv' ? `game.on('msg', async e => { if (e.name !== ${a[0]}) return;` : `game.on('${HAT_EVENT[st.hat.type]}', async () => {`;
    out.push(head + '\n' + body + '});', '');
  }
  return out.join('\n');
}

/* ---------- runtime inside the engine ---------- */
function host(sc, api) {
  if (!sc || (sc.mode === 'js' ? !String(sc.js || '').trim() : !(sc.stacks || []).length)) return null;
  return sc.mode === 'js' ? jsHost(sc, api) : blockHost(sc, api);
}
const R = { rand: (a = 1, b = 10) => { a = Math.ceil(Math.min(a, b)); b = Math.floor(Math.max(a, b)); return a + Math.floor(Math.random() * (b - a + 1)); }, fmt: v => (Math.round(v * 100) / 100).toString() };
function blockHost(sc, api) {
  let hs = []; try { hs = new Function(compile(sc))(); } catch (e) { api.error('Blocks: ' + e.message); return null; }
  const V = Object.create(null); for (const v of sc.vars || []) V[String(v)] = 0;
  let threads = [], everyT = hs.filter(h => h.ev === 'every').map(h => ({ h, left: Math.max(0.05, h.sec || 1) })), live = new Map();
  const spawn = (h, d) => { if (threads.length > 300) return; if ((h.ev === 'tick' || h.ev === 'every') && live.get(h)) return; const it = h.fn(api, api.S, V, R); const th = { it, wait: 0, h }; live.set(h, th); threads.push(th); run(th, 0); };
  const run = (th, dt) => {
    if (th.wait > 0) { th.wait -= dt; if (th.wait > 0) return; }
    let n = 0;
    for (;;) { let r; try { r = th.it.next(); } catch (e) { api.error('Blocks: ' + e.message); th.done = true; break; } if (r.done) { th.done = true; break; } const w = +r.value || 0; if (w > 0) { th.wait = w; break; } if (++n >= 1) break; }
    if (th.done && live.get(th.h) === th) live.delete(th.h);
  };
  return {
    V, kind: 'blocks',
    emit(ev, d = {}) { for (const h of hs) if (h.ev === ev && (ev !== 'key' || h.key === d.key) && (ev !== 'touch' || h.tile === d.tile) && (ev !== 'msg' || h.name === d.name)) spawn(h, d); },
    tick(dt) {
      for (const h of hs) if (h.ev === 'tick') spawn(h);
      for (const e of everyT) { e.left -= dt; if (e.left <= 0) { e.left += Math.max(0.05, e.h.sec || 1); spawn(e.h); } }
      for (const th of threads) if (!th.done && th.it) { if (th.fresh) { th.fresh = false; continue; } run(th, dt); }
      threads = threads.filter(t => !t.done);
    },
    stop() { threads = []; },
  };
}
const WORKER_SRC = `"use strict";
const H = {}, timers = [], waits = []; let S = {}, cmds = [], grid = null, gw = 0, gh = 0, frameN = 0;
const send = (c) => { cmds.push(c); if (cmds.length > 500) cmds.splice(0, cmds.length - 500); };
const num = v => { v = +v; return Number.isFinite(v) ? v : 0; };
const game = {
  on(e, f) { if (typeof f !== 'function') return; (H[e] = H[e] || []).push(f); postMessage({ t: 'sub', e }); },
  every(sec, f) { timers.push({ sec: Math.max(0.05, num(sec) || 1), left: Math.max(0.05, num(sec) || 1), f }); postMessage({ t: 'sub', e: 'tick' }); },
  after(sec, f) { timers.push({ left: Math.max(0, num(sec)), f, once: true }); postMessage({ t: 'sub', e: 'tick' }); },
  wait(sec) { postMessage({ t: 'sub', e: 'tick' }); return new Promise(r => waits.push({ left: Math.max(0, num(sec)), r })); },
  frame() { postMessage({ t: 'sub', e: 'tick' }); return new Promise(r => waits.push({ left: 0, r, frame: frameN })); },
  get x() { return S.x; }, get y() { return S.y; }, get vx() { return S.vx; }, get vy() { return S.vy; }, get coins() { return S.coins; }, get lives() { return S.lives; },
  get time() { return S.time; }, get level() { return S.level; }, get gems() { return S.gems; }, get keys() { return S.keys; }, get player() { return { x: S.x, y: S.y, vx: S.vx, vy: S.vy }; },
  vars: {}, random(a = 1, b = 10) { a = Math.ceil(Math.min(a, b)); b = Math.floor(Math.max(a, b)); return a + Math.floor(Math.random() * (b - a + 1)); },
  getTile(x, y) { x = Math.floor(num(x)); y = Math.floor(num(y)); return grid && x >= 0 && y >= 0 && x < gw && y < gh ? grid[y * gw + x] : '#'; },
  log(...a) { postMessage({ t: 'log', m: a.map(v => typeof v === 'object' ? JSON.stringify(v) : String(v)).join(' ').slice(0, 300) }); },
};
for (const name of ['say', 'setPlayer', 'movePlayer', 'setVel', 'jump', 'setGravity', 'setSpeed', 'setJump', 'star', 'shield', 'hurt', 'addCoins', 'addLives', 'sound', 'shake', 'flash', 'win', 'lose', 'goLevel', 'setTile', 'spawn', 'explode', 'rainCoins', 'showVar', 'power', 'doubleJump', 'giveKeys', 'toCheckpoint', 'broadcast', 'setWeather', 'setDark', 'setTheme', 'confetti', 'addTime'])
  game[name] = (...a) => { send([name, ...a.slice(0, 4).map(v => typeof v === 'number' || typeof v === 'boolean' ? v : String(v).slice(0, 200))]); if (name === 'setTile' && grid) { const x = Math.floor(num(a[0])), y = Math.floor(num(a[1])); if (x >= 0 && y >= 0 && x < gw && y < gh) grid[y * gw + x] = String(a[2])[0] || '.'; } };
const fire = (e, d) => { for (const f of H[e] || []) { try { const r = f(d || {}); if (r && r.catch) r.catch(err => postMessage({ t: 'err', m: String(err && err.message || err) })); } catch (err) { postMessage({ t: 'err', m: String(err && err.message || err) }); } } };
onmessage = ev => {
  const m = ev.data;
  if (m.t === 'init') { try { new Function('game', 'console', m.code)(game, { log: game.log, warn: game.log, error: game.log }); } catch (err) { postMessage({ t: 'err', m: 'Line problem: ' + String(err && err.message || err) }); } }
  else if (m.t === 'grid') { grid = m.g.split(''); gw = m.w; gh = m.h; }
  else if (m.t === 'ev') {
    S = m.s;
    if (m.e === 'tick') { frameN++; const dt = num(m.d.dt);
      for (const t of timers.slice()) { t.left -= dt; if (t.left <= 0) { if (t.once) timers.splice(timers.indexOf(t), 1); else t.left += t.sec; try { const r = t.f(); if (r && r.catch) r.catch(err => postMessage({ t: 'err', m: String(err && err.message || err) })); } catch (err) { postMessage({ t: 'err', m: String(err && err.message || err) }); } } }
      for (const w of waits.slice()) { if (w.frame != null ? frameN > w.frame : (w.left -= dt) <= 0) { waits.splice(waits.indexOf(w), 1); w.r(); } }
    }
    fire(m.e, m.d);
    Promise.resolve().then(() => { if (cmds.length || true) postMessage({ t: 'cmd', c: cmds.splice(0), vars: game.vars }); });
  }
  else if (m.t === 'ping') postMessage({ t: 'pong' });
};`;
function jsHost(sc, api) {
  let w;
  try { w = new Worker('data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(WORKER_SRC)))); }
  catch (e) { api.error('JavaScript can’t run in this browser (' + e.message + ')'); return null; }
  const subs = new Set(), queue = []; let lastPong = performance.now(), pingT = 0, tickAcc = 0, dead = false, inflight = 0;
  const V = Object.create(null);
  w.onmessage = ev => {
    const m = ev.data || {};
    if (m.t === 'sub') subs.add(m.e);
    else if (m.t === 'cmd') { inflight = Math.max(0, inflight - 1); for (const c of (m.c || []).slice(0, 300)) queue.push(c); if (m.vars && typeof m.vars === 'object') for (const k of Object.keys(m.vars).slice(0, 40)) { const v = m.vars[k]; V[k] = typeof v === 'number' || typeof v === 'string' ? v : String(v); } }
    else if (m.t === 'pong') lastPong = performance.now();
    else if (m.t === 'err') api.error(String(m.m).slice(0, 200));
    else if (m.t === 'log') api.log(String(m.m));
  };
  w.onerror = e => { api.error('JavaScript: ' + (e.message || 'error')); e.preventDefault && e.preventDefault(); };
  w.postMessage({ t: 'init', code: String(sc.js).slice(0, 200000) });
  const post = (e, d) => { if (dead) return; inflight++; w.postMessage({ t: 'ev', e, d, s: api.snapshot() }); };
  return {
    V, kind: 'js',
    emit(ev, d = {}) { if (ev === 'level' || ev === 'start') w.postMessage({ t: 'grid', ...api.gridSnap() }); if (subs.has(ev) || ev === 'start' || ev === 'level') post(ev, d); },
    tick(dt) {
      if (dead) return;
      while (queue.length) { const c = queue.shift(); try { api.cmd(c); } catch (e) { api.error(String(e.message)); } }
      tickAcc += dt; if (subs.has('tick') && tickAcc >= 1 / 30 && inflight < 3) { post('tick', { dt: tickAcc }); tickAcc = 0; }
      pingT += dt; if (pingT > 1) { pingT = 0; w.postMessage({ t: 'ping' }); }
      if (performance.now() - lastPong > 3500) { dead = true; w.terminate(); api.error('Your JavaScript got stuck (an endless loop?) and was stopped.'); }
    },
    stop() { dead = true; try { w.terminate(); } catch {} },
  };
}

/* ---------- the block editor (UI) ---------- */
const catOf = t => CATS.find(c => c[0] === (B[t] || {}).cat) || CATS[0];
function fieldHtml(def, v, path, i, ctx) {
  const val = v == null ? def.d : v, dp = `data-p="${path}" data-i="${i}"`;
  if (def.t === 'tile') return `<button class="bk-tile" ${dp} data-pick="tile" title="Pick a block">${ctx.tileIcon(val)}</button>`;
  const sel = (list) => `<select ${dp}>${list.map(([k, n]) => `<option value="${esc(k)}"${k === val ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  if (def.t === 'key') return sel(KEYS);
  if (def.t === 'sound') return sel(SOUNDS.map(s => [s, s]));
  if (def.t === 'op') return sel(OPS.map(([n, k]) => [k, n]));
  if (def.t === 'enemy') return sel(ENEMIES);
  if (def.t === 'weather') return sel(WEATHER);
  if (def.t === 'power') return sel(POWERS);
  if (def.t === 'onoff') return sel([['on', 'on'], ['off', 'off']]);
  if (def.t === 'theme') return sel((ctx.themes || ['Theme']).map((n, i) => [String(i), n]));
  if (def.t === 'color') return sel(COLORS.map(c => [c, { '#facc15': 'yellow', '#ef4444': 'red', '#22c55e': 'green', '#38bdf8': 'blue', '#a855f7': 'purple', '#ffffff': 'white', '#f97316': 'orange' }[c]]));
  if (def.t === 'var') return `<select ${dp}>${(ctx.vars.length ? ctx.vars : ['score']).map(n => `<option${n === val ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const w = Math.max(2, Math.min(18, String(val).length + 1));
  return `<input ${dp} value="${esc(val)}" style="width:calc(${w}ch + 18px)" spellcheck="false" autocomplete="off"${def.t === 's' ? ' class="bk-s"' : ''}>`;
}
function blockHtml(b, path, ctx) {
  const d = B[b.type]; if (!d) return '';
  const [, , col] = catOf(b.type); let i = 0;
  const label = esc(d.text).replace(/%(\w+)/g, () => { const def = (d.args || [])[i]; const h = def ? fieldHtml(def, b.args ? b.args[i] : undefined, path, i, ctx) : ''; i++; return h; });
  const kids = (list, key) => `<div class="bk-in" data-list="${path}.${key}">${(list || []).map((c, j) => blockHtml(c, `${path}.${key}.${j}`, ctx)).join('')}<div class="bk-drop" data-list="${path}.${key}" data-at="${(list || []).length}"></div></div>`;
  return `<div class="bk${d.c ? ' bk-c' : ''}" data-path="${path}" style="--bc:${col}"><div class="bk-row"><span class="bk-grip" title="Drag to move">⋮⋮</span>${label}<span class="bk-x" data-del="${path}" title="Delete">×</span><span class="bk-dup" data-dup="${path}" title="Duplicate">⧉</span></div>${d.c ? kids(b.body, 'body') : ''}${d.c === 2 ? `<div class="bk-row bk-else">else</div>${kids(b.else, 'else')}` : ''}</div>`;
}
function stackHtml(st, si, ctx) {
  const d = B[st.hat.type] || B.start, [, , col] = catOf(st.hat.type); let i = 0;
  const label = esc(d.text).replace(/%(\w+)/g, () => { const def = (d.args || [])[i]; const h = def ? fieldHtml(def, st.hat.args ? st.hat.args[i] : undefined, `${si}.hat`, i, ctx) : ''; i++; return h; });
  return `<div class="bk-stack" data-stack="${si}"><div class="bk bk-hat" style="--bc:${col}"><div class="bk-row">${label}<span class="bk-x" data-delstack="${si}" title="Delete this script">×</span></div></div><div class="bk-in bk-top" data-list="${si}.body">${(st.body || []).map((b, j) => blockHtml(b, `${si}.body.${j}`, ctx)).join('')}<div class="bk-drop" data-list="${si}.body" data-at="${(st.body || []).length}"></div></div></div>`;
}
const HELP = [
  ['Events', `game.on('start' | 'level' | 'tick' | 'coin' | 'jump' | 'hurt' | 'kill' | 'win', fn)\ngame.on('key', e => e.key === 'KeyQ')\ngame.on('touch', e => e.tile === 'G')\ngame.every(2, fn) · game.after(1, fn)\nawait game.wait(1) · await game.frame()`],
  ['Read', `game.x, game.y (player, in blocks) · game.vx, game.vy\ngame.coins · game.lives · game.gems · game.keys\ngame.time · game.level · game.getTile(x, y)\ngame.random(1, 10) · game.vars.anything`],
  ['Player', `game.setPlayer(x, y) · game.movePlayer(dx, dy)\ngame.setVel(vx, vy) · game.jump(power)\ngame.setGravity(×) · game.setSpeed(×) · game.setJump(×)\ngame.star(seconds) · game.shield() · game.hurt()`],
  ['Game', `game.say(text, seconds) · game.addCoins(n) · game.addLives(n)\ngame.sound('coin'|'jump'|'hit'|'power'|'win'|'hurt'|'pop')\ngame.shake(0.4) · game.flash('#fff')\ngame.win() · game.lose() · game.goLevel(n)\ngame.showVar('score', true) · game.log(...)`],
  ['World', `game.setTile(x, y, '#') · game.spawn('E', x, y)\ngame.explode(x, y) · game.rainCoins(5)`],
  ['More', `game.power('wings'|'blaster'|'magnet'|'feather'|'light'|'shield'|'star')\ngame.doubleJump(true) · game.giveKeys(1) · game.toCheckpoint()\ngame.setWeather('rain'|'snow'|'fog'|'leaves'|'embers'|'')\ngame.setDark(0-3) · game.setTheme(n) · game.confetti() · game.addTime(10)\ngame.broadcast('name') + game.on('msg', e => e.name === 'name')`],
];
const JS_EXAMPLES = {
  'Double coins': `// every coin is worth 2\ngame.on('coin', () => game.addCoins(1));`,
  'Low gravity zone': `// float when you're on the right half of the level\ngame.on('tick', () => {\n  game.setGravity(game.x > 30 ? 0.35 : 1);\n});`,
  'Score + timer': `game.vars.score = 0;\ngame.showVar('score', true);\ngame.on('coin', () => game.vars.score += 10);\ngame.on('kill', () => game.vars.score += 50);\ngame.every(1, () => { if (game.time > 60) game.say('Hurry up!', 1); });`,
  'Build a bridge (key B)': `game.on('key', e => {\n  if (e.key !== 'KeyQ') return;\n  for (let i = 1; i <= 5; i++) game.setTile(Math.floor(game.x) + i, Math.floor(game.y) + 1, '=');\n  game.sound('power');\n});`,
  'Snow day': `game.on('start', () => { game.setWeather('snow'); game.say('Snow day! ❄️', 2); });\ngame.on('coin', () => { if (game.coins % 10 === 0) game.confetti(); });`,
  'Messages': `game.on('touch', e => { if (e.tile === 'X') game.broadcast('checkpoint'); });\ngame.on('msg', e => { if (e.name === 'checkpoint') { game.say('Saved!', 1); game.confetti(); } });`,
  'Boss wave': `game.on('level', async () => {\n  game.say('Here they come!', 2);\n  for (let i = 0; i < 5; i++) {\n    await game.wait(2);\n    game.spawn('E', game.x + 6, game.y - 3);\n  }\n});`,
};
function editor(root, sc, ctx) {
  // ctx: { tiles: [[ch, name]], tileIcon(ch) → html, onChange(), pickTile(cb), askAI(prompt) → Promise<text> }
  sc.stacks = sc.stacks || []; sc.vars = sc.vars || ['score']; sc.mode = sc.mode || 'blocks'; sc.js = sc.js || '';
  ctx.vars = sc.vars;
  let cat = 'events', drag = null;
  const changed = () => { ctx.onChange && ctx.onChange(); };
  const get = path => { const ps = String(path).split('.'); let o = sc.stacks; for (const p of ps) { if (o == null) return null; o = /^\d+$/.test(p) ? o[+p] : o[p]; } return o; };
  const listOf = lp => { const ps = lp.split('.'); const key = ps.pop(); const o = ps.length === 1 ? sc.stacks[+ps[0]] : get(ps.join('.')); if (!o) return null; o[key] = o[key] || []; return o[key]; };
  const removeAt = path => { const ps = path.split('.'), idx = +ps.pop(), list = listOf(ps.join('.')); return list ? list.splice(idx, 1)[0] : null; };
  const blank = t => { const d = B[t]; const b = { type: t, args: (d.args || []).map(a => a.d) }; if (d.c) b.body = []; if (d.c === 2) b.else = []; return b; };
  function render() {
    root.innerHTML = `<div class="bk-top-bar"><div class="seg"><button data-mode="blocks" class="${sc.mode === 'blocks' ? 'on' : ''}">🧱 Blocks</button><button data-mode="js" class="${sc.mode === 'js' ? 'on' : ''}">{ } JavaScript</button></div>
      <span class="sp"></span>${sc.mode === 'blocks' ? `<button data-act="viewjs">👁 View as JS</button><button data-act="tojs">➜ Turn into JS</button>` : `<select data-act="example"><option value="">＋ Insert an example…</option>${Object.keys(JS_EXAMPLES).map(k => `<option>${esc(k)}</option>`).join('')}</select>`}<button data-act="ai">✨ Ask AI</button></div>
      ${sc.mode === 'blocks' ? `<div class="bk-wrap"><div class="bk-pal"><div class="bk-cats">${CATS.map(([k, n, c]) => `<button data-cat="${k}" class="${k === cat ? 'on' : ''}" style="--bc:${c}">${n}</button>`).join('')}</div><div class="bk-list">${Object.entries(B).filter(([, d]) => d.cat === cat).map(([k, d]) => `<div class="bk bk-p${d.hat ? ' bk-hat' : ''}${d.c ? ' bk-c' : ''}" data-new="${k}" style="--bc:${catOf(k)[2]}" title="Click or drag to add"><div class="bk-row">${esc(d.text).replace(/%(\w+)/g, '<i>▢</i>')}</div></div>`).join('')}${cat === 'vars' ? `<div class="bk-vars"><b>Variables:</b> ${sc.vars.map(v => `<span class="bk-var">${esc(v)}<span data-delvar="${esc(v)}" title="Delete">×</span></span>`).join('')}<button data-act="newvar">＋ New variable</button></div>` : ''}<p class="bk-tip">Numbers can be maths: <code>x + 2</code>, <code>coins * 10</code>, <code>random(1, 6)</code>, <code>$score</code>. Text can show values: <code>Score: {$score}</code></p></div></div>
        <div class="bk-ws" data-ws>${sc.stacks.length ? sc.stacks.map((st, i) => stackHtml(st, i, ctx)).join('') : '<div class="bk-empty">Start with an ⚡ Event block (like “when the game starts”), then snap actions under it.</div>'}</div></div>`
      : `<div class="js-wrap"><div class="js-ed"><pre class="js-hl" aria-hidden="true"></pre><textarea class="js-ta" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="// Write JavaScript for your game. Example:\ngame.on('coin', () => game.say('Nice!', 1));">${esc(sc.js)}</textarea></div><div class="js-help">${HELP.map(([h, t]) => `<b>${h}</b><pre>${esc(t)}</pre>`).join('')}<p class="bk-tip">Your code runs in a safe sandbox: it can only use <code>game</code>.</p></div></div>`}
      <div class="bk-out" hidden></div>`;
    if (sc.mode === 'js') { const ta = root.querySelector('.js-ta'); hl(ta); ta.addEventListener('input', () => { sc.js = ta.value; hl(ta); changed(); }); ta.addEventListener('scroll', () => { root.querySelector('.js-hl').scrollTop = ta.scrollTop; root.querySelector('.js-hl').scrollLeft = ta.scrollLeft; }); ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); sc.js = ta.value; hl(ta); changed(); } e.stopPropagation(); }); }
  }
  function hl(ta) {
    const pre = root.querySelector('.js-hl'); if (!pre) return;
    const src = esc(ta.value) + '\n';
    pre.innerHTML = src.replace(/(\/\/[^\n]*)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(const|let|var|function|return|if|else|for|while|async|await|new|true|false|null|of|in|break|continue)\b|\b(game)\b|(\b\d+(?:\.\d+)?\b)/g, (m, c, s, k, g, n) => c ? `<i class="c">${c}</i>` : s ? `<i class="s">${s}</i>` : k ? `<i class="k">${k}</i>` : g ? `<i class="g">${g}</i>` : `<i class="n">${n}</i>`);
  }
  root.addEventListener('click', async e => {
    const t = e.target;
    const m = t.closest('[data-mode]'); if (m) { sc.mode = m.dataset.mode; render(); changed(); return; }
    const c = t.closest('[data-cat]'); if (c) { cat = c.dataset.cat; render(); return; }
    const a = t.closest('[data-act]');
    if (a && a.tagName !== 'SELECT') {
      const act = a.dataset.act, out = root.querySelector('.bk-out');
      if (act === 'viewjs') { out.hidden = !out.hidden; out.innerHTML = `<pre>${esc(toUserJs(sc))}</pre>`; return; }
      if (act === 'tojs') { if (!confirm('Turn these blocks into JavaScript? (Your blocks stay saved — switch back any time.)')) return; sc.js = toUserJs(sc); sc.mode = 'js'; render(); changed(); return; }
      if (act === 'newvar') { const n = String(prompt('Name for the new variable (letters and numbers):', 'score') || '').replace(/[^\w]/g, '').slice(0, 24); if (n && !sc.vars.includes(n)) { sc.vars.push(n); render(); changed(); } return; }
      if (act === 'ai') {
        if (!ctx.askAI) return; const want = prompt(sc.mode === 'js' ? 'What should the code do? (AI writes JavaScript)' : 'What should happen? (AI writes JavaScript you can keep or edit)', ''); if (!want) return;
        out.hidden = false; out.textContent = '✨ Writing code…';
        try { const code = await ctx.askAI(`Write JavaScript for a 2D game made in Game Maker. Only use this API (no DOM, no fetch):\n${HELP.map(h => h[1]).join('\n')}\nTile letters: ${ctx.tiles.slice(0, 60).map(([k, n]) => k + '=' + n).join(', ')}.\nTask: ${want}\nReply with ONLY the code.`);
          const clean = String(code).replace(/^```\w*\s*|\s*```$/g, '').trim(); sc.js = (sc.js.trim() ? sc.js.trimEnd() + '\n\n' : '') + '// ' + want.replace(/\n/g, ' ') + '\n' + clean + '\n'; sc.mode = 'js'; render(); changed(); }
        catch (er) { out.textContent = '⚠ ' + er.message; }
        return;
      }
    }
    const dv = t.closest('[data-delvar]'); if (dv) { sc.vars = sc.vars.filter(v => v !== dv.dataset.delvar); ctx.vars = sc.vars; render(); changed(); return; }
    const del = t.closest('[data-del]'); if (del) { removeAt(del.dataset.del); render(); changed(); return; }
    const ds = t.closest('[data-delstack]'); if (ds) { if ((sc.stacks[+ds.dataset.delstack].body || []).length && !confirm('Delete this whole script?')) return; sc.stacks.splice(+ds.dataset.delstack, 1); render(); changed(); return; }
    const dup = t.closest('[data-dup]'); if (dup) { const ps = dup.dataset.dup.split('.'), idx = +ps.pop(), list = listOf(ps.join('.')); list.splice(idx + 1, 0, JSON.parse(JSON.stringify(list[idx]))); render(); changed(); return; }
    const tp = t.closest('[data-pick="tile"]'); if (tp && ctx.pickTile) { ctx.pickTile(ch => { setArg(tp.dataset.p, +tp.dataset.i, ch); render(); changed(); }); return; }
    const nw = t.closest('[data-new]'); if (nw && !drag) { addNew(nw.dataset.new); render(); changed(); }
  });
  const setArg = (p, i, v) => { const ps = p.split('.'); const o = ps[ps.length - 1] === 'hat' ? sc.stacks[+ps[0]].hat : get(p); if (!o) return; o.args = o.args || []; o.args[i] = v; };
  root.addEventListener('input', e => { const f = e.target.closest('[data-p]'); if (!f) return; setArg(f.dataset.p, +f.dataset.i, f.value); if (f.tagName === 'INPUT') f.style.width = `calc(${Math.max(2, Math.min(18, f.value.length + 1))}ch + 18px)`; changed(); });
  root.addEventListener('change', e => { const ex = e.target.closest('[data-act="example"]'); if (ex && ex.value) { sc.js = (sc.js.trim() ? sc.js.trimEnd() + '\n\n' : '') + JS_EXAMPLES[ex.value] + '\n'; render(); changed(); } });
  root.addEventListener('keydown', e => e.stopPropagation());
  function addNew(t) {
    const d = B[t];
    if (d.hat) { sc.stacks.push({ id: Math.random().toString(36).slice(2, 8), hat: { type: t, args: (d.args || []).map(a => a.d) }, body: [] }); return; }
    if (!sc.stacks.length) sc.stacks.push({ id: 's1', hat: { type: 'start', args: [] }, body: [] });
    sc.stacks[sc.stacks.length - 1].body.push(blank(t));
  }
  // drag & drop: palette → workspace, and moving blocks around (pointer events, works with touch)
  root.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('input,select,button.bk-tile,.bk-x,.bk-dup')) return;
    const src = e.target.closest('[data-new]') || e.target.closest('.bk-grip');
    if (!src) return;
    const blk = src.closest('[data-new]') || src.closest('.bk[data-path]'); if (!blk) return;
    const sx = e.clientX, sy = e.clientY; let ghost = null, over = null;
    const move = ev => {
      if (!ghost) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; drag = true; ghost = blk.cloneNode(true); ghost.classList.add('bk-ghost'); document.body.appendChild(ghost); blk.classList.add('bk-dragging'); }
      ghost.style.left = ev.clientX + 8 + 'px'; ghost.style.top = ev.clientY + 4 + 'px';
      ghost.hidden = true; const el = document.elementFromPoint(ev.clientX, ev.clientY); ghost.hidden = false;
      if (over) over.classList.remove('on'); over = null;
      const tb = el && el.closest('.bk[data-path], .bk-drop, .bk-ws'); if (!tb) return;
      if (tb.classList.contains('bk-drop')) over = tb; else if (tb.matches('.bk[data-path]')) over = tb; else over = tb;
      over.classList.add('on');
    };
    const up = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      blk.classList.remove('bk-dragging'); if (over) over.classList.remove('on');
      if (!ghost) return; ghost.remove(); setTimeout(() => drag = null, 0);
      if (!over) return;
      const isNew = !!blk.dataset.new, item = isNew ? null : get(blk.dataset.path);
      if (isNew && B[blk.dataset.new].hat) { addNew(blk.dataset.new); render(); changed(); return; }
      let lp, at;
      if (over.classList.contains('bk-drop')) { lp = over.dataset.list; at = +over.dataset.at; }
      else if (over.matches('.bk[data-path]')) { const ps = over.dataset.path.split('.'); at = +ps.pop() + 1; lp = ps.join('.'); }
      else { if (!sc.stacks.length) sc.stacks.push({ id: 's1', hat: { type: 'start', args: [] }, body: [] }); lp = (sc.stacks.length - 1) + '.body'; at = 1e9; }
      if (!isNew && (lp + '.').startsWith(blk.dataset.path + '.')) return;   // into itself
      const moving = isNew ? blank(blk.dataset.new) : item;
      if (!isNew) { const ps = blk.dataset.path.split('.'), idx = +ps.pop(), from = ps.join('.'); const fromList = listOf(from); if (from === lp && idx < at) at--; fromList.splice(idx, 1); }
      const list = listOf(lp); if (!list) return; list.splice(Math.min(at, list.length), 0, moving);
      render(); changed();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  render();
  return { render };
}

window.MakerScripts = { BLOCKS: B, CATS, compile, toUserJs, host, editor, expr, WORKER_SRC };
})();

/* SanjivramOS shared effects and frame pacing — load this BEFORE kit.js and the game's own script.
   SJFX.theme        'ny2027' or 'classic' (set by the desktop: Settings → Themes; localStorage 'sj.theme')
   SJFX.low          true in Low-End Mode (Settings → Performance: localStorage 'sj.perf' = 'auto' | 'low' | 'high')
   SJFX.confetti(x, y) / SJFX.firework(x, y) / SJFX.celebrate() / SJFX.popup(text, x, y) / SJFX.shake(px) / SJFX.flash(colour)
   SJFX.pause() / SJFX.resume()
   SJFX.streak(ctx, obj, x, y, r, colour, k)   motion blur: call it just before drawing something that moves; it smears obj along its path
   SJFX.speedLines(ctx, x, y, w, h, vx, vy, a)  thin lines rushing past while the camera is fast
   <script src="…/fx.js" data-ownshake>  the game moves its own camera on a hit: the layer never shakes or flashes the picture as well
   <script src="…/fx.js" data-pause>   adds a pause button (for games without their own)
   <script src="…/fx.js" data-cap60>   for games that move a fixed amount per frame: never faster than 60 frames a second
   <script src="…/fx.js" data-crisp>     sharp picture: the game keeps drawing in its own small coordinates (say 480 × 720), the canvas behind it
                                         gets the real pixels of the screen (at most 2.4 million). data-crisp="fit": also sizes it to its box
   Every effect shares one canvas, one frame loop (which stops when nothing is moving) and a fixed-size particle pool. */
(() => {
  'use strict';
  if (window.SJFX) return;
  const me = document.currentScript, LS = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const online = /[?&](vs|join|online)=/.test(location.search);

  /* ---------- settings shared with the desktop (same origin, so changes arrive live through 'storage') ---------- */
  const weak = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  let perf = LS('sj.perf') || 'auto', slow = false;
  // not chosen yet: the New Year look switches itself on from 26 December to 7 January; a choice in Settings always wins
  const season = () => { const d = new Date(), m = d.getMonth(), n = d.getDate(); return (m === 11 && n >= 26) || (m === 0 && n <= 7) ? 'ny2027' : 'classic'; };
  const themeOf = v => v === 'ny2027' || v === 'classic' ? v : season();
  let theme = themeOf(LS('sj.theme'));
  const isLow = () => perf === 'low' || (perf !== 'high' && (weak || slow));
  const subs = new Set();
  function changed() {
    const r = document.documentElement; r.classList.toggle('sj-low', isLow()); r.classList.toggle('sj-ny', theme === 'ny2027');
    for (const f of subs) try { f(FX); } catch (e) { console.warn(e); }
  }
  addEventListener('storage', e => {
    if (e.key === 'sj.perf') { perf = e.newValue || 'auto'; slow = false; changed(); }
    if (e.key === 'sj.theme') { theme = themeOf(e.newValue); changed(); }
  });

  /* ---------- one frame driver for the whole page: pausing, a 60 fps cap where it is needed, slow-device detection ---------- */
  const nativeRAF = window.requestAnimationFrame.bind(window), CAP = me && me.hasAttribute('data-cap60'), OWN = !!(me && me.hasAttribute('data-ownshake')), trails = new WeakMap(), slides = new Map();
  let queue = new Map(), running = null, nextId = 1, armed = false, paused = false, lastRun = 0, lastTick = 0, slowT = 0, okT = 0, frameNo = 0;
  /* Even time steps. The browser's frame times wobble by a millisecond or so, and a game that steps its physics at exactly
     1/60 s then does 0 steps in one frame and 2 in the next (up to a fifth of all frames), which looks like stutter at a full
     60 fps. Every callback gets a clock that advances by whole screen refreshes instead and stays close to the real time. */
  const RATES = [30, 48, 50, 60, 72, 75, 90, 96, 100, 120, 144, 165, 240], gaps = new Float64Array(15), sorted = new Float64Array(15);
  let gapN = 0, clock = 0, rawT = 0, period = 0;
  function even(t) {
    const gap = t - rawT; rawT = t;
    if (!clock || gap <= 0 || gap > 100) return clock = Math.max(t, clock);
    gaps[gapN++ % 15] = gap;
    if (gapN >= 15 && gapN % 15 === 0) { sorted.set(gaps); sorted.sort(); const m = sorted[7]; period = 0; for (const r of RATES) if (Math.abs(m * r / 1000 - 1) < 0.045) period = 1000 / r + 0.0004; }   // the tiny extra keeps rounding from ever missing a step
    if (!period) return clock = Math.max(t, clock);
    clock += Math.max(1, Math.round(gap / period)) * period;
    const off = t - clock; if (Math.abs(off) > period * 1.5) clock = Math.max(t, clock - period * 0.9); else if (Math.abs(off) > period * 0.6) clock += off > 0 ? 0.05 : -0.05;
    return clock;
  }
  const arm = () => { if (!armed) { armed = true; nativeRAF(drive); } };
  function drive(t) {
    armed = false;
    if (paused) return;                       // callbacks wait in the queue until resume()
    if ((CAP || isLow()) && t - lastRun < 1000 / 60 - 3) { arm(); return; }
    const gap = t - lastTick; lastTick = t; lastRun = t;
    // Auto: about 3 seconds under 40 fps switches to Low-End Mode for this visit (long gaps are tab switches, not slowness)
    if (perf === 'auto' && !slow && gap > 0 && gap < 250) { if (gap > 25) slowT += gap; else okT += gap; if (slowT + okT > 5000) { if (slowT > 3000) { slow = true; changed(); } slowT = okT = 0; } }
    running = queue; queue = new Map(); const now = even(t); frameNo++;
    for (const [id, f] of running) if (running.has(id)) { try { f(now); } catch (e) { if (window.reportError) reportError(e); else setTimeout(() => { throw e; }); } }
    running = null;
    if (queue.size) arm();
  }
  window.requestAnimationFrame = f => { const id = nextId++; queue.set(id, f); if (!paused) arm(); return id; };
  window.cancelAnimationFrame = id => { queue.delete(id); if (running) running.delete(id); };

  /* ---------- sharp canvases: the game's main canvas (#c or #cv) in screen pixels, transparent to the game ---------- */
  function sharpen(cv, c) {
    const P = HTMLCanvasElement.prototype, W = Object.getOwnPropertyDescriptor(P, 'width'), H = Object.getOwnPropertyDescriptor(P, 'height'), C = CanvasRenderingContext2D.prototype, B = Object.getOwnPropertyDescriptor(C, 'shadowBlur');
    const fit = me.getAttribute('data-crisp') === 'fit'; let lw = W.get.call(cv), lh = H.get.call(cv), kx = 1, ky = 1;
    const base = () => C.setTransform.call(c, kx, 0, 0, ky, 0, 0);
    function apply(force) {
      if (fit && cv.parentElement && lw && lh) { const b = cv.parentElement, cs = getComputedStyle(b), bw = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bh = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), s = Math.min(bw / lw, bh / lh); if (s > 0.05) { cv.style.width = Math.floor(lw * s) + 'px'; cv.style.height = Math.floor(lh * s) + 'px'; cv.style.margin = 'auto'; } }
      const want = isLow() || !lw || !lh ? 1 : Math.max(1, Math.min(3, cv.clientWidth * (window.devicePixelRatio || 1) / lw, Math.sqrt(2.4e6 / (lw * lh)))), w = Math.round(lw * want), h = Math.round(lh * want);
      if (!force && W.get.call(cv) === w && H.get.call(cv) === h) return;
      W.set.call(cv, w); H.set.call(cv, h); kx = w / lw || 1; ky = h / lh || 1; base(); if (!force) cv.dispatchEvent(new Event('sjcrisp'));   // games that only draw after a move redraw on this
    }
    Object.defineProperty(cv, 'width', { configurable: true, get: () => lw, set: v => { lw = v | 0; apply(true); } });
    Object.defineProperty(cv, 'height', { configurable: true, get: () => lh, set: v => { lh = v | 0; apply(true); } });
    c.setTransform = (a, b, cc, d, e, f) => { if (a && typeof a === 'object') ({ a, b, c: cc, d, e, f } = a); if (a === undefined) return base(); C.setTransform.call(c, a * kx, b * ky, cc * kx, d * ky, e * kx, f * ky); };
    c.resetTransform = base;
    Object.defineProperty(c, 'shadowBlur', { get: () => B.get.call(c) / kx, set: v => B.set.call(c, v * kx) });   // the browser measures blur in real pixels
    apply(true); subs.add(() => apply()); addEventListener('resize', () => apply());
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => apply()); ro.observe(cv); if (fit && cv.parentElement) ro.observe(cv.parentElement); }
  }
  if (me && me.hasAttribute('data-crisp')) {
    const get = HTMLCanvasElement.prototype.getContext, seen = new WeakSet();
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = get.call(this, type, ...a); if (type === '2d' && c && this.isConnected && /^cv?$/.test(this.id) && !seen.has(this)) { seen.add(this); sharpen(this, c); } return c; };
  }

  /* ---------- pause ---------- */
  let panel = null, btn = null;
  const KEYS = ['keydown', 'keyup', 'keypress'];
  // the frame loop is stopped while paused, so a controller is read by a slow timer here: A, B or Start goes on
  let padT = 0;
  function watchPad() { clearInterval(padT); let up = false; padT = setInterval(() => { const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!p) return; const down = [0, 1, 9].some(i => p.buttons[i] && p.buttons[i].pressed); if (!down) up = true; else if (up) FX.resume(); }, 80); }
  const eat = e => { if (e.type === 'keydown' && !e.repeat && /^(KeyP|Escape|Enter|Space)$/.test(e.code)) FX.resume(); e.stopImmediatePropagation(); e.preventDefault(); };
  function buildPanel() {
    panel = document.createElement('div'); panel.className = 'sjfx-pause'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Game paused');
    panel.innerHTML = '<div><h2>Paused</h2><button data-a="resume">Resume</button><button data-a="restart">Restart</button><button data-a="sound"></button></div>';
    const label = () => { panel.querySelector('[data-a=sound]').textContent = window.SJG && SJG.muted ? 'Sound: off' : 'Sound: on'; };
    panel.addEventListener('click', e => { const a = e.target.dataset && e.target.dataset.a; if (a === 'resume') FX.resume(); if (a === 'restart') location.reload(); if (a === 'sound' && window.SJG) { SJG.mute(); label(); } });
    panel._label = label; document.body.appendChild(panel);
  }
  function css() {
    const s = document.createElement('style');
    s.textContent = `.sjfx-pause{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;background:rgba(5,9,22,.78);color:#fff;font:600 16px/1.3 system-ui,sans-serif}
.sjfx-pause[hidden]{display:none}.sjfx-pause>div{display:grid;gap:10px;width:min(280px,80vw);padding:22px;border-radius:18px;background:#0f1730;border:1px solid rgba(255,255,255,.14);text-align:center}
.sjfx-pause h2{margin:0 0 6px;font:800 26px system-ui,sans-serif;color:#fff}.sjfx-pause button{min-height:48px;border:0;border-radius:12px;background:rgba(255,255,255,.1);color:#fff;font:inherit;cursor:pointer}
.sjfx-pause button[data-a=resume]{background:#2563eb}.sj-ny .sjfx-pause>div{border-color:#d9b36a}.sj-ny .sjfx-pause h2{color:#f4dda6}.sj-ny .sjfx-pause button[data-a=resume]{background:#e0b760;color:#0a1128}
.sjfx-pbtn{position:fixed;right:max(4px,env(safe-area-inset-right));top:36%;z-index:2147483100;width:40px;height:40px;padding:0;border:0;border-radius:12px;background:rgba(8,12,28,.5);color:#fff;font:700 15px/40px system-ui;opacity:.6;cursor:pointer;touch-action:manipulation}
.sjfx-pbtn[hidden],.sjfx-modes[hidden]{display:none}
.sjfx-modes{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:60;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:max-content;max-width:94vw}
@media (max-width:700px){.sjfx-modes{bottom:calc(60px + env(safe-area-inset-bottom))}}   /* above the Online button in the corner */
.sjfx-modes button{min-height:44px;padding:8px 16px;border-radius:99px;border:1.5px solid rgba(255,255,255,.35);background:rgba(15,23,42,.86);color:#f1f5f9;font:600 14px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.sjfx-modes button[aria-pressed=true]{background:#f4d58d;border-color:#f4d58d;color:#141d42}
.sjfx-modes button:focus-visible{outline:3px solid #8be9fd;outline-offset:2px}
.sjfx-pbtn:hover,.sjfx-pbtn:focus-visible{opacity:1}
.sjfx-pop{position:fixed;z-index:2147483050;pointer-events:none;transform:translate(-50%,-50%);font:900 26px/1 system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.45),0 0 14px rgba(0,0,0,.4);white-space:nowrap}.sj-ny .sjfx-pop{color:#f7dfa3}
.sjfx-flash{position:fixed;inset:0;z-index:2147483040;pointer-events:none;opacity:0}
.sj-ny body::after{content:"";position:fixed;inset:0;z-index:2147482900;pointer-events:none;background:linear-gradient(180deg,rgba(224,183,96,.20),transparent 7%),radial-gradient(120% 60% at 50% 104%,rgba(103,232,249,.13),transparent 60%);border-top:2px solid rgba(224,183,96,.75)}
.sj-low *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}`;
    document.head.appendChild(s);
  }

  /* ---------- particles: a fixed pool drawn on one canvas ---------- */
  const MAX = 220, F = 9, P = new Float32Array(MAX * F), COL = new Array(MAX).fill('#fff');   // x y vx vy life max size spin kind(0 spark, 1 confetti)
  const NY = ['#f7dfa3', '#e0b760', '#fff7e0', '#67e8f9', '#a5f3fc'], PARTY = ['#f43f5e', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#fb923c'];
  let head = 0, alive = 0, cv = null, g = null, last = 0, busy = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pal = () => theme === 'ny2027' ? NY : PARTY, count = n => still.matches ? 0 : isLow() ? Math.ceil(n * 0.35) : n;
  function put(x, y, vx, vy, life, size, kind, col) { const i = head; head = (head + 1) % MAX; P.set([x, y, vx, vy, life, life, size, Math.random() * 6.28, kind], i * F); COL[i] = col; }
  function wake() {
    if (!document.body) return;
    if (!cv) { cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;margin:0;border:0;border-radius:0;background:none;box-shadow:none;transform:none;pointer-events:none;z-index:2147483045'; g = cv.getContext('2d'); }
    if (!cv.isConnected) document.body.appendChild(cv);
    if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    if (!busy) { busy = true; last = 0; window.requestAnimationFrame(step); }
  }
  function step(t) {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t; g.clearRect(0, 0, cv.width, cv.height); alive = 0;
    const dragS = Math.pow(0.25, dt), dragC = Math.pow(0.45, dt);
    for (let i = 0; i < MAX; i++) {
      const o = i * F; if (P[o + 4] <= 0) continue; alive++; P[o + 4] -= dt;
      const conf = P[o + 8] === 1, drag = conf ? dragC : dragS; P[o + 2] *= drag; P[o + 3] = P[o + 3] * drag + (conf ? 420 : 150) * dt; P[o] += P[o + 2] * dt; P[o + 1] += P[o + 3] * dt; P[o + 7] += dt * 7;
      g.globalAlpha = Math.max(0, Math.min(1, P[o + 4] / P[o + 5] * 1.8)); g.fillStyle = COL[i]; const s = P[o + 6];
      if (conf) { const w = s * Math.abs(Math.cos(P[o + 7])) + 1; g.fillRect(P[o] - w / 2, P[o + 1] - s / 2, w, s); }
      else { const l = Math.min(3, Math.hypot(P[o + 2], P[o + 3]) / 90) + 1; g.fillRect(P[o] - s / 2, P[o + 1] - s / 2, s, s * l); }
    }
    g.globalAlpha = 1;
    if (alive || timers) window.requestAnimationFrame(step); else { busy = false; cv.remove(); }   // no idle loop, no idle layer
  }
  let timers = 0, lastParty = 0, lastShake = 0, lastFlash = 0;
  const later = (ms, f) => { timers++; setTimeout(() => { timers--; f(); }, ms); };

  const FX = window.SJFX = {
    get theme() { return theme; }, get ny() { return theme === 'ny2027'; }, get low() { return isLow(); }, get perf() { return perf; }, get paused() { return paused; },
    /** f(SJFX) runs now and whenever the theme or performance mode changes */
    watch(f) { subs.add(f); try { f(FX); } catch (e) { console.warn(e); } return () => subs.delete(f); },
    confetti(x = innerWidth / 2, y = innerHeight * 0.35, n = 46) { n = count(n); if (!n) return; const c = pal(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 120 + Math.random() * 420; put(x, y, Math.cos(a) * v, Math.sin(a) * v - 180, 1.3 + Math.random() * 0.9, 6 + Math.random() * 6, 1, c[i % c.length]); } wake(); },
    firework(x = innerWidth * (0.2 + Math.random() * 0.6), y = innerHeight * (0.15 + Math.random() * 0.3), n = 54) { n = count(n); if (!n) return; const c = pal(), k = (Math.random() * c.length) | 0, ring = Math.random() < 0.35; for (let i = 0; i < n; i++) { const a = i / n * 6.283, v = ring ? 330 : 120 + Math.random() * 300; put(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.9 + Math.random() * 0.6, 3, 0, c[(k + (i % 5 === 0 ? 1 : 0)) % c.length]); } wake(); },
    /** a win or a record: a few fireworks and confetti (at most one party every 1.5 s) */
    celebrate(big = true) { const now = performance.now(); if (now - lastParty < 1500) return; lastParty = now; FX.confetti(); if (big) for (let i = 0; i < (isLow() ? 1 : 3); i++) later(150 + i * 260, () => FX.firework()); },
    popup(text, x = innerWidth / 2, y = innerHeight * 0.3) {
      if (!document.body) return; const e = document.createElement('div'); e.className = 'sjfx-pop'; e.textContent = text; e.style.left = x + 'px'; e.style.top = y + 'px'; document.body.appendChild(e);
      if (!e.animate) { setTimeout(() => e.remove(), 900); return; }
      e.animate([{ opacity: 0, transform: 'translate(-50%,-30%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%,-55%) scale(1.08)', offset: 0.2 }, { opacity: 1, transform: 'translate(-50%,-70%) scale(1)', offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,-120%) scale(1)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => e.remove();
    },
    /** a short damped swing of the game picture (compositor only). The picture is scaled up a hair so its edges never show. */
    shake(px = 5) {
      const now = performance.now(); if (OWN || now - lastShake < 320 || isLow() || still.matches) return; lastShake = now; px = Math.min(px, 5);
      let el = null, best = 0; for (const c of document.querySelectorAll('canvas')) if (c !== cv) { const a = c.clientWidth * c.clientHeight; if (a > best) { best = a; el = c; } }
      if (!el || !el.animate) return; const k = [], z = 1 + px * 2 / Math.max(200, el.clientWidth), ang = Math.random() * 6.28;
      for (let i = 0; i <= 12; i++) { const u = i / 12, d = px * (1 - u) * (1 - u) * Math.sin(u * 15.7); k.push({ translate: `${(Math.cos(ang) * d).toFixed(2)}px ${(Math.sin(ang) * d).toFixed(2)}px`, scale: String(1 + (z - 1) * (1 - u)) }); }
      el.animate(k, { duration: 260 });
    },
    /** a coloured glow around the edge of the screen: the middle, where you are looking, stays clear */
    flash(col = '#fff', k = 0.28) { const now = performance.now(); if (OWN || now - lastFlash < 260 || isLow() || still.matches || !document.body) return; lastFlash = now; const e = document.createElement('div'); e.className = 'sjfx-flash'; e.style.background = `radial-gradient(ellipse at center,transparent 52%,${col})`; document.body.appendChild(e); if (e.animate) e.animate([{ opacity: Math.min(1, k * 2.4) }, { opacity: 0 }], { duration: 320, easing: 'ease-out' }).onfinish = () => e.remove(); else e.remove(); },
    /** Motion blur for canvas games. The smear follows the path obj really took (up to 4 frames), in whatever coordinates the game draws in,
        so a moving camera does not smear things that stand still. Jumps (respawns, wrapping round the screen) are left out. k: strength. */
    streak(c, obj, x, y, r, col = '#fff', k = 1) {
      if (isLow() || still.matches || !obj) return;
      let h = trails.get(obj); if (!h) trails.set(obj, h = { p: new Float32Array(10), n: 0, f: -9 });
      const p = h.p, far = Math.max(r * 9, 90);
      if (frameNo - h.f > 2 || (h.n && Math.hypot(x - p[0], y - p[1]) > far)) h.n = 0;
      if (frameNo !== h.f || !h.n) { p.copyWithin(2, 0, 8); p[0] = x; p[1] = y; h.n = Math.min(5, h.n + 1); h.f = frameNo; }
      if (h.n < 2) return;
      const n = h.n, dx = p[0] - p[(n - 1) * 2], dy = p[1] - p[(n - 1) * 2 + 1]; if (dx * dx + dy * dy < r * r * 0.5) return;   // slow: nothing to blur
      const a0 = c.globalAlpha; c.save(); c.fillStyle = col;
      for (let i = n - 1; i > 0; i--) {   // tapered pieces, faint at the tail
        const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[i * 2 - 2], by = p[i * 2 - 1], l = Math.hypot(bx - ax, by - ay); if (l < 0.01) continue;
        const nx = -(by - ay) / l, ny = (bx - ax) / l, ra = r * (1 - i / n) * 0.95, rb = r * (1 - (i - 1) / n) * 0.95;
        c.globalAlpha = a0 * Math.min(1, 0.42 * k * (1 - (i - 1) / n));
        c.beginPath(); c.moveTo(ax + nx * ra, ay + ny * ra); c.lineTo(bx + nx * rb, by + ny * rb); c.lineTo(bx - nx * rb, by - ny * rb); c.lineTo(ax - nx * ra, ay - ny * ra); c.fill();
      }
      c.restore();
    },
    /** Sliding for board games that draw after each move: [x, y] = SJFX.slide('hero', x, y, draw) gives where to draw the piece now,
        and calls draw again every frame until it has arrived. Far jumps (a new level) are not slid. */
    slide(key, x, y, redraw, ms = 110, far = 70) {
      const now = performance.now(); let q = slides.get(key); if (!q) slides.set(key, q = { fx: x, fy: y, x, y, t: -1e9 });
      const e = () => { const u = Math.min(1, (now - q.t) / ms), k = 1 - (1 - u) * (1 - u) * (1 - u); return [q.fx + (q.x - q.fx) * k, q.fy + (q.y - q.fy) * k, u]; };
      if (q.x !== x || q.y !== y) { const [cx, cy] = e(); const jump = Math.hypot(x - q.x, y - q.y) > far || still.matches; q.fx = jump ? x : cx; q.fy = jump ? y : cy; q.x = x; q.y = y; q.t = jump ? -1e9 : now; }
      const r = e(); if (r[2] < 1 && !slides.busy) { slides.busy = true; window.requestAnimationFrame(() => { slides.busy = false; redraw(); }); }
      return r;
    },
    /** v in units per second; nothing is drawn below about 380 */
    speedLines(c, x, y, w, h, vx, vy, a = 1) {
      const v = Math.hypot(vx, vy), q = Math.min(1, (v - 380) / 700); if (q <= 0 || isLow() || still.matches) return;
      const ux = vx / v, uy = vy / v, len = 26 + q * 90, t = performance.now() / 1000; c.save(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.lineCap = 'round'; c.globalAlpha = 0.26 * q * a; c.beginPath();
      for (let i = 0; i < 14; i++) { const s = i * 0.618034 % 1, px = x + ((s * w - ux * v * t * (0.8 + s * 0.5)) % w + w) % w, py = y + ((((i * 0.381966) % 1) * h - uy * v * t * (0.8 + s * 0.5)) % h + h) % h; c.moveTo(px, py); c.lineTo(px - ux * len, py - uy * len); }
      c.stroke(); c.restore();
    },
    pause() { if (paused || online) return false; paused = true; if (!panel) buildPanel(); panel._label(); panel.hidden = false; if (document.pointerLockElement) document.exitPointerLock(); for (const k of KEYS) addEventListener(k, eat, true); panel.querySelector('button').focus({ preventScroll: true }); watchPad(); return true; },
    themeOf,
    /** Game modes: a row of buttons near the bottom of the start and game-over screens. const M = SJFX.modes('stack', { classic: 'Classic', swift: 'Swift' }, onChange);
        M.value is the chosen id (remembered on this device; online races always play the first one); call M.show(true / false) every frame, it only acts on a change. */
    modes(id, list, onChange) {
      const ids = Object.keys(list), saved = LS('sj.mode.' + id), M = { value: !online && ids.includes(saved) ? saved : ids[0], show() {} };
      if (online) return M;
      const row = document.createElement('div'); row.className = 'sjfx-modes'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Game mode'); row.hidden = true;
      row.innerHTML = ids.map(k => `<button type="button" data-m="${k}">${list[k]}</button>`).join('');
      const mark = () => row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === M.value));
      row.addEventListener('pointerdown', e => e.stopPropagation());
      row.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; M.value = b.dataset.m; try { localStorage.setItem('sj.mode.' + id, M.value); } catch {} mark(); b.blur(); if (onChange) onChange(M.value); });
      mark(); document.body.appendChild(row); M.show = on => { if (row.hidden === on) row.hidden = !on; }; return M;
    },
    resume() { if (!paused) return; clearInterval(padT); paused = false; clock = 0; panel.hidden = true; for (const k of KEYS) removeEventListener(k, eat, true); lastTick = 0; if (queue.size) arm(); },
  };

  function ready() {
    css(); changed();
    if (me && me.hasAttribute('data-pause') && !online) {
      btn = document.createElement('button'); btn.className = 'sjfx-pbtn'; btn.textContent = '❚❚'; btn.title = 'Pause (P)'; btn.setAttribute('aria-label', 'Pause');
      for (const t of ['pointerdown', 'touchstart', 'mousedown']) btn.addEventListener(t, e => e.stopPropagation());
      // out of the way while a menu, panel or HUD box is under it
      const clear = () => { if (paused || document.hidden) return; const c0 = document.querySelector('canvas'), cr = c0 && c0.getBoundingClientRect(); btn.style.top = cr && cr.top > 100 && cr.width > innerWidth * 0.6 ? '10px' : '';   // a wide game on a tall phone: use the free space above it
        const r = btn.hidden ? null : btn.getBoundingClientRect(), x = r ? r.left + 20 : innerWidth - 26, y = r ? r.top + 20 : innerHeight * 0.36 + 20; btn.style.pointerEvents = 'none'; const el = document.elementFromPoint(x, y); btn.style.pointerEvents = ''; btn.hidden = !!el && el !== btn && !/^(CANVAS|BODY|HTML)$/.test(el.tagName) && !!el.closest('.panel,.ov,.menu,[id*=menu i],[class*=overlay i],[id*=over i],dialog,.card,button'); };
      setInterval(clear, 500); setTimeout(clear, 60);
      btn.onclick = e => { e.stopPropagation(); btn.blur(); FX.pause(); }; document.body.appendChild(btn);
      addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && !paused && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) FX.pause(); });
      document.addEventListener('visibilitychange', () => { if (document.hidden) FX.pause(); });
    }
  }
  if (document.body) ready(); else addEventListener('DOMContentLoaded', ready);
  /* The kit's "Online" button sits in the bottom-left corner: step aside while a game control is under it */
  setInterval(() => {
    const b = document.querySelector('.sjv-btn'); if (!b || document.hidden) return;
    b.style.pointerEvents = 'none'; const r = b.getBoundingClientRect(), y = r.top + r.height / 2;
    const hit = [r.left + 6, r.left + r.width / 2, r.right - 6].some(x => { const e = document.elementFromPoint(x, y); return e && e.closest('button,[role=button],.pad,.stick,[class*=touch i],[id*=touch i],[id*=joy i]'); });
    b.style.pointerEvents = hit ? 'none' : ''; b.style.opacity = hit ? '0' : '';
  }, 700);
})();

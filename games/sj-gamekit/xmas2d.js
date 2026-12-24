/* Seasonal decorations for 2D games, drawn over the game (never blocks clicks).
   Christmas (December, or localStorage 'sj-xmas' = 'on'; Shift+X switches it): falling snow and a snowman in the corner.
   New Year 2027 theme (SJFX.ny, load fx.js first): slow gold and ice-blue sparkles instead.
   Moves by time, not by frame; the loop stops and the canvas goes away while nothing is shown. */
(function () {
  'use strict';
  const stored = () => { try { return localStorage.getItem('sj-xmas'); } catch { return null; } };
  const ny = () => !!(window.SJFX && SJFX.ny), low = () => !!(window.SJFX && SJFX.low);
  let on = (stored() || (new Date().getMonth() === 11 ? 'on' : 'off')) === 'on', cv = null, ctx, flakes = [], raf = 0, last = 0;
  const shown = () => ny() || on;
  function size() { if (cv) { cv.width = innerWidth; cv.height = innerHeight; } }
  function start() {
    if (raf || !document.body) return;
    if (!cv) { cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;margin:0;border:0;border-radius:0;background:none;box-shadow:none;transform:none;pointer-events:none;z-index:2147482800'; ctx = cv.getContext('2d'); addEventListener('resize', size); }
    document.body.appendChild(cv); size(); last = 0;
    flakes = Array.from({ length: low() ? 18 : ny() ? 30 : 50 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1 + Math.random() * 2.2, k: Math.random() * 6 }));
    raf = requestAnimationFrame(loop);
  }
  function loop(t) {
    raf = 0; if (!shown()) { cv.remove(); return; }
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0, W = cv.width, H = cv.height, gold = ny(); last = t;
    ctx.clearRect(0, 0, W, H);
    flakes.forEach((f, i) => {
      f.y += f.r * (gold ? 14 : 30) * dt; f.x += Math.sin(t / 900 + f.k) * 21 * dt; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      ctx.fillStyle = gold ? (i % 3 ? '#f4d58d' : '#8be9fd') : '#fff'; ctx.globalAlpha = gold ? 0.25 + 0.5 * Math.abs(Math.sin(t / 700 + f.k * 3)) : 0.8;
      if (gold) { const s = f.r * 1.5; ctx.beginPath(); ctx.moveTo(f.x, f.y - s * 1.7); ctx.lineTo(f.x + s * 0.5, f.y); ctx.lineTo(f.x, f.y + s * 1.7); ctx.lineTo(f.x - s * 0.5, f.y); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    });
    ctx.globalAlpha = 1; if (!gold && W > 640) snowman(34, H - 22);   // on a phone the corner belongs to the buttons
    raf = requestAnimationFrame(loop);
  }
  function snowman(x, y) {
    const box = (c, a, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, h); };
    ctx.fillStyle = '#f8fafc'; for (const [dy, r] of [[0, 16], [-24, 12], [-42, 9]]) { ctx.beginPath(); ctx.arc(x, y + dy, r, 0, 7); ctx.fill(); }
    box('#dc2626', -11, -33, 22, 4); box('#111827', -9, -52, 18, 3); box('#111827', -6, -63, 12, 11); box('#111827', -4, -45, 2, 2); box('#111827', 2, -45, 2, 2);
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(x, y - 42); ctx.lineTo(x + 10, y - 40); ctx.lineTo(x, y - 38); ctx.fill();
  }
  const sync = () => { if (shown()) start(); };
  addEventListener('keydown', e => { if (e.code === 'KeyX' && e.shiftKey) { on = !on; try { localStorage.setItem('sj-xmas', on ? 'on' : 'off'); } catch {} sync(); } });
  const init = () => { if (window.SJFX) SJFX.watch(sync); else sync(); };
  if (document.body) init(); else addEventListener('DOMContentLoaded', init);
})();

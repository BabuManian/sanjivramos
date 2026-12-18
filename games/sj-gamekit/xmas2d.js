/* Christmas for 2D games: falling snow over the game and a snowman peeking in from the corner.
   On in December (or when localStorage 'sj-xmas' is 'on'); press Shift+X to switch it on/off. Never blocks clicks. */
(function () {
  'use strict';
  const get = () => { try { const v = localStorage.getItem('sj-xmas'); if (v) return v === 'on'; } catch {} return new Date().getMonth() === 11; };
  let on = get(), cv, ctx, flakes = [], raf = 0;
  function start() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
    document.body.appendChild(cv); ctx = cv.getContext('2d');
    const size = () => { cv.width = innerWidth; cv.height = innerHeight; }; size(); addEventListener('resize', size);
    flakes = Array.from({ length: 80 }, () => [Math.random() * innerWidth, Math.random() * innerHeight, 1 + Math.random() * 2.4, Math.random() * 6]);
    const loop = t => {
      raf = requestAnimationFrame(loop); if (!on) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
      const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) { f[1] += f[2] * 0.5; f[0] += Math.sin(t / 900 + f[3]) * 0.35; if (f[1] > H + 4) { f[1] = -4; f[0] = Math.random() * W; } ctx.beginPath(); ctx.arc(f[0], f[1], f[2], 0, 7); ctx.fill(); }
      // a little snowman in the bottom-left corner
      const x = 34, y = H - 22, k = Math.min(1, W / 700);
      ctx.save(); ctx.globalAlpha = 0.95; ctx.fillStyle = '#f8fafc';
      for (const [dy, r] of [[0, 16], [-24, 12], [-42, 9]]) { ctx.beginPath(); ctx.arc(x, y + dy * k, r * k, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#dc2626'; ctx.fillRect(x - 11 * k, y - 33 * k, 22 * k, 4 * k);
      ctx.fillStyle = '#111827'; ctx.fillRect(x - 9 * k, y - 52 * k, 18 * k, 3 * k); ctx.fillRect(x - 6 * k, y - 63 * k, 12 * k, 11 * k); ctx.fillRect(x - 4 * k, y - 45 * k, 2 * k, 2 * k); ctx.fillRect(x + 2 * k, y - 45 * k, 2 * k, 2 * k);
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.moveTo(x, y - 42 * k); ctx.lineTo(x + 10 * k, y - 40 * k); ctx.lineTo(x, y - 38 * k); ctx.fill(); ctx.restore();
    };
    raf = requestAnimationFrame(loop);
  }
  addEventListener('keydown', e => { if (e.code === 'KeyX' && e.shiftKey) { on = !on; try { localStorage.setItem('sj-xmas', on ? 'on' : 'off'); } catch {} if (on) start(); } });
  if (on) (document.body ? start() : addEventListener('DOMContentLoaded', start));
})();

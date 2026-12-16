/* SanjivramOS owner mod menu — only the OS owner (role "owner" / y8tireu) ever sees it.
   Opens with the 👑 button or the ` key (also F7). Every game gets the universal mods (game speed, freeze, FPS);
   a game adds its own with SJMod.add(section, items). Toggles and sliders are remembered per game.
   Item types: { t:'toggle', id, label, on(v) } · { t:'slider', id, label, min, max, step, value, fmt, on(v) }
               { t:'button', label, run() } · { t:'select', id, label, options:[[value,label]] | () => [...], value, on(v) }
   SJMod.ready → Promise<boolean> (is this the owner?) · SJMod.toast(text) · SJMod.OWNERS (usernames)
   Load it early (before the game's own scripts) so "game speed" can scale time from the first frame;
   SanjivramOS also adds it to its built-in games when the owner opens them. */
(function () {
  'use strict';
  if (window.SJMod) return;
  const OWNERS = ['y8tireu'];   // + anyone the owner gives mods to (server: /social/api/modders → me.mods)
  const GAME = (document.title || location.pathname.split('/').filter(Boolean).pop() || 'game').trim();
  const KEY = 'sjmod.' + location.pathname.replace(/[^\w]+/g, '_');
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  /* ---- time control (works for any game that uses requestAnimationFrame / performance.now / Date.now) ---- */
  const realNow = performance.now.bind(performance), realDate = Date.now, realRaf = window.requestAnimationFrame.bind(window);
  let scale = 1, frozen = false, base = realNow(), virt = base, dateOff = 0;
  const vnow = () => { const r = realNow(); virt += (r - base) * (frozen ? 0 : scale); base = r; return virt; };
  const setTime = () => {
    if (window.__sjTime) return; window.__sjTime = true;
    performance.now = vnow;
    Date.now = () => { const v = vnow(); return Math.round(realDate.call(Date) + (v - realNow()) + dateOff); };
    window.requestAnimationFrame = cb => realRaf(() => cb(vnow()));
  };
  if (saved.__speed && saved.__speed !== 1) { scale = saved.__speed; setTime(); }

  const S = {
    OWNERS, sections: [], isOwner: false, me: null,
    add(title, items) { const ex = S.sections.find(s => s.title === title); if (ex) ex.items.push(...items); else S.sections.push({ title, items }); S._apply(items); if (S.el && S.open) S.render(); return S; },
    toast(t) { const d = document.createElement('div'); d.className = 'sjmod-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); },
    get(id) { return saved[id]; },
    _apply(items) { for (const it of items) if ((it.t === 'toggle' || it.t === 'slider' || it.t === 'select') && it.id && saved[it.id] !== undefined && it.keep !== false) try { it.on(saved[it.id], true); } catch {} },
  };
  window.SJMod = S;

  /* ---- who is this? (the signed-in SanjivramOS account) ---- */
  S.ready = fetch('/social/api/me', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
    const me = j && j.me; S.me = me || null;
    S.realOwner = !!me && (me.role === 'owner' || OWNERS.includes(String(me.username || '').toLowerCase()));
    S.isOwner = S.realOwner || !!(me && me.mods);   // the owner, or someone the owner gave mods to
    if (S.realOwner) S.sections.push({ title: '👑 Give mods', items: [
      { t: 'button', label: '➕ Give mods to someone…', run: async () => { const u = prompt('Username to give mods to:'); if (!u) return; const j = await giveMods(u, true); S.toast(`👑 @${u.replace(/^@/, '')} has mods now (${j.modders.length} total)`); } },
      { t: 'select', label: 'Take mods away', placeholder: 'Pick someone…', options: () => (S._modders || []).map(m => [m.username, `${m.display || m.username} (@${m.username})`]), on: async v => { if (!v) return; if (!confirm(`Take mods away from @${v}?`)) return; await giveMods(v, false); S.toast(`@${v} no longer has mods`); } },
      { t: 'button', label: '📋 Who has mods?', run: async () => { await loadModders(); alert((S._modders || []).length ? 'People with mods:\n\n' + S._modders.map(m => `${m.display || m.username} (@${m.username})`).join('\n') : 'Nobody else has mods yet.'); } },
    ] });
    if (S.realOwner) loadModders();
    if (S.isOwner) (document.body ? mount() : addEventListener('DOMContentLoaded', mount));
    // games queue their mods with (window.SJModQ = window.SJModQ || []).push(S => S.add(...)) — works before or after this loads
    const q = Array.isArray(window.SJModQ) ? window.SJModQ : [];
    window.SJModQ = { push: f => { if (S.isOwner) try { f(S); } catch (e) { console.warn('[mods]', e); } } };
    q.forEach(f => window.SJModQ.push(f));
    return S.isOwner;
  }).catch(() => false);

  async function loadModders() { try { const r = await fetch('/social/api/modders', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) S._modders = (await r.json()).modders || []; } catch {} if (S.open) S.render(); }
  async function giveMods(username, on) {
    const r = await fetch('/social/api/modders', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: String(username).trim(), on }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || (r.status === 404 ? 'Run sanjivramos restart to turn this on.' : 'Error ' + r.status));
    S._modders = j.modders || []; if (S.open) S.render(); return j;
  }
  /* ---- universal mods ---- */
  let fpsEl = null, fpsOn = false, frames = 0, fpsT = realNow();
  const fpsLoop = () => { if (!fpsOn) return; frames++; const n = realNow(); if (n - fpsT > 500) { fpsEl.textContent = Math.round(frames * 1000 / (n - fpsT)) + ' FPS'; frames = 0; fpsT = n; } realRaf(fpsLoop); };
  S.sections.push({ title: '⏱ Everything', items: [
    { t: 'slider', id: '__speed', label: 'Game speed', min: 0.1, max: 4, step: 0.05, value: 1, fmt: v => v.toFixed(2) + '×', on: v => { scale = +v; if (v !== 1) setTime(); } },
    { t: 'toggle', id: '__freeze', label: 'Freeze time', keep: false, on: v => { setTime(); frozen = !!v; } },
    { t: 'toggle', id: '__fps', label: 'Show FPS', on: v => { fpsOn = !!v; if (!fpsEl) { fpsEl = document.createElement('div'); fpsEl.className = 'sjmod-fps'; (document.body || document.documentElement).appendChild(fpsEl); } fpsEl.hidden = !v; if (v) { frames = 0; fpsT = realNow(); realRaf(fpsLoop); } } },
    { t: 'button', label: 'Reset all mods', run: () => { saved = {}; save(); scale = 1; frozen = false; S.toast('Mods reset — reloading'); setTimeout(() => location.reload(), 600); } },
  ] });

  /* ---- the panel ---- */
  function mount() {
    if (S.el) return;
    const css = document.createElement('style');
    css.textContent = `.sjmod-btn{position:fixed;left:10px;bottom:10px;z-index:2147483600;width:38px;height:38px;border-radius:12px;border:1px solid rgba(255,215,0,.6);background:rgba(20,16,40,.72);backdrop-filter:blur(8px);font-size:19px;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.4);opacity:.75;transition:opacity .2s}
.sjmod-btn:hover{opacity:1}.sjmod{position:fixed;left:10px;bottom:56px;z-index:2147483601;width:min(330px,calc(100vw - 20px));max-height:min(78vh,620px);overflow:auto;border-radius:16px;background:rgba(17,14,35,.92);backdrop-filter:blur(14px);border:1px solid rgba(255,215,0,.35);color:#f8fafc;font:13px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.55);padding:10px 12px;user-select:none}
.sjmod h3{margin:2px 0 8px;font-size:15px;display:flex;align-items:center;gap:6px}.sjmod h3 small{font-weight:500;opacity:.6;font-size:11px;margin-left:auto}
.sjmod h4{margin:10px 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#fcd34d;opacity:.9}
.sjmod .r{display:flex;align-items:center;gap:8px;padding:4px 0}.sjmod .r span{flex:1}.sjmod .r b{font-weight:600;min-width:46px;text-align:right;font-variant-numeric:tabular-nums}
.sjmod input[type=range]{flex:1.2;accent-color:#facc15}.sjmod select{background:#1e1b3a;color:#fff;border:1px solid #4c4778;border-radius:8px;padding:3px 6px;font:inherit;max-width:160px}
.sjmod .sw{width:36px;height:20px;border-radius:99px;background:#3f3a66;position:relative;cursor:pointer;flex:none;border:0}.sjmod .sw::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#cbd5e1;transition:left .15s}
.sjmod .sw.on{background:#eab308}.sjmod .sw.on::after{left:18px;background:#fff}
.sjmod .bt{background:#2e2a52;color:#fff;border:1px solid #4c4778;border-radius:9px;padding:6px 9px;font:inherit;cursor:pointer;margin:2px 4px 2px 0}.sjmod .bt:hover{background:#3d3870}
.sjmod-toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483602;background:rgba(17,14,35,.92);color:#fde68a;border:1px solid rgba(255,215,0,.4);padding:7px 14px;border-radius:99px;font:600 13px system-ui;pointer-events:none}
.sjmod-fps{position:fixed;right:10px;bottom:10px;z-index:2147483600;background:rgba(0,0,0,.6);color:#4ade80;font:700 12px ui-monospace,monospace;padding:3px 7px;border-radius:6px;pointer-events:none}`;
    document.head.appendChild(css);
    const btn = document.createElement('button'); btn.className = 'sjmod-btn'; btn.title = 'Mod menu ( ` )'; btn.textContent = '👑';
    const el = document.createElement('div'); el.className = 'sjmod'; el.hidden = true;
    document.body.append(btn, el); S.el = el;
    const stop = e => e.stopPropagation();
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'wheel', 'click']) el.addEventListener(ev, stop);
    btn.addEventListener('pointerdown', stop); btn.addEventListener('mousedown', stop); btn.addEventListener('touchstart', stop, { passive: true });
    btn.onclick = e => { e.stopPropagation(); toggle(); };
    addEventListener('keydown', e => { if ((e.code === 'Backquote' || e.code === 'F7') && !/^(INPUT|TEXTAREA)$/.test((e.target || {}).tagName || '')) { e.preventDefault(); e.stopImmediatePropagation(); toggle(); } }, true);
    el.addEventListener('input', e => {
      const r = e.target.closest('[data-i]'); if (!r) return; const it = item(r.dataset.i);
      if (it.t === 'slider') { const v = +e.target.value; saved[it.id] = v; save(); r.querySelector('b').textContent = it.fmt ? it.fmt(v) : v; try { it.on(v); } catch (er) { console.warn(er); } }
    });
    el.addEventListener('change', e => { const r = e.target.closest('[data-i]'); if (!r) return; const it = item(r.dataset.i); if (it.t === 'select') { const v = e.target.value; if (it.id) { saved[it.id] = v; save(); } try { const r = it.on(v); if (r && r.then) r.catch(er => S.toast(er.message)); } catch (er) { S.toast(er.message); } } });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-i]'); if (!b) return; const it = item(b.dataset.i);
      if (it.t === 'toggle' && e.target.closest('.sw')) { const v = !saved[it.id]; saved[it.id] = v; if (it.keep === false) delete saved[it.id]; save(); try { it.on(v); } catch (er) { S.toast(er.message); } e.target.closest('.sw').classList.toggle('on', v); if (it.keep === false) S._live[it.id] = v; }
      if (it.t === 'button' && e.target.closest('.bt')) { try { const r = it.run(); if (r && r.then) r.catch(er => S.toast(er.message)); } catch (er) { S.toast(er.message); } if (it.redraw) S.render(); }
    });
  }
  S._live = {};
  const item = k => { const [a, b] = k.split('.').map(Number); return S.sections[a].items[b]; };
  function toggle() { S.open = !S.open; S.el.hidden = !S.open; if (S.open) { S.render(); if (document.pointerLockElement) document.exitPointerLock(); } }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  S.render = () => {
    if (!S.el) return;
    const fixed = t => t === '⏱ Everything' || t === '👑 Give mods', game = S.sections.filter(x => !fixed(x.title)).concat(S.sections.filter(x => x.title === '⏱ Everything'), S.sections.filter(x => x.title === '👑 Give mods'));   // game mods first
    S.el.innerHTML = `<h3>👑 Mod menu<small>${esc(GAME)} · ${S.realOwner ? 'owner' : 'mods'}</small></h3>` + game.map(sec => {
      const si = S.sections.indexOf(sec);
      return `<h4>${esc(sec.title)}</h4>` + sec.items.map((it, ii) => {
        const k = si + '.' + ii, v = it.id in saved ? saved[it.id] : it.keep === false ? S._live[it.id] : it.value;
        if (it.t === 'toggle') return `<div class="r" data-i="${k}"><span>${esc(it.label)}</span><button class="sw${v ? ' on' : ''}" aria-label="${esc(it.label)}"></button></div>`;
        if (it.t === 'slider') { const val = v == null ? it.min : v; return `<div class="r" data-i="${k}"><span>${esc(it.label)}</span><input type="range" min="${it.min}" max="${it.max}" step="${it.step || 1}" value="${val}"><b>${esc(it.fmt ? it.fmt(+val) : val)}</b></div>`; }
        if (it.t === 'select') { const opts = typeof it.options === 'function' ? it.options() : it.options; return `<div class="r" data-i="${k}"><span>${esc(it.label)}</span><select>${it.placeholder ? `<option value="">${esc(it.placeholder)}</option>` : ''}${opts.map(([ov, ol]) => `<option value="${esc(ov)}"${String(ov) === String(v) && !it.placeholder ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</select></div>`; }
        if (it.t === 'button') return `<span data-i="${k}"><button class="bt">${esc(it.label)}</button></span>`;
        return '';
      }).join('');
    }).join('');
  };
})();

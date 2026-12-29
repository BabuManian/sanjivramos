/* Claude control agent (browser code). Runs in the SanjivramOS page (loaded by ClaudeRemote) AND inside every
   Game Stash game page (inlined by games.js), so pointer/keyboard/eval commands can reach into sandboxed game frames:
   a frame we can't touch directly gets the command by postMessage and its own agent answers.
   window.__sjAgent.run(cmd) → Promise<result>. Coordinates are CSS pixels of the window the agent runs in. */
(function () {
  'use strict';
  if (window.__sjAgent) return;
  var LOG = [], MAX = 200;
  function note(kind, args) {
    try {
      var s = Array.prototype.map.call(args, function (a) { try { return a instanceof Error ? (a.stack || a.message) : typeof a === 'object' ? JSON.stringify(a) : String(a); } catch (e) { return String(a); } }).join(' ');
      LOG.push(new Date().toISOString().slice(11, 19) + ' ' + kind + ' ' + s.slice(0, 600)); if (LOG.length > MAX) LOG.shift();
    } catch (e) {}
  }
  ['error', 'warn'].forEach(function (k) { var o = console[k]; console[k] = function () { note(k, arguments); return o.apply(console, arguments); }; });
  window.addEventListener('error', function (e) { note('uncaught', [e.message + ' @' + (e.filename || '') + ':' + (e.lineno || '')]); });
  window.addEventListener('unhandledrejection', function (e) { note('rejection', [e.reason]); });

  var seq = 0, waits = {};
  function ask(win, cmd, ms) {
    return new Promise(function (ok) {
      var id = 'a' + (++seq) + Math.random().toString(36).slice(2, 7);
      var t = setTimeout(function () { delete waits[id]; ok({ ok: false, error: 'frame did not answer (no agent inside it?)' }); }, ms || 20000);
      waits[id] = function (r) { clearTimeout(t); delete waits[id]; ok(r); };
      try { win.postMessage({ sjremote: cmd, sjrid: id }, '*'); } catch (e) { clearTimeout(t); delete waits[id]; ok({ ok: false, error: e.message }); }
    });
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.sjremoteReply && waits[d.sjrid]) { waits[d.sjrid](d.sjremoteReply); return; }
    if (d.sjremote && d.sjrid && e.source === window.parent && window.parent !== window) {
      run(d.sjremote).then(function (r) { e.source.postMessage({ sjremoteReply: r, sjrid: d.sjrid }, '*'); });
    }
  });

  /** If (x,y) is over an iframe: hand the command to it with frame-local coordinates. */
  function viaFrame(el, cmd, x, y) {
    if (!el || el.tagName !== 'IFRAME' && el.tagName !== 'FRAME') return null;
    var r = el.getBoundingClientRect(), sx = el.clientWidth ? r.width / el.clientWidth : 1, sy = el.clientHeight ? r.height / el.clientHeight : 1;
    var c = {}; for (var k in cmd) c[k] = cmd[k];
    c.x = (x - r.left - el.clientLeft * sx) / sx; c.y = (y - r.top - el.clientTop * sy) / sy;
    var w = el.contentWindow; if (!w) return Promise.resolve({ ok: false, error: 'frame not loaded' });
    try { if (!w.__sjAgent && window.__sjAgentSrc) w.eval(window.__sjAgentSrc); if (w.__sjAgent) { w.__sjAgentSrc = window.__sjAgentSrc; return w.__sjAgent.run(c); } } catch (e) {}
    return ask(w, c, (+cmd.timeout || 20) * 1000);
  }
  function activeFrame() { var a = document.activeElement; return a && (a.tagName === 'IFRAME' || a.tagName === 'FRAME') ? a : null; }
  function fire(el, type, x, y, extra) {
    var o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, view: window, button: extra && extra.button || 0, buttons: /down|move/.test(type) && !(extra && extra.hover) ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    var E = /^pointer/.test(type) && window.PointerEvent ? PointerEvent : MouseEvent;
    el.dispatchEvent(new E(type, o));
  }
  function describe(el) {
    if (!el) return null;
    var t = (el.innerText || el.value || el.getAttribute('aria-label') || el.title || '').trim().slice(0, 80);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '') + (t ? ' "' + t + '"' : '');
  }
  var KEYCODES = { Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Shift: 16, Control: 17, Alt: 18, Delete: 46 };
  function keyEv(target, type, key, mods) {
    var code = key.length === 1 ? (/[a-z]/i.test(key) ? 'Key' + key.toUpperCase() : /\d/.test(key) ? 'Digit' + key : key === ' ' ? 'Space' : '') : key;
    var kc = KEYCODES[key] || (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
    var ev = new KeyboardEvent(type, { key: key, code: code, bubbles: true, cancelable: true, composed: true, ctrlKey: !!mods.ctrl, shiftKey: !!mods.shift, altKey: !!mods.alt, metaKey: !!mods.meta });
    try { Object.defineProperty(ev, 'keyCode', { get: function () { return kc; } }); Object.defineProperty(ev, 'which', { get: function () { return kc; } }); } catch (e) {}
    target.dispatchEvent(ev);
  }
  function shotCanvas(at) {
    var best = at && at.tagName === 'CANVAS' ? at : null, area = 0;
    if (!best)
    Array.prototype.forEach.call(document.querySelectorAll('canvas'), function (c) { var r = c.getBoundingClientRect(), a = r.width * r.height; if (a > area) { area = a; best = c; } });
    if (!best) return { ok: false, error: 'no canvas here' };
    // WebGL canvases are cleared after each frame, so one read is often black: copy it many times across ~40 frames
    // (rAF, timeout and microtask moments) and keep the brightest copy.
    return new Promise(function (ok) {
      var t = document.createElement('canvas'); t.width = best.width; t.height = best.height;
      var x = t.getContext('2d'), keep = null, top = -1, n = 0, err = null;
      function grab() {
        try {
          x.clearRect(0, 0, t.width, t.height); x.drawImage(best, 0, 0);
          var d = x.getImageData(0, 0, t.width, t.height).data, s = 0;
          for (var i = 0; i < d.length; i += 97) s += d[i] + d[i + 1] + d[i + 2];
          if (s > top) { top = s; keep = t.toDataURL('image/jpeg', 0.85); }
        } catch (e) { err = e.message; }
      }
      function loop() {
        grab(); setTimeout(grab, 0); Promise.resolve().then(grab);
        if (++n < 40) requestAnimationFrame(loop);
        else setTimeout(function () { ok(keep ? { ok: true, data: { canvas: describe(best), size: [best.width, best.height], jpeg: keep, brightness: top } } : { ok: false, error: err || 'could not read the canvas' }); }, 20);
      }
      requestAnimationFrame(loop);
    });
  }

  function run(cmd) {
    return Promise.resolve().then(function () {
      var op = cmd.op, x = +cmd.x, y = +cmd.y;
      if (/^(click|dblclick|down|up|move|hover|scroll|inspect|feval|fcanvas|flog|fkey|ftype)$/.test(op) && cmd.x != null) {
        var el = document.elementFromPoint(x, y);
        var f = viaFrame(el, cmd, x, y); if (f) return f;
        // the deepest frame was reached: the f* ops act here
        if (op === 'feval') op = 'eval'; else if (op === 'fcanvas') op = 'canvas'; else if (op === 'flog') op = 'log'; else if (op === 'fkey') op = 'key'; else if (op === 'ftype') op = 'type';
        if (op === 'inspect') return { ok: true, data: { at: [x, y], el: describe(el), href: location.href.slice(0, 200), path: (function () { var a = [], e = el; while (e && a.length < 6) { a.push(describe(e)); e = e.parentElement; } return a; })() } };
        if (op === 'scroll') { var dy = +cmd.dy || 0, dx = +cmd.dx || 0; el && el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaX: dx, deltaY: dy })); var s = el; while (s && s !== document.body && !(s.scrollHeight > s.clientHeight && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; (s || document.scrollingElement).scrollBy(dx, dy); return { ok: true, data: describe(el) }; }
        if (op === 'click' || op === 'dblclick' || op === 'down' || op === 'up' || op === 'move' || op === 'hover') {
          if (!el) return { ok: false, error: 'nothing at ' + x + ',' + y };
          if (op === 'move' || op === 'hover') { fire(el, 'pointermove', x, y, { hover: op === 'hover' }); fire(el, 'mousemove', x, y, { hover: op === 'hover' }); return { ok: true, data: describe(el) }; }
          if (op !== 'up') { fire(el, 'pointerdown', x, y); fire(el, 'mousedown', x, y); try { el.focus && el.focus({ preventScroll: true }); } catch (e) {} }
          if (op === 'down') return { ok: true, data: describe(el) };
          fire(el, 'pointerup', x, y); fire(el, 'mouseup', x, y);
          if (op !== 'up') { if (typeof el.click === 'function' && !(el instanceof SVGElement)) el.click(); else fire(el, 'click', x, y); }
          if (op === 'dblclick') { fire(el, 'click', x, y); fire(el, 'dblclick', x, y); }
          return { ok: true, data: describe(el) };
        }
      }
      if (op === 'key' || op === 'type') {
        var af = activeFrame(); if (af && !cmd.here) { var w = af.contentWindow; try { if (w.__sjAgent) return w.__sjAgent.run(cmd); } catch (e) {} return ask(w, cmd); }
        var tgt = document.activeElement && document.activeElement !== document.body ? document.activeElement : (document.querySelector('canvas') || document.body);
        if (op === 'type') {
          var text = String(cmd.text || '');
          for (var i = 0; i < text.length; i++) { var ch = text[i]; keyEv(tgt, 'keydown', ch, {}); keyEv(tgt, 'keypress', ch, {}); if ('value' in tgt && !tgt.readOnly) { tgt.value += ch; tgt.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' })); } keyEv(tgt, 'keyup', ch, {}); }
          if ('value' in tgt) tgt.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, data: describe(tgt) };
        }
        var parts = String(cmd.keys || '').split('+'), key = parts.pop(), mods = {};
        parts.forEach(function (m) { m = m.toLowerCase(); if (m === 'ctrl' || m === 'control') mods.ctrl = 1; else if (m === 'shift') mods.shift = 1; else if (m === 'alt') mods.alt = 1; else if (m === 'meta' || m === 'cmd' || m === 'super') mods.meta = 1; });
        if (key === 'Space') key = ' ';
        var hold = +cmd.hold || 0;
        keyEv(tgt, 'keydown', key, mods); if (window !== window.top) keyEv(window, 'keydown', key, mods);
        return new Promise(function (ok) { setTimeout(function () { keyEv(tgt, 'keyup', key, mods); if (window !== window.top) keyEv(window, 'keyup', key, mods); ok({ ok: true, data: describe(tgt) }); }, hold); });
      }
      if (op === 'eval') {
        var v = (0, eval)(String(cmd.code || ''));
        return Promise.resolve(v).then(function (r) {
          var out; try { out = r === undefined ? null : JSON.parse(JSON.stringify(r)); } catch (e) { out = String(r); }
          return { ok: true, data: out, frame: location.href.slice(0, 160) };
        });
      }
      if (op === 'canvas') return shotCanvas(cmd.x != null ? document.elementFromPoint(+cmd.x, +cmd.y) : null);
      if (op === 'log') return { ok: true, data: { frame: location.href.slice(0, 160), log: LOG.slice(-(+cmd.n || 60)) } };
      return { ok: false, error: 'unknown op ' + op };
    }).catch(function (e) { return { ok: false, error: (e && (e.stack || e.message)) || String(e) }; });
  }
  window.__sjAgent = { run: run, log: LOG };
})();

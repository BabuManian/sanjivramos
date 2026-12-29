#!/usr/bin/env node
// Claude control CLI: drive the SanjivramOS screen the user has shared (Quick Settings → Claude control).
// Runs on the server phone only (token in <DATA>/.remote-token, requests to 127.0.0.1).
//
//   sjremote status | info
//   sjremote shot [out.jpg] [width]           screenshot (needs the user's tab share); remembers the scale for clicks
//   sjremote click|dbl|down|up|move|hover X Y  X,Y in pixels of the LAST screenshot (add --css for CSS pixels)
//   sjremote scroll X Y DY
//   sjremote key "Ctrl+S" [holdMs]    sjremote type "text"         (go to the focused element / focused game frame)
//   sjremote eval 'js'  [--at X Y]    eval in the page, or in the deepest frame under X,Y
//   sjremote canvas X Y [out.jpg]     picture of the biggest canvas in the frame under X,Y (works without a tab share)
//   sjremote log [X Y]                recent console errors/warnings (page, or the frame under X,Y)
//   sjremote inspect X Y              what element is under X,Y
//   sjremote desktop TOOL '{json}'    SanjivramOS desktop tools (get_desktop_state, open_app, read_window, click …)
//   sjremote serve FILE               share one local file for 2 h; prints its URL path (fetchable from game frames)
//   sjremote raw '{json}'
// Env: SJ_PORT (default 8000), SANJIVRAM_DATA (default ~/sanjivramos).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DATA = process.env.SANJIVRAM_DATA || path.join(os.homedir(), 'sanjivramos');
const PORT = +process.env.SJ_PORT || 8000;
const STATE = path.join(os.tmpdir(), `sjremote-${PORT}.json`);
let TOKEN = '';
try { TOKEN = fs.readFileSync(path.join(DATA, '.remote-token'), 'utf8').trim(); } catch { die('No token: is the SanjivramOS server (with remote.js) running? Restart it once after the update.'); }
function die(m) { console.error(m); process.exit(1); }
const state = (() => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; } })();

function call(method, p, body, timeout = 70) {
  return new Promise((ok, bad) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: { 'x-sj-remote': TOKEN, ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) }, timeout: timeout * 1000 + 5000 }, res => {
      const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => { const t = Buffer.concat(parts).toString(); try { ok({ status: res.statusCode, body: JSON.parse(t) }); } catch { ok({ status: res.statusCode, body: t }); } });
    });
    r.on('error', bad); r.on('timeout', () => r.destroy(new Error('timeout'))); if (data) r.write(data); r.end();
  });
}
const cmd = async (c) => { const r = await call('POST', '/remote/cmd', c, +c.timeout || 60); if (r.status !== 200) die(`${r.status} ${JSON.stringify(r.body)}`); return r.body; };
const saveJpeg = (dataUrl, out) => { fs.writeFileSync(out, Buffer.from(String(dataUrl).split(',')[1] || '', 'base64')); };
const print = r => { console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1)); if (r && r.ok === false) process.exitCode = 2; };

const args = process.argv.slice(2);
const css = args.includes('--css'); const at = args.indexOf('--at');
const atXY = at >= 0 ? [+args[at + 1], +args[at + 2]] : null;
const pos = args.filter((a, i) => a !== '--css' && !(at >= 0 && i >= at && i <= at + 2));
const [op, a1, a2, a3] = pos;
const px = css ? 1 : (state.px || 1);

(async () => {
  switch (op) {
    case 'status': { const r = await call('GET', '/remote/status'); print(r.body); break; }
    case 'info': print(await cmd({ op: 'info' })); break;
    case 'shot': {
      const out = a1 || path.join(os.tmpdir(), 'sjremote-shot.jpg');
      const r = await cmd({ op: 'shot', w: a2 ? +a2 : 1280 });
      if (!r.ok) return print(r);
      saveJpeg(r.data.jpeg, out); fs.writeFileSync(STATE, JSON.stringify({ px: r.data.cssPerPixel, w: r.data.w, h: r.data.h }));
      console.log(`${out}  ${r.data.w}x${r.data.h} px (screen ${r.data.screen.join('x')} CSS px; 1 px = ${r.data.cssPerPixel.toFixed(3)} CSS px)`); break;
    }
    case 'click': case 'dbl': case 'down': case 'up': case 'move': case 'hover':
      print(await cmd({ op: op === 'dbl' ? 'dblclick' : op, x: +a1, y: +a2, px })); break;
    case 'scroll': print(await cmd({ op: 'scroll', x: +a1, y: +a2, dy: +a3 || 300, px })); break;
    case 'inspect': print(await cmd({ op: 'inspect', x: +a1, y: +a2, px })); break;
    case 'key': print(await cmd({ op: 'key', keys: a1, hold: +a2 || 60 })); break;
    case 'type': print(await cmd({ op: 'type', text: a1 })); break;
    case 'eval': print(await cmd(atXY ? { op: 'feval', code: a1, x: atXY[0], y: atXY[1], px, timeout: 120 } : { op: 'eval', code: a1, timeout: 120 })); break;
    case 'canvas': {
      const out = a3 || path.join(os.tmpdir(), 'sjremote-canvas.jpg');
      const r = await cmd({ op: 'fcanvas', x: +a1, y: +a2, px });
      if (!r.ok) return print(r);
      saveJpeg(r.data.jpeg, out); console.log(`${out}  ${r.data.canvas} ${r.data.size.join('x')}`); break;
    }
    case 'log': print(await cmd(a1 != null ? { op: 'flog', x: +a1, y: +a2, px, n: 80 } : { op: 'log', n: 80 })); break;
    case 'desktop': print(await cmd({ op: 'desktop', tool: a1, args: a2 ? JSON.parse(a2) : {} })); break;
    case 'serve': { const r = await call('POST', '/remote/serve', { path: path.resolve(a1 || '') }); print(r.body); break; }
    case 'raw': print(await cmd(JSON.parse(a1))); break;
    default: console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n'));
  }
})().catch(e => die(e.message));

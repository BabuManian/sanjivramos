// Claude control: lets Claude Code (running in Termux on this phone) see and drive the SanjivramOS screen you're using,
// so it can debug things on YOUR device (e.g. a game that only breaks on your computer).
//
// Off until you turn it on (Quick Settings → "Claude control"); a red pill with Stop stays on screen while it's on.
//   Browser side (shellOk = signed in, own network):  GET /remote/poll (long poll for commands), POST /remote/result.
//   Claude side (this phone only + secret token in <DATA>/.remote-token): POST /remote/cmd, GET /remote/status,
//     POST /remote/serve (share ONE local file under a random link for 2 h, e.g. a ROM to load into an emulator).
// The CLI is tools/sjremote.mjs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

let DATA = '.', TOKEN = '';
const queue = [];                 // commands waiting for the browser
const pending = new Map();        // id → { resolve, timer }
let waiter = null;                // the browser's open long poll: { res, timer }
let lastSeen = 0, clientInfo = null;
const shares = new Map();         // token → { file, name, until }

export function initRemote(dataDir) {
  DATA = dataDir;
  const f = path.join(DATA, '.remote-token');
  try { TOKEN = fs.readFileSync(f, 'utf8').trim(); } catch {}
  if (!/^[a-f0-9]{48}$/.test(TOKEN)) { TOKEN = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(f, TOKEN + '\n', { mode: 0o600 }); }
}

const json = (res, code, obj, extra = {}) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra }); res.end(JSON.stringify(obj)); };
const loopback = req => /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress || '') && !Object.keys(req.headers).some(h => h.startsWith('cf-') || h === 'x-forwarded-for');
const tokenOk = req => {
  const t = String(req.headers['x-sj-remote'] || '');
  return TOKEN && t.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(TOKEN));
};
const connected = () => Date.now() - lastSeen < 40000;

function flush() {
  if (!waiter || !queue.length) return;
  const { res, timer } = waiter; waiter = null; clearTimeout(timer);
  json(res, 200, { cmds: queue.splice(0) });
}

/** Returns true when it handled the request. */
export function remoteApi(req, res, url, shellOk, readJson) {
  const p = url.pathname;
  if (!p.startsWith('/remote/')) return false;

  // ---- one shared file (no login: sandboxed game pages can't send cookies; the random link is the key) ----
  const fm = /^\/remote\/file\/([a-f0-9]{32})\/[^/]*$/.exec(p);
  if (fm) {
    const s = shares.get(fm[1]);
    if (!s || s.until < Date.now()) { res.writeHead(404, { 'access-control-allow-origin': '*' }); res.end(); return true; }
    let st; try { st = fs.statSync(s.file); } catch { res.writeHead(404); res.end(); return true; }
    const h = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      let a = r[1] ? +r[1] : st.size - +r[2], b = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
      if (a > b || a >= st.size) { res.writeHead(416, { ...h, 'content-range': `bytes */${st.size}` }); res.end(); return true; }
      res.writeHead(206, { ...h, 'content-length': b - a + 1, 'content-range': `bytes ${a}-${b}/${st.size}` });
      fs.createReadStream(s.file, { start: a, end: b }).pipe(res);
    } else { res.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(s.file).pipe(res); }
    return true;
  }

  if (p === '/remote/agent.js') {
    let src = ''; try { src = fs.readFileSync(new URL('./remote-agent.js', import.meta.url), 'utf8'); } catch {}
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }); res.end(src); return true;
  }
  // ---- the browser you're using ----
  if (p === '/remote/poll' || p === '/remote/result' || p === '/remote/bye') {
    if (!shellOk(req)) { json(res, 403, { error: 'Claude control only works when you are signed in on your own network (not the public link).' }); return true; }
    if (p === '/remote/bye') { lastSeen = 0; clientInfo = null; if (waiter) { clearTimeout(waiter.timer); json(waiter.res, 200, { cmds: [] }); waiter = null; } json(res, 200, { ok: true }); return true; }
    if (p === '/remote/poll') {
      lastSeen = Date.now();
      try { clientInfo = JSON.parse(url.searchParams.get('info') || 'null'); } catch {}
      if (waiter) { clearTimeout(waiter.timer); json(waiter.res, 200, { cmds: [] }); }   // a newer tab takes over
      const timer = setTimeout(() => { if (waiter && waiter.res === res) { waiter = null; json(res, 200, { cmds: [] }); } }, 25000);
      waiter = { res, timer };
      req.on('close', () => { if (waiter && waiter.res === res) { clearTimeout(timer); waiter = null; } });
      flush();
      return true;
    }
    readJson(req, 40 * 1024 * 1024).then(b => {
      lastSeen = Date.now();
      const w = pending.get(b.id);
      if (w) { pending.delete(b.id); clearTimeout(w.timer); w.resolve({ ok: !!b.ok, data: b.data, error: b.error }); }
      json(res, 200, { ok: true });
    }).catch(e => json(res, 400, { error: e.message }));
    return true;
  }

  // ---- Claude (CLI on this phone) ----
  if (!loopback(req) || !tokenOk(req)) { json(res, 403, { error: 'forbidden' }); return true; }
  if (p === '/remote/status') { json(res, 200, { connected: connected(), seenAgo: lastSeen ? Date.now() - lastSeen : null, info: clientInfo, queued: queue.length }); return true; }
  if (p === '/remote/serve') {
    readJson(req).then(b => {
      const file = path.resolve(String(b.path || ''));
      let st; try { st = fs.statSync(file); } catch { return json(res, 404, { error: 'no such file' }); }
      if (!st.isFile()) return json(res, 400, { error: 'not a file' });
      const t = crypto.randomBytes(16).toString('hex'), name = encodeURIComponent(path.basename(file));
      shares.set(t, { file, until: Date.now() + 2 * 3600e3 });
      json(res, 200, { path: `/remote/file/${t}/${name}`, size: st.size });
    }).catch(e => json(res, 400, { error: e.message }));
    return true;
  }
  if (p === '/remote/cmd') {
    readJson(req).then(cmd => {
      if (!connected()) return json(res, 409, { error: 'The screen is not connected. Ask the user to turn on Quick Settings → Claude control.' });
      const id = crypto.randomBytes(8).toString('hex'), wait = Math.min(+cmd.timeout || 60, 600) * 1000;
      const done = new Promise(resolve => pending.set(id, { resolve, timer: setTimeout(() => { pending.delete(id); resolve({ ok: false, error: 'timed out waiting for the screen' }); }, wait) }));
      queue.push({ ...cmd, id }); flush();
      done.then(r => json(res, 200, r));
    }).catch(e => json(res, 400, { error: e.message }));
    return true;
  }
  json(res, 404, { error: 'unknown' });
  return true;
}

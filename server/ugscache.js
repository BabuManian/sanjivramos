// Heavy Game Stash files kept on this server, saved the first time a game is played ("save on first play").
// Game pages ask for their big files (archives, Unity data/wasm, ROMs, Flash…) at /ugs-cache/<host>/<path> (the page's
// address rewriting is in ugsgh.js RUNTIME_PATCH). The first time, the browser is sent straight to the internet as before,
// so nothing waits, while this server downloads the same file with curl into ~/games/.ugs-cache. Every later play is
// served from the phone's disk. The cache is capped (UGS_CACHE_GB, default 20); the least recently played files go first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { BIN, CACHE_HOSTS, JSD_BLOCKED, resolveGh } from './ugsgh.js';

const DIR = path.join(path.resolve(process.env.GAMES_DIR || path.join(os.homedir(), 'games')), '.ugs-cache');
const CAP = Math.max(1, +(process.env.UGS_CACHE_GB || 20)) * 1e9;
const MAX_FILE = 2.5e9, PARALLEL = 3;
const TYPES = { '.wasm': 'application/wasm', '.swf': 'application/x-shockwave-flash', '.zip': 'application/zip', '.gz': 'application/gzip', '.7z': 'application/x-7z-compressed' };
const keyOf = src => crypto.createHash('sha1').update(src).digest('hex');
const fileOf = k => path.join(DIR, k.slice(0, 2), k);
const queue = [], active = new Map(), failed = new Map();
let total = null;   // bytes in the cache (counted once, then kept up to date)

function scan() {
  const all = [];
  try {
    for (const d of fs.readdirSync(DIR)) {
      if (!/^[0-9a-f]{2}$/.test(d)) continue;
      for (const f of fs.readdirSync(path.join(DIR, d))) if (/^[0-9a-f]{40}$/.test(f)) { try { const st = fs.statSync(path.join(DIR, d, f)); all.push({ f: path.join(DIR, d, f), size: st.size, at: st.mtimeMs }); } catch {} }
    }
  } catch {}
  return all;
}
const used = () => total ?? (total = scan().reduce((a, x) => a + x.size, 0));
/** Drops the least recently played files until the cache fits its cap. */
function trim() {
  if (used() <= CAP) return;
  const all = scan().sort((a, b) => a.at - b.at);
  total = all.reduce((a, x) => a + x.size, 0);
  for (const x of all) { if (total <= CAP * 0.9) break; try { fs.unlinkSync(x.f); fs.rmSync(x.f + '.json', { force: true }); total -= x.size; } catch {} }
}

function pump() {
  while (active.size < PARALLEL && queue.length) {
    const { k, src, upstream } = queue.shift();
    const out = fileOf(k), tmp = `${out}.${process.pid}.part`;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const env = { ...process.env }; for (const v of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy']) delete env[v];
    const c = spawn('curl', ['-sfL', '--retry', '2', '--max-time', '3600', '--max-filesize', String(MAX_FILE), '-o', tmp, upstream], { stdio: 'ignore', env });
    active.set(k, c);
    c.on('error', () => {});
    c.on('close', code => {
      active.delete(k);
      try {
        if (code !== 0) throw new Error('curl ' + code);
        const size = fs.statSync(tmp).size;
        // a git-lfs pointer (~130 bytes) is not the file; never keep it
        if (size < 1024 && fs.readFileSync(tmp, 'latin1').startsWith('version https://git-lfs')) throw new Error('lfs pointer');
        fs.renameSync(tmp, out);
        fs.writeFileSync(out + '.json', JSON.stringify({ src, upstream, size, saved: new Date().toISOString() }));
        total = used() + size; trim();
      } catch { fs.rmSync(tmp, { force: true }); failed.set(k, Date.now()); }
      pump();
    });
  }
}
function save(k, src, upstream) {
  if (active.has(k) || queue.some(q => q.k === k)) return;
  if (Date.now() - (failed.get(k) || 0) < 30 * 60000) return;   // don't hammer a file that just failed
  queue.push({ k, src, upstream }); pump();
}

/** Serves /ugs-cache/...; returns false for other paths. */
export function serveUgsCache(req, res, url) {
  if (!url.pathname.startsWith('/ugs-cache/')) return false;
  const head = { 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };
  if (url.pathname === '/ugs-cache/_status') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ files: scan().length, bytes: used(), capBytes: CAP, downloading: active.size, queued: queue.length, dir: DIR }));
    return true;
  }
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...head, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, HEAD' }); res.end(); return true; }
  const m = /^\/ugs-cache\/([\w.-]+)(\/.+)$/.exec(url.pathname);
  let rel; try { rel = m && decodeURIComponent(m[2]); } catch {}
  if (!m || !rel || /(^|\/)\.\.(\/|$)/.test(rel) || !BIN.test(rel)) { res.writeHead(404, head); res.end(); return true; }
  const host = m[1];
  let gh = null;
  if (host === 'gh') {
    gh = /^\/([\w.-]+)\/([\w.-]+)\/([\w.-]+)\/(.+)$/.exec(m[2]);
    if (!gh || !JSD_BLOCKED.includes(gh[1].toLowerCase())) { res.writeHead(404, head); res.end(); return true; }
  } else if (!CACHE_HOSTS.includes(host)) { res.writeHead(404, head); res.end(); return true; }
  const src = host + m[2] + url.search, k = keyOf(src), f = fileOf(k);
  let st = null; try { st = fs.statSync(f); } catch {}
  if (st) {
    const now = new Date(); fs.utimes(f, now, now, () => {});   // remembers it was just played (for the cap)
    const h = { ...head, 'content-type': TYPES[path.extname(rel).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'max-age=86400' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      const start = r[1] ? +r[1] : Math.max(0, st.size - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { ...head, 'content-range': `bytes */${st.size}` }); res.end(); return true; }
      res.writeHead(206, { ...h, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(f, { start, end, highWaterMark: 1 << 20 }).pipe(res);
    } else {
      res.writeHead(200, { ...h, 'content-length': st.size });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(f, { highWaterMark: 1 << 20 }).pipe(res);
    }
    return true;
  }
  // not saved yet: send the browser to the internet now, and save a copy for next time
  (async () => {
    const upstream = gh ? await resolveGh(gh[1], gh[2], /^latest$/i.test(gh[3]) ? 'HEAD' : gh[3], gh[4]) : `https://${host}${m[2]}${url.search}`;
    if (!upstream) { res.writeHead(404, { ...head, 'content-type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(302, { ...head, location: upstream, 'cache-control': 'no-store' }); res.end();
    if (req.method === 'GET') save(k, src, upstream);
  })().catch(() => { if (!res.headersSent) { res.writeHead(502, head); res.end(); } });
  return true;
}

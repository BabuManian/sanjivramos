// Hollow Knight: Silksong (Game Stash web port) — downloaded ONCE onto this server and played from here.
// The web port is ~2.5 GB: ~220 loose files plus a 2 GB zip split into 100 parts. Its own page downloads all of that
// into the browser's memory at once and unpacks it into browser storage, which gets stuck on phones. Here the server
// fetches everything (resuming where it left off), unpacks the zip with `unzip`, and serves the files with CORS so
// the sandboxed game page can load them.
//   GET  /silksong/api/status            → { installed, job, bytes }
//   GET  /silksong/api/install?go=1      → starts (or resumes) the download; safe to call again
//   GET  /silksong/api/cancel?go=1       → stops it (keeps what's done)
//   GET  /silksong/files/<path>          → the game files (ranges, CORS *)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const REPO = 'web-ports/hollow-knight-silksong', BRANCH = 'master';
const SOURCES = [p => `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${p}`, p => `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/${p}`];
let DIR = '', FILES = '', PARTS = '';
let job = null;            // { phase, done, total, file, error, started, ctrl }
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.webm': 'video/webm', '.png': 'image/png', '.ico': 'image/x-icon', '.xml': 'text/xml', '.wasm': 'application/wasm' };

export function initSilksong(DATA) {
  DIR = path.join(DATA, '.silksong'); FILES = path.join(DIR, 'files'); PARTS = path.join(DIR, 'parts');
}
const installed = () => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'installed.json'), 'utf8')); } catch { return null; } };
const sizeOf = f => { try { return fs.statSync(f).size; } catch { return -1; } };

async function tree() {
  const cache = path.join(DIR, 'tree.json');
  try { const t = JSON.parse(fs.readFileSync(cache, 'utf8')); if (t.length > 100) return t; } catch {}
  const r = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`, { headers: { 'user-agent': 'SanjivramOS', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`GitHub said ${r.status} when listing the game files — try again in a few minutes`);
  const j = await r.json();
  const t = (j.tree || []).filter(x => x.type === 'blob' && x.path !== '.gitignore' && !/(^|\/)\./.test(x.path) && !x.path.includes('..')).map(x => ({ path: x.path, size: x.size || 0 }));
  if (t.length < 100) throw new Error('The game’s file list looks incomplete');
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(cache, JSON.stringify(t));
  return t;
}
async function download(rel, dest, size, signal) {
  if (sizeOf(dest) === size) { job.done += size; return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let lastErr = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const src = SOURCES[attempt % SOURCES.length](rel.split('/').map(encodeURIComponent).join('/'));
    let got = 0;
    try {
      const r = await fetch(src, { signal: AbortSignal.any([signal, AbortSignal.timeout(10 * 60000)]) });
      if (!r.ok) throw new Error(`${r.status} for ${rel}`);
      const count = new Transform({ transform(chunk, _e, cb) { got += chunk.length; job.done += chunk.length; cb(null, chunk); } });
      await pipeline(Readable.fromWeb(r.body), count, fs.createWriteStream(dest + '.tmp'));
      if (size && sizeOf(dest + '.tmp') !== size) throw new Error(`${rel} came out the wrong size`);
      fs.renameSync(dest + '.tmp', dest);
      return;
    } catch (e) {
      job.done -= got; lastErr = e;
      if (signal.aborted) throw new Error('Stopped');
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr || new Error('Download failed: ' + rel);
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }
const run = (cmd, args) => new Promise((res, rej) => { const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr.on('data', d => err = (err + d).slice(-600)); p.on('error', rej); p.on('close', c => c === 0 ? res() : rej(new Error(`${cmd} failed (${c}) ${err.trim()}`))); });

// progress is also written to a file, so another server process (e.g. after a restart) shows it instead of starting twice
const progFile = () => path.join(DIR, 'progress.json');
const otherJob = () => { try { const j = JSON.parse(fs.readFileSync(progFile(), 'utf8')); return j.pid !== process.pid && Date.now() - j.t < 15000 && ['list', 'download', 'unpack'].includes(j.phase) ? j : null; } catch { return null; } };
let progT = 0;
async function install() {
  const ctrl = new AbortController();
  job = { phase: 'list', done: 0, total: 0, file: '', error: '', started: Date.now(), ctrl };
  fs.mkdirSync(DIR, { recursive: true });
  clearInterval(progT); progT = setInterval(() => { try { fs.writeFileSync(progFile(), JSON.stringify({ pid: process.pid, t: Date.now(), phase: job.phase, done: job.done, total: job.total, file: job.file, error: job.error })); } catch {} if (!['list', 'download', 'unpack'].includes(job.phase)) clearInterval(progT); }, 2000);
  try {
    const t = await tree();
    const parts = t.filter(x => /StreamingAssets\/aa\/WebGL\.zip\.part\d+$/.test(x.path)).sort((a, b) => +a.path.match(/(\d+)$/)[1] - +b.path.match(/(\d+)$/)[1]);
    const loose = t.filter(x => !parts.includes(x));
    const zipDone = fs.existsSync(path.join(DIR, 'unzipped.ok'));
    job.total = loose.reduce((s, x) => s + x.size, 0) + (zipDone ? 0 : parts.reduce((s, x) => s + x.size, 0));
    job.phase = 'download';
    await pool(loose, 4, async x => { job.file = x.path; await download(x.path, path.join(FILES, x.path), x.size, ctrl.signal); });
    if (!zipDone) {
      if (!parts.length) throw new Error('The big asset zip is missing from the game files');
      await pool(parts, 3, async x => { job.file = path.basename(x.path); await download(x.path, path.join(PARTS, path.basename(x.path)), x.size, ctrl.signal); });
      // join the parts and unpack the bundles next to the loose ones
      job.phase = 'unpack'; job.file = 'WebGL.zip';
      const zip = path.join(PARTS, 'WebGL.zip'), out = fs.createWriteStream(zip);
      for (const x of parts) await pipeline(fs.createReadStream(path.join(PARTS, path.basename(x.path))), out, { end: false });
      await new Promise(r => out.end(r));
      await run('unzip', ['-o', '-q', zip, '-d', path.join(FILES, 'StreamingAssets/aa/WebGL')]);
      fs.writeFileSync(path.join(DIR, 'unzipped.ok'), String(Date.now()));
      fs.rmSync(PARTS, { recursive: true, force: true });
    }
    let bytes = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else bytes += fs.statSync(f).size; } }; walk(FILES);
    fs.writeFileSync(path.join(DIR, 'installed.json'), JSON.stringify({ at: Date.now(), bytes }));
    job.phase = 'done'; job.file = '';
    console.log(`[silksong] installed (${Math.round(bytes / 1e6)} MB)`);
  } catch (e) {
    job.phase = 'error'; job.error = String(e.message || e);
    console.warn('[silksong]', job.error);
  }
}

function serveFile(req, res, rel) {
  let file;
  try { file = path.join(FILES, path.normalize(decodeURIComponent(rel))); } catch { res.writeHead(400); res.end(); return; }
  if (!file.startsWith(FILES + path.sep)) { res.writeHead(403); res.end(); return; }
  let st; try { st = fs.statSync(file); } catch { st = null; }
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'range', 'access-control-expose-headers': 'content-length, content-range' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (!st || !st.isFile()) { res.writeHead(404, cors); res.end('Not found'); return; }
  const headers = { ...cors, 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'max-age=604800' };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    const start = r[1] ? +r[1] : Math.max(0, st.size - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) { res.writeHead(416, { ...cors, 'content-range': `bytes */${st.size}` }); res.end(); return; }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': st.size });
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
}

export function silksongApi(req, res, url) {
  const p = url.pathname;
  if (!p.startsWith('/silksong/')) return false;
  if (!DIR) { res.writeHead(503); res.end(); return true; }
  if (p.startsWith('/silksong/files/')) { serveFile(req, res, p.slice('/silksong/files/'.length)); return true; }
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(obj)); };
  const status = () => { const inst = installed(), other = !inst && !(job && ['list', 'download', 'unpack'].includes(job.phase)) && otherJob(); const j = other || job; return { installed: !!inst, bytes: inst ? inst.bytes : 0, job: j ? { phase: j.phase, done: j.done, total: j.total, file: j.file, error: j.error } : null }; };
  if (p === '/silksong/api/status') { send(200, status()); return true; }
  if (p === '/silksong/api/install' && url.searchParams.get('go')) {
    if (!installed() && !(job && ['list', 'download', 'unpack'].includes(job.phase)) && !otherJob()) install();
    send(200, status()); return true;
  }
  if (p === '/silksong/api/cancel' && url.searchParams.get('go')) { if (job && job.ctrl && job.phase === 'download') job.ctrl.abort(); send(200, status()); return true; }
  send(404, { error: 'Not found' }); return true;
}

// `node server/silksong.js <DATA dir>` downloads it without the server running
if (process.argv[1] && process.argv[1].endsWith('silksong.js') && process.argv[2]) {
  initSilksong(path.resolve(process.argv[2]));
  if (installed()) { console.log('already installed'); process.exit(0); }
  install().then(() => { console.log(job.phase, job.error || ''); process.exit(job.phase === 'done' ? 0 : 1); });
  setInterval(() => console.log(job.phase, Math.round(job.done / 1e6) + '/' + Math.round(job.total / 1e6) + ' MB', job.file), 30000);
}

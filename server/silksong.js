// Hollow Knight: Silksong (Game Stash) — downloaded ONCE onto this server and played from here.
// (v1 used the web-ports build, which boots to a black screen; v2 uses 30nnguyen/silksong-webport, ~2.5 GB, and
// reuses any v1 files with the same name and size.) The server fetches everything, resuming where it left off.
//   GET  /silksong/api/status            → { installed, job, bytes }
//   GET  /silksong/api/install?go=1      → starts (or resumes) the download; safe to call again
//   GET  /silksong/api/cancel?go=1       → stops it (keeps what's done)
//   GET  /silksong/files/<path>          → the game files (ranges, CORS *); pages run sandboxed like Game Stash games
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { serveUgsHtml } from './games.js';

// The working web port (github.com/30nnguyen/silksong-webport): its page + scripts from the repo's src/, the engine
// build from its GitHub Pages site, and the 2.5 GB of game assets from its Hugging Face dataset.
const SHELL_REPO = '30nnguyen/silksong-webport', PAGES = 'https://30nnguyen.github.io/silksong-webport/';
const HF = 'namborghini/silksong-webport-assets';
const VERSION = 2;
let DIR = '', FILES = '', OLD = '';
let job = null;            // { phase, done, total, file, error, started, ctrl }
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.webm': 'video/webm', '.png': 'image/png', '.ico': 'image/x-icon', '.xml': 'text/xml', '.wasm': 'application/wasm' };

export function initSilksong(DATA) {
  DIR = path.join(DATA, '.silksong'); FILES = path.join(DIR, 'files'); OLD = path.join(DIR, 'old');
  try { if (installed()) patchShell(); } catch {}
}
const installed = () => { try { const j = JSON.parse(fs.readFileSync(path.join(DIR, 'installed.json'), 'utf8')); return j.v === VERSION ? j : null; } catch { return null; } };
const sizeOf = f => { try { return fs.statSync(f).size; } catch { return -1; } };
const getJson = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'SanjivramOS', accept: 'application/json' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${r.status} when listing the game files (${new URL(url).host}) — try again in a few minutes`); return r.json(); };
const safeRel = p => typeof p === 'string' && !p.split('/').some(s => !s || s === '.' || s === '..' || s.startsWith('.'));

// every file: { rel (where it goes), url, size (0 = unknown) }
async function fileList() {
  const out = [];
  const t = await getJson(`https://api.github.com/repos/${SHELL_REPO}/git/trees/HEAD?recursive=1`);
  for (const x of t.tree || []) {
    if (x.type !== 'blob' || !x.path.startsWith('src/')) continue;
    const rel = x.path.slice(4);
    if (/^(scripts\/|package|README|\.)/.test(rel) || !safeRel(rel)) continue;
    out.push({ rel, url: `https://raw.githubusercontent.com/${SHELL_REPO}/HEAD/${x.path.split('/').map(encodeURIComponent).join('/')}`, size: x.size || 0 });
  }
  for (const f of ['w-pt.data.unityweb', 'w-pt.framework.js.unityweb', 'w-pt.wasm.unityweb']) out.push({ rel: 'Build/' + f, url: PAGES + 'Build/' + f, size: 0, build: true });
  const h = await getJson(`https://huggingface.co/api/datasets/${HF}/tree/main?recursive=1`);
  for (const x of h) if (x.type === 'file' && x.path.startsWith('StreamingAssets/') && safeRel(x.path)) out.push({ rel: x.path, url: `https://huggingface.co/datasets/${HF}/resolve/main/${x.path.split('/').map(encodeURIComponent).join('/')}`, size: x.size || 0 });
  if (out.filter(x => x.rel.startsWith('StreamingAssets/')).length < 100) throw new Error('The game’s file list looks incomplete');
  return out;
}
async function download(f, signal) {
  const dest = path.join(FILES, f.rel);
  if (f.size && sizeOf(dest) === f.size) { job.done += f.size; return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // already downloaded for the old version with the same name and size? move it over instead of downloading again
  const old = path.join(OLD, f.rel);
  if (f.size && sizeOf(old) === f.size) { fs.renameSync(old, dest); job.done += f.size; return; }
  let lastErr = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    let got = 0;
    try {
      const r = await fetch(f.url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15 * 60000)]), headers: { 'user-agent': 'SanjivramOS' } });
      if (!r.ok) throw new Error(`${r.status} for ${f.rel}`);
      const count = new Transform({ transform(chunk, _e, cb) { got += chunk.length; job.done += chunk.length; cb(null, chunk); } });
      await pipeline(Readable.fromWeb(r.body), count, fs.createWriteStream(dest + '.tmp'));
      if (f.size && sizeOf(dest + '.tmp') !== f.size) throw new Error(`${f.rel} came out the wrong size`);
      fs.renameSync(dest + '.tmp', dest);
      if (!f.size) job.total += got;
      return;
    } catch (e) {
      job.done -= got; lastErr = e;
      if (signal.aborted) throw new Error('Stopped');
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr || new Error('Download failed: ' + f.rel);
}
// In the Game Stash sandbox, Cache Storage is a stand-in that keeps nothing. The port saves every bundle there and
// reads it straight back, gets nothing, and gives up (stuck at 97%). With no Cache Storage at all it uses its own
// in-memory fallback instead — so hide it before the port's scripts run.
const PATCH_MARK = '<!--sj-nocaches-->';
function patchShell() {
  for (const name of ['index.html', 'local.html']) {
    const f = path.join(FILES, name); let h; try { h = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (h.includes(PATCH_MARK)) continue;
    const tag = PATCH_MARK + '<script>try{Object.defineProperty(window,"caches",{value:undefined,configurable:true,writable:true})}catch(e){}try{if(navigator.serviceWorker)Object.defineProperty(navigator,"serviceWorker",{value:undefined,configurable:true})}catch(e){}</script>';
    const m = /<head[^>]*>/i.exec(h); h = m ? h.slice(0, m.index + m[0].length) + tag + h.slice(m.index + m[0].length) : tag + h;
    fs.writeFileSync(f, h);
  }
}
export function silksongPatch() { if (DIR) patchShell(); }
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }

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
    // an install of the old (broken) port becomes the "old" folder its matching files are taken from
    if (fs.existsSync(path.join(DIR, 'unzipped.ok')) && !fs.existsSync(OLD)) { fs.renameSync(FILES, OLD); fs.rmSync(path.join(DIR, 'unzipped.ok'), { force: true }); fs.rmSync(path.join(DIR, 'tree.json'), { force: true }); }
    const list = await fileList();
    job.total = list.reduce((s, x) => s + x.size, 0);
    job.phase = 'download';
    await pool(list.filter(x => !x.build), 4, async x => { job.file = x.rel; await download(x, ctrl.signal); });
    await pool(list.filter(x => x.build), 2, async x => { job.file = x.rel; await download(x, ctrl.signal); });
    patchShell();
    // the port also looks for the Addressables settings/catalog in a same-origin /aa-meta/ folder
    fs.mkdirSync(path.join(FILES, 'aa-meta'), { recursive: true });
    for (const f of ['settings.json', 'catalog.bin', 'catalog.hash']) { const src = path.join(FILES, 'StreamingAssets/aa', f); if (fs.existsSync(src)) fs.copyFileSync(src, path.join(FILES, 'aa-meta', f)); }
    fs.rmSync(OLD, { recursive: true, force: true });
    let bytes = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else bytes += fs.statSync(f).size; } }; walk(FILES);
    fs.writeFileSync(path.join(DIR, 'installed.json'), JSON.stringify({ v: VERSION, at: Date.now(), bytes }));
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
  const askH = String(req.headers['access-control-request-headers'] || '').replace(/[^\w ,-]/g, '').slice(0, 300);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS', 'access-control-allow-headers': askH || 'range', 'access-control-expose-headers': 'content-length, content-range, accept-ranges, etag', 'access-control-max-age': '86400' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (!st || !st.isFile()) { res.writeHead(404, cors); res.end('Not found'); return; }
  if (/\.html?$/i.test(file)) { serveUgsHtml(req, res, file); return; }   // sandboxed like every Game Stash game, with its storage shims
  const headers = { ...cors, 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'max-age=604800' };
  // these are a third-party game's files: any page or script among them runs sandboxed (its own opaque origin), never as SanjivramOS
  if (/\.(html?|svg|xml)$/i.test(file)) headers['content-security-policy'] = 'sandbox allow-scripts allow-pointer-lock allow-downloads allow-orientation-lock';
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

// SanjiDroid: our own build of wasmdroid (Android 17 / LineageOS 24 on unkernel, Linux compiled to WebAssembly), built
// from source by the GitHub Actions workflow in the PRIVATE repo BabuManian/sanjidroid and published there as a release.
// This module downloads that release with the `gh` that's signed in on this computer, checks it, and runs wasmdroid's own
// local server (local/serve-local.mjs: the page, the image by range, a stand-in for its Cloudflare Worker) on
// 127.0.0.1:8497, plus an HTTPS front on 0.0.0.0:8498 (this server's self-signed certificate) for other devices: the page
// needs cross-origin isolation, which browsers give only to secure pages (https, or localhost).
//   GET  /sanjidroid/api/status            → { installed, running, phase, pct, msg, release, port, httpsPort }
//   POST /sanjidroid/api/install|start|stop → owner only
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { ensureCert } from './tls.js';

const REPO = process.env.SJ_DROID_REPO || 'BabuManian/sanjidroid';
const ROOT = path.join(os.homedir(), 'sanjidroid-run');
const DL = path.join(ROOT, 'dl'), APP = path.join(ROOT, 'app'), IMG = path.join(ROOT, 'image'), SET = path.join(ROOT, 'set');
const PORT = +(process.env.SJ_DROID_PORT || 8497), HTTPS_PORT = +(process.env.SJ_DROID_HTTPS_PORT || 8498);
const GH = process.env.SJ_GH || 'gh';
let DATA = '', gate = () => 'Not ready', child = null, front = null;
const st = { phase: 'none', pct: 0, msg: '', release: '' };
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const installed = () => fs.existsSync(path.join(IMG, 'android.erofs')) && fs.existsSync(path.join(APP, 'local', 'serve-local.mjs')) && fs.existsSync(path.join(APP, 'site', 'dist'));
const run = (cmd, args, opts = {}) => new Promise((ok, bad) => execFile(cmd, args, { maxBuffer: 64e6, timeout: opts.timeout || 0, ...opts }, (e, out, err) => e ? bad(new Error((err || e.message).toString().trim().split('\n').pop())) : ok(out)));
const dirBytes = d => { let n = 0; try { for (const f of fs.readdirSync(d)) n += fs.statSync(path.join(d, f)).size; } catch {} return n; };
const sha256 = f => new Promise((ok, bad) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', bad); });

async function install() {
  if (st.phase === 'downloading' || st.phase === 'assembling') return;
  try {
    Object.assign(st, { phase: 'downloading', pct: 0, msg: 'Looking for the newest build…' });
    const rel = JSON.parse(await run(GH, ['release', 'view', '--repo', REPO, '--json', 'tagName,assets']));
    const total = rel.assets.reduce((a, x) => a + (x.size || 0), 0); st.release = rel.tagName;
    fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
    st.msg = `Downloading ${rel.tagName} (${(total / 1e9).toFixed(2)} GB)…`;
    const tick = setInterval(() => { st.pct = Math.min(99, Math.round(100 * dirBytes(DL) / (total || 1))); }, 1500);
    try { await run(GH, ['release', 'download', rel.tagName, '--repo', REPO, '--dir', DL, '--clobber']); } finally { clearInterval(tick); }
    Object.assign(st, { phase: 'assembling', pct: 0, msg: 'Putting the Android image together…' });
    fs.mkdirSync(IMG, { recursive: true }); fs.mkdirSync(SET, { recursive: true });
    const parts = fs.readdirSync(DL).filter(f => /^android\.erofs\.part\d+$/.test(f)).sort();
    if (!parts.length) throw new Error('The release has no Android image');
    const out = path.join(IMG, 'android.erofs.tmp'), w = fs.createWriteStream(out);
    for (const p of parts) { await new Promise((ok, bad) => { const r = fs.createReadStream(path.join(DL, p)); r.on('error', bad); r.on('end', ok); r.pipe(w, { end: false }); }); }
    await new Promise(ok => w.end(ok));
    st.msg = 'Checking the image…';
    const want = fs.readFileSync(path.join(DL, 'android.erofs.sha256'), 'utf8').trim(), got = await sha256(out);
    if (want !== got) throw new Error('The downloaded image is damaged (checksum differs). Try again.');
    fs.renameSync(out, path.join(IMG, 'android.erofs'));
    for (const f of ['android.id', 'image.json']) if (fs.existsSync(path.join(DL, f))) fs.copyFileSync(path.join(DL, f), path.join(IMG, f));
    st.msg = 'Unpacking the page…';
    fs.rmSync(APP, { recursive: true, force: true }); fs.mkdirSync(APP, { recursive: true });
    await run('tar', ['-xzf', path.join(DL, 'sanjidroid-site.tar.gz'), '-C', APP]);
    for (const p of parts) fs.rmSync(path.join(DL, p), { force: true });   // the image is assembled: don't keep it twice
    fs.writeFileSync(path.join(ROOT, 'release.txt'), rel.tagName);
    Object.assign(st, { phase: 'ready', pct: 100, msg: `Installed ${rel.tagName}` });
  } catch (e) { Object.assign(st, { phase: 'error', msg: /release not found|no releases/i.test(e.message) ? 'No build yet: the GitHub build hasn’t finished.' : e.message }); }
}

function start() {
  if (child && child.exitCode === null) return;
  if (!installed()) throw new Error('Download SanjiDroid first');
  fs.mkdirSync(SET, { recursive: true });
  child = spawn(process.execPath, [path.join(APP, 'local', 'serve-local.mjs')], {
    cwd: APP, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, PORT: String(PORT), SITE_DIR: path.join(APP, 'site', 'dist'), IMAGE_FILE: path.join(IMG, 'android.erofs'), SET_DIR: SET, V_DIR: path.join(APP, 'unkernel') },
  });
  let err = ''; child.stderr.on('data', d => { err = (err + d).slice(-2000); });
  child.on('exit', code => { if (code) Object.assign(st, { msg: 'SanjiDroid stopped: ' + (err.trim().split('\n').pop() || 'exit ' + code) }); });
  if (!front) {   // HTTPS for other devices (cross-origin isolation needs a secure page)
    try {
      const tls = ensureCert(DATA);
      front = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
        const up = http.request({ host: '127.0.0.1', port: PORT, method: req.method, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${PORT}` } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
        up.on('error', () => { if (!res.headersSent) { res.writeHead(502); res.end('SanjiDroid is not running'); } }); req.pipe(up);
      });
      front.on('error', e => console.error('[sanjidroid] https front:', e.message));
      front.listen(HTTPS_PORT, '0.0.0.0');
    } catch (e) { console.error('[sanjidroid] https front off:', e.message); }
  }
}
function stop() { try { child && child.kill(); } catch {} child = null; }

export function initSanjiDroid(dataDir, ownerGate) {
  DATA = dataDir; gate = ownerGate;
  try { st.release = fs.readFileSync(path.join(ROOT, 'release.txt'), 'utf8').trim(); } catch {}
  if (installed()) st.phase = 'ready';
  process.on('exit', stop);
}

export async function sanjiDroidApi(req, res, url) {
  const p = url.pathname.slice('/sanjidroid/api/'.length);
  if (p === 'status') return send(res, 200, { ...st, installed: installed(), running: !!(child && child.exitCode === null), port: PORT, httpsPort: HTTPS_PORT, owner: !gate(req) });
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (gate(req)) return send(res, 403, { error: 'Only the owner of this SanjivramOS can do that.' });
  let same = false; try { same = new URL(req.headers.origin).host === req.headers.host; } catch {}
  if (!same) return send(res, 403, { error: 'Forbidden' });
  try {
    if (p === 'install') { install(); return send(res, 200, { ok: true }); }
    if (p === 'start') { start(); return send(res, 200, { ok: true }); }
    if (p === 'stop') { stop(); return send(res, 200, { ok: true }); }
  } catch (e) { return send(res, 400, { error: e.message }); }
  return send(res, 404, { error: 'Not found' });
}

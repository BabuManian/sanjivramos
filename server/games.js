// Game sites downloaded by termux/game.sh into ~/games/<name>, served by this server at /games/<name>/.
// Some sites link to absolute paths (/images/...) as if they owned the whole website; requests like that coming
// from a game page are redirected into that game's folder, so its pages keep working under /games/<name>/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { rewriteBlocked, RUNTIME_PATCH, serveUgsGh, originOf } from './ugsgh.js';

const DIR = path.resolve(process.env.GAMES_DIR || path.join(os.homedir(), 'games'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jsonc': 'application/json', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.swf': 'application/x-shockwave-flash'
};

/** Names of the downloaded games. */
export const installedGames = () => {
  try { return fs.readdirSync(DIR).filter(n => /^[\w.-]+$/.test(n) && !n.startsWith('.') && !n.endsWith('.part') && fs.statSync(path.join(DIR, n)).isDirectory()); }
  catch { return []; }
};

/** For a request SanjivramOS itself doesn't serve: if a game page asked for it, the same path inside that game. */
export function gameRedirect(req, url) {
  let ref;
  try { ref = new URL(req.headers.referer); } catch { return null; }
  if (ref.host !== req.headers.host) return null;
  const m = /^\/games\/([\w.-]+)\//.exec(ref.pathname);
  return m && installedGames().includes(m[1]) ? `/games/${m[1]}${url.pathname}${url.search}` : null;
}

// Game Stash (~/games/ugs): third-party single-file games. They're served as sandboxed pages (their own "opaque"
// origin), so they can't read SanjivramOS logins, storage or call its APIs. Sandboxed pages have no localStorage, so a
// small stand-in is put at the top of each page: it keeps the game's data in memory and sends it to the Game Stash
// window (postMessage), which saves it and hands it back next time through the frame's name.
const UGS_CSP = 'sandbox allow-scripts allow-forms allow-pointer-lock allow-popups allow-modals allow-downloads allow-orientation-lock allow-presentation';
const UGS_SHIM = `<script>(function(){try{localStorage.length;return}catch(e){}var P='__sjugs:',d={};try{window.__sjugsParent=window.parent}catch(e){}try{var h=location.hash,i=h.indexOf('__sjugs=');if(i>=0){d=JSON.parse(decodeURIComponent(h.slice(i+8)))||{};var rest=h.slice(0,i).replace(/[#&]$/,'');try{history.replaceState(history.state,'',location.pathname+location.search+(rest&&rest!=='#'?rest:''))}catch(e){}}else if(String(window.name).indexOf(P)===0)d=JSON.parse(window.name.slice(P.length))||{}}catch(e){}var t;function save(){clearTimeout(t);t=setTimeout(function(){try{(window.__sjugsParent||parent).postMessage({sjugsSave:d},'*')}catch(e){}},500)}function mk(m,keep){var o={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v);keep&&save()},removeItem:function(k){delete m[String(k)];keep&&save()},clear:function(){for(var k in m)delete m[k];keep&&save()},key:function(i){var a=Object.keys(m);return i<a.length?a[i]:null}};Object.defineProperty(o,'length',{get:function(){return Object.keys(m).length}});return new Proxy(o,{get:function(t,p){if(p in t)return t[p];return typeof p==='string'&&Object.prototype.hasOwnProperty.call(m,p)?m[p]:undefined},set:function(t,p,v){t.setItem(p,v);return true},deleteProperty:function(t,p){t.removeItem(p);return true},has:function(t,p){return p in t||Object.prototype.hasOwnProperty.call(m,p)},ownKeys:function(){return Object.keys(m)},getOwnPropertyDescriptor:function(t,p){return Object.prototype.hasOwnProperty.call(m,p)?{value:m[p],enumerable:true,configurable:true}:undefined}})}try{Object.defineProperty(window,'localStorage',{value:mk(d,true),configurable:true});Object.defineProperty(window,'sessionStorage',{value:mk({},false),configurable:true})}catch(e){}try{window.__sjugsStore={d:d,save:save}}catch(e){}try{var c='';Object.defineProperty(document,'cookie',{get:function(){return c},set:function(v){var kv=String(v).split(';')[0];var k=kv.split('=')[0].trim();var a=c?c.split('; ').filter(function(x){return x.split('=')[0]!==k}):[];a.push(kv.trim());c=a.join('; ')},configurable:true})}catch(e){}})();</script>`;
// Sandboxed pages also throw on window.caches (Unity games use it to cache their files): give them an empty one.
const UGS_CACHES = `<script>(function(){try{window.caches;return}catch(e){}var R=function(v){return Promise.resolve(v)};function C(){}C.prototype={match:function(){return R(void 0)},matchAll:function(){return R([])},add:function(){return R()},addAll:function(){return R()},put:function(){return R()},delete:function(){return R(false)},keys:function(){return R([])}};var S={open:function(){return R(new C())},has:function(){return R(false)},delete:function(){return R(false)},keys:function(){return R([])},match:function(){return R(void 0)}};try{Object.defineProperty(window,'caches',{value:S,configurable:true})}catch(e){}})();</script>`;
// IndexedDB + service-worker stand-ins for the sandboxed pages (browser code in ugs-shim-browser.js)
const UGS_EXTRA = (() => { try { return '<script>' + fs.readFileSync(new URL('./ugs-shim-browser.js', import.meta.url), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>'; } catch { return ''; } })();
// Claude control agent (remote-agent.js): lets Quick Settings → Claude control click/type/eval inside game frames.
const UGS_AGENT = (() => { try { return '<script>' + fs.readFileSync(new URL('./remote-agent.js', import.meta.url), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>'; } catch { return ''; } })();
// Mouse/keyboard: some game templates (the Yandex "PluginYG2" one used by Steal A Brainrot, the Obby Swing/Friends ones…)
// cover the whole page with an invisible button whenever the game loses focus, removed only when it gets focus back.
// In a SanjivramOS window focus leaves the game every time you touch the desktop, dock or a notification, so your
// next click hit that button instead of the game and it never got the mouse. Pre-setting the template's own
// "already installed" flag skips it. Clicking a game's canvas also gives it the keyboard focus.
const UGS_FOCUS = `<script>(function(){window.blurFocusHandlersInstalled=true;document.addEventListener('pointerdown',function(e){var t=e.target;if(t&&t.tagName==='CANVAS'&&document.activeElement!==t&&t.hasAttribute('tabindex'))try{t.focus({preventScroll:true})}catch(x){}},true)})();</script>`;
const YA_TOP = `<script>(function(){try{Object.defineProperty(window,'parent',{get:function(){return window},configurable:true});Object.defineProperty(window,'top',{get:function(){return window},configurable:true})}catch(e){}})();</script>`;
/** Adds the storage/IndexedDB shims (and the blocked-jsDelivr fix) at the top of a Game Stash page. */
export function injectUgs(html, req) {
  // ~400 pages are still wrapped as old Google Gadgets (<Module><Content><![CDATA[ … ]]>): browsers show the leftover "]]>" and a scroll bar
  if (/^\s*<Module\b/i.test(html)) html = html.replace(/<\/?Module\b[^>]*>|<ModulePrefs\b[^>]*>|<Content\b[^>]*>(\s*<!\[CDATA\[)?|\]\]>\s*<\/Content>|<\/Content>/gi, '');
  html = rewriteBlocked(html, req ? originOf(req) : '');
  const head = /<head[^>]*>/i.exec(html.slice(0, 65536)), dt = /<!doctype[^>]*>/i.exec(html.slice(0, 65536));
  const at = head ? head.index + head[0].length : dt ? dt.index + dt[0].length : 0;
  // The Yandex Games SDK, when it has a parent window, waits for the Yandex site to answer it, so the game never starts:
  // pages using it are shown as if they were the top window (saves still reach SanjivramOS through __sjugsParent).
  const ya = /yandex-sdk|yandex\.(ru|com)\/games\/sdk/i.test(html) ? YA_TOP : '';
  return html.slice(0, at) + UGS_CACHES + UGS_SHIM + UGS_EXTRA + UGS_AGENT + RUNTIME_PATCH + UGS_FOCUS + ya + html.slice(at);
}
/** /ugs-gh/...: Game Stash files of accounts jsDelivr blocked, fetched from GitHub (ugsgh.js). */
export const serveUgsGithub = (req, res, url) => serveUgsGh(req, res, url, { csp: UGS_CSP, inject: injectUgs });
export function serveUgsHtml(req, res, file) {
  const html = injectUgs(fs.readFileSync(file, 'utf8'), req);
  const buf = Buffer.from(html);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'content-security-policy': UGS_CSP, 'access-control-allow-origin': '*' });
  res.end(req.method === 'HEAD' ? undefined : buf);
}

// Text files are sent gzipped (index.html shrinks from ~1.7 MB to ~400 KB); each file is compressed once per change. index.js uses this too.
export const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json|xml)|image\/svg)/;
const gzCache = new Map();
export function gzipped(file, etag, cb) {
  const hit = gzCache.get(file);
  if (hit && hit.etag === etag) { cb(null, hit.buf); return; }
  fs.readFile(file, (err, raw) => {
    if (err) { cb(err); return; }
    zlib.gzip(raw, { level: 6 }, (e, buf) => {
      if (!e) { gzCache.set(file, { etag, buf }); if (gzCache.size > 64) gzCache.delete(gzCache.keys().next().value); }
      cb(e, buf);
    });
  });
}

/** Serves /games/<name>/...; returns false for other paths. */
export function serveGame(req, res, url) {
  const m = /^\/games\/([\w.-]+)(\/.*)?$/.exec(url.pathname);
  if (!m) return false;
  if (!m[2]) { res.writeHead(301, { location: `/games/${m[1]}/` }); res.end(); return true; }
  let rel;
  try { rel = decodeURIComponent(m[2]); } catch { res.writeHead(400); res.end(); return true; }
  const root = path.join(DIR, m[1]);
  let file = path.join(root, path.normalize(rel));
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); res.end(); return true; }
  if (/(^|\/)\.git(\/|$)/.test(rel)) { res.writeHead(404); res.end(); return true; }
  let st;
  try {
    st = fs.statSync(file);
    if (st.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: url.pathname + '/' + url.search }); res.end(); return true; }
      file = path.join(file, 'index.html'); st = fs.statSync(file);
    }
  } catch { st = null; }
  if (!st || !st.isFile()) {
    const nf = path.join(root, '404.html');
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    if (fs.existsSync(nf)) fs.createReadStream(nf).pipe(res); else res.end('Not found');
    return true;
  }
  const ugs = m[1] === 'ugs';
  if (ugs && /\.html?$/i.test(file)) { serveUgsHtml(req, res, file); return true; }
  const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': ugs ? 'max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff' };
  // the sandbox CSP is for anything that can open as a page; on a script it would stop it running as a Worker (importScripts fails)
  if (ugs) { if (/html|xml|svg/.test(headers['content-type']) || headers['content-type'] === 'application/octet-stream') headers['content-security-policy'] = UGS_CSP; headers['access-control-allow-origin'] = '*'; }
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    const start = r[1] ? +r[1] : Math.max(0, st.size - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); return true; }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file, { start, end }).pipe(res);
    return true;
  }
  headers.etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`; headers.vary = 'Accept-Encoding';
  if (req.headers['if-none-match'] === headers.etag) { res.writeHead(304, headers); res.end(); return true; }
  // big files (over 8 MB) are streamed as they are: compressing them would hold the whole file in memory
  if (COMPRESSIBLE.test(headers['content-type']) && st.size > 1024 && st.size < 8e6 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    gzipped(file, headers.etag, (e, buf) => {
      if (e) { res.writeHead(500); res.end(); return; }
      res.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': buf.length });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
    return true;
  }
  res.writeHead(200, { ...headers, 'content-length': st.size });
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
  return true;
}

/* ===================== Download API for a game site (used by Seraph's "Download" button) =====================
   GET /games-api/<site>/list            → the site's games and apps (name, thumbnail, size) and its shared files
   GET /games-api/<site>/files?…         → every file path for a selection (to save into browser storage)
   GET /games-api/<site>/zip?…           → a .zip (or .tar without zip) of a selection, streamed
   Selection: items=<id>,<id>… (ids like "games/slope") and/or kind=games|apps|all; core=1 adds the shared site files. */
import { spawn, execFileSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const SKIP = new Set(['.git', 'node_modules']);
const fsp = fs.promises;
/** Walks a folder without blocking the server (a game site can be many GB and hundreds of thousands of files). */
async function walk(dir, cb, rel = '') {
  let list; try { list = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const d of list) {
    if (SKIP.has(d.name)) continue;
    const p = path.join(dir, d.name), r = rel ? rel + '/' + d.name : d.name;
    if (d.isDirectory()) await walk(p, cb, r);
    else if (d.isFile()) { try { cb(r, (await fsp.stat(p)).size); } catch {} }
  }
}
const catalogs = new Map(), building = new Map();
/** The site's games/apps list with sizes. Built in the background once, then cached for 30 minutes. */
function catalog(site) {
  const hit = catalogs.get(site);
  if (hit && Date.now() - hit.at < 30 * 60000) return Promise.resolve(hit.data);
  if (!building.has(site)) building.set(site, buildInWorker(site).then(data => { catalogs.set(site, { at: Date.now(), data }); return data; }).finally(() => building.delete(site)));
  // A stale list is still fine to show while a fresh one is built.
  return hit ? Promise.resolve(hit.data) : building.get(site);
}
/** Counting the sizes of thousands of files keeps the disk busy for a while, so it runs in a worker thread:
 *  the server keeps answering everything else meanwhile. */
function buildInWorker(site) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { site } });
    w.once('message', m => (m.error ? reject(new Error(m.error)) : resolve(m.data)));
    w.once('error', reject);
    w.once('exit', code => { if (code) reject(new Error('catalog worker exited ' + code)); });
  });
}
if (!isMainThread && workerData && workerData.site) {
  buildCatalog(workerData.site).then(data => parentPort.postMessage({ data }), err => parentPort.postMessage({ error: err.message }));
}
async function buildCatalog(site) {
  const root = path.join(DIR, site);
  const items = new Map();
  for (const [kind, folder] of [['game', 'games'], ['app', 'apps']]) {
    let html = ''; try { html = await fsp.readFile(path.join(root, folder, 'index.html'), 'utf8'); } catch {}
    for (const m of html.matchAll(/<a\b[^>]*href="([^"#?:]+?)\/index\.html"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const sub = path.posix.normalize(m[1]).replace(/^\.\//, '');
      if (sub.startsWith('..') || !fs.existsSync(path.join(root, folder, sub))) continue;
      const id = `${folder}/${sub}`;
      if (items.has(id)) continue;
      const name = ((/<h2>([^<]*)<\/h2>/i.exec(m[2]) || [])[1] || sub).trim();
      const thumb = (/url\(['"]?([^'")]+)['"]?\)/i.exec(m[2]) || [])[1] || '';
      items.set(id, { id, kind, name, thumb: thumb ? path.posix.normalize(path.posix.join(folder, thumb)) : '' });
    }
    try {
      for (const d of await fsp.readdir(path.join(root, folder), { withFileTypes: true })) {
        if (!d.isDirectory() || SKIP.has(d.name)) continue;
        const id = `${folder}/${d.name}`;
        if (![...items.keys()].some(k => k === id || k.startsWith(id + '/'))) items.set(id, { id, kind, name: d.name, thumb: '' });
      }
    } catch {}
  }
  for (const it of items.values()) { let size = 0, files = 0; await walk(path.join(root, it.id), (r, s) => { size += s; files++; }); it.size = size; it.files = files; }
  let coreSize = 0, coreFiles = 0;
  const core = [];
  try { for (const d of await fsp.readdir(root, { withFileTypes: true })) if (!SKIP.has(d.name) && !d.name.startsWith('.') && !['games', 'apps', 'CNAME'].includes(d.name)) core.push(d.name); } catch {}
  for (const n of core) {
    const p = path.join(root, n);
    try { if ((await fsp.stat(p)).isDirectory()) await walk(p, (r, s) => { coreSize += s; coreFiles++; }); else { coreSize += (await fsp.stat(p)).size; coreFiles++; } } catch {}
  }
  const listPages = ['games/index.html', 'apps/index.html'].filter(f => fs.existsSync(path.join(root, f)));
  return { site, items: [...items.values()].sort((a, b) => a.name.localeCompare(b.name)), core: { size: coreSize, files: coreFiles, entries: core, pages: listPages }, zip: hasZip() };
}
let zipOk = null;
const hasZip = () => { if (zipOk === null) { try { execFileSync('sh', ['-c', 'command -v zip'], { stdio: 'ignore' }); zipOk = true; } catch { zipOk = false; } } return zipOk; };
/** The folders and files (relative to the site) a request selects; only ids from the catalog are accepted. */
function selection(cat, q) {
  const kind = q.get('kind'), ids = new Set((q.get('items') || '').split(',').filter(Boolean));
  const chosen = cat.items.filter(it => kind === 'all' || (kind === 'games' && it.kind === 'game') || (kind === 'apps' && it.kind === 'app') || ids.has(it.id));
  const paths = chosen.map(it => it.id);
  if (q.get('core') === '1' || kind === 'all') paths.unshift(...cat.core.entries, ...cat.core.pages);
  return { chosen, paths };
}

export function gamesApi(req, res, url) {
  const m0 = /^\/games-api\/([\w.-]+)\/(list|files|zip)$/.exec(url.pathname);
  if (!m0) return false;
  apiAsync(req, res, url, m0).catch(err => { try { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: err.message })); } catch {} });
  return true;
}
async function apiAsync(req, res, url, m) {
  const [, site, action] = m;
  if (!installedGames().includes(site)) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"No such site"}'); return true; }
  const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const cat = await catalog(site);
  if (action === 'list') { json(200, cat); return true; }
  const root = path.join(DIR, site), { chosen, paths } = selection(cat, url.searchParams);
  if (!paths.length) { json(400, { error: 'Nothing selected' }); return true; }
  if (action === 'files') {
    const files = []; let size = 0;
    for (const p of paths) {
      const abs = path.join(root, p);
      try { const st = await fsp.stat(abs); if (st.isDirectory()) await walk(abs, (r, s) => { files.push(p + '/' + r); size += s; }); else { files.push(p); size += st.size; } } catch {}
    }
    json(200, { files, size, items: chosen.map(c => c.id) });
    return true;
  }
  // zip: stream it, uncompressed (game files are mostly compressed already) so it starts at once and works for GBs (zip64).
  const what = url.searchParams.get('kind') === 'all' ? 'everything' : url.searchParams.get('kind') || `${chosen.length}-items`;
  const useZip = hasZip();
  const child = useZip
    ? spawn('zip', ['-r', '-0', '-q', '-', ...paths, '-x', '*/.git/*', '.git/*'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
    : spawn('tar', ['-c', '--exclude=.git', '-f', '-', ...paths], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  res.writeHead(200, { 'content-type': useZip ? 'application/zip' : 'application/x-tar', 'content-disposition': `attachment; filename="${site}-${what}.${useZip ? 'zip' : 'tar'}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  child.stdout.pipe(res);
  child.on('error', () => res.destroy());
  res.on('close', () => { try { child.kill(); } catch {} });
  return true;
}

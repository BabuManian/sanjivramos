// jsDelivr has blocked some GitHub accounts that Game Stash games load their files from ("User X is blocked"), so those
// games sat on their loading screen forever. The files are still on GitHub, so for those accounts the game pages are
// pointed at /ugs-gh/<user>/<repo>/<ref>/<path> instead: this server fetches the file from GitHub (raw, or the LFS media
// host for big files) and sends it with the right type, CORS and the same sandbox as every Game Stash page.
import path from 'node:path';

/** GitHub accounts jsDelivr refuses (checked 2026-12-27: every account used by ~/games/ugs). Lower case. */
export const JSD_BLOCKED = ['genizy', 'andreajnrcm4', 'gn-math', 'tty67hlt6jf6', 'co6cohad', 'comt7xc6', '6xgungmaster',
  // not blocked, but jsDelivr won't serve them ("Package size exceeded" over 50 MB, or a branch name that no longer exists)
  'eazy-man', 'degloved-net', 'therareocelot', 'danielyxie'];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.javascript': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf'
};
const TEXT = /^(text\/|application\/(json|xml))/;
const RE = new RegExp(String.raw`(?:https?:)?\/\/cdn\.jsdelivr\.net\/gh\/(` + JSD_BLOCKED.map(u => u.replace(/[-]/g, '\\-')).join('|') + String.raw`)\/([\w.-]+?)(?:@([\w./-]+?))?\/`, 'gi');

/** Points jsDelivr links of blocked accounts at /ugs-gh/ (in a page, script or data file). */
// jsDelivr's "latest" (newest release, else default branch) has no GitHub-raw equivalent; HEAD is the default branch.
const refOf = ref => !ref || /^latest$/i.test(ref) ? 'HEAD' : ref;
/** The address games should use for this server (absolute: some pages set <base href> to a CDN). */
export const originOf = req => `${String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || (req.socket.encrypted ? 'https' : 'http')}://${req.headers.host}`;
/** Points jsDelivr links of blocked accounts at <origin>/ugs-gh/ (in a page, script or data file). */
export function rewriteBlocked(text, origin = '') {
  return text.replace(RE, (m, u, r, ref) => `${origin}/ugs-gh/${u}/${r}/${refOf(ref)}/`);
}

export const BIN = /\.(zip|7z|rar|part\d+|data|unityweb|wasm|br|gz|pck|bin|obb|nes|sfc|smc|gba|gbc?|nds|n64|z64|v64|iso|cue|chd|rom|md|gen|sms|gg|pce|ws|wsc|swf|unx|mem|dat)$/i;
/** Hosts whose heavy files the server saves on first play (ugscache.js). */
export const CACHE_HOSTS = ['cdn.jsdelivr.net', 'rawcdn.githack.com', 'raw.githack.com', 'raw.githubusercontent.com', 'media.githubusercontent.com', 'cdn.emulatorjs.org'];
/** Browser code for the game pages: the same rewrite for links the game builds while it runs (fetch, XHR, new elements).
 *  Also: pages whose <base href> points at a CDN, when the game resolves a file against the page's own address instead
 *  (Unity does this for StreamingAssets, e.g. Steal A Brainrot's aa/settings.json), get it from the base like every other file. */
export const RUNTIME_PATCH = `<script>(function(){var R=new RegExp(${JSON.stringify(RE.source)},'i');var S=location.protocol+'//'+location.host,B=new RegExp(${JSON.stringify(BIN.source)},'i'),H=${JSON.stringify(CACHE_HOSTS)};function g(u){if(R.test(u))u=u.replace(R,function(m,a,b,c){return S+'/ugs-gh/'+a+'/'+b+'/'+(!c||/^latest$/i.test(c)?'HEAD':c)+'/'});return u}function f(u){try{if(typeof u!=='string')return u;u=g(u);if(/^(blob|data|about|javascript):/i.test(u))return u;var a=new URL(u,document.baseURI);var bs=document.querySelector('base[href]');if(bs&&a.host===location.host){var lp=location.pathname,D=lp.slice(0,lp.lastIndexOf('/')+1),bh=bs.href;if(bh.indexOf(S+D)!==0&&a.pathname.indexOf(D)===0&&a.pathname!==lp){u=g(new URL(a.pathname.slice(D.length)+a.search+a.hash,bh).href);a=new URL(u)}}if(!B.test(a.pathname))return u;if(a.host===location.host&&a.pathname.indexOf('/ugs-gh/')===0)return S+'/ugs-cache/gh/'+a.pathname.slice(8)+a.search;if(H.indexOf(a.host)>=0)return S+'/ugs-cache/'+a.host+a.pathname+a.search;return u}catch(e){return u}}window.__sjugsUrl=f;try{var W=window.Worker;if(W){var NW=function(u,o){var s=String(u);if(/^(blob|data):/.test(s)||(o&&o.type==='module'))return new W(f(s),o);var a=new URL(f(s),document.baseURI).href;var b=URL.createObjectURL(new Blob(['self.__sjBase='+JSON.stringify(a)+';importScripts('+JSON.stringify(a)+');'],{type:'text/javascript'}));return new W(b,o)};NW.prototype=W.prototype;window.Worker=NW}}catch(e){}try{var F=window.fetch;if(F)window.fetch=function(i,o){if(typeof i==='string')i=f(i);else if(i instanceof URL)i=f(i.href);else if(i&&i.url){var n=f(i.url);if(n!==i.url)try{i=new Request(n,i)}catch(e){}}return F.call(this,i,o)}}catch(e){}try{var O=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=f(String(u));return O.apply(this,arguments)}}catch(e){}try{[HTMLScriptElement,HTMLImageElement,HTMLAudioElement,HTMLVideoElement,HTMLSourceElement,HTMLIFrameElement].forEach(function(C){var d=Object.getOwnPropertyDescriptor(C.prototype,'src');if(d&&d.set)Object.defineProperty(C.prototype,'src',{get:d.get,set:function(v){d.set.call(this,f(String(v)))},configurable:true})});var dl=Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype,'href');if(dl&&dl.set)Object.defineProperty(HTMLLinkElement.prototype,'href',{get:dl.get,set:function(v){dl.set.call(this,f(String(v)))},configurable:true});var sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(n==='src'||n==='href')v=f(String(v));return sa.call(this,n,v)}}catch(e){}})();</script>`;

const SEG = /^[\w.-]+$/;
// Big binary files (game archives, Unity data/wasm, ROMs, Flash) aren't changed, so the browser is sent straight to GitHub
// for them: relaying them through this server is ~6× slower on a phone (Node's download is CPU-bound here).
/** Where GitHub really has <user>/<repo>/<ref>/<rest> (raw, or the LFS media host for big files), or null if it doesn't. */
export async function resolveGh(user, repo, ref, rest) {
  const probe = async ref => { try { const r = await fetch(`https://raw.githubusercontent.com/${user}/${repo}/${ref}/${rest}`, { headers: { range: 'bytes=0-99' }, signal: AbortSignal.timeout(20000) }); const b = r.ok ? Buffer.from(await r.arrayBuffer()) : null; return { ok: r.ok, lfs: !!b && b.toString('latin1').startsWith('version https://git-lfs'), ref }; } catch { return { ok: false }; } };
  let p = await probe(ref);
  if (!p.ok && ref !== 'HEAD' && !/^[0-9a-f]{40}$/i.test(ref)) p = await probe('HEAD');
  return p.ok ? (p.lfs ? 'https://media.githubusercontent.com/media/' : 'https://raw.githubusercontent.com/') + `${user}/${repo}/${p.ref}/${rest}` : null;
}
/** Serves /ugs-gh/...; returns false for other paths. inject(html) adds the Game Stash shims to a page. */
export function serveUgsGh(req, res, url, { csp, inject }) {
  const origin = originOf(req);
  const m = /^\/ugs-gh\/([\w.-]+)\/([\w.-]+)\/([\w.-]+)\/(.+)$/.exec(url.pathname);
  if (!m) return false;
  const [, user, repo, ref0, rest] = m, ref = refOf(ref0);
  if (!JSD_BLOCKED.includes(user.toLowerCase()) || !SEG.test(repo) || !SEG.test(ref) || /(^|\/)\.\.(\/|$)/.test(rest)) { res.writeHead(404); res.end(); return true; }
  // the sandbox CSP is only for pages (on a worker's script it makes importScripts fail)
  const head = { 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...head, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, HEAD' }); res.end(); return true; }
  let file; try { file = decodeURIComponent(rest); } catch { res.writeHead(400, head); res.end(); return true; }
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  if (/html|xml|svg/.test(type)) head['content-security-policy'] = csp;   // anything that can open as a page stays sandboxed
  let gh = `${user}/${repo}/${ref}/${rest}`;
  (async () => {
    if (BIN.test(file) && req.method !== 'OPTIONS') {
      const to = await resolveGh(user, repo, ref, rest);
      if (!to) { res.writeHead(404, { ...head, 'content-type': 'text/plain' }); res.end('Not on GitHub: ' + gh); return; }
      res.writeHead(302, { ...head, location: to, 'cache-control': ref.length === 40 ? 'max-age=604800' : 'max-age=3600' }); res.end(); return;
    }
    const opt = range => ({ headers: range ? { range } : {}, redirect: 'follow', signal: AbortSignal.timeout(60000) });
    let r = await fetch('https://raw.githubusercontent.com/' + gh, opt());
    // jsDelivr quietly maps a renamed branch (master → main…) to the default one; GitHub doesn't, so retry with HEAD
    if (r.status === 404 && ref !== 'HEAD' && !/^[0-9a-f]{40}$/i.test(ref)) { const r2 = await fetch(`https://raw.githubusercontent.com/${user}/${repo}/HEAD/${rest}`, opt()); if (r2.ok) { r = r2; gh = `${user}/${repo}/HEAD/${rest}`; } }
    let big = false;
    if (r.ok && +(r.headers.get('content-length') || 0) < 1024) {
      const b = Buffer.from(await r.arrayBuffer());
      if (b.toString('latin1', 0, 40).startsWith('version https://git-lfs')) big = true;   // a Git LFS pointer: the real file is on the media host
      else return send(r.status, b);
    }
    if (big) r = await fetch('https://media.githubusercontent.com/media/' + gh, opt(req.headers.range));
    else if (req.headers.range && r.ok) { r.body && r.body.cancel().catch(() => {}); r = await fetch('https://raw.githubusercontent.com/' + gh, opt(req.headers.range)); }
    if (!r.ok && r.status !== 206) { res.writeHead(r.status === 404 ? 404 : 502, { ...head, 'content-type': 'text/plain' }); res.end(`GitHub answered ${r.status} for ${gh}`); r.body && r.body.cancel().catch(() => {}); return; }
    if (TEXT.test(type) && r.status === 200) return send(200, Buffer.from(await r.arrayBuffer()));
    const h = { ...head, 'content-type': type, 'cache-control': ref.length === 40 ? 'max-age=604800, immutable' : 'max-age=3600', 'accept-ranges': 'bytes' };
    for (const k of ['content-length', 'content-range']) if (r.headers.get(k)) h[k] = r.headers.get(k);
    res.writeHead(r.status, h);
    if (req.method === 'HEAD' || !r.body) { res.end(); r.body && r.body.cancel().catch(() => {}); return; }
    const rd = r.body.getReader();
    res.on('close', () => rd.cancel().catch(() => {}));
    for (;;) { const { done, value } = await rd.read(); if (done) break; if (!res.write(value)) await new Promise(ok => res.once('drain', ok)); }
    res.end();
  })().catch(e => { if (!res.headersSent) { res.writeHead(502, { ...head, 'content-type': 'text/plain' }); res.end('Couldn’t reach GitHub: ' + e.message); } else res.destroy(); });
  function send(status, buf) {
    if (TEXT.test(type)) {
      let t = rewriteBlocked(buf.toString('utf8'), origin);
      if (/^text\/html/.test(type)) t = inject(t, req);
      buf = Buffer.from(t);
    }
    res.writeHead(status, { ...head, 'content-type': type, 'content-length': buf.length, 'cache-control': ref.length === 40 ? 'max-age=604800' : 'max-age=3600' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  }
  return true;
}

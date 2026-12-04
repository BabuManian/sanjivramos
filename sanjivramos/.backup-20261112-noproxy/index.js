// SanjivramOS web server: serves the OS and runs a Wisp relay for the Scramjet proxy browser.
// Run: npm start   (env: PORT, SITE_PASSWORD, DNS_SERVERS, ALLOWED_PORTS, RAMMERHEAD=0 to turn Rammerhead off,
//                   SANJIVRAM_SHELL=1 to let the Terminal and Linux apps use this machine — from this machine and your own
//                   network only (private/VPN addresses), never through the public tunnel.)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';
import ipaddr from 'ipaddr.js';
import { handleShell } from './shell.js';
import { handleVnc } from './vnc.js';
import { serveGame, gameRedirect, installedGames, gamesApi } from './games.js';
import { parseSpec, runGui, exportDesktop, removeDesktop, readJson, scanApps, iconFileOk, sysInfo, distros } from './linuxapps.js';
import { spawn } from 'node:child_process';
import { ensureDesktop } from './vnc.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Where the server keeps logs and state. The Termux install uses its own folder; system-wide installs (the Debian
// package in /opt) set SANJIVRAM_DATA to a folder the user can write to.
const DATA = path.resolve(process.env.SANJIVRAM_DATA || ROOT);
const PORT = parseInt(process.env.PORT || '8080', 10);
const PASSWORD = process.env.SITE_PASSWORD || '';
// A shell runs any command on this machine, so it's only offered behind a password.
const SHELL_ON = process.env.SANJIVRAM_SHELL === '1';
// Who may use the shell, Linux apps and desktop: this phone and any device on your own network (Wi-Fi, LAN, VPNs such
// as Tailscale/WireGuard/ZeroTier). Never through the public tunnel (Cloudflare connects from 127.0.0.1 but adds cf-* headers).
const shellOk = req => SHELL_ON && !viaTunnel(req) && fromOwnNetwork(req) && authorized(req);

// The relay only opens web connections (no email, SSH, etc.) and never reaches private networks.
logging.set_level(logging.WARN);
Object.assign(wisp.options, {
  allow_udp_streams: false,
  allow_private_ips: false,
  allow_loopback_ips: false,
  port_whitelist: (process.env.ALLOWED_PORTS || '80,443,8080,8443').split(',').map(p => parseInt(p, 10)).filter(Boolean),
  dns_servers: (process.env.DNS_SERVERS || '1.1.1.2,1.0.0.2').split(',').map(s => s.trim())   // Cloudflare DNS with malware blocking
});

// Rammerhead (optional, `npm install @rubynetwork/rh`): rewrites pages on the server, so unlike Scramjet it
// also works when SanjivramOS is opened over plain http (Scramjet's service worker needs https or localhost).
const RH_ROUTES = new Set(['/rammerhead.js', '/hammerhead.js', '/transport-worker.js', '/task.js', '/iframe-task.js', '/worker-hammerhead.js',
  '/messaging', '/sessionexists', '/deletesession', '/newsession', '/editsession', '/needpassword', '/syncLocalStorage', '/api/shuffleDict', '/mainport']);
const RH_SESSION = /^\/[a-z0-9]{32}/;
let rh = null;
if (process.env.RAMMERHEAD !== '0') {
  try {
    // Its settings file opens a disk cache (and later a sessions folder) that must already exist; npm doesn't ship them.
    const rhRoot = path.join(path.dirname(fileURLToPath(import.meta.resolve('@rubynetwork/rh/src/config.js'))), '..');
    for (const d of ['cache-js', 'sessions']) fs.mkdirSync(path.join(rhRoot, d), { recursive: true });
    const { default: config } = await import('@rubynetwork/rh/src/config.js');
    const { default: RammerheadJSMemCache } = await import('@rubynetwork/rh/src/classes/RammerheadJSMemCache.js');
    // Page addresses must match how the browser reached us (http on a LAN, https through a tunnel).
    config.getServerInfo = req => {
      let origin;
      try { origin = new URL(decodeURIComponent(/(?:^|;\s*)origin_proxy=([^;]+)/.exec(req.headers.cookie || '')[1])); }
      catch { origin = new URL(`${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}`); }
      const port = origin.port || (origin.protocol === 'https:' ? 443 : 80);
      return { hostname: origin.hostname, port, crossDomainPort: port, protocol: origin.protocol };
    };
    config.publicDir = null;
    config.jsCache = new RammerheadJSMemCache(50 * 1024 * 1024);   // in memory: no multi-GB disk cache on phones
    config.restrictSessionToIP = false;                            // tunnels make every visitor look like 127.0.0.1
    const { default: createRammerhead } = await import('@rubynetwork/rh/src/server/index.js');
    rh = createRammerhead({ logLevel: 'warn', reverseProxy: !!process.env.REVERSE_PROXY, disableLocalStorageSync: false, disableHttp2: false });
  } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND') console.error('Rammerhead failed to start:', err.message);
  }
}
const isRammerhead = pathname => RH_ROUTES.has(pathname) || RH_SESSION.test(pathname);
// Like the Wisp relay, Rammerhead must never reach this device or the local network.
const privateTarget = (pathname, search) => {
  const m = /^\/[a-z0-9]{32}[^/]*\/(.+)$/.exec(pathname);
  if (!m) return false;
  let host;
  try { host = new URL(decodeURIComponent(m[1]) + search).hostname.replace(/^\[|\]$/g, '').toLowerCase(); } catch { return false; }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (!ipaddr.isValid(host)) return false;
  return ipaddr.process(host).range() !== 'unicast';
};

// One misbehaving connection must never take the whole server down.
process.on('uncaughtException', err => console.error('error:', err.message));
process.on('unhandledRejection', err => console.error('error:', err && err.message));

// Only these files and folders are public; the server code, .git and node_modules never are.
const PUBLIC = [/^\/(index\.html|sw\.js|LICENSE|README\.md|manifest\.webmanifest)$/, /^\/proxy\//, /^\/vendor\//, /^\/build\/icon\.png$/];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.oga': 'audio/ogg', '.mp3': 'audio/mpeg', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css', '.map': 'application/json', '.md': 'text/markdown; charset=utf-8', '.webmanifest': 'application/manifest+json', '': 'text/plain; charset=utf-8' };

/** Opened in this phone's own browser (http://localhost / 127.0.0.1) — not through the Cloudflare tunnel or any
 *  other proxy, which also connect from 127.0.0.1 but add forwarding headers. Those still need the password.
 *  Turn off with LOCAL_NO_PASSWORD=0. */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const PROXY_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'cf-ray', 'cdn-loop', 'via'];
/** Came in through the Cloudflare tunnel (or another forwarding proxy running on this phone). */
const viaTunnel = req => LOOPBACK.has(req.socket.remoteAddress) ? PROXY_HEADERS.some(h => h in req.headers) : ['cf-connecting-ip', 'cf-ray', 'cdn-loop'].some(h => h in req.headers);
/** This phone, or a private/VPN address: 10.x, 172.16–31.x, 192.168.x, 100.64–127.x (Tailscale), fc00::/7, link-local. */
const OWN_RANGES = new Set(['loopback', 'private', 'carrierGradeNat', 'uniqueLocal', 'linkLocal']);
const fromOwnNetwork = req => { try { return OWN_RANGES.has(ipaddr.process(req.socket.remoteAddress || '').range()); } catch { return false; } };
const isLocalBrowser = req => process.env.LOCAL_NO_PASSWORD !== '0'
  && LOOPBACK.has(req.socket.remoteAddress)
  && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '')
  && !PROXY_HEADERS.some(h => h in req.headers);

const authorized = req => {
  if (!PASSWORD || isLocalBrowser(req)) return true;
  const m = /^Basic (.+)$/.exec(req.headers.authorization || '');
  if (!m) return false;
  const pass = Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':');
  return pass === PASSWORD;
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  if (!authorized(req)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="SanjivramOS"', 'content-type': 'text/plain' }); res.end('Password required'); return; }
  // Linux apps from the App Store: start a GUI app on the desktop, or add/remove an app in the Linux desktop's menus.
  if (url.pathname.startsWith('/linux-app/')) { linuxApp(req, res, url.pathname.slice(11)); return; }
  // Icons of installed Linux apps (only image files inside the system's icon folders).
  if (url.pathname === '/linux-icon') {
    const f = shellOk(req) && iconFileOk(url.searchParams.get('p') || '');
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' })[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" });
    fs.createReadStream(f).pipe(res);
    return;
  }
  if (url.pathname === '/sanjivram-server.json') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ app: 'SanjivramOS', proxy: 'scramjet', wisp: '/wisp/', engines: ['scramjet', ...(rh ? ['rammerhead'] : [])], shell: shellOk(req), desktop: shellOk(req), linuxApps: shellOk(req), games: installedGames() }));
    return;
  }
  if (rh && isRammerhead(url.pathname)) {
    if (privateTarget(url.pathname, url.search)) { res.writeHead(403, { 'content-type': 'text/plain' }); res.end('Blocked: local network address'); return; }
    rh.emit('request', req, res);
    return;
  }
  if (gamesApi(req, res, url)) return;
  if (serveGame(req, res, url)) return;
  // A game's link to "its" home page must not open SanjivramOS inside the game.
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const to = gameRedirect(req, url);
    if (to) { res.writeHead(302, { location: to }); res.end(); return; }
  }
  if (url.pathname === '/phone-size') {
    // Written by desktop.sh when scrcpy connects, e.g. "1080x2400".
    const m = shellOk(req) && /^(\d+)x(\d+)/.exec((() => { try { return fs.readFileSync(path.join(DATA, '.phone-size'), 'utf8'); } catch { return ''; } })());
    res.writeHead(m ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(m ? JSON.stringify({ width: +m[1], height: +m[2] }) : '{}');
    return;
  }
  let p;
  try { p = path.posix.normalize(decodeURIComponent(url.pathname)); } catch { res.writeHead(400); res.end(); return; }
  if (p === '/' || p === '') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p));
  const notFound = () => {
    const to = gameRedirect(req, url);
    if (to) { res.writeHead(302, { location: to }); res.end(); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found');
  };
  if (!file.startsWith(ROOT + path.sep) || !PUBLIC.some(r => r.test(p))) { notFound(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { notFound(); return; }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'content-length': st.size,
      'cache-control': /^\/(proxy|vendor)\//.test(p) && !/\.(json|html)$/.test(p) ? 'public, max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff',
      ...(p === '/sw.js' ? { 'service-worker-allowed': '/' } : {})
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

async function linuxApp(req, res, action) {
  const reply = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  // Runs commands on this machine, so: shell switched on, POSTed as JSON (no plain cross-site forms) from this site only.
  let sameSite = false;
  try { sameSite = new URL(req.headers.origin).host === req.headers.host; } catch {}
  if (!SHELL_ON) return reply(403, { error: 'The phone shell is off. In Termux: sanjivramos shell on, then sanjivramos restart.' });
  if (!shellOk(req)) return reply(403, { error: 'Linux apps and the Terminal are turned off on the public tunnel link. Use them on your own network.' });
  if (req.method !== 'POST' || !sameSite || !/^application\/json/.test(req.headers['content-type'] || '')) return reply(403, { error: 'Forbidden' });
  let body;
  try { body = await readJson(req); } catch { return reply(400, { error: 'Bad request' }); }
  try {
    if (action === 'remove') { removeDesktop(String(body.id || '')); return reply(200, { ok: true }); }
    if (action === 'scan') return reply(200, scanApps(!!body.force));
    if (action === 'sysinfo') return reply(200, sysInfo());
    if (action === 'distros') return reply(200, { distros: distros() });
    if (action === 'kill') {
      const pid = body.pid | 0, sig = ['SIGTERM', 'SIGKILL', 'SIGSTOP', 'SIGCONT'].includes(body.signal) ? body.signal : 'SIGTERM';
      if (pid <= 1 || pid === process.pid) return reply(400, { error: 'Not allowed' });
      try { process.kill(pid, sig); return reply(200, { ok: true }); } catch (err) { return reply(400, { error: err.code === 'EPERM' ? 'Not allowed to stop that process' : 'No such process' }); }
    }
    if (action === 'desktop') {
      const cmd = process.env.SANJIVRAM_DESKTOP_CMD, a = ['start', 'stop', 'restart', 'fluxbox', 'xfce', 'apps-start', 'apps-stop'].includes(body.action) ? body.action : null;
      if (!cmd || !a) return reply(400, { error: 'The desktop launcher isn’t set up (run sanjivramos install).' });
      spawn(cmd, [a], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
      return reply(200, { ok: true });
    }
    const spec = parseSpec(body);
    if (!spec) return reply(400, { error: 'The app needs a command.' });
    if (action === 'export') return reply(200, { ok: true, file: exportDesktop(spec, String(body.id || ''), body.icon) });
    if (action === 'run') {
      if (!(await ensureDesktop())) return reply(500, { error: "The apps display didn't start. In Termux run: sanjivramos desktop apps-start" });
      return reply(200, await runGui(spec, path.join(DATA, 'linux-apps.log')));
    }
    reply(404, { error: 'Not found' });
  } catch (err) { reply(500, { error: err.message }); }
}

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://x');
  const forRh = rh && isRammerhead(url.pathname);
  // noVNC resolves its "vnc" path next to its page when no host is set, so accept that address too.
  const vnc = { '/vnc': 'desktop', '/vendor/novnc17/vnc': 'desktop', '/vendor/novnc17/scrcpy': 'scrcpy', '/vendor/novnc17/firefox': 'firefox', '/vendor/novnc17/apps': 'apps' }[url.pathname];
  if (url.pathname === '/shell' || vnc) {
    // Browsers resend saved passwords to WebSockets opened by any website, so also require it to come from this site.
    let sameSite = false;
    try { sameSite = new URL(req.headers.origin).host === req.headers.host; } catch {}
    if (!shellOk(req) || !sameSite) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    if (vnc) handleVnc(req, socket, head, vnc); else handleShell(req, socket, head);
    return;
  }
  if (!forRh && !req.url.endsWith('/wisp/')) return socket.end();
  if (!authorized(req)) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
  if (forRh) { if (privateTarget(url.pathname, url.search)) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); rh.emit('upgrade', req, socket, head); return; }
  wisp.routeRequest(req, socket, head);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SanjivramOS is running on http://localhost:${PORT}${PASSWORD ? ' (password protected)' : ''}`);
  console.log(`Proxy engines: Scramjet${rh ? ', Rammerhead' : ' (Rammerhead not installed)'}`);
  if (SHELL_ON) console.log('Phone shell and desktop: on (Terminal and Linux apps) — this phone and your own network only, never the tunnel');
  if (process.env.CODESPACE_NAME) console.log(`Codespace address: https://${process.env.CODESPACE_NAME}-${PORT}.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev'}/`);
});
const stop = () => { server.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

// Selkies for the Linux desktop, Linux apps, Firefox and scrcpy windows (replaces noVNC).
// The X displays are still TigerVNC's Xvnc (:1 desktop, :2 scrcpy, :3 apps/Firefox); Selkies 2.x captures one
// through XShm and streams it to the browser over a WebSocket (JPEG/H.264 via pixelflux), which is far smoother
// than RFB. Selkies has no Android build, so it runs in the proot-distro Ubuntu (venv /opt/selkies), sharing
// Termux's /tmp (--shared-tmp) so it reaches the X sockets. One Selkies process per display, on 127.0.0.1:860N,
// started when a window opens and stopped a minute after the last viewer leaves. The browser reaches it through
// /selkies/<name>/ on this server (Selkies runs with --subfolder=/selkies/<name>/), with the same rules as the shell.
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { kickDisplay } from './vnc.js';

const PREFIX = process.env.PREFIX || '/data/data/com.termux/files/usr';
const DISTRO = process.env.SANJIVRAM_SELKIES_DISTRO || 'ubuntu';
const VENV = '/opt/selkies';
// Firefox and the apps share display :3, so they share one Selkies too.
const TARGETS = {
  desktop: { display: 1, port: 8601 },
  scrcpy: { display: 2, port: 8602, bare: true, fixed: true },
  apps: { display: 3, port: 8603 },
  firefox: { display: 3, port: 8603 }
};
const procs = {};      // port → { child, ready: Promise<boolean> }
const viewers = {};    // port → open WebSockets
const idle = {};       // port → stop timer
let install = null;    // { state: 'running'|'failed'|'done', log: [] }

const rootfs = () => [path.join(PREFIX, 'var/lib/proot-distro/containers', DISTRO, 'rootfs'), path.join(PREFIX, 'var/lib/proot-distro/installed-rootfs', DISTRO)].find(p => fs.existsSync(path.join(p, 'etc')));
export const selkiesInstalled = () => { const r = rootfs(); return !!r && fs.existsSync(path.join(r, VENV, 'bin/selkies')); };
const portOpen = port => new Promise(res => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); res(true); }); s.once('error', () => res(false)); });
const proot = (script, opts = {}) => spawn('proot-distro', ['login', DISTRO, '--shared-tmp', '--', '/bin/bash', '-c', script], { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const CLEAN_PATH = 'export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/root LANG=C.UTF-8;';

/** Installs Selkies into the Ubuntu proot (python venv + pip wheels, ~100 MB). Runs once, in the background. */
export function installSelkies() {
  if (install && install.state === 'running') return install;
  install = { state: 'running', log: [] };
  const note = d => { for (const l of String(d).split('\n')) if (l.trim()) install.log.push(l.slice(0, 300)); install.log.splice(0, Math.max(0, install.log.length - 40)); };
  if (!rootfs()) {
    note(`Installing the ${DISTRO} Linux (proot-distro) first…`);
    const p = spawn('proot-distro', ['install', DISTRO], { stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', note); p.stderr.on('data', note);
    p.on('error', e => { note(e.message); install.state = 'failed'; });
    p.on('exit', code => { if (code) { install.state = 'failed'; return; } install.state = 'next'; installSelkies(); });
    return install;
  }
  const p = proot(`${CLEAN_PATH} export DEBIAN_FRONTEND=noninteractive; set -e
    if ! /usr/bin/python3 -m venv --help >/dev/null 2>&1 || ! [ -x /usr/bin/pip3 ]; then echo 'Installing Python…'; apt-get update -q; apt-get install -y -q python3-venv python3-pip; fi
    [ -x ${VENV}/bin/pip ] || /usr/bin/python3 -m venv ${VENV}
    echo 'Downloading Selkies…'; ${VENV}/bin/pip install -q --upgrade selkies
    echo 'Selkies is ready.'`);
  p.stdout.on('data', note); p.stderr.on('data', note);
  p.on('error', e => { note(e.message); install.state = 'failed'; });
  p.on('exit', code => { install.state = code === 0 && selkiesInstalled() ? 'done' : 'failed'; });
  return install;
}

/** Starts the Selkies for a display if it isn't running. Resolves true once it answers. */
async function ensureSelkies(name) {
  const t = TARGETS[name];
  if (await portOpen(t.port)) return true;
  if (procs[t.port]) return procs[t.port].ready;
  const run = `/tmp/selkies-run-${t.display}`;
  const args = [`--port ${t.port}`, `--subfolder /selkies/${name === 'firefox' ? 'apps' : name}/`, '--enable-basic-auth=false',
    '--audio-enabled=false', '--printing-enabled=false', '--enable-sharing=false', '--ui-show-logo=false', '--ui-sidebar-show-apps=false',
    `--enable-resize=${t.fixed ? 'false' : 'true'}`, `--ui-show-sidebar=${t.bare ? 'false' : 'true'}`, '--framerate 30,8-60',
    `--file-manager-path /root/Desktop`, `--ui-title 'SanjivramOS ${name === 'desktop' ? 'Linux' : name}'`];
  const child = proot(`${CLEAN_PATH} export DISPLAY=:${t.display} XDG_RUNTIME_DIR=${run}; mkdir -p ${run} /root/Desktop; chmod 700 ${run}
    exec ${VENV}/bin/selkies ${args.join(' ')}`, { detached: true });
  const log = fs.createWriteStream(path.join(process.env.SANJIVRAM_DATA || path.join(PREFIX, 'tmp'), `selkies-${t.display}.log`));
  child.stdout.pipe(log); child.stderr.pipe(log);
  const entry = procs[t.port] = { child, ready: null };
  child.on('exit', () => { if (procs[t.port] === entry) delete procs[t.port]; });
  child.on('error', () => { if (procs[t.port] === entry) delete procs[t.port]; });
  entry.ready = (async () => {
    for (let i = 0; i < 120; i++) {   // proot + Python start slowly on a phone: allow a minute
      if (await portOpen(t.port)) return true;
      if (procs[t.port] !== entry) return false;
      await new Promise(r => setTimeout(r, 500));
    }
    return false;
  })();
  return entry.ready;
}
function stopSelkies(port) {
  const e = procs[port];
  if (e) { try { process.kill(-e.child.pid, 'SIGTERM'); } catch { try { e.child.kill(); } catch {} } delete procs[port]; }
}
function watch(port, ws) {
  clearTimeout(idle[port]); viewers[port] = (viewers[port] || 0) + 1;
  let gone = false;
  const leave = () => {
    if (gone) return; gone = true;
    viewers[port] = Math.max(0, (viewers[port] || 1) - 1);
    if (!viewers[port]) idle[port] = setTimeout(() => { if (!viewers[port]) stopSelkies(port); }, 60000);
  };
  ws.on('close', leave); ws.on('error', leave);
}

const nameOf = url => { const m = /^\/selkies\/(desktop|scrcpy|apps|firefox)(\/|$)/.exec(url.pathname); return m && m[1]; };
export const isSelkiesPath = url => url.pathname.startsWith('/selkies/');

/** HTTP: /selkies/status, /selkies/install, and the Selkies web client + API for /selkies/<name>/… */
export async function handleSelkiesHttp(req, res, url, allowed) {
  const json = (c, o) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (!allowed) return json(403, { error: 'Linux apps are off or not allowed from here.' });
  if (url.pathname === '/selkies/status') return json(200, { installed: selkiesInstalled(), distro: !!rootfs(), install: install && { state: install.state, log: install.log.slice(-8) } });
  if (url.pathname === '/selkies/install' && req.method === 'POST') {
    let same = false; try { same = new URL(req.headers.origin).host === req.headers.host; } catch {}
    if (!same) return json(403, { error: 'Cross-site request refused' });
    if (selkiesInstalled()) return json(200, { state: 'done' });
    return json(200, { state: installSelkies().state });
  }
  const name = nameOf(url);
  if (!name) return json(404, { error: 'Not found' });
  if (url.pathname === `/selkies/${name}`) { res.writeHead(302, { location: `${url.pathname}/${url.search}` }); return res.end(); }
  if (!selkiesInstalled()) return json(503, { error: 'Selkies isn’t installed yet.' });
  const t = TARGETS[name];
  // Opening the page brings the X display up first (scrcpy/Firefox: also restarts the program if it was closed).
  if (url.pathname === `/selkies/${name}/` && !(await kickDisplay(name))) {
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111;color:#ddd;font:15px system-ui;text-align:center"><div>The Linux display didn’t start.<br><small style="color:#999">In Termux run: <code>sanjivramos desktop ${name === 'desktop' ? 'start' : name === 'apps' ? 'apps-start' : name === 'scrcpy' ? 'scrcpy-start' : 'firefox'}</code></small></div>`);
  }
  if (name === 'firefox') { res.writeHead(302, { location: url.pathname.replace('/selkies/firefox/', '/selkies/apps/') + url.search }); return res.end(); }
  if (!(await ensureSelkies(name))) return json(502, { error: 'Selkies didn’t start. See selkies-' + t.display + '.log' });
  const up = http.request({ host: '127.0.0.1', port: t.port, method: req.method, path: url.pathname + url.search, headers: req.headers }, r => {
    const h = { ...r.headers };
    // The dashboard is shown inside a SanjivramOS window: same origin, so 'self' already allows the frame.
    res.writeHead(r.statusCode, h); r.pipe(res);
  });
  up.on('error', e => { if (!res.headersSent) json(502, { error: e.message }); else res.destroy(); });
  req.pipe(up);
}

/** WebSocket upgrades under /selkies/<name>/ are passed straight through to that display's Selkies. */
export async function handleSelkiesUpgrade(req, socket, head, url) {
  const name = nameOf(url);
  if (!name || name === 'firefox' || !selkiesInstalled() || !(await ensureSelkies(name))) { socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); return; }
  const port = TARGETS[name].port;
  const up = net.connect(port, '127.0.0.1');
  up.once('connect', () => {
    let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    up.write(raw + '\r\n'); if (head && head.length) up.write(head);
    up.pipe(socket); socket.pipe(up);
    watch(port, socket);
  });
  const end = () => { up.destroy(); socket.destroy(); };
  up.on('error', end); socket.on('error', end); up.on('close', () => socket.destroy()); socket.on('close', () => up.destroy());
}

/** Stops every Selkies (server shutdown). */
export function stopAllSelkies() { for (const p of Object.keys(procs)) stopSelkies(p); }
process.on('exit', stopAllSelkies);

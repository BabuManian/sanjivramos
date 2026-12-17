// Phone shell for the Terminal app: a real login shell on the machine running this server, streamed over a WebSocket.
// Off unless SANJIVRAM_SHELL=1 and a SITE_PASSWORD is set — anyone who can open it can run any command here.
import { spawn, execFileSync, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { parseSpec, buildScript, q } from './linuxapps.js';

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
const has = cmd => { try { execFileSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }); return true; } catch { return false; } };
const SHELL = process.env.SHELL && fs.existsSync(process.env.SHELL) ? process.env.SHELL : has('bash') ? 'bash' : 'sh';
// `script` (util-linux) gives the shell a real terminal, so prompts, colours, Ctrl+C, nano/vim and top work.
const HAS_SCRIPT = has('script');

/** The pseudo-terminal of the shell started by `script`, found through /proc. */
function ptyOf(scriptPid) {
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const stat = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      if (+stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1] !== scriptPid) continue;
      const tty = fs.readlinkSync(`/proc/${d}/fd/0`);
      if (tty.startsWith('/dev/pts/')) return tty;
    } catch {}
  }
  return null;
}

/* ---- sudo prompt (recreates github.com/BabuManian/claude-sudo-prompt for the SanjivramOS Terminal) ----
   Every Terminal shell gets SUDO_ASKPASS=server/sudo-askpass plus its own id + secret token. When something in it runs
   `sudo -A`, the helper POSTs to /askpass (this machine only); we send the Terminal window an overlay request over its
   WebSocket and hand the typed password straight back to sudo. Nothing is stored. */
const ASKPASS = (() => {
  const src = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sudo-askpass');
  if (fs.existsSync('/usr/bin/env')) return src;
  // Termux has no /usr/bin/env: use a copy whose first line points at this machine's bash
  try { const bash = execFileSync('sh', ['-c', 'command -v bash'], { encoding: 'utf8' }).trim(), dst = path.join(os.tmpdir(), 'sj-sudo-askpass');
    fs.writeFileSync(dst, fs.readFileSync(src, 'utf8').replace(/^#!.*\n/, `#!${bash}\n`), { mode: 0o755 }); fs.chmodSync(dst, 0o755); return dst; } catch { return src; }
})();
const askSessions = new Map();   // id -> { token, ws, pending: Map(rid -> resolve) }
export const ASK_MARK = '\u0000sj-askpass:';
/** who is asking: "Claude" if a claude process is among sudo's parents, else the parent program's name */
function askerOf(pid) {
  let name = '';
  for (let i = 0, p = pid; i < 12 && p > 1; i++) {
    try {
      const stat = fs.readFileSync(`/proc/${p}/stat`, 'utf8'), comm = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
      const cmd = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8').replace(/\0/g, ' ');
      if (/(^|\/)claude(\s|$)|@anthropic-ai\/claude-code|claude-code\/cli/.test(cmd) || comm === 'claude') return 'Claude';
      if (i === 1 && !name && comm && !/^(sudo|bash|sh|zsh|fish|script)$/.test(comm)) name = comm;
      p = +stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1];
    } catch { break; }
  }
  return name || 'A program';
}
export async function handleAskpass(req, res, readJson) {
  const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  let b; try { b = await readJson(req); } catch { return send(400, { error: 'bad request' }); }
  const sess = askSessions.get(String(b.id || ''));
  if (!sess || !sess.ws || sess.ws.readyState !== sess.ws.OPEN) return send(404, { error: 'no such terminal' });
  const tok = Buffer.from(String(b.token || '')), want = Buffer.from(sess.token);
  if (tok.length !== want.length || !crypto.timingSafeEqual(tok, want)) return send(403, { error: 'bad token' });
  const rid = crypto.randomBytes(8).toString('hex');
  const pw = await new Promise(resolve => {
    sess.pending.set(rid, resolve);
    sess.ws.send(ASK_MARK + JSON.stringify({ rid, cmd: String(b.cmd || '').slice(0, 2000), who: askerOf(+b.pid || 0) }));
    setTimeout(() => { if (sess.pending.delete(rid)) { resolve(null); try { sess.ws.send(ASK_MARK + JSON.stringify({ rid, cancel: true })); } catch {} } }, 180000);
  });
  return pw ? send(200, { pw }) : send(403, { error: 'refused' });
}

/* Terminal sessions outlive their connection: if the page loses the server (Wi-Fi drop, phone sleeps, page reload)
   the shell keeps running here for up to 6 hours, collecting its output; the Terminal reconnects with the same
   session id (?sid=) and gets the screen back. Closing the pane/window on purpose ends the shell ({"end":true}). */
const SESS = new Map(), KEEP_MS = 6 * 3600e3, BUF_MAX = 512 * 1024, ATTACH = '\u0000sj-attach:';
export const shellSessions = () => [...SESS.values()].map(s => ({ sid: s.sid, attached: !!s.ws, exited: s.exited, started: s.started }));
function attach(s, ws) {
  if (s.ws && s.ws !== ws) { const old = s.ws; s.ws = null; try { old.close(4001, 'opened somewhere else'); } catch {} }
  s.ws = ws; s.ask.ws = ws; clearTimeout(s.timer);
  const send = d => { if (ws.readyState === ws.OPEN) ws.send(d); };
  send(ATTACH + JSON.stringify({ sid: s.sid, replay: s.chunks.length > 0 }));
  if (s.chunks.length) send(Buffer.concat(s.chunks));
  if (s.exited != null) { send(`\r\n[shell exited${s.exited ? ` with code ${s.exited}` : ''}]\r\n`); ws.close(s.spec ? 4000 : 1000, s.spec ? 'app exited' : ''); SESS.delete(s.sid); return; }
  ws.on('message', (data, isBinary) => {
    if (isBinary) { if (s.child.stdin.writable) s.child.stdin.write(data); return; }
    try {
      const m = JSON.parse(String(data));
      if (Array.isArray(m.resize)) { s.size = m.resize.map(n => Math.max(1, Math.min(1000, n | 0))); s.resize(); setTimeout(s.resize, 400); }
      if (m.askpass && typeof m.askpass.rid === 'string') { const r = s.ask.pending.get(m.askpass.rid); if (r) { s.ask.pending.delete(m.askpass.rid); r(typeof m.askpass.pw === 'string' && m.askpass.pw ? m.askpass.pw : null); } }
      if (m.end) s.kill();   // the user closed this terminal on purpose
    } catch {}
  });
  ws.on('close', () => {
    if (s.ws !== ws) return;
    s.ws = null; s.ask.ws = null;
    for (const r of s.ask.pending.values()) r(null); s.ask.pending.clear();
    if (s.exited == null) s.timer = setTimeout(() => s.kill(), KEEP_MS);   // nobody came back: end it eventually
    else SESS.delete(s.sid);
  });
}
export function handleShell(req, socket, head) {
  wss.handleUpgrade(req, socket, head, ws => {
    const params = new URL(req.url, 'http://x').searchParams, want = String(params.get('sid') || '');
    const sid = /^[a-f0-9]{16,64}$/.test(want) ? want : crypto.randomBytes(16).toString('hex');
    if (SESS.has(sid)) { attach(SESS.get(sid), ws); return; }
    if (params.get('attach')) { ws.close(4404, 'session gone'); return; }   // asked to reconnect, but that shell is gone (e.g. server restarted)
    const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' };
    delete env.SITE_PASSWORD;
    const askId = crypto.randomBytes(9).toString('hex'), ask = { token: crypto.randomBytes(24).toString('hex'), ws, pending: new Map() };
    askSessions.set(askId, ask);
    Object.assign(env, { SANJIVRAM_ASKPASS_ID: askId, SANJIVRAM_ASKPASS_TOKEN: ask.token, SANJIVRAM_ASKPASS_URL: `http://127.0.0.1:${process.env.PORT || 8080}/askpass` });
    if (!env.SUDO_ASKPASS) env.SUDO_ASKPASS = ASKPASS;   // your own SUDO_ASKPASS wins
    // what the Terminal's ✦ Claude button tells Claude Code (claude --append-system-prompt "$SANJIVRAM_CLAUDE_HINT")
    env.SANJIVRAM_CLAUDE_HINT = 'You are running inside the SanjivramOS Terminal. When a command needs root, run it with sudo -A (never plain sudo, and never ask for the password in chat): SanjivramOS then shows the user a password prompt on this terminal window with the exact command, and they approve or refuse it there.';
    env.SANJIVRAMOS_WEB_SHELL = '1';   // lets sanjivramos/install.sh restart the server without cutting off this shell
    // ?run=<base64 JSON>: a terminal app made with the App Store's "Make a Linux App" runs its command instead of a plain shell.
    let spec = null;
    try { const r = new URL(req.url, 'http://x').searchParams.get('run'); if (r) spec = parseSpec(JSON.parse(Buffer.from(r, 'base64').toString())); } catch {}
    const line = spec ? `${SHELL} -lc ${q(buildScript(spec))}` : `${SHELL} -l`;
    const child = HAS_SCRIPT
      ? spawn('script', ['-q', '-f', '-e', '-c', line, '/dev/null'], { cwd: os.homedir(), env })
      : spec ? spawn(SHELL, ['-lc', buildScript(spec)], { cwd: os.homedir(), env }) : spawn(SHELL, ['-i'], { cwd: os.homedir(), env });
    const sess = { sid, child, spec, ask, askId, ws: null, chunks: [], bytes: 0, size: null, tty: null, timer: null, exited: null, started: Date.now() };
    sess.resize = () => {
      if (!sess.size || !HAS_SCRIPT) return;
      sess.tty = sess.tty || ptyOf(child.pid);
      if (sess.tty) execFile('stty', ['-F', sess.tty, 'rows', String(sess.size[1]), 'cols', String(sess.size[0])], () => {});
    };
    sess.kill = () => { clearTimeout(sess.timer); askSessions.delete(askId); try { process.kill(-child.pid, 'SIGHUP'); } catch {} try { child.kill('SIGHUP'); } catch {} SESS.delete(sid); };
    const out = data => {
      const b = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
      sess.chunks.push(b); sess.bytes += b.length;
      while (sess.bytes > BUF_MAX && sess.chunks.length > 1) sess.bytes -= sess.chunks.shift().length;   // keep the newest output
      if (sess.ws && sess.ws.readyState === sess.ws.OPEN) sess.ws.send(b);
    };
    child.stdout.on('data', out);
    child.stderr.on('data', out);
    child.on('exit', code => {
      sess.exited = code || 0; askSessions.delete(askId);
      const ws2 = sess.ws;
      if (ws2) { if (!spec && ws2.readyState === ws2.OPEN) ws2.send(`\r\n[shell exited${code ? ` with code ${code}` : ''}]\r\n`); ws2.close(spec ? 4000 : 1000, spec ? 'app exited' : ''); SESS.delete(sid); }
      else { clearTimeout(sess.timer); sess.timer = setTimeout(() => SESS.delete(sid), 10 * 60e3); }   // keep the ending for a reconnect
    });
    child.on('error', err => { out(`\r\n[couldn't start a shell: ${err.message}]\r\n`); try { ws.close(); } catch {} SESS.delete(sid); });
    if (!HAS_SCRIPT) out('[No terminal support: install it with "pkg install util-linux" for prompts, colours and full-screen apps]\r\n');
    SESS.set(sid, sess);
    attach(sess, ws);
  });
}

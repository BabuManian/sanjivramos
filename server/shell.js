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

export function handleShell(req, socket, head) {
  wss.handleUpgrade(req, socket, head, ws => {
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
    let tty = null, size = null;
    const resize = () => {
      if (!size || !HAS_SCRIPT) return;
      tty = tty || ptyOf(child.pid);
      if (tty) execFile('stty', ['-F', tty, 'rows', String(size[1]), 'cols', String(size[0])], () => {});
    };
    const send = data => { if (ws.readyState === ws.OPEN) ws.send(data); };
    child.stdout.on('data', send);
    child.stderr.on('data', send);
    child.on('exit', code => { if (!spec) send(`\r\n[shell exited${code ? ` with code ${code}` : ''}]\r\n`); ws.close(spec ? 4000 : 1000, spec ? 'app exited' : ''); });
    child.on('error', err => { send(`\r\n[couldn't start a shell: ${err.message}]\r\n`); ws.close(); });
    if (!HAS_SCRIPT) send('[No terminal support: install it with "pkg install util-linux" for prompts, colours and full-screen apps]\r\n');
    // Binary frames are keystrokes; text frames are control messages ({"resize":[cols,rows]}).
    ws.on('message', (data, isBinary) => {
      if (isBinary) { if (child.stdin.writable) child.stdin.write(data); return; }
      try {
        const m = JSON.parse(String(data));
        if (Array.isArray(m.resize)) { size = m.resize.map(n => Math.max(1, Math.min(1000, n | 0))); resize(); setTimeout(resize, 400); }
        if (m.askpass && typeof m.askpass.rid === 'string') { const r = ask.pending.get(m.askpass.rid); if (r) { ask.pending.delete(m.askpass.rid); r(typeof m.askpass.pw === 'string' && m.askpass.pw ? m.askpass.pw : null); } }
      } catch {}
    });
    ws.on('close', () => {
      askSessions.delete(askId); for (const r of ask.pending.values()) r(null); ask.pending.clear(); try { process.kill(-child.pid, 'SIGHUP'); } catch {} try { child.kill('SIGHUP'); } catch {} });
  });
}

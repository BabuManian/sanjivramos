// Claude app bridge: runs Claude Code (`claude -p`) on this machine and streams its JSON events over a WebSocket.
// Same rules as the phone shell (SANJIVRAM_SHELL=1, own network only, same site) — Claude Code can run commands here.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4 * 1024 * 1024 });
const MODES = ['default', 'acceptEdits', 'auto', 'plan', 'bypassPermissions', 'dontAsk'];
const CLAUDE = process.env.SANJIVRAM_CLAUDE || 'claude';

function cleanEnv() {
  const env = { ...process.env };
  // Never hand the site password or a parent Claude Code session's settings to the child.
  for (const k of ['SITE_PASSWORD', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT']) delete env[k];
  env.SANJIVRAMOS_CLAUDE_APP = '1';
  return env;
}

function resolveDir(d) {
  const home = os.homedir();
  let p = String(d || '').trim() || home;
  if (p === '~' || p.startsWith('~/')) p = path.join(home, p.slice(1));
  p = path.resolve(home, p);
  try { if (fs.statSync(p).isDirectory()) return p; } catch {}
  return null;
}

export function handleClaude(req, socket, head) {
  wss.handleUpgrade(req, socket, head, ws => {
    let child = null;
    const send = obj => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj)); };
    const stop = () => { if (child) { try { child.kill('SIGINT'); } catch {} const c = child; setTimeout(() => { try { c.kill('SIGKILL'); } catch {} }, 3000); } };

    ws.on('message', data => {
      let m;
      try { m = JSON.parse(String(data)); } catch { return; }
      if (m.type === 'stop') { stop(); return; }
      if (m.type === 'ping') { send({ type: 'pong' }); return; }
      if (m.type !== 'prompt') return;
      if (child) { send({ type: 'error', message: 'Claude is still answering — stop it first.' }); return; }
      const prompt = String(m.prompt || '');
      if (!prompt.trim()) return;
      const cwd = resolveDir(m.cwd);
      if (!cwd) { send({ type: 'error', message: `No such folder: ${m.cwd}` }); send({ type: 'done', code: 1 }); return; }
      const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
      if (/^[\w-]{8,64}$/.test(m.sessionId || '')) args.push('--resume', m.sessionId);
      if (/^[\w.\-\[\]]{1,64}$/.test(m.model || '')) args.push('--model', m.model);
      if (MODES.includes(m.mode)) args.push('--permission-mode', m.mode);
      if (m.system && typeof m.system === 'string') args.push('--append-system-prompt', m.system.slice(0, 8000));
      send({ type: 'start', cwd });
      try {
        child = spawn(CLAUDE, args, { cwd, env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (err) { child = null; send({ type: 'error', message: err.message }); send({ type: 'done', code: 1 }); return; }
      const me = child;
      let buf = '', errBuf = '';
      me.stdout.on('data', d => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          try { send({ type: 'event', event: JSON.parse(line) }); } catch { send({ type: 'stderr', text: line + '\n' }); }
        }
      });
      me.stderr.on('data', d => { errBuf = (errBuf + d).slice(-4000); send({ type: 'stderr', text: String(d) }); });
      me.on('error', err => send({ type: 'error', message: err.code === 'ENOENT' ? 'Claude Code isn’t installed here. In Termux: npm install -g @anthropic-ai/claude-code' : err.message }));
      me.on('close', code => { if (child === me) child = null; send({ type: 'done', code, stderr: code ? errBuf.slice(-1500) : '' }); });
      me.stdin.end(prompt);
    });
    ws.on('close', stop);
  });
}

/** One quick question, no tools and nothing saved (Spotlight answers, Settings "what did you mean?").
 *  POST JSON { prompt, system?, model? } → { text, cost }. */
export function claudeAsk(body, res) {
  const reply = (code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const prompt = String(body.prompt || '').slice(0, 200000);
  if (!prompt.trim()) return reply(400, { error: 'Empty question' });
  const args = ['-p', '--output-format', 'json', '--tools', '', '--no-session-persistence', '--strict-mcp-config',
    '--model', /^[\w.\-\[\]]{1,64}$/.test(body.model || '') ? body.model : 'haiku'];
  if (typeof body.system === 'string' && body.system) args.push('--append-system-prompt', body.system.slice(0, 20000));
  let out = '', err = '', child;
  try { child = spawn(CLAUDE, args, { cwd: os.homedir(), env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (e) { return reply(500, { error: e.message }); }
  const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 120000);
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { err = (err + d).slice(-2000); });
  child.on('error', e => { clearTimeout(t); reply(500, { error: e.code === 'ENOENT' ? 'Claude Code isn’t installed on the server.' : e.message }); });
  child.on('close', code => {
    clearTimeout(t);
    try { const j = JSON.parse(out); return j.is_error ? reply(502, { error: j.result || 'Claude error' }) : reply(200, { text: j.result || '', cost: j.total_cost_usd || 0 }); }
    catch { reply(502, { error: (err || out || `Claude exited with code ${code}`).trim().slice(-500) }); }
  });
  child.stdin.end(prompt);
}

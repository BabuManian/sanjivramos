// ChatGPT Codex bridge: runs Codex CLI locally and streams its JSONL events to the app.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const CODEX = process.env.SANJIVRAM_CODEX || 'codex';
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2 * 1024 * 1024 });
const SANDBOXES = ['read-only', 'workspace-write', 'danger-full-access'];

function resolveDir(value) {
  const home = os.homedir();
  let dir = String(value || '').trim() || home;
  if (dir === '~' || dir.startsWith('~/')) dir = path.join(home, dir.slice(1));
  dir = path.resolve(home, dir);
  try { if (fs.statSync(dir).isDirectory()) return dir; } catch {}
  return null;
}
function stop(child) {
  if (!child || child.killed) return;
  try { child.kill('SIGINT'); } catch {}
  const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 3000);
  if (timer.unref) timer.unref();
}
export function handleCodex(req, socket, head) {
  wss.handleUpgrade(req, socket, head, ws => {
    let child = null, buffer = '';
    const send = obj => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj)); };
    ws.on('message', data => {
      let m;
      try { m = JSON.parse(String(data)); } catch { return; }
      if (m.type === 'stop') { stop(child); return; }
      if (m.type !== 'prompt') return;
      if (child) { send({ type: 'error', message: 'Codex is still working. Stop it before sending another message.' }); return; }
      const prompt = String(m.prompt || '').trim().slice(0, 100000);
      if (!prompt) return;
      const cwd = resolveDir(m.cwd);
      if (!cwd) { send({ type: 'error', message: `No such folder: ${String(m.cwd || '')}` }); send({ type: 'done', code: 1 }); return; }
      const sandbox = SANDBOXES.includes(m.sandbox) ? m.sandbox : 'read-only';
      const model = /^[\w.:-]{1,80}$/.test(m.model || '') ? m.model : '';
      // `codex exec` is non-interactive and does not accept --ask-for-approval.
      const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', sandbox, '-C', cwd];
      if (model) args.push('--model', model);
      if (m.sessionId && /^[\w-]{8,80}$/.test(m.sessionId)) args.push('resume', m.sessionId, '-');
      else args.push('-');
      send({ type: 'start', cwd });
      const env = { ...process.env };
      let command = CODEX, commandArgs = args;
      if (process.platform === 'win32') {
        // Invoke npm's codex.cmd through PowerShell with arguments passed as a JSON array,
        // avoiding cmd.exe shell interpolation of prompts, paths, and model names.
        command = process.env.SANJIVRAM_POWERSHELL || 'powershell.exe';
        commandArgs = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '$sjArgs = ConvertFrom-Json -InputObject $env:SJ_CODEX_ARGS; & $env:SJ_CODEX_BIN @sjArgs; exit $LASTEXITCODE'];
        env.SJ_CODEX_BIN = CODEX; env.SJ_CODEX_ARGS = JSON.stringify(args);
      }
      try { child = spawn(command, commandArgs, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] }); }
      catch (err) { child = null; send({ type: 'error', message: err.message }); send({ type: 'done', code: 1 }); return; }
      const active = child;
      active.stdin.end(prompt);
      let errBuf = '';
      active.stdout.on('data', chunk => {
        buffer += chunk;
        let i;
        while ((i = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1);
          if (!line) continue;
          try { send({ type: 'event', event: JSON.parse(line) }); } catch { send({ type: 'stderr', text: line }); }
        }
      });
      active.stderr.on('data', chunk => { errBuf = (errBuf + String(chunk)).slice(-4000); send({ type: 'stderr', text: String(chunk) }); });
      active.on('error', err => send({ type: 'error', message: err.code === 'ENOENT' ? 'Codex CLI was not found. Install it on this PC with `npm install -g @openai/codex`, then sign in with `codex login`.' : err.message }));
      active.on('close', code => {
        if (buffer.trim()) { try { send({ type: 'event', event: JSON.parse(buffer.trim()) }); } catch {} }
        buffer = '';
        if (child === active) child = null;
        send({ type: 'done', code, stderr: code ? errBuf.trim().slice(-1500) : '' });
      });
    });
    ws.on('close', () => stop(child));
  });
}

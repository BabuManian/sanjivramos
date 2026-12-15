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

/** A one-shot, read-only Codex question for small in-app checks. */
export function codexAsk(body, res) {
  const reply = (code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const prompt = String(body.prompt || '').trim().slice(0, 20000);
  if (!prompt) return reply(400, { error: 'Empty question' });
  const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', write && cwd ? 'workspace-write' : 'read-only',   // write: may edit files in cwd only (Requests builds)
      '-C', os.homedir(), '-'];
  let out = '', err = '', child;
  try { child = spawn(CODEX, args, { cwd: os.homedir(), env: { ...process.env, CODEX_HOME: process.env.CODEX_HOME || path.join(os.homedir(), '.codex') }, stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (e) { return reply(500, { error: e.message }); }
  const timeout = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 45000);
  child.stdout.on('data', d => { out = (out + d).slice(-30000); });
  child.stderr.on('data', d => { err = (err + d).slice(-3000); });
  child.on('error', e => { clearTimeout(timeout); reply(500, { error: e.code === 'ENOENT' ? 'Codex CLI is not installed or signed in on this server.' : e.message }); });
  child.on('close', code => {
    clearTimeout(timeout);
    if (code) return reply(502, { error: (err || `Codex exited with code ${code}`).trim().slice(-1000) });
    let text = '';
    for (const line of out.split(/\r?\n/)) { try { const e = JSON.parse(line); if (e.type === 'item.completed' && e.item?.type === 'agent_message') text = e.item.text || text; else if (e.type === 'turn.completed') text = e.text || text; } catch {} }
    if (!text) return reply(502, { error: 'Codex returned no answer.' });
    reply(200, { text });
  });
  child.stdin.end(prompt);
}

/** Promise version for server code (game judges): read-only, low effort. Resolves to the final message text. */
// chat: true = plain chat for the Messages bot: shell/apps/browser/computer tools and web search off, runs in an empty folder.
const CHAT_DIR = path.join(os.tmpdir(), 'sj-codex-chat');
export function codexText(prompt, { timeout = 60000, signal = null, effort = 'low', chat = false, model = '', cwd = '', images = [], write = false } = {}) {
  return new Promise((resolve, reject) => {
    let dir = os.homedir();
    if (chat && !cwd) { try { fs.mkdirSync(CHAT_DIR, { recursive: true, mode: 0o700 }); dir = CHAT_DIR; } catch {} }
    if (cwd) dir = cwd;   // the Gemini panel's workspace: the home folder (still read-only, no tools in chat mode)
    const noTools = chat ? ['--ephemeral', ...['shell_tool', 'apps', 'browser_use', 'browser_use_external', 'computer_use'].flatMap(f => ['-c', `features.${f}=false`]), '-c', 'web_search=disabled'] : [];
    const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', write && cwd ? 'workspace-write' : 'read-only',   // write: may edit files in cwd only (Requests builds)
      ...noTools, '-c', `model_reasoning_effort=${effort}`, ...(/^[\w.-]{2,64}$/.test(model) ? ['-m', model] : []), ...images.slice(0, 8).flatMap(f => ['-i', f]), '-C', dir, '-'];
    let out = '', err = '', child;
    try { child = spawn(CODEX, args, { cwd: dir, env: { ...process.env, CODEX_HOME: process.env.CODEX_HOME || path.join(os.homedir(), '.codex') }, stdio: ['pipe', 'pipe', 'pipe'] }); }
    catch (e) { return reject(e); }
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, timeout);
    if (signal) signal.addEventListener('abort', () => { try { child.kill('SIGKILL'); } catch {} }, { once: true });
    child.stdout.on('data', d => { out = (out + d).slice(-30000); });
    child.stderr.on('data', d => { err = (err + d).slice(-3000); });
    child.on('error', e => { clearTimeout(t); reject(new Error(e.code === 'ENOENT' ? 'Codex CLI is not installed on the server.' : e.message)); });
    child.on('close', code => {
      clearTimeout(t);
      let text = '';
      for (const line of out.split(/\r?\n/)) { try { const e = JSON.parse(line); if (e.type === 'item.completed' && e.item?.type === 'agent_message') text = e.item.text || text; } catch {} }
      let fail = '';
      for (const line of out.split(/\r?\n/)) { try { const e = JSON.parse(line); if (e.type === 'turn.failed' && e.error?.message) fail = e.error.message; } catch {} }
      if (text) resolve(text); else reject(new Error((fail || err || `Codex exited with code ${code}`).trim().slice(-300)));
    });
    child.stdin.end(String(prompt).slice(0, images.length || prompt.length > 20000 ? 200000 : 20000));
  });
}

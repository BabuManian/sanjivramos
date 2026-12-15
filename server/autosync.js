// Every few minutes: upload the current SanjivramOS to GitHub (codespaces/autosync.sh: rebuild the GitHub copy with
// make-repo.sh, push only if something changed, never force, never push anything that looks like an API key).
// SJ_AUTOSYNC_MIN=0 turns it off; default every 5 minutes. Only runs where the GitHub copy (~/sanjivramos-github) exists.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function startAutosync(ROOT) {
  const min = Number(process.env.SJ_AUTOSYNC_MIN ?? 5), script = path.join(ROOT, 'codespaces', 'autosync.sh');
  const copy = process.env.SJ_GITHUB_COPY || path.join(os.homedir(), 'sanjivramos-github');
  if (!min || min < 1 || !fs.existsSync(script) || !fs.existsSync(path.join(copy, '.git'))) return;
  let running = false, last = '';
  const run = () => {
    if (running) return; running = true;
    let out = '';
    const p = spawn('bash', [script], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, SJ_GITHUB_COPY: copy } });
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    const kill = setTimeout(() => { try { p.kill('SIGKILL'); } catch {} }, 15 * 60e3);
    p.on('close', () => {
      clearTimeout(kill); running = false;
      const msg = out.trim().split('\n').filter(Boolean).pop() || '';
      if (msg && msg !== last && !/up to date|already running/.test(msg)) console.log('[autosync]', msg);   // quiet when nothing changed
      last = msg;
    });
    p.on('error', () => { clearTimeout(kill); running = false; });
  };
  setTimeout(run, 90e3); setInterval(run, min * 60e3).unref();
  console.log(`[autosync] uploading SanjivramOS to GitHub every ${min} min when it changes (SJ_AUTOSYNC_MIN=0 turns it off)`);
}

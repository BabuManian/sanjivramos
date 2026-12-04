// Private GitHub backup of everyone's game saves and achievements (repo BabuManian/sanjivramos-saves).
// The database stays the live copy; every save is also written to a local clone of the private repo
// (users/<username>/<game>.json) and pushed in batches (at most one commit every few minutes).
// If a save is missing from the database (new server, lost database), it's restored from here.
// Set SJ_SAVES_REPO to the clone's folder (default ~/sanjivramos-saves). No clone = backup off.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const DIR = path.resolve(process.env.SJ_SAVES_REPO || path.join(os.homedir(), 'sanjivramos-saves'));
const ON = (() => { try { return fs.existsSync(path.join(DIR, '.git')); } catch { return false; } })();
const BATCH_MS = +process.env.SJ_SAVES_BATCH_MS || 5 * 60e3;
const log = (...a) => console.log('[gh-saves]', ...a);
const safe = s => String(s || '').replace(/[^\w.-]/g, '_').slice(0, 80) || '_';
const fileOf = (user, game) => path.join(DIR, 'users', safe(user), safe(game) + '.json');
let dirty = false, timer = null, busy = false, lastErr = '';

export const ghSavesOn = () => ON;
/** a save changed: write it into the clone and schedule a push */
export function ghSave(user, game, json) {
  if (!ON || !user || !game) return false;
  try {
    const f = fileOf(user, game); fs.mkdirSync(path.dirname(f), { recursive: true });
    let old = null; try { old = fs.readFileSync(f, 'utf8'); } catch {}
    if (old === json) return false;
    fs.writeFileSync(f, json); dirty = true; schedule(); return true;
  } catch (e) { log('write failed:', e.message); return false; }
}
export function ghDelete(user, game) {
  if (!ON) return;
  try { fs.rmSync(fileOf(user, game), { force: true }); dirty = true; schedule(); } catch {}
}
/** the backed-up save (parsed), or null */
export function ghRead(user, game) {
  if (!ON) return null;
  try { return JSON.parse(fs.readFileSync(fileOf(user, game), 'utf8')); } catch { return null; }
}
function schedule() { if (!timer) timer = setTimeout(() => { timer = null; flush(); }, BATCH_MS); timer.unref && timer.unref(); }
const git = (args, ms = 120000) => new Promise((ok, bad) => execFile('git', ['-C', DIR, '-c', 'user.name=SanjivramOS', '-c', 'user.email=sbala2me@gmail.com', ...args], { timeout: ms, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (e, out, err) => e ? bad(new Error((err || e.message).trim().split('\n').pop())) : ok(out)));
/** commit everything that changed and push it (one at a time; retried on the next change or in 10 min) */
export async function flush() {
  if (!ON || busy || !dirty) return;
  busy = true; dirty = false;
  try {
    await git(['add', '-A', 'users']);
    const st = await git(['status', '--porcelain', 'users']);
    if (st.trim()) await git(['commit', '-q', '-m', `Saves ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`]);
    await git(['push', '-q', 'origin', 'HEAD']);
    if (lastErr) log('pushing works again'); lastErr = '';
  } catch (e) {
    dirty = true; if (e.message !== lastErr) log('push failed (will retry):', e.message); lastErr = e.message;
    setTimeout(() => { if (dirty) schedule(); }, 10 * 60e3).unref();
  } finally { busy = false; }
}
/** first run / catch-up: copy every save in the database into the clone */
export function ghExportAll(rows) {
  if (!ON) return 0; let n = 0;
  for (const r of rows) if (ghSave(r.username, r.game, r.data)) n++;
  return n;
}
if (ON) { log('backing up saves to', DIR); process.on('beforeExit', () => { flush(); }); }

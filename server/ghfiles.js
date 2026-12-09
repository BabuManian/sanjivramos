// Private GitHub copy of every file uploaded in Messages (photos, videos, voice notes, attachments, avatars, stickers).
// Repo SJ_FILES_REPO (default BabuManian/sanjivramos-saves — PRIVATE, the same repo as the game-save backup) on its own
// branch SJ_FILES_BRANCH (default messages-files), so it never collides with the save backup's pushes to main.
// Uses the GitHub API through the `gh` CLI that's signed in on this computer (no local clone → no second copy on disk).
// Path: files/<username>/<YYYY-MM>/<id8>-<name>. Deleting a file in Messages deletes it on the branch too (git history
// still has it — it's a private repo). Existing files are backed up once at start. Off if gh isn't signed in.
// State: <DATA>/.social/gh-files.json  { done: { id: { path, sha } }, queue: [ { op, id, ... } ] }
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';

const REPO = process.env.SJ_FILES_REPO || 'BabuManian/sanjivramos-saves';
const BRANCH = process.env.SJ_FILES_BRANCH || 'messages-files';
const GH = process.env.SJ_GH || 'gh';
const log = (...a) => console.log('[gh-files]', ...a);
let ON = false, STATE = '', FILES = '', st = { done: {}, queue: [] }, busy = false, timer = null, fails = 0, branchOk = false;

const safe = s => String(s || '').normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(0, 80) || 'file';
const pathFor = f => { const d = new Date(f.created || Date.now()); return `files/${safe(f.username || 'unknown')}/${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(f.id).slice(0, 8)}-${safe(f.name)}`; };
const save = () => { try { fs.writeFileSync(STATE + '.tmp', JSON.stringify(st)); fs.renameSync(STATE + '.tmp', STATE); } catch (e) { log('state:', e.message); } };

/** gh api <args> with an optional JSON body on stdin → parsed JSON (rejects with {status} on HTTP errors) */
function api(args, body) {
  return new Promise((resolve, reject) => {
    const child = spawn(GH, ['api', ...args, ...(body ? ['--input', '-'] : [])], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 180000);
    child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { err = (err + d).slice(-2000); });
    child.on('error', e => { clearTimeout(t); reject(e); });
    child.on('close', code => {
      clearTimeout(t);
      let j = null; try { j = out ? JSON.parse(out) : {}; } catch {}
      if (code === 0) return resolve(j || {});
      const m = /HTTP (\d{3})/.exec(err); reject(Object.assign(new Error((j && j.message) || err.trim().split('\n').pop() || `gh exited ${code}`), { status: m ? +m[1] : 0 }));
    });
    if (body) child.stdin.end(JSON.stringify(body)); else child.stdin.end();
  });
}

async function ensureBranch() {
  if (branchOk) return;
  const repo = await api([`repos/${REPO}`]);   // always check first: people's private files must never go to a public repo
  if (!repo.private) { ON = false; st.queue = []; save(); throw new Error(`${REPO} is PUBLIC — refusing to upload people's private Messages files there. Backup turned off.`); }
  try { await api([`repos/${REPO}/branches/${encodeURIComponent(BRANCH)}`]); branchOk = true; return; }
  catch (e) { if (e.status !== 404) throw e; }
  const head = await api([`repos/${REPO}/git/ref/heads/${repo.default_branch || 'main'}`]);
  await api([`repos/${REPO}/git/refs`, '-X', 'POST'], { ref: 'refs/heads/' + BRANCH, sha: head.object.sha });
  log(`made branch ${BRANCH} on ${REPO}`); branchOk = true;
}

async function step(job) {
  if (job.op === 'put') {
    if (st.done[job.id]) return;
    const file = path.join(FILES, job.id);
    let buf; try { buf = fs.readFileSync(file); } catch { return; }   // gone already
    const p = pathFor(job), sha = await api([`repos/${REPO}/contents/${p.split('/').map(encodeURIComponent).join('/')}`, '-X', 'PUT'],
      { message: `Messages: ${job.username || '?'} uploaded ${job.name}`, content: buf.toString('base64'), branch: BRANCH }).then(r => r.content && r.content.sha);
    st.done[job.id] = { path: p, sha };
  } else if (job.op === 'del') {
    const d = st.done[job.id]; if (!d) return;
    try { await api([`repos/${REPO}/contents/${d.path.split('/').map(encodeURIComponent).join('/')}`, '-X', 'DELETE'], { message: `Messages: file deleted (${path.basename(d.path)})`, sha: d.sha, branch: BRANCH }); }
    catch (e) { if (e.status !== 404 && e.status !== 409 && e.status !== 422) throw e; }
    delete st.done[job.id];
  }
}

async function pump() {
  if (!ON || busy || !st.queue.length) return;
  busy = true;
  try {
    await ensureBranch();
    while (ON && st.queue.length) {
      await step(st.queue[0]);
      st.queue.shift(); fails = 0; save();
    }
  } catch (e) {
    fails++; log(`upload failed (${fails}):`, e.message);
    if (/too large|larger than|exceeds/i.test(e.message)) { st.queue.shift(); save(); }   // skip a file GitHub won't take
  } finally { busy = false; }
  if (ON && st.queue.length) { clearTimeout(timer); timer = setTimeout(pump, Math.min(30 * 60e3, 5000 * 2 ** Math.min(fails, 8))); }
}

/** start: socialDir (<DATA>/.social), filesDir, allFiles() → [{id, name, created, username}] for the first full backup */
export function initGhFiles(socialDir, filesDir, allFiles) {
  STATE = path.join(socialDir, 'gh-files.json'); FILES = filesDir;
  try { st = { done: {}, queue: [], ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; } catch {}
  if (process.env.SJ_FILES_BACKUP === '0') return log('off (SJ_FILES_BACKUP=0)');
  execFile(GH, ['auth', 'status'], { timeout: 20000 }, err => {
    if (err) return log('off: gh is not signed in on this computer');
    ON = true;
    let n = 0;
    try { for (const f of allFiles()) if (!st.done[f.id] && !st.queue.some(j => j.id === f.id && j.op === 'put')) { st.queue.push({ op: 'put', ...f }); n++; } } catch (e) { log('scan:', e.message); }
    if (n) log(`backing up ${n} earlier file${n > 1 ? 's' : ''} to ${REPO} (branch ${BRANCH})`); else log(`on: ${REPO} (branch ${BRANCH})`);
    save(); setTimeout(pump, 3000);
  });
}
/** a file was uploaded in Messages */
export function ghFileAdded(f) { if (!STATE) return; st.queue.push({ op: 'put', id: f.id, name: f.name, created: f.created || Date.now(), username: f.username }); save(); if (ON) setTimeout(pump, 1500); }
/** a file was deleted in Messages */
export function ghFileDeleted(id) { if (!STATE) return; st.queue = st.queue.filter(j => !(j.op === 'put' && j.id === id)); if (st.done[id]) st.queue.push({ op: 'del', id }); save(); if (ON) setTimeout(pump, 1500); }
export const ghFilesStatus = () => ({ on: ON, repo: REPO, branch: BRANCH, done: Object.keys(st.done).length, waiting: st.queue.length });

// Requests: anyone signed in asks for an OS update, an app/addon or a game; people upvote and comment; the OWNER approves
// or rejects; after approval an AI builds it.
//   app / game → one self-contained HTML file (Gemini → Nemotron → Claude → Codex: Claude/Codex last, they run out
//                quickest), published as a sandboxed community app (community.js).
//   update     → Claude Code (then Codex, then Gemini's own small agent as the backup) works in a fresh copy of the OS
//                (codespaces/make-repo.sh → its own git repo), locked to that folder (no shell, no web). The owner reads the
//                diff and presses Apply (files backed up first, Undo puts them back); nothing touches the live OS before that.
// Data: <DATA>/.requests/ (requests.json, work/<id>/, patches/<id>.diff, backups/<id>/).
//   GET  /requests/api/list   → { requests, me:{id,name,owner}, busy }
//   GET  /requests/api/diff?id=                → text/plain patch (owner)
//   POST /requests/api/{new,vote,comment,delete,decide,apply,undo,retry}
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { socialSignedIn, sjNotify, notifyOwner } from './social.js';
import { geminiAny, geminiKey } from './gemini.js';
import { nemotronKey, nemotronText } from './nvidia.js';
import { claudeText } from './claude.js';
import { codexText } from './codex.js';
import { communityAdd, communityCats } from './community.js';
import { geminiAgent } from './gemini-agent.js';

let DIR = '', ROOT = '', FILE = '', list = [], queue = [], busy = null;
const GAMES = path.join(os.homedir(), 'games');
export function initRequests(DATA, root) {
  ROOT = root; DIR = path.join(DATA, '.requests'); FILE = path.join(DIR, 'requests.json');
  for (const d of ['work', 'patches', 'backups']) fs.mkdirSync(path.join(DIR, d), { recursive: true, mode: 0o700 });
  try { list = JSON.parse(fs.readFileSync(FILE, 'utf8')) || []; } catch { list = []; }
  for (const r of list) if (r.status === 'building' || r.status === 'queued') { r.status = 'approved'; queue.push(r.id); }   // server restarted mid-build
  setTimeout(pump, 5000);
}
const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(list, null, 1)); fs.renameSync(FILE + '.tmp', FILE); };
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const sameSite = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
const readBody = req => new Promise((ok, bad) => { let s = ''; req.on('data', d => { s += d; if (s.length > 20000) { bad(new Error('Too long')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { bad(new Error('Bad request')); } }); req.on('error', bad); });
const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const isOwner = u => !!u && u.role === 'owner';
const KINDS = { update: 'OS update', app: 'App / addon', game: 'Game' };
const log = (r, t) => { r.log = (r.log || []).concat(`${new Date().toLocaleTimeString()} ${t}`).slice(-40); save(); console.log(`[requests] #${r.id} ${t}`); };
const pub = (r, u) => ({ ...r, mine: !!u && r.by === u.id, voted: !!u && (r.votes || []).includes(u.id), votes: (r.votes || []).length, canDelete: !!u && (isOwner(u) || (r.by === u.id && r.status === 'pending')) });

export async function requestsApi(req, res, url) {
  const p = url.pathname, u = socialSignedIn(req);
  if (p === '/requests/api/list' && req.method === 'GET')
    return send(res, 200, { requests: list.map(r => pub(r, u)), me: u ? { id: u.id, name: u.display || u.username, owner: isOwner(u) } : null, busy, queue });
  if (!u) return send(res, 401, { error: 'Sign in with your SanjivramOS profile (the same one as Messages) to use Requests.' });
  if (p === '/requests/api/diff' && req.method === 'GET') {
    if (!isOwner(u)) return send(res, 403, { error: 'Owner only' });
    const f = path.join(DIR, 'patches', String(url.searchParams.get('id') || '').replace(/\W/g, '') + '.diff');
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); return res.end(fs.existsSync(f) ? fs.readFileSync(f) : '');
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (!sameSite(req)) return send(res, 403, { error: 'Cross-site request refused' });
  let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: e.message }); }
  const r = b.id ? list.find(x => x.id === String(b.id)) : null;
  if (p === '/requests/api/new') {
    const kind = KINDS[b.kind] ? b.kind : 'app', title = clean(b.title, 90).replace(/\s+/g, ' '), desc = clean(b.desc, 3000);
    if (title.length < 4) return send(res, 400, { error: 'Give your request a short title.' });
    const today = list.filter(x => x.by === u.id && Date.now() - x.created < 86400e3).length;
    if (today >= 8 && !isOwner(u)) return send(res, 429, { error: 'That’s 8 requests today. Try again tomorrow.' });
    const n = { id: crypto.randomBytes(4).toString('hex'), kind, title, desc, by: u.id, byName: u.display || u.username, created: Date.now(), votes: [u.id], comments: [], status: 'pending' };
    list.unshift(n); save();
    if (!isOwner(u)) notifyOwner(`📮 New request from ${n.byName} (${KINDS[kind]}): “${title}”. Open the Requests app to approve or reject it.`);
    return send(res, 200, { request: pub(n, u) });
  }
  if (!r) return send(res, 404, { error: 'No such request' });
  if (p === '/requests/api/vote') { const v = new Set(r.votes || []); if (v.has(u.id)) v.delete(u.id); else v.add(u.id); r.votes = [...v]; save(); return send(res, 200, { request: pub(r, u) }); }
  if (p === '/requests/api/comment') {
    const text = clean(b.text, 1000); if (!text) return send(res, 400, { error: 'Write something first.' });
    r.comments = (r.comments || []).concat({ by: u.id, byName: u.display || u.username, text, at: Date.now() }).slice(-100); save();
    if (r.by !== u.id) sjNotify(r.by, `💬 ${u.display || u.username} commented on your request “${r.title}”: ${text.slice(0, 200)}`);
    return send(res, 200, { request: pub(r, u) });
  }
  if (p === '/requests/api/delete') {
    if (!(isOwner(u) || (r.by === u.id && r.status === 'pending'))) return send(res, 403, { error: 'You can only delete your own requests while they wait for approval.' });
    if (busy === r.id) return send(res, 409, { error: 'It’s being built right now.' });
    list = list.filter(x => x !== r); queue = queue.filter(x => x !== r.id); save(); return send(res, 200, { ok: true });
  }
  // ---- owner only from here ----
  if (!isOwner(u)) return send(res, 403, { error: 'Only the SanjivramOS owner can do that.' });
  if (p === '/requests/api/decide') {
    if (!['pending', 'rejected', 'failed'].includes(r.status)) return send(res, 409, { error: 'Already decided.' });
    r.note = clean(b.note, 1000); r.decidedAt = Date.now();
    if (!b.approve) { r.status = 'rejected'; save(); sjNotify(r.by, `Your request “${r.title}” wasn’t approved.${r.note ? ' Note from the owner: ' + r.note : ''}`); return send(res, 200, { request: pub(r, u) }); }
    if (b.place === 'game' || b.place === 'store') r.place = b.place;
    r.status = 'approved'; queue.push(r.id); log(r, 'Approved by the owner — waiting to be built'); pump();
    if (r.by !== u.id) sjNotify(r.by, `✅ Your request “${r.title}” was approved! The AI is building it now. I’ll tell you when it’s done.`);
    return send(res, 200, { request: pub(r, u) });
  }
  if (p === '/requests/api/retry') { if (!['failed', 'ready'].includes(r.status)) return send(res, 409, { error: 'Nothing to retry.' }); r.status = 'approved'; r.extra = clean(b.note, 1000); queue.push(r.id); log(r, 'Building again' + (r.extra ? ': ' + r.extra : '')); pump(); return send(res, 200, { request: pub(r, u) }); }
  if (p === '/requests/api/apply') { try { applyUpdate(r); } catch (e) { return send(res, 409, { error: e.message }); } return send(res, 200, { request: pub(r, u) }); }
  if (p === '/requests/api/undo') { try { undoUpdate(r); } catch (e) { return send(res, 409, { error: e.message }); } return send(res, 200, { request: pub(r, u) }); }
  send(res, 404, { error: 'Not found' });
}

/* ---------------- the builder (one at a time) ---------------- */
async function pump() {
  if (busy || !queue.length) return;
  const r = list.find(x => x.id === queue.shift()); if (!r || r.status !== 'approved') return pump();
  busy = r.id; r.status = 'building'; log(r, 'Building…');
  try { if (r.kind === 'update') await buildUpdate(r); else await buildApp(r); }
  catch (e) { r.status = 'failed'; log(r, 'Failed: ' + e.message); notifyOwner(`⚠️ The AI couldn’t build “${r.title}”: ${e.message}. Open Requests to try again.`); }
  busy = null; save(); setTimeout(pump, 1000);
}

const APP_SYS = 'You are an expert web game and app developer. You write complete, polished, working single-file HTML apps. Output only the HTML file, nothing else.';
function appPrompt(r) {
  return `Build this ${r.kind === 'game' ? 'GAME' : 'APP'} for SanjivramOS (a desktop OS in the browser; it opens in a resizable window, on phones and computers).

Request: ${r.title}
${r.desc ? 'Details from the person who asked:\n' + r.desc + '\n' : ''}${r.extra ? 'Extra notes from the owner:\n' + r.extra + '\n' : ''}${(r.comments || []).length ? 'Comments from people:\n' + r.comments.slice(-10).map(c => '- ' + c.text).join('\n') + '\n' : ''}
Rules:
- ONE self-contained HTML file: all CSS and JavaScript inline. No external files, CDNs, fonts, images or network requests (draw with CSS, SVG, canvas or emoji).
- It must fully work: no placeholders, no TODOs, no fake buttons. ${r.kind === 'game' ? 'Include a title screen, clear controls (keyboard AND touch), scoring, increasing difficulty, game over and restart, and a saved high score (localStorage).' : 'Make every feature in the request really work; save the user’s data in localStorage.'}
- Look modern and polished, fill the window and adapt to any size (also small phone screens). Dark, friendly design.
- Wrap localStorage use in try/catch.
Reply with ONLY the complete HTML file, starting with <!doctype html> and ending with </html>.`;
}
const htmlOf = t => { let s = String(t || ''); const a = s.search(/<!doctype html|<html/i), e = s.toLowerCase().lastIndexOf('</html>'); if (a < 0 || e < a) return ''; s = s.slice(a, e + 7); return /<script|<canvas|<button|<input/i.test(s) && s.length > 800 ? s : ''; };
async function buildApp(r) {
  const P = appPrompt(r);
  const tries = [
    ['Gemini', async () => { const g = await geminiAny(P, APP_SYS, { timeout: 300000, max: 60000 }); return g && g.text; }],
    ['Nemotron', async () => nemotronKey() ? nemotronText([{ role: 'user', text: P }], { system: APP_SYS, model: 'nvidia/nemotron-3-ultra-550b-a55b', timeout: 600000, maxTokens: 32000 }) : null],
    ['Claude', () => claudeText(P, { system: APP_SYS, model: 'sonnet', timeout: 900000 })],
    ['Codex', () => codexText(`${APP_SYS}\n\n${P}`, { timeout: 900000, effort: 'medium' })],
  ];
  let html = '', by = '';
  for (const [name, fn] of tries) {
    log(r, `${name} is writing it…`);
    try { html = htmlOf(await fn()); if (html) { by = name; break; } log(r, `${name} didn’t return a complete HTML file`); } catch (e) { log(r, `${name}: ${String(e.message).slice(0, 160)}`); }
  }
  if (!html) throw new Error('no AI could write it right now');
  const place = r.place || (r.kind === 'game' ? 'game' : 'store');
  const em = r.kind === 'game' ? '🎮' : '🧩';
  const a = communityAdd({ name: r.title.replace(/^(make|add|create|build)\s+(an?\s+)?/i, '').replace(/\b(app|game)\b\s*$/i, '').trim().slice(0, 40) || r.title, desc: (r.desc || r.title).slice(0, 280), cat: place === 'game' ? 'Games' : 'Fun', place, emoji: em, html, by: r.by, byName: `AI (${by}) for ${r.byName}` });
  r.result = { appId: a.id, by, size: a.size }; r.status = 'done'; r.doneAt = Date.now();
  log(r, `Done by ${by}: published “${a.name}” ${place === 'game' ? 'in everyone’s Games' : 'in the App Store'}`);
  addUpdateNote(r, `New ${r.kind === 'game' ? 'game' : 'app'}: ${a.name}`, `${r.byName} asked for “${r.title}”, and ${by} built it. ${place === 'game' ? 'Find it in Games.' : 'Install it from the App Store.'}`);
  sjNotify(r.by, `🎉 “${r.title}” is ready! ${by} built it, and it’s ${place === 'game' ? 'in Games' : 'in the App Store'} as “${a.name}”.`);
}

/* ---- OS updates: an AI coding agent in a copy of the OS; the owner applies the diff ---- */
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64e6, timeout: 300000, ...opts });
function updPrompt(r) {
  return `You are improving SanjivramOS, a desktop OS that runs in the browser, served by a Node.js server. The folder you are in is a full copy of its code (a git repo):
- index.html — the whole OS front end (very big: use Grep to find the right places, then Read with offset/limit; never read it all). Apps are added with Apps.register({ id, name, icon, color, launch(win) {...} }) and BUILTIN_META entries.
- server/*.js — the Node server (ES modules; server/index.js routes requests).
- server/updates.json — release notes, newest first.
- games/sj-*/ — built-in HTML games.

The owner approved this request from ${r.byName}:
TITLE: ${r.title}
${r.desc ? 'DETAILS: ' + r.desc + '\n' : ''}${r.note ? 'OWNER’S NOTE: ' + r.note + '\n' : ''}${r.extra ? 'OWNER’S NOTES FOR THIS TRY: ' + r.extra + '\n' : ''}
Do it:
1. Make the change with careful, minimal edits that match the existing code style. Keep everything else working.
2. Add a new entry at the TOP of server/updates.json: {"id": "req-${r.id}", "date": "${new Date().toISOString().slice(0, 10)}", "title": "...", "text": "..."} in plain friendly words (what it is and how to use it).
3. Never add secrets, API keys or tracking; never change codespaces, .github, start.sh or package files; don't download anything.
4. Finish with a short summary (2–4 sentences) of what you changed, then a last line exactly "RESTART: yes" if you changed server/*.js, else "RESTART: no".`;
}
function checkSyntax(wd, files) {
  for (const f of files) {
    const p = path.join(wd, f); if (!fs.existsSync(p)) continue;
    if (/\.m?js$/.test(f)) { try { run(process.execPath, ['--check', p]); } catch (e) { throw new Error(`${f} has a syntax error: ${String(e.stderr || e.message).split('\n').slice(0, 4).join(' ')}`); } }
    if (/\.json$/.test(f)) { try { JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { throw new Error(`${f} is not valid JSON: ${e.message}`); } }
    if (/\.html$/.test(f)) {
      const s = fs.readFileSync(p, 'utf8'), re = /<script>([\s\S]*?)<\/script>/g; let m;
      while ((m = re.exec(s))) { try { new Function(m[1]); } catch (e) { throw new Error(`${f}: a script has a syntax error (${e.message})`); } }
    }
  }
}
async function buildUpdate(r) {
  const wd = path.join(DIR, 'work', r.id);
  fs.rmSync(wd, { recursive: true, force: true });
  log(r, 'Copying the OS into a private workspace…');
  run('bash', [path.join(ROOT, 'codespaces', 'make-repo.sh'), wd], { env: { ...process.env, GIT_NAME: 'SanjivramOS Requests', GIT_EMAIL: 'requests@sanjivramos.local' } });
  const P = updPrompt(r), lock = `//${wd.replace(/^\/+/, '')}/**`;
  let summary = '', by = '';
  // Claude Code first (best at code), then ChatGPT Codex, then Gemini (its own small agent, gemini-agent.js) as the backup
  const reset = () => { try { run('git', ['-C', wd, 'checkout', '-q', '--', '.']); run('git', ['-C', wd, 'clean', '-qfd']); } catch {} };
  const builders = [
    ['Claude', () => claudeText(P, { model: 'sonnet', timeout: 40 * 60e3, tools: 'Read,Edit,Write,Glob,Grep', allow: [`Read(${lock})`, `Edit(${lock})`, `Write(${lock})`], cwd: wd })],
    ['Codex', () => codexText(P, { timeout: 40 * 60e3, effort: 'medium', cwd: wd, write: true })],
    ['Gemini', () => geminiAgent(P, { key: geminiKey(), dir: wd, onStep: t => log(r, 'Gemini: ' + t) })],
  ];
  let lastErr = null;
  for (const [name, go] of builders) {
    log(r, `${name} is making the change (only inside the workspace)…`);
    try { summary = String(await go() || ''); by = name; lastErr = null; break; }
    catch (e) { lastErr = e; log(r, `${name}: ${String(e.message).slice(0, 160)}`); reset(); }
  }
  if (lastErr) throw new Error('no AI could make the change (' + String(lastErr.message).slice(0, 120) + ')');
  run('git', ['-C', wd, 'add', '-A']);
  const names = run('git', ['-C', wd, 'diff', '--cached', '--name-status']).trim().split('\n').filter(Boolean).map(l => { const [st, ...f] = l.split('\t'); return { st, f: f.pop() }; });
  if (!names.length) throw new Error(`${by} didn’t change anything (${summary.slice(0, 200)})`);
  const bad = names.filter(n => !mapPath(n.f)); if (bad.length) log(r, 'Ignoring changes to: ' + bad.map(n => n.f).join(', '));
  const files = names.filter(n => mapPath(n.f));
  if (!files.length) throw new Error('the AI only changed files that can’t be applied');
  checkSyntax(wd, files.filter(n => n.st !== 'D').map(n => n.f));
  const patch = run('git', ['-C', wd, 'diff', '--cached', '--', ...files.map(n => n.f)]);
  if (/nvapi-[\w-]{30,}|AIza[\w-]{30,}|sk-ant-[\w-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}/.test(patch)) throw new Error('the change contains something that looks like an API key, so it was thrown away');
  fs.writeFileSync(path.join(DIR, 'patches', r.id + '.diff'), patch);
  const stat = run('git', ['-C', wd, 'diff', '--cached', '--shortstat']).trim();
  r.result = { by, summary: summary.trim().slice(0, 3000), files: files.map(n => ({ st: n.st, f: n.f })), stat, restart: /RESTART:\s*yes/i.test(summary) || files.some(n => n.f.startsWith('server/')) };
  r.status = 'ready'; log(r, `${by} finished (${stat}). Waiting for the owner to review and apply.`);
  notifyOwner(`🛠️ “${r.title}” is built (${stat}). Open Requests to look at the changes and press Apply.`);
}
/** where a file of the copy lives in the real OS (null = never applied) */
function mapPath(f) {
  if (/^(index\.html|sw\.js|offline-sw\.js|manifest\.webmanifest)$/.test(f)) return path.join(ROOT, f);
  if (/^server\/[\w.-]+\.(js|mjs|json)$/.test(f) && !/^server\/package/.test(f)) return path.join(ROOT, f);
  if (/^(vendor|build|dict)\//.test(f) && !f.includes('..')) return path.join(ROOT, f);
  if (/^games\/sj-[\w-]+\//.test(f) && !f.includes('..')) return path.join(GAMES, f.slice(6));
  return null;
}
function applyUpdate(r) {
  if (r.status !== 'ready' || !r.result || !r.result.files) throw new Error('Nothing to apply.');
  const wd = path.join(DIR, 'work', r.id), bk = path.join(DIR, 'backups', r.id);
  // the live OS must still match the copy the AI started from (else it changed meanwhile → build again)
  for (const { st, f } of r.result.files) {
    if (st === 'A') { if (fs.existsSync(mapPath(f))) throw new Error(`The AI made a new ${f}, but the OS already has that file. Press “Build again”.`); continue; }
    let base; try { base = execFileSync('git', ['-C', wd, 'show', 'HEAD:' + f], { maxBuffer: 64e6 }); } catch { continue; }
    const live = mapPath(f); if (!fs.existsSync(live) || !fs.readFileSync(live).equals(base)) throw new Error(`${f} changed since the AI started. Press “Build again” to redo it on the newest version.`);
  }
  fs.rmSync(bk, { recursive: true, force: true });
  for (const { st, f } of r.result.files) {
    const live = mapPath(f), b = path.join(bk, f);
    fs.mkdirSync(path.dirname(b), { recursive: true });
    if (fs.existsSync(live)) fs.copyFileSync(live, b); else fs.writeFileSync(b + '.new', '');
    if (st === 'D') fs.rmSync(live, { force: true });
    else { fs.mkdirSync(path.dirname(live), { recursive: true }); fs.copyFileSync(path.join(wd, f), live); }
  }
  r.status = 'done'; r.doneAt = Date.now(); log(r, 'Applied to the live OS' + (r.result.restart ? ' — run sanjivramos restart to finish' : ''));
  sjNotify(r.by, `🎉 Your request “${r.title}” is now part of SanjivramOS!${r.result.restart ? ' (It’s fully on after the next server restart.)' : ' Reload the page to see it.'}`);
  if (process.env.PORT !== '18080') setTimeout(() => { try { spawn('bash', [path.join(ROOT, 'codespaces', 'autosync.sh')], { stdio: 'ignore', detached: true }).unref(); } catch {} }, 2000);   // upload to GitHub
}
function undoUpdate(r) {
  const bk = path.join(DIR, 'backups', r.id);
  if (r.status !== 'done' || r.kind !== 'update' || !fs.existsSync(bk)) throw new Error('Nothing to undo.');
  for (const { f } of r.result.files) {
    const live = mapPath(f), b = path.join(bk, f);
    if (fs.existsSync(b + '.new')) fs.rmSync(live, { force: true });
    else if (fs.existsSync(b)) fs.copyFileSync(b, live);
  }
  r.status = 'ready'; log(r, 'Undone: the old files are back' + (r.result.restart ? ' (restart the server)' : ''));
}
function addUpdateNote(r, title, text) {
  try {
    const f = path.join(ROOT, 'server', 'updates.json'), u = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (u.some(x => x.id === 'req-' + r.id)) return;
    u.unshift({ id: 'req-' + r.id, date: new Date().toISOString().slice(0, 10), title, text }); fs.writeFileSync(f, JSON.stringify(u, null, 2));
  } catch {}
}
export const requestKinds = KINDS;
void communityCats;

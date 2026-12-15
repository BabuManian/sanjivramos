// Community apps: anyone signed in can upload an HTML file (a game, a tool, a toy…) and either list it in the App Store
// or keep it as a game (it shows up in everyone's Games). Files live in <DATA>/.community/ (never in the GitHub copy).
// They run sandboxed exactly like the Game Stash (games.js serveUgsHtml: CSP sandbox, own opaque origin, so an upload
// can't touch SanjivramOS logins, storage or APIs; saves go through the same #__sjugs hand-back).
//   GET  /community/api/list                 → { apps:[{id,name,desc,cat,place,emoji,color,by,byName,created,updated,size,mine,canEdit}], signedIn }
//   POST /community/api/upload {id?, name, desc, cat, place:'store'|'game', emoji, color, html}  → { app }   (id = update yours)
//   POST /community/api/delete {id}          → { ok }   (the uploader, an admin or the owner)
//   GET  /community/app/<id>.html            → the page, sandboxed
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { socialSignedIn, permGate } from './social.js';
import { serveUgsHtml } from './games.js';

const CATS = ['Games', 'Productivity', 'Creativity', 'Developer', 'Education', 'Music', 'Internet', 'Fun'];
const MAX = 25 * 1024 * 1024, PER_USER = 40;
let DIR = '', FILES = '', META = '', apps = [];
export function initCommunity(DATA) {
  DIR = path.join(DATA, '.community'); FILES = path.join(DIR, 'apps'); META = path.join(DIR, 'apps.json');
  fs.mkdirSync(FILES, { recursive: true, mode: 0o700 });
  try { apps = JSON.parse(fs.readFileSync(META, 'utf8')) || []; } catch { apps = []; }
}
const save = () => { fs.writeFileSync(META + '.tmp', JSON.stringify(apps, null, 1)); fs.renameSync(META + '.tmp', META); };
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const sameSite = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
const readBody = (req, max) => new Promise((ok, bad) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { bad(Object.assign(new Error('That file is bigger than 25 MB.'), { code: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString('utf8') || '{}')); } catch { bad(new Error('Bad request')); } }); req.on('error', bad); });
const isStaff = u => !!u && (u.role === 'owner' || u.role === 'admin');
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const out = (a, u) => ({ id: a.id, name: a.name, desc: a.desc, cat: a.cat, place: a.place, emoji: a.emoji, color: a.color, by: a.by, byName: a.byName, created: a.created, updated: a.updated, size: a.size,
  mine: !!u && u.id === a.by, canEdit: !!u && (u.id === a.by || isStaff(u)) });

export async function communityApi(req, res, url) {
  const p = url.pathname;
  const m = /^\/community\/app\/([a-f0-9]{12})\.html$/.exec(p);
  if (m && (req.method === 'GET' || req.method === 'HEAD')) {
    const a = apps.find(x => x.id === m[1]), f = a && path.join(FILES, a.id + '.html');
    if (!a || !fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('This app was removed.'); return; }
    return serveUgsHtml(req, res, f);
  }
  const u = socialSignedIn(req);
  if (p === '/community/api/list' && req.method === 'GET') return send(res, 200, { apps: apps.map(a => out(a, u)), signedIn: !!u, cats: CATS });
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (!sameSite(req)) return send(res, 403, { error: 'Cross-site request refused' });
  if (!u) return send(res, 401, { error: 'Sign in with your SanjivramOS profile (the same one as Messages) to upload apps.' });
  const why = permGate(req, 'media', 'uploading apps'); if (why) return send(res, 403, { error: why });
  let b; try { b = await readBody(req, p === '/community/api/upload' ? MAX + 200000 : 10000); } catch (e) { return send(res, e.code === 413 ? 413 : 400, { error: e.message }); }
  if (p === '/community/api/delete') {
    const i = apps.findIndex(x => x.id === String(b.id)); if (i < 0) return send(res, 404, { error: 'No such app' });
    if (!(apps[i].by === u.id || isStaff(u))) return send(res, 403, { error: 'Only the person who uploaded it (or an admin) can remove it.' });
    fs.rmSync(path.join(FILES, apps[i].id + '.html'), { force: true }); apps.splice(i, 1); save();
    return send(res, 200, { ok: true });
  }
  if (p !== '/community/api/upload') return send(res, 404, { error: 'Not found' });
  const old = b.id ? apps.find(x => x.id === String(b.id)) : null;
  if (b.id && !old) return send(res, 404, { error: 'No such app' });
  if (old && !(old.by === u.id || isStaff(u))) return send(res, 403, { error: 'You can only change apps you uploaded.' });
  const html = typeof b.html === 'string' ? b.html : null;
  if (!old && !html) return send(res, 400, { error: 'Pick an HTML file to upload.' });
  if (html != null) {
    if (!html.trim() || html.includes('\u0000')) return send(res, 400, { error: 'That doesn’t look like an HTML file.' });
    if (!/<(html|head|body|script|canvas|div|svg|style|p|h1|iframe|main|button)\b/i.test(html.slice(0, 500000))) return send(res, 400, { error: 'That doesn’t look like an HTML page (no HTML tags in it).' });
    if (Buffer.byteLength(html) > MAX) return send(res, 413, { error: 'That file is bigger than 25 MB.' });
  }
  if (!old && apps.filter(x => x.by === u.id).length >= PER_USER && !isStaff(u)) return send(res, 400, { error: `You can upload up to ${PER_USER} apps. Remove one first.` });
  const name = clean(b.name, 40) || (old && old.name); if (!name) return send(res, 400, { error: 'Give your app a name.' });
  const place = b.place === 'game' ? 'game' : 'store';
  const cat = place === 'game' ? 'Games' : CATS.includes(b.cat) ? b.cat : 'Fun';
  const emoji = [...clean(b.emoji, 16)].slice(0, 4).join('') || (place === 'game' ? '🎮' : '🧩');
  const color = /^(#[0-9a-f]{3,8}|linear-gradient\([#\w\s,%().-]{1,120}\))$/i.test(String(b.color || '')) ? String(b.color) : (old && old.color) || `linear-gradient(135deg,hsl(${crypto.randomInt(360)} 70% 55%),hsl(${crypto.randomInt(360)} 70% 38%))`;
  const a = old || { id: crypto.randomBytes(6).toString('hex'), by: u.id, created: Date.now() };
  Object.assign(a, { name, desc: clean(b.desc, 300), cat, place, emoji, color, byName: old ? old.byName : (u.display || u.username), updated: Date.now() });
  if (html != null) { fs.writeFileSync(path.join(FILES, a.id + '.html'), html, { mode: 0o600 }); a.size = Buffer.byteLength(html); }
  if (!old) apps.unshift(a);
  save();
  console.log(`[community] ${old ? 'updated' : 'new'} app “${a.name}” (${a.place}) by @${u.username}`);
  return send(res, 200, { app: out(a, u) });
}

/** add an app from server code (the Requests app's AI builds); returns the public record */
export function communityAdd({ name, desc = '', cat = 'Fun', place = 'store', emoji = '🧩', html, by = 0, byName = 'SanjivramOS AI' }) {
  const a = { id: crypto.randomBytes(6).toString('hex'), by, byName: clean(byName, 60), created: Date.now(), updated: Date.now(),
    name: clean(name, 40) || 'New app', desc: clean(desc, 300), place: place === 'game' ? 'game' : 'store', cat: place === 'game' ? 'Games' : CATS.includes(cat) ? cat : 'Fun',
    emoji: [...clean(emoji, 16)].slice(0, 4).join('') || '🧩', color: `linear-gradient(135deg,hsl(${crypto.randomInt(360)} 70% 55%),hsl(${crypto.randomInt(360)} 70% 38%))` };
  fs.writeFileSync(path.join(FILES, a.id + '.html'), html, { mode: 0o600 }); a.size = Buffer.byteLength(html);
  apps.unshift(a); save(); return a;
}
export const communityCats = CATS;

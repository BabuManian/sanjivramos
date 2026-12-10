// SteamGridDB for Retro Station / Game Stash art. The API key stays on this computer (<DATA>/.social/steamgriddb-key,
// or env STEAMGRIDDB_API_KEY) and every call goes through here (their API doesn't allow calls from web pages).
// Chosen art is shared by every device: <DATA>/sgdb-art.json  { "<game key>": "https://cdn2.steamgriddb.com/…" }.
//   GET  /sgdb/api/status                 → { key: bool, owner: bool }
//   POST /sgdb/api/key   {key}            → owner only: save the API key ('' removes it)
//   GET  /sgdb/api/art                    → { art: { key: url } }
//   GET  /sgdb/api/search?q=              → { games: [{ id, name, year }] }
//   GET  /sgdb/api/images?id=&kind=       → { images: [{ url, thumb, w, h }] }   kind: square | wide | tall | icon | logo | hero
//   POST /sgdb/api/set   {key, url|null}  → owner only: use this picture for that game (null = back to the default)
//   POST /sgdb/api/auto  {key, name}      → owner only: find the game by name and use its best picture → { url } or { none }
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://www.steamgriddb.com/api/v2';
let DATA = '', ART = {}, gate = () => 'Not ready';
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const keyFile = () => path.join(DATA, '.social', 'steamgriddb-key');
const key = () => (process.env.STEAMGRIDDB_API_KEY || (() => { try { return fs.readFileSync(keyFile(), 'utf8').trim(); } catch { return ''; } })()).trim();
const artFile = () => path.join(DATA, 'sgdb-art.json');
const saveArt = () => { fs.writeFileSync(artFile() + '.tmp', JSON.stringify(ART)); fs.renameSync(artFile() + '.tmp', artFile()); };
const okUrl = u => typeof u === 'string' && /^https:\/\/cdn\d*\.steamgriddb\.com\/[\w/.%-]+$/.test(u) && u.length < 400;
const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const KINDS = {
  square: ['grids', 'dimensions=512x512,1024x1024&types=static&nsfw=false&humor=false'],
  wide: ['grids', 'dimensions=460x215,920x430&types=static&nsfw=false&humor=false'],
  tall: ['grids', 'dimensions=600x900,342x482,660x930&types=static&nsfw=false&humor=false'],
  icon: ['icons', 'types=static&nsfw=false&humor=false'],
  logo: ['logos', 'types=static&nsfw=false&humor=false'],
  hero: ['heroes', 'types=static&nsfw=false&humor=false'],
};

async function sg(p) {
  const k = key(); if (!k) throw Object.assign(new Error('Add your SteamGridDB API key first (steamgriddb.com → Preferences → API).'), { code: 400 });
  const r = await fetch(API + p, { headers: { authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(20000) });
  if (r.status === 401) throw Object.assign(new Error('SteamGridDB didn’t accept that API key.'), { code: 400 });
  if (r.status === 404) return [];
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error((j.errors && j.errors.join(' ')) || `SteamGridDB error ${r.status}`);
  return j.data || [];
}
const images = async (id, kind) => { const [what, qs] = KINDS[kind] || KINDS.square; return (await sg(`/${what}/game/${id}?${qs}`)).map(x => ({ url: x.url, thumb: x.thumb || x.url, w: x.width, h: x.height, score: x.score || 0 })); };

function readJson(req) {
  return new Promise((ok, bad) => { let b = ''; req.on('data', d => { b += d; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { bad(e); } }); req.on('error', bad); });
}

export function initSgdb(dataDir, ownerGate) {
  DATA = dataDir; gate = ownerGate;
  try { ART = JSON.parse(fs.readFileSync(artFile(), 'utf8')) || {}; } catch { ART = {}; }
}

export async function sgdbApi(req, res, url) {
  const p = url.pathname.slice('/sgdb/api/'.length);
  try {
    if (p === 'status') return send(res, 200, { key: !!key(), owner: !gate(req) });
    if (p === 'art') return send(res, 200, { art: ART });
    if ((p === 'search' || p === 'images') && gate(req)) return send(res, 403, { error: 'Only the owner of this SanjivramOS can use SteamGridDB here.' });
    if (p === 'search') {
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 100); if (!q) return send(res, 200, { games: [] });
      const g = await sg('/search/autocomplete/' + encodeURIComponent(q));
      return send(res, 200, { games: g.slice(0, 12).map(x => ({ id: x.id, name: x.name, year: x.release_date ? new Date(x.release_date * 1000).getFullYear() : null })) });
    }
    if (p === 'images') { const id = +url.searchParams.get('id'); if (!id) return send(res, 400, { error: 'Pick a game' }); return send(res, 200, { images: (await images(id, url.searchParams.get('kind'))).slice(0, 60) }); }
    if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
    const no = gate(req); if (no) return send(res, 403, { error: 'Only the owner of this SanjivramOS can change SteamGridDB settings.' });
    // owner can't be tricked by other websites: JSON from this site only
    let same = false; try { same = new URL(req.headers.origin).host === req.headers.host; } catch {}
    if (!same || !/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'Forbidden' });
    const b = await readJson(req);
    if (p === 'key') {
      const k = String(b.key || '').trim();
      if (k && !/^[\w-]{16,128}$/.test(k)) return send(res, 400, { error: 'That doesn’t look like a SteamGridDB API key.' });
      if (!k) { try { fs.unlinkSync(keyFile()); } catch {} return send(res, 200, { key: false }); }
      const r = await fetch(API + '/search/autocomplete/tetris', { headers: { authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (!r || r.status === 401) return send(res, 400, { error: 'SteamGridDB didn’t accept that API key.' });
      fs.mkdirSync(path.dirname(keyFile()), { recursive: true }); fs.writeFileSync(keyFile(), k + '\n', { mode: 0o600 });
      return send(res, 200, { key: true });
    }
    const gk = String(b.key || '').slice(0, 200); if (!/^[\w.:-]+$/.test(gk)) return send(res, 400, { error: 'Bad game' });
    if (p === 'set') {
      if (b.url == null) delete ART[gk]; else if (okUrl(b.url)) ART[gk] = b.url; else return send(res, 400, { error: 'Not a SteamGridDB picture' });
      saveArt(); return send(res, 200, { ok: true });
    }
    if (p === 'auto') {
      const name = String(b.name || '').trim().slice(0, 100), n = norm(name); if (n.length < 2) return send(res, 200, { none: 'name too short' });
      const games = await sg('/search/autocomplete/' + encodeURIComponent(name));
      // only a close name match counts (HTML games often share names with unrelated games)
      const hit = games.find(x => norm(x.name) === n) || games.find(x => n.length >= 6 && (norm(x.name).startsWith(n) || n.startsWith(norm(x.name))) && Math.abs(norm(x.name).length - n.length) <= 6);
      if (!hit) return send(res, 200, { none: 'no match' });
      for (const kind of ['square', 'wide', 'tall']) {
        const im = await images(hit.id, kind);
        if (im.length) { ART[gk] = im[0].url; saveArt(); return send(res, 200, { url: im[0].url, game: hit.name }); }
      }
      return send(res, 200, { none: 'no pictures' });
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { return send(res, e.code || 502, { error: e.message }); }
}

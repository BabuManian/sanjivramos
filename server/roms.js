// Game files kept on this phone for Thanish Station consoles that have no EmulatorJS core (so far: Nintendo 3DS,
// played by Azahar). The files stay where you put them: ~/Downloads/3ds or ~/games/roms/3ds (env SANJIVRAM_3DS_DIR
// adds another folder). Signed in on your own network only (shellOk).
//   GET /roms/list?sys=3ds      → { games: [{ id, name, file, size, used, code, region, art }] }
//   GET /roms/file/3ds/<id>     → the game, without the padding at the end of .3ds dumps (often 40% of the file):
//                                 Azahar keeps the whole game in memory, so every byte counts.
//   GET /roms/art/3ds/<id>      → box art from libretro-thumbnails (cached in ~/games/roms/.art/3ds), 404 if none.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = os.homedir();
const DIRS = { '3ds': [path.join(HOME, 'games', 'roms', '3ds'), path.join(HOME, 'Downloads', '3ds'), process.env.SANJIVRAM_3DS_DIR].filter(Boolean) };
const EXT = { '3ds': /\.(3ds|cci|cxi|3dsx)$/i };
const ART_DIR = s => path.join(HOME, 'games', 'roms', '.art', s);
const BOXARTS = { '3ds': 'https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_3DS/master/Named_Boxarts/' };
const REGION = { E: 'USA', P: 'Europe', J: 'Japan', K: 'Korea', W: 'Taiwan', Z: 'Europe', A: 'World' };
let boxNames = null;
const headerCache = new Map();   // path:mtime → { used, code }

const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const idOf = f => f.replace(/[^\w.-]+/g, '_');
const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/** .3ds/.cci (NCSD): real size = end of the last partition; product code from the first NCCH. */
function header(file, st) {
  const k = file + ':' + st.mtimeMs;
  if (headerCache.has(k)) return headerCache.get(k);
  let out = { used: st.size, code: '' };
  try {
    const fd = fs.openSync(file, 'r'), h = Buffer.alloc(0x200);
    fs.readSync(fd, h, 0, 0x200, 0);
    if (h.toString('latin1', 0x100, 0x104) === 'NCSD') {
      let end = 0;
      for (let i = 0; i < 8; i++) { const o = h.readUInt32LE(0x120 + i * 8), l = h.readUInt32LE(0x124 + i * 8); if (l) end = Math.max(end, (o + l) * 0x200); }
      if (end > 0 && end <= st.size) out.used = end;
      const p0 = h.readUInt32LE(0x120) * 0x200, n = Buffer.alloc(0x200);
      fs.readSync(fd, n, 0, 0x200, p0);
      if (n.toString('latin1', 0x100, 0x104) === 'NCCH') out.code = n.toString('latin1', 0x150, 0x160).replace(/\0+$/, '');
    }
    fs.closeSync(fd);
  } catch {}
  headerCache.set(k, out);
  return out;
}

function scan(sys) {
  const out = new Map();
  for (const d of DIRS[sys] || []) {
    let names = []; try { names = fs.readdirSync(d); } catch { continue; }
    for (const f of names) {
      if (!EXT[sys].test(f)) continue;
      const file = path.join(d, f); let st; try { st = fs.statSync(file); } catch { continue; }
      if (!st.isFile()) continue;
      const id = idOf(f); if (out.has(id)) continue;
      const h = header(file, st);
      out.set(id, { id, file, name: f.replace(EXT[sys], ''), size: st.size, used: h.used, code: h.code, region: REGION[h.code.slice(-1)] || '' });
    }
  }
  return out;
}

/** Best libretro box art name for a game: same title (or the file name is the start of it), same region, no "Rev". */
function boxartFor(sys, g) {
  if (!boxNames) { try { boxNames = fs.readFileSync(new URL('../vendor/libretro/3ds-boxarts.txt', import.meta.url), 'utf8').split('\n').filter(Boolean); } catch { boxNames = []; } }
  const want = norm(g.name.replace(/\(.*?\)/g, '')); if (want.length < 3) return null;
  let best = null, bestScore = -1;
  for (const n of boxNames) {
    const title = norm(n.split(' (')[0]);
    const exact = title === want, prefix = !exact && title.startsWith(want);
    if (!exact && !prefix) continue;
    let s = exact ? 100 : 50 - Math.min(40, title.length - want.length);
    if (g.region && n.includes('(' + g.region)) s += 30;
    if (!/\(Rev /.test(n)) s += 5;
    s -= n.length / 100;
    if (s > bestScore) { bestScore = s; best = n; }
  }
  return best;
}

export function romsApi(req, res, url, shellOk) {
  if (!shellOk(req)) { json(res, 403, { error: 'Your 3DS games are only available when you are signed in on your own network.' }); return; }
  const p = url.pathname;
  if (p === '/roms/list') {
    const sys = url.searchParams.get('sys') || '3ds'; if (!DIRS[sys]) return json(res, 400, { error: 'unknown system' });
    const games = [...scan(sys).values()].map(g => ({ id: g.id, name: g.name, file: path.basename(g.file), size: g.size, used: g.used, code: g.code, region: g.region, art: boxartFor(sys, g) ? `roms/art/${sys}/${encodeURIComponent(g.id)}` : '' }));
    return json(res, 200, { games, folders: DIRS[sys] });
  }
  const m = /^\/roms\/(file|art)\/(\w+)\/([^/]+)$/.exec(p);
  if (!m || !DIRS[m[2]]) return json(res, 404, { error: 'not found' });
  const sys = m[2], g = scan(sys).get(decodeURIComponent(m[3]));
  if (!g) return json(res, 404, { error: 'no such game' });
  if (m[1] === 'file') {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': g.used, 'cache-control': 'no-store', 'x-rom-name': encodeURIComponent(path.basename(g.file)) });
    fs.createReadStream(g.file, { start: 0, end: g.used - 1 }).pipe(res);
    return;
  }
  // box art: cached copy, else download it once
  const cache = path.join(ART_DIR(sys), g.id + '.png');
  const send = () => { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }); fs.createReadStream(cache).pipe(res); };
  if (fs.existsSync(cache)) return send();
  const name = boxartFor(sys, g); if (!name) return json(res, 404, { error: 'no art' });
  fetch(BOXARTS[sys] + encodeURIComponent(name), { signal: AbortSignal.timeout(20000) }).then(async r => {
    if (!r.ok) throw new Error('art ' + r.status);
    const b = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(ART_DIR(sys), { recursive: true }); fs.writeFileSync(cache + '.tmp', b); fs.renameSync(cache + '.tmp', cache);
    send();
  }).catch(e => { if (!res.headersSent) json(res, 502, { error: e.message }); });
}

// Faster start on slow machines (e.g. a 4 GB MediaTek Chromebook): index.html keeps its one big inline <script>
// in the source, but it is served as its own file, /sj-os.js?v=<version>. Chrome keeps the compiled code of an
// external script between visits (V8 code cache), while an inline script is parsed and compiled again on every
// load. Same script, same place in the page, same order: it still runs exactly where the inline one did.
// Off with SANJIVRAM_SPLIT=0.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ON = process.env.SANJIVRAM_SPLIT !== '0';
let cache = null;   // { key, html, js, htmlGz, jsGz, htmlTag, jsTag, ver }

/** The largest plain <script> block (no attributes): the desktop's own code. */
function split(src) {
  let best = null;
  const re = /<script>/g;
  let m;
  while ((m = re.exec(src))) {
    const end = src.indexOf('</script>', m.index + 8);
    if (end < 0) break;
    const len = end - (m.index + 8);
    if (!best || len > best.len) best = { start: m.index, body: m.index + 8, end, len };
    re.lastIndex = end;
  }
  return best && best.len > 200000 ? best : null;
}

function build(file, st) {
  const key = st.size + ':' + st.mtimeMs;
  if (cache && cache.key === key) return cache;
  const src = fs.readFileSync(file, 'utf8');
  const b = split(src);
  if (!b) { cache = { key, none: true }; return cache; }
  const js = Buffer.from(src.slice(b.body, b.end) + '\n', 'utf8');
  const ver = crypto.createHash('sha1').update(js).digest('hex').slice(0, 12);
  const html = Buffer.from(src.slice(0, b.start) + `<script src="sj-os.js?v=${ver}"></script>` + src.slice(b.end + 9), 'utf8');
  cache = {
    key, ver, html, js,
    htmlGz: zlib.gzipSync(html, { level: 6 }), jsGz: zlib.gzipSync(js, { level: 6 }),
    htmlTag: `W/"s-${ver}-${html.length.toString(36)}"`, jsTag: `"js-${ver}"`
  };
  return cache;
}

/** Serves /index.html (rewritten) and /sj-os.js. Returns false when it doesn't handle the request. */
export function serveSplit(req, res, p, file, url) {
  if (!ON || (p !== '/index.html' && p !== '/sj-os.js')) return false;
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  let c;
  try { c = build(file, st); } catch { return false; }
  if (c.none) return false;
  const isJs = p === '/sj-os.js';
  const etag = isJs ? c.jsTag : c.htmlTag;
  const head = {
    'content-type': isJs ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8',
    // the script's address changes with every version, so the browser may keep it; the page itself is always checked
    'cache-control': isJs && url && url.searchParams.get('v') === c.ver ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
    etag,
    vary: 'Accept-Encoding'
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); res.end(); return true; }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = isJs ? (gz ? c.jsGz : c.js) : (gz ? c.htmlGz : c.html);
  if (gz) head['content-encoding'] = 'gzip';
  head['content-length'] = body.length;
  res.writeHead(200, head);
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

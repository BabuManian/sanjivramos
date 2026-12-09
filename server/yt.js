// Kushtube: a private YouTube client for SanjivramOS.
// Sources: yt-dlp (kept loaded in a helper process, server/yt-worker.py), Invidious and Piped — asked in parallel,
// first good answer wins. Lists are served from cache instantly and refreshed in the background; videos you're likely
// to open are resolved ahead of time (prefetch). Video is streamed through this server with Range support, using
// one-time tokens for links the server resolved itself (never an open proxy).
// Routes (signed-in, "Use the YouTube app" permission):
//   GET /yt/api/status · home?region= · search?q=&page=&type= · shorts?page=&q= · video/:id · related/:id?title=
//       channel/:id?tab=videos|shorts · feed?ids=UC..,UC.. · foryou?subs=&aff=&seeds=&seen= · shortsfy?page=&chans=&seen= · sponsor/:id · prefetch?ids=a,b,c
//   GET /yt/stream?t=TOKEN · /yt/img?u=<YouTube image URL> (thumbnails/avatars fetched by this server, cached on disk)
// Env: SJ_YT_INSTANCES (Invidious bases), SJ_YT_PIPED (extra Piped API bases), SJ_YT_NO_YTDLP=1, SJ_YT_NO_WARM=1
import { spawn, execFileSync } from 'node:child_process';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';
import { permGate } from './social.js';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const FALLBACK_INV = ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de', 'https://yewtu.be', 'https://invidious.f5.si', 'https://iv.melmac.space', 'https://invidious.privacyredirect.com', 'https://inv.tux.pizza', 'https://invidious.jing.rocks'];
const PIPED = (process.env.SJ_YT_PIPED || '').split(',').map(s => s.trim()).filter(Boolean).concat(['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks', 'https://pipedapi.adminforge.de', 'https://pipedapi.r4fo.com']);
const ENV_INV = (process.env.SJ_YT_INSTANCES || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const CHAN = /^UC[\w-]{22}$/, VID = /^[\w-]{11}$/;
let lastErr = '', lastSource = '', lastUse = 0;

/* ---------------- cache: fresh for `ttl`, then served stale (and refreshed in the background) until `stale` ---------------- */
const cache = new Map();
function cached(key, ttl, fn, stale = ttl * 8) {
  let c = cache.get(key); const now = Date.now();
  if (c && 'v' in c && now - c.t < ttl) return Promise.resolve(c.v);
  if (!c) { c = {}; cache.set(key, c); if (cache.size > 800) cache.delete(cache.keys().next().value); }
  if (!c.p) c.p = fn().then(v => { c.v = v; c.t = Date.now(); c.p = null; return v; }, e => { c.p = null; throw e; });
  if ('v' in c && now - c.t < stale) { c.p.catch(() => {}); return Promise.resolve(c.v); }
  return c.p;
}
const has = key => { const c = cache.get(key); return !!(c && ('v' in c || c.p)); };

/* ---------------- helpers ---------------- */
async function getJSON(url, ms = 6000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: ac.signal }); if (!r.ok) throw new Error(`${new URL(url).host} said ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}
const https = u => !u ? '' : u.startsWith('//') ? 'https:' + u : u;
const thumbOf = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const fmtLen = s => { s = Math.max(0, s | 0); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const num = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n);
const clean = list => list.filter(Boolean);
const nonEmpty = l => { if (!l.length) throw new Error('nothing found'); return l; };
/** run every source at once; the first that works wins */
function race(...fns) {
  return Promise.any(fns.map(f => f())).catch(e => { const m = ((e && e.errors) || []).map(x => x && x.message).filter(Boolean)[0] || 'nothing answered'; lastErr = m; throw new Error(m); });
}
/** try groups in order (each group can itself be a race) */
async function any(...fns) { let err; for (const f of fns) { try { return await f(); } catch (e) { err = e; } } lastErr = err ? err.message : ''; throw err || new Error('Nothing worked'); }

const tokens = new Map();   // token → { url, exp, mime }
function token(url, mime) { const t = crypto.randomBytes(12).toString('base64url'); tokens.set(t, { url, exp: Date.now() + 5 * 3600e3, mime }); if (tokens.size > 8000) for (const [k, v] of tokens) { if (v.exp < Date.now()) tokens.delete(k); if (tokens.size < 6000) break; } return t; }
const streamUrl = (url, mime) => '/yt/stream?t=' + token(url, mime);

/* ---------------- Invidious + Piped (parallel) ---------------- */
let invList = null, invAt = 0, goodInv = null, goodPiped = null;
async function invInstances() {
  if (ENV_INV.length) return ENV_INV;
  if (!invList || Date.now() - invAt > 6 * 3600e3) {
    invAt = Date.now();
    try {
      const j = await getJSON('https://api.invidious.io/instances.json?sort_by=health', 5000);
      const up = j.filter(([, d]) => d && d.type === 'https' && d.api && !(d.monitor && d.monitor.down)).map(([, d]) => d.uri.replace(/\/$/, ''));
      invList = up.length ? [...new Set(up.concat(FALLBACK_INV))] : FALLBACK_INV.slice();
    } catch { invList = invList || FALLBACK_INV.slice(); }
  }
  return goodInv ? [goodInv, ...invList.filter(x => x !== goodInv)] : invList;
}
async function inv(path) {
  const list = (await invInstances()).slice(0, 3);
  return Promise.any(list.map(async base => { const j = await getJSON(base + path); if (j && j.error) throw new Error(j.error); return { j, base }; }))
    .then(r => { goodInv = r.base; lastSource = 'invidious ' + new URL(r.base).host; return r; }, () => { goodInv = null; throw new Error('No Invidious instance answered'); });
}
async function piped(path) {
  const list = (goodPiped ? [goodPiped, ...PIPED.filter(x => x !== goodPiped)] : PIPED).slice(0, 3);
  return Promise.any(list.map(async base => { const j = await getJSON(base + path); if (j && j.error) throw new Error(j.error); return { j, base }; }))
    .then(r => { goodPiped = r.base; lastSource = 'piped ' + new URL(r.base).host; return r; }, () => { goodPiped = null; throw new Error('No Piped instance answered'); });
}

/* ---------------- yt-dlp: one helper process that stays loaded (falls back to running the yt-dlp command) ---------------- */
let hasYtdlp = null;
function ytdlpOk() { if (process.env.SJ_YT_NO_YTDLP) return false; if (hasYtdlp === null) { try { execFileSync('yt-dlp', ['--version'], { stdio: 'ignore', timeout: 8000 }); hasYtdlp = true; } catch { hasYtdlp = false; } } return hasYtdlp; }
let W = null, workerBroken = 0, idleT = null;
function worker() {
  if (W && !W.dead) return W;
  if (Date.now() - workerBroken < 10 * 60e3) return null;
  try {
    const proc = spawn('python3', [fileURLToPath(new URL('./yt-worker.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'ignore'] });
    const w = W = { proc, pend: new Map(), n: 0, dead: false, ready: false };
    readline.createInterface({ input: proc.stdout }).on('line', l => {
      let j; try { j = JSON.parse(l); } catch { return; }
      if (j.ready) { w.ready = true; return; }
      const p = w.pend.get(j.n); if (!p) return; w.pend.delete(j.n); clearTimeout(p.t);
      j.ok ? p.res(j.data) : p.rej(new Error(j.error || 'yt-dlp failed'));
    });
    proc.on('error', () => {}); proc.stdin.on('error', () => {});
    proc.on('exit', () => { if (!w.ready) workerBroken = Date.now(); w.dead = true; for (const p of w.pend.values()) { clearTimeout(p.t); p.rej(new Error('yt-dlp helper stopped')); } w.pend.clear(); });
    return w;
  } catch { workerBroken = Date.now(); return null; }
}
function ytdlpCli(url, flat, end, ms) {
  return new Promise((res, rej) => {
    const args = ['--no-warnings', '-J', ...(flat ? ['--flat-playlist', '--playlist-end', String(end || 30)] : ['--no-playlist']), url];
    const c = spawn('yt-dlp', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; const t = setTimeout(() => c.kill('SIGKILL'), ms);
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { err = (err + d).slice(-800); });
    c.on('error', () => {});
    c.on('close', code => { clearTimeout(t); try { res(JSON.parse(out)); } catch { rej(new Error((err.trim().split('\n').pop() || `yt-dlp exited ${code}`).slice(0, 300))); } });
  });
}
function ytdlp(url, { flat = false, end = 30, ms = 40000 } = {}) {
  if (!ytdlpOk()) return Promise.reject(new Error('yt-dlp isn’t installed'));
  clearTimeout(idleT); idleT = setTimeout(() => { if (W && !W.dead && !W.pend.size) W.proc.kill(); }, 15 * 60e3);   // free the memory when nobody watches
  const w = worker();
  const p = !w ? ytdlpCli(url, flat, end, ms) : new Promise((res, rej) => {
    const n = ++w.n, t = setTimeout(() => { w.pend.delete(n); rej(new Error('yt-dlp took too long')); }, ms);
    w.pend.set(n, { res, rej, t }); w.proc.stdin.write(JSON.stringify({ n, url, flat, end }) + '\n');
  });
  return p.then(v => { lastSource = 'yt-dlp'; return v; });
}
// background work (prefetch) never takes more than 2 yt-dlp slots, so what you tapped always goes first
let bgBusy = 0; const bgQueue = [];
function background(fn) { bgQueue.push(fn); pumpBg(); }
function pumpBg() { while (bgBusy < 2 && bgQueue.length) { const fn = bgQueue.shift(); bgBusy++; fn().catch(() => {}).finally(() => { bgBusy--; pumpBg(); }); } }

/* ---------------- normalisers ---------------- */
function invCard(v) {
  if (v.type === 'channel') return { type: 'channel', id: v.authorId, name: v.author, thumb: https(((v.authorThumbnails || []).slice(-1)[0] || {}).url), subs: v.subCount, videos: v.videoCount, desc: v.description || '' };
  if (v.type === 'playlist' || !VID.test(v.videoId || '')) return null;
  const len = v.lengthSeconds | 0;
  return { type: 'video', id: v.videoId, title: v.title, author: v.author, authorId: v.authorId, len, length: len ? fmtLen(len) : (v.liveNow ? 'LIVE' : ''), views: v.viewCount, published: v.published ? v.published * 1000 : 0, ago: v.publishedText || '', thumb: thumbOf(v.videoId), live: !!v.liveNow, short: (len > 0 && len <= 62) || !!v.isShort };
}
const pipedId = u => ((/[?&]v=([\w-]{11})/.exec(u || '') || /\/shorts\/([\w-]{11})/.exec(u || '') || [])[1]);
const pipedChan = u => ((/\/channel\/(UC[\w-]{22})/.exec(u || '') || [])[1]);
function pipedCard(v) {
  if (v.type === 'channel') return { type: 'channel', id: pipedChan(v.url), name: v.name, thumb: v.thumbnail, subs: v.subscribers, videos: v.videos, desc: v.description || '' };
  if (v.type === 'playlist') return null;
  const id = pipedId(v.url); if (!id) return null;
  const len = v.duration > 0 ? v.duration : 0;
  return { type: 'video', id, title: v.title, author: v.uploaderName, authorId: pipedChan(v.uploaderUrl), len, length: len ? fmtLen(len) : (v.duration === -1 && !v.isShort && !(v.uploaded > 0) && !v.uploadedDate ? 'LIVE' : ''), views: v.views, published: v.uploaded > 0 ? v.uploaded : 0, ago: v.uploadedDate || '', thumb: thumbOf(id), short: !!v.isShort || (len > 0 && len <= 62) };
}
function dlCard(e) {
  if (!e || !VID.test(e.id || '')) return null;
  const len = e.duration | 0;
  return { type: 'video', id: e.id, title: e.title, author: e.channel || e.uploader, authorId: e.channel_id, len, length: len ? fmtLen(len) : '', views: e.view_count, published: e.timestamp ? e.timestamp * 1000 : 0, ago: '', thumb: thumbOf(e.id), short: (len > 0 && len <= 62) || /\/shorts\//.test(e.url || '') };
}

/* ---------------- lists ---------------- */
function home(region) {
  return cached('home:' + region, 15 * 60e3, () => any(
    () => race(
      async () => { const { j } = await inv(`/api/v1/trending?region=${region}`); return nonEmpty(clean(j.map(invCard))); },
      async () => { const { j } = await piped(`/trending?region=${region}`); return nonEmpty(clean(j.map(pipedCard)).filter(v => v.length !== 'LIVE')); },
    ),
    async () => { const { j } = await inv('/api/v1/popular'); return nonEmpty(clean(j.map(x => invCard({ ...x, type: 'video' })))); },
    async () => nonEmpty(clean(((await ytdlp('ytsearch40:trending today', { flat: true, end: 40 })).entries || []).map(dlCard))),
  ), 48 * 3600e3);
}
function search(q, page, type) {
  return cached(`s:${type}:${page}:${q}`, 15 * 60e3, () => any(
    () => race(
      async () => { const { j } = await inv(`/api/v1/search?q=${encodeURIComponent(q)}&page=${page}&type=${type}`); return nonEmpty(clean(j.map(invCard))); },
      ...(page === 1 ? [async () => { const { j } = await piped(`/search?q=${encodeURIComponent(q)}&filter=${type === 'channel' ? 'channels' : 'videos'}`); return nonEmpty(clean((j.items || []).map(pipedCard))); }] : []),
    ),
    async () => clean(((await ytdlp(`ytsearch${20 * page}:${q}`, { flat: true, end: 20 * page })).entries || []).slice(20 * (page - 1)).map(dlCard)),
  ), 24 * 3600e3);
}
const SHORT_TAGS = ['shorts', 'funny', 'satisfying', 'gaming', 'animals', 'football', 'minecraft', 'lifehacks', 'music', 'science', 'cooking', 'art', 'basketball', 'magic', 'dance', 'cars'];
function shorts(page, q) {
  const tag = q ? q.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() || 'shorts' : SHORT_TAGS[(page - 1) % SHORT_TAGS.length];
  const topic = q ? (/#shorts/i.test(q) ? q : q + ' #shorts') : '#' + tag + ' #shorts';
  return cached(`sh:${page}:${topic}`, 30 * 60e3, () => any(
    // YouTube's own hashtag Shorts shelf (real vertical Shorts)
    async () => nonEmpty(clean(((await ytdlp(`https://www.youtube.com/hashtag/${encodeURIComponent(tag)}/shorts`, { flat: true, end: 30 })).entries || []).map(e => { const c = dlCard(e); if (c) c.short = true; return c; }))),
    () => race(
      async () => { const { j } = await inv(`/api/v1/search?q=${encodeURIComponent(topic)}&type=video&duration=short`); return nonEmpty(clean(j.map(invCard)).filter(v => v.len > 0 && v.len <= 75)); },
      async () => { const { j } = await piped(`/search?q=${encodeURIComponent(topic)}&filter=videos`); return nonEmpty(clean((j.items || []).map(pipedCard)).filter(v => v.short || (v.len > 0 && v.len <= 75))); },
    ),
  ), 24 * 3600e3);
}

/* ---------------- one video: playable streams (video-only + audio for the MSE player, plus combined ones) ---------------- */
const blank = () => ({ progressive: [], video: [], audio: [], captions: [] });
const playable = S => S.progressive.length || (S.video.length && S.audio.length);
function dedupeVideo(list) {
  const by = new Map();
  for (const v of list) { const k = v.height + (v.fps > 30 ? 'p60' : ''); const o = by.get(k); if (!o || (v.bitrate || 0) > (o.bitrate || 0)) by.set(k, v); }
  return [...by.values()].sort((a, b) => b.height - a.height || (b.fps || 0) - (a.fps || 0));
}
/* Videos can carry several audio tracks (YouTube auto-dubs into Hindi etc.): original track first, then bitrate. */
const byAudio = (a, b) => (b.orig || 0) - (a.orig || 0) || b.bitrate - a.bitrate;
function fromYtdlp(id, j) {
  const S = blank(), vids = [];
  for (const f of j.formats || []) {
    if (!f.url || (f.protocol && !/^https?$/.test(f.protocol))) continue;
    const v = f.vcodec && f.vcodec !== 'none', a = f.acodec && f.acodec !== 'none';
    const short = Math.min(f.width || 1e4, f.height || 1e4);
    if (v && a && f.ext === 'mp4') S.progressive.push({ label: short + 'p', height: short, width: f.width, mime: `video/mp4; codecs="${f.vcodec}, ${f.acodec}"`, url: streamUrl(f.url, 'video/mp4') });
    else if (v && !a && f.ext === 'mp4' && /^avc1/.test(f.vcodec)) vids.push({ label: short + 'p' + (f.fps > 30 ? Math.round(f.fps) : ''), height: short, width: f.width, h: f.height, fps: f.fps, bitrate: f.tbr || 0, mime: `video/mp4; codecs="${f.vcodec}"`, url: streamUrl(f.url, 'video/mp4') });
    else if (!v && a && f.ext === 'm4a' && !/drc/.test(f.format_id || '')) S.audio.push({ orig: /original/i.test(f.format_note || '') || (f.language_preference || 0) >= 10 ? 2 : /dub/i.test(f.format_note || '') || (f.language_preference || 0) < 0 ? -1 : /default/i.test(f.format_note || '') ? 1 : 0, lang: f.language || '', bitrate: (f.abr || 0) * 1000, mime: `audio/mp4; codecs="${f.acodec}"`, url: streamUrl(f.url, 'audio/mp4') });
  }
  S.video = dedupeVideo(vids);
  S.audio.sort(byAudio);
  for (const [lang, subs] of Object.entries(j.subtitles || {})) { const v = (subs || []).find(x => x.ext === 'vtt'); if (v && S.captions.length < 30) S.captions.push({ label: (subs[0] && subs[0].name) || lang, lang, url: streamUrl(v.url, 'text/vtt') }); }
  if (!playable(S)) throw new Error('no playable formats');
  return { id, title: j.title, desc: j.description || '', author: j.channel || j.uploader, authorId: j.channel_id, authorThumb: '', subs: j.channel_follower_count ? num(j.channel_follower_count) + ' subscribers' : '', views: j.view_count, likes: j.like_count, published: j.timestamp ? j.timestamp * 1000 : 0, ago: '', len: j.duration, live: !!j.is_live, vertical: (j.height || 0) > (j.width || 0), thumb: thumbOf(id), streams: S, related: [], source: 'yt-dlp' };
}
function fromInvidious(id, j, base) {
  const S = blank(), vids = [];
  for (const f of j.formatStreams || []) S.progressive.push({ label: f.qualityLabel || f.quality, height: parseInt(f.qualityLabel || f.resolution) || 0, mime: f.type || 'video/mp4', url: streamUrl(`${base}/latest_version?id=${id}&itag=${f.itag}&local=true`, 'video/mp4') });
  for (const f of j.adaptiveFormats || []) {
    const t = f.type || '';
    if (/^video\/mp4/.test(t) && /avc1/.test(t)) { const h = parseInt(f.resolution || f.qualityLabel) || 0; vids.push({ label: f.qualityLabel, height: h, fps: f.fps, bitrate: +f.bitrate || 0, mime: t, url: streamUrl(`${base}/latest_version?id=${id}&itag=${f.itag}&local=true`, 'video/mp4') }); }
    if (/^audio\/mp4/.test(t)) S.audio.push({ orig: f.audioTrack ? (/original/i.test(f.audioTrack.displayName || '') ? 2 : f.audioTrack.audioIsDefault ? 1 : -1) : 0, bitrate: +f.bitrate || 0, mime: t, url: streamUrl(`${base}/latest_version?id=${id}&itag=${f.itag}&local=true`, 'audio/mp4') });
  }
  S.video = dedupeVideo(vids); S.audio.sort(byAudio);
  for (const c of j.captions || []) S.captions.push({ label: c.label, lang: c.language_code || c.languageCode, url: streamUrl(base + c.url, 'text/vtt') });
  if (!playable(S)) throw new Error('no playable formats');
  return { id, title: j.title, desc: j.description || '', author: j.author, authorId: j.authorId, authorThumb: https(((j.authorThumbnails || []).slice(-1)[0] || {}).url), subs: j.subCountText || '', views: j.viewCount, likes: j.likeCount, published: j.published * 1000, ago: j.publishedText, len: j.lengthSeconds, live: !!j.liveNow, thumb: thumbOf(id),
    streams: S, related: clean((j.recommendedVideos || []).map(x => invCard({ ...x, type: 'video' }))), source: 'invidious' };
}
function fromPiped(id, j) {
  const S = blank(), vids = [];
  for (const f of j.videoStreams || []) {
    if (!/\d/.test(f.quality || '') || !/videoplayback|googlevideo/.test(f.url || '')) continue;
    const h = parseInt(f.quality) || 0, mime = f.codec ? `${f.mimeType}; codecs="${f.codec}"` : f.mimeType;
    if (f.videoOnly) { if (/avc1/.test(f.codec || '')) vids.push({ label: f.quality, height: h, fps: f.fps, bitrate: f.bitrate || 0, mime, url: streamUrl(f.url, f.mimeType) }); }
    else S.progressive.push({ label: f.quality, height: h, mime: f.mimeType, url: streamUrl(f.url, f.mimeType) });
  }
  for (const f of j.audioStreams || []) if (/mp4|m4a/.test(f.mimeType || '')) S.audio.push({ orig: f.audioTrackType ? (/^ORIGINAL$/i.test(f.audioTrackType) ? 2 : -1) : 0, lang: f.audioTrackLocale || '', bitrate: f.bitrate || 0, mime: f.codec ? `audio/mp4; codecs="${f.codec}"` : 'audio/mp4', url: streamUrl(f.url, 'audio/mp4') });
  S.video = dedupeVideo(vids); S.audio.sort(byAudio);
  for (const c of j.subtitles || []) S.captions.push({ label: c.name, lang: c.code, url: streamUrl(c.url, 'text/vtt') });
  if (!playable(S)) throw new Error('no playable formats');
  return { id, title: j.title, desc: (j.description || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ''), author: j.uploader, authorId: pipedChan(j.uploaderUrl), authorThumb: j.uploaderAvatar, subs: j.uploaderSubscriberCount > 0 ? num(j.uploaderSubscriberCount) + ' subscribers' : '', views: j.views, likes: j.likes, published: j.uploadDate ? Date.parse(j.uploadDate) : 0, ago: '', len: j.duration, live: !!j.livestream, thumb: thumbOf(id),
    streams: S, related: clean((j.relatedStreams || []).map(pipedCard)), source: 'piped' };
}
function video(id) {
  // stream links last ~6 hours, so a resolved video is kept 3 hours and never served stale
  return cached('v:' + id, 3 * 3600e3, () => any(
    async () => fromYtdlp(id, await ytdlp(`https://www.youtube.com/watch?v=${id}`)),
    () => race(async () => { const { j, base } = await inv(`/api/v1/videos/${id}`); return fromInvidious(id, j, base); },
      async () => { const { j } = await piped(`/streams/${id}`); return fromPiped(id, j); }),
  ), 3 * 3600e3);
}
function prefetch(ids) { for (const id of ids) if (!has('v:' + id)) background(() => video(id)); }
// related videos + channel avatar: Invidious and Piped race; if both fail, search for the title
function related(id, title) {
  return cached('rel:' + id, 3 * 3600e3, () => race(
    async () => { const { j: r } = await inv(`/api/v1/videos/${id}`); return { related: nonEmpty(clean((r.recommendedVideos || []).map(x => invCard({ ...x, type: 'video' })))), authorThumb: https(((r.authorThumbnails || []).slice(-1)[0] || {}).url) }; },
    async () => { const { j: r } = await piped(`/streams/${id}`); return { related: nonEmpty(clean((r.relatedStreams || []).map(pipedCard))), authorThumb: r.uploaderAvatar }; },
  ).catch(async () => ({ related: title ? (await search(title.split(/[|(\[]/)[0].slice(0, 60), 1, 'video').catch(() => [])).filter(v => v.id !== id) : [] })));
}
async function chanYtdlp(id, tab) {
  const j = await ytdlp(`https://www.youtube.com/channel/${id}/${tab}`, { flat: true, end: 30 });
  return { id, name: j.channel || j.uploader || j.title, thumb: '', banner: '', subs: j.channel_follower_count || 0, desc: j.description || '', videos: clean((j.entries || []).map(e => { const c = dlCard(e); if (c && tab === 'shorts') c.short = true; return c; })) };
}
function channel(id, tab) {
  return cached(`ch:${id}:${tab}`, 30 * 60e3, () => any(
    () => race(
      async () => {
        const [{ j: info }, { j: list }] = await Promise.all([inv(`/api/v1/channels/${id}`), inv(`/api/v1/channels/${id}/${tab}`)]);
        return { id, name: info.author, thumb: https(((info.authorThumbnails || []).slice(-1)[0] || {}).url), banner: https(((info.authorBanners || [])[0] || {}).url), subs: info.subCount, desc: info.description || '', videos: nonEmpty(clean((list.videos || list || []).map(x => invCard({ ...x, type: 'video', isShort: tab === 'shorts' })))) };
      },
      async () => {
        const { j } = await piped(`/channel/${id}`);
        let vids = j.relatedStreams || [];
        if (tab === 'shorts') { const t = (j.tabs || []).find(x => x.name === 'shorts'); if (!t) throw new Error('no shorts tab'); const r = await piped(`/channels/tabs?data=${encodeURIComponent(t.data)}`); vids = r.j.content || []; }
        let videos = clean(vids.map(pipedCard));
        // Piped stopped listing a channel's normal videos (only a Shorts tab) — take the list from yt-dlp, keep Piped's name/avatar/banner
        if (!videos.length) videos = (await chanYtdlp(id, tab)).videos;
        return { id, name: j.name, thumb: j.avatarUrl, banner: j.bannerUrl, subs: j.subscriberCount, desc: j.description || '', videos: nonEmpty(videos) };
      },
    ),
    () => chanYtdlp(id, tab),
  ), 24 * 3600e3);
}
async function feed(ids) {
  const parts = await Promise.all(ids.map(id => channel(id, 'videos').then(c => c.videos.slice(0, 8).map(v => ({ ...v, author: v.author || c.name, authorId: id }))).catch(() => [])));
  return parts.flat().sort((a, b) => (b.published || 0) - (a.published || 0)).slice(0, 120);
}
function sponsor(id) {
  return cached('sb:' + id, 3600e3, async () => {
    try { const j = await getJSON(`https://sponsor.ajay.app/api/skipSegments?videoID=${id}&categories=${encodeURIComponent('["sponsor","selfpromo","interaction","intro","outro"]')}`, 4000); return j.map(x => ({ start: x.segment[0], end: x.segment[1], cat: x.category })); }
    catch { return []; }
  });
}

/* ---------------- For you: subscriptions + "because you watched" + similar channels, mixed and de-duplicated ----------------
   subs = subscribed channel ids, aff = channels you watch most (most first), seeds = videos you watched/liked recently,
   seen = videos to leave out. Every input is cached elsewhere (channel 30 min, related 3 h), so a repeat is cheap. */
async function limitAll(list, n, fn) { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; try { out[k] = await fn(list[k]); } catch { out[k] = null; } } })); return out; }
async function forYou({ subs, aff, seeds, seen, region }) {
  const now = Date.now(), seenSet = new Set(seen), subSet = new Set(subs);
  const affRank = new Map(aff.map((id, i) => [id, i]));
  const affinity = id => affRank.has(id) ? 1.5 - affRank.get(id) / Math.max(10, aff.length) : 0;   // 0..1.5
  const fresh = ms => ms > 0 ? Math.pow(0.5, (now - ms) / (4 * 86400e3)) : 0.25;                    // half-life 4 days
  // the subscriptions you actually watch go first; at most 14 channels per refresh
  const subPick = subs.slice().sort((a, b) => (affRank.get(a) ?? 99) - (affRank.get(b) ?? 99)).slice(0, 14);
  const chans = await limitAll(subPick, 4, id => channel(id, 'videos'));
  const cand = new Map();   // id → { v, score, why }
  const add = (v, score, why) => {
    if (!v || !v.id || v.short || v.length === 'LIVE' || seenSet.has(v.id)) return;
    const c = cand.get(v.id); if (c) { c.score += score * 0.5; return; }
    cand.set(v.id, { v, score, why });
  };
  const subLatest = [];
  chans.forEach((c, i) => {
    if (!c) return; const id = subPick[i];
    c.videos.filter(v => !v.short).slice(0, 6).forEach((v, k) => {
      v = { ...v, author: v.author || c.name, authorId: v.authorId || id };
      if (k === 0) subLatest.push(v);
      add(v, 3 + 2.5 * fresh(v.published) + affinity(id) - k * 0.3, { kind: 'sub', name: c.name });
    });
  });
  // "because you watched": related videos of recent watches + newest uploads of the subs you watch most
  const seedList = [...seeds.slice(0, 8).map(id => ({ id })), ...subLatest.slice(0, 5)].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i).slice(0, 12);
  const rel = await limitAll(seedList, 4, s => related(s.id, s.title || ''));
  const chanHits = new Map();   // channel → { n, name, from }
  rel.forEach((r, i) => {
    if (!r || !r.related) return;
    const seed = seedList[i], watched = !seed.author, weight = watched ? 1.2 : 0.8;
    r.related.slice(0, 15).forEach((v, k) => {
      if (v.authorId && !subSet.has(v.authorId)) { const h = chanHits.get(v.authorId) || { n: 0, name: v.author, from: seed.author || '' }; h.n++; chanHits.set(v.authorId, h); }
      add(v, weight * (1.6 - k * 0.07) + 0.6 * fresh(v.published) + Math.min(0.6, Math.log10((v.views || 0) + 1) / 10) + affinity(v.authorId),
        watched ? { kind: 'because', seed: seed.id } : { kind: 'similar', name: seed.author });
    });
  });
  // channels that keep coming up next to what you like are "similar channels"
  const similar = [...chanHits.entries()].filter(([, h]) => h.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 12);
  for (const [id, h] of similar) for (const c of cand.values()) if (c.v.authorId === id) { c.score += 0.35 * Math.min(4, h.n); if (c.why.kind !== 'sub') c.why = { kind: 'similar', name: h.from || h.name }; }
  // a little trending so the feed never gets stale
  try { (await home(region)).slice(0, 12).forEach((v, k) => add(v, 1.1 - k * 0.05, { kind: 'trending' })); } catch {}
  // three ranked lanes, blended in a fixed rhythm: subscriptions · discovery (because you watched / similar) · trending
  const lanes = { S: [], D: [], T: [] };
  for (const c of cand.values()) lanes[c.why.kind === 'sub' ? 'S' : c.why.kind === 'trending' ? 'T' : 'D'].push(c);
  const out = [], perChan = new Map(), used = new Set();
  const take = lane => {   // best in the lane, but channels already shown (and very recent ones) are pushed down
    const L = lanes[lane]; let bi = -1, bs = -1e9;
    for (let i = 0; i < L.length; i++) {
      const c = L[i]; if (used.has(c.v.id)) continue;
      const sc = c.score * Math.pow(0.55, perChan.get(c.v.authorId) || 0) - (out.slice(-3).some(o => o.v.authorId === c.v.authorId) ? 1.5 : 0);
      if (sc > bs) { bs = sc; bi = i; }
    }
    if (bi < 0) return false;
    const [c] = L.splice(bi, 1); used.add(c.v.id); perChan.set(c.v.authorId, (perChan.get(c.v.authorId) || 0) + 1); out.push(c); return true;
  };
  const RHYTHM = 'SDDSDTSDDSDD';
  for (let i = 0; out.length < 60 && (lanes.S.length + lanes.D.length + lanes.T.length); i++) {
    const want = RHYTHM[i % RHYTHM.length];
    if (!take(want)) take(want === 'S' ? 'D' : 'S') || take('D') || take('T');
  }
  return {
    items: out.map(c => ({ ...c.v, why: c.why })),
    similar: similar.map(([id, h]) => ({ id, name: (h.name || '').replace(/ and \d+ more$/, ''), hits: h.n })),
  };
}

/* ---------------- Shorts for you: Shorts from your subs, channels whose Shorts you watch/like, and similar channels,
   two of those to every general hashtag Short; each page walks on to the next few channels ---------------- */
/* ---------------- less brainrot: well-liked creators up front, and a filter for the junk (clean=1 from the app) ----------------
   POPULAR = big, family-friendly channels (MrBeast first) mixed into Home / For you; SHORTS_POP = the Shorts lineup
   (CarterPCs and friends) mixed into Shorts next to your own creators. ROT = titles that are brainrot / rage-bait. */
const POPULAR = ['UCX6OQ3DkcsbYNE6H8uQQuVA' /* MrBeast */, 'UCY1kMZp36IQSyNx_9h4mpCg' /* Mark Rober */, 'UCRijo3ddMTht_IHyNSNXpNQ' /* Dude Perfect */,
  'UCBJycsmduvYEL83R_U4JriQ' /* MKBHD */, 'UCHnyfMqiRRG1u-2MsSQLbXA' /* Veritasium */, 'UCsXVk37bltHxD1rDPwtNM8Q' /* Kurzgesagt */, 'UCnmGIkw-KdI0W5siakKPKog' /* Ryan Trahan */,
  'UCyps-v4WNjWDnYRKmZ4BUGw' /* Airrack */, 'UCDogdKl7t7NHzQ95aEwkdMw' /* Sidemen */, 'UCXuqSBlHAE6Xw-yeJA0Tunw' /* Linus Tech Tips */, 'UCMiJRAwDNSNzuYeN2uWa0pA' /* Mrwhosetheboss */,
  'UCq8DICunczvLuJJq414110A' /* Zach King */, 'UC6107grRI4m0o2-emgoDnAA' /* SmarterEveryDay */, 'UCIPPMRA040LQr5QPyJEbmXA' /* MrBeast Gaming */, 'UCAiLfjNXkNv24uhpzUgPa6A' /* Beast Philanthropy */,
  'UCKaCalz5N5ienIbfPzEbYuA' /* Jordan Matter */, 'UCbp9MyKCTEww4CxEzc_Tp0Q' /* Stokes Twins */, 'UCwVg9btOceLQuNCdoQk9CXg' /* Ben Azelart */, 'UClQubH2NeMmGLTLgNdLBwXg' /* ZHC */,
  'UCvK4bOhULCpmLabd2pDMtnA' /* Yes Theory */, 'UCMyOj6fhvKFMjxUCp3b_3gA' /* Nick DiGiovanni */, 'UCGGZ_POGmIWG1pQXTDzQv-g' /* Michelle Khare */, 'UCWFKCr40YwOZQx8FHU_ZqqQ' /* JerryRigEverything */,
  'UCQIUhhcmXsu6cN6n3y9-Pww' /* Jesser */, 'UC513PdAP2-jWkJunTh5kXRw' /* CrunchLabs */, 'UCdC0An4ZPNr_YiFiYoVbwaw' /* Daily Dose Of Internet */];
export const SHORTS_POP = ['UCi7wDE2ZTiR5QYYrUY5WhtA' /* CarterPCs */, 'UCX6OQ3DkcsbYNE6H8uQQuVA' /* MrBeast */, 'UCY1kMZp36IQSyNx_9h4mpCg' /* Mark Rober */, 'UCq8DICunczvLuJJq414110A' /* Zach King */,
  'UCMiJRAwDNSNzuYeN2uWa0pA' /* Mrwhosetheboss */, 'UCRijo3ddMTht_IHyNSNXpNQ' /* Dude Perfect */, 'UCKaCalz5N5ienIbfPzEbYuA' /* Jordan Matter */, 'UCMyOj6fhvKFMjxUCp3b_3gA' /* Nick DiGiovanni */,
  'UCbp9MyKCTEww4CxEzc_Tp0Q' /* Stokes Twins */, 'UCwVg9btOceLQuNCdoQk9CXg' /* Ben Azelart */, 'UCQIUhhcmXsu6cN6n3y9-Pww' /* Jesser */, 'UClQubH2NeMmGLTLgNdLBwXg' /* ZHC */,
  'UCdC0An4ZPNr_YiFiYoVbwaw' /* Daily Dose Of Internet */, 'UCBJycsmduvYEL83R_U4JriQ' /* MKBHD */, 'UCnmGIkw-KdI0W5siakKPKog' /* Ryan Trahan */, 'UCyps-v4WNjWDnYRKmZ4BUGw' /* Airrack */];
const ROT = /\b(skibidi|sigma|rizz\w*|gyatt?|fanum|ohio|mewing|looksmax\w*|brain ?rot|tralalero|tralala|bombardiro|tung ?tung|sahur|crocodilo|cappuccina|lirili|npc streamer|sussy|amogus|grimace shake|ishowspeed|kai cenat|adin ross)\b|🚨|bombshell|breaking news|\bexposed\b|\btrump\b|\bbiden\b|\bmaga\b|democrat|republican|election|politic|fox news|\bcnn\b|msnbc|\bdrama\b|scandal|arrested|you won'?t believe|gone wrong|mukbang|\bmeme compilation\b|multi do\b|\b123 ?go\b|troom ?troom|5[- ]minute crafts|\bblossom\b|bright side|so yummy|la la life|ideas 4 you|kids diana|vlad and niki|gotcha!|\bprank(s|ed)? (on|gone)\b/i;
export const noRot = list => (list || []).filter(v => v && !ROT.test(`${v.title || ''} ${v.author || ''}`));
/** newest uploads from the popular channels, dealt round-robin (MrBeast first) so one channel never floods it */
function popularFeed() {
  return cached('popfeed', 30 * 60e3, async () => {
    const lists = await limitAll(POPULAR, 4, id => channel(id, 'videos'));
    const decks = lists.map((c, i) => (c ? c.videos : []).filter(v => !v.short && v.length !== 'LIVE' && (!v.published || Date.now() - v.published < 400 * 86400e3)).slice(0, 5)
      .map(v => ({ ...v, author: v.author || c.name, authorId: v.authorId || POPULAR[i], why: { kind: 'popular', name: c.name } })));
    const out = []; for (let k = 0; k < 5; k++) for (const d of decks) if (d[k]) out.push(d[k]);
    if (!out.length) throw new Error('No popular videos');
    return noRot(out);
  }, 12 * 3600e3);
}
/** "some other videos": when trending is thin (it often comes back with 1–2 items), wholesome topics picked per day */
const DISCOVER = ['amazing science experiments', 'funny animals', 'gaming highlights', 'engineering explained', 'easy recipe', 'nature documentary', 'best sports moments', 'space exploration', 'lego build', 'magic tricks revealed', 'world records', 'cool inventions', 'travel adventure', 'art timelapse', 'minecraft build'];
async function discoverPool(region) {
  let items = []; try { items = noRot(await home(region)); } catch {}
  if (items.length >= 20) return items;
  const day = Math.floor(Date.now() / 86400e3), topics = [0, 1, 2].map(k => DISCOVER[(day * 3 + k) % DISCOVER.length]);
  const more = await limitAll(topics, 3, t => search(t, 1, 'video'));
  const extra = []; for (let k = 0; k < 20; k++) for (const l of more) { const v = l && l[k]; if (v && !v.short && v.length !== 'LIVE' && (v.len || 0) > 120) extra.push(v); }
  return [...items, ...noRot(extra)];
}
/** a, a, b, a, a, b… (na from a for every nb from b), no duplicates */
function mixLists(a, b, na = 2, nb = 1, max = 80) {
  const out = [], ids = new Set(); let i = 0, j = 0;
  const put = v => { if (v && !ids.has(v.id)) { ids.add(v.id); out.push(v); } };
  while ((i < a.length || j < b.length) && out.length < max) { for (let n = 0; n < na && i < a.length; n++) put(a[i++]); for (let n = 0; n < nb && j < b.length; n++) put(b[j++]); }
  return out;
}

/* ---------------- Anime (~/games/sj-anime): free episodes from official channels, grouped into series, + discovery ----------------
   ANIME_SRC = channels that post full episodes they own or license. epInfo() reads "Show Name Episode 12" style titles. */
export const ANIME_SRC = ['UCGbshtvS9t-8CW11W7TooQg' /* Muse Asia */, 'UC0wNSTMWIL3qaorLx0jie6A' /* Ani-One Asia */, 'UCejtUitnpnf8Be-v5NuDSLw' /* GUNDAM CHANNEL INTL */,
  'UC6pGDc4bFGD1_36IKv3FnYg' /* Crunchyroll */, 'UCQYYekTKCb1y12sas08T6gQ' /* Toei Animation */, 'UCPZkYpT5XIUou8sV8zk-3jQ' /* RetroCrush */, 'UCzGf0DdUJVrsbcWL3e_tK1Q' /* TMS */,
  'UC8wrbl5viYtQmRUgdFdf4ew' /* Pokémon TV */, 'UCLGBzNvdJmFFVUlhRkv9L4A' /* Tezuka Productions */, 'UCQ5URCSs1f5Cz9rh-cDGxNQ' /* Bandai Namco Filmworks */, 'UCDb0peSmF5rLX7BvuTcJfCw' /* Aniplex USA */];
const EP_RE = /\b(?:ep(?:isode|isodio|isódio)?|eps|ride)\.?\s*(\d{1,4})\b|第\s*(\d{1,4})\s*[話话集]|#\s?(\d{1,4})\b|\bE(\d{1,3})\b/i;
const NOT_EP = /\b(trailer|teaser|pv\d*|preview|clip|opening|ending|\bop\b|\bed\b|music video|theme song|shorts?|highlights?|podcast|reaction|recap|interview|anniversary|special message|commercial|\bcm\b|livestream|making of)\b/i;
const tagless = t => String(t || '').replace(/[【\[《(（][^】\]》)）]*[】\]》)）]/g, ' ').replace(/\s+/g, ' ').trim();
export function epInfo(title) {
  const t = String(title || ''), m = EP_RE.exec(t); if (!m) return null;
  const ep = +(m[1] || m[2] || m[3] || m[4]);
  // "Clip title | Series name | Episode 9": the series is the segment right before the episode marker
  const parts = t.split(/\s*[|｜]\s*/);
  if (parts.length > 2) { const at = parts.findIndex(x => EP_RE.test(x)); if (at > 1) { const nm = tagless(parts[at - 1]); if (nm.length >= 2) return { series: nm.slice(0, 80), ep, season: 1, dub: /\bdub/i.test(t), sub: /\bsub/i.test(t) }; } }
  let series = t.slice(0, m.index).replace(/[【\[(（][^】\])）]*[】\])）]/g, ' ').replace(/\b(season|s)\s*\d+\s*$/i, '').replace(/[|｜:：\-–—,]+\s*$/g, '').replace(/\s+/g, ' ').trim();
  if (series.length < 2) { const after = t.slice(m.index + m[0].length).replace(/[【\[(（][^】\])）]*[】\])）]/g, ' ').split(/[|｜]/)[0].replace(/^[\s:：\-–—]+/, '').trim(); series = after.slice(0, 60); }
  if (series.length < 2) return null;
  const season = +((/\b(?:season|s)\s*(\d{1,2})\b/i.exec(t) || [])[1] || 1);
  return { series: series.slice(0, 80), ep, season, dub: /\bdub(bed)?\b/i.test(t), sub: /\bsub(bed|titles?)?\b|eng sub/i.test(t) };
}
const keyOf = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** a channel's playlists (one per series on official anime channels) */
function chPlaylists(id) {
  return cached('cpl:' + id, 12 * 3600e3, async () => {
    const j = await ytdlp(`https://www.youtube.com/channel/${id}/playlists`, { flat: true, end: 40, ms: 60000 });
    return (j.entries || []).filter(e => e && e.id && e.title).map(e => ({ pid: e.id, title: e.title, thumb: https(((e.thumbnails || []).slice(-1)[0] || {}).url || '').replace(/\?.*$/, '') }));
  }, 7 * 86400e3);
}
const cleanSeries = t => { const a = cleanSeries0(tagless(t)); if (a.length >= 2) return a; const br = (String(t).match(/[【\[《(（]([^】\]》)）]+)[】\]》)）]/g) || []).map(x => cleanSeries0(x.slice(1, -1))).filter(x => !/^\d{4}|^(en|eng|english|multi)/i.test(x)).sort((x, y) => y.length - x.length)[0]; return br || a; };
const cleanSeries0 = t => String(t).replace(/\b(english|eng)\s*(sub(bed|titles?)?|dub(bed)?)\b|\bmulti-?subs?\b|\bfull episodes?\b|\bHD remaster\b|\ball episodes\b/ig, '').replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, '').replace(/\s+/g, ' ').trim();
/** a series' episodes from its playlist: trailers/PVs/clips dropped, sorted by episode number */
export function animePlaylist(pid) {
  return cached('apl:' + pid, 6 * 3600e3, async () => {
    const j = await ytdlp(`https://www.youtube.com/playlist?list=${encodeURIComponent(pid)}`, { flat: true, end: 400, ms: 90000 });
    const eps = (j.entries || []).map(dlCard).filter(v => v && v.title && !/^\[(private|deleted)/i.test(v.title)).filter(v => !NOT_EP.test(v.title) && !(v.len && v.len < 540)).map(v => { const e = epInfo(v.title); return { ...v, author: v.author || j.channel || j.uploader, authorId: v.authorId || j.channel_id, ep: e ? e.ep : null, season: e ? e.season : 1, dub: /\bdub/i.test(v.title) }; });
    const numbered = eps.filter(v => v.ep != null).length > eps.length / 2;
    if (numbered) eps.sort((a, b) => (a.season - b.season) || ((a.ep ?? 1e9) - (b.ep ?? 1e9)));
    return { pid, name: cleanSeries(j.title || ''), channel: j.channel || j.uploader || '', channelId: j.channel_id || '', eps, tags: (String(j.title || '').match(/[【\[]([^】\]]+)[】\]]/g) || []).map(x => x.slice(1, -1)).slice(0, 3) };
  }, 3 * 86400e3);
}
/** latest episodes from the source channels + the series they belong to */
function animeHome(src) {
  return cached('anime:' + src.join(), 60 * 60e3, async () => {
    const [lists, pls] = await Promise.all([limitAll(src, 4, id => channel(id, 'videos')), limitAll(src, 3, id => chPlaylists(id))]);
    const eps = [];
    lists.forEach((c, i) => { if (!c) return; for (const v of c.videos) { if (v.short || v.length === 'LIVE' || NOT_EP.test(v.title) || (v.len && v.len < 540)) continue; const e = epInfo(v.title); if (!e && (v.len || 0) < 900) continue; eps.push({ ...v, author: v.author || c.name, authorId: v.authorId || src[i], ep: e ? e.ep : null, series: e ? e.series : null, season: e ? e.season : 1, dub: e ? e.dub : false }); } });
    const groups = new Map();
    for (const v of eps) { if (!v.series) continue; const k = v.authorId + '|' + keyOf(v.series); const g = groups.get(k) || { key: k, name: v.series, channel: v.author, channelId: v.authorId, eps: [], latest: 0 }; g.eps.push(v); g.latest = Math.max(g.latest, v.published || 0); groups.set(k, g); }
    const fromTitles = [...groups.values()].filter(g => g.eps.length > 1).map(g => ({ key: g.key, name: g.name, channel: g.channel, channelId: g.channelId, thumb: g.eps[0].thumb, count: g.eps.length, latest: g.latest, eps: g.eps.sort((a, b) => (a.season - b.season) || (a.ep - b.ep)).map(v => v.id) }));
    // playlists that look like a show (not trailers / music / events)
    const fromPl = [];
    pls.forEach((list, i) => (list || []).forEach((p, k) => { if (NOT_EP.test(p.title) || /\b(gp20\d\d|grand prix|characters?|songs?|music|events?|live|news|campaign|games?|moments|collaborations?|chat|spotlight|trailers?|best|greatest|watch party|digidrop|compilations?|uploads|favou?rites|behind the scenes|merch|ads?|promo(tion)?s?|announcements?|reviews?|podcast|asmr|vtuber|cosplay|concert|countdown)\b/i.test(p.title) || /gp20\d\d/i.test(p.title) || /^(english|eng|japanese|spanish|subbed|dubbed|uploads|shorts)$/i.test(cleanSeries(p.title)) || !cleanSeries(p.title)) return; const c = lists[i]; fromPl.push({ key: 'pl:' + p.pid, pid: p.pid, name: cleanSeries(p.title), raw: p.title, channel: c ? c.name : '', channelId: src[i], thumb: p.thumb, order: k, dub: /\bdub/i.test(p.title) }); }));
    const series = [...fromPl.sort((a, b) => a.order - b.order), ...fromTitles.filter(g => !fromPl.some(p => keyOf(p.name) === keyOf(g.name)))];
    if (!eps.length && !series.length) throw new Error('No episodes found');
    return { latest: eps.sort((a, b) => (b.published || 0) - (a.published || 0)).slice(0, 60), series: series.slice(0, 160), channels: lists.map((c, i) => c ? { id: src[i], name: c.name, thumb: c.thumb || '' } : null).filter(Boolean) };
  }, 24 * 3600e3);
}
/** every episode of a series we can find: the channel's uploads + a search, filtered to that show */
function animeSeries(name, ch) {
  return cached('aser:' + ch + ':' + keyOf(name), 3 * 3600e3, async () => {
    const want = keyOf(name), pool = [];
    const [c, s1, s2] = await Promise.all([ch ? channel(ch, 'videos').catch(() => null) : null, search(name + ' episode', 1, 'video').catch(() => []), search(name + ' episode', 2, 'video').catch(() => [])]);
    if (c) pool.push(...c.videos.map(v => ({ ...v, author: v.author || c.name, authorId: v.authorId || ch })));
    pool.push(...s1, ...s2);
    const seen = new Set(), eps = [];
    for (const v of pool) { if (!v || seen.has(v.id) || v.short) continue; seen.add(v.id); const e = epInfo(v.title); if (!e || (ch && v.authorId && v.authorId !== ch)) continue; const k = keyOf(e.series); if (!(k.includes(want) || want.includes(k))) continue; eps.push({ ...v, ep: e.ep, season: e.season, dub: e.dub }); }
    eps.sort((a, b) => (a.season - b.season) || (a.ep - b.ep) || ((a.dub ? 1 : 0) - (b.dub ? 1 : 0)));
    return { name, channelId: ch, eps };
  }, 24 * 3600e3);
}
/** find more: search YouTube for full-episode uploads, score the channels posting them. Official-looking channels rank first. */
const ANIME_Q = ['anime episode 1 english sub official', 'anime full episode english dub', 'full episode anime official channel', 'anime episode english subtitles free', 'official anime channel full episodes', 'anime series episode 1 full', 'classic anime full episode', 'new anime episode official free'];
function animeDiscover(have, round = 0) {
  const qs = [0, 1, 2, 3].map(k => ANIME_Q[(round * 4 + k) % ANIME_Q.length]);
  return cached('adisc:' + qs.join('|'), 6 * 3600e3, async () => {
    const res = await limitAll(qs, 4, q => search(q, 1, 'video'));
    const tally = new Map();
    res.forEach(list => (list || []).forEach(v => {
      if (!v.authorId || v.short) return; const e = epInfo(v.title); if (!e || (v.len && (v.len < 600 || v.len > 4 * 3600))) return;
      const t = tally.get(v.authorId) || { id: v.authorId, name: v.author, n: 0, views: 0, samples: [] };
      t.n++; t.views += v.views || 0; if (t.samples.length < 3) t.samples.push({ id: v.id, title: v.title, thumb: v.thumb }); tally.set(v.authorId, t);
    }));
    return [...tally.values()].map(t => ({ ...t, official: /official|muse|ani-?one|crunchyroll|toei|tms|gundam|bandai|aniplex|retrocrush|discotek|viz|pok[eé]mon|tezuka|animax|sentai|funimation|netflix|kadokawa|sunrise|toho/i.test(t.name || '') }))
      .sort((a, b) => (b.official - a.official) || (b.n - a.n) || (b.views - a.views)).slice(0, 30);
  }, 48 * 3600e3).then(list => list.filter(t => !have.includes(t.id)));
}

async function shortsForYou({ chans, seen, page, clean = false }) {
  const seenSet = new Set(seen), per = 6, pick = [];
  const depth = chans.length ? Math.floor((page - 1) * per / chans.length) * 4 : 0;   // each pass over your channels goes 4 Shorts deeper
  if (chans.length) for (let i = 0; i < per; i++) pick.push(chans[((page - 1) * per + i) % chans.length]);
  const uniq = [...new Set(pick)];
  const lists = await limitAll(uniq, 3, id => channel(id, 'shorts'));
  // newest few from each channel, dealt round-robin so one channel never fills the screen
  const decks = lists.map((c, i) => (c ? c.videos : []).filter(v => !seenSet.has(v.id))
    .slice(depth, depth + 4).map(v => ({ ...v, short: true, author: v.author || c.name, authorId: v.authorId || uniq[i], why: { kind: 'chan', name: c.name } })));
  const mine = []; for (let k = 0; k < 4; k++) for (const d of decks) if (d[k]) mine.push(d[k]);
  let general = []; try { general = (await shorts(page, '')).filter(v => !seenSet.has(v.id)); if (clean) general = noRot(general); } catch {}
  const out = [], ids = new Set(); let a = 0, b = 0;
  while (a < mine.length || b < general.length) {
    for (let n = 0; n < 2 && a < mine.length; n++) { const v = mine[a++]; if (!ids.has(v.id)) { ids.add(v.id); out.push(v); } }
    if (b < general.length) { const v = general[b++]; if (!ids.has(v.id)) { ids.add(v.id); out.push(v); } }
    if (out.length >= 30) break;
  }
  if (!out.length) throw new Error('No Shorts found');
  return out;
}

/* ---------------- warm-up: trending and the first Shorts are ready before anyone opens Kushtube ---------------- */
function warm(force) {
  if (process.env.SJ_YT_NO_WARM) return;
  if (!force && Date.now() - lastUse > 12 * 3600e3) return;
  home('US').then(l => prefetch(l.slice(0, 4).map(v => v.id))).catch(() => {});
  shorts(1, '').then(l => prefetch(l.slice(0, 3).map(v => v.id))).catch(() => {});
  popularFeed().then(l => prefetch(l.slice(0, 2).map(v => v.id))).catch(() => {});
  if (lastAnime && Date.now() - lastAnime < 3 * 86400e3) animeHome(ANIME_SRC).catch(() => {});
}
let lastAnime = 0;
setTimeout(() => warm(true), 8000).unref();
setInterval(() => warm(false), 20 * 60e3).unref();

/* ---------------- streaming ---------------- */
async function stream(req, res, t, dl = '') {
  const tk = tokens.get(t);
  if (!tk || tk.exp < Date.now()) { res.writeHead(410, { 'content-type': 'text/plain' }); res.end('This video link expired — reopen the video.'); return; }
  const ac = new AbortController(); req.on('close', () => ac.abort());
  const h = { 'user-agent': UA }; if (req.headers.range) h.range = req.headers.range;
  let up;
  try { up = await fetch(tk.url, { headers: h, redirect: 'follow', signal: ac.signal }); }
  catch (e) { if (!res.headersSent) { res.writeHead(502, { 'content-type': 'text/plain' }); res.end('Couldn’t reach the video: ' + e.message); } return; }
  const out = { 'content-type': up.headers.get('content-type') || tk.mime || 'application/octet-stream', 'cache-control': 'private, max-age=3600', 'accept-ranges': 'bytes' };
  for (const k of ['content-length', 'content-range']) { const v = up.headers.get(k); if (v) out[k] = v; }
  // ?dl=Name.ext saves the stream as a file (Kushtube / Kush Music "Download").
  if (dl) { const name = String(dl).replace(/[\x00-\x1f\/\\:*?"<>|]+/g, ' ').trim().slice(0, 150) || 'download'; out['content-disposition'] = `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`; out['cache-control'] = 'no-store'; }
  res.writeHead(up.status, out);
  if (!up.body || req.method === 'HEAD') { res.end(); return; }
  Readable.fromWeb(up.body).on('error', () => res.destroy()).pipe(res);
}

/* ---------------- images: thumbnails + avatars come through this server (WebP when YouTube has it), cached on disk ---------------- */
const IMG_HOST = /(^|\.)(ytimg\.com|ggpht\.com|googleusercontent\.com)$|^proxy\.piped\.|^pipedproxy\./;
const IMG_DIR = path.join(path.resolve(process.env.SANJIVRAM_DATA || fileURLToPath(new URL('..', import.meta.url))), '.yt-img');
const IMG_MAX = 4000, imgBusy = new Map(); let imgCount = -1;
function imgPrune() {
  try {
    const files = fs.readdirSync(IMG_DIR).map(n => { const f = path.join(IMG_DIR, n); return { f, t: fs.statSync(f).mtimeMs }; }).sort((a, b) => a.t - b.t);
    for (const x of files.slice(0, Math.max(0, files.length - IMG_MAX * 0.8))) fs.rmSync(x.f, { force: true });
    imgCount = Math.min(files.length, IMG_MAX * 0.8);
  } catch { imgCount = 0; }
}
async function fetchImg(u) {
  const tries = [u];
  const m = /^https:\/\/i\d?\.ytimg\.com\/vi\/([\w-]{11})\/(\w+)\.jpg$/.exec(u);
  if (m) tries.unshift(`https://i.ytimg.com/vi_webp/${m[1]}/${m[2]}.webp`);   // about a third smaller
  for (const t of tries) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
    try {
      const r = await fetch(t, { headers: { 'user-agent': UA }, signal: ac.signal });
      const type = r.headers.get('content-type') || '';
      if (r.ok && /^image\//.test(type)) { const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 200) return { type, buf }; }
    } catch {} finally { clearTimeout(tm); }
  }
  throw new Error('no image');
}
async function serveImg(req, res, u) {
  let host = ''; try { const x = new URL(u); if (x.protocol === 'https:') host = x.hostname; } catch {}
  if (!host || !IMG_HOST.test(host)) { res.writeHead(400, { 'content-type': 'text/plain' }); res.end('Not a YouTube image'); return; }
  const key = crypto.createHash('sha1').update(u).digest('hex'), file = path.join(IMG_DIR, key);
  const out = (type, buf) => { res.writeHead(200, { 'content-type': type, 'content-length': buf.length, 'cache-control': 'private, max-age=604800, immutable' }); res.end(buf); };
  try { const buf = fs.readFileSync(file); const n = buf.indexOf(10); out(buf.subarray(0, n).toString(), buf.subarray(n + 1)); return; } catch {}
  let p = imgBusy.get(key);
  if (!p) {
    p = fetchImg(u).then(r => {
      try {
        fs.mkdirSync(IMG_DIR, { recursive: true }); fs.writeFileSync(file, Buffer.concat([Buffer.from(r.type + '\n'), r.buf]));
        if (imgCount < 0) imgPrune(); else if (++imgCount > IMG_MAX) imgPrune();
      } catch {}
      return r;
    }).finally(() => imgBusy.delete(key));
    imgBusy.set(key, p);
  }
  try { const r = await p; out(r.type, r.buf); }
  catch { res.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'max-age=300' }); res.end('Image not found'); }
}

/* ---------------- router ---------------- */
export async function ytApi(req, res, url) {
  const p = url.pathname;
  if (!p.startsWith('/yt/')) return false;
  const send = (code, obj, maxAge = 0) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': maxAge ? `private, max-age=${maxAge}` : 'no-store' }); res.end(JSON.stringify(obj)); };
  const why = permGate(req, 'youtube', 'Kushtube');
  if (why) { send(401, { error: why }); return true; }
  lastUse = Date.now();
  try {
    if (p === '/yt/stream') { await stream(req, res, url.searchParams.get('t') || '', url.searchParams.get('dl') || ''); return true; }
    if (p === '/yt/img') { await serveImg(req, res, url.searchParams.get('u') || ''); return true; }
    const q = k => url.searchParams.get(k) || '', page = Math.max(1, Math.min(20, +q('page') || 1));
    const region = /^[A-Z]{2}$/.test(q('region')) ? q('region') : 'US';
    let m;
    if (p === '/yt/api/status') return send(200, { ytdlp: ytdlpOk(), helper: !!(W && !W.dead && W.ready), invidious: goodInv, piped: goodPiped, last: lastSource, lastErr }), true;
    if (p === '/yt/api/home') {
      let items = await home(region);
      if (q('clean') === '1') {
        if (q('mix') === '1') { let pop = []; try { pop = await popularFeed(); } catch {} items = mixLists(pop, await discoverPool(region), 2, 1); }
        else { items = noRot(items); if (items.length < 10) items = await discoverPool(region); }
      } prefetch(items.slice(0, 4).map(v => v.id)); return send(200, { items }), true; }
    if (p === '/yt/api/search') { const s = q('q').slice(0, 200).trim(); if (!s) return send(400, { error: 'Type something to search for.' }), true; return send(200, { items: await search(s, page, q('type') === 'channel' ? 'channel' : 'video') }), true; }
    if (p === '/yt/api/shorts') {
      const clean = q('clean') === '1', qq = q('q').slice(0, 100);
      const items = clean && !qq ? await cached('shpop:' + page, 15 * 60e3, () => shortsForYou({ chans: SHORTS_POP, seen: [], page, clean: true }), 6 * 3600e3) : (clean ? noRot(await shorts(page, qq)) : await shorts(page, qq)); prefetch(items.slice(0, 2).map(v => v.id)); return send(200, { items }), true; }
    if (p === '/yt/api/prefetch') { prefetch(q('ids').split(',').filter(x => VID.test(x)).slice(0, 8)); return send(200, { ok: true }), true; }
    if ((m = /^\/yt\/api\/video\/([\w-]{11})$/.exec(p))) return send(200, await video(m[1])), true;
    if ((m = /^\/yt\/api\/related\/([\w-]{11})$/.exec(p))) return send(200, await related(m[1], q('title').slice(0, 200)), 1800), true;
    if ((m = /^\/yt\/api\/sponsor\/([\w-]{11})$/.exec(p))) return send(200, { segments: await sponsor(m[1]) }, 3600), true;
    if ((m = /^\/yt\/api\/channel\/(UC[\w-]{22})$/.exec(p))) return send(200, await channel(m[1], q('tab') === 'shorts' ? 'shorts' : 'videos')), true;
    if (p === '/yt/api/shortsfy') {
      const ids = (k, re, n) => q(k).split(',').filter(x => re.test(x)).slice(0, n);
      const clean = q('clean') === '1';
      // your creators (pins + the channels you watch) first, then the popular Shorts lineup
      const chans = [...new Set([...ids('chans', CHAN, 40), ...(clean ? SHORTS_POP : [])])].slice(0, 56), seen = ids('seen', VID, 150);
      const key = 'sfy:' + (clean ? 'c:' : '') + page + ':' + crypto.createHash('sha1').update(chans.join() + '|' + seen.join()).digest('hex');
      const items = await cached(key, 15 * 60e3, () => shortsForYou({ chans, seen, page, clean }), 6 * 3600e3);
      prefetch(items.slice(0, 2).map(v => v.id)); return send(200, { items }), true;
    }
    if (p === '/yt/api/foryou') {
      const ids = (k, re, n) => q(k).split(',').filter(x => re.test(x)).slice(0, n);
      const args = { subs: ids('subs', CHAN, 80), aff: ids('aff', CHAN, 30), seeds: ids('seeds', VID, 10), seen: ids('seen', VID, 120), region };
      const key = 'fy:' + crypto.createHash('sha1').update(JSON.stringify(args)).digest('hex');
      const fy = await cached(key, 10 * 60e3, () => forYou(args), 6 * 3600e3);
      if (q('clean') !== '1') return send(200, fy), true;
      let pop = []; try { pop = (await popularFeed()).filter(v => !args.seen.includes(v.id)); } catch {}
      return send(200, { ...fy, items: mixLists(noRot(fy.items), pop, 2, 1) }), true;
    }
    if (p === '/yt/api/anime') { lastAnime = Date.now(); const src = [...new Set([...(q('def') === '0' ? [] : ANIME_SRC), ...q('src').split(',').filter(x => CHAN.test(x))])].slice(0, 30); return send(200, await animeHome(src)), true; }
    if (p === '/yt/api/anime/playlist') { const pid = q('id'); if (!/^[\w-]{10,64}$/.test(pid)) return send(400, { error: 'Bad playlist' }), true; return send(200, await animePlaylist(pid)), true; }
    if (p === '/yt/api/anime/series') { const name = q('name').slice(0, 100).trim(), ch = CHAN.test(q('ch')) ? q('ch') : ''; if (!name) return send(400, { error: 'Which series?' }), true; return send(200, await animeSeries(name, ch)), true; }
    if (p === '/yt/api/anime/discover') { const have = [...ANIME_SRC, ...q('have').split(',').filter(x => CHAN.test(x))]; return send(200, { channels: await animeDiscover(have, Math.max(0, +q('round') || 0)) }), true; }
    if (p === '/yt/api/feed') { const ids = q('ids').split(',').filter(x => CHAN.test(x)).slice(0, 60); return send(200, { items: await feed(ids) }), true; }
    send(404, { error: 'Unknown Kushtube request' }); return true;
  } catch (e) {
    send(502, { error: `YouTube isn’t answering right now (${e.message}). Try again in a minute${ytdlpOk() ? '' : ', or install yt-dlp in Termux: pkg install yt-dlp'}.` });
    return true;
  }
}
export const _test = { invCard, pipedCard, dlCard, fromYtdlp, tokens, cached };

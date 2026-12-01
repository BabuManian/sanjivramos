// Deep Cut (~/games/sj-deepcut): one shared daily dive for everyone on this server, and real players' answers.
//   GET  /deepcut/api/day?date=YYYY-MM-DD   → { round, players, counts:[{answer:n}], scores:[...] }  (writes the round with AI on first ask)
//   POST /deepcut/api/score {date, score, picks:[{a, guess, pts}]} → { players, percentile, counts }  (first play per person counts)
//   GET  /deepcut/api/archive               → [{ date, title, players }]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { claudeText } from './claude.js';
import { userFromReq } from './social.js';
import { anyProviderText } from './ai.js';

let DIR = '';
const making = new Map(), failedAt = new Map();
export function initDeepcut(DATA) { DIR = path.join(DATA, '.deepcut'); fs.mkdirSync(DIR, { recursive: true }); }
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && Math.abs(Date.parse(d + 'T12:00:00Z') - Date.now()) < 2.2 * 864e5;
const file = d => path.join(DIR, d + '.json');
const load = d => { try { return JSON.parse(fs.readFileSync(file(d), 'utf8')); } catch { return null; } };
const store = (d, o) => { fs.writeFileSync(file(d) + '.tmp', JSON.stringify(o)); fs.renameSync(file(d) + '.tmp', file(d)); };

export const SYSTEM = 'You write dives for "Deep Cut", a trivia game: players get one try per prompt and score more for correct answers few people would think of. Reply with JSON only, no prose.';
export function divePrompt(theme, n = 7) {
  return `Write ${n} prompts${theme ? ` about: ${theme}` : ' on varied topics (geography, science, words, film, music, sport, food, history, nature) — each a different topic'}.
Each prompt is "Name a …" with MANY valid answers (at least 20, ideally 30–60). List EVERY valid answer you can — be exhaustive, players are rewarded for obscure ones.
For each answer give "p": how many people out of 100 would say it (obvious ones 20–40, obscure 0.1–1). Add "alt" for other spellings, short forms and nicknames.
Also pick:
- "pearl": the most satisfying rare answer — obscure, but one that at least a few players will land on (not the single rarest).
- "clever": the go-to "obscure" pick that isn't actually obscure (lots of people think they're clever saying it), or "" if none.
Only facts you are sure of. No prompts with unbounded answers.
JSON: {"title":"short title","cats":[{"q":"Name a …","pearl":"…","clever":"…","answers":[{"a":"France","p":35,"alt":["french republic"]}]}]}`;
}
export function cleanRound(o, min = 3) {
  const s = String(o || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); let r; try { r = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!r || !Array.isArray(r.cats)) return null;
  const cats = r.cats.filter(c => c && typeof c.q === 'string' && Array.isArray(c.answers)).slice(0, 10).map(c => ({
    q: c.q.slice(0, 160), pearl: String(c.pearl || '').slice(0, 60), clever: String(c.clever || '').slice(0, 60),
    answers: c.answers.filter(x => x && x.a).slice(0, 150).map(x => ({ a: String(x.a).slice(0, 60), p: Math.max(0, Math.min(100, +x.p || 0)), alt: (Array.isArray(x.alt) ? x.alt : []).map(String).slice(0, 8) })).sort((x, y) => y.p - x.p),
  })).filter(c => c.answers.length >= 5);
  return cats.length >= min ? { title: String(r.title || 'Daily dive').slice(0, 60), cats } : null;
}
async function makeRound(date) {
  let round = null, source = '';
  try { round = cleanRound(await claudeText(divePrompt(''), { system: SYSTEM, model: 'sonnet', timeout: 240000 }), 5); source = 'Claude'; } catch (e) { console.warn('[deepcut] claude:', e.message); }
  if (!round) { try { const r = await anyProviderText(divePrompt(''), SYSTEM); if (r) { round = cleanRound(r.text, 5); source = r.name; } } catch (e) { console.warn('[deepcut] provider:', e.message); } }
  if (!round) throw new Error('No AI could write today’s dive');
  round.title = 'Daily dive'; round.source = source; round.date = date;
  return round;
}
function summary(day) {
  const plays = Object.values(day.plays || {});
  const counts = day.round.cats.map((_, i) => { const c = {}; for (const p of plays) { const k = p.picks[i] && p.picks[i].a; if (k) c[k] = (c[k] || 0) + 1; } return c; });
  return { players: plays.length, counts, scores: plays.map(p => p.score).sort((a, b) => a - b) };
}
const who = req => { const u = userFromReq(req); if (u) return 'u' + u.id; const ip = req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress; return 'g' + crypto.createHash('sha256').update(ip + '|' + (req.headers['user-agent'] || '')).digest('hex').slice(0, 16); };
const send = (res, code, o) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, bad) => { let s = ''; req.on('data', c => { s += c; if (s.length > 50000) { bad(new Error('Too big')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { bad(new Error('Bad JSON')); } }); });

export async function deepcutApi(req, res, url) {
  const p = url.pathname;
  if (p === '/deepcut/api/day' && req.method === 'GET') {
    const date = url.searchParams.get('date'); if (!okDate(date)) return send(res, 400, { error: 'Bad date' });
    let day = load(date);
    if (!day) {
      if (url.searchParams.get('make') === '0') return send(res, 404, { error: 'No dive for that day' });
      if (Date.now() - (failedAt.get(date) || 0) < 60000) return send(res, 503, { error: 'The AI couldn’t write today’s dive — try again in a minute.' });
      if (!making.has(date)) making.set(date, makeRound(date).then(round => { const d = load(date) || { round, plays: {} }; store(date, d); return d; }).finally(() => making.delete(date)));
      try { day = await making.get(date); } catch (e) { failedAt.set(date, Date.now()); return send(res, 503, { error: e.message }); }
    }
    const me = day.plays[who(req)];
    return send(res, 200, { round: day.round, ...summary(day), mine: me || null });
  }
  if (p === '/deepcut/api/score' && req.method === 'POST') {
    let b; try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
    if (!okDate(b.date)) return send(res, 400, { error: 'Bad date' });
    const day = load(b.date); if (!day) return send(res, 404, { error: 'No dive for that day' });
    const id = who(req);
    if (!day.plays[id]) {
      const picks = (Array.isArray(b.picks) ? b.picks : []).slice(0, day.round.cats.length).map(x => ({ a: x && x.a ? String(x.a).slice(0, 60) : null, guess: String((x && x.guess) || '').slice(0, 60), pts: Math.max(0, Math.min(100, +(x && x.pts) || 0)) }));
      day.plays[id] = { score: picks.reduce((s, x) => s + x.pts, 0), picks, at: Date.now() };
      store(b.date, day);
    }
    const s = summary(day), mine = day.plays[id].score;
    const below = s.scores.filter(x => x < mine).length;
    return send(res, 200, { ...s, percentile: s.players > 1 ? Math.round(below / (s.players - 1) * 100) : 100, mine: day.plays[id] });
  }
  if (p === '/deepcut/api/archive' && req.method === 'GET') {
    const list = fs.readdirSync(DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().slice(0, 120).map(f => { const d = load(f.slice(0, 10)); return d ? { date: f.slice(0, 10), title: d.round.title, players: Object.keys(d.plays).length, source: d.round.source } : null; }).filter(Boolean);
    return send(res, 200, { days: list });
  }
  send(res, 404, { error: 'Not found' });
}

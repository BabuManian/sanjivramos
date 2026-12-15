// Deep Cut (~/games/sj-deepcut): one shared daily dive for everyone on this server, and real players' answers.
//   GET  /deepcut/api/day?date=YYYY-MM-DD   → { round, players, counts:[{answer:n}], scores:[...] }  (writes the round with AI on first ask)
//   POST /deepcut/api/score {date, score, picks:[{a, guess, pts}]} → { players, percentile, counts }  (first play per person counts)
//   GET  /deepcut/api/archive               → [{ date, title, players }]
//   POST /deepcut/api/judge {date, i, guess} → { valid, same, canonical, p, why, by }  (fast model first, then Claude;
//        answers it accepts are added to that day's list so everyone after gets them)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { claudeText } from './claude.js';
import { userFromReq, socialDb } from './social.js';
import { anyProviderText } from './ai.js';
import { geminiAny } from './gemini.js';
import { nemotronKey, nemotronText } from './nvidia.js';

let DIR = '';
const making = new Map(), failedAt = new Map();
export function initDeepcut(DATA) { DIR = path.join(DATA, '.deepcut'); fs.mkdirSync(DIR, { recursive: true }); }
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && Math.abs(Date.parse(d + 'T12:00:00Z') - Date.now()) < 2.2 * 864e5;
const file = d => path.join(DIR, d + '.json');
const load = d => { try { return JSON.parse(fs.readFileSync(file(d), 'utf8')); } catch { return null; } };
const store = (d, o) => { fs.writeFileSync(file(d) + '.tmp', JSON.stringify(o)); fs.renameSync(file(d) + '.tmp', file(d)); };

export const SYSTEM = 'You write dives for "Deep Cut", a trivia game: players get one try per prompt and score more for correct answers few people would think of. Reply with JSON only, no prose.';
const DAILY_LANES = [
  'odd corners of geography and place names', 'animals with surprising traits and habitats',
  'food origins, ingredients, and regional dishes', 'science you can picture in everyday life',
  'music across eras, instruments, and performance', 'fictional worlds, characters, and memorable objects',
  'inventions, discoveries, and people behind them', 'sports equipment, rules, and unusual records',
  'language, word origins, and writing systems', 'the natural world: plants, weather, oceans, and space',
  'design, architecture, art movements, and makers', 'customs, celebrations, and everyday objects around the world',
  'mythology and folklore from a range of cultures', 'transport, exploration, and engineering',
  'film and television details beyond the most famous leads', 'history through specific artifacts, places, and events'
];
function dateLanes(date) {
  let h = 2166136261;
  for (const c of String(date || new Date().toISOString().slice(0, 10))) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const a = DAILY_LANES.slice();
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507); const j = (h >>> 0) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, 7);
}
export function divePrompt(theme, n = 7, date = '') {
  const lanes = !theme && date ? dateLanes(date) : [];
  const brief = theme ? `about “${theme}”` : lanes.length ? `across these daily topic lanes: ${lanes.join('; ')}` : 'across varied subjects';
  return `Create ${n} lively, playable Deep Cut prompts ${brief}. ${date ? `This is the shared dive for ${date}; make this day feel distinct from a generic trivia worksheet.` : ''}
Make each prompt concrete, surprising, and easy to understand at a glance. Use a mix of angles (specific places, unusual examples, culture, nature, objects, and clever categories), not the same “Name a country/planet/element” template repeatedly. Each prompt must have a clear, finite set of at least 12 genuinely valid answers; avoid vague opinion questions, obscure wording, duplicates, and categories where answers are impossible to verify. Cover different lanes and do not repeat an answer set.
For every prompt, list as many real valid answers as you can (ideally 25+). Give each answer “p”: your estimate of how many people out of 100 would think of it (popular answers higher, plausible surprises lower), plus “alt” spellings, short forms, and nicknames. Keep probabilities believable and never invent facts.
Choose “pearl”: a delightful, valid answer that feels like a discovery but is still guessable. Choose “clever”: a supposedly obscure answer many players will actually think of, or an empty string.
Return JSON only: {"title":"short title","cats":[{"q":"A specific, fun prompt?","pearl":"…","clever":"…","answers":[{"a":"…","p":12,"alt":[]}]}]}`;
}
export function cleanRound(o, min = 3, max = 10) {
  const s = String(o || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); let r; try { r = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!r || !Array.isArray(r.cats)) return null;
  const cats = r.cats.filter(c => c && typeof c.q === 'string' && Array.isArray(c.answers)).slice(0, max).map(c => ({
    q: c.q.slice(0, 160), pearl: String(c.pearl || '').slice(0, 60), clever: String(c.clever || '').slice(0, 60),
    answers: c.answers.filter(x => x && x.a).slice(0, 150).map(x => ({ a: String(x.a).slice(0, 60), p: Math.max(0, Math.min(100, +x.p || 0)), alt: (Array.isArray(x.alt) ? x.alt : []).map(String).slice(0, 8) })).sort((x, y) => y.p - x.p),
  })).filter(c => c.answers.length >= 5);
  return cats.length >= min ? { title: String(r.title || 'Daily dive').slice(0, 60), cats } : null;
}
export const MORE_SYS = 'You complete answer lists for a trivia game. Reply with JSON only.';
export function morePrompt(cats) {
  return `For each trivia prompt below, list EVERY other correct answer that is missing from its known answers — be exhaustive (real, verifiable answers only; no duplicates of known ones under another spelling). For each give "p" (people out of 100 who'd say it) and "alt" spellings/nicknames.
${cats.map((c, i) => `${i}. ${c.q}\nKnown: ${c.answers.map(x => x.a).join(', ')}`).join('\n\n')}
JSON: {"cats":[{"i":0,"more":[{"a":"…","p":0.5,"alt":[]}]}]}`;
}
const normA = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function mergeMore(round, text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return 0; }
  let n = 0;
  for (const c of (j && Array.isArray(j.cats) ? j.cats : [])) {
    const cat = round.cats[+c.i]; if (!cat || !Array.isArray(c.more)) continue;
    const have = new Set(cat.answers.flatMap(x => [x.a, ...(x.alt || [])]).map(normA));
    for (const x of c.more.slice(0, 120)) { if (!x || !x.a || have.has(normA(x.a))) continue; have.add(normA(x.a)); cat.answers.push({ a: String(x.a).slice(0, 60), p: Math.max(0, Math.min(100, +x.p || 0.3)), alt: (Array.isArray(x.alt) ? x.alt : []).map(String).slice(0, 8) }); n++; }
    cat.answers.sort((x, y) => y.p - x.p);
  }
  return n;
}
async function makeRound(date) {
  let round = null, source = '';
  // Gemini → Nemotron → API keys first; Claude (the best writer, but it runs out quickest) only if they all fail
  try { const r = await anyProviderText(divePrompt('', 7, date), SYSTEM); if (r) { round = cleanRound(r.text, 5, 7); source = r.name; } } catch (e) { console.warn('[deepcut] provider:', e.message); }
  if (!round) { try { round = cleanRound(await claudeText(divePrompt('', 7, date), { system: SYSTEM, model: 'sonnet', timeout: 240000 }), 5, 7); source = 'Claude'; } catch (e) { console.warn('[deepcut] claude:', e.message); } }
  if (!round) throw new Error('No AI could write today’s dive');
  // second pass: fill in answers the first list left out
  // second pass by Nemotron and Gemini at once (two different models remember different answers); Claude only if both fail
  const [nm, ge] = await Promise.allSettled([
    nemotronKey() ? nemotronText([{ role: 'user', text: morePrompt(round.cats) }], { system: MORE_SYS, model: 'nvidia/nemotron-3-ultra-550b-a55b', timeout: 240000 }) : Promise.reject(new Error('no NVIDIA key')),
    geminiAny(morePrompt(round.cats), MORE_SYS, { json: true, timeout: 150000 }).then(r => r ? r.text : Promise.reject(new Error('no Gemini key'))),
  ]);
  const passes = [['Nemotron', nm], ['Gemini', ge]];
  if (nm.status !== 'fulfilled' && ge.status !== 'fulfilled') passes.push(['Claude', await claudeText(morePrompt(round.cats), { system: MORE_SYS, model: 'sonnet', timeout: 240000 }).then(value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason }))]);
  const helpers = [];
  for (const [who, r] of passes) {
    if (r.status !== 'fulfilled') { console.warn(`[deepcut] ${who} second pass:`, r.reason?.message); continue; }
    const n = mergeMore(round, r.value); console.log(`[deepcut] ${date}: +${n} answers from ${who}`); if (n && who !== source) helpers.push(who);
  }
  round.title = 'Daily dive'; round.source = source + (helpers.length ? ' + ' + helpers.join(' + ') : ''); round.date = date;
  return round;
}
export const JUDGE_SYS = 'You are a strict but fair trivia judge. Never accept wrong or made-up answers. JSON only.';
export function judgePrompt(cat, guess) {
  return `Prompt: "${cat.q}"\nPlayer's answer: "${guess}"\nKnown answers: ${cat.answers.map(x => x.a).join(', ')}\nIs the player's answer a correct, real answer to the prompt (allow small typos)? If it's the same thing as a known answer, say which. Reply JSON only: {"valid":true|false,"same":"known answer or empty","canonical":"proper spelling","p":people out of 100 who'd say it,"why":"one short sentence"}`;
}
const parseV = t => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { const j = JSON.parse(s.slice(a, b + 1)); return j && typeof j.valid === 'boolean' ? j : null; } catch { return null; } };
/** Gemini Flash-Lite first, then Nemotron Lightning, then a fast API model; if all fail, Claude Haiku (last: it runs out quickest) */
async function judgeText(cat, guess) {
  let v = null, by = '';
  try { const r = await anyProviderText(judgePrompt(cat, guess), JUDGE_SYS, { fast: true, max_tokens: 1000, timeout: 15000 }); if (r) { v = parseV(r.text); by = r.model; } } catch (e) { console.warn('[deepcut] fast judge:', e.message); }
  if (!v) { try { v = parseV(await claudeText(judgePrompt(cat, guess), { system: JUDGE_SYS, model: 'haiku', timeout: 60000 })); by = 'Claude'; } catch (e) { console.warn('[deepcut] claude judge:', e.message); } }
  if (!v) return null;
  return { valid: !!v.valid, same: String(v.same || '').slice(0, 60), canonical: String(v.canonical || guess).slice(0, 60), p: Math.max(0, Math.min(100, +v.p || 0.3)), why: String(v.why || '').slice(0, 200), by };
}
const JR = new Map(); const rateJ = id => { const now = Date.now(), a = (JR.get(id) || []).filter(t => now - t < 60000); a.push(now); JR.set(id, a); return a.length > 20; };
function summary(day) {
  const plays = Object.values(day.plays || {});
  const counts = day.round.cats.map((_, i) => { const c = {}; for (const p of plays) { const k = p.picks[i] && p.picks[i].a; if (k) c[k] = (c[k] || 0) + 1; } return c; });
  return { players: plays.length, counts, scores: plays.map(p => p.score).sort((a, b) => a - b) };
}
const who = req => { const u = userFromReq(req); if (u) return 'u' + u.id; const ip = req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress; return 'g' + crypto.createHash('sha256').update(ip + '|' + (req.headers['user-agent'] || '')).digest('hex').slice(0, 16); };
const send = (res, code, o) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, bad) => { let s = ''; req.on('data', c => { s += c; if (s.length > 50000) { bad(new Error('Too big')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { bad(new Error('Bad JSON')); } }); });

/* Cheats the owner gives to people (SanjivramOS Settings → Account → Deep Cut cheats). Kept in .deepcut/cheats.json
   as { "<user id>": ["peek", "time", "x2"] }.
   GET  /deepcut/api/cheats             → { cheats: [...] } for whoever is signed in to Messages
   GET  /deepcut/api/cheats/all         → { users: [{ id, username, display, cheats }] }   (owner only)
   POST /deepcut/api/cheats/set {id, cheats} → { ok }                                       (owner only) */
export const CHEAT_KINDS = ['peek', 'time', 'x2'];
const cheatFile = () => path.join(DIR, 'cheats.json');
const loadCheats = () => { try { return JSON.parse(fs.readFileSync(cheatFile(), 'utf8')) || {}; } catch { return {}; } };
async function cheatApi(req, res, p) {
  const me = userFromReq(req);
  if (p === '/deepcut/api/cheats') return send(res, 200, { cheats: me ? (loadCheats()[me.id] || []) : [] });
  if (!me || me.role !== 'owner') return send(res, 403, { error: 'Only the owner can give cheats' });
  if (p === '/deepcut/api/cheats/all' && req.method === 'GET') {
    const all = loadCheats(), db = socialDb();
    const users = db ? db.prepare("SELECT id, username, display FROM users WHERE IFNULL(role,'')!='bot' AND IFNULL(banned,0)=0 ORDER BY display COLLATE NOCASE").all().map(u => ({ id: u.id, username: u.username, display: u.display, cheats: all[u.id] || [] })) : [];
    return send(res, 200, { users, kinds: CHEAT_KINDS });
  }
  if (p === '/deepcut/api/cheats/set' && req.method === 'POST') {
    try { if (new URL(req.headers.origin).host !== req.headers.host) throw 0; } catch { return send(res, 403, { error: 'Cross-site request refused' }); }
    let b; try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
    const id = +b.id, list = [...new Set((Array.isArray(b.cheats) ? b.cheats : []).filter(k => CHEAT_KINDS.includes(k)))];
    if (!id) return send(res, 400, { error: 'Bad user' });
    const all = loadCheats(); if (list.length) all[id] = list; else delete all[id];
    fs.writeFileSync(cheatFile() + '.tmp', JSON.stringify(all)); fs.renameSync(cheatFile() + '.tmp', cheatFile());
    return send(res, 200, { ok: true, cheats: list });
  }
  return send(res, 404, { error: 'Not found' });
}
export async function deepcutApi(req, res, url) {
  const p = url.pathname;
  if (p === '/deepcut/api/cheats' || p.startsWith('/deepcut/api/cheats/')) return cheatApi(req, res, p);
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
  if (p === '/deepcut/api/judge' && req.method === 'POST') {
    let b; try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
    if (!okDate(b.date)) return send(res, 400, { error: 'Bad date' });
    const day = load(b.date), cat = day && day.round.cats[+b.i]; if (!cat) return send(res, 404, { error: 'No such prompt' });
    const guess = String(b.guess || '').trim().slice(0, 60), key = normA(guess); if (!key) return send(res, 400, { error: 'Empty answer' });
    day.judged = day.judged || {}; const memo = (day.judged[b.i] = day.judged[b.i] || {});
    if (memo[key]) return send(res, 200, { ...memo[key], cached: true });
    if (rateJ(who(req))) return send(res, 429, { error: 'Slow down a little' });
    let v;
    try { v = await judgeText(cat, guess); } catch (e) { return send(res, 503, { error: e.message }); }
    if (!v) return send(res, 503, { error: 'The judge didn’t answer' });
    const fresh = load(b.date), fc = fresh.round.cats[+b.i]; fresh.judged = fresh.judged || {}; (fresh.judged[b.i] = fresh.judged[b.i] || {})[key] = v;
    if (v.valid) {
      const same = v.same && fc.answers.find(x => normA(x.a) === normA(v.same));
      if (same) { if (!same.alt.map(normA).includes(key)) same.alt.push(guess); }
      else if (!fc.answers.some(x => normA(x.a) === normA(v.canonical || guess))) { fc.answers.push({ a: String(v.canonical || guess).slice(0, 60), p: v.p, alt: [guess], judged: true }); fc.answers.sort((x, y) => y.p - x.p); }
    }
    store(b.date, fresh);
    return send(res, 200, v);
  }
  if (p === '/deepcut/api/archive' && req.method === 'GET') {
    const list = fs.readdirSync(DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().slice(0, 120).map(f => { const d = load(f.slice(0, 10)); return d ? { date: f.slice(0, 10), title: d.round.title, players: Object.keys(d.plays).length, source: d.round.source } : null; }).filter(Boolean);
    return send(res, 200, { days: list });
  }
  send(res, 404, { error: 'Not found' });
}

/* Big Word — answer judge. The host's game sends the answers it doesn't already know (the built-in answer bank
   is checked in the browser); Claude (Haiku) and Codex judge them in parallel and both verdicts are returned.
   Verdicts are cached in <DATA>/.bigword/judged.json, so the same answer to the same question is instant next time.
   POST /bigword/api/judge { items: [{ q, a }] } → { results: [{ valid, claude, codex, why }] } */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { claudeText } from './claude.js';
import { codexText } from './codex.js';
import { userFromReq } from './social.js';
import { anyProviderText } from './ai.js';

let FILE = '', cache = {}, saveT = null;
export function initBigword(DATA) {
  const dir = path.join(DATA, '.bigword'); fs.mkdirSync(dir, { recursive: true });
  FILE = path.join(dir, 'judged.json');
  try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { cache = {}; }
}
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(cache)); fs.renameSync(FILE + '.tmp', FILE); } catch {} }, 1000); };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 '\-]/g, '').replace(/\s+/g, ' ').trim();
const key = (q, a) => norm(q) + '|' + norm(a);

const SYS = 'You judge answers in a fast party word game. JSON only, no prose.';
const prompt = items => `Each item is a question and one player's answer. Mark an answer valid if it is a real thing that genuinely fits the question (allow small typos, plurals, British/American spelling and well-known names). Mark it invalid if it is made up, gibberish, does not fit, or just repeats words from the question.
Items:
${items.map((x, i) => `${i + 1}. Question: "${x.q}" — Answer: "${x.a}"`).join('\n')}
Reply with JSON only: {"valid":[${items.map(() => 'true|false').join(',')}],"why":["very short reason", ...]}`;
const parse = (t, n) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { const j = JSON.parse(s.slice(a, b + 1)); if (Array.isArray(j.valid) && j.valid.length === n) return { valid: j.valid.map(v => v === true || v === 'true'), why: Array.isArray(j.why) ? j.why.map(w => String(w || '').slice(0, 80)) : [] }; } catch {} return null; };
const withT = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

async function judge(items) {
  const ac = new AbortController(), P = prompt(items), n = items.length;
  const cl = withT(claudeText(P, { system: SYS, model: 'haiku', timeout: 30000, signal: ac.signal }), 30000).then(t => parse(t, n)).catch(e => { console.warn('[bigword] claude:', e.message); return null; });
  const cx = withT(codexText(SYS + '\n\n' + P, { timeout: 30000, signal: ac.signal }), 30000).then(t => parse(t, n)).catch(e => { console.warn('[bigword] codex:', e.message); return null; });
  // wait for both, but once one has answered give the other at most 6 more seconds
  const first = await Promise.race([cl.then(r => r && 'cl'), cx.then(r => r && 'cx'), Promise.all([cl, cx]).then(() => 'both')]);
  let [a, b] = await (first === 'both' ? Promise.all([cl, cx]) : Promise.all([withT(cl, 6000).catch(() => null), withT(cx, 6000).catch(() => null)]));
  ac.abort();
  if (!a && !b) {   // neither CLI worked: any configured API provider
    try { const r = await anyProviderText(P, SYS, { fast: true, max_tokens: 800, timeout: 15000 }); a = r && parse(r.text, n); } catch {}
    if (!a) throw new Error('Claude and Codex could not judge right now');
  }
  return items.map((_, i) => {
    const c = a ? a.valid[i] : null, x = b ? b.valid[i] : null;
    const valid = c == null ? x : x == null ? c : (c || x);   // they disagree → benefit of the doubt
    return { valid: !!valid, claude: c, codex: x, why: (a && a.why[i]) || (b && b.why[i]) || '' };
  });
}

const RL = new Map();
const send = (res, code, o) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, bad) => { let s = ''; req.on('data', c => { s += c; if (s.length > 20000) { bad(new Error('Too big')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { bad(new Error('Bad JSON')); } }); });

export async function bigwordApi(req, res, url) {
  if (url.pathname !== '/bigword/api/judge' || req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  const u = userFromReq(req), ip = req.socket.remoteAddress || '';
  const who = u ? 'u' + u.id : 'g' + crypto.createHash('sha1').update(ip).digest('hex').slice(0, 12);
  const now = Date.now(), hits = (RL.get(who) || []).filter(t => now - t < 60000); hits.push(now); RL.set(who, hits);
  if (hits.length > 30) return send(res, 429, { error: 'Too many checks — wait a minute' });
  let b; try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12).map(x => ({ q: String(x.q || '').slice(0, 120), a: String(x.a || '').slice(0, 40) })).filter(x => x.q && x.a);
  if (!items.length) return send(res, 200, { results: [] });
  const out = items.map(x => cache[key(x.q, x.a)] || null), todo = items.filter((_, i) => !out[i]);
  if (todo.length) {
    let got; try { got = await judge(todo); } catch (e) { return send(res, 503, { error: e.message }); }
    let k = 0;
    items.forEach((x, i) => { if (!out[i]) { out[i] = got[k++]; cache[key(x.q, x.a)] = out[i]; } });
    save();
  }
  send(res, 200, { results: out.map(r => ({ ...r, cached: undefined })) });
}

// Gemini (Google AI Studio API key): the "Antigravity" Messages bot, the hold-Alt Gemini assistant, Deep Cut and
// anyProviderText (ai.js). Key: env GEMINI_API_KEY or <DATA>/.social/gemini-key.
//   GET  /gemini/api/status                        → { ready, model }
//   POST /gemini/api/text {prompt, system, fast, json, big}  → { text, model }      (one-shot, e.g. Deep Cut)
//   GET  /gemini/api/models                        → { models:[{id, name, desc}] }   (text models this key can use, cached 10 min)
//   POST /gemini/api/ask  {messages:[{role,text}], ctx, model?}       → SSE  data:{t} … data:{done,model} | data:{error}
import fs from 'node:fs';
import path from 'node:path';
import { permGate } from './social.js';

export const GEMINI_MODEL = process.env.SJ_GEMINI_MODEL || 'gemini-flash-latest';
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Flash-Lite answers in ~0.5 s; the full Flash models are often overloaded (503) or slow, so quick jobs start on Lite.
const CHAINS = {
  quick: ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', GEMINI_MODEL],
  chat: ['gemini-flash-lite-latest', GEMINI_MODEL, 'gemini-3.1-flash-lite'],
  big: [GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite'],
};
const resting = new Map();   // model → time it may be tried again (after 503 / 429 / 404)
const isLite = m => /lite/.test(m);

let keyDir = '';
export function initGemini(DATA) { keyDir = path.join(DATA, '.social'); }
export function geminiKey(dir = keyDir) {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  try { return fs.readFileSync(path.join(dir, 'gemini-key'), 'utf8').trim(); } catch { return ''; }
}
export function saveGeminiKey(dir, key) { fs.writeFileSync(path.join(dir, 'gemini-key'), key + '\n', { mode: 0o600 }); }

function contentsOf(turns) {   // the API wants user/model to alternate, starting with user
  const contents = [];
  for (const t of turns) {
    const role = t.role === 'model' || t.role === 'assistant' ? 'model' : 'user';
    const text = String(t.text ?? t.content ?? '');
    if (contents.length && contents.at(-1).role === role) contents.at(-1).parts[0].text += '\n\n' + text;
    else if (contents.length || role === 'user') contents.push({ role, parts: [{ text }] });
  }
  return contents;
}
function bodyFor(model, system, turns, { json = false, max = 0 } = {}) {
  const gc = {};
  if (json) gc.responseMimeType = 'application/json';
  if (max) gc.maxOutputTokens = max;
  if (isLite(model)) gc.thinkingConfig = { thinkingLevel: 'minimal' };
  const b = { contents: contentsOf(turns) };
  if (system) b.systemInstruction = { parts: [{ text: system }] };
  if (Object.keys(gc).length) b.generationConfig = gc;
  return b;
}
const textOf = j => (j.candidates?.[0]?.content?.parts || []).map(p => p.thought ? '' : p.text || '').join('');
const chainOf = (kind, model) => {
  const list = model ? [model, ...CHAINS[kind].filter(m => m !== model)] : CHAINS[kind];
  const now = Date.now(), up = list.filter(m => m === model || (resting.get(m) || 0) < now);   // a model the user picked is always tried
  return up.length ? up : list;   // everything resting → try anyway
};
const rest = (model, status) => { if (status === 503 || status === 429 || status === 404) resting.set(model, Date.now() + (status === 404 ? 3600e3 : status === 429 ? 120e3 : 45e3)); };
const retryable = s => s === 503 || s === 429 || s === 500 || s === 404 || s === 0;

/** turns: [{role:'user'|'model', text}] → reply text.  kind: quick | chat | big (which models to try, in order) */
export async function geminiText(key, system, turns, { timeout = 60000, model = '', kind = 'chat', json = false, max = 0, info = null } = {}) {
  let last = null;
  const models = chainOf(kind, model), each = Math.max(8000, Math.round(timeout / Math.min(models.length, 2)));
  for (const m of models) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), m === models[0] ? Math.min(timeout, each * (isLite(m) ? 1 : 1.5)) : each);
    let status = 0;
    try {
      const r = await fetch(API + encodeURIComponent(m) + ':generateContent', {
        method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(bodyFor(m, system, turns, { json, max })),
      });
      status = r.status;
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error?.message || `Gemini error ${r.status}`), { status });
      const text = textOf(j).trim();
      if (!text) throw new Error(j.promptFeedback?.blockReason ? `blocked (${j.promptFeedback.blockReason})` : 'empty reply');
      if (info) info.model = j.modelVersion || m;
      return text;
    } catch (e) {
      last = e.name === 'AbortError' ? new Error('Gemini took too long') : e;
      rest(m, status);
      if (!(retryable(status) || e.name === 'AbortError')) throw last;
    } finally { clearTimeout(timer); }
  }
  throw last || new Error('Gemini is unavailable');
}

/** Streams the reply: onText(chunk) as it arrives. Falls back to the next model only before any text was sent. */
export async function geminiStream(key, system, turns, onText, { signal, kind = 'chat', model = '' } = {}) {
  let last = null;
  for (const m of chainOf(kind, model)) {
    let status = 0, sent = false;
    const ac = new AbortController(), stop = () => ac.abort(); signal?.addEventListener('abort', stop);
    const timer = setTimeout(stop, 45000);
    try {
      const r = await fetch(API + encodeURIComponent(m) + ':streamGenerateContent?alt=sse', {
        method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(bodyFor(m, system, turns)),
      });
      status = r.status;
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error((Array.isArray(j) ? j[0] : j)?.error?.message || `Gemini error ${r.status}`), { status }); }
      let buf = '', model = m;
      const dec = new TextDecoder();
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true }).replace(/\r/g, '');
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const ev = buf.slice(0, i); buf = buf.slice(i + 2);
          const line = ev.split('\n').find(l => l.startsWith('data:')); if (!line) continue;
          let j; try { j = JSON.parse(line.slice(5)); } catch { continue; }
          if (j.modelVersion) model = j.modelVersion;
          const t = textOf(j); if (t) { sent = true; onText(t); }
        }
      }
      if (!sent) throw new Error('empty reply');
      return model;
    } catch (e) {
      if (signal?.aborted) throw new Error('stopped');
      last = e.name === 'AbortError' ? new Error('Gemini took too long') : e;
      console.warn(`[gemini] ${m}: ${last.message.slice(0, 120)}${sent ? '' : ' — trying the next model'}`);
      rest(m, status);
      if (sent || !(retryable(status) || e.name === 'AbortError')) throw last;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
  }
  throw last || new Error('Gemini is unavailable');
}

/** For server code (ai.js anyProviderText, Deep Cut): null when there's no key. */
export async function geminiAny(prompt, system, { fast = false, json = false, timeout = 120000, max = 0 } = {}) {
  const key = geminiKey(); if (!key) return null;
  const info = {};
  const text = await geminiText(key, system, [{ role: 'user', text: prompt }], { kind: fast ? 'quick' : 'big', json, timeout, max, info });
  return { text, name: 'Gemini', model: info.model || 'gemini' };
}

let modelCache = null;
const okModel = m => typeof m === 'string' && /^[\w.-]{3,80}$/.test(m);
async function listModels(key) {
  if (modelCache && Date.now() - modelCache.t < 10 * 60e3) return modelCache.list;
  const r = await fetch(API.slice(0, -1) + '?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Gemini said ${r.status}`);
  const list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name, desc: (m.description || '').slice(0, 160) }))
    .filter(m => /^gemini|^gemma/.test(m.id) && !/tts|image|audio|live|embed|omni|robotics|computer-use|customtools|banana|transcribe/i.test(m.id))
    .sort((a, b) => (/latest/.test(b.id) - /latest/.test(a.id)) || b.id.localeCompare(a.id, undefined, { numeric: true }));
  modelCache = { t: Date.now(), list };
  return list;
}
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
function readBody(req, max = 1e6) {
  return new Promise((ok, bad) => { const parts = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { bad(new Error('Too big')); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString() || '{}')); } catch { bad(new Error('Bad JSON')); } }); req.on('error', bad); });
}
const sameSite = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return !req.headers.origin; } };
const NO_KEY = 'Gemini isn’t connected yet. The owner can paste a Gemini API key (from aistudio.google.com/apikey) into the Antigravity chat in Messages.';

export const ASK_SYSTEM = `You are Gemini, the built-in assistant of SanjivramOS (a desktop OS that runs in the browser), opened by holding the Alt key — like Siri. Be quick, warm and useful: usually 1–4 short sentences, plain text with at most light **bold** and short "- " lists; longer only when asked.
You can act on the computer by putting action tags on their own line at the very end of your reply (they are hidden from the user and run automatically):
[[open: App Name]] — open an app (e.g. Terminal, Files, Settings, Kush Music, Deep Cut, Messages, Calculator, Camera, Antigravity)
[[web: search words]] — search the web in the Web Browser (use for news, weather, prices, live facts you don't know)
[[url: https://…]] — open a website
[[timer: minutes]] — start a timer
[[antigravity: task]] — hand a coding / file-making / research job to the Antigravity agent (it has a cloud Linux sandbox)
[[setting: dark|light|dnd on|dnd off|lock|wallpaper]] — change the theme, Do Not Disturb, lock the screen, next wallpaper
Only add a tag when the user asks for that action (or a live fact you can't know). Never mention the tags. Say briefly what you're doing, e.g. "Opening Terminal."`;

export async function geminiApi(req, res, url) {
  const p = url.pathname;
  if (p === '/gemini/api/status' && req.method === 'GET') return send(res, 200, { ready: !!geminiKey(), model: GEMINI_MODEL });
  const why = permGate(req, 'ai', 'Gemini');
  if (why) return send(res, 403, { error: why });
  if (p === '/gemini/api/models' && req.method === 'GET') {
    const key = geminiKey(); if (!key) return send(res, 503, { error: NO_KEY });
    try { return send(res, 200, { models: await listModels(key) }); } catch (e) { return send(res, 502, { error: e.message }); }
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (!sameSite(req)) return send(res, 403, { error: 'Cross-site request refused' });
  const key = geminiKey(); if (!key) return send(res, 503, { error: NO_KEY });
  let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: e.message }); }

  if (p === '/gemini/api/text') {
    const prompt = String(b.prompt || '').slice(0, 200000); if (!prompt) return send(res, 400, { error: 'Empty prompt' });
    const info = {};
    try {
      const text = await geminiText(key, String(b.system || '').slice(0, 40000), [{ role: 'user', text: prompt }],
        { kind: b.fast ? 'quick' : b.big ? 'big' : 'chat', json: !!b.json, timeout: Math.min(+b.timeout || (b.fast ? 15000 : 120000), 180000), info });
      return send(res, 200, { text, model: info.model });
    } catch (e) { return send(res, 502, { error: e.message }); }
  }
  if (p === '/gemini/api/ask') {
    const turns = (Array.isArray(b.messages) ? b.messages : []).slice(-24).filter(m => m && typeof m.text === 'string').map(m => ({ role: m.role === 'model' ? 'model' : 'user', text: m.text.slice(0, 20000) }));
    if (!turns.some(t => t.role === 'user')) return send(res, 400, { error: 'Empty question' });
    const sys = ASK_SYSTEM + (b.ctx ? '\n\nRight now on this computer:\n' + String(b.ctx).slice(0, 4000) : '');
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const ac = new AbortController(); res.on('close', () => ac.abort());
    const ev = o => { try { res.write('data: ' + JSON.stringify(o) + '\n\n'); } catch {} };
    const want = okModel(b.model) ? b.model : '';
    try { const model = await geminiStream(key, sys, turns, t => ev({ t }), { signal: ac.signal, model: want }); ev({ done: true, model }); }
    catch (e) { ev({ error: e.message }); }
    return res.end();
  }
  send(res, 404, { error: 'Not found' });
}

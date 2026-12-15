// Nemotron (NVIDIA's open models through build.nvidia.com, OpenAI-style API): the Nemotron app and the Nemotron
// Messages bot. Key: env NVIDIA_API_KEY or <DATA>/.social/nvidia-key (owner sets it in the app; never in the code/repo).
//   GET  /nemotron/api/status                → { ready, models:[{id,name,desc,vision}] , owner }
//   POST /nemotron/api/key   {key}           → owner only: save / clear the key (checked with NVIDIA first)
//   POST /nemotron/api/chat  {messages:[{role,text,images?:[dataURL],files?:[{name,text}]}], model, think, system?}
//        → SSE  data:{r}(thinking) … data:{t}(answer) … data:{done,model} | data:{error}
import fs from 'node:fs';
import path from 'node:path';
import { permGate, socialSignedIn } from './social.js';

const API = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const NEMO_MODELS = [
  ['nvidia/nemotron-3.5-lightning-30b-a3b', 'Nemotron 3.5 Lightning', 'Fast everyday model', false],
  ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'Nemotron 3.5 Super VL', 'Strong, and sees pictures', true],
  ['nvidia/nemotron-3-ultra-550b-a55b', 'Nemotron 3 Ultra', 'Biggest and smartest (slower)', false],
  ['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'Nemotron 3 Nano Omni', 'Small reasoning model, sees pictures', true],
  ['nvidia/nemotron-3.5-bolt-e4b', 'Nemotron 3.5 Bolt', 'Tiny and very fast', false],
];
const VISION = new Set(NEMO_MODELS.filter(m => m[3]).map(m => m[0]));
let keyDir = '';
export function initNemotron(DATA) { keyDir = path.join(DATA, '.social'); }
export function nemotronKey() {
  if (process.env.NVIDIA_API_KEY) return process.env.NVIDIA_API_KEY.trim();
  try { return fs.readFileSync(path.join(keyDir, 'nvidia-key'), 'utf8').trim(); } catch { return ''; }
}
const send = (res, code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const sameSite = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
const readBody = (req, max) => new Promise((ok, bad) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { bad(new Error('Too big')); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString() || '{}')); } catch { bad(new Error('Bad JSON')); } }); req.on('error', bad); });

/** turn [{role,text,images,files}] into the OpenAI-style message list */
export function nemoMessages(turns, system, vision) {
  const out = [];
  if (system) out.push({ role: 'system', content: system });
  for (const t of turns.slice(-40)) {
    const role = t.role === 'assistant' || t.role === 'model' ? 'assistant' : 'user';
    let text = String(t.text || '');
    for (const f of (t.files || []).slice(0, 10)) text += `\n\n--- file “${String(f.name || 'file').slice(0, 120)}” ---\n${String(f.text || '').slice(0, 200000)}\n--- end of file ---`;
    const imgs = role === 'user' ? (t.images || []).filter(u => /^data:image\/(png|jpeg|webp|gif);base64,/.test(u)).slice(0, 6) : [];
    if (imgs.length && vision) out.push({ role, content: [{ type: 'text', text: text || '(picture)' }, ...imgs.map(url => ({ type: 'image_url', image_url: { url } }))] });
    else out.push({ role, content: text + (imgs.length ? `\n[${imgs.length} picture${imgs.length > 1 ? 's' : ''} attached — this model can't see pictures]` : '') });
  }
  return out;
}
const pickModel = (want, hasImages) => { const ok = NEMO_MODELS.some(m => m[0] === want) ? want : NEMO_MODELS[0][0]; return hasImages && !VISION.has(ok) ? 'nvidia/nemotron-3.5-super-vl-120b-a12b' : ok; };
const strip = t => String(t || '').replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim();

/** one reply as text (the Messages bot) */
export async function nemotronText(turns, { system = '', model = '', think = false, timeout = 120000, maxTokens = 8192 } = {}) {
  const key = nemotronKey(); if (!key) throw new Error('no NVIDIA key');
  const hasImg = turns.some(t => (t.images || []).length), m = pickModel(model, hasImg);
  const r = await fetch(API, { method: 'POST', signal: AbortSignal.timeout(timeout), headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: m, messages: nemoMessages(turns, system, VISION.has(m)), max_tokens: maxTokens, temperature: 0.6, chat_template_kwargs: { enable_thinking: !!think } }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || j.error?.message || j.error || `NVIDIA error ${r.status}`);
  const text = strip(j.choices?.[0]?.message?.content);
  if (!text) throw new Error('empty reply');
  return text;
}

export async function nemotronApi(req, res, url) {
  const p = url.pathname, me = socialSignedIn(req);
  if (p === '/nemotron/api/status' && req.method === 'GET')
    return send(res, 200, { ready: !!nemotronKey(), owner: !!me && me.role === 'owner', models: NEMO_MODELS.map(([id, name, desc, vision]) => ({ id, name, desc, vision })) });
  const why = permGate(req, 'ai', 'Nemotron'); if (why) return send(res, 403, { error: why });
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (!sameSite(req)) return send(res, 403, { error: 'Cross-site request refused' });
  let b; try { b = await readBody(req, p === '/nemotron/api/chat' ? 40e6 : 1e5); } catch (e) { return send(res, 400, { error: e.message }); }
  if (p === '/nemotron/api/key') {
    if (!me || me.role !== 'owner') return send(res, 403, { error: 'Only the SanjivramOS owner can set the NVIDIA key.' });
    if (process.env.NVIDIA_API_KEY) return send(res, 400, { error: 'This server gets its key from NVIDIA_API_KEY.' });
    const k = String(b.key || '').trim(), f = path.join(keyDir, 'nvidia-key');
    if (!k) { fs.rmSync(f, { force: true }); return send(res, 200, { ok: true, ready: false }); }
    if (!/^nvapi-[\w-]{20,}$/.test(k)) return send(res, 400, { error: 'That doesn’t look like an NVIDIA key (it starts with “nvapi-”).' });
    const t = await fetch('https://integrate.api.nvidia.com/v1/models', { headers: { authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!t || !t.ok) return send(res, 400, { error: 'NVIDIA didn’t accept that key.' });
    fs.mkdirSync(keyDir, { recursive: true }); fs.writeFileSync(f, k + '\n', { mode: 0o600 });
    return send(res, 200, { ok: true, ready: true });
  }
  if (p !== '/nemotron/api/chat') return send(res, 404, { error: 'Not found' });
  const key = nemotronKey(); if (!key) return send(res, 503, { error: 'Nemotron isn’t connected yet: the owner needs to add an NVIDIA API key (free at build.nvidia.com).' });
  const turns = Array.isArray(b.messages) ? b.messages : []; if (!turns.length) return send(res, 400, { error: 'Say something first.' });
  const hasImg = turns.some(t => (t.images || []).length), model = pickModel(String(b.model || ''), hasImg);
  const system = String(b.system || `You are Nemotron, an AI assistant made by NVIDIA, chatting inside SanjivramOS (a web desktop OS). Be helpful and friendly. Use Markdown when it helps (lists, code blocks, tables).`).slice(0, 8000);
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const ev = o => { try { res.write('data: ' + JSON.stringify(o) + '\n\n'); } catch {} };
  const ac = new AbortController(); req.on('close', () => { if (!res.writableEnded) ac.abort(); });
  try { const m = await nemotronStream(turns, system, { model, think: !!b.think, signal: ac.signal, onText: t => ev({ t }), onThink: r => ev({ r }) }); ev({ done: true, model: m }); }
  catch (e) { ev({ error: e.message }); }
  res.end();
}

/** stream one reply: onText(answer chunk), onThink(thinking chunk); resolves to the model used */
export async function nemotronStream(turns, system, { model = '', think = false, signal = null, onText = () => {}, onThink = () => {}, timeout = 300000 } = {}) {
  const key = nemotronKey(); if (!key) throw new Error('no NVIDIA key');
  const m = pickModel(model, turns.some(t => (t.images || []).length));
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), timeout);
  if (signal) signal.addEventListener('abort', () => ac.abort(), { once: true });
  try {
    const r = await fetch(API, { method: 'POST', signal: ac.signal, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({ model: m, messages: nemoMessages(turns, system, VISION.has(m)), max_tokens: 16384, temperature: 0.6, stream: true, chat_template_kwargs: { enable_thinking: !!think } }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.detail || j.error?.message || (typeof j.error === 'string' ? j.error : '') || `NVIDIA error ${r.status}`); }
    let buf = '', inThink = false, got = false;
    for await (const chunk of r.body) {
      buf += Buffer.from(chunk).toString('utf8');
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        let j; try { j = JSON.parse(d); } catch { continue; }
        const dl = j.choices?.[0]?.delta || {};
        if (dl.reasoning_content) onThink(dl.reasoning_content);
        let c = dl.content || '';
        while (c) {   // some models put their thinking in <think>…</think> inside the answer
          if (inThink) { const e = c.indexOf('</think>'); if (e < 0) { onThink(c); c = ''; } else { if (e) onThink(c.slice(0, e)); c = c.slice(e + 8); inThink = false; } }
          else { const s2 = c.indexOf('<think>'); if (s2 < 0) { onText(c); got = got || !!c.trim(); c = ''; } else { if (s2) onText(c.slice(0, s2)); c = c.slice(s2 + 7); inThink = true; } }
        }
      }
    }
    if (!got) throw new Error('empty reply');
    return m;
  } catch (e) { throw e.name === 'AbortError' && !(signal && signal.aborted) ? new Error('Nemotron took too long') : e; }
  finally { clearTimeout(timer); }
}

/** Gemini-style turns ({role:'user'|'model', text, files:[{name,type,data(base64)}]}) → Nemotron turns */
export function nemoTurns(turns) {
  return turns.map(t => {
    const files = [], images = [];
    for (const f of t.files || []) {
      const type = String(f.type || ''), buf = Buffer.from(String(f.data || ''), 'base64');
      if (/^image\/(png|jpeg|webp|gif)$/.test(type) && buf.length <= 220000) images.push(`data:${type};base64,${f.data}`);
      else if (!/^image\/|^audio\/|^video\/|pdf/.test(type) && !buf.subarray(0, 4000).includes(0)) files.push({ name: f.name, text: buf.toString('utf8') });
    }
    return { role: t.role === 'model' ? 'assistant' : 'user', text: t.text, files, images };
  });
}


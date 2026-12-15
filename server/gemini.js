// Gemini (Google AI Studio API key): the "Antigravity" Messages bot, the hold-Alt Gemini assistant, Deep Cut and
// anyProviderText (ai.js). Key: env GEMINI_API_KEY or <DATA>/.social/gemini-key.
//   GET  /gemini/api/status                        → { ready, model }
//   POST /gemini/api/text {prompt, system, fast, json, big}  → { text, model }      (one-shot, e.g. Deep Cut)
//   POST /gemini/api/transcribe {type, data(base64 audio)}    → { text }             (the hold-Alt voice input)
//   POST /gemini/api/image {prompt, model, aspect, image?:{type,data}} → { images:[dataURL], by, notes:[] }   (Nano Banana app)
//   GET  /gemini/api/models                        → { models:[{id, name, desc}] }   (text models this key can use, cached 10 min)
//        (+ claude:[…], codex:[…] when this person may use them: the hold-Alt assistant can answer with Claude or Codex too)
//   POST /gemini/api/ask  {messages:[{role,text}], ctx, model?, system?}   model 'claude:<id>' / 'codex:<id>' → that CLI
//        answers instead (one chunk, not streamed); system replaces the assistant prompt (the Claude app uses this)       → SSE  data:{t} … data:{done,model} | data:{error}
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { permGate, claudeGate } from './social.js';
import { claudeText } from './claude.js';
import { codexText } from './codex.js';
import { providerKey } from './ai.js';
import { nemotronKey, nemotronStream, nemotronText, nemoTurns, NEMO_MODELS } from './nvidia.js';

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

// Attached files: [{name, type, data(base64)}]. Images / PDFs / audio / video go to Gemini as they are; text and code are
// decoded and pasted in (so Claude and Codex can read them too); anything else gets a note.
const GEM_MEDIA = /^(image\/(png|jpeg|webp|heic|heif)|audio\/(wav|x-wav|mp3|mpeg|aiff|aac|ogg|flac|webm|mp4)|video\/(mp4|mpeg|mov|quicktime|avi|x-flv|mpg|webm|wmv|3gpp)|application\/pdf)$/;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|php|sh|bash|zsh|ps1|bat|sql|ya?ml|toml|ini|cfg|conf|log|srt|vtt|tex|svg|env|gitignore|dockerfile)$/i;
function fileParts(files, { media = true } = {}) {
  const parts = [];
  for (const f of (Array.isArray(files) ? files : []).slice(0, 10)) {
    const name = String(f.name || 'file').slice(0, 120), type = String(f.type || '').toLowerCase(), data = String(f.data || '');
    if (!data) continue;
    if (media && GEM_MEDIA.test(type)) { parts.push({ text: `[attached file: ${name}]` }, { inlineData: { mimeType: type, data } }); continue; }
    const buf = Buffer.from(data, 'base64');
    const texty = /^text\/|json|xml|javascript|yaml|toml|csv|x-sh|sql/.test(type) || TEXT_EXT.test(name) || (!type && !buf.subarray(0, 4000).includes(0));
    if (texty && !buf.subarray(0, 4000).includes(0)) parts.push({ text: `--- attached file: ${name} ---\n${buf.toString('utf8').slice(0, 300000)}\n--- end of ${name} ---` });
    else parts.push({ text: `[attached file: ${name} (${type || 'unknown type'}, ${Math.round(buf.length / 1024)} KB) — ${media ? 'this kind of file can’t be read, only its name' : 'this model can only read text files; switch to a Gemini model for images, PDFs and audio'}]` });
  }
  return parts;
}
function contentsOf(turns) {   // the API wants user/model to alternate, starting with user
  const contents = [];
  for (const t of turns) {
    const role = t.role === 'model' || t.role === 'assistant' ? 'model' : 'user';
    const parts = [{ text: String(t.text ?? t.content ?? '') }, ...(role === 'user' ? fileParts(t.files) : [])];
    if (contents.length && contents.at(-1).role === role) contents.at(-1).parts.push({ text: '\n\n' }, ...parts);
    else if (contents.length || role === 'user') contents.push({ role, parts });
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
export async function geminiText(key, system, turns, opts = {}) {
  const t0 = Date.now();
  try { return await geminiTextOnce(key, system, turns, opts); }
  catch (e) {   // every model busy at once (503 spikes are short): one more go after a short pause, if there's time
    if (!/high demand|overloaded|unavailable|503/i.test(e.message) || Date.now() - t0 > (opts.timeout || 60000) / 2) throw e;
    for (const m of [...resting.keys()]) resting.delete(m);
    await new Promise(r => setTimeout(r, 1200));
    return geminiTextOnce(key, system, turns, { ...opts, timeout: Math.max(8000, (opts.timeout || 60000) - (Date.now() - t0)) });
  }
}
async function geminiTextOnce(key, system, turns, { timeout = 60000, model = '', kind = 'chat', json = false, max = 0, info = null } = {}) {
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
[[call: name]] — voice-call a Messages contact (add " | video" for a video call, e.g. [[call: Alex | video]])
[[pet: words]] — make the desktop pet (the little animal walking along the bottom) say something in a speech bubble
Only add a tag when the user asks for that action (or a live fact you can't know). Never mention the tags. Say briefly what you're doing, e.g. "Opening Terminal."
Files: the user can attach files (images, PDFs, audio, text, code) — you can see them. When the user wants a file they can keep (a document, code, a CSV, a list…), write its full contents in a fenced block whose info string is file:NAME.ext, for example \`\`\`file:shopping-list.md — it appears with a Download button. Use normal \`\`\`lang blocks for short snippets.`;

export const CLAUDE_CHOICES = [['claude:claude-haiku-5-5', 'Claude Haiku 5.5', 'Fastest Claude'], ['claude:claude-sonnet-5-5', 'Claude Sonnet 5.5', 'Balanced Claude'], ['claude:claude-opus-5-5', 'Claude Opus 5.5', 'Smartest Claude (slower)'], ['claude:claude-fable-5-1', 'Claude Fable 5.1', 'Claude Fable']];
function codexChoices() {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'models_cache.json'), 'utf8')).models || []; } catch {}
  return [['codex:', 'Codex (default model)', 'ChatGPT through the Codex CLI on this computer'],
    ...list.filter(m => m && m.slug && m.visibility === 'list').map(m => ['codex:' + m.slug, m.display_name || m.slug, String(m.description || '').slice(0, 120)])];
}
const withFiles = t => [t.text, ...fileParts(t.files, { media: false }).map(p => p.text)].join('\n\n');
const convoText = turns => turns.map(t => (t.role === 'model' ? 'Assistant' : 'User') + ': ' + withFiles(t)).join('\n\n');

/** shellOk(req): the server shell is on and this isn't the public tunnel — needed for Claude / Codex (they run CLIs here) */
export const WORKSPACE_SYSTEM = `
Workspace: your workspace is the user's home folder (~) on this computer (the "Right now" list shows what's in it).
- Files you write in \`\`\`file:NAME blocks are SAVED there automatically (file:notes.md → ~/notes.md; file:project/app.py → ~/project/app.py). To change an existing file, read it first, then write the whole new version with the same name.
- To look inside a folder: [[ls: ~/folder]]. To read a text file: [[read: ~/path/file.txt]]. Put these on their own lines at the end, then stop — the results come back to you in the next message and you continue from there. Read only what you need (up to 4 at a time).
- Hidden files/folders (names starting with a dot) and anything outside ~ are off limits.`;

export const DESKTOP_SYSTEM = `
Desktop control: you can operate the SanjivramOS desktop with [[desk: TOOL {json args}]] (one per line, at the very end; up to 6 per reply). The results come back to you in the next message — then continue with more steps or tell the user briefly what you did. Look before you act: call get_desktop_state / read_window first when you need ids or what's on screen. For simple "open X" requests [[open: X]] is enough.
Tools:
- get_desktop_state {} — open windows (id, app, title, state), active window, look, workspace
- list_apps {"query":"…"} — installed apps (id, name)
- open_app {"app":"notepad","args":{…}} — returns the window id
- window_action {"window_id":"w3" or "app":"…","action":"focus|close|minimize|maximize|restore|snap_left|snap_right|center|fullscreen|always_on_top|not_on_top|move_to_workspace|resize","workspace":2,"width":800,"height":600,"x":0,"y":0}
- read_window {"window_id":"w3"} — visible text, fields (with values) and buttons
- click {"window_id":"w3","text":"button / link / tab text","index":0}
- type_text {"window_id":"w3","text":"…","field":"placeholder or label (optional)","mode":"replace|append","submit":false}
- press_keys {"keys":"Ctrl+S"}
- get_settings {"query":"dock"} or {"keys":["clock24"]} · set_settings {"settings":{"clock24":true}}
- list_looks {"kind":"wallpapers|layouts|schemes|theme_packs|accents|fonts|icon_styles","query":"…"} · apply_look {"theme_pack":"…","scheme":"…","layout":"…","wallpaper":"…","accent":"#rrggbb","icon_style":"…","font":"…","dark":true}
- system_action {"action":"show_desktop|switch_workspace|overview|start_menu|spotlight|toggle_dark|dnd_on|dnd_off|lock|screensaver|undo_look|close_all_windows|minimize_all|tile_windows|untile_windows","workspace":2}
- notify {"title":"…","message":"…"} · run_in_terminal {"command":"…"} · add_widget {"type":"clock|calendar|notes|weather|…"}
Example: [[desk: open_app {"app":"notepad"}]]`;

export async function geminiApi(req, res, url, shellOk = () => false) {
  const cliWhy = () => !shellOk(req) ? 'Claude and Codex need the server shell: in Termux run sanjivramos shell on, then sanjivramos restart (and they stay off on the public tunnel link).' : claudeGate(req);
  const p = url.pathname;
  if (p === '/gemini/api/status' && req.method === 'GET') return send(res, 200, { ready: !!geminiKey(), model: GEMINI_MODEL });
  const why = permGate(req, 'ai', 'Gemini');
  if (why) return send(res, 403, { error: why });
  if (p === '/gemini/api/models' && req.method === 'GET') {
    const key = geminiKey(), cli = !cliWhy();
    const more = cli ? { claude: CLAUDE_CHOICES.map(([id, name, desc]) => ({ id, name, desc })), codex: codexChoices().map(([id, name, desc]) => ({ id, name, desc })) } : { claude: [], codex: [], cliWhy: cliWhy() };
    more.nemotron = nemotronKey() ? NEMO_MODELS.map(([id, name, desc]) => ({ id: 'nemotron:' + id, name, desc: desc + ' · NVIDIA' })) : [];
    if (!key) return send(res, 200, { models: [], error: more.nemotron.length ? '' : NO_KEY, ...more });
    try { return send(res, 200, { models: await listModels(key), ...more }); } catch (e) { return send(res, 200, { models: [], error: e.message, ...more }); }
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  if (!sameSite(req)) return send(res, 403, { error: 'Cross-site request refused' });
  let b; try { b = await readBody(req, p === '/gemini/api/ask' ? 32e6 : p === '/gemini/api/transcribe' || p === '/gemini/api/image' ? 16e6 : 1e6); } catch (e) { return send(res, 400, { error: e.message }); }
  const cliModel = p === '/gemini/api/ask' && /^(claude|codex):/.test(String(b.model || '')) ? String(b.model) : '';
  if (cliModel) { const w = cliWhy(); if (w) return send(res, 403, { error: w }); }
  const nemoModel = p === '/gemini/api/ask' && /^nemotron:/.test(String(b.model || '')) ? String(b.model).slice(9) : '';
  const key = geminiKey(); if (!key && !cliModel && !nemotronKey() && p !== '/gemini/api/image') return send(res, 503, { error: NO_KEY });

  if (p === '/gemini/api/image') {
    // Nano Banana (Gemini image models) on the Gemini key → the same via OpenRouter → a free generator (Pollinations, no key)
    const prompt = String(b.prompt || '').trim().slice(0, 4000); if (!prompt) return send(res, 400, { error: 'Describe the picture first.' });
    const aspect = /^(1:1|16:9|9:16|4:3|3:4|3:2|2:3)$/.test(b.aspect) ? b.aspect : '1:1';
    const want = String(b.model || 'auto'), img = b.image && /^image\/(png|jpeg|webp)$/.test(b.image.type) && typeof b.image.data === 'string' ? b.image : null;
    const GM = { 'auto': 'gemini-nano-banana-3', 'nano-banana-3': 'gemini-nano-banana-3', 'nano-banana-2.1': 'gemini-nano-banana-2.1', 'flash-image': 'gemini-3.1-flash-image', 'pro-image': 'gemini-3-pro-image' };
    const notes = [];
    if (want !== 'free' && key) {
      try {
        const parts = [{ text: prompt }]; if (img) parts.push({ inlineData: { mimeType: img.type, data: img.data } });
        const r = await fetch(API + encodeURIComponent(GM[want] || GM.auto) + ':generateContent', { method: 'POST', signal: AbortSignal.timeout(120000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: aspect } } }) });
        const j = await r.json().catch(() => ({}));
        const out = (j.candidates?.[0]?.content?.parts || []).filter(x => x.inlineData).map(x => `data:${x.inlineData.mimeType};base64,${x.inlineData.data}`);
        if (out.length) return send(res, 200, { images: out, by: 'Nano Banana (' + (GM[want] || GM.auto) + ')', notes });
        notes.push(r.status === 429 ? 'Your Gemini key has no image quota (free keys get none — turn on billing in AI Studio to use Nano Banana).' : 'Gemini: ' + (j.error?.message || 'no image came back').slice(0, 160));
      } catch (e) { notes.push('Gemini: ' + e.message); }
    }
    const ork = want !== 'free' && providerKey('openrouter');
    if (ork) {
      try {
        const content = img ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${img.type};base64,${img.data}` } }] : prompt;
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', signal: AbortSignal.timeout(120000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + ork, 'X-Title': 'SanjivramOS' },
          body: JSON.stringify({ model: 'google/' + (GM[want] || GM.auto), modalities: ['image', 'text'], messages: [{ role: 'user', content }], image_config: { aspect_ratio: aspect } }) });
        const j = await r.json().catch(() => ({}));
        const out = (j.choices?.[0]?.message?.images || []).map(x => x.image_url && x.image_url.url).filter(Boolean);
        if (out.length) return send(res, 200, { images: out, by: 'Nano Banana via OpenRouter', notes });
        notes.push('OpenRouter: ' + String(j.error?.message || r.status).slice(0, 160));
      } catch (e) { notes.push('OpenRouter: ' + e.message); }
    }
    if (img) return send(res, 502, { error: 'Editing a picture needs Nano Banana. ' + notes.join(' ') });
    try {   // free fallback: no key, ~5 s
      const [w, h] = { '1:1': [1024, 1024], '16:9': [1344, 768], '9:16': [768, 1344], '4:3': [1152, 864], '3:4': [864, 1152], '3:2': [1216, 810], '2:3': [810, 1216] }[aspect];
      const u = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&nologo=true&seed=${Math.floor(Math.random() * 1e9)}`;
      const r = await fetch(u, { signal: AbortSignal.timeout(120000) }); if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error('free generator said ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      return send(res, 200, { images: [`data:${r.headers.get('content-type')};base64,${buf.toString('base64')}`], by: 'Free generator (Pollinations)', notes });
    } catch (e) { return send(res, 502, { error: [...notes, e.message].join(' ') }); }
  }
  if (p === '/gemini/api/transcribe') {
    const type = String(b.type || '').toLowerCase().split(';')[0], data = String(b.data || '');
    if (!/^audio\//.test(type) || !data || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 400))) return send(res, 400, { error: 'No audio' });
    try {
      const text = await geminiText(key, 'You turn voice recordings into text for a voice assistant. Write down exactly what the speaker says, in the language they speak, with normal punctuation. Reply with ONLY the words said — no quotes, no notes, no translation. If nobody is speaking (silence or only noise), reply with exactly: (none)',
        [{ role: 'user', text: 'Transcribe this recording.', files: [{ name: 'voice.' + (type.split('/')[1] || 'wav'), type, data }] }], { kind: 'quick', timeout: 25000 });
      const t = text.trim().replace(/^["“]|["”]$/g, '');
      return send(res, 200, { text: /^\(?none\)?\.?$/i.test(t) ? '' : t });
    } catch (e) { return send(res, /empty reply/.test(e.message) ? 200 : 502, /empty reply/.test(e.message) ? { text: '' } : { error: e.message }); }
  }
  if (p === '/gemini/api/text') {
    const prompt = String(b.prompt || '').slice(0, 200000); if (!prompt) return send(res, 400, { error: 'Empty prompt' });
    const info = {};
    try {
      const text = await geminiText(key, String(b.system || '').slice(0, 40000), [{ role: 'user', text: prompt }],
        { kind: b.fast ? 'quick' : b.big ? 'big' : 'chat', json: !!b.json, timeout: Math.min(+b.timeout || (b.fast ? 15000 : 120000), 180000), info, model: okModel(b.model) ? b.model : '' });
      return send(res, 200, { text, model: info.model });
    } catch (e) {   // Gemini missing or failing → Nemotron → Claude last (it runs out quickest)
      try { if (nemotronKey()) return send(res, 200, { text: await nemotronText([{ role: 'user', text: prompt }], { system: String(b.system || '').slice(0, 40000), model: b.big ? 'nvidia/nemotron-3-ultra-550b-a55b' : '', timeout: Math.min(+b.timeout || 120000, 180000) }), model: 'nemotron' }); } catch (e2) { console.warn('[gemini] nemotron fallback:', e2.message); }
      if (!cliWhy()) { try { return send(res, 200, { text: await claudeText(prompt, { system: String(b.system || '').slice(0, 40000), model: 'haiku', timeout: 120000 }), model: 'claude' }); } catch {} }
      return send(res, 502, { error: e.message });
    }
  }
  if (p === '/gemini/api/ask') {
    const turns = (Array.isArray(b.messages) ? b.messages : []).slice(-24).filter(m => m && typeof m.text === 'string').map(m => ({ role: m.role === 'model' ? 'model' : 'user', text: m.text.slice(0, 20000),
      ...(m.role !== 'model' && Array.isArray(m.files) ? { files: m.files.filter(f => f && typeof f.data === 'string' && /^[A-Za-z0-9+/=]*$/.test(f.data.slice(0, 200))).slice(0, 10) } : {}) }));
    if (!turns.some(t => t.role === 'user')) return send(res, 400, { error: 'Empty question' });
    const sys = typeof b.system === 'string' && b.system.trim() ? b.system.slice(0, 20000) : ASK_SYSTEM.replace('You are Gemini,', nemoModel ? 'You are Nemotron (made by NVIDIA), answering in the Gemini panel,' : cliModel.startsWith('claude') ? 'You are Claude (made by Anthropic), answering in the Gemini panel,' : cliModel ? 'You are ChatGPT (Codex, made by OpenAI), answering in the Gemini panel,' : 'You are Gemini,')
      + (b.workspace && shellOk(req) ? WORKSPACE_SYSTEM : '') + (b.desktop && shellOk(req) ? DESKTOP_SYSTEM : '') + (b.ctx ? '\n\nRight now on this computer:\n' + String(b.ctx).slice(0, 6000) : '');
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const ac = new AbortController(); res.on('close', () => ac.abort());
    const ev = o => { try { res.write('data: ' + JSON.stringify(o) + '\n\n'); } catch {} };
    if (cliModel) {
      const [who, id] = cliModel.split(/:(.*)/s);
      try {
        const last = withFiles(turns.at(-1)), before = turns.slice(0, -1);
        const prompt = before.length ? `The conversation so far:\n\n${convoText(before)}\n\nAnswer the latest user message:\n${last}` : last;
        const text = who === 'claude'
          ? await claudeText(prompt, { system: sys, model: /^[\w.-]{2,64}$/.test(id) ? id : 'sonnet', timeout: 180000, signal: ac.signal })
          : await codexText(`${sys}\n\n${prompt}`, { chat: true, model: id, timeout: 150000, signal: ac.signal, cwd: b.workspace && shellOk(req) ? os.homedir() : '' });
        ev({ t: text }); ev({ done: true, model: who === 'claude' ? (id || 'claude') : (id ? 'codex ' + id : 'codex') });
      } catch (e) { ev({ error: e.message }); }
      return res.end();
    }
    // Gemini → Nemotron → Claude: Claude (and Codex) run out of uses quickest, so they're the last resort
    let sent = false; const out = t => { sent = true; ev({ t }); };
    const nemo = async () => { const m = await nemotronStream(nemoTurns(turns), sys, { model: nemoModel, signal: ac.signal, onText: out }); ev({ done: true, model: (NEMO_MODELS.find(x => x[0] === m) || [m, m])[1] }); };
    if (nemoModel) { try { await nemo(); } catch (e) { ev({ error: e.message }); } return res.end(); }
    const want = okModel(b.model) ? b.model : '';
    let err = null;
    if (key) { try { const model = await geminiStream(key, sys, turns, out, { signal: ac.signal, model: want }); ev({ done: true, model }); return res.end(); } catch (e) { err = e; } }
    if (!sent && !ac.signal.aborted && nemotronKey()) { try { await nemo(); return res.end(); } catch (e) { err = err || e; console.warn('[gemini] nemotron fallback:', e.message); } }
    if (!sent && !ac.signal.aborted && !cliWhy()) {
      try { const last = withFiles(turns.at(-1)), before = turns.slice(0, -1); ev({ t: await claudeText(before.length ? `The conversation so far:\n\n${convoText(before)}\n\nAnswer the latest user message:\n${last}` : last, { system: sys, model: 'haiku', timeout: 150000, signal: ac.signal }) }); ev({ done: true, model: 'Claude Haiku (fallback)' }); return res.end(); } catch (e) { err = err || e; }
    }
    ev({ error: (err && err.message) || NO_KEY });
    return res.end();
  }
  send(res, 404, { error: 'Not found' });
}

// Antigravity app bridge: Google's Antigravity agent through the Gemini Interactions API (official, API key from
// gemini.js: env GEMINI_API_KEY or <DATA>/.social/gemini-key). The agent works in a Google-hosted Linux sandbox
// ("environment"); each chat keeps its interaction id + environment id so follow-ups continue in the same sandbox.
// WS /antigravity  client → {type:'prompt', prompt, model, prev, env, home, uploads?:[{name,type,data}]} | {type:'upload', env, files:[…]}
//                           | {type:'stop'} | {type:'files', env} | {type:'save', env, path}
//                  server → start | meta {interaction, env} | step {kind, …} | delta {text} | thought {text} | done {status} | error {message}
//                           | files | saved | uploaded {files, env}
// Home folder: the agent gets function tools (home_list / home_read / home_to_sandbox / home_save) that run HERE on the
// phone — owner only (opts.home), never hidden files/folders, keys, databases or anything outside ~. Uploads go to
// /workspace/uploads in the sandbox (PUT /upload/v1beta/environments/{env}/files/…).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { geminiKey } from './gemini.js';

const API = 'https://generativelanguage.googleapis.com';
export const AG_AGENT = process.env.SJ_ANTIGRAVITY_AGENT || 'antigravity-preview-09-2026';
const MODELS = ['gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const SAVE_DIR = path.join(os.homedir(), 'antigravity-files');
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 40 * 1024 * 1024 });
const HOME = os.homedir();
/** ~/x → absolute path inside home, or null if it's outside / hidden / secret */
function homePath(p) {
  let v = String(p || '~').trim().replace(/^~\/?/, '');
  const abs = path.resolve(HOME, v);
  if (abs !== HOME && !abs.startsWith(HOME + path.sep)) return null;
  const rel = path.relative(HOME, abs);
  if (rel && rel.split(path.sep).some(seg => seg.startsWith('.'))) return null;   // .ssh .codex .social .config …
  if (/(^|\/)(sanjivramos-saves|sanjivramos-github\/\.git)(\/|$)|\.(db|sqlite|sqlite3|db-wal|db-shm|pem|key|p12|keystore)$|(^|\/)(id_rsa|id_ed25519|auth\.json|credentials[^/]*|[^/]*secret[^/]*|[^/]*token[^/]*|gemini-key|providers\.json|backup-[^/]*\.json)$/i.test(rel)) return null;
  return abs;
}
const tildeOf = abs => abs === HOME ? '~' : '~/' + path.relative(HOME, abs);
const HOME_TOOLS = [
  { type: 'function', name: 'home_list', description: "List a folder in the user's home directory on their phone (their real files, outside the sandbox). Paths start with ~, e.g. ~, ~/games, ~/Documents.", parameters: { type: 'object', properties: { path: { type: 'string', description: 'Folder, like ~ or ~/projects' } }, required: ['path'] } },
  { type: 'function', name: 'home_read', description: "Read a text file from the user's home directory on their phone (up to 200 KB). For binary files or many files use home_to_sandbox.", parameters: { type: 'object', properties: { path: { type: 'string', description: 'File, like ~/notes.txt' } }, required: ['path'] } },
  { type: 'function', name: 'home_to_sandbox', description: "Copy a file or a whole folder from the user's home directory into this sandbox (under /workspace/home/…), so you can work on it with your normal tools. Returns where it landed.", parameters: { type: 'object', properties: { path: { type: 'string', description: 'File or folder in home, like ~/projects/site' } }, required: ['path'] } },
  { type: 'function', name: 'home_save', description: "Save a file from this sandbox into the user's home directory on their phone. Refuses to replace an existing file unless overwrite is true.", parameters: { type: 'object', properties: { sandbox_path: { type: 'string', description: 'File in the sandbox, like /workspace/out/report.pdf' }, home_path: { type: 'string', description: 'Where to put it, like ~/Downloads/report.pdf' }, overwrite: { type: 'boolean' } }, required: ['sandbox_path', 'home_path'] } },
];
const NAMES = new Set(HOME_TOOLS.map(t => t.name));
let keyDir = '';
const okId = s => /^[\w.-]{1,200}$/.test(String(s || ''));

export function handleAntigravity(req, socket, head, socialDir, opts = {}) {
  const homeOk = !!opts.home;
  keyDir = socialDir;
  wss.handleUpgrade(req, socket, head, ws => {
    let ac = null, curId = '';
    const send = o => { try { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } catch {} };
    const key = () => geminiKey(keyDir);
    const api = (p, opts = {}) => fetch(API + p, { ...opts, headers: { 'x-goog-api-key': key(), ...(opts.headers || {}) } });

    const envPath = p => String(p).replace(/^\/+/, '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
    async function putFile(env, target, buf, type) {
      const r = await api(`/upload/v1beta/environments/${env}/files/${envPath(target)}?overwrite=true`, { method: 'PUT', headers: { 'content-type': type || 'application/octet-stream' }, body: buf });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error?.message || `upload failed (${r.status})`); }
    }
    /** run one of the home tools for the agent → JSON-able result */
    async function homeTool(name, a) {
      if (!homeOk) return { error: 'Home folder access is only for the owner of this SanjivramOS.' };
      if (name === 'home_list') {
        const abs = homePath(a.path); if (!abs) return { error: 'Not allowed: only non-hidden places inside the home folder.' };
        const ents = fs.readdirSync(abs, { withFileTypes: true }).filter(e => !e.name.startsWith('.')).slice(0, 400);
        return { path: tildeOf(abs), entries: ents.map(e => { let size = 0; try { if (!e.isDirectory()) size = fs.statSync(path.join(abs, e.name)).size; } catch {} return e.isDirectory() ? e.name + '/' : `${e.name} (${size} bytes)`; }) };
      }
      if (name === 'home_read') {
        const abs = homePath(a.path); if (!abs) return { error: 'Not allowed: only non-hidden files inside the home folder.' };
        const st = fs.statSync(abs); if (!st.isFile()) return { error: 'That is a folder — use home_list.' };
        const buf = fs.readFileSync(abs, { encoding: null }).subarray(0, 200 * 1024);
        if (buf.subarray(0, 4000).includes(0)) return { error: 'Binary file — use home_to_sandbox to copy it into the sandbox.' };
        return { path: tildeOf(abs), size: st.size, truncated: st.size > buf.length, text: buf.toString('utf8') };
      }
      if (name === 'home_to_sandbox') {
        const abs = homePath(a.path); if (!abs) return { error: 'Not allowed: only non-hidden places inside the home folder.' };
        if (!env) return { error: 'No sandbox yet.' };
        const files = [], walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (files.length >= 400 || e.name.startsWith('.') || e.name === 'node_modules') continue; const f = path.join(d, e.name); if (!homePath(f)) continue; if (e.isDirectory()) walk(f); else if (e.isFile()) files.push(f); } };
        const st = fs.statSync(abs); if (st.isDirectory()) walk(abs); else files.push(abs);
        let bytes = 0, sent = 0; const base = st.isDirectory() ? path.dirname(abs) : path.dirname(abs);
        for (const f of files) { const sz = fs.statSync(f).size; if (sz > 30e6 || bytes + sz > 150e6) continue; await putFile(env, 'workspace/home/' + path.relative(HOME, f), fs.readFileSync(f)); bytes += sz; sent++; }
        return { copied: sent, of: files.length, bytes, sandbox_path: '/workspace/home/' + path.relative(HOME, abs), note: sent < files.length ? 'Some files were skipped (over 30 MB each / 150 MB total, or 400 files).' : '' };
      }
      if (name === 'home_save') {
        const dest = homePath(a.home_path); if (!dest) return { error: 'Not allowed: only non-hidden places inside the home folder.' };
        if (fs.existsSync(dest) && !a.overwrite) return { error: 'That file already exists — pass overwrite: true to replace it.' };
        const r = await api(`/v1beta/environments/${env}/files/${envPath(a.sandbox_path)}?alt=media`); if (!r.ok) return { error: `Couldn’t read ${a.sandbox_path} from the sandbox (${r.status}).` };
        fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
        return { saved: tildeOf(dest), bytes: fs.statSync(dest).size };
      }
      return { error: 'Unknown tool' };
    }
    let env = '';
    async function uploadAll(list) {
      const done = [];
      for (const f of (list || []).slice(0, 20)) { const name = String(f.name || 'file').replace(/[\\/]+/g, '_').replace(/^\.+/, '').slice(0, 120) || 'file'; const buf = Buffer.from(String(f.data || ''), 'base64'); if (!buf.length || buf.length > 30e6) continue; await putFile(env, 'workspace/uploads/' + name, buf, f.type); done.push({ name, path: '/workspace/uploads/' + name, size: buf.length }); }
      return done;
    }
    /** a brand-new sandbox (for uploads before the first message): a tiny, cheap interaction just to get one */
    async function newEnv() {
      const r = await api('/v1beta/interactions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent: AG_AGENT, input: 'Reply with the single word: ready', environment: 'remote', agent_config: { type: 'antigravity', model: 'gemini-3.5-flash-lite', max_total_tokens: 4000 } }) });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.environment_id) throw new Error(j.error?.message || 'Couldn’t start a sandbox'); return j.environment_id;
    }

    async function run(m) {
      if (!key()) return send({ type: 'error', message: 'No Gemini API key yet. Get one at aistudio.google.com/apikey and paste it in the Antigravity chat in Messages (owner only), or start SanjivramOS with GEMINI_API_KEY.' }), send({ type: 'done', status: 'failed' });
      env = okId(m.env) ? m.env : '';
      ac = new AbortController(); curId = '';
      send({ type: 'start' });
      let status = 'completed', input = String(m.prompt || '').slice(0, 100000);
      // tools: home access (owner + switched on) — and only for chats that started with them (the API needs the same tools every turn)
      const useHome = homeOk && m.home !== false && !(okId(m.prev) && m.homeChat === false);
      const tools = useHome ? [{ type: 'code_execution' }, ...HOME_TOOLS] : null;
      try {
        if (Array.isArray(m.uploads) && m.uploads.length) {
          if (!env) { env = await newEnv(); send({ type: 'meta', env }); }
          const up = await uploadAll(m.uploads); send({ type: 'uploaded', env, files: up });
          if (up.length) input = `[I uploaded ${up.length} file(s) into the sandbox: ${up.map(f => f.path).join(', ')}]\n\n` + input;
        }
        if (useHome) input += '\n\n[You can also reach the user\'s home folder on their phone with the home_list, home_read, home_to_sandbox and home_save tools.]';
        let body = { agent: AG_AGENT, input, environment: env || 'remote', stream: true };
        if (okId(m.prev)) body.previous_interaction_id = m.prev;
        if (MODELS.includes(m.model)) body.agent_config = { type: 'antigravity', model: m.model };
        if (tools) body.tools = tools;
        send({ type: 'tools', home: !!tools });
        for (let round = 0; round < 16; round++) {
        const calls = [];
        let r = await api('/v1beta/interactions', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok && body.tools && r.status === 400 && body.previous_interaction_id && round === 0) {   // an older chat started without tools: carry on without them
          delete body.tools; body.input = String(m.prompt || ''); send({ type: 'tools', home: false });
          r = await api('/v1beta/interactions', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        }
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error?.message || `Antigravity error ${r.status}`); }
        const steps = new Map();   // index → {type, name, args}
        let buf = '';
        const dec = new TextDecoder();
        for await (const chunk of r.body) {
          buf += dec.decode(chunk, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            const line = block.split('\n').find(l => l.startsWith('data:')); if (!line) continue;
            const data = line.slice(5).trim(); if (!data || data === '[DONE]') continue;
            let e; try { e = JSON.parse(data); } catch { continue; }
            const it = e.interaction;
            if (it && (it.id || it.environment_id)) { curId = it.id || curId; if (it.environment_id) env = it.environment_id; send({ type: 'meta', interaction: it.id, env: it.environment_id }); }
            if (e.event_type === 'interaction.completed' || (it && it.status && it.status !== 'in_progress')) status = it?.status || status;
            if (e.event_type === 'error') throw new Error(e.error?.message || 'Antigravity reported an error');
            if (e.event_type === 'step.start' && e.step) {
              const s = e.step; steps.set(e.index, s);
              if (s.type === 'function_call') { send({ type: 'step', kind: 'call', id: s.id, name: s.name, args: s.arguments || {} }); if (NAMES.has(s.name)) calls.push(s); }
              else if (s.type === 'function_result') send({ type: 'step', kind: 'result', id: s.call_id, name: s.name, error: !!s.is_error, result: String(s.result ?? '').slice(0, 6000) });
              else if (/search|code_execution|url_context/.test(s.type)) send({ type: 'step', kind: 'tool', name: s.type, args: s.arguments || s.code || s.queries || {} });
            }
            if (e.event_type === 'step.delta' && e.delta) {
              const d = e.delta, st = steps.get(e.index) || {};
              if (d.type === 'text' && st.type === 'model_output') send({ type: 'delta', text: d.text || '' });
              else if (d.type === 'thought_summary') send({ type: 'thought', text: d.content?.text || '' });
              else if (d.type === 'arguments_delta') { st.argText = (st.argText || '') + (d.partial_arguments || d.arguments || ''); }
              else if (d.type === 'arguments' && d.arguments) st.arguments = d.arguments;
            }
          }
        }
        // the agent asked for one of our home tools: run them here and continue the same interaction
        if (status !== 'requires_action' || !calls.length) break;
        const results = [];
        for (const c of calls) {
          let args = c.arguments; if (!args || !Object.keys(args).length) { try { args = JSON.parse(c.argText || '{}'); } catch { args = {}; } }
          let res; try { res = await homeTool(c.name, args || {}); } catch (e) { res = { error: e.message }; }
          send({ type: 'step', kind: 'result', id: c.id, name: c.name, error: !!res.error, result: JSON.stringify(res).slice(0, 6000) });
          results.push({ type: 'function_result', name: c.name, call_id: c.id, result: res });
        }
        body = { agent: AG_AGENT, previous_interaction_id: curId, environment: env, stream: true, tools, input: results };
        if (MODELS.includes(m.model)) body.agent_config = { type: 'antigravity', model: m.model };
        status = 'completed';
        }
        send({ type: 'done', status });
      } catch (err) {
        if (err.name === 'AbortError') send({ type: 'done', status: 'stopped' });
        else { send({ type: 'error', message: err.message }); send({ type: 'done', status: 'failed' }); }
      } finally { ac = null; }
    }

    ws.on('message', async raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.type === 'prompt') { if (ac) return send({ type: 'error', message: 'Still working on the last request.' }); run(m); }
      else if (m.type === 'upload') {
        try { env = okId(m.env) ? m.env : ''; if (!env) { env = await newEnv(); send({ type: 'meta', env }); } send({ type: 'uploaded', env, files: await uploadAll(m.files) }); }
        catch (err) { send({ type: 'uploaded', error: err.message, files: [] }); }
      }
      else if (m.type === 'stop') {
        if (curId) api(`/v1beta/interactions/${encodeURIComponent(curId)}:cancel`, { method: 'POST' }).catch(() => {});
        try { ac?.abort(); } catch {}
      } else if (m.type === 'files') {
        if (!okId(m.env)) return send({ type: 'files', files: [] });
        try {
          const r = await api(`/v1beta/environments/${m.env}/files?recursive=true`); const j = await r.json().catch(() => ({}));
          if (r.status === 404) return send({ type: 'files', env: m.env, files: [] });
          if (!r.ok) throw new Error(j.error?.message || `error ${r.status}`);
          send({ type: 'files', env: m.env, files: (j.files || []).filter(f => f.type !== 'DIRECTORY').map(f => ({ path: f.path || f.name, size: +f.size_bytes || 0 })) });
        } catch (err) { send({ type: 'files', env: m.env, files: [], error: err.message }); }
      } else if (m.type === 'save') {
        const rel = String(m.path || '').replace(/^\/+/, '');
        if (!okId(m.env) || !rel || rel.split('/').some(p => !p || p === '..' || p === '.')) return send({ type: 'saved', error: 'Bad file path' });
        try {
          const r = await api(`/v1beta/environments/${m.env}/files/${rel.split('/').map(encodeURIComponent).join('/')}?alt=media`);
          if (!r.ok) throw new Error(`download failed (${r.status})`);
          const dest = path.join(SAVE_DIR, m.env.slice(0, 12), rel);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
          send({ type: 'saved', path: rel, local: dest });
        } catch (err) { send({ type: 'saved', path: rel, error: err.message }); }
      }
    });
    ws.on('close', () => { try { ac?.abort(); } catch {} });
  });
}

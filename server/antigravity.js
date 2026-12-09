// Antigravity app bridge: Google's Antigravity agent through the Gemini Interactions API (official, API key from
// gemini.js: env GEMINI_API_KEY or <DATA>/.social/gemini-key). The agent works in a Google-hosted Linux sandbox
// ("environment"); each chat keeps its interaction id + environment id so follow-ups continue in the same sandbox.
// WS /antigravity  client → {type:'prompt', prompt, model, prev, env} | {type:'stop'} | {type:'files', env} | {type:'save', env, path}
//                  server → start | meta {interaction, env} | step {kind, …} | delta {text} | thought {text} | done {status} | error {message} | files | saved
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { geminiKey } from './gemini.js';

const API = 'https://generativelanguage.googleapis.com';
export const AG_AGENT = process.env.SJ_ANTIGRAVITY_AGENT || 'antigravity-preview-09-2026';
const MODELS = ['gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const SAVE_DIR = path.join(os.homedir(), 'antigravity-files');
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 * 1024 });
let keyDir = '';
const okId = s => /^[\w.-]{1,200}$/.test(String(s || ''));

export function handleAntigravity(req, socket, head, socialDir) {
  keyDir = socialDir;
  wss.handleUpgrade(req, socket, head, ws => {
    let ac = null, curId = '';
    const send = o => { try { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } catch {} };
    const key = () => geminiKey(keyDir);
    const api = (p, opts = {}) => fetch(API + p, { ...opts, headers: { 'x-goog-api-key': key(), ...(opts.headers || {}) } });

    async function run(m) {
      if (!key()) return send({ type: 'error', message: 'No Gemini API key yet. Get one at aistudio.google.com/apikey and paste it in the Antigravity chat in Messages (owner only), or start SanjivramOS with GEMINI_API_KEY.' }), send({ type: 'done', status: 'failed' });
      const body = { agent: AG_AGENT, input: String(m.prompt || '').slice(0, 100000), environment: okId(m.env) ? m.env : 'remote', stream: true };
      if (okId(m.prev)) body.previous_interaction_id = m.prev;
      if (MODELS.includes(m.model)) body.agent_config = { type: 'antigravity', model: m.model };
      ac = new AbortController(); curId = '';
      send({ type: 'start' });
      let status = 'completed';
      try {
        const r = await api('/v1beta/interactions', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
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
            if (it && (it.id || it.environment_id)) { curId = it.id || curId; send({ type: 'meta', interaction: it.id, env: it.environment_id }); }
            if (e.event_type === 'interaction.completed' || (it && it.status && it.status !== 'in_progress')) status = it?.status || status;
            if (e.event_type === 'error') throw new Error(e.error?.message || 'Antigravity reported an error');
            if (e.event_type === 'step.start' && e.step) {
              const s = e.step; steps.set(e.index, s);
              if (s.type === 'function_call') send({ type: 'step', kind: 'call', id: s.id, name: s.name, args: s.arguments || {} });
              else if (s.type === 'function_result') send({ type: 'step', kind: 'result', id: s.call_id, name: s.name, error: !!s.is_error, result: String(s.result ?? '').slice(0, 6000) });
              else if (/search|code_execution|url_context/.test(s.type)) send({ type: 'step', kind: 'tool', name: s.type, args: s.arguments || s.code || s.queries || {} });
            }
            if (e.event_type === 'step.delta' && e.delta) {
              const d = e.delta, st = steps.get(e.index) || {};
              if (d.type === 'text' && st.type === 'model_output') send({ type: 'delta', text: d.text || '' });
              else if (d.type === 'thought_summary') send({ type: 'thought', text: d.content?.text || '' });
              else if (d.type === 'arguments_delta') { st.argText = (st.argText || '') + (d.partial_arguments || d.arguments || ''); }
            }
          }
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

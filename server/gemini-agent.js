// A small coding agent on Gemini (function calling): it can list, search, read and edit files — only inside one folder.
// Used as the backup builder for Requests OS updates when Claude Code and Codex can't (out of uses / down).
//   geminiAgent(prompt, { key, dir, model, maxTurns, onStep }) → final summary text
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const TOOLS = [{ functionDeclarations: [
  { name: 'list_files', description: 'List files and folders in a folder of the project (relative path, "" for the top).', parameters: { type: 'OBJECT', properties: { dir: { type: 'STRING' } } } },
  { name: 'grep', description: 'Search the project for a regular expression (like grep -rn). Returns "file:line: text" matches. Use it to find where to change things in big files.', parameters: { type: 'OBJECT', properties: { pattern: { type: 'STRING' }, path: { type: 'STRING', description: 'file or folder to search, relative ("" = everything)' } }, required: ['pattern'] } },
  { name: 'read_file', description: 'Read lines of a file (1-based, inclusive). At most 300 lines per call.', parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, start: { type: 'INTEGER' }, end: { type: 'INTEGER' } }, required: ['path'] } },
  { name: 'edit_file', description: 'Replace an exact piece of text in a file with new text. old_text must appear exactly once (copy it from read_file, without line numbers).', parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, old_text: { type: 'STRING' }, new_text: { type: 'STRING' } }, required: ['path', 'old_text', 'new_text'] } },
  { name: 'write_file', description: 'Create a new file (or replace a small one completely).', parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['path', 'content'] } },
] }];

export async function geminiAgent(prompt, { key, dir, model = 'gemini-pro-latest', maxTurns = 45, timeout = 30 * 60e3, onStep = () => {} } = {}) {
  if (!key) throw new Error('no Gemini key');
  const root = path.resolve(dir);
  const inside = p => { const f = path.resolve(root, String(p || '').replace(/^\/+/, '')); if (f !== root && !f.startsWith(root + path.sep)) throw new Error('That path is outside the project.'); if (/(^|\/)\.git(\/|$)/.test(path.relative(root, f))) throw new Error('Not allowed.'); return f; };
  const cut = (s, n = 12000) => s.length > n ? s.slice(0, n) + `\n… (${s.length - n} more characters cut)` : s;
  const tools = {
    list_files({ dir: d = '' }) { const f = inside(d); return fs.readdirSync(f, { withFileTypes: true }).filter(e => e.name !== '.git').slice(0, 300).map(e => e.name + (e.isDirectory() ? '/' : '')).join('\n'); },
    grep({ pattern, path: p = '' }) {
      const f = inside(p);
      try { return cut(execFileSync('grep', ['-rnIE', '-m', '40', '--exclude-dir=.git', '-e', String(pattern), f], { encoding: 'utf8', maxBuffer: 8e6, timeout: 30000 }).split('\n').map(l => l.startsWith(root) ? l.slice(root.length + 1) : l).map(l => l.length > 300 ? l.slice(0, 300) + '…' : l).slice(0, 120).join('\n')); }
      catch (e) { return e.status === 1 ? 'No matches.' : 'grep failed: ' + String(e.message).slice(0, 200); }
    },
    read_file({ path: p, start = 1, end }) {
      const lines = fs.readFileSync(inside(p), 'utf8').split('\n'), a = Math.max(1, start | 0), b = Math.min(lines.length, Math.max(a, (end | 0) || a + 199), a + 299);
      return `${p} lines ${a}-${b} of ${lines.length}:\n` + lines.slice(a - 1, b).map((l, i) => `${a + i}: ${l.length > 600 ? l.slice(0, 600) + '…' : l}`).join('\n');
    },
    edit_file({ path: p, old_text, new_text }) {
      const f = inside(p), s = fs.readFileSync(f, 'utf8'), n = s.split(String(old_text)).length - 1;
      if (!old_text || n === 0) throw new Error('old_text was not found — read the file again and copy the text exactly.');
      if (n > 1) throw new Error(`old_text appears ${n} times — include more surrounding text so it is unique.`);
      fs.writeFileSync(f, s.replace(String(old_text), () => String(new_text))); return 'Edited ' + p;
    },
    write_file({ path: p, content }) { const f = inside(p); if (fs.existsSync(f) && fs.statSync(f).size > 200000) throw new Error('That file is big: change it with edit_file.'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, String(content)); return 'Wrote ' + p; },
  };
  const contents = [{ role: 'user', parts: [{ text: prompt }] }], t0 = Date.now();
  for (let turn = 0; turn < maxTurns; turn++) {
    if (Date.now() - t0 > timeout) throw new Error('Gemini took too long');
    const body = JSON.stringify({ contents, tools: TOOLS, systemInstruction: { parts: [{ text: 'You are a careful software engineer working in a project folder through tools. Explore with grep/read_file before editing; make small exact edits; never invent file contents you have not read. When you are done, reply with a short plain-text summary (no tool call).' }] } });
    // busy models (503 / 429) are common: try again, moving down to faster models, with short pauses
    let r, j = {};
    for (let a = 0; a < 6; a++) {
      const m = [model, model, 'gemini-flash-latest', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-flash-latest'][a];
      r = await fetch(API + encodeURIComponent(m) + ':generateContent', { method: 'POST', signal: AbortSignal.timeout(180000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body });
      j = await r.json().catch(() => ({}));
      if (r.ok || ![429, 500, 503].includes(r.status)) break;
      await new Promise(ok => setTimeout(ok, [2000, 4000, 3000, 6000, 8000, 10000][a]));
    }
    if (!r.ok) throw new Error(j.error?.message || `Gemini error ${r.status}`);
    const content = j.candidates?.[0]?.content; if (!content || !content.parts) throw new Error('Gemini sent an empty reply');
    contents.push(content);
    const calls = content.parts.filter(p => p.functionCall);
    if (!calls.length) return content.parts.map(p => p.text || '').join('').trim() || 'Done.';
    const results = [];
    for (const c of calls) {
      const { name, args = {} } = c.functionCall; let out;
      try { if (!tools[name]) throw new Error('No tool named ' + name); out = tools[name](args); } catch (e) { out = 'ERROR: ' + e.message; }
      onStep(`${name} ${JSON.stringify(args).slice(0, 120)}`);
      results.push({ functionResponse: { name, response: { result: String(out) } } });
    }
    contents.push({ role: 'user', parts: results });
  }
  throw new Error('Gemini used too many steps');
}

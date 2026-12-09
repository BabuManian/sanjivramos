// Gemini (Google AI Studio API key) for the "Antigravity" Messages bot. Key: env GEMINI_API_KEY or <DATA>/.social/gemini-key.
import fs from 'node:fs';
import path from 'node:path';

export const GEMINI_MODEL = process.env.SJ_GEMINI_MODEL || 'gemini-flash-latest';
export function geminiKey(dir) {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  try { return fs.readFileSync(path.join(dir, 'gemini-key'), 'utf8').trim(); } catch { return ''; }
}
export function saveGeminiKey(dir, key) { fs.writeFileSync(path.join(dir, 'gemini-key'), key + '\n', { mode: 0o600 }); }

/** turns: [{role:'user'|'model', text}] → reply text */
export async function geminiText(key, system, turns, { timeout = 60000, model = GEMINI_MODEL } = {}) {
  const contents = [];
  for (const t of turns) {   // the API wants user/model to alternate, starting with user
    const role = t.role === 'model' ? 'model' : 'user';
    if (contents.length && contents.at(-1).role === role) contents.at(-1).parts[0].text += '\n\n' + t.text;
    else if (contents.length || role === 'user') contents.push({ role, parts: [{ text: t.text }] });
  }
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `Gemini error ${r.status}`);
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.thought ? '' : p.text || '').join('').trim();
    if (!text) throw new Error(j.promptFeedback?.blockReason ? `blocked (${j.promptFeedback.blockReason})` : 'empty reply');
    return text;
  } catch (e) { throw e.name === 'AbortError' ? new Error('Gemini took too long') : e; }
  finally { clearTimeout(timer); }
}

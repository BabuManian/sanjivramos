// Deletes the cache folders inside a Chromium profile (website cache, compiled code, GPU/shader caches, service-worker
// caches). Logins, cookies, bookmarks, history and extensions are NOT touched. Used when a browser closes so the
// phone's storage doesn't fill up again.
import fs from 'node:fs';
import path from 'node:path';

const NAMES = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GraphiteDawnCache', 'GrShaderCache', 'ShaderCache', 'CacheStorage', 'ScriptCache', 'component_crx_cache']);
/** Remove cache folders up to 3 levels deep in `dir`. Returns bytes freed (roughly). */
export function clearProfileCache(dir) {
  let freed = 0;
  const size = p => { let n = 0; try { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); n += e.isDirectory() ? size(q) : (fs.statSync(q).size || 0); } } catch {} return n; };
  const walk = (p, depth) => {
    let list; try { list = fs.readdirSync(p, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      const q = path.join(p, e.name);
      if (NAMES.has(e.name)) { freed += size(q); try { fs.rmSync(q, { recursive: true, force: true }); } catch {} }
      else if (depth < 3) walk(q, depth + 1);
    }
  };
  walk(dir, 0);
  return freed;
}
/** Same, a moment later and off the hot path (Chromium may still be writing as it exits). */
export function clearProfileCacheSoon(dir, isRunning = () => false, label = 'browser') {
  setTimeout(() => {
    if (isRunning()) return;   // it was opened again in the meantime
    const n = clearProfileCache(dir);
    if (n > 1e6) console.log(`[${label}] cleared ${Math.round(n / 1e6)} MB of cache in ${path.basename(dir)}`);
  }, 1500).unref();
}

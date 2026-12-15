/* Big Word — autocorrect (2026-12-11).
   Fixes typos to (1) an answer on the prompt's own list, (2) a common word from the whole answer bank,
   (3) a word from the 370k dictionary. Typo-aware scoring: swapped letters, neighbouring keys, doubled
   letters and vowel mix-ups cost less than other mistakes, and sound-alike spellings (elefant → elephant,
   fone → phone) match. A correctly spelled real word is only changed for an obvious one-key slip. */
(function (root) {
  'use strict';
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], POS = {};
  ROWS.forEach((r, y) => [...r].forEach((c, x) => POS[c] = [x + y * 0.5, y]));
  const near = (a, b) => { const p = POS[a], q = POS[b]; return !!p && !!q && Math.abs(p[0] - q[0]) <= 1.01 && Math.abs(p[1] - q[1]) <= 1; };
  const VOW = new Set('aeiouy');
  const subCost = (a, b) => a === b ? 0 : near(a, b) ? 0.5 : VOW.has(a) && VOW.has(b) ? 0.6 : 1;
  const SUB = new Float64Array(26 * 26); for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) SUB[i * 26 + j] = subCost(String.fromCharCode(97 + i), String.fromCharCode(97 + j));

  /** weighted edit distance (with swaps); returns > max as soon as it can't get under max */
  let R0 = new Float64Array(64), R1 = new Float64Array(64), R2 = new Float64Array(64);
  function dist(a, b, max) {
    const n = a.length, m = b.length;
    if (Math.abs(n - m) * 0.4 > max) return max + 1;
    if (m + 1 > R0.length) { R0 = new Float64Array(m + 8); R1 = new Float64Array(m + 8); R2 = new Float64Array(m + 8); }
    let p2 = R0, p1 = R1, cur = R2;
    p1[0] = 0; for (let j = 1; j <= m; j++) p1[j] = p1[j - 1] + ((j > 1 && b.charCodeAt(j - 1) === b.charCodeAt(j - 2)) ? 0.4 : 1);
    for (let i = 1; i <= n; i++) {
      const ca = a.charCodeAt(i - 1), pa = i > 1 ? a.charCodeAt(i - 2) : -1, delA = ca === pa ? 0.4 : 1;   // dropping a doubled letter is cheap
      cur[0] = p1[0] + delA; let best = cur[0];
      for (let j = 1; j <= m; j++) {
        const cb = b.charCodeAt(j - 1), pb = j > 1 ? b.charCodeAt(j - 2) : -1;
        let v = p1[j] + delA; const ins = cur[j - 1] + (cb === pb ? 0.4 : 1); if (ins < v) v = ins;
        const sub = p1[j - 1] + (ca === cb ? 0 : SUB[(ca - 97) * 26 + (cb - 97)] || 1); if (sub < v) v = sub;
        if (ca === pb && pa === cb && ca !== cb) { const sw = p2[j - 2] + 0.6; if (sw < v) v = sw; }   // swapped letters
        cur[j] = v; if (v < best) best = v;
      }
      if (best > max) return max + 1;
      const t = p2; p2 = p1; p1 = cur; cur = t;
    }
    return p1[m];
  }
  /** rough "how it sounds" key */
  function sound(s) {
    let t = s.toLowerCase().replace(/[^a-z]/g, '');
    if (!t) return '';
    t = t.replace(/^kn|^gn|^pn/, 'n').replace(/^wr/, 'r').replace(/^wh/, 'w').replace(/^x/, 's')
      .replace(/ph/g, 'f').replace(/gh(?=[^aeiou]|$)/g, '').replace(/ck/g, 'k').replace(/q(u)?/g, 'k').replace(/x/g, 'ks')
      .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/dg(?=[eiy])/g, 'j').replace(/tch/g, 'ch')
      .replace(/sch/g, 'sk').replace(/tion|sion|cion/g, 'shun').replace(/ture/g, 'cher').replace(/y/g, 'i').replace(/w(?=[^aeiou]|$)/g, '')
      .replace(/(.)\1+/g, '$1');
    const head = t[0], rest = t.slice(1).replace(/[aeiou]+/g, 'a').replace(/a$/, '').replace(/e$/, '');
    return (VOW.has(head) ? 'a' : head) + rest;
  }
  /** famous misspellings the distance score can't settle on its own */
  const KNOWN = { teh: 'the', wierd: 'weird', freind: 'friend', thier: 'their', alot: 'a lot', untill: 'until', tommorow: 'tomorrow', tommorrow: 'tomorrow',
    seperate: 'separate', occured: 'occurred', accomodate: 'accommodate', begining: 'beginning', beleive: 'believe', buisness: 'business',
    goverment: 'government', enviroment: 'environment', neccessary: 'necessary', wensday: 'wednesday', febuary: 'february', libary: 'library',
    probly: 'probably', suprise: 'surprise', truely: 'truly', concious: 'conscious', embarass: 'embarrass', existance: 'existence', foriegn: 'foreign',
    garantee: 'guarantee', harrass: 'harass', independant: 'independent', judgement: 'judgment', knowlege: 'knowledge', mispell: 'misspell',
    noticable: 'noticeable', posession: 'possession', publically: 'publicly', recomend: 'recommend', rythm: 'rhythm', tounge: 'tongue', wether: 'weather',
    pinapple: 'pineapple', brocoli: 'broccoli', spagetti: 'spaghetti', bannana: 'banana', avacado: 'avocado', choclate: 'chocolate', sandwhich: 'sandwich',
    dinosuar: 'dinosaur', dinasour: 'dinosaur', ostritch: 'ostrich', cheeta: 'cheetah', jiraffe: 'giraffe', pengiun: 'penguin', resturant: 'restaurant' };
  const limit = n => n <= 3 ? 0.6 : n <= 5 ? 1 : n <= 8 ? 1.6 : n <= 12 ? 2.2 : 3;

  /**
   * make({ dict: Set|null, vocab: Iterable<string> }) → { fix(word, answers) , dist, sound }
   * answers: the prompt's answer list (display strings). Returns the corrected text, or null.
   */
  function make(opt) {
    const dict = opt.dict || null;
    const VOCAB = new Set(); for (const w of opt.vocab || []) for (const x of String(w).toLowerCase().split(/[^a-z]+/)) if (x.length >= 3) VOCAB.add(x);
    const inDict = w => !!dict && (dict.has(w) || (w.endsWith('s') && dict.has(w.slice(0, -1))));
    const common = w => VOCAB.has(w) || (w.endsWith('s') && VOCAB.has(w.slice(0, -1)));
    const flat = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
    const words = s => String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    const mask = w => { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97); return m; };
    const pop = x => { x -= (x >> 1) & 0x55555555; x = (x & 0x33333333) + ((x >> 2) & 0x33333333); return (((x + (x >> 4)) & 0xF0F0F0F) * 0x1010101) >> 24; };
    /** typo score with sound-alike bonus; Infinity when too far */
    /** typo score; words that sound the same (fone → phone, elefant → elephant) get a lower score */
    function score(c, t, st, lim, cs) {
      const d = dist(c, t, st ? lim + 1.2 : lim);
      if (d > lim + 1.2) return Infinity;
      if (st && d > 0.4 && (cs || sound(c)) === st) return 0.2 + d * 0.3;
      return d <= lim ? d : Infinity;
    }
    const SIDX = new Map(); for (const w of VOCAB) { const k = sound(w); if (k.length < 3) continue; let a = SIDX.get(k); if (!a) SIDX.set(k, a = []); a.push(w); }
    const cache = new WeakMap();
    function listInfo(answers) {
      let r = cache.get(answers); if (r) return r;
      r = answers.map(a => ({ a, f: flat(a), s: sound(a) })); r.set = new Set(r.map(x => x.f)); cache.set(answers, r); return r;
    }
    // word pools as flat arrays with letter masks (quick skip of hopeless words)
    const VB = new Map(); for (const w of VOCAB) { let a = VB.get(w.length); if (!a) VB.set(w.length, a = { w: [], m: [] }); a.w.push(w); a.m.push(mask(w)); }
    let DB = null;
    const dbuckets = () => {
      if (DB || !dict || !dict.size) return DB;
      DB = new Map(); for (const w of dict) { if (w.length < 3 || w.length > 24 || !/^[a-z]+$/.test(w)) continue; const k = w[0] + w.length; let a = DB.get(k); if (!a) DB.set(k, a = { w: [], m: [] }); a.w.push(w); a.m.push(mask(w)); }
      return DB;
    };
    function scan(bucket, t, tm, lim, best, bonus) {
      if (!bucket) return best;
      const maxBits = Math.ceil(lim / 0.5) + 2, W = bucket.w, M = bucket.m;
      for (let i = 0; i < W.length; i++) {
        if (pop(M[i] ^ tm) > maxBits) continue;
        const c = W[i]; if (c === t) continue;
        const e = score(c, t, '', lim) - bonus;
        if (e < best.e || (e === best.e && best.w && Math.abs(c.length - t.length) < Math.abs(best.w.length - t.length))) { best.e = e; best.w = c; }
      }
      return best;
    }
    /** best replacement for one unknown token: common words win small ties over dictionary words */
    function fixWord(t, lim) {
      const st = t.length >= 3 ? sound(t) : '', tm = mask(t), best = { e: Infinity, w: null }, r = Math.ceil(lim / 0.4);
      for (const c of (st.length >= 3 && SIDX.get(st)) || []) { const e = score(c, t, st, lim, st); if (e < best.e) { best.e = e; best.w = c; } }
      for (let L = Math.max(3, t.length - r); L <= t.length + r; L++) scan(VB.get(L), t, tm, lim, best, 0.45);
      const B = t.length >= 4 && dbuckets();
      if (B) {
        const rr = Math.min(2, Math.ceil(lim));
        for (let L = t.length - rr; L <= t.length + rr; L++) scan(B.get(t[0] + L), t, tm, lim, best, 0);
        if (best.e > 0.6) {   // nothing close with the same first letter: maybe the first letter is the typo
          const firsts = new Set([t[1]]); for (const c in POS) if (near(c, t[0])) firsts.add(c); firsts.delete(t[0]);
          const l2 = Math.min(lim, Math.max(1, best.e === Infinity ? lim : best.e)), r2 = Math.min(1, Math.ceil(l2));
          for (const f of firsts) for (let L = t.length - r2; L <= t.length + r2; L++) scan(B.get(f + L), t, tm, l2, best, 0);
        }
      }
      return best.w;
    }
    function fix(raw, answers) {
      const f = flat(raw); if (f.length < 3) return null;
      const L = listInfo(answers || []);
      if (L.set.has(f) || L.set.has(f.replace(/s$/, '')) || L.set.has(f.replace(/es$/, '')) || L.set.has(f.replace(/ies$/, 'y'))) return null;
      // well-known misspellings first (whole entry, or word by word)
      { const t0 = words(raw); if (t0.some(w => KNOWN[w])) { const k = t0.map(w => KNOWN[w] || w).join(' '), kf = flat(k);
        const hit = L.find(x => x.f === kf); return hit ? hit.a : k; } }
      const toks = words(raw);
      // "real": every word is a common word → only an obvious one-key slip gets changed;
      // words only in the big dictionary (often obscure, like "fone") can still be fixed to a close common word
      const real = toks.length > 0 && toks.every(common), rare = !real && toks.length > 0 && toks.every(w => common(w) || inDict(w));
      // 1) the prompt's own answers (spaces ignored, so "icecream" → "ice cream")
      const lim = real ? 0.6 : rare ? 1 : limit(f.length), st = real || f.length < 3 ? '' : sound(f);
      let best = null, be = Infinity;
      for (const x of L) { const e = score(x.f, f, st, lim, x.s); if (e < be || (e === be && best && x.f.length > best.f.length)) { be = e; best = x; } }
      if (best) return best.a;
      if (real) return null;
      // 2) word by word
      let changed = false;
      const out = toks.map(t => {
        if (t.length < 3 || common(t)) return t;
        const c = fixWord(t, inDict(t) ? 0.7 : Math.min(limit(t.length), 2.2));
        if (c && c !== t) { changed = true; return c; } return t;
      });
      return changed ? out.join(' ') : null;
    }
    return { fix, dist, sound };
  }
  root.BWAuto = { make, dist, sound };
  if (typeof module !== 'undefined') module.exports = root.BWAuto;
})(typeof window !== 'undefined' ? window : globalThis);

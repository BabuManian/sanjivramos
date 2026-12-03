/* SanjivramOffice Impress — PowerPoint (.pptx) importer.
   Turns a .pptx into an Impress deck, resolving what PowerPoint inherits:
   theme colours (clrMap, lumMod/lumOff/tint/shade/alpha), theme fonts, slide → layout → master
   backgrounds (solid, gradient, picture), placeholder positions and text styles (master txStyles,
   placeholder lstStyles, bodyPr insets/anchor/autofit), bullets, spacing, shape geometry (preset +
   custom), outlines, shadows, pictures with crops, tables, slide numbers, notes, transitions and
   entrance animations.
   Units: slide width is mapped to W px (default 960), so 1 EMU = W / slideWidth px. */
(() => {
'use strict';
const K = window.Kit, A = K.attr, kid = K.kid, kids = K.kids, all = K.all, esc = K.esc;
const NUM = v => v == null ? null : +v;

window.PptxImport = async (buf, name, opt = {}) => {
  const W = opt.W || 960;
  const files = await K.unzip(buf);
  if (!files.has('ppt/presentation.xml')) throw new Error('No presentation inside — is it really a .pptx?');
  const xmlCache = new Map(), relCache = new Map();
  const X = p => { if (!xmlCache.has(p)) { const f = files.get(p); xmlCache.set(p, f ? K.xml(f) : null); } return xmlCache.get(p); };
  const relsOf = p => { if (!relCache.has(p)) { const i = p.lastIndexOf('/'); relCache.set(p, K.rels(files, p.slice(0, i) + '/_rels/' + p.slice(i + 1) + '.rels')); } return relCache.get(p); };
  const relOfType = (p, t) => { const r = Object.values(relsOf(p)).find(r => r.type.endsWith('/' + t)); return r ? K.resolve(p, r.target) : null; };

  const pres = X('ppt/presentation.xml');
  const sz = all(pres, 'sldSz')[0], CX = +A(sz, 'cx') || 12192000, CY = +A(sz, 'cy') || 6858000;
  const k = W / CX, H = Math.round(CY * k);
  const px = v => v * k;                 // EMU → px
  const PT = 12700 * k;                  // 1 pt in px
  const r2 = v => Math.round(v * 100) / 100;

  // ---------- media (stored once per deck, referenced as "m:<name>") ----------
  const media = {};
  const mediaRef = (part, rid) => {
    const r = relsOf(part)[rid]; if (!r || r.mode === 'External') return null;
    const p = K.resolve(part, r.target), d = files.get(p); if (!d) return null;
    const key = p.split('/').pop();
    if (!media[key]) {
      let mime = K.mimeOf(p);
      if (/\.(emf|wmf|tiff?)$/i.test(p)) return null;          // browsers can't draw these
      media[key] = `data:${mime};base64,${K.b64(d)}`;
    }
    return 'm:' + key;
  };

  // ---------- theme ----------
  const firstMaster = (() => { const id = all(pres, 'sldMasterId')[0]; const r = id && relsOf('ppt/presentation.xml')[K.rid(id)]; return r ? K.resolve('ppt/presentation.xml', r.target) : null; })();
  const themeCache = new Map();
  const themeOf = masterPath => {
    const tp = masterPath && relOfType(masterPath, 'theme'); if (themeCache.has(tp)) return themeCache.get(tp);
    const th = { clr: {}, major: 'Calibri Light', minor: 'Calibri', fills: [], lines: [], bgFills: [], doc: null };
    const d = tp && X(tp);
    if (d) {
      th.doc = d;
      const cs = all(d, 'clrScheme')[0];
      if (cs) for (const c of cs.children) { const v = kid(c, 'srgbClr'), s = kid(c, 'sysClr'); th.clr[c.localName] = (A(v, 'val') || A(s, 'lastClr') || (A(s, 'val') === 'window' ? 'FFFFFF' : '000000')).toUpperCase(); }
      const fs = all(d, 'fontScheme')[0];
      if (fs) { th.major = A(kid(kid(fs, 'majorFont'), 'latin'), 'typeface') || th.major; th.minor = A(kid(kid(fs, 'minorFont'), 'latin'), 'typeface') || th.minor; }
      const fm = all(d, 'fmtScheme')[0];
      if (fm) { th.fills = [...(kid(fm, 'fillStyleLst') || { children: [] }).children]; th.lines = [...(kid(fm, 'lnStyleLst') || { children: [] }).children]; th.bgFills = [...(kid(fm, 'bgFillStyleLst') || { children: [] }).children]; }
    }
    themeCache.set(tp, th); return th;
  };

  // ---------- colours ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const rgb2hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
  const hsl2rgb = (h, s, l) => { if (!s) return [l, l, l]; const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)]; };
  // ctx: { th, map (clrMap), ph (placeholder colour for style refs) } → {r,g,b,a} or null
  const colorRaw = (el, ctx) => {
    if (!el) return null;
    let c = null, mod = null;
    for (const n of el.children) {
      const ln = n.localName; mod = n;
      if (ln === 'srgbClr') c = A(n, 'val');
      else if (ln === 'schemeClr') { let v = A(n, 'val'); if (v === 'phClr') { if (ctx.ph) { const p = ctx.ph; c = p.hex; if (p.a != null) mod = n; } } else { v = (ctx.map && ctx.map[v]) || { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[v] || v; c = ctx.th.clr[v]; } }
      else if (ln === 'sysClr') c = A(n, 'lastClr') || (A(n, 'val') === 'window' ? 'FFFFFF' : '000000');
      else if (ln === 'prstClr') c = ({ black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080' })[A(n, 'val')] || '000000';
      else if (ln === 'scrgbClr') c = [A(n, 'r'), A(n, 'g'), A(n, 'b')].map(v => Math.round(clamp(+v / 1e5) * 255).toString(16).padStart(2, '0')).join('');
      else if (ln === 'hslClr') { const [r, g, b] = hsl2rgb(+A(n, 'hue') / 21600000, +A(n, 'sat') / 1e5, +A(n, 'lum') / 1e5); c = [r, g, b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); }
      else continue;
      break;
    }
    if (!c) return null;
    let r = parseInt(c.substr(0, 2), 16) / 255, g = parseInt(c.substr(2, 2), 16) / 255, b = parseInt(c.substr(4, 2), 16) / 255, a = 1;
    if (mod) for (const m of mod.children) {
      const v = +A(m, 'val') / 1e5;
      switch (m.localName) {
        case 'alpha': a = v; break;
        case 'alphaMod': a *= v; break;
        case 'alphaOff': a += v; break;
        case 'tint': [r, g, b] = [r, g, b].map(x => x + (1 - x) * (1 - v)); break;
        case 'shade': [r, g, b] = [r, g, b].map(x => x * v); break;
        case 'lumMod': case 'lumOff': case 'satMod': case 'satOff': case 'hueMod': case 'hueOff': {
          let [hh, s, l] = rgb2hsl(r, g, b);
          if (m.localName === 'lumMod') l *= v; else if (m.localName === 'lumOff') l += v; else if (m.localName === 'satMod') s *= v; else if (m.localName === 'satOff') s += v; else if (m.localName === 'hueMod') hh *= v; else hh += +A(m, 'val') / 21600000;
          [r, g, b] = hsl2rgb(((hh % 1) + 1) % 1, clamp(s), clamp(l)); break;
        }
        case 'inv': [r, g, b] = [1 - r, 1 - g, 1 - b]; break;
        case 'gray': { const y = .3 * r + .59 * g + .11 * b; r = g = b = y; break; }
        case 'comp': { const [hh, s, l] = rgb2hsl(r, g, b); [r, g, b] = hsl2rgb((hh + .5) % 1, s, l); break; }
      }
    }
    if (ctx.ph && ctx.ph.a != null && el.querySelector && [...el.children].some(n => n.localName === 'schemeClr' && A(n, 'val') === 'phClr')) a *= ctx.ph.a;
    return { r: Math.round(clamp(r) * 255), g: Math.round(clamp(g) * 255), b: Math.round(clamp(b) * 255), a: clamp(a) };
  };
  const css = c => !c ? null : c.a >= .999 ? '#' + [c.r, c.g, c.b].map(v => v.toString(16).padStart(2, '0')).join('') : `rgba(${c.r},${c.g},${c.b},${r2(c.a)})`;
  const colorOf = (el, ctx) => css(colorRaw(el, ctx));
  const hexOf = c => c && [c.r, c.g, c.b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();

  // ---------- fills ----------
  // returns { fill: css | 'none', grad, img } or null if no fill element present
  const fillOf = (spPr, ctx, part) => {
    if (!spPr) return null;
    for (const n of spPr.children) {
      const ln = n.localName;
      if (ln === 'noFill') return { fill: 'none' };
      if (ln === 'solidFill') return { fill: colorOf(n, ctx) || 'none' };
      if (ln === 'gradFill') return gradOf(n, ctx);
      if (ln === 'blipFill') { const b = kid(n, 'blip'); const src = b && mediaRef(part, K.rid(b) || A(b, 'embed')); return src ? { fill: 'none', img: src, imgOp: alphaFix(b) } : { fill: 'none' }; }
      if (ln === 'pattFill') return { fill: colorOf(kid(n, 'fgClr'), ctx) || 'none' };
      if (ln === 'grpFill') return { fill: 'grp' };
    }
    return null;
  };
  const alphaFix = b => { const am = b && kid(b, 'alphaModFix'); return am ? +A(am, 'amt') / 1e5 : null; };
  const gradOf = (n, ctx) => {
    const stops = all(kid(n, 'gsLst'), 'gs').map(g => [+A(g, 'pos') / 1000, colorOf(g, ctx) || 'transparent']).sort((a, b) => a[0] - b[0]);
    if (!stops.length) return { fill: 'none' };
    const lin = kid(n, 'lin'), path = kid(n, 'path');
    const grad = { stops, ang: lin ? +A(lin, 'ang') / 60000 : 90, radial: !!path };
    return { fill: stops[0][1], grad };
  };
  const gradCss = g => g.radial ? `radial-gradient(circle at 50% 50%,${g.stops.map(s => `${s[1]} ${r2(s[0])}%`).join(',')})` : `linear-gradient(${r2(g.ang + 90)}deg,${g.stops.map(s => `${s[1]} ${r2(s[0])}%`).join(',')})`;
  const styleFill = (idx, ctx, refEl, part) => {   // fillRef idx → theme fill styles
    const i = +idx; if (!i) return { fill: 'none' };
    const ph = colorRaw(refEl, ctx); const c2 = { ...ctx, ph: ph && { hex: hexOf(ph), a: ph.a } };
    const lst = i >= 1001 ? ctx.th.bgFills : ctx.th.fills, el = lst[(i >= 1001 ? i - 1001 : i - 1)] || lst[lst.length - 1];
    if (!el) return { fill: css(ph) || 'none' };
    const wrap = { children: [el] }; return fillOf(wrap, c2, part) || { fill: css(ph) || 'none' };
  };

  // ---------- backgrounds ----------
  const bgOf = (doc, ctx, part) => {
    const bg = all(doc, 'bg')[0]; if (!bg) return null;
    const pr = kid(bg, 'bgPr');
    if (pr) {
      const f = fillOf(pr, ctx, part); if (!f) return null;
      if (f.img) return `url(${f.img}) center/100% 100% no-repeat`;
      if (f.grad) return gradCss(f.grad);
      return f.fill === 'none' ? '#ffffff' : f.fill;
    }
    const ref = kid(bg, 'bgRef');
    if (ref) { const f = styleFill(A(ref, 'idx'), ctx, ref, part); if (f.img) return `url(${f.img}) center/100% 100% no-repeat`; if (f.grad) return gradCss(f.grad); return f.fill === 'none' ? '#ffffff' : f.fill; }
    return null;
  };

  // ---------- outlines and effects ----------
  const lineOf = (spPr, ctx, styleEl) => {
    let ln = spPr && kid(spPr, 'ln'), out = null;
    const refLn = styleEl && kid(styleEl, 'lnRef');
    if (refLn && +A(refLn, 'idx')) {
      const c = colorRaw(refLn, ctx), th = ctx.th.lines[+A(refLn, 'idx') - 1];
      out = { line: css(c), lw: th && A(th, 'w') ? Math.max(.5, px(+A(th, 'w'))) : 1 };
      if (th) { const sf = kid(th, 'solidFill'); if (sf && !kid(sf, 'schemeClr')) out.line = colorOf(sf, ctx) || out.line; }
    }
    if (!ln) return out;
    if (kid(ln, 'noFill')) return null;
    const w = A(ln, 'w'); out = out || { line: null, lw: 1 };
    if (w != null) out.lw = Math.max(.5, px(+w)); else if (!refLn) out.lw = Math.max(.5, px(9525));
    const sf = kid(ln, 'solidFill'), gf = kid(ln, 'gradFill');
    if (sf) out.line = colorOf(sf, ctx); else if (gf) out.line = gradOf(gf, ctx).fill;
    if (!out.line) return null;
    const dash = A(kid(ln, 'prstDash'), 'val'); if (dash && dash !== 'solid') out.dash = /dot/i.test(dash) && !/dash/i.test(dash) ? 'o' : 'd';
    const he = kid(ln, 'headEnd'), te = kid(ln, 'tailEnd');
    if (he && A(he, 'type') && A(he, 'type') !== 'none') out.head = A(he, 'type');
    if (te && A(te, 'type') && A(te, 'type') !== 'none') out.tail = A(te, 'type');
    return out;
  };
  const shadowOf = (spPr, ctx, styleEl) => {
    let eff = spPr && kid(spPr, 'effectLst');
    if (!eff && styleEl) { const er = kid(styleEl, 'effectRef'); const i = er && +A(er, 'idx'); if (i && ctx.th.doc) { const es = all(all(ctx.th.doc, 'effectStyleLst')[0], 'effectStyle')[i - 1]; eff = es && kid(es, 'effectLst'); } }
    const sh = eff && kid(eff, 'outerShdw'); if (!sh) return null;
    const c = colorOf(sh, ctx) || 'rgba(0,0,0,.4)', blur = px(+A(sh, 'blurRad') || 0), dist = px(+A(sh, 'dist') || 0), dir = (+A(sh, 'dir') || 0) / 60000 * Math.PI / 180;
    return `drop-shadow(${r2(Math.cos(dir) * dist)}px ${r2(Math.sin(dir) * dist)}px ${r2(blur / 2)}px ${c})`;
  };

  // ---------- geometry ----------
  const PRESETS = new Set(['rect', 'roundRect', 'ellipse', 'triangle', 'rtTriangle', 'diamond', 'parallelogram', 'trapezoid', 'pentagon', 'hexagon', 'octagon', 'star4', 'star5', 'star6', 'rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'leftRightArrow', 'homePlate', 'chevron', 'plus', 'line', 'straightConnector1', 'snip1Rect', 'round1Rect', 'round2SameRect', 'flowChartProcess', 'flowChartDecision', 'flowChartTerminator', 'flowChartAlternateProcess', 'donut', 'heart', 'cloud', 'teardrop', 'frame', 'wedgeRectCallout', 'wedgeRoundRectCallout', 'blockArc', 'arc', 'can', 'cube', 'bracePair', 'bracketPair']);
  const adjOf = (geom, name, def) => { const g = geom && all(kid(geom, 'avLst'), 'gd').find(g => A(g, 'name') === name); const m = g && /val\s+(-?\d+)/.exec(A(g, 'fmla') || ''); return m ? +m[1] : def; };
  const custPath = (geom, w, h) => {   // custGeom → SVG path in box units
    let d = '';
    for (const p of all(kid(geom, 'pathLst'), 'path')) {
      const pw = +A(p, 'w') || w / k, ph = +A(p, 'h') || h / k, sx = w / pw, sy = h / ph;
      let cx = 0, cy = 0;
      const pt = n => [+A(n, 'x') * sx, +A(n, 'y') * sy];
      for (const c of p.children) {
        const pts = all(c, 'pt').map(pt);
        if (c.localName === 'moveTo') { [cx, cy] = pts[0]; d += `M${r2(cx)} ${r2(cy)}`; }
        else if (c.localName === 'lnTo') { [cx, cy] = pts[0]; d += `L${r2(cx)} ${r2(cy)}`; }
        else if (c.localName === 'cubicBezTo') { d += 'C' + pts.map(q => `${r2(q[0])} ${r2(q[1])}`).join(' '); [cx, cy] = pts[2]; }
        else if (c.localName === 'quadBezTo') { d += 'Q' + pts.map(q => `${r2(q[0])} ${r2(q[1])}`).join(' '); [cx, cy] = pts[1]; }
        else if (c.localName === 'arcTo') {
          const wR = +A(c, 'wR') * sx, hR = +A(c, 'hR') * sy, st = +A(c, 'stAng') / 60000 * Math.PI / 180, sw = +A(c, 'swAng') / 60000 * Math.PI / 180;
          const ox = cx - wR * Math.cos(st), oy = cy - hR * Math.sin(st), ex = ox + wR * Math.cos(st + sw), ey = oy + hR * Math.sin(st + sw);
          d += `A${r2(wR)} ${r2(hR)} 0 ${Math.abs(sw) > Math.PI ? 1 : 0} ${sw > 0 ? 1 : 0} ${r2(ex)} ${r2(ey)}`; cx = ex; cy = ey;
        } else if (c.localName === 'close') d += 'Z';
      }
    }
    return d;
  };

  // ---------- text styles ----------
  // A "level style" is a plain object: {sz, b, i, u, color, font, algn, marL, indent, bu, buFont, buClr, buSz, lnSpc, spcBef, spcAft, caps}
  const lvlStyle = (pPr, ctx) => {
    const s = {}; if (!pPr) return s;
    const al = A(pPr, 'algn'); if (al) s.algn = al;
    if (A(pPr, 'marL') != null) s.marL = px(+A(pPr, 'marL'));
    if (A(pPr, 'indent') != null) s.indent = px(+A(pPr, 'indent'));
    for (const n of pPr.children) {
      const ln = n.localName;
      if (ln === 'buNone') s.bu = { none: true };
      else if (ln === 'buChar') s.bu = { char: A(n, 'char') };
      else if (ln === 'buAutoNum') s.bu = { auto: A(n, 'type') || 'arabicPeriod', start: +A(n, 'startAt') || 1 };
      else if (ln === 'buFont') s.buFont = A(n, 'typeface');
      else if (ln === 'buClr') s.buClr = colorOf(n, ctx);
      else if (ln === 'buSzPct') s.buSz = +A(n, 'val') / 1e5;
      else if (ln === 'lnSpc' || ln === 'spcBef' || ln === 'spcAft') {
        const pc = kid(n, 'spcPct'), pt = kid(n, 'spcPts');
        s[ln] = pc ? { pct: +A(pc, 'val') / 1e5 } : pt ? { px: +A(pt, 'val') / 100 * PT } : undefined;
      } else if (ln === 'defRPr') Object.assign(s, runStyle(n, ctx));
    }
    return s;
  };
  const runStyle = (rPr, ctx) => {
    const s = {}; if (!rPr) return s;
    if (A(rPr, 'sz')) s.sz = +A(rPr, 'sz') / 100;
    if (A(rPr, 'b') != null) s.b = A(rPr, 'b') === '1' || A(rPr, 'b') === 'true';
    if (A(rPr, 'i') != null) s.i = A(rPr, 'i') === '1' || A(rPr, 'i') === 'true';
    if (A(rPr, 'u') != null) s.u = A(rPr, 'u') !== 'none';
    if (A(rPr, 'strike') != null) s.strike = A(rPr, 'strike') !== 'noStrike';
    if (A(rPr, 'cap') != null) s.caps = A(rPr, 'cap');
    if (A(rPr, 'baseline') != null) s.base = +A(rPr, 'baseline') / 1000;
    if (A(rPr, 'spc') != null) s.spc = +A(rPr, 'spc') / 100 * PT;
    for (const n of rPr.children) {
      const ln = n.localName;
      if (ln === 'solidFill') s.color = colorOf(n, ctx);
      else if (ln === 'gradFill') s.color = gradOf(n, ctx).fill;
      else if (ln === 'noFill') s.color = 'transparent';
      else if (ln === 'latin') s.font = A(n, 'typeface');
      else if (ln === 'highlight') s.hl = colorOf(n, ctx);
      else if (ln === 'hlinkClick') s.link = n;
    }
    return s;
  };
  const listStyle = (lst, ctx) => { const o = {}; if (!lst) return o; for (const n of lst.children) { const m = /^lvl(\d)pPr$/.exec(n.localName); if (m) o[+m[1] - 1] = lvlStyle(n, ctx); else if (n.localName === 'defPPr') o.def = lvlStyle(n, ctx); } return o; };
  const bodyOf = bp => {
    const b = {}; if (!bp) return b;
    for (const [a, key] of [['lIns', 'l'], ['tIns', 't'], ['rIns', 'r'], ['bIns', 'b']]) if (A(bp, a) != null) b[key] = px(+A(bp, a));
    if (A(bp, 'anchor')) b.anchor = A(bp, 'anchor');
    if (A(bp, 'wrap')) b.wrap = A(bp, 'wrap');
    if (A(bp, 'vert')) b.vert = A(bp, 'vert');
    if (A(bp, 'anchorCtr')) b.anchorCtr = A(bp, 'anchorCtr') === '1';
    const na = kid(bp, 'normAutofit'); if (na) { b.scale = A(na, 'fontScale') ? +A(na, 'fontScale') / 1e5 : 1; b.lnRed = A(na, 'lnSpcReduction') ? +A(na, 'lnSpcReduction') / 1e5 : 0; }
    if (kid(bp, 'noAutofit')) { b.scale = 1; b.lnRed = 0; }
    return b;
  };

  // per master: text styles and placeholder maps
  const masterCache = new Map(), layoutCache = new Map();
  const clrMapOf = el => { const m = {}; if (el) for (const a of el.attributes) m[a.localName] = a.value; return m; };
  const phKey = ph => ({ type: A(ph, 'type') || 'body', idx: A(ph, 'idx') });
  const phsOf = (doc, ctx) => {
    const list = [];
    if (!doc) return list;
    for (const sp of all(doc, 'sp')) {
      const ph = all(kid(sp, 'nvSpPr'), 'ph')[0]; if (!ph) continue;
      const spPr = kid(sp, 'spPr'), tb = kid(sp, 'txBody');
      list.push({ ...phKey(ph), sp, xf: all(spPr, 'xfrm')[0] || null, spPr, lst: listStyle(tb && kid(tb, 'lstStyle'), ctx), body: bodyOf(tb && kid(tb, 'bodyPr')), style: kid(sp, 'style') });
    }
    return list;
  };
  const findPh = (list, key) => {
    if (!list) return null;
    const norm = t => t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' ? 'body' : t;
    return (key.idx != null && list.find(p => p.idx === key.idx && (p.type === key.type || norm(p.type) === norm(key.type) || key.type === 'body' || p.type === 'body')))
      || list.find(p => p.type === key.type) || list.find(p => norm(p.type) === norm(key.type))
      || (key.idx != null && list.find(p => p.idx === key.idx)) || null;
  };
  const masterOf = mPath => {
    if (masterCache.has(mPath)) return masterCache.get(mPath);
    const doc = X(mPath), th = themeOf(mPath), map = clrMapOf(all(doc, 'clrMap')[0]), ctx = { th, map };
    const tx = all(doc, 'txStyles')[0];
    const m = { path: mPath, doc, th, map, ctx, phs: phsOf(doc, ctx),
      title: listStyle(tx && kid(tx, 'titleStyle'), ctx), body: listStyle(tx && kid(tx, 'bodyStyle'), ctx), other: listStyle(tx && kid(tx, 'otherStyle'), ctx) };
    masterCache.set(mPath, m); return m;
  };
  const layoutOf = lPath => {
    if (layoutCache.has(lPath)) return layoutCache.get(lPath);
    const doc = X(lPath), mPath = relOfType(lPath, 'slideMaster') || firstMaster, m = masterOf(mPath);
    const ov = all(doc, 'overrideClrMapping')[0], map = ov ? clrMapOf(ov) : m.map, ctx = { th: m.th, map };
    const l = { path: lPath, doc, m, map, ctx, phs: phsOf(doc, ctx), showMaster: A(all(doc, 'sldLayout')[0] || doc.documentElement, 'showMasterSp') !== '0' };
    layoutCache.set(lPath, l); return l;
  };
  const defText = listStyle(all(pres, 'defaultTextStyle')[0], { th: themeOf(firstMaster), map: firstMaster ? masterOf(firstMaster).map : {} });

  const fontName = (f, th) => !f ? null : f === '+mj-lt' || f === '+mj-ea' ? th.major : f === '+mn-lt' || f === '+mn-ea' ? th.minor : f;
  const fonts = new Set();
  const WING = { '§': '■', 'Ø': '➢', 'ü': '✓', 'q': '❑', 'v': '❖', 'Ü': '➔', 'l': '●', 'n': '■', 'o': '□', 'p': '◆', 'u': '◆', 'à': '➔', 'ð': '⇨', 'Ł': '–' };
  const NUMS = { arabicPeriod: ['decimal', '.'], arabicParenR: ['decimal', ')'], arabicPlain: ['decimal', ''], alphaLcPeriod: ['lower-alpha', '.'], alphaUcPeriod: ['upper-alpha', '.'], alphaLcParenR: ['lower-alpha', ')'], alphaUcParenR: ['upper-alpha', ')'], romanLcPeriod: ['lower-roman', '.'], romanUcPeriod: ['upper-roman', '.'] };

  // Text body → { html, base } where base = the element's default run style
  const textOf = (tb, chain, ctx, opts) => {
    // chain: array of lstStyle objects from lowest to highest priority
    const levelStyle = lvl => { const o = {}; for (const ls of chain) { if (ls.def) Object.assign(o, ls.def); if (ls[lvl]) Object.assign(o, ls[lvl]); } return o; };
    const scale = opts.scale || 1, lnRed = opts.lnRed || 0;
    const paras = kids(tb, 'p');
    let base = null, html = '', listOpen = null, autoN = {};
    const close = () => { if (listOpen) { html += `</${listOpen.tag}>`; listOpen = null; } };
    const spacing = (sp, fsz) => !sp ? 0 : sp.px != null ? sp.px : sp.pct * fsz * 1.2;
    for (const p of paras) {
      const pPr = kid(p, 'pPr'), lvl = +A(pPr, 'lvl') || 0;
      const st = { ...levelStyle(lvl), ...lvlStyle(pPr, ctx) };
      const endR = runStyle(kid(p, 'endParaRPr'), ctx);
      const runs = [];
      for (const r of p.children) {
        const ln = r.localName;
        if (ln === 'br') { runs.push({ br: true, s: { ...st, ...runStyle(kid(r, 'rPr'), ctx) } }); continue; }
        if (ln !== 'r' && ln !== 'fld') continue;
        const t = kid(r, 't'); let text = t ? t.textContent : '';
        if (ln === 'fld') { const ty = A(r, 'type') || ''; if (/slidenum/i.test(ty)) text = String(opts.num); else if (/datetime/.test(ty)) text = new Date().toLocaleDateString(); }
        runs.push({ text, s: { ...st, ...runStyle(kid(r, 'rPr'), ctx) } });
      }
      const first = runs.find(r => !r.br) || { s: { ...st, ...endR } };
      const fsz = (first.s.sz || 18) * scale * PT;
      if (!base && runs.some(r => !r.br && r.text.trim())) base = { ...first.s };
      // paragraph style
      const al = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[st.algn] || 'left';
      let lh = 1.2;
      if (st.lnSpc) lh = st.lnSpc.px != null ? null : st.lnSpc.pct * 1.2;
      if (lh && lnRed) lh = Math.max(.6, lh - lnRed * 1.2);
      const pcss = [`text-align:${al}`];
      if (lh) pcss.push(`line-height:${r2(lh)}`); else pcss.push(`line-height:${r2(st.lnSpc.px)}px`);
      const sb = spacing(st.spcBef, fsz), sa = spacing(st.spcAft, fsz);
      pcss.push(`margin:${r2(sb)}px 0 ${r2(sa)}px`);
      const marL = st.marL || 0, ind = st.indent || 0;
      const bu = st.bu && !st.bu.none && runs.some(r => !r.br && r.text.length) ? st.bu : null;
      // runs → html
      const runHtml = r => {
        if (r.br) return '<br>';
        const s = r.s, c = [];
        const font = fontName(s.font, ctx.th); if (font) fonts.add(font);
        c.push(`font-size:${r2((s.sz || 18) * scale * PT)}px`);
        if (font) c.push(`font-family:'${font.replace(/'/g, '')}'`);
        if (s.color) c.push(`color:${s.color}`);
        if (s.hl) c.push(`background:${s.hl}`);
        if (s.caps === 'all') c.push('text-transform:uppercase'); else if (s.caps === 'small') c.push('font-variant:small-caps');
        if (s.spc) c.push(`letter-spacing:${r2(s.spc)}px`);
        if (s.base) c.push(`vertical-align:${s.base > 0 ? 'super' : 'sub'};font-size:${r2((s.sz || 18) * scale * PT * .65)}px`);
        let t = esc(r.text).replace(/\t/g, '&emsp;').replace(/ {2}/g, ' &nbsp;');
        if (s.b) t = `<b>${t}</b>`; if (s.i) t = `<i>${t}</i>`; if (s.u) t = `<u>${t}</u>`; if (s.strike) t = `<s>${t}</s>`;
        if (s.link) { const rid = K.rid(s.link), rel = rid && relsOf(opts.part)[rid]; if (rel && rel.mode === 'External') t = `<a href="${esc(rel.target)}" target="_blank" rel="noopener">${t}</a>`; }
        if (!s.b && base && base.b) t = `<span style="font-weight:400">${t}</span>`;
        return `<span style="${c.join(';')}">${t}</span>`;
      };
      let inner = runs.map(runHtml).join('');
      if (!runs.length || !runs.some(r => r.br || r.text.length)) {
        const s = { ...st, ...endR };
        inner = `<span style="font-size:${r2((s.sz || 18) * scale * PT)}px"><br></span>`;
      }
      if (bu) {
        const tag = bu.auto ? 'ol' : 'ul';
        let lst;
        if (bu.auto) { const [t] = NUMS[bu.auto] || NUMS.arabicPeriod; lst = `list-style-type:${t}`; }
        else { let ch = bu.char || '•'; if (/wingdings|symbol/i.test(st.buFont || '')) ch = WING[ch] || '•'; lst = `list-style-type:'${ch.replace(/'/g, "\\'")}  '`.replace("  '", " '"); }
        const key = `${tag}|${lst}|${r2(marL)}`;
        if (!listOpen || listOpen.key !== key) { close(); html += `<${tag} style="${lst};padding-left:${r2(Math.max(0, marL))}px;margin:0"${bu.auto && bu.start > 1 ? ` start="${bu.start}"` : ''}>`; listOpen = { tag, key }; }
        const mk = [];
        if (st.buClr) mk.push(`--bc:${st.buClr}`);
        if (st.buSz) mk.push(`--bs:${r2(st.buSz)}em`);
        const mfs = (first.s.sz || 18) * scale * PT;
        html += `<li style="${pcss.join(';')};font-size:${r2(mfs)}px;${first.s.color ? `color:${first.s.color};` : ''}${mk.join(';')}">${inner}</li>`;
      } else {
        close();
        if (marL + ind) pcss.push(`padding-left:${r2(Math.max(0, marL + ind))}px`);
        html += `<p style="${pcss.join(';')}">${inner}</p>`;
      }
    }
    close();
    return { html, base: base || {} };
  };

  // ---------- tables ----------
  const tableOf = (gf, ctx, box, opts) => {
    const tbl = all(gf, 'tbl')[0]; if (!tbl) return null;
    const cols = all(kid(tbl, 'tblGrid'), 'gridCol').map(c => px(+A(c, 'w')));
    let h = '<table class="ptbl" style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed">';
    h += `<colgroup>${cols.map(w => `<col style="width:${r2(w)}px">`).join('')}</colgroup>`;
    const tblPr = kid(tbl, 'tblPr'), firstRow = A(tblPr, 'firstRow') === '1', band = A(tblPr, 'bandRow') === '1';
    const acc = ctx.th.clr.accent1 ? '#' + ctx.th.clr.accent1 : '#4472c4';
    kids(tbl, 'tr').forEach((tr, ri) => {
      h += `<tr style="height:${r2(px(+A(tr, 'h') || 0))}px">`;
      for (const tc of kids(tr, 'tc')) {
        if (A(tc, 'hMerge') === '1' || A(tc, 'vMerge') === '1') continue;
        const tcPr = kid(tc, 'tcPr'), f = fillOf(tcPr, ctx, opts.part);
        let bg = f ? (f.fill === 'none' ? 'transparent' : f.fill) : (firstRow && ri === 0 ? acc : band && ri % 2 ? 'rgba(0,0,0,.04)' : 'transparent');
        const bd = side => { const l = tcPr && kid(tcPr, side); if (!l) return null; if (kid(l, 'noFill')) return 'none'; const c = colorOf(kid(l, 'solidFill'), ctx); return c ? `${r2(Math.max(.5, px(+A(l, 'w') || 12700)))}px solid ${c}` : null; };
        const b = { lnL: bd('lnL'), lnR: bd('lnR'), lnT: bd('lnT'), lnB: bd('lnB') };
        const st = [`background:${bg}`, `border-left:${b.lnL || '1px solid #fff'}`, `border-right:${b.lnR || '1px solid #fff'}`, `border-top:${b.lnT || '1px solid #fff'}`, `border-bottom:${b.lnB || '1px solid #fff'}`, `vertical-align:${{ ctr: 'middle', b: 'bottom' }[A(tcPr, 'anchor')] || 'top'}`, `padding:${r2(px(+A(tcPr, 'marT') || 45720))}px ${r2(px(+A(tcPr, 'marR') || 91440))}px ${r2(px(+A(tcPr, 'marB') || 45720))}px ${r2(px(+A(tcPr, 'marL') || 91440))}px`];
        const tb = kid(tc, 'txBody');
        const defColor = firstRow && ri === 0 && !f ? '#ffffff' : null;
        const chain = [defText, opts.m.other, { 0: { sz: 18, ...(defColor ? { color: defColor } : {}), ...(firstRow && ri === 0 ? { b: true } : {}) } }];
        const t = tb ? textOf(tb, chain, ctx, { ...opts, scale: 1 }) : { html: '' };
        h += `<td${A(tc, 'gridSpan') ? ` colspan="${A(tc, 'gridSpan')}"` : ''}${A(tc, 'rowSpan') ? ` rowspan="${A(tc, 'rowSpan')}"` : ''} style="${st.join(';')}">${t.html}</td>`;
      }
      h += '</tr>';
    });
    return h + '</table>';
  };

  // ---------- animations ----------
  const animsOf = doc => {
    const out = {}; let order = 0;
    const timing = all(doc, 'timing')[0]; if (!timing) return out;
    for (const ctn of all(timing, 'cTn')) {
      if (A(ctn, 'presetClass') !== 'entr') continue;
      const tgt = all(ctn, 'spTgt')[0]; if (!tgt) continue;
      const id = A(tgt, 'spid'); if (out[id]) continue;
      const pid = +A(ctn, 'presetID') || 10, nt = A(ctn, 'nodeType') || 'clickEffect';
      const durs = all(ctn, 'cTn').map(c => +A(c, 'dur')).filter(v => v > 1);
      const dur = durs.length ? Math.min(3000, Math.max(...durs)) : 500;
      const delayCond = all(kid(ctn, 'stCondLst'), 'cond')[0], delay = Math.min(5000, +A(delayCond, 'delay') || 0);
      const fx = { 1: 'appear', 2: 'fly', 10: 'fade', 53: 'zoom', 23: 'zoom', 21: 'wipe', 22: 'wipe', 16: 'fade', 42: 'rise', 47: 'rise' }[pid] || 'fade';
      out[id] = { i: order++, trig: nt === 'withEffect' ? 'with' : nt === 'afterEffect' ? 'after' : 'click', fx, dur: pid === 1 ? 1 : dur, delay };
    }
    return out;
  };

  // ---------- shapes ----------
  const slides = [];
  const sldIds = all(pres, 'sldId');
  for (let si = 0; si < sldIds.length; si++) {
    const rel = relsOf('ppt/presentation.xml')[K.rid(sldIds[si])]; if (!rel) continue;
    const path = K.resolve('ppt/presentation.xml', rel.target), doc = X(path); if (!doc) continue;
    const lPath = relOfType(path, 'slideLayout'), L = lPath ? layoutOf(lPath) : null, M = L ? L.m : masterOf(firstMaster);
    const ov = all(doc, 'overrideClrMapping')[0], map = ov ? clrMapOf(ov) : (L ? L.map : M.map);
    const ctx = { th: M.th, map };
    const sldEl = doc.documentElement;
    const sl = { id: K.uid(), layout: 'blank', els: [], notes: '', transition: 'none' };
    if (A(sldEl, 'show') === '0') sl.hidden = true;
    sl.bg = bgOf(doc, ctx, path) || (L && bgOf(L.doc, L.ctx, L.path)) || bgOf(M.doc, M.ctx, M.path) || '#ffffff';
    const anims = animsOf(doc);
    const num = slides.length + 1;

    const addShapes = (tree, part, layer, g) => {
      for (const n of tree.children) {
        const ln = n.localName;
        if (ln === 'grpSp') {
          const xf = all(kid(n, 'grpSpPr'), 'xfrm')[0]; let ng = g;
          if (xf) {
            const off = kid(xf, 'off'), ext = kid(xf, 'ext'), co = kid(xf, 'chOff'), ce = kid(xf, 'chExt');
            const sx = ce && +A(ce, 'cx') ? +A(ext, 'cx') / +A(ce, 'cx') : 1, sy = ce && +A(ce, 'cy') ? +A(ext, 'cy') / +A(ce, 'cy') : 1;
            ng = { ox: g.ox + (+A(off, 'x') - (co ? +A(co, 'x') : 0) * sx) * g.sx, oy: g.oy + (+A(off, 'y') - (co ? +A(co, 'y') : 0) * sy) * g.sy, sx: g.sx * sx, sy: g.sy * sy, grpFill: fillOf(kid(n, 'grpSpPr'), layer.ctx, part) || g.grpFill };
          }
          addShapes(n, part, layer, ng); continue;
        }
        if (ln === 'AlternateContent') { const ch = kid(n, 'Choice') || kid(n, 'Fallback'); if (ch) addShapes(ch, part, layer, g); continue; }
        if (!['sp', 'pic', 'cxnSp', 'graphicFrame'].includes(ln)) continue;
        const nv = n.firstElementChild, cNvPr = nv && kid(nv, 'cNvPr'), ph = all(nv, 'ph')[0];
        if (cNvPr && A(cNvPr, 'hidden') === '1') continue;
        if (layer.kind !== 'slide' && ph) continue;     // layout/master placeholders are prompts, not content
        const spPr = kid(n, 'spPr') || kid(n, 'grpSpPr');
        let xf = ln === 'graphicFrame' ? kid(n, 'xfrm') : all(spPr, 'xfrm')[0];
        let lph = null, mph = null;
        if (ph) { const key = phKey(ph); lph = L && findPh(L.phs, key); mph = findPh(M.phs, lph ? { type: lph.type, idx: lph.idx } : key) || findPh(M.phs, key); if (!xf) xf = (lph && lph.xf) || (mph && mph.xf); }
        if (!xf) continue;
        const off = kid(xf, 'off'), ext = kid(xf, 'ext');
        const box = { x: r2(px(g.ox + +A(off, 'x') * g.sx)), y: r2(px(g.oy + +A(off, 'y') * g.sy)), w: r2(px(+A(ext, 'cx') * g.sx)), h: r2(px(+A(ext, 'cy') * g.sy)) };
        const rot = +A(xf, 'rot') || 0; if (rot) box.rot = r2(rot / 60000);
        if (A(xf, 'flipH') === '1') box.flipH = true; if (A(xf, 'flipV') === '1') box.flipV = true;
        const id = A(cNvPr, 'id'), anim = layer.kind === 'slide' && anims[id];
        const common = { id: K.uid(), ...box, ...(anim ? { anim } : {}), ...(layer.kind !== 'slide' ? { bgLayer: true } : {}) };
        const lctx = layer.ctx;

        if (ln === 'graphicFrame') {
          const t = tableOf(n, lctx, box, { part, m: M, num });
          if (t) sl.els.push({ ...common, type: 'text', html: t, fs: 18 * PT, ins: [0, 0, 0, 0], table: true });
          continue;
        }
        const styleEl = kid(n, 'style');
        if (ln === 'pic') {
          const bf = kid(n, 'blipFill'), blip = bf && kid(bf, 'blip'), src = blip && mediaRef(part, K.rid(blip) || A(blip, 'embed'));
          if (!src) continue;
          const sr = bf && kid(bf, 'srcRect'), crop = sr ? ['l', 't', 'r', 'b'].map(s => (+A(sr, s) || 0) / 1e5) : null;
          const geom = A(kid(spPr, 'prstGeom'), 'prst');
          const lnS = lineOf(spPr, lctx, styleEl), sh = shadowOf(spPr, lctx, styleEl);
          const op = alphaFix(blip);
          sl.els.push({ ...common, type: 'image', src, ...(crop && crop.some(v => v) ? { crop } : {}), ...(geom && geom !== 'rect' ? { clip: geom, rad: geom === 'roundRect' ? Math.min(box.w, box.h) * adjOf(kid(spPr, 'prstGeom'), 'adj', 16667) / 1e5 : undefined } : {}), ...(lnS || {}), ...(sh ? { shadow: sh } : {}), ...(op != null ? { op: r2(op) } : {}) });
          continue;
        }
        // geometry
        const pg = kid(spPr, 'prstGeom'), cg = kid(spPr, 'custGeom');
        let shape = pg ? A(pg, 'prst') : null, path2 = null;
        if (cg) path2 = custPath(cg, box.w, box.h);
        if (ln === 'cxnSp' && !shape) shape = 'line';
        let f = fillOf(spPr, lctx, part);
        if (f && f.fill === 'grp') f = g.grpFill || { fill: 'none' };
        const phSpPr = !f && (lph || mph) ? fillOf((lph || mph).spPr, lctx, part) : null;
        if (!f && phSpPr) f = phSpPr;
        if (!f && styleEl) { const fr = kid(styleEl, 'fillRef'); if (fr) f = styleFill(A(fr, 'idx'), lctx, fr, part); }
        if (!f) f = { fill: 'none' };
        let lnS = lineOf(spPr, lctx, styleEl); if (!lnS && (lph || mph) && !(spPr && kid(spPr, 'ln'))) lnS = lineOf((lph || mph).spPr, lctx, null);
        const sh = shadowOf(spPr, lctx, styleEl);
        const isLine = shape === 'line' || shape === 'straightConnector1' || /Connector/.test(shape || '');
        // text
        const tb = kid(n, 'txBody');
        const phType = ph ? (A(ph, 'type') || 'body') : null;
        const isTitle = phType === 'title' || phType === 'ctrTitle';
        const kind = isTitle ? 'title' : ph && !['sldNum', 'dt', 'ftr', 'hdr'].includes(phType) ? 'body' : 'other';
        const master = kind === 'title' ? M.title : kind === 'body' ? M.body : M.other;
        const chain = [defText, master];
        if (mph) chain.push(mph.lst); if (lph) chain.push(lph.lst);
        const own = tb ? listStyle(kid(tb, 'lstStyle'), lctx) : {};
        chain.push(own);
        // fontRef colour (shapes drawn with a theme style)
        const fontRef = styleEl && kid(styleEl, 'fontRef');
        if (fontRef) { const c = colorOf(fontRef, lctx); const fn = A(fontRef, 'idx') === 'major' ? M.th.major : M.th.minor; chain.splice(2, 0, { def: { ...(c ? { color: c } : {}), font: fn } }); }
        const body = { l: px(91440), t: px(45720), r: px(91440), b: px(45720), anchor: 't', ...(mph ? mph.body : {}), ...(lph ? lph.body : {}), ...bodyOf(tb && kid(tb, 'bodyPr')) };
        let html = '', base = {};
        if (tb) { const t = textOf(tb, chain, lctx, { scale: body.scale || 1, lnRed: body.lnRed || 0, num, part }); html = t.html; base = t.base; }
        const hasText = !!(html && html.replace(/<[^>]+>/g, '').trim());
        if (ph && ['sldNum', 'dt', 'ftr', 'hdr'].includes(phType) && !hasText) continue;
        const visual = (f.fill && f.fill !== 'none') || f.grad || f.img || lnS;
        if (!visual && !hasText) continue;
        const el = {
          ...common, type: hasText && !visual ? 'text' : 'shape', shape: shape && PRESETS.has(shape) ? shape : path2 ? 'custom' : 'rect',
          fill: f.fill || 'none', ...(f.grad ? { grad: f.grad } : {}), ...(f.img ? { img: f.img } : {}),
          ...(lnS ? { line: lnS.line, lw: r2(lnS.lw), ...(lnS.dash ? { dash: lnS.dash } : {}), ...(lnS.head ? { head: lnS.head } : {}), ...(lnS.tail ? { tail: lnS.tail } : {}) } : {}),
          ...(sh ? { shadow: sh } : {}), ...(path2 ? { path: path2 } : {}),
          html: hasText ? html : '', fs: r2((base.sz || 18) * (body.scale || 1) * PT),
          valign: body.anchor === 'ctr' ? 'm' : body.anchor === 'b' ? 'b' : 't',
          ins: [body.l, body.t, body.r, body.b].map(r2), raw: 1
        };
        if (body.wrap === 'none') el.nowrap = true;
        if (body.vert && body.vert !== 'horz') el.vert = body.vert;
        const bf = fontName(base.font, M.th); if (bf) el.font = bf;
        if (base.color) el.color = base.color;
        if (base.b) el.bold = true;
        if (shape === 'roundRect' || shape === 'round2SameRect' || shape === 'round1Rect' || shape === 'flowChartAlternateProcess') el.rad = r2(Math.min(box.w, box.h) * adjOf(pg, 'adj', shape === 'flowChartAlternateProcess' ? 16667 : 16667) / 1e5);
        if (shape === 'flowChartTerminator') el.rad = r2(Math.min(box.w, box.h) / 2);
        if (isTitle) el.role = 'title';
        if (isLine) { el.type = 'shape'; el.shape = 'line'; el.fill = 'none'; if (!el.line) { el.line = '#000000'; el.lw = 1; } }
        sl.els.push(el);
      }
    };
    const showM = A(all(doc, 'cSld')[0] && sldEl, 'showMasterSp') !== '0';
    if (showM && L) {
      if (L.showMaster) { const mt = all(M.doc, 'spTree')[0]; if (mt) addShapes(mt, M.path, { kind: 'master', ctx: { th: M.th, map } }, { ox: 0, oy: 0, sx: 1, sy: 1 }); }
      const lt = all(L.doc, 'spTree')[0]; if (lt) addShapes(lt, L.path, { kind: 'layout', ctx: { th: M.th, map } }, { ox: 0, oy: 0, sx: 1, sy: 1 });
    }
    const tree = all(doc, 'spTree')[0]; if (tree) addShapes(tree, path, { kind: 'slide', ctx }, { ox: 0, oy: 0, sx: 1, sy: 1 });
    // notes
    const nPath = relOfType(path, 'notesSlide');
    if (nPath && X(nPath)) sl.notes = all(X(nPath), 'sp').filter(sp => { const p = all(sp, 'ph')[0]; return p && (A(p, 'type') || 'body') === 'body'; }).map(sp => all(sp, 'p').map(p => all(p, 't').map(t => t.textContent).join('')).join('\n')).join('\n').trim();
    // transition
    const tr = all(doc, 'transition')[0];
    if (tr) { const c = [...tr.children].map(c => c.localName).find(c => !/extLst|sndAc/.test(c)) || 'fade'; sl.transition = /push|cover|pull|wipe|split|reveal/.test(c) ? 'push' : /zoom|newsflash/.test(c) ? 'zoom' : 'fade'; }
    slides.push(sl);
  }
  if (!slides.length) throw new Error('No slides found');
  return { name, theme: 'clean', w: W, h: H, media, fonts: [...fonts], slides, imported: true };
};
})();

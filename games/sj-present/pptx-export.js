/* SanjivramOffice Impress — PowerPoint (.pptx) writer.
   Writes everything the Impress model holds: slide size, backgrounds (colour, gradient, picture),
   shapes (preset + custom paths), alpha, gradients, picture fills, outlines (width/dash/arrows),
   shadows, rotation/flips, text with insets, spacing, bullets and numbering, tables, pictures
   with crops, speaker notes, transitions and entrance animations.
   1 slide px = 12700 EMU (a 960 px wide slide is the standard 13.333 in). */
(() => {
'use strict';
const K = window.Kit, x = K.x;
const EMU = 12700;
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const E = v => Math.round(v * EMU);

// css colour → {hex, a}
const parseColor = c => {
  if (!c) return null; c = String(c).trim();
  let m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return { hex: m[1].toUpperCase(), a: 1 };
  m = /^#([0-9a-f]{3})$/i.exec(c); if (m) return { hex: m[1].split('').map(v => v + v).join('').toUpperCase(), a: 1 };
  m = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(c); if (m) return { hex: m[1].toUpperCase(), a: parseInt(m[2], 16) / 255 };
  m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/i.exec(c);
  if (m) { const a = m[4] == null ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : +m[4]; return { hex: [m[1], m[2], m[3]].map(v => Math.round(+v).toString(16).padStart(2, '0')).join('').toUpperCase(), a }; }
  if (c === 'transparent') return { hex: '000000', a: 0 };
  const named = { white: 'FFFFFF', black: '000000', red: 'FF0000', blue: '0000FF', green: '008000', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500' }[c.toLowerCase()];
  return named ? { hex: named, a: 1 } : null;
};
const clr = c => { const p = parseColor(c) || { hex: '000000', a: 1 }; return `<a:srgbClr val="${p.hex}">${p.a < .999 ? `<a:alpha val="${Math.round(p.a * 1e5)}"/>` : ''}</a:srgbClr>`; };
const solid = c => `<a:solidFill>${clr(c)}</a:solidFill>`;
const gradXml = g => `<a:gradFill rotWithShape="1"><a:gsLst>${g.stops.map(s => `<a:gs pos="${Math.round(s[0] * 1000)}">${clr(s[1])}</a:gs>`).join('')}</a:gsLst>${g.radial ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' : `<a:lin ang="${Math.round(((g.ang || 0) % 360 + 360) % 360 * 60000)}" scaled="0"/>`}</a:gradFill>`;
// CSS linear-gradient(…) → grad object
const cssGrad = s => {
  const m = /(linear|radial)-gradient\((.*)\)\s*$/i.exec(s || ''); if (!m) return null;
  const parts = m[2].split(/,(?![^(]*\))/).map(p => p.trim());
  let ang = 90; if (/deg$/.test(parts[0])) { ang = parseFloat(parts.shift()) - 90; } else if (/^(to |circle|ellipse|at )/.test(parts[0])) parts.shift();
  const stops = parts.map((p, i) => { const mm = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(p); return [mm[2] != null ? +mm[2] : (i / Math.max(1, parts.length - 1)) * 100, mm[1]]; });
  return stops.length ? { ang, stops, radial: /radial/i.test(m[1]) } : null;
};
const PRST = new Set(['rect', 'roundRect', 'ellipse', 'triangle', 'rtTriangle', 'diamond', 'parallelogram', 'trapezoid', 'pentagon', 'hexagon', 'octagon', 'star4', 'star5', 'star6', 'rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'leftRightArrow', 'homePlate', 'chevron', 'plus', 'line', 'snip1Rect', 'round1Rect', 'round2SameRect', 'flowChartProcess', 'flowChartDecision', 'flowChartTerminator', 'flowChartAlternateProcess', 'donut', 'heart', 'cloud', 'teardrop', 'frame', 'wedgeRectCallout', 'wedgeRoundRectCallout', 'can', 'cube']);
// SVG path (M L C Q Z) → custGeom
const custGeom = (d, w, h) => {
  const tok = String(d).match(/[MLCQZAHV]|-?[\d.]+(?:e-?\d+)?/gi) || []; let i = 0, out = '', cmd = '', cx = 0, cy = 0;
  const num = () => +tok[i++], P = (a, b) => `<a:pt x="${E(a)}" y="${E(b)}"/>`;
  while (i < tok.length) {
    if (/[A-Z]/i.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === 'M') { cx = num(); cy = num(); out += `<a:moveTo>${P(cx, cy)}</a:moveTo>`; cmd = 'L'; }
    else if (cmd === 'L') { cx = num(); cy = num(); out += `<a:lnTo>${P(cx, cy)}</a:lnTo>`; }
    else if (cmd === 'H') { cx = num(); out += `<a:lnTo>${P(cx, cy)}</a:lnTo>`; }
    else if (cmd === 'V') { cy = num(); out += `<a:lnTo>${P(cx, cy)}</a:lnTo>`; }
    else if (cmd === 'C') { const a = [num(), num(), num(), num(), num(), num()]; out += `<a:cubicBezTo>${P(a[0], a[1])}${P(a[2], a[3])}${P(a[4], a[5])}</a:cubicBezTo>`; cx = a[4]; cy = a[5]; }
    else if (cmd === 'Q') { const a = [num(), num(), num(), num()]; out += `<a:quadBezTo>${P(a[0], a[1])}${P(a[2], a[3])}</a:quadBezTo>`; cx = a[2]; cy = a[3]; }
    else if (cmd === 'A') { num(); num(); num(); num(); num(); cx = num(); cy = num(); out += `<a:lnTo>${P(cx, cy)}</a:lnTo>`; }
    else if (cmd === 'Z') { out += '<a:close/>'; cmd = ''; }
    else i++;
  }
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${E(w)}" h="${E(h)}">${out}</a:path></a:pathLst></a:custGeom>`;
};
const shadowXml = s => {
  const m = /drop-shadow\(\s*(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px\s+(.+)\)\s*$/.exec(s || ''); if (!m) return '';
  const dx = +m[1], dy = +m[2], blur = +m[3] * 2, dist = Math.hypot(dx, dy), dir = ((Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360;
  return `<a:effectLst><a:outerShdw blurRad="${E(blur)}" dist="${E(dist)}" dir="${Math.round(dir * 60000)}" algn="bl" rotWithShape="0">${clr(m[4])}</a:outerShdw></a:effectLst>`;
};

window.PptxExport = async (deck, o) => {
  const { W, H, theme: t, med } = o;
  const media = [], mediaKey = new Map();
  const addMedia = async (src, rels) => {
    src = med(src); if (!src) return null;
    let name = mediaKey.get(src);
    if (!name) { const d = await K.officeImage(src); if (!d) return null; name = `image${media.length + 1}.${d.ext}`; media.push([`ppt/media/${name}`, d.data]); mediaKey.set(src, name); }
    const rid = 'rId' + (rels.length + 1); rels.push(`<Relationship Id="${rid}" Type="${R}/image" Target="../media/${name}"/>`); return rid;
  };

  // ---------- text ----------
  const runsOf = (node, st) => {
    let out = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) {
        let txt = c.nodeValue.replace(/[\r\n]+/g, ' '); if (!txt) continue;
        if (st.caps) txt = txt.toUpperCase();
        out += `<a:r><a:rPr lang="en-US" sz="${Math.max(100, Math.round(st.fs * 100))}"${st.b ? ' b="1"' : ' b="0"'}${st.i ? ' i="1"' : ''}${st.u ? ' u="sng"' : ''}${st.s ? ' strike="sngStrike"' : ''}${st.spc ? ` spc="${Math.round(st.spc * 100)}"` : ''}${st.base ? ` baseline="${st.base}"` : ''} dirty="0">${solid(st.color)}${st.hl ? `<a:highlight>${clr(st.hl)}</a:highlight>` : ''}<a:latin typeface="${x(st.font)}"/><a:ea typeface="${x(st.font)}"/><a:cs typeface="${x(st.font)}"/>${st.link ? `<a:hlinkClick r:id="${st.link}"/>` : ''}</a:rPr><a:t>${x(txt)}</a:t></a:r>`;
      } else if (c.nodeType === 1) {
        const tg = c.tagName;
        if (tg === 'BR') { out += `<a:br><a:rPr lang="en-US" sz="${Math.round(st.fs * 100)}"/></a:br>`; continue; }
        if (tg === 'UL' || tg === 'OL' || tg === 'TABLE') continue;
        const s = { ...st }, cs = c.style || {};
        if (tg === 'B' || tg === 'STRONG') s.b = true; if (tg === 'I' || tg === 'EM') s.i = true; if (tg === 'U') s.u = true; if (tg === 'S' || tg === 'STRIKE') s.s = true;
        if (tg === 'SUP') s.base = 30000; if (tg === 'SUB') s.base = -25000;
        if (tg === 'FONT' && c.color) s.color = c.color;
        if (cs.color) s.color = cs.color;
        if (cs.fontWeight) s.b = cs.fontWeight === 'bold' || +cs.fontWeight >= 600;
        if (cs.fontStyle) s.i = cs.fontStyle === 'italic';
        if (/underline/.test(cs.textDecoration || cs.textDecorationLine || '')) s.u = true;
        if (cs.fontSize) { const v = parseFloat(cs.fontSize); if (v) s.fs = /pt/.test(cs.fontSize) ? v * 4 / 3 : /em/.test(cs.fontSize) ? v * st.fs : v; }
        if (cs.fontFamily) s.font = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() || s.font;
        if (cs.letterSpacing) s.spc = parseFloat(cs.letterSpacing) || 0;
        if (cs.textTransform === 'uppercase') s.caps = true;
        if (cs.backgroundColor) s.hl = cs.backgroundColor;
        if (cs.verticalAlign === 'super') s.base = 30000; else if (cs.verticalAlign === 'sub') s.base = -25000;
        if (tg === 'A' && c.getAttribute('href') && o.linkRel) s.link = o.linkRel(c.getAttribute('href'));
        out += runsOf(c, s);
      }
    }
    return out;
  };
  const paraXml = (node, st, algn, bullet, lvl) => {
    const cs = node.style || {};
    const al = { left: 'l', center: 'ctr', right: 'r', justify: 'just' }[cs.textAlign || algn] || 'l';
    const s2 = { ...st }; if (cs.fontSize) s2.fs = parseFloat(cs.fontSize) || st.fs; if (cs.color) s2.color = cs.color;
    let spc = '';
    const lh = cs.lineHeight; if (lh && lh !== 'normal') { if (/px$/.test(lh)) spc += `<a:lnSpc><a:spcPts val="${Math.round(parseFloat(lh) * 100)}"/></a:lnSpc>`; else if (+lh) spc += `<a:lnSpc><a:spcPct val="${Math.round(+lh / 1.2 * 1e5)}"/></a:lnSpc>`; }
    const mt = parseFloat(cs.marginTop), mb = parseFloat(cs.marginBottom);
    if (mt) spc += `<a:spcBef><a:spcPts val="${Math.round(mt * 100)}"/></a:spcBef>`;
    if (mb) spc += `<a:spcAft><a:spcPts val="${Math.round(mb * 100)}"/></a:spcAft>`;
    let marL = parseFloat(cs.paddingLeft) || 0, indent = 0, bu = '<a:buNone/>';
    if (bullet) {
      marL = (bullet.pad != null ? bullet.pad : 24 * (lvl + 1)); indent = -Math.min(marL, Math.max(12, s2.fs * .8));
      bu = bullet.ol ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${bullet.ol}"${bullet.start > 1 ? ` startAt="${bullet.start}"` : ''}/>` : `${bullet.color ? `<a:buClr>${clr(bullet.color)}</a:buClr>` : ''}<a:buFont typeface="Arial"/><a:buChar char="${x(bullet.char || '•')}"/>`;
    }
    const runs = runsOf(node, s2);
    return `<a:p><a:pPr marL="${E(marL)}" indent="${E(indent)}" algn="${al}"${lvl ? ` lvl="${Math.min(8, lvl)}"` : ''}>${spc}${bu}</a:pPr>${runs}<a:endParaRPr lang="en-US" sz="${Math.round(s2.fs * 100)}" dirty="0"/></a:p>`;
  };
  const parasOf = (html, st, algn) => {
    const d = document.createElement('div'); d.innerHTML = html || ''; const out = [];
    const listInfo = l => {
      const cs = l.style || {}, lt = cs.listStyleType || '';
      if (l.tagName === 'OL') return { ol: { 'lower-alpha': 'alphaLcPeriod', 'upper-alpha': 'alphaUcPeriod', 'lower-roman': 'romanLcPeriod', 'upper-roman': 'romanUcPeriod' }[lt] || 'arabicPeriod', start: +l.getAttribute('start') || 1, pad: cs.paddingLeft ? parseFloat(cs.paddingLeft) : null };
      const m = /^["'](.+?)\s*["']$/.exec(lt); return { char: m ? m[1].trim() : lt === 'circle' ? '○' : lt === 'square' ? '▪' : '•', pad: cs.paddingLeft ? parseFloat(cs.paddingLeft) : null };
    };
    const walk = (n, lvl) => {
      for (const c of [...n.childNodes]) {
        if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) {
          const info = listInfo(c);
          for (const li of [...c.children]) {
            const lcs = li.style || {}; const bul = { ...info, color: lcs.getPropertyValue && lcs.getPropertyValue('--bc') || null };
            const cl = li.cloneNode(true); cl.querySelectorAll(':scope>ul,:scope>ol').forEach(z => z.remove());
            out.push(paraXml(cl, st, algn, bul, lvl));
            [...li.children].filter(z => z.tagName === 'UL' || z.tagName === 'OL').forEach(z => walk({ childNodes: [z] }, lvl + 1));
          }
        } else if (c.nodeType === 1 && /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE)$/.test(c.tagName)) out.push(paraXml(c, st, algn, null, 0));
        else if (c.nodeType === 1 && /^(TABLE|TBODY|THEAD|TR)$/.test(c.tagName)) walk(c, lvl);
        else if (c.nodeType === 1 && /^(TD|TH)$/.test(c.tagName)) walk(c, lvl);
        else if (c.nodeType === 3 && !c.nodeValue.trim()) continue;
        else { const w = document.createElement('span'); w.appendChild(c.cloneNode(true)); out.push(paraXml(w, st, algn, null, 0)); }
      }
    };
    walk(d, 0);
    if (!out.length) out.push(`<a:p><a:endParaRPr lang="en-US" sz="${Math.round(st.fs * 100)}" dirty="0"/></a:p>`);
    return out.join('');
  };
  const tableXml = (e, st, id) => {
    const d = document.createElement('div'); d.innerHTML = e.html; const tbl = d.querySelector('table'); if (!tbl) return null;
    const rows = [...tbl.querySelectorAll('tr')]; if (!rows.length) return null;
    const ncol = Math.max(...rows.map(r => [...r.children].reduce((a, c) => a + (+c.getAttribute('colspan') || 1), 0)));
    const cols = [...tbl.querySelectorAll('col')].map(c => parseFloat(c.style.width) || 0);
    const cw = cols.length === ncol && cols.every(Boolean) ? cols : Array(ncol).fill(e.w / ncol);
    const rh = rows.map(r => parseFloat(r.style.height) || e.h / rows.length);
    const border = (b, tag) => { const m = /([\d.]+)px\s+\w+\s+(.+)/.exec(b || ''); return m ? `<a:${tag} w="${E(+m[1])}">${solid(m[2])}</a:${tag}>` : b === 'none' || /^0/.test(b || '') ? `<a:${tag}><a:noFill/></a:${tag}>` : ''; };
    let xml = `<a:tbl><a:tblPr/><a:tblGrid>${cw.map(w => `<a:gridCol w="${E(w)}"/>`).join('')}</a:tblGrid>`;
    rows.forEach((r, ri) => {
      xml += `<a:tr h="${E(rh[ri])}">`;
      let n = 0;
      for (const td of r.children) {
        const cs = td.style, span = +td.getAttribute('colspan') || 1;
        const bg = cs.backgroundColor && !/transparent|rgba\(0, 0, 0, 0\)/.test(cs.backgroundColor) ? solid(cs.backgroundColor) : '<a:noFill/>';
        const anchor = { middle: 'ctr', bottom: 'b' }[cs.verticalAlign] || 't';
        xml += `<a:tc${span > 1 ? ` gridSpan="${span}"` : ''}><a:txBody><a:bodyPr/><a:lstStyle/>${parasOf(td.innerHTML, st, 'left')}</a:txBody><a:tcPr anchor="${anchor}">${border(cs.borderLeft, 'lnL')}${border(cs.borderRight, 'lnR')}${border(cs.borderTop, 'lnT')}${border(cs.borderBottom, 'lnB')}${bg}</a:tcPr></a:tc>`;
        for (let k2 = 1; k2 < span; k2++) xml += '<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p/></a:txBody><a:tcPr/></a:tc>';
        n += span;
      }
      for (; n < ncol; n++) xml += '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p/></a:txBody><a:tcPr/></a:tc>';
      xml += '</a:tr>';
    });
    xml += '</a:tbl>';
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${E(e.w)}" cy="${E(e.h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">${xml}</a:graphicData></a:graphic></p:graphicFrame>`;
  };

  // ---------- slides ----------
  const xfrm = e => `<a:xfrm${e.rot ? ` rot="${Math.round(e.rot * 60000)}"` : ''}${e.flipH ? ' flipH="1"' : ''}${e.flipV ? ' flipV="1"' : ''}><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${Math.max(0, E(e.w))}" cy="${Math.max(0, E(e.h))}"/></a:xfrm>`;
  const slidesXml = [], slideRels = [], notesXml = [];
  for (const [si, sl] of deck.slides.entries()) {
    let id = 2, shapes = ''; const rels = [`<Relationship Id="rId1" Type="${R}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`];
    const idMap = {};
    o.linkRel = href => { const rid = 'rId' + (rels.length + 1); rels.push(`<Relationship Id="${rid}" Type="${R}/hyperlink" Target="${x(href)}" TargetMode="External"/>`); return rid; };
    // background
    let bgXml = '';
    const bg = sl.bg || (t.bg2 ? `linear-gradient(135deg,${t.bg},${t.bg2})` : t.bg);
    const um = /url\(([^)]+)\)/.exec(bg || '');
    if (um) { const rid = await addMedia(um[1].replace(/["']/g, ''), rels); if (rid) bgXml = `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${rid}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`; }
    else if (/gradient/.test(bg || '')) { const g = cssGrad(bg); if (g) bgXml = `<p:bg><p:bgPr>${gradXml(g)}<a:effectLst/></p:bgPr></p:bg>`; }
    else if (bg) bgXml = `<p:bg><p:bgPr>${solid(bg)}<a:effectLst/></p:bgPr></p:bg>`;

    for (const e of sl.els) {
      const sid = id++; idMap[e.id] = sid;
      const shadow = e.shadow ? shadowXml(e.shadow) : '';
      if (e.type === 'image') {
        const rid = await addMedia(e.src, rels); if (!rid) continue;
        const c = e.crop; const src = c ? `<a:srcRect l="${Math.round(c[0] * 1e5)}" t="${Math.round(c[1] * 1e5)}" r="${Math.round(c[2] * 1e5)}" b="${Math.round(c[3] * 1e5)}"/>` : '';
        const geom = e.clip === 'ellipse' ? '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>' : e.clip === 'roundRect' ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(Math.min(50000, (e.rad || 12) / Math.max(1, Math.min(e.w, e.h)) * 1e5))}"/></a:avLst></a:prstGeom>` : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
        const ln = e.line ? `<a:ln w="${E(e.lw || 1)}">${solid(e.line)}</a:ln>` : '';
        shapes += `<p:pic><p:nvPicPr><p:cNvPr id="${sid}" name="Picture ${sid}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}">${e.op != null && e.op < 1 ? `<a:alphaModFix amt="${Math.round(e.op * 1e5)}"/>` : ''}</a:blip>${src}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(e)}${geom}${ln}${shadow}</p:spPr></p:pic>`;
        continue;
      }
      const isShape = e.type === 'shape', base = { fs: e.fs || (isShape ? 20 : 24), color: e.color || (isShape && !e.raw ? '#ffffff' : e.role === 'title' ? t.title : t.text), font: e.font || t.font, b: !!e.bold, i: !!e.italic, u: !!e.underline };
      if (e.table) { const tx = tableXml(e, base, sid); if (tx) { shapes += tx; continue; } }
      const isLine = e.shape === 'line';
      let geom;
      if (e.shape === 'custom' && e.path) geom = custGeom(e.path, e.w, e.h);
      else {
        const prst = isShape || e.raw ? (PRST.has(e.shape) ? e.shape : 'rect') : 'rect';
        const adj = (prst === 'roundRect' || prst === 'round2SameRect' || prst === 'round1Rect' || prst === 'flowChartAlternateProcess') ? `<a:gd name="adj" fmla="val ${Math.round(Math.min(50000, (e.rad != null ? e.rad : Math.min(e.w, e.h) * .16) / Math.max(1, Math.min(e.w, e.h)) * 1e5))}"/>` : '';
        geom = `<a:prstGeom prst="${isLine ? 'line' : prst}"><a:avLst>${adj}</a:avLst></a:prstGeom>`;
      }
      // line connectors drawn across the box in Impress-made decks sit in the middle of a 20 px tall box
      const ex = isLine && !e.raw ? { ...e, y: e.y + e.h / 2, h: 0 } : e;
      let fill;
      if (isLine) fill = '<a:noFill/>';
      else if (e.grad) fill = gradXml(e.grad);
      else if (e.img) { const rid = await addMedia(e.img, rels); fill = rid ? `<a:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>` : '<a:noFill/>'; }
      else if (e.fill && e.fill !== 'none') fill = solid(e.fill);
      else if (isShape && !e.raw && e.fill !== 'none') fill = solid(t.accent);
      else fill = '<a:noFill/>';
      const lineCol = e.line || (isLine ? (e.fill && e.fill !== 'none' ? e.fill : t.accent) : null);
      const ln = lineCol ? `<a:ln w="${E(e.lw || (isLine ? 4 : 2))}">${solid(lineCol)}${e.dash ? `<a:prstDash val="${e.dash === 'o' ? 'sysDot' : 'dash'}"/>` : ''}${e.head ? `<a:headEnd type="${e.head === true ? 'triangle' : e.head}"/>` : ''}${e.tail ? `<a:tailEnd type="${e.tail === true ? 'triangle' : e.tail}"/>` : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
      const hasText = !!o.stripHtml(e.html) || e.type === 'text';
      const anchor = { t: 't', m: 'ctr', b: 'b' }[e.valign || (isShape && !e.raw ? 'm' : 't')];
      const ins = e.ins || (e.raw ? [0, 0, 0, 0] : [10, 6, 10, 6]);
      const body = hasText ? `<p:txBody><a:bodyPr wrap="${e.nowrap ? 'none' : 'square'}" lIns="${E(ins[0])}" tIns="${E(ins[1])}" rIns="${E(ins[2])}" bIns="${E(ins[3])}" rtlCol="0" anchor="${anchor}"${e.vert ? ` vert="${e.vert}"` : ''}><a:noAutofit/></a:bodyPr><a:lstStyle/>${parasOf(e.html, base, e.align || (isShape && !e.raw ? 'center' : 'left'))}</p:txBody>` : '';
      const nm = `${isShape ? 'Shape' : e.role === 'title' ? 'Title' : 'TextBox'} ${sid}`;
      shapes += `<p:sp><p:nvSpPr><p:cNvPr id="${sid}" name="${nm}"/><p:cNvSpPr${e.type === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(ex)}${geom}${fill}${ln}${shadow}</p:spPr>${body}</p:sp>`;
    }
    // transition
    const tr = { fade: '<p:transition spd="med"><p:fade/></p:transition>', push: '<p:transition spd="med"><p:push dir="l"/></p:transition>', zoom: '<p:transition spd="med"><p:zoom/></p:transition>' }[sl.transition || 'fade'] || '';
    // entrance animations
    const animEls = sl.els.filter(e => e.anim && idMap[e.id]).sort((a, b) => a.anim.i - b.anim.i);
    let timing = '';
    if (animEls.length) {
      let tid = 3; const groups = []; let g = null, tcur = 0, last = 0;
      for (const e of animEls) {
        const a = e.anim;
        if (!g || a.trig === 'click') { g = { auto: !groups.length && a.trig !== 'click', items: [] }; groups.push(g); tcur = 0; last = 0; }
        const start = a.trig === 'with' ? last + (a.delay || 0) : tcur + (a.delay || 0);
        g.items.push({ e, start, trig: a.trig === 'click' && g.items.length ? 'with' : a.trig }); last = start; tcur = Math.max(tcur, start + (a.fx === 'appear' ? 0 : (a.dur || 500)));
      }
      const PID = { appear: 1, fly: 2, fade: 10, wipe: 22, zoom: 53, rise: 42 };
      const eff = (it) => {
        const spid = idMap[it.e.id], a = it.e.anim, pid = PID[a.fx] || 10, nt = it.trig === 'click' ? 'clickEffect' : it.trig === 'after' ? 'afterEffect' : 'withEffect';
        const set = `<p:set><p:cBhvr><p:cTn id="${tid++}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
        const fx = pid === 1 ? '' : `<p:animEffect transition="in" filter="${a.fx === 'wipe' ? 'wipe(left)' : 'fade'}"><p:cBhvr><p:cTn id="${tid++}" dur="${a.dur || 500}"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`;
        return `<p:par><p:cTn id="${tid++}" presetID="${pid}" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${nt}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${set}${fx}</p:childTnLst></p:cTn></p:par>`;
      };
      const body = groups.map(gr => {
        const cond = gr.auto ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="indefinite"/>';
        const inner = gr.items.map(it => `<p:par><p:cTn id="${tid++}" fill="hold"><p:stCondLst><p:cond delay="${Math.round(it.start)}"/></p:stCondLst><p:childTnLst>${eff(it)}</p:childTnLst></p:cTn></p:par>`).join('');
        return `<p:par><p:cTn id="${tid++}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`;
      }).join('');
      timing = `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${body}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
    }
    if (sl.notes) {
      rels.push(`<Relationship Id="rId${rels.length + 1}" Type="${R}/notesSlide" Target="../notesSlides/notesSlide${si + 1}.xml"/>`);
      const paras = sl.notes.split('\n').map(l => `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${x(l)}</a:t></a:r></a:p>`).join('');
      notesXml.push([si + 1, `${HEAD}<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`]);
    }
    slidesXml.push(`${HEAD}<p:sld ${NS}${sl.hidden ? ' show="0"' : ''}><p:cSld>${bgXml}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${tr}${timing}</p:sld>`);
    slideRels.push(`${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  }

  // ---------- package ----------
  const hx = c => (parseColor(c) || { hex: '000000' }).hex;
  const font = x(t.font);
  const themeXml = name => `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${x(name)}"><a:themeElements><a:clrScheme name="${x(t.name)}"><a:dk1><a:srgbClr val="${hx(t.title)}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${hx(t.text)}"/></a:dk2><a:lt2><a:srgbClr val="${hx(t.bg)}"/></a:lt2><a:accent1><a:srgbClr val="${hx(t.accent)}"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="SJ"><a:majorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="SJ"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  const spTreeEmpty = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
  const lvl = '<a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr>';
  const clrMap = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const master = `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${solid(t.bg)}<a:effectLst/></p:bgPr></p:bg>${spTreeEmpty}</p:cSld>${clrMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${lvl}</p:titleStyle><p:bodyStyle>${lvl}</p:bodyStyle><p:otherStyle>${lvl}</p:otherStyle></p:txStyles></p:sldMaster>`;
  const layout = `${HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank">${spTreeEmpty}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const hasNotes = notesXml.length > 0;
  const notesMaster = `${HEAD}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>${clrMap}<p:notesStyle>${lvl}</p:notesStyle></p:notesMaster>`;
  const n = deck.slides.length;
  const pres = `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${hasNotes ? `<p:notesMasterIdLst><p:notesMasterId r:id="rId${n + 3}"/></p:notesMasterIdLst>` : ''}<p:sldIdLst>${deck.slides.map((s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(W)}" cy="${E(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${lvl}</p:defaultTextStyle></p:presentation>`;
  const presRels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${R}/theme" Target="theme/theme1.xml"/>${deck.slides.map((s, i) => `<Relationship Id="rId${i + 3}" Type="${R}/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}${hasNotes ? `<Relationship Id="rId${n + 3}" Type="${R}/notesMaster" Target="notesMasters/notesMaster1.xml"/>` : ''}</Relationships>`;
  const masterRels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${R}/theme" Target="../theme/theme1.xml"/></Relationships>`;
  const layoutRels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
  const nmRels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/theme" Target="../theme/theme2.xml"/></Relationships>`;
  const CT = 'application/vnd.openxmlformats-officedocument.';
  const types = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/ppt/presentation.xml" ContentType="${CT}presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="${CT}theme+xml"/>${hasNotes ? `<Override PartName="/ppt/theme/theme2.xml" ContentType="${CT}theme+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${CT}presentationml.notesMaster+xml"/>` : ''}${deck.slides.map((s, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${CT}presentationml.slide+xml"/>`).join('')}${notesXml.map(([i]) => `<Override PartName="/ppt/notesSlides/notesSlide${i}.xml" ContentType="${CT}presentationml.notesSlide+xml"/>`).join('')}</Types>`;
  const rootRels = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="ppt/presentation.xml"/></Relationships>`;
  const notesFiles = hasNotes ? [['ppt/notesMasters/notesMaster1.xml', notesMaster], ['ppt/notesMasters/_rels/notesMaster1.xml.rels', nmRels], ['ppt/theme/theme2.xml', themeXml('Notes')],
    ...notesXml.flatMap(([i, xml]) => [[`ppt/notesSlides/notesSlide${i}.xml`, xml], [`ppt/notesSlides/_rels/notesSlide${i}.xml.rels`, `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/notesMaster" Target="../notesMasters/notesMaster1.xml"/><Relationship Id="rId2" Type="${R}/slide" Target="../slides/slide${i}.xml"/></Relationships>`]])] : [];
  return K.zip([['[Content_Types].xml', types], ['_rels/.rels', rootRels], ['ppt/presentation.xml', pres], ['ppt/_rels/presentation.xml.rels', presRels], ['ppt/slideMasters/slideMaster1.xml', master], ['ppt/slideMasters/_rels/slideMaster1.xml.rels', masterRels], ['ppt/slideLayouts/slideLayout1.xml', layout], ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', layoutRels], ['ppt/theme/theme1.xml', themeXml(t.name)], ...slidesXml.map((s, i) => [`ppt/slides/slide${i + 1}.xml`, s]), ...slideRels.map((s, i) => [`ppt/slides/_rels/slide${i + 1}.xml.rels`, s]), ...notesFiles, ...media], 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
};
})();

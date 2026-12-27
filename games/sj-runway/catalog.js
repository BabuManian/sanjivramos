/* Runway Rush — the wardrobe catalog, the avatar renderer and the theme judge.
   window.RW = { SLOTS, ITEMS, BY_ID, THEMES, COLORS, PATTERNS, SKINS, render(outfit, opt), fit(outfit, theme), randomOutfit(theme, skill, rng) } */
(() => {
  'use strict';
  const M = s => `<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
  const sym = s => s + M(s);
  const p = (d, f, x = '') => `<path class="o" d="${d}" fill="${f}" ${x}/>`;
  const ln = (d, c, w = 2, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const c = (x, y, r, f, e = '') => `<circle class="o" cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const cn = (x, y, r, f, e = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
  const el = (x, y, rx, ry, f, e = '') => `<ellipse class="o" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${e}/>`;
  const star = (x, y, r, f, e = '') => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * rr).toFixed(1) + ' ' + (y + Math.sin(a) * rr).toFixed(1); } return `<path class="o" d="${d}Z" fill="${f}" ${e}/>`; };
  const heart = (x, y, s, f, e = '') => `<path class="o" d="M${x} ${y + s * .9} C${x - s * 1.6} ${y - s * .1} ${x - s * .7} ${y - s * 1.2} ${x} ${y - s * .35} C${x + s * .7} ${y - s * 1.2} ${x + s * 1.6} ${y - s * .1} ${x} ${y + s * .9}Z" fill="${f}" ${e}/>`;

  /* ---------- colours ---------- */
  const hex = h => { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const shade = (h, k) => { const a = hex(h); return toHex(k < 0 ? a.map(v => v * (1 + k)) : a.map(v => v + (255 - v) * k)); };
  const COLORS = [
    ['Snow', '#ffffff'], ['Silver', '#c4c7cf'], ['Slate', '#6b7280'], ['Charcoal', '#33363d'], ['Black', '#141417'],
    ['Cherry', '#e11d48'], ['Crimson', '#9f1239'], ['Coral', '#ff7f6e'], ['Orange', '#ff7a00'], ['Tangerine', '#ffa94d'],
    ['Mustard', '#d9a514'], ['Lemon', '#ffe14d'], ['Butter', '#fff3b0'], ['Lime', '#a3e635'], ['Neon green', '#39ff14'],
    ['Sage', '#9cb380'], ['Forest', '#2f6b3a'], ['Olive', '#6b7a3a'], ['Mint', '#a8f0d0'], ['Teal', '#14b8a6'],
    ['Turquoise', '#2ec4d6'], ['Cyan', '#00e5ff'], ['Sky', '#8fd3ff'], ['Ice', '#d6f1ff'], ['Royal blue', '#2b4cdb'],
    ['Navy', '#1b2a6b'], ['Denim', '#3b5b92'], ['Lilac', '#c8a2ff'], ['Violet', '#7b2cff'], ['Plum', '#5b1a6b'],
    ['Hot pink', '#ff2bd6'], ['Bubblegum', '#ff6ec7'], ['Blush', '#ffc8dd'], ['Rose', '#e8799a'], ['Cream', '#f4ead2'],
    ['Sand', '#e8cf9c'], ['Khaki', '#c3b091'], ['Caramel', '#c17f3e'], ['Brown', '#7a4a2a'], ['Espresso', '#3e2618'],
    ['Gold', '#e8b923'], ['Copper', '#b87333'], ['Rose gold', '#e6a58f'], ['Pearl', '#f5f0e6'], ['Glass', '#bfe9ff'],
  ];
  const SKINS = ['#ffe0c7', '#f9d1b0', '#eebd95', '#e0a77a', '#c68654', '#a8683e', '#8a5230', '#6b3c22', '#4d2a17', '#b9e3ff', '#c7f0c1', '#e5d0ff'];
  const HAIRS = ['#1d140f', '#3e2618', '#6b4226', '#a0663a', '#d9a35b', '#f2d27a', '#f7f0dc', '#b8b8c0', '#c0392b', '#ff6ec7', '#7b2cff', '#2b4cdb', '#14b8a6', '#39ff14'];
  const EYES = ['#5b3a1e', '#2f6b3a', '#2b6cb0', '#6b7280', '#8a5a00', '#7b2cff', '#e11d48', '#111111'];
  const LIPS = ['#d77a7a', '#c0392b', '#e8799a', '#9f1239', '#b86b4b', '#5b1a6b', '#ff6ec7', '#7a4a2a'];
  const PATTERNS = [
    ['solid', 'Solid'], ['stripes', 'Stripes'], ['hstripes', 'Bands'], ['diag', 'Diagonal'], ['polka', 'Polka dots'], ['check', 'Plaid'], ['gingham', 'Gingham'],
    ['stars', 'Stars'], ['hearts', 'Hearts'], ['flowers', 'Flowers'], ['sparkle', 'Sequins'], ['gradient', 'Ombré'], ['metal', 'Metallic'],
    ['leopard', 'Leopard'], ['zebra', 'Zebra'], ['camo', 'Camo'], ['denim', 'Denim'], ['zigzag', 'Zigzag'], ['scales', 'Scales'], ['galaxy', 'Galaxy'],
  ];
  function patDef(id, pat, a, b) {
    const P = (w, h, inner, tr = '') => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${tr ? ` patternTransform="${tr}"` : ''}><rect width="${w}" height="${h}" fill="${a}"/>${inner}</pattern>`;
    switch (pat) {
      case 'stripes': return P(10, 10, `<rect width="5" height="10" fill="${b}"/>`);
      case 'hstripes': return P(12, 12, `<rect width="12" height="6" fill="${b}"/>`);
      case 'diag': return P(10, 10, `<rect width="4" height="10" fill="${b}"/>`, 'rotate(40)');
      case 'polka': return P(11, 11, `<circle cx="5.5" cy="5.5" r="2.6" fill="${b}"/>`);
      case 'check': return P(14, 14, `<rect width="14" height="5" fill="${b}" opacity=".55"/><rect width="5" height="14" fill="${b}" opacity=".55"/><rect x="9" width="1" height="14" fill="${shade(a, -.35)}"/>`);
      case 'gingham': return P(10, 10, `<rect width="5" height="10" fill="${b}" opacity=".5"/><rect width="10" height="5" fill="${b}" opacity=".5"/>`);
      case 'stars': return P(16, 16, star(5, 5, 3.4, b, 'stroke="none"') + star(13, 12.5, 2.2, b, 'stroke="none"'));
      case 'hearts': return P(15, 15, heart(5, 5, 2.6, b, 'stroke="none"') + heart(12, 12, 2, b, 'stroke="none"'));
      case 'flowers': return P(16, 16, [0, 72, 144, 216, 288].map(t => `<circle cx="${8 + Math.cos(t * Math.PI / 180) * 2.6}" cy="${8 + Math.sin(t * Math.PI / 180) * 2.6}" r="2" fill="${b}"/>`).join('') + `<circle cx="8" cy="8" r="1.4" fill="${shade(b, -.4)}"/>`);
      case 'sparkle': return P(12, 12, `<circle cx="2" cy="3" r="1.3" fill="#fff" opacity=".9"/><circle cx="8" cy="2" r="1" fill="${b}"/><circle cx="6" cy="8" r="1.4" fill="${b}"/><circle cx="11" cy="10" r="1" fill="#fff" opacity=".8"/><circle cx="1" cy="10" r=".9" fill="${shade(a, .5)}"/>`);
      case 'gradient': return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
      case 'metal': return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${shade(a, -.25)}"/><stop offset=".45" stop-color="${shade(a, .65)}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${shade(a, -.35)}"/></linearGradient>`;
      case 'leopard': return P(20, 20, `<path d="M4 3q3-2 5 1q-1 4-4 3q-3-1-1-4z" fill="${b}"/><circle cx="6" cy="4.5" r="1.2" fill="${shade(a, .2)}"/><path d="M13 11q4-1 4 3q-2 3-5 1q-1-2 1-4z" fill="${b}"/><circle cx="14.6" cy="13.2" r="1.3" fill="${shade(a, .2)}"/><circle cx="3" cy="15" r="1.6" fill="${b}"/>`);
      case 'zebra': return P(14, 14, `<path d="M0 2q7 3 14 0v3q-7 3-14 0z" fill="${b}"/><path d="M0 9q5 2 9 0q3-1 5 1v2q-3-2-5-1q-5 3-9 0z" fill="${b}"/>`, 'rotate(-20)');
      case 'camo': return P(24, 24, `<path d="M2 4q6-4 10 1q2 6-4 6q-7 0-6-7z" fill="${b}"/><path d="M14 13q6-3 9 2q-1 6-6 5q-6-1-3-7z" fill="${shade(a, -.3)}"/><path d="M3 17q4-2 6 2q-2 4-5 2z" fill="${shade(b, -.3)}"/>`);
      case 'denim': return P(6, 6, `<path d="M0 6L6 0" stroke="${shade(a, .25)}" stroke-width="1"/><path d="M-1 1L1 -1M5 7L7 5" stroke="${shade(a, .25)}" stroke-width="1"/><circle cx="1" cy="1" r=".5" fill="${shade(a, -.25)}"/>`);
      case 'zigzag': return P(14, 10, `<path d="M0 6L3.5 2L7 6L10.5 2L14 6" stroke="${b}" stroke-width="2.4" fill="none"/>`);
      case 'scales': return P(10, 8, `<path d="M0 8a5 5 0 0 1 10 0M-5 4a5 5 0 0 1 10 0M5 4a5 5 0 0 1 10 0" fill="none" stroke="${b}" stroke-width="1.2"/>`);
      case 'galaxy': return `<radialGradient id="${id}g" cx=".3" cy=".3" r=".9"><stop offset="0" stop-color="${b}"/><stop offset=".6" stop-color="${a}"/><stop offset="1" stop-color="${shade(a, -.5)}"/></radialGradient><pattern id="${id}" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="${a}"/><rect width="30" height="30" fill="url(#${id}g)" opacity=".7"/><circle cx="4" cy="6" r=".9" fill="#fff"/><circle cx="20" cy="3" r=".6" fill="#fff"/><circle cx="14" cy="17" r="1.1" fill="#fff"/><circle cx="26" cy="22" r=".7" fill="#fff"/><circle cx="7" cy="25" r=".6" fill="#fff"/></pattern>`;
    }
    return '';
  }

  /* ---------- the body ---------- */
  const BODY = {
    legL: 'M73 210 L99 210 L97 300 L95 396 L81 396 L78 300Z',
    torso: 'M70 100 Q100 93 130 100 L127 188 Q131 202 129 216 L71 216 Q69 202 73 188Z',
    armL: 'M60 104 Q68 98 76 106 L72 168 L67 226 L57 226 L58 168Z',
  };
  /* sleeves & leg pieces shared by many items */
  const SL = {
    short: 'M58 103 Q67 95 79 104 L77 142 L56 140Z',
    long: 'M58 103 Q67 95 79 104 L74 168 L69 224 L55 224 L57 168Z',
    puff: 'M53 106 Q66 86 82 106 L79 146 Q66 154 53 146Z',
    bell: 'M58 103 Q67 95 79 104 L76 168 L78 228 L48 228 L56 168Z',
    cap: 'M58 103 Q67 95 79 104 L78 122 L57 122Z',
  };
  const LEG = {
    std: 'M70 205 L101 205 L99 300 L97 392 L79 392 L76 300Z',
    skinny: 'M72 205 L100 205 L98 300 L96 392 L81 392 L78 300Z',
    wide: 'M69 205 L102 205 L104 300 L107 396 L68 396 L67 300Z',
    flare: 'M71 205 L101 205 L98 300 L105 396 L70 396 L78 300Z',
    short: 'M70 205 L101 205 L100 258 L71 258Z',
  };
  const WAIST = 'M71 198 L129 198 L130 222 L70 222Z';

  /* every item: id, n(ame), s(lot), t(ags), a/b (default colours), p (default pattern), d(A,B,D,X) → parts */
  const ITEMS = [];
  const add = (s, list) => list.forEach(([id, n, t, a, b, d, pat]) => ITEMS.push({ id, n, s, t: t.split(' '), a, b, p: pat || 'solid', d }));

  add('top', [
    ['tee', 'Classic tee', 'casual street cool school', '#ffffff', '#141417', (A, B) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 202 L71 202 L72 190Z', A) + ln('M89 99 Q100 110 111 99', B, 2.5), armL: p(SL.short, A) })],
    ['tank', 'Tank top', 'casual summer beach sporty', '#ff7f6e', '#ffffff', A => ({ torso: p('M76 100 L86 100 Q100 114 114 100 L124 100 L128 190 L129 202 L71 202 L72 190Z', A) })],
    ['longtee', 'Long sleeve', 'casual cozy school cool', '#2b4cdb', '#ffffff', (A, B) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 202 L71 202 L72 190Z', A), armL: p(SL.long, A) + p('M55 216 L69 216 L69 224 L55 224Z', B) })],
    ['crop', 'Crop top', 'y2k trendy summer cute festival', '#ff6ec7', '#ffffff', A => ({ torso: p('M68 100 Q100 92 132 100 L130 160 Q100 166 70 160Z', A), armL: p(SL.cap, A) })],
    ['hoodie', 'Hoodie', 'street cozy casual cool sporty', '#6b7280', '#ffffff', (A, B, D) => ({ back: el(100, 64, 35, 38, D), torso: p('M66 100 Q100 90 134 100 L130 192 L131 208 L69 208 L70 192Z', A) + p('M80 168 L120 168 L124 198 L76 198Z', D) + ln('M93 104 L92 132M107 104 L108 132', B, 2), armL: p(SL.long, A) + p('M55 214 L69 214 L69 226 L55 226Z', D) })],
    ['blouse', 'Puff blouse', 'cottage vintage cute formal soft', '#fff3b0', '#e8799a', (A, B) => ({ torso: p('M70 100 Q100 94 130 100 L127 190 L128 202 L72 202 L73 190Z', A) + ln('M88 100 Q100 116 112 100', B, 3) + cn(100, 122, 2.5, B) + cn(100, 140, 2.5, B), armL: p(SL.puff, A) })],
    ['corset', 'Corset top', 'goth glam vintage fantasy royal', '#141417', '#e11d48', (A, B) => ({ torso: p('M76 108 Q100 98 124 108 L120 150 L128 205 L72 205 L80 150Z', A) + ln('M94 112 L106 124M106 112 L94 124M94 128 L106 140M106 128 L94 140M94 144 L106 156M106 144 L94 156M94 162 L106 174M106 162 L94 174', B, 1.6) })],
    ['sweater', 'Chunky sweater', 'cozy winter cottage casual school', '#c17f3e', '#f4ead2', (A, B, D) => ({ torso: p('M66 100 Q100 90 134 100 L131 196 L132 210 L68 210 L69 196Z', A) + ln('M80 120 L80 200M93 118 L93 205M107 118 L107 205M120 120 L120 200', D, 1.4) + p('M86 96 Q100 106 114 96 L114 102 Q100 112 86 102Z', B), armL: p('M56 103 Q66 93 80 104 L75 168 L70 224 L53 224 L55 168Z', A) + p('M53 214 L70 214 L70 226 L53 226Z', B) })],
    ['tube', 'Tube top', 'summer y2k glam beach', '#e8b923', '#ffffff', A => ({ torso: p('M70 120 Q100 116 130 120 L128 188 L72 188Z', A) })],
    ['jersey', 'Team jersey', 'sporty hero street school', '#e11d48', '#ffffff', (A, B) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 204 L71 204 L72 190Z', A) + `<text x="100" y="168" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-weight="900" font-size="38" fill="${B}">7</text>`, armL: p(SL.short, A) + p('M56 132 L77 134 L77 142 L56 140Z', B) })],
    ['shirt', 'Button shirt', 'formal preppy school chef', '#ffffff', '#1b2a6b', (A, B, D) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 202 L71 202 L72 190Z', A) + p('M88 96 L100 112 L96 118 L84 104Z', A) + p('M112 96 L100 112 L104 118 L116 104Z', A) + ln('M100 112 L100 200', D, 1) + [126, 146, 166, 186].map(y => cn(100, y, 1.8, B)).join(''), armL: p(SL.long, A) })],
    ['offshoulder', 'Off-shoulder', 'glam boho summer festival', '#ffffff', '#ff7f6e', (A, B) => ({ torso: p('M64 118 Q100 130 136 118 L128 190 L129 202 L71 202 L72 190Z', A) + ln('M66 120 Q100 132 134 120', B, 2.5), armL: p('M57 116 L78 120 L77 134 L56 130Z', A) })],
    ['turtleneck', 'Turtleneck', 'formal winter cozy cool dark', '#141417', '#c4c7cf', A => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 202 L71 202 L72 190Z', A) + p('M90 80 L110 80 L111 104 L89 104Z', A), armL: p(SL.long, A) })],
    ['sequin', 'Sequin top', 'glam disco sparkle y2k festival', '#c4c7cf', '#ff6ec7', A => ({ torso: p('M76 100 L86 100 Q100 116 114 100 L124 100 L128 190 L129 202 L71 202 L72 190Z', A) }), 'sparkle'],
    ['armor', 'Knight armor', 'knight fantasy adventure hero', '#c4c7cf', '#e8b923', (A, B, D) => ({ torso: p('M66 100 Q100 90 134 100 L130 196 L131 212 L69 212 L70 196Z', A) + ln('M100 102 L100 206', D, 2) + p('M80 150 Q100 160 120 150 L120 160 Q100 170 80 160Z', B), armL: p('M50 108 Q62 88 82 104 L80 124 Q64 130 50 122Z', A) + p(SL.long, D) }), 'metal'],
    ['spacesuit', 'Space suit top', 'space scifi adventure cool', '#ffffff', '#ff7a00', (A, B, D) => ({ torso: p('M64 100 Q100 88 136 100 L132 196 L133 212 L67 212 L68 196Z', A) + p('M84 130 L116 130 L116 160 L84 160Z', D) + cn(92, 145, 4, B) + cn(108, 145, 4, '#2b4cdb') + p('M86 92 Q100 100 114 92 L116 104 Q100 112 84 104Z', B), armL: p('M55 103 Q66 92 81 104 L76 168 L71 224 L52 224 L54 168Z', A) + p('M52 196 L72 196 L72 206 L52 206Z', B) })],
    ['ninja', 'Ninja wrap', 'ninja dark costume sporty', '#141417', '#e11d48', (A, B, D) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 204 L71 204 L72 190Z', A) + p('M76 100 L124 190 L116 196 L70 108Z', D) + p('M70 184 L130 184 L130 196 L70 196Z', B), armL: p(SL.long, A) + ln('M58 180 L72 176M57 192 L71 188M57 204 L70 200', D, 2) })],
    ['chefcoat', 'Chef jacket', 'chef food formal', '#ffffff', '#141417', (A, B, D) => ({ torso: p('M66 100 Q100 90 134 100 L130 196 L131 212 L69 212 L70 196Z', A) + p('M88 92 L112 92 L112 104 L88 104Z', D) + [124, 146, 168].map(y => cn(90, y, 2.4, B) + cn(110, y, 2.4, B)).join(''), armL: p(SL.long, A) })],
    ['pirateshirt', 'Pirate shirt', 'pirate adventure vintage boho', '#f5f0e6', '#7a4a2a', (A, B) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 202 L71 202 L72 190Z', A) + ln('M92 100 L100 128 L108 100', B, 1.6) + ln('M94 108 L106 108M96 116 L104 116', B, 1.2), armL: p(SL.bell, A) })],
    ['heroSuit', 'Hero suit top', 'hero costume sporty bold', '#2b4cdb', '#e8b923', (A, B, D) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 204 L71 204 L72 190Z', A) + p('M100 118 L112 132 L104 150 L96 150 L88 132Z', B) + p('M70 190 L130 190 L130 204 L70 204Z', B), armL: p(SL.long, A) + p('M55 200 L70 200 L70 226 L55 226Z', B) })],
    ['pjs', 'Pajama top', 'sleep cozy cute pastel', '#bde0fe', '#ffffff', (A, B) => ({ torso: p('M68 100 Q100 92 132 100 L128 190 L129 206 L71 206 L72 190Z', A) + p('M86 96 L100 112 L114 96 L118 104 L100 120 L82 104Z', B) + [130, 155, 180].map(y => cn(100, y, 2.2, B)).join(''), armL: p(SL.long, A) + p('M55 214 L69 214 L69 224 L55 224Z', B) }), 'stars'],
    ['halter', 'Halter top', 'summer festival glam boho', '#2ec4d6', '#e8b923', (A, B) => ({ torso: p('M94 86 L106 86 L124 130 L128 190 L129 202 L71 202 L72 190 L76 130Z', A) + cn(100, 90, 3, B) })],
  ]);

  add('dress', [
    ['gown', 'Ball gown', 'royal formal glam fantasy', '#c8a2ff', '#e8b923', (A, B, D) => ({ torso: p('M72 108 Q100 102 128 108 L126 192 L74 192Z', A) + ln('M72 110 Q100 104 128 110', B, 2.5), hips: p('M74 186 L126 186 Q172 290 182 402 Q100 422 18 402 Q28 290 74 186Z', A) + ln('M90 200 Q80 300 62 410M110 200 Q120 300 138 410M100 200 L100 414', D, 1.4) + p('M70 184 L130 184 L130 196 L70 196Z', B) })],
    ['mini', 'Mini dress', 'glam trendy y2k summer cute', '#e11d48', '#ffffff', (A, B, D) => ({ torso: p('M76 100 L86 100 Q100 112 114 100 L124 100 L127 192 L73 192Z', A), hips: p('M73 186 L127 186 L142 262 Q100 270 58 262Z', A) + ln('M73 190 L127 190', D, 2) })],
    ['slip', 'Maxi slip dress', 'glam formal boho soft', '#e6a58f', '#ffffff', (A, B, D) => ({ torso: p('M78 112 Q100 120 122 112 L127 192 L73 192Z', A) + ln('M80 112 L84 98M120 112 L116 98', D, 1.5), hips: p('M73 186 L127 186 L138 398 Q100 404 62 398Z', A) })],
    ['mermaid', 'Mermaid gown', 'sea glam formal fantasy', '#14b8a6', '#c8a2ff', (A, B, D) => ({ torso: p('M74 110 Q100 100 126 110 L127 192 L73 192Z', A), hips: p('M73 186 L127 186 L124 326 Q150 360 160 404 Q100 414 40 404 Q50 360 76 326Z', A) + p('M76 326 Q100 336 124 326 Q150 360 160 404 Q100 414 40 404 Q50 360 76 326Z', B, 'opacity=".55"') }), 'scales'],
    ['sundress', 'Sundress', 'cottage summer spring cute nature', '#fff3b0', '#ff7f6e', (A, B, D) => ({ torso: p('M76 104 Q100 112 124 104 L127 192 L73 192Z', A) + ln('M80 104 L84 96M120 104 L116 96', D, 2), hips: p('M73 186 L127 186 L152 300 Q100 312 48 300Z', A) + ln('M50 296 Q100 308 150 296', B, 3) }), 'flowers'],
    ['tutudress', 'Tutu dress', 'cute pastel fairy fantasy soft', '#ffc8dd', '#ffffff', (A, B, D) => ({ torso: p('M76 104 Q100 98 124 104 L127 192 L73 192Z', A), hips: p('M58 196 Q100 180 142 196 L168 246 Q100 262 32 246Z', A, 'opacity=".85"') + p('M64 190 Q100 176 136 190 L156 234 Q100 248 44 234Z', shade(A, .3), 'opacity=".85"') + p('M70 186 L130 186 L130 196 L70 196Z', B) })],
    ['robe', 'Wizard robe', 'fantasy costume spooky halloween', '#5b1a6b', '#e8b923', (A, B, D) => ({ torso: p('M64 100 Q100 88 136 100 L132 196 L68 196Z', A) + star(100, 140, 9, B), hips: p('M68 186 L132 186 L156 404 Q100 414 44 404Z', A) + star(70, 360, 6, B) + star(126, 300, 5, B), armL: p(SL.bell, A) + p('M48 216 L78 216 L78 228 L48 228Z', B) }), 'galaxy'],
    ['kimonoDress', 'Wrap dress', 'formal glam boho', '#9f1239', '#e8b923', (A, B, D) => ({ torso: p('M68 100 Q100 92 132 100 L128 192 L72 192Z', A) + p('M80 100 L120 192 L112 192 L72 108Z', D) + p('M70 180 L130 180 L130 194 L70 194Z', B), hips: p('M72 186 L128 186 L134 340 Q100 346 66 340Z', A), armL: p(SL.short, A) }), 'flowers'],
    ['flapper', 'Fringe dress', 'retro disco glam festival vintage', '#e8b923', '#141417', (A, B, D) => ({ torso: p('M76 100 L86 100 Q100 112 114 100 L124 100 L127 192 L73 192Z', A), hips: p('M73 186 L127 186 L132 280 L68 280Z', A) + ln(Array.from({ length: 14 }, (_, i) => `M${70 + i * 4.5} 250 L${70 + i * 4.5} 292`).join(''), D, 1.5) })],
    ['iceGown', 'Ice queen gown', 'winter royal fantasy sparkle formal', '#d6f1ff', '#8fd3ff', (A, B, D) => ({ back: p('M66 100 L134 100 L170 412 L30 412Z', B, 'opacity=".55"'), torso: p('M74 106 Q100 98 126 106 L127 192 L73 192Z', A), hips: p('M73 186 L127 186 Q160 300 166 404 Q100 418 34 404 Q40 300 73 186Z', A), armL: p(SL.long, B, 'opacity=".7"') }), 'sparkle'],
    ['jumpsuit', 'Jumpsuit', 'retro disco cool space trendy', '#ff7a00', '#ffffff', (A, B, D) => ({ torso: p('M68 100 Q100 92 132 100 L128 192 L72 192Z', A) + ln('M100 100 L100 190', D, 1.5) + p('M70 186 L130 186 L130 196 L70 196Z', B), hips: p('M70 190 L130 190 L130 222 L70 222Z', A), legL: p(LEG.flare, A), armL: p(SL.long, A) })],
    ['overallDress', 'Pinafore', 'school preppy cottage cute', '#3b5b92', '#ffffff', (A, B, D) => ({ torso: p('M80 140 L120 140 L124 196 L76 196Z', A) + ln('M80 142 L76 100M120 142 L124 100', A, 5) + cn(82, 146, 2.5, B) + cn(118, 146, 2.5, B), hips: p('M74 186 L126 186 L140 280 Q100 288 60 280Z', A) }), 'check'],
  ]);

  add('bottom', [
    ['jeans', 'Jeans', 'casual street western cool', '#3b5b92', '#e8b923', (A, B, D) => ({ hips: p(WAIST, A) + ln('M100 200 L100 222', D, 1.2), legL: p(LEG.std, A) + ln('M80 210 L82 228', B, 1) }), 'denim'],
    ['skinny', 'Skinny jeans', 'edgy rock cool trendy', '#141417', '#c4c7cf', (A, B, D) => ({ hips: p(WAIST, A), legL: p(LEG.skinny, A) + ln('M84 300 L92 304M83 330 L91 332', D, 1.5) })],
    ['wide', 'Wide-leg trousers', 'formal trendy retro boho', '#e8cf9c', '#7a4a2a', (A, B, D) => ({ hips: p(WAIST, A) + p('M70 200 L130 200 L130 206 L70 206Z', B), legL: p(LEG.wide, A) + ln('M86 214 L87 392', D, 1) })],
    ['shorts', 'Shorts', 'summer beach casual sporty', '#a3e635', '#ffffff', (A, B) => ({ hips: p(WAIST, A), legL: p(LEG.short, A) + p('M71 250 L100 250 L100 258 L71 258Z', B) })],
    ['miniskirt', 'Mini skirt', 'y2k trendy glam cute', '#ff6ec7', '#ffffff', (A, B, D) => ({ hips: p('M71 198 L129 198 L140 258 Q100 264 60 258Z', A) })],
    ['pleated', 'Pleated skirt', 'school preppy cute vintage', '#9f1239', '#1b2a6b', (A, B, D) => ({ hips: p('M71 198 L129 198 L144 282 Q100 290 56 282Z', A) + ln('M80 204 L68 284M90 204 L84 287M100 204 L100 288M110 204 L116 287M120 204 L132 284', D, 1.2) }), 'check'],
    ['longskirt', 'Long skirt', 'boho cottage vintage festival', '#9cb380', '#f4ead2', (A, B, D) => ({ hips: p('M71 198 L129 198 L150 394 Q100 402 50 394Z', A) + ln('M52 380 Q100 390 148 380', B, 3) }), 'flowers'],
    ['cargo', 'Cargo pants', 'street adventure sporty cool', '#6b7a3a', '#141417', (A, B, D) => ({ hips: p(WAIST, A) + p('M70 198 L130 198 L130 204 L70 204Z', B), legL: p(LEG.wide, A) + p('M66 270 L82 270 L82 300 L66 300Z', D) }), 'camo'],
    ['flares', 'Flares', 'retro disco boho festival', '#ff7a00', '#ffffff', (A, B, D) => ({ hips: p(WAIST, A), legL: p(LEG.flare, A) })],
    ['leggings', 'Leggings', 'sporty casual cozy', '#7b2cff', '#00e5ff', (A, B) => ({ hips: p(WAIST, A), legL: p('M73 205 L99 205 L97 300 L95 394 L82 394 L79 300Z', A) + ln('M76 210 L80 300 L83 392', B, 2) })],
    ['joggers', 'Joggers', 'sporty street cozy casual', '#6b7280', '#ffffff', (A, B, D) => ({ hips: p(WAIST, A) + ln('M96 202 L94 212M104 202 L106 212', B, 1.2), legL: p('M70 205 L101 205 L100 300 L97 380 L79 380 L76 300Z', A) + p('M79 378 L97 378 L97 392 L79 392Z', D) + ln('M72 210 L78 378', B, 2) })],
    ['tutu', 'Tutu', 'cute fairy pastel fantasy fun', '#ffc8dd', '#ffffff', (A, B) => ({ hips: p('M60 206 Q100 190 140 206 L166 250 Q100 266 34 250Z', A, 'opacity=".88"') + p('M66 200 Q100 186 134 200 L152 238 Q100 250 48 238Z', shade(A, .35), 'opacity=".85"') + p('M70 196 L130 196 L130 206 L70 206Z', B) })],
    ['overalls', 'Overalls', 'cottage casual western cute', '#3b5b92', '#e8b923', (A, B, D) => ({ torso: p('M80 140 L120 140 L122 202 L78 202Z', A) + ln('M80 142 L76 100M120 142 L124 100', A, 5) + cn(82, 146, 2.5, B) + cn(118, 146, 2.5, B) + p('M90 156 L110 156 L110 172 L90 172Z', D), hips: p(WAIST, A), legL: p(LEG.std, A) }), 'denim'],
    ['pjpants', 'Pajama pants', 'sleep cozy cute pastel', '#bde0fe', '#ffffff', (A, B, D) => ({ hips: p(WAIST, A), legL: p(LEG.wide, A) }), 'stars'],
    ['heroLegs', 'Hero tights', 'hero costume sporty bold', '#2b4cdb', '#e11d48', (A, B) => ({ hips: p(WAIST, B), legL: p('M73 205 L99 205 L97 300 L95 394 L82 394 L79 300Z', A) })],
    ['grass', 'Grass skirt', 'beach summer festival fun', '#9cb380', '#e8cf9c', (A, B, D) => ({ hips: p(WAIST, B) + ln(Array.from({ length: 16 }, (_, i) => `M${70 + i * 4} 212 L${64 + i * 4.8} 300`).join(''), A, 3) })],
    ['kilt', 'Kilt', 'school vintage adventure', '#2f6b3a', '#e11d48', (A, B, D) => ({ hips: p('M71 198 L129 198 L136 290 L64 290Z', A) + ln('M118 200 L124 290', D, 2) + cn(114, 250, 3, '#e8b923') }), 'check'],
    ['armorLegs', 'Armor greaves', 'knight fantasy adventure', '#c4c7cf', '#e8b923', (A, B, D) => ({ hips: p('M68 198 L132 198 L136 236 L64 236Z', D) + ln('M68 214 L132 214', B, 2), legL: p(LEG.std, A) + p('M74 290 L99 290 L99 318 L74 318Z', D) }), 'metal'],
  ]);

  add('shoes', [
    ['sneakers', 'Sneakers', 'casual street sporty cool school', '#ffffff', '#e11d48', (A, B, D) => ({ legL: p('M77 384 L98 384 L100 402 Q88 410 70 406 Q69 394 77 384Z', A) + p('M69 402 Q88 410 100 402 L100 408 Q88 414 69 408Z', B) + ln('M80 390 L94 388', D, 1.4) })],
    ['boots', 'Ankle boots', 'casual western rock vintage', '#7a4a2a', '#141417', (A, B) => ({ legL: p('M77 360 L99 360 L100 404 L72 406 Q70 396 77 390Z', A) + p('M71 404 L100 402 L100 409 L71 410Z', B) })],
    ['kneeboots', 'Knee-high boots', 'glam rock goth fantasy winter', '#141417', '#c4c7cf', (A, B) => ({ legL: p('M75 298 L100 298 L100 404 L71 406 Q70 396 76 390Z', A) + p('M71 404 L100 402 L100 409 L71 410Z', B) })],
    ['heels', 'Stiletto heels', 'glam formal royal', '#e11d48', '#e8b923', (A, B) => ({ legL: p('M80 388 L97 386 L98 398 L72 404 Q72 396 80 388Z', A) + p('M95 396 L98 396 L97 412 L95 412Z', B) })],
    ['platforms', 'Platform shoes', 'y2k disco retro trendy', '#ff6ec7', '#ffffff', (A, B) => ({ legL: p('M78 382 L98 382 L100 400 L72 402 Q72 392 78 382Z', A) + p('M70 400 L101 398 L101 414 L70 415Z', B) })],
    ['sandals', 'Sandals', 'beach summer boho', '#c17f3e', '#e8b923', (A, B) => ({ legL: ln('M78 392 L97 392M80 400 L96 398', A, 3) + p('M70 404 L99 402 L99 408 L70 409Z', A) })],
    ['cowboy', 'Cowboy boots', 'western adventure vintage', '#a0663a', '#e8b923', (A, B, D) => ({ legL: p('M76 330 L100 330 L100 402 L66 408 Q66 398 76 392Z', A) + ln('M80 340 Q88 360 96 340', B, 1.5) + p('M93 402 L100 402 L100 410 L93 410Z', D) })],
    ['flats', 'Ballet flats', 'cute cottage soft formal', '#ffc8dd', '#ff6ec7', (A, B) => ({ legL: p('M76 396 L98 396 L99 406 Q86 410 72 406Z', A) + c(86, 397, 2, B) })],
    ['skates', 'Roller skates', 'retro disco fun sporty', '#ffffff', '#ff6ec7', (A, B, D) => ({ legL: p('M77 370 L99 370 L100 400 L70 402 Q70 390 77 384Z', A) + p('M70 400 L100 400 L100 406 L70 406Z', D) + c(75, 412, 5, B) + c(95, 412, 5, B) })],
    ['bunnies', 'Bunny slippers', 'sleep cozy cute fun', '#ffffff', '#ffc8dd', (A, B) => ({ legL: el(86, 401, 16, 9, A) + el(80, 388, 3.5, 9, A) + el(92, 388, 3.5, 9, A) + el(80, 389, 1.5, 6, B) + el(92, 389, 1.5, 6, B) + cn(82, 400, 1.3, '#141417') + cn(90, 400, 1.3, '#141417') })],
    ['combat', 'Combat boots', 'goth rock edgy ninja adventure street', '#141417', '#c4c7cf', (A, B, D) => ({ legL: p('M76 350 L100 350 L101 402 L70 406 Q68 394 76 388Z', A) + ln('M82 358 L94 362M82 368 L94 372M82 378 L94 382', B, 1.2) + p('M69 403 L101 400 L101 410 L69 411Z', D) })],
    ['glass', 'Crystal slippers', 'royal fantasy sparkle formal winter', '#bfe9ff', '#ffffff', (A, B) => ({ legL: p('M80 388 L97 386 L98 398 L72 404 Q72 396 80 388Z', A, 'opacity=".8"') + p('M95 396 L98 396 L97 412 L95 412Z', A) + cn(84, 394, 1.5, B) })],
    ['astro', 'Moon boots', 'space scifi winter cozy', '#c4c7cf', '#ff7a00', (A, B) => ({ legL: p('M74 356 L102 356 L104 404 L68 408 Q66 396 74 388Z', A) + p('M74 366 L102 366 L102 374 L74 374Z', B) }), 'metal'],
    ['flippers', 'Flippers', 'sea beach fun costume', '#14b8a6', '#ffffff', (A, B) => ({ legL: p('M78 388 L98 388 L102 404 L60 414 L64 400Z', A) })],
  ]);

  add('outer', [
    ['blazer', 'Blazer', 'formal preppy school glam', '#1b2a6b', '#e8b923', (A, B, D) => ({ torso: sym(p('M66 100 Q82 95 92 102 L97 206 L69 208 L70 192Z', A) + p('M82 98 L94 104 L88 136 L80 120Z', D)) + cn(98, 170, 2.4, B), armL: p(SL.long, A) })],
    ['leather', 'Leather jacket', 'rock edgy cool street goth', '#141417', '#c4c7cf', (A, B, D) => ({ torso: sym(p('M66 100 Q82 94 92 100 L96 196 L69 198 L70 190Z', A) + p('M76 100 L92 104 L86 128 L72 112Z', D)) + ln('M96 120 L96 194', B, 1.5), armL: p(SL.long, A) + ln('M58 160 L73 158', B, 1.2) })],
    ['puffer', 'Puffer jacket', 'winter street cozy sporty', '#ff7a00', '#141417', (A, B, D) => ({ torso: p('M62 98 Q100 86 138 98 L134 200 L66 200Z', A) + ln('M64 124 Q100 130 136 124M64 150 Q100 156 136 150M65 176 Q100 182 135 176', D, 1.6) + ln('M100 96 L100 200', B, 1.4), armL: p('M53 103 Q64 90 82 103 L77 168 L72 222 L50 222 L52 168Z', A) + ln('M54 140 L80 140M52 180 L76 180', D, 1.4) })],
    ['cape', 'Royal cape', 'royal fantasy hero formal', '#9f1239', '#e8b923', (A, B, D) => ({ back: p('M64 100 L136 100 L168 404 Q100 416 32 404Z', A) + p('M64 100 L136 100 L140 116 L60 116Z', '#ffffff') + ln('M62 112 L138 112', '#141417', 1, 'stroke-dasharray="2 6"'), torso: c(80, 104, 4, B) + c(120, 104, 4, B) + ln('M80 104 Q100 110 120 104', B, 1.6) })],
    ['trench', 'Trench coat', 'vintage formal cool adventure', '#c3b091', '#7a4a2a', (A, B, D) => ({ torso: sym(p('M64 100 Q82 94 92 102 L98 214 L92 316 L60 312 L66 200Z', A) + p('M78 98 L92 104 L84 132 L72 116Z', D)) + p('M66 190 L134 190 L134 200 L66 200Z', B) + [130, 150, 170].map(y => cn(90, y, 2, B) + cn(110, y, 2, B)).join(''), armL: p(SL.long, A) })],
    ['kimono', 'Kimono jacket', 'boho festival glam formal', '#e8799a', '#2f6b3a', (A, B, D) => ({ torso: sym(p('M66 100 Q82 94 92 100 L96 212 L70 214 L68 190Z', A) + ln('M90 102 L94 210', B, 3)), armL: p('M58 103 Q67 95 80 104 L82 180 L44 186 L52 130Z', A) }), 'flowers'],
    ['cardigan', 'Cardigan', 'cottage cozy school vintage soft', '#f4ead2', '#c17f3e', (A, B, D) => ({ torso: sym(p('M66 100 Q80 94 90 100 L96 208 L70 210 L68 190Z', A) + ln('M74 120 L76 200M82 118 L86 204', D, 1)) + [130, 155, 180].map(y => cn(94, y, 2, B)).join(''), armL: p(SL.long, A) })],
    ['vest', 'Waistcoat', 'formal vintage western steampunk', '#7a4a2a', '#e8b923', (A, B, D) => ({ torso: sym(p('M74 102 L90 104 L99 200 L92 208 L72 200Z', A)) + [140, 160, 180].map(y => cn(97, y, 1.8, B)).join('') + ln('M80 150 Q90 160 98 150', B, 1.2) })],
    ['letterman', 'Varsity jacket', 'school sporty street preppy', '#9f1239', '#f4ead2', (A, B, D) => ({ torso: sym(p('M64 100 Q80 94 92 100 L97 200 L68 200 L66 190Z', A)) + p('M66 196 L134 196 L134 206 L66 206Z', B) + `<text x="78" y="140" font-family="Georgia,serif" font-weight="900" font-size="22" fill="${B}">R</text>`, armL: p(SL.long, B) + p('M55 214 L69 214 L69 224 L55 224Z', A) })],
    ['denimjacket', 'Denim jacket', 'casual western street festival', '#3b5b92', '#e8b923', (A, B, D) => ({ torso: sym(p('M66 100 Q82 94 92 100 L97 196 L69 196 L69 188Z', A) + p('M74 128 L88 128 L88 140 L74 140Z', D)), armL: p(SL.long, A) }), 'denim'],
    ['furcoat', 'Faux fur coat', 'glam winter royal cozy', '#f5f0e6', '#e6a58f', (A, B, D) => ({ torso: sym(p('M60 98 Q82 90 94 100 L99 220 L94 300 L58 296 L64 200Z', A) + ln('M70 130 Q74 134 70 138M76 170 Q80 174 76 178M68 220 Q72 224 68 228M80 260 Q84 264 80 268', D, 1.5)), armL: p('M52 103 Q64 90 82 103 L77 168 L72 224 L48 224 L50 168Z', A) })],
    ['chainmail', 'Tabard', 'knight fantasy adventure royal', '#2b4cdb', '#e8b923', (A, B, D) => ({ torso: p('M78 100 L122 100 L124 260 L76 260Z', A) + p('M92 130 L108 130 L108 150 L100 160 L92 150Z', B) + p('M70 190 L130 190 L130 198 L70 198Z', '#7a4a2a') })],
    ['labcoat', 'Lab coat', 'scifi school chef', '#ffffff', '#2b4cdb', (A, B, D) => ({ torso: sym(p('M64 100 Q82 94 92 102 L98 214 L94 320 L62 316 L66 200Z', A) + p('M70 220 L86 220 L86 240 L70 240Z', D)) + ln('M114 132 L114 146', B, 2), armL: p(SL.long, A) })],
    ['raincoat', 'Raincoat', 'adventure casual cute spring', '#ffe14d', '#141417', (A, B, D) => ({ back: el(100, 60, 34, 36, A), torso: p('M62 98 Q100 86 138 98 L140 290 L60 290Z', A) + ln('M100 98 L100 290', D, 1.5) + [130, 170, 210].map(y => p(`M96 ${y} L104 ${y} L104 ${y + 4} L96 ${y + 4}Z`, B)).join(''), armL: p(SL.long, A) })],
    ['sash', 'Pageant sash', 'glam royal formal fun', 'none', '#e11d48', (A, B) => ({ torso: p('M70 104 L84 100 L132 196 L118 204Z', B) + star(120, 196, 7, '#e8b923') })],
  ]);

  add('back', [
    ['angel', 'Angel wings', 'fantasy fairy soft royal', '#ffffff', '#ffe14d', (A, B, D) => ({ back: sym(p('M82 120 Q30 60 6 112 Q14 140 30 150 Q20 170 34 186 Q52 188 70 168 Q60 196 80 200Z', A) + ln('M70 140 Q40 120 18 120M70 160 Q46 150 30 156', D, 1.2)) })],
    ['butterfly', 'Butterfly wings', 'fairy nature spring cute festival', '#ff7f6e', '#141417', (A, B, D) => ({ back: sym(p('M90 130 Q40 50 12 90 Q10 140 80 150Z', A) + p('M90 150 Q30 160 34 210 Q60 230 88 170Z', shade(A, .2)) + cn(40, 100, 7, B) + cn(52, 196, 5, B)) })],
    ['bat', 'Bat wings', 'goth spooky halloween dark', '#3d1a5b', '#141417', (A, B, D) => ({ back: sym(p('M86 120 Q60 70 10 80 Q20 100 14 118 Q30 112 34 132 Q46 120 52 144 Q62 130 84 160Z', A)) })],
    ['fairy', 'Fairy wings', 'fairy fantasy pastel sparkle soft', '#a8f0d0', '#c8a2ff', (A, B, D) => ({ back: sym(p('M92 130 Q50 40 26 80 Q24 120 86 146Z', A, 'opacity=".7"') + p('M92 150 Q46 170 46 214 Q70 220 90 166Z', B, 'opacity=".7"')) }), 'sparkle'],
    ['dragon', 'Dragon wings', 'fantasy knight adventure bold', '#2f6b3a', '#a3e635', (A, B, D) => ({ back: sym(p('M86 118 L20 50 L26 96 L4 104 L28 128 L12 150 L40 152 L34 178 L84 160Z', A) + ln('M86 118 L26 96M84 140 L28 128M84 152 L40 152', D, 1.4)) }), 'scales'],
    ['backpack', 'Backpack', 'school adventure casual cute', '#ff7a00', '#141417', (A, B, D) => ({ back: p('M70 110 L130 110 L134 200 L66 200Z', A), torso: ln('M76 104 L80 170M124 104 L120 170', B, 4) })],
    ['jetpack', 'Jetpack', 'space scifi hero cool', '#c4c7cf', '#ff7a00', (A, B, D) => ({ back: p('M58 110 L80 110 L80 200 L58 200Z', A) + p('M120 110 L142 110 L142 200 L120 200Z', A) + p('M60 200 L78 200 L72 226 L66 226Z', B) + p('M122 200 L140 200 L134 226 L128 226Z', B), torso: ln('M76 104 L80 170M124 104 L120 170', D, 4) }), 'metal'],
    ['bigbow', 'Giant bow', 'cute pastel glam fun', '#ff6ec7', '#ffffff', (A, B, D) => ({ back: sym(p('M100 140 Q40 100 44 150 Q40 196 100 156Z', A) + p('M100 156 L80 230 L94 226 L100 160Z', A)) + c(100, 148, 9, D) })],
    ['guitarback', 'Guitar on back', 'rock music festival cool', '#c0392b', '#141417', (A, B, D) => ({ back: `<g transform="rotate(-30 100 160)">${el(100, 210, 24, 30, A)}${el(100, 172, 18, 20, A)}${c(100, 196, 6, B)}${p('M96 60 L104 60 L104 168 L96 168Z', '#7a4a2a')}</g>` })],
    ['shell', 'Sea shell cape', 'sea fantasy beach', '#ffc8dd', '#2ec4d6', (A, B, D) => ({ back: p('M100 96 Q20 120 30 260 Q100 280 170 260 Q180 120 100 96Z', A) + ln('M100 100 L60 256M100 100 L84 266M100 100 L116 266M100 100 L140 256', D, 1.6) })],
    ['quiver', 'Arrow quiver', 'adventure fantasy nature', '#7a4a2a', '#e11d48', (A, B, D) => ({ back: `<g transform="rotate(25 100 150)">${p('M120 80 L140 80 L138 200 L122 200Z', A)}${ln('M124 82 L122 56M130 82 L130 52M136 82 L138 56', '#c4c7cf', 1.6)}${p('M118 50 L126 50 L122 60Z', B)}${p('M126 46 L134 46 L130 56Z', B)}${p('M134 50 L142 50 L138 60Z', B)}</g>` })],
    ['balloons', 'Balloon bunch', 'fun cute festival rainbow', '#e11d48', '#2b4cdb', (A, B, D) => ({ back: ln('M150 200 L140 60M150 200 L170 70M150 200 L160 40', '#6b7280', 1) + el(140, 50, 14, 17, A) + el(172, 60, 14, 17, B) + el(160, 28, 14, 17, '#ffe14d') })],
  ]);

  add('hair', [
    ['buzz', 'Buzz cut', 'cool sporty street', '#1d140f', '#000', A => ({ head: p('M75 52 Q78 26 100 26 Q122 26 125 52 Q112 40 100 40 Q88 40 75 52Z', A) })],
    ['bob', 'Bob', 'cute trendy school y2k', '#1d140f', '#000', A => ({ back: p('M70 48 Q72 20 100 20 Q128 20 130 48 L132 92 L68 92Z', A), head: p('M73 62 Q72 24 100 24 Q128 24 127 62 Q124 44 114 42 Q100 50 74 62Z', A) })],
    ['long', 'Long & straight', 'glam soft royal fantasy', '#6b4226', '#000', A => ({ back: p('M70 46 Q70 18 100 18 Q130 18 130 46 L136 196 L64 196Z', A), head: p('M73 64 Q72 22 100 22 Q128 22 127 64 Q118 40 100 38 Q82 40 73 64Z', A) })],
    ['pony', 'Ponytail', 'sporty casual cute school', '#a0663a', '#e11d48', (A, B) => ({ back: p('M118 40 Q150 60 140 130 Q134 160 126 168 Q134 120 116 62Z', A), head: p('M74 58 Q74 22 100 22 Q126 22 126 58 Q116 38 100 38 Q84 38 74 58Z', A) + c(122, 44, 4, B) })],
    ['pigtails', 'Pigtails', 'cute fun pastel school', '#f2d27a', '#ff6ec7', (A, B) => ({ back: sym(p('M76 44 Q44 50 46 110 Q48 130 56 140 Q60 96 80 58Z', A)), head: p('M74 58 Q74 22 100 22 Q126 22 126 58 Q112 40 100 46 Q88 40 74 58Z', A) + c(76, 46, 4, B) + c(124, 46, 4, B) })],
    ['afro', 'Big curls', 'retro disco bold festival', '#1d140f', '#000', (A, B, D) => ({ back: c(100, 48, 46, A), head: p('M70 56 Q66 16 100 14 Q134 16 130 56 Q120 34 100 34 Q80 34 70 56Z', A) + [[78, 26], [100, 18], [122, 26], [88, 36], [112, 36]].map(([x, y]) => cn(x, y, 3, D, 'opacity=".5"')).join('') })],
    ['buns', 'Space buns', 'y2k festival cute fun', '#ff6ec7', '#ffffff', A => ({ back: c(76, 26, 15, A) + c(124, 26, 15, A), head: p('M74 58 Q74 24 100 24 Q126 24 126 58 Q116 40 100 40 Q84 40 74 58Z', A) })],
    ['mohawk', 'Mohawk', 'rock edgy bold street', '#39ff14', '#000', A => ({ head: p('M90 44 L86 6 L96 22 L100 0 L104 22 L114 6 L110 44 Q100 38 90 44Z', A) + p('M76 54 Q78 34 92 36 L92 44 Q82 46 76 54Z', '#00000033') })],
    ['braids', 'Long braids', 'boho festival fantasy adventure', '#3e2618', '#e8b923', (A, B, D) => ({ back: p('M72 46 Q72 18 100 18 Q128 18 128 46 L128 86 L72 86Z', A), head: p('M73 62 Q72 22 100 22 Q128 22 127 62 Q118 40 100 38 Q82 40 73 62Z', A) + sym([0, 1, 2, 3, 4, 5, 6].map(i => el(74, 96 + i * 14, 6, 8, A)).join('') + c(74, 196, 3, B)) })],
    ['waves', 'Beach waves', 'beach summer glam boho soft', '#f2d27a', '#000', A => ({ back: p('M68 46 Q68 16 100 16 Q132 16 132 46 Q140 80 130 100 Q142 130 132 160 Q138 180 130 190 L70 190 Q62 180 68 160 Q58 130 70 100 Q60 80 68 46Z', A), head: p('M72 66 Q70 20 100 20 Q130 20 128 66 Q120 40 104 36 Q86 40 72 66Z', A) })],
    ['pixie', 'Pixie cut', 'trendy cool glam', '#c0392b', '#000', A => ({ head: p('M72 64 Q70 22 102 22 Q128 24 128 54 Q122 36 108 34 Q100 52 80 50 Q74 54 72 64Z', A) })],
    ['highpony', 'High ponytail', 'glam sporty ninja fantasy', '#1d140f', '#e8b923', (A, B) => ({ back: p('M96 18 Q140 0 132 70 Q128 130 116 150 Q124 80 102 22Z', A), head: p('M74 58 Q74 22 100 22 Q126 22 126 58 Q116 38 100 38 Q84 38 74 58Z', A) + c(102, 18, 5, B) })],
    ['curly', 'Long curls', 'vintage royal cottage glam', '#a0663a', '#000', (A, B, D) => ({ back: p('M66 46 Q66 14 100 14 Q134 14 134 46 L140 170 Q100 186 60 170Z', A) + [[66, 80], [134, 80], [62, 120], [138, 120], [66, 158], [134, 158]].map(([x, y]) => c(x, y, 11, A)).join(''), head: p('M72 64 Q70 20 100 20 Q130 20 128 64 Q120 40 100 38 Q80 40 72 64Z', A) + cn(84, 30, 4, D, 'opacity=".4"') + cn(114, 28, 4, D, 'opacity=".4"') })],
    ['spiky', 'Spiky hair', 'bold hero fun cool', '#ffe14d', '#000', A => ({ head: p('M70 60 L62 30 L78 34 L76 10 L92 26 L100 2 L108 26 L124 10 L122 34 L138 30 L130 60 Q118 40 100 40 Q82 40 70 60Z', A) })],
    ['sidepart', 'Side part', 'formal preppy school cool', '#3e2618', '#000', A => ({ head: p('M73 60 Q72 24 100 22 Q128 22 127 56 Q126 44 120 40 Q96 30 82 44 Q76 50 73 60Z', A) })],
    ['mullet', 'Mullet', 'retro rock western fun', '#a0663a', '#000', A => ({ back: p('M76 50 L124 50 L130 120 L70 120Z', A), head: p('M73 60 Q72 22 100 22 Q128 22 127 60 Q120 38 100 38 Q80 38 73 60Z', A) })],
    ['updo', 'Elegant updo', 'formal royal glam vintage', '#1d140f', '#e8b923', (A, B) => ({ back: el(100, 22, 20, 16, A), head: p('M74 60 Q72 26 100 26 Q128 26 126 60 Q116 36 100 36 Q84 36 74 60Z', A) + ln('M86 14 Q100 6 114 14', B, 2) })],
    ['twinbraids', 'Twin braids', 'cottage cute school western', '#d9a35b', '#e11d48', (A, B) => ({ head: p('M74 60 Q74 22 100 22 Q126 22 126 60 Q112 40 100 44 Q88 40 74 60Z', A) + sym([0, 1, 2, 3, 4].map(i => el(73, 78 + i * 13, 5.5, 7.5, A)).join('') + p('M68 140 L78 140 L76 150 L70 150Z', B)) })],
  ]);

  add('hat', [
    ['crown', 'Crown', 'royal fantasy glam gold', '#e8b923', '#e11d48', (A, B) => ({ top: p('M74 34 L74 8 L86 22 L100 2 L114 22 L126 8 L126 34Z', A) + c(100, 22, 3.5, B) + c(84, 28, 2.5, '#2b4cdb') + c(116, 28, 2.5, '#2b4cdb') }), 'metal'],
    ['tiara', 'Tiara', 'royal glam sparkle formal fantasy', '#c4c7cf', '#ff6ec7', (A, B) => ({ top: p('M76 36 Q100 20 124 36 L120 38 Q100 28 80 38Z', A) + p('M94 30 L100 12 L106 30Z', A) + c(100, 24, 3, B) }), 'metal'],
    ['beanie', 'Beanie', 'winter cozy street casual', '#e11d48', '#ffffff', (A, B, D) => ({ top: p('M72 46 Q72 12 100 12 Q128 12 128 46Z', A) + p('M70 40 L130 40 L130 52 L70 52Z', D) + c(100, 10, 7, B) })],
    ['cap', 'Baseball cap', 'sporty street casual school', '#2b4cdb', '#ffffff', (A, B, D) => ({ top: p('M74 42 Q74 16 100 16 Q126 16 126 42Z', A) + p('M100 40 L146 40 Q146 50 126 48 L100 48Z', D) + cn(100, 16, 3, B) })],
    ['cowboyhat', 'Cowboy hat', 'western adventure vintage', '#a0663a', '#141417', (A, B, D) => ({ top: p('M50 40 Q60 48 100 46 Q140 48 150 40 Q146 52 100 54 Q54 52 50 40Z', A) + p('M76 42 Q74 12 92 16 Q100 22 108 16 Q126 12 124 42Z', A) + p('M76 36 L124 36 L124 42 L76 42Z', B) })],
    ['witch', 'Witch hat', 'spooky halloween fantasy goth', '#141417', '#7b2cff', (A, B) => ({ top: p('M48 42 Q100 54 152 42 Q140 30 120 30 L96 -30 L104 4 L80 30 Q60 30 48 42Z', A) + p('M82 30 L120 30 L122 38 L80 38Z', B) })],
    ['tophat', 'Top hat', 'formal vintage steampunk glam', '#141417', '#e11d48', (A, B) => ({ top: p('M60 40 L140 40 L140 46 L60 46Z', A) + p('M78 40 L78 -6 L122 -6 L122 40Z', A) + p('M78 28 L122 28 L122 36 L78 36Z', B) })],
    ['beret', 'Beret', 'vintage trendy cool school', '#9f1239', '#141417', (A, B) => ({ top: el(96, 28, 30, 12, A) + cn(98, 16, 2, B) })],
    ['flowercrown', 'Flower crown', 'cottage fairy spring nature boho festival', '#ff6ec7', '#ffe14d', (A, B) => ({ top: ln('M72 40 Q100 24 128 40', '#2f6b3a', 3) + [[74, 38], [86, 31], [100, 28], [114, 31], [126, 38]].map(([x, y], i) => c(x, y, 5, i % 2 ? A : '#ffffff') + cn(x, y, 2, B)).join('') })],
    ['halo', 'Halo', 'fantasy soft fairy royal', '#ffe14d', '#ffffff', A => ({ top: `<ellipse cx="100" cy="0" rx="22" ry="6" fill="none" stroke="${A}" stroke-width="4"/>` })],
    ['horns', 'Devil horns', 'spooky halloween goth edgy', '#e11d48', '#000', A => ({ top: p('M80 30 Q70 16 74 2 Q80 18 90 24Z', A) + p('M120 30 Q130 16 126 2 Q120 18 110 24Z', A) })],
    ['catears', 'Cat ears', 'cute costume fun halloween', '#141417', '#ffc8dd', (A, B) => ({ top: p('M76 36 L78 8 L96 28Z', A) + p('M124 36 L122 8 L104 28Z', A) + p('M80 30 L81 16 L91 28Z', B) + p('M120 30 L119 16 L109 28Z', B) + ln('M76 34 Q100 22 124 34', A, 3) })],
    ['bucket', 'Bucket hat', 'street festival beach y2k casual', '#ffe14d', '#000', (A, B, D) => ({ top: p('M78 40 Q78 16 100 16 Q122 16 122 40Z', A) + p('M66 40 L134 40 L140 52 L60 52Z', D) }), 'check'],
    ['helmet', 'Space helmet', 'space scifi adventure cool', '#bfe9ff', '#c4c7cf', (A, B) => ({ top: `<circle cx="100" cy="60" r="44" fill="${A}" opacity=".28" stroke="${B}" stroke-width="4"/>` + ln('M76 30 Q86 20 98 18', '#ffffff', 3, 'opacity=".8"') })],
    ['headphones', 'Headphones', 'music cool street y2k', '#141417', '#ff2bd6', (A, B) => ({ top: ln('M72 58 Q72 18 100 18 Q128 18 128 58', A, 5) + p('M66 50 L78 50 L78 74 L66 74Z', B) + p('M122 50 L134 50 L134 74 L122 74Z', B) })],
    ['bow', 'Hair bow', 'cute pastel vintage glam', '#ff6ec7', '#ffffff', (A, B, D) => ({ top: p('M100 24 L80 12 L80 36Z', A) + p('M100 24 L120 12 L120 36Z', A) + c(100, 24, 5, D) })],
    ['chefhat', 'Chef hat', 'chef food', '#ffffff', '#e8e8e8', (A, B) => ({ top: p('M78 40 L78 22 Q66 18 70 6 Q76 -6 90 0 Q100 -10 110 0 Q124 -6 130 6 Q134 18 122 22 L122 40Z', A) + ln('M80 32 L120 32', B, 2) })],
    ['piratehat', 'Pirate hat', 'pirate adventure costume', '#141417', '#e8b923', (A, B) => ({ top: p('M54 40 Q100 52 146 40 Q140 12 100 8 Q60 12 54 40Z', A) + ln('M56 38 Q100 48 144 38', B, 2) + c(100, 26, 5, '#ffffff') + ln('M94 32 L106 36M106 32 L94 36', '#ffffff', 1.5) })],
    ['viking', 'Horned helmet', 'knight adventure fantasy bold', '#c4c7cf', '#f5f0e6', (A, B) => ({ top: p('M74 44 Q74 14 100 14 Q126 14 126 44Z', A) + p('M76 32 Q56 26 58 2 Q66 22 80 24Z', B) + p('M124 32 Q144 26 142 2 Q134 22 120 24Z', B) }), 'metal'],
    ['bunnyears', 'Bunny ears', 'cute costume spring fun pastel', '#ffffff', '#ffc8dd', (A, B) => ({ top: el(86, 6, 7, 24, A, 'transform="rotate(-10 86 6)"') + el(114, 6, 7, 24, A, 'transform="rotate(10 114 6)"') + el(86, 8, 3, 16, B, 'transform="rotate(-10 86 6)"') + el(114, 8, 3, 16, B, 'transform="rotate(10 114 6)"') })],
    ['partyhat', 'Party hat', 'fun festival rainbow', '#ff6ec7', '#ffe14d', (A, B) => ({ top: p('M84 34 L100 -12 L116 34Z', A) + c(100, -12, 4, B) }), 'polka'],
    ['sunhat', 'Sun hat', 'beach summer cottage glam', '#e8cf9c', '#ff7f6e', (A, B) => ({ top: el(100, 38, 56, 10, A) + p('M78 38 Q78 14 100 14 Q122 14 122 38Z', A) + p('M78 30 L122 30 L122 36 L78 36Z', B) })],
    ['headscarf', 'Headscarf', 'vintage cottage boho', '#e11d48', '#ffffff', (A, B) => ({ top: p('M70 56 Q70 18 100 18 Q130 18 130 56 Q120 34 100 34 Q80 34 70 56Z', A) + p('M126 44 L142 52 L132 60Z', A) }), 'polka'],
    ['ninjaband', 'Headband', 'ninja sporty hero', '#e11d48', '#ffffff', (A, B) => ({ top: p('M74 38 L126 38 L126 46 L74 46Z', A) + p('M126 40 L150 34 L146 44Z', A) + p('M126 44 L148 54 L140 58Z', A) })],
    ['antlers', 'Antlers', 'winter nature fantasy fun', '#7a4a2a', '#000', A => ({ top: ln('M84 30 L76 6 M78 14 L66 10 M80 20 L70 22 M116 30 L124 6 M122 14 L134 10 M120 20 L130 22', A, 4) })],
  ]);

  add('face', [
    ['shades', 'Sunglasses', 'cool summer beach street glam', '#141417', '#c4c7cf', (A, B) => ({ face: p('M80 54 L97 54 L95 66 L82 66Z', A) + p('M103 54 L120 54 L118 66 L105 66Z', A) + ln('M97 57 L103 57', B, 2) })],
    ['heartglasses', 'Heart glasses', 'cute y2k festival fun', '#ff2bd6', '#ff6ec7', A => ({ face: heart(89, 60, 6, A) + heart(111, 60, 6, A) + ln('M95 58 L105 58', A, 1.6) })],
    ['starglasses', 'Star glasses', 'fun festival rainbow y2k', '#ffe14d', '#000', A => ({ face: star(89, 60, 9, A) + star(111, 60, 9, A) })],
    ['round', 'Round glasses', 'school vintage cottage preppy', '#7a4a2a', '#000', A => ({ face: `<circle cx="90" cy="60" r="7" fill="#fff" fill-opacity=".15" stroke="${A}" stroke-width="2"/><circle cx="110" cy="60" r="7" fill="#fff" fill-opacity=".15" stroke="${A}" stroke-width="2"/>` + ln('M97 60 L103 60', A, 2) })],
    ['visor', 'Cyber visor', 'cyber scifi neon space', '#00e5ff', '#ff2bd6', (A, B) => ({ face: p('M74 52 L126 52 L122 68 L78 68Z', A, 'opacity=".85"') + ln('M78 58 L122 58', B, 1.5) })],
    ['mask', 'Masquerade mask', 'formal glam spooky royal', '#e8b923', '#7b2cff', (A, B) => ({ face: p('M76 54 Q88 48 100 58 Q112 48 124 54 Q122 70 110 68 Q104 66 100 62 Q96 66 90 68 Q78 70 76 54Z', A) + el(90, 60, 4, 3, '#141417') + el(110, 60, 4, 3, '#141417') + p('M124 54 L140 36 L132 56Z', B) }), 'sparkle'],
    ['eyepatch', 'Eye patch', 'pirate adventure costume', '#141417', '#000', A => ({ face: el(110, 60, 7, 6, A) + ln('M76 48 L124 64', A, 1.5) })],
    ['blush', 'Rosy blush', 'cute soft pastel cottage', '#ff6ec7', '#000', A => ({ face: cn(84, 70, 5, A, 'opacity=".35"') + cn(116, 70, 5, A, 'opacity=".35"') })],
    ['freckles', 'Freckles', 'cute cottage summer casual', '#7a4a2a', '#000', A => ({ face: [[84, 68], [88, 71], [81, 72], [116, 68], [112, 71], [119, 72]].map(([x, y]) => cn(x, y, 1, A)).join('') })],
    ['facestars', 'Star face gems', 'festival sparkle y2k glam', '#ffe14d', '#00e5ff', (A, B) => ({ face: star(78, 66, 3, A) + star(84, 74, 2, B) + star(122, 66, 3, A) + star(116, 74, 2, B) })],
    ['ninjamask', 'Ninja mask', 'ninja dark costume', '#141417', '#000', A => ({ face: p('M74 66 Q100 62 126 66 L124 84 Q100 92 76 84Z', A) })],
    ['facepaint', 'Hero face paint', 'hero costume bold sporty', '#e11d48', '#2b4cdb', (A, B) => ({ face: ln('M78 66 L86 66M78 70 L86 70', A, 2) + ln('M114 66 L122 66M114 70 L122 70', B, 2) })],
    ['monocle', 'Monocle', 'steampunk vintage formal', '#e8b923', '#000', A => ({ face: `<circle cx="110" cy="60" r="7" fill="#fff" fill-opacity=".2" stroke="${A}" stroke-width="2"/>` + ln('M116 64 Q120 90 112 110', A, 1) })],
    ['goggles', 'Brass goggles', 'steampunk adventure scifi', '#b87333', '#2ec4d6', (A, B) => ({ face: c(89, 60, 9, A) + c(111, 60, 9, A) + cn(89, 60, 6, B) + cn(111, 60, 6, B) + ln('M70 58 L80 58M120 58 L130 58', '#3e2618', 3) })],
    ['skullpaint', 'Skull paint', 'spooky halloween goth', '#ffffff', '#141417', (A, B) => ({ face: el(90, 60, 7, 6, B, 'opacity=".85"') + el(110, 60, 7, 6, B, 'opacity=".85"') + p('M98 68 L102 68 L100 72Z', B) })],
  ]);

  add('neck', [
    ['pearls', 'Pearl necklace', 'formal glam royal vintage', '#f5f0e6', '#000', A => ({ torso: Array.from({ length: 11 }, (_, i) => { const t = i / 10, x = 86 + 28 * t, y = 100 + Math.sin(t * Math.PI) * 12; return c(x.toFixed(1), y.toFixed(1), 2.6, A); }).join('') })],
    ['chain', 'Gold chain', 'street cool rock glam', '#e8b923', '#000', A => ({ torso: ln('M86 100 Q100 126 114 100', A, 3) + c(100, 122, 5, A) })],
    ['scarf', 'Long scarf', 'winter cozy vintage cottage', '#e11d48', '#ffffff', (A, B) => ({ torso: p('M84 92 Q100 104 116 92 L118 104 Q100 116 82 104Z', A) + p('M108 104 L120 104 L118 170 L106 170Z', A) }), 'stripes'],
    ['bowtie', 'Bow tie', 'formal preppy vintage fun', '#e11d48', '#000', A => ({ torso: p('M100 104 L88 96 L88 112Z', A) + p('M100 104 L112 96 L112 112Z', A) + c(100, 104, 3, A) })],
    ['tie', 'Necktie', 'formal school preppy', '#1b2a6b', '#e11d48', (A, B) => ({ torso: p('M96 100 L104 100 L106 108 L108 160 L100 170 L92 160 L94 108Z', A) }), 'diag'],
    ['choker', 'Choker', 'goth edgy y2k glam', '#141417', '#e11d48', (A, B) => ({ torso: p('M90 90 L110 90 L110 96 L90 96Z', A) + c(100, 99, 2.5, B) })],
    ['lei', 'Flower lei', 'beach summer fun festival', '#ff6ec7', '#ffe14d', (A, B) => ({ torso: Array.from({ length: 9 }, (_, i) => { const t = i / 8, x = 82 + 36 * t, y = 100 + Math.sin(t * Math.PI) * 18; return c(x.toFixed(1), y.toFixed(1), 4.5, i % 2 ? A : B); }).join('') })],
    ['medal', 'Gold medal', 'sporty hero fun', '#e8b923', '#2b4cdb', (A, B) => ({ torso: ln('M88 98 L100 130 L112 98', B, 4) + c(100, 136, 8, A) + star(100, 136, 4, shade(A, .4)) }), 'metal'],
    ['bandana', 'Bandana', 'western adventure street pirate', '#e11d48', '#ffffff', (A, B) => ({ torso: p('M84 94 Q100 100 116 94 L100 126Z', A) }), 'polka'],
    ['ruff', 'Royal ruff', 'royal vintage costume fantasy', '#ffffff', '#c4c7cf', (A, B) => ({ torso: el(100, 98, 24, 8, A) + ln('M80 98 L120 98', B, 1, 'stroke-dasharray="3 3"') })],
    ['pendant', 'Gem pendant', 'fantasy glam royal sparkle', '#c4c7cf', '#7b2cff', (A, B) => ({ torso: ln('M88 98 Q100 122 112 98', A, 1.5) + p('M100 118 L106 126 L100 136 L94 126Z', B) })],
  ]);

  add('prop', [
    ['handbag', 'Handbag', 'glam formal trendy', '#e11d48', '#e8b923', (A, B) => ({ hand: ln('M130 236 Q138 214 146 236', B, 2) + p('M126 236 L150 236 L154 264 L122 264Z', A) + c(138, 244, 2, B) })],
    ['umbrella', 'Umbrella', 'vintage spring adventure', '#2b4cdb', '#ffffff', (A, B) => ({ hand: ln('M138 236 L138 150', '#3e2618', 2.5) + p('M100 156 Q138 110 176 156 Q166 150 157 156 Q148 150 138 156 Q128 150 119 156 Q110 150 100 156Z', A) }), 'polka'],
    ['wand', 'Magic wand', 'fantasy fairy cute sparkle', '#e8b923', '#ff6ec7', (A, B) => ({ hand: ln('M138 238 L152 190', '#ffffff', 3) + star(153, 186, 9, A) + cn(160, 178, 2, B) + cn(146, 176, 1.5, B) })],
    ['sword', 'Sword', 'knight fantasy adventure hero pirate', '#c4c7cf', '#e8b923', (A, B) => ({ hand: p('M136 224 L140 224 L142 130 L138 120 L134 130Z', A) + p('M126 222 L150 222 L150 228 L126 228Z', B) + p('M136 228 L140 228 L140 246 L136 246Z', '#3e2618') }), 'metal'],
    ['phone', 'Phone', 'y2k trendy street cool', '#141417', '#00e5ff', (A, B) => ({ hand: p('M132 216 L146 216 L146 242 L132 242Z', A) + p('M134 218 L144 218 L144 238 L134 238Z', B) })],
    ['bouquet', 'Bouquet', 'formal spring cottage nature soft', '#ff6ec7', '#ffffff', (A, B) => ({ hand: ln('M134 244 L138 216M140 244 L140 214M146 244 L142 216', '#2f6b3a', 2) + c(132, 210, 6, A) + c(144, 206, 6, B) + c(138, 198, 6, A) + c(150, 214, 5, '#ffe14d') })],
    ['fan', 'Folding fan', 'vintage royal formal glam', '#9f1239', '#e8b923', (A, B) => ({ hand: p('M138 238 L110 200 Q138 182 166 200Z', A) + ln('M138 238 L118 196M138 238 L138 188M138 238 L158 196', B, 1) }), 'flowers'],
    ['skateboard', 'Skateboard', 'street sporty cool', '#ff7a00', '#141417', (A, B) => ({ hand: `<g transform="rotate(-70 138 236)">${p('M96 230 L180 230 Q186 236 180 242 L96 242 Q90 236 96 230Z', A)}${c(108, 246, 4, B)}${c(168, 246, 4, B)}</g>` })],
    ['balloon', 'Heart balloon', 'cute fun festival', '#e11d48', '#ffffff', A => ({ hand: ln('M138 236 Q144 200 150 160', '#6b7280', 1) + heart(150, 144, 14, A) })],
    ['trident', 'Trident', 'sea fantasy royal', '#e8b923', '#2ec4d6', A => ({ hand: ln('M138 280 L138 130', A, 3) + ln('M126 140 L126 120M150 140 L150 120M126 140 L150 140M138 130 L138 112', A, 3) }), 'metal'],
    ['lantern', 'Lantern', 'spooky halloween vintage adventure', '#e8b923', '#ff7a00', (A, B) => ({ hand: ln('M138 236 L138 246', '#3e2618', 2) + p('M128 246 L148 246 L150 276 L126 276Z', B, 'opacity=".85"') + ln('M128 246 L126 276M148 246 L150 276M126 276 L150 276M128 246 L148 246', A, 2) })],
    ['mic', 'Microphone', 'music rock glam festival', '#c4c7cf', '#141417', (A, B) => ({ hand: p('M134 222 L142 222 L141 248 L135 248Z', B) + c(138, 214, 8, A) }), 'metal'],
    ['shield', 'Shield', 'knight hero adventure fantasy', '#2b4cdb', '#e8b923', (A, B) => ({ hand: p('M116 206 L160 206 L158 240 Q138 266 118 240Z', A) + star(138, 228, 9, B) })],
    ['orb', 'Crystal orb', 'fantasy spooky scifi', '#c8a2ff', '#ffffff', (A, B) => ({ hand: c(140, 226, 13, A, 'opacity=".85"') + cn(135, 220, 4, B, 'opacity=".8"') }), 'galaxy'],
    ['guitar', 'Electric guitar', 'rock music festival bold', '#c0392b', '#141417', (A, B) => ({ hand: `<g transform="rotate(35 138 236)">${p('M134 120 L142 120 L142 226 L134 226Z', '#3e2618')}${el(138, 250, 20, 24, A)}${c(138, 252, 5, B)}</g>` })],
    ['icecream', 'Ice cream', 'food summer cute fun', '#ffc8dd', '#c17f3e', (A, B) => ({ hand: p('M130 226 L146 226 L138 252Z', B) + c(138, 220, 9, A) + cn(134, 214, 2, '#e11d48') })],
    ['teacup', 'Teacup', 'cottage vintage royal food soft', '#ffffff', '#e8799a', (A, B) => ({ hand: p('M126 224 L150 224 L146 240 L130 240Z', A) + ln('M150 228 Q158 232 148 238', A, 2) + p('M124 240 L152 240 L150 244 L126 244Z', B) })],
    ['ball', 'Basketball', 'sporty street fun', '#ff7a00', '#141417', (A, B) => ({ hand: c(140, 222, 14, A) + ln('M126 222 L154 222M140 208 L140 236M130 212 Q138 222 130 232M150 212 Q142 222 150 232', B, 1.2) })],
    ['surfboard', 'Surfboard', 'beach summer sea sporty', '#2ec4d6', '#ffffff', (A, B) => ({ hand: el(150, 220, 12, 60, A) + ln('M150 166 L150 274', B, 2) }), 'hstripes'],
    ['spatula', 'Spatula', 'chef food fun', '#c4c7cf', '#141417', (A, B) => ({ hand: ln('M138 240 L140 180', B, 3) + p('M132 160 L148 160 L148 182 L132 182Z', A) })],
    ['staff', 'Wizard staff', 'fantasy spooky adventure', '#7a4a2a', '#00e5ff', (A, B) => ({ hand: ln('M138 290 L138 118', A, 4) + c(138, 112, 8, B, 'opacity=".9"') + cn(135, 109, 2.5, '#ffffff') })],
    ['camera', 'Camera', 'trendy vintage adventure festival', '#141417', '#c4c7cf', (A, B) => ({ hand: p('M124 216 L154 216 L154 238 L124 238Z', A) + c(139, 227, 7, B) + cn(139, 227, 4, '#2b4cdb') })],
    ['lightsaber', 'Laser blade', 'scifi space cyber hero neon', '#39ff14', '#c4c7cf', (A, B) => ({ hand: p('M135 230 L141 230 L141 250 L135 250Z', B) + `<rect x="135.5" y="116" width="5" height="114" rx="2.5" fill="${A}" style="filter:drop-shadow(0 0 4px ${A})"/>` })],
  ]);

  const SLOTS = [
    { id: 'body', n: 'Body', e: '🧍' },
    { id: 'hair', n: 'Hair', e: '💇', box: '40 -10 120 130' },
    { id: 'top', n: 'Tops', e: '👕', box: '30 80 140 150', clears: ['dress'] },
    { id: 'dress', n: 'Dresses', e: '👗', box: '10 80 180 340', clears: ['top', 'bottom'] },
    { id: 'bottom', n: 'Bottoms', e: '👖', box: '35 190 130 220', clears: ['dress'] },
    { id: 'shoes', n: 'Shoes', e: '👟', box: '55 350 90 70' },
    { id: 'outer', n: 'Jackets', e: '🧥', box: '20 80 160 250' },
    { id: 'back', n: 'Back', e: '🪽', box: '-10 0 220 300' },
    { id: 'hat', n: 'Hats', e: '👒', box: '40 -40 120 120' },
    { id: 'face', n: 'Face', e: '🕶️', box: '64 30 72 60' },
    { id: 'neck', n: 'Neck', e: '📿', box: '66 78 68 100' },
    { id: 'prop', n: 'Props', e: '👜', box: '96 100 100 200' },
  ];
  const BY_ID = {}; ITEMS.forEach(i => BY_ID[i.id] = i);
  const DRAW_ORDER = ['back', 'hair', 'bottom', 'shoes', 'dress', 'top', 'outer', 'neck', 'face', 'hat', 'prop'];

  /* ---------- the face ---------- */
  const EXPR = [['smile', 'Smile'], ['grin', 'Big grin'], ['smirk', 'Smirk'], ['wink', 'Wink'], ['cool', 'Serious'], ['wow', 'Surprised'], ['pout', 'Pout']];
  function faceSvg(o) {
    const e = o.eye || EYES[0], l = o.lip || LIPS[0], x = o.expr || 'smile', sk = o.skin || SKINS[1], dk = shade(sk, -.3);
    const eye = (cx, wink) => wink ? ln(`M${cx - 5} 61 Q${cx} 56 ${cx + 5} 61`, '#2a1a10', 2) : `<ellipse cx="${cx}" cy="60" rx="5.4" ry="${x === 'wow' ? 5.4 : 4.4}" fill="#fff"/><circle cx="${cx}" cy="60.5" r="3.3" fill="${e}"/><circle cx="${cx}" cy="60.5" r="1.5" fill="#111"/><circle cx="${cx + 1.3}" cy="59" r="1" fill="#fff"/>`;
    const brows = x === 'cool' ? ln('M84 50 L96 52M104 52 L116 50', '#2a1a10', 2.2) : x === 'wow' ? ln('M84 47 Q90 43 96 47M104 47 Q110 43 116 47', '#2a1a10', 2) : ln('M84 51 Q90 47 96 50M104 50 Q110 47 116 51', '#2a1a10', 2);
    const mouth = {
      smile: `<path d="M92 74 Q100 81 108 74" fill="none" stroke="${l}" stroke-width="2.6" stroke-linecap="round"/>`,
      grin: `<path d="M90 72 Q100 86 110 72Z" fill="#fff" stroke="${l}" stroke-width="2.2" stroke-linejoin="round"/>`,
      smirk: `<path d="M93 76 Q102 78 109 72" fill="none" stroke="${l}" stroke-width="2.6" stroke-linecap="round"/>`,
      wink: `<path d="M92 74 Q100 81 108 74" fill="none" stroke="${l}" stroke-width="2.6" stroke-linecap="round"/>`,
      cool: `<path d="M93 76 L107 76" fill="none" stroke="${l}" stroke-width="2.6" stroke-linecap="round"/>`,
      wow: `<ellipse cx="100" cy="77" rx="4" ry="5" fill="${shade(l, -.4)}" stroke="${l}" stroke-width="1.6"/>`,
      pout: `<ellipse cx="100" cy="76" rx="4.5" ry="3.5" fill="${l}"/>`,
    }[x] || '';
    return eye(90, false) + eye(110, x === 'wink') + brows + ln('M100 63 Q97 69 101 70', dk, 1.4) + mouth;
  }

  /* ---------- render ---------- */
  let UID = 0;
  function render(o, opt = {}) {
    o = o || {}; const uid = opt.uid || ('rw' + (++UID)); const S = o.slots || {};
    const sk = o.skin || SKINS[1], skd = shade(sk, -.18);
    const L = { back: '', legL: '', hips: '', torso: '', armL: '', hand: '', head: '', face: '', top: '' };
    const defs = [];
    for (const slot of DRAW_ORDER) {
      if (opt.only && opt.only !== slot) continue;
      const w = S[slot]; if (!w) continue; const it = BY_ID[w.i]; if (!it) continue;
      const a = w.a || it.a, b = w.b || it.b, pat = w.p || it.p;
      let A = a;
      if (pat && pat !== 'solid' && a !== 'none') { const id = uid + slot; defs.push(patDef(id, pat, a, b)); A = `url(#${id})`; }
      let parts; try { parts = it.d(A, b, a === 'none' ? '#00000033' : shade(a, -.28)); } catch { parts = {}; }
      for (const k in parts) {
        const dst = k === 'face' ? 'face' : k;
        if (L[dst] != null) L[dst] += parts[k];
      }
    }
    const legSkin = p(BODY.legL, sk, 'stroke="' + skd + '"'), armSkin = p(BODY.armL, sk, 'stroke="' + skd + '"') + c(62, 233, 8, sk, 'stroke="' + skd + '"');
    const legs = legSkin + L.legL, arm = armSkin + L.armL;
    const h = o.h || 1;
    const vb = opt.box || '-20 -50 240 480';
    const head = `<rect x="91" y="78" width="18" height="26" fill="${skd}"/>`;
    const headTop = el(76, 62, 5, 7, sk, `stroke="${skd}"`) + el(124, 62, 5, 7, sk, `stroke="${skd}"`) + el(100, 58, 25, 29, sk, `stroke="${skd}"`) + faceSvg(o) + L.face + L.head + L.top;
    const svg = `<svg class="rwfig${opt.cls ? ' ' + opt.cls : ''}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg"${opt.w ? ` width="${opt.w}"` : ''}${opt.h ? ` height="${opt.h}"` : ''} preserveAspectRatio="xMidYMax meet"><defs><style>.o{stroke:rgba(20,16,30,.42);stroke-width:1.3;stroke-linejoin:round}</style>${defs.join('')}</defs>
<g transform="translate(100 412) scale(${h}) translate(-100 -412)"><g class="rw-body">
<g class="rw-back">${L.back}</g>
<g class="rw-legL" style="transform-origin:86px 212px">${legs}</g>
<g class="rw-legR" style="transform-origin:114px 212px">${M(legs)}</g>
<g class="rw-hips">${L.hips}</g>
<g class="rw-torso">${head}${p(BODY.torso, sk, 'stroke="' + skd + '"')}${L.torso}</g>
<g class="rw-armL" style="transform-origin:68px 106px">${arm}</g>
<g class="rw-armR" style="transform-origin:132px 106px">${M(arm)}${L.hand}</g>
<g class="rw-head" style="transform-origin:100px 90px">${headTop}</g>
</g></g></svg>`;
    return svg;
  }

  /* ---------- themes & the judge ---------- */
  const THEMES = [
    ['y2k', 'Y2K Pop', '💿', 'Glitter, butterflies and baby-tees straight out of the year 2000.', 'y2k sparkle trendy cute pastel', '#ff6ec7 #8fd3ff #c4c7cf #c8a2ff #a3e635'],
    ['royal', 'Fantasy Royalty', '👑', 'Rule the kingdom — crowns, capes and gowns fit for a throne.', 'royal fantasy formal glam', '#e8b923 #5b1a6b #9f1239 #ffffff #7b2cff'],
    ['street', 'Streetwear', '🛹', 'Hoodies, sneakers and attitude. Make the sidewalk your runway.', 'street sporty casual cool', '#141417 #ffffff #e11d48 #6b7a3a #ff7a00'],
    ['goth', 'Goth Night', '🦇', 'Dark, dramatic and a little bit spooky.', 'goth dark spooky edgy', '#141417 #9f1239 #3d1a5b #c4c7cf'],
    ['beach', 'Beach Day', '🏖️', 'Sun, sand and something cute to wear to the waves.', 'beach summer casual cute sea', '#2ec4d6 #ff7f6e #ffe14d #ffffff #e8cf9c'],
    ['space', 'Space Explorer', '🚀', 'Suit up for a mission to the stars.', 'space scifi adventure cool', '#c4c7cf #1b2a6b #ffffff #00e5ff #ff7a00'],
    ['cottage', 'Cottagecore', '🌼', 'Picnics, wildflowers and freshly baked bread.', 'cottage nature cute vintage soft spring', '#f4ead2 #9cb380 #ffc8dd #7a4a2a #fff3b0'],
    ['sport', 'Sports Star', '🏆', 'Champion energy. Jerseys, sneakers and medals.', 'sporty street casual hero', '#e11d48 #2b4cdb #ffffff #ffe14d'],
    ['rock', 'Rockstar', '🎸', 'Leather, chains and a sold-out stadium tour.', 'rock edgy dark cool music', '#141417 #e11d48 #c4c7cf'],
    ['winter', 'Winter Wonderland', '❄️', 'Cozy layers for a snowy day.', 'winter cozy sparkle', '#ffffff #d6f1ff #c4c7cf #1b2a6b #e11d48'],
    ['cyber', 'Cyberpunk', '🌃', 'Neon city, glowing visors and chrome.', 'cyber scifi edgy neon', '#ff2bd6 #00e5ff #141417 #7b2cff'],
    ['pirate', 'Pirate Captain', '🏴‍☠️', 'Sail the seven seas in style.', 'pirate adventure vintage', '#7a4a2a #141417 #9f1239 #e8b923 #f5f0e6'],
    ['fairy', 'Fairy Garden', '🧚', 'Wings, petals and a sprinkle of magic.', 'fairy fantasy nature cute sparkle', '#a8f0d0 #c8a2ff #ffc8dd #e8b923'],
    ['gala', 'Red Carpet Gala', '🌹', 'The cameras are flashing. Serve elegance.', 'formal glam sparkle royal', '#141417 #e8b923 #e11d48 #c4c7cf #ffffff'],
    ['halloween', 'Spooky Halloween', '🎃', 'Trick or treat! Costumes encouraged.', 'spooky halloween costume goth', '#ff7a00 #141417 #7b2cff #a3e635'],
    ['hero', 'Superhero', '🦸', 'Capes on. Save the city in style.', 'hero costume sporty bold', '#e11d48 #2b4cdb #ffe14d #141417'],
    ['pastel', 'Pastel Dream', '🍬', 'Soft, sweet and dreamy colours only.', 'pastel cute soft', '#ffc8dd #bde0fe #a8f0d0 #c8a2ff #fff3b0'],
    ['black', 'All Black', '🖤', 'Head to toe in black. Silhouette is everything.', 'edgy dark formal cool goth', '#141417 #33363d'],
    ['rainbow', 'Rainbow Explosion', '🌈', 'Every colour, all at once. The louder the better.', 'rainbow bold fun festival', 'rainbow'],
    ['70s', 'Retro 70s', '🕺', 'Flares, platforms and a disco ball.', 'retro disco vintage boho', '#ff7a00 #d9a514 #7a4a2a #14b8a6 #e8b923'],
    ['safari', 'Safari Adventure', '🦁', 'Into the wild — practical and stylish.', 'adventure nature casual', '#c3b091 #6b7a3a #7a4a2a #f4ead2'],
    ['sea', 'Under the Sea', '🐚', 'Mermaids, pearls and ocean shimmer.', 'sea fantasy beach glam', '#2ec4d6 #14b8a6 #ff7f6e #f5f0e6 #c8a2ff'],
    ['west', 'Wild West', '🤠', 'Saddle up, partner.', 'western vintage adventure', '#7a4a2a #c3b091 #9f1239 #3b5b92'],
    ['school', 'School Days', '🎒', 'Back to class in your best uniform.', 'school preppy casual', '#1b2a6b #ffffff #9f1239 #6b7280'],
    ['pjs', 'Pajama Party', '🛌', 'Sleepover time. Comfy and cute.', 'sleep cozy cute pastel', '#bde0fe #ffc8dd #ffffff #c8a2ff'],
    ['ninja', 'Ninja Shadow', '🥷', 'Silent, swift and very cool.', 'ninja dark sporty costume', '#141417 #33363d #e11d48'],
    ['spring', 'Spring Bloom', '🌷', 'Everything is blooming.', 'spring nature cute pastel cottage', '#ffc8dd #9cb380 #fff3b0 #ffffff #e8799a'],
    ['steam', 'Steampunk', '⚙️', 'Brass, gears and Victorian adventure.', 'steampunk vintage adventure', '#7a4a2a #b87333 #e8b923 #141417'],
    ['knight', 'Knights & Dragons', '🐉', 'Defend the castle!', 'knight fantasy adventure hero', '#c4c7cf #9f1239 #e8b923 #2f6b3a'],
    ['chef', "Chef's Kitchen", '👩‍🍳', 'Five-star fashion, five-star food.', 'chef food casual', '#ffffff #e11d48 #141417'],
    ['fest', 'Music Festival', '🎪', 'Main stage, flower crowns and sunshine.', 'festival boho fun sparkle music', '#d9a514 #ff7f6e #2ec4d6 #ffffff'],
    ['ice', 'Ice Queen', '🧊', 'Frozen elegance that sparkles.', 'winter royal fantasy sparkle', '#d6f1ff #ffffff #c4c7cf #c8a2ff #8fd3ff'],
    ['arcade', 'Neon Arcade', '🕹️', 'Insert coin. Glow like a high score.', 'neon retro fun cyber', '#39ff14 #ff2bd6 #00e5ff #ffe14d'],
    ['blue', 'Monochrome Blue', '💙', 'Only blues. Any shade you like.', 'cool', '#2b4cdb #1b2a6b #8fd3ff #3b5b92 #d6f1ff'],
    ['candy', 'Candy Land', '🍭', 'Sugar-sweet and bursting with fun.', 'cute food pastel fun', '#ff6ec7 #ffc8dd #a8f0d0 #ffe14d #ffffff'],
    ['vintage', 'Vintage Glam', '🎞️', 'Old Hollywood with pearls and fans.', 'vintage glam formal', '#9f1239 #f5f0e6 #141417 #e8b923'],
  ].map(([id, n, e, blurb, tags, cols]) => ({ id, n, e, blurb, tags: tags.split(' '), colors: cols === 'rainbow' ? null : cols.split(' '), rainbow: cols === 'rainbow' }));
  const THEME = {}; THEMES.forEach(t => THEME[t.id] = t);

  const dist = (x, y) => { const a = hex(x), b = hex(y); return Math.sqrt((a[0] - b[0]) ** 2 * .3 + (a[1] - b[1]) ** 2 * .59 + (a[2] - b[2]) ** 2 * .11); };
  const hue = h => { const [r, g, b] = hex(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .12) return -1; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  const worn = o => DRAW_ORDER.map(s => o && o.slots && o.slots[s]).filter(w => w && BY_ID[w.i]);
  /* fit: 0..1 how well an outfit matches a theme (tags + colour story + readability) */
  function fit(o, th) {
    if (typeof th === 'string') th = THEME[th]; if (!th || !o) return 0;
    const W = worn(o); if (!W.length) return 0;
    let tag = 0, tagN = 0;
    for (const w of W) { const it = BY_ID[w.i], hit = it.t.filter(t => th.tags.includes(t)).length; tag += Math.min(2, hit); tagN++; }
    const tagScore = Math.min(1, tag / Math.max(5, tagN * 1.1));
    const cols = []; for (const w of W) { const it = BY_ID[w.i]; const a = w.a || it.a; if (a && a !== 'none' && !['face', 'hair'].includes(it.s)) { cols.push(a); const pt = w.p || it.p; if (pt && pt !== 'solid') cols.push(w.b || it.b); } }
    let colScore = .5;
    if (cols.length) {
      if (th.rainbow) { const hs = new Set(cols.map(hue).filter(h => h >= 0).map(h => Math.floor(h / 45))); colScore = Math.min(1, hs.size / 6); }
      else colScore = cols.reduce((s, cc) => s + Math.max(0, 1 - Math.min(...th.colors.map(t => dist(cc, t))) / 120), 0) / cols.length;
    }
    const pats = new Set(W.map(w => w.p || BY_ID[w.i].p).filter(x => x !== 'solid')).size;
    const covered = (o.slots.dress || (o.slots.top && o.slots.bottom)) ? 1 : (o.slots.top || o.slots.bottom) ? .5 : 0;
    const clarity = Math.max(0, 1 - Math.max(0, pats - 2) * .25) * (W.length >= 4 ? 1 : W.length / 4);
    return Math.max(0, Math.min(1, tagScore * .5 + colScore * .3 + clarity * .1 + covered * .1));
  }
  const dressedEnough = (o, base) => { const W = worn(o); if (W.length < 3) return false; if (!(o.slots.dress || o.slots.top)) return false; if (base) { const changed = Object.keys(Object.assign({}, o.slots, base.slots)).filter(k => JSON.stringify(o.slots[k] || null) !== JSON.stringify(base.slots[k] || null)).length; if (changed < 2) return false; } return true; };

  /* a CPU-styled outfit: skill 0..1 = how hard it tries to match the theme */
  function randomOutfit(th, skill = .6, rng = Math.random) {
    if (typeof th === 'string') th = THEME[th];
    const pick = a => a[Math.floor(rng() * a.length)];
    const o = { skin: pick(SKINS.slice(0, 9)), eye: pick(EYES), lip: pick(LIPS), expr: pick(EXPR)[0], h: +(0.94 + rng() * .1).toFixed(2), slots: {} };
    const choose = slot => {
      const pool = ITEMS.filter(i => i.s === slot); if (!th) return pick(pool);
      const scored = pool.map(i => ({ i, s: i.t.filter(t => th.tags.includes(t)).length + rng() * (1.6 - skill * 1.4) })).sort((a, b) => b.s - a.s);
      return rng() < skill ? scored[0].i : pick(scored.slice(0, Math.max(3, Math.round(pool.length * (1 - skill))))).i;
    };
    const color = (it, k) => { if (th && th.colors && rng() < skill + .15) return pick(th.colors); if (th && th.rainbow) return pick(COLORS)[1]; return rng() < .5 ? it[k] : pick(COLORS)[1]; };
    const put = slot => { const it = choose(slot); if (!it) return; const w = { i: it.id, a: slot === 'hair' ? (rng() < .8 ? pick(HAIRS.slice(0, 8)) : pick(HAIRS)) : (it.a === 'none' ? 'none' : color(it, 'a')), b: color(it, 'b'), p: rng() < .25 ? pick(PATTERNS)[0] : it.p }; if (slot === 'hair') w.p = 'solid'; o.slots[slot] = w; };
    put('hair'); if (rng() < .3) put('dress'); else { put('top'); put('bottom'); } put('shoes');
    ['outer', 'hat', 'face', 'neck', 'prop', 'back'].forEach(s => { if (rng() < (s === 'back' ? .25 : .45)) put(s); });
    return o;
  }
  const baseOutfit = () => ({ skin: SKINS[1], eye: EYES[0], lip: LIPS[0], expr: 'smile', h: 1, slots: { hair: { i: 'bob', a: HAIRS[2] }, top: { i: 'tee', a: '#ffffff' }, bottom: { i: 'jeans' }, shoes: { i: 'sneakers' } } });

  window.RW = { SLOTS, ITEMS, BY_ID, THEMES, THEME, COLORS, PATTERNS, SKINS, HAIRS, EYES, LIPS, EXPR, render, patDef, fit, randomOutfit, baseOutfit, dressedEnough, shade };
})();

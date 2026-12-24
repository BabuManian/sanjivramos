/* Call of Battle: hand-laid missions and survival fields.
   Each route is a list of pieces read left to right; heights are above the lowest ground.
   f flat ground, u/d step up or down, p spiked pit, m pit with a moving raft, v lift shaft, b crumbling bridge,
   ( ) tunnel, l ledge at a height, h two-storey house, x scaffold, c low cover, k crates, w wall you have to shoot,
   i ice, g mud, e / E belt pushing right / left, o mines, j fire or steam jets, a artillery zone,
   !letters: a squad (r rifle, u runner, s sniper, h heavy, d drone, t turret, S shield, M mortar, B walker, G gunship) */
(() => {
  const MISSIONS = [
    { name: 'Landing Zone', th: 0, tip: 'Trenches and low cover',
      map: 'f480 c f120 k2 f160 !rr f240 u50 f170 c f90 !r f190 d50 f160 x f220 !ru k2 f220 p80 f260 c f60 !rr f260 u50 f130 u50 f240 !ru f200 d100 f260 k3 f120 !rru f420' },
    { name: 'Dune Outpost', th: 0, tip: 'Climb the dunes, break into the fort',
      map: 'f420 u40 f150 u40 f150 u40 f180 !rr f160 d120 f220 !uu f180 l100 f200 w f60 h300 !rs f260 w f200 c f60 !rr f120 x f260 !su f180 p110 f200 u60 f120 h260 !rrs f240 d60 f420' },
    { name: 'Pine Ridge', th: 1, tip: 'Up the cliffs: mud, lifts and drones',
      map: 'f420 g220 !ru f120 u90 f160 u80 f200 !rs f140 m260 f240 !dd f160 c f100 d90 g240 !uur f160 v150 u80 f260 !sr f120 p120 f160 p120 f240 !dru f160 d160 f200 x f200 g200 !rrs f420' },
    { name: 'River Crossing', th: 1, tip: 'Crumbling bridges, or the slow rafts',
      map: 'f420 k2 f160 !rr f120 b420 f200 c f60 !hr f200 g200 m380 f220 !su f120 u60 f100 b300 f60 !Sr f240 d60 m300 f160 l110 f160 !dd f100 b520 f180 !hsr f160 g180 f100 k3 f120 !rru f400' },
    { name: 'Frozen Pass', th: 2, tip: 'Through the mountain, or over its roof',
      map: 'f360 i260 !ru f100 u60 i200 p110 i180 !rs f120 l90 ( f220 !t f160 c f240 !Su f220 ) f200 d60 i320 !uuu f80 p120 f60 p120 i220 !rs l90 ( f160 o2 f200 !tr f120 w f220 ) f160 u80 i240 !srr f160 d80 f420' },
    { name: 'Ice Station', th: 2, tip: 'Belts, steam and guard rooms',
      map: 'f380 w f120 !rr f100 h280 !t e320 j2 f160 !hr f100 E340 j2 f180 l100 f120 v170 u100 f200 !dds f160 h300 !rS f100 d100 ( e260 j2 f140 !t E260 f140 w f120 ) f200 !hhr f160 i240 p120 i200 !srd f420' },
    { name: 'Downtown', th: 3, tip: 'Rooftop to rooftop',
      map: 'f380 c f100 !rr f120 l100 f160 u110 f260 !rs p130 f220 !uu p130 f120 u50 f240 !dr m280 f260 !sh p130 f180 d60 f140 x f160 !Sr b260 f200 u60 f220 !ssr p140 f260 !hdu f140 d160 f220 w f120 !rrh f420' },
    { name: 'Blackout', th: 3, tip: 'The subway: dark, mined and guarded',
      map: 'f380 !rr f160 ( f240 o2 f160 !Su f240 c f160 !t f180 ) f160 p120 f160 !dd ( f200 e240 o2 f120 !Sr w f180 !uuu f200 E220 o1 f160 !ht f160 ) f180 m300 f160 l90 ( f200 j2 f200 !SS f200 o3 f160 w f200 !hr f160 ) f200 !Mdd f420' },
    { name: 'Ash Fields', th: 4, tip: 'Under fire, between the lava',
      map: 'f360 a700 !rr f80 p120 f180 c f200 !u f120 p130 f160 j2 f200 !hu f100 ( f260 !Sr f200 ) a800 p120 f120 p120 f160 !Mu f200 u70 f200 j3 f160 !ts f160 d70 m360 f200 !hSd f120 a600 b300 f200 !MMr f200 j2 f420' },
    { name: 'Iron Walker', th: 4, tip: 'Reach the foundry, then face the machine',
      map: 'f360 w f160 !hr e300 j2 f160 !Su p130 f200 v160 u100 f220 !tM f160 d100 a500 !uur f160 b320 f240 !hd f300 l110 f240 u70 f110 d70 f240 l120 f200 !B f240 u70 f110 d70 f200 l110 f420' },
    { name: 'Dam Break', th: 5, tip: 'Everything at once, up the dam wall',
      map: 'f360 g200 !Sr f100 b340 f160 !Mu f120 v170 u110 f220 !tr E260 j2 f160 !hu m300 f200 !dds f100 d110 ( f160 o2 e240 !SS j2 f140 w f160 !ht f160 ) a600 !rrM p130 f100 p130 f100 b260 f200 !Shu f120 u60 f100 u60 i240 !ssd f160 d120 f420' },
    { name: 'Skyfall', th: 6, tip: 'Across the carrier wrecks to the gunship',
      map: 'f360 !rS f160 m320 f160 !dd p130 f160 e240 p130 f180 !hM f120 b360 f180 !uuu f100 v160 u110 f200 !tss f140 m340 f200 !Shr f160 d110 ( f200 o2 f160 !SuM f200 ) f200 p120 f260 l110 f200 c f240 l130 f180 !G f260 c f240 l110 f460' },
  ];
  const FIELDS = [
    { name: 'Crossfire', th: 3, map: 'f340 l110 f260 k1 f160 l190 f120 u70 f60 d70 f120 l190 f200 k1 f260 l110 f340' },
    { name: 'The Pit', th: 1, map: 'f360 c f160 u60 f120 l110 f60 m320 f180 c f100 m320 f60 l110 f120 d60 f160 c f360' },
    { name: 'Rooftops', th: 6, map: 'f260 u80 f240 p120 f220 u60 f200 l110 f80 b260 f200 l110 f80 d60 f220 p120 f240 d80 f260' },
    { name: 'Bunker', th: 2, map: 'f340 i200 l90 ( f240 c f160 ) f160 u60 f120 d60 f160 ( f160 c f240 ) l90 f20 i200 f340' },
    { name: 'Foundry', th: 4, map: 'f320 e260 j2 f160 l110 p120 f200 c f120 l190 f160 j2 f160 c f200 p120 l110 f160 j2 E260 f320' },
  ];
  const FOE = { r: 'rifle', u: 'rush', s: 'sniper', h: 'heavy', d: 'drone', t: 'turret', S: 'shield', M: 'mortar', B: 'boss', G: 'ship' };

  function build(map, GROUND) {
    const W = { solids: [], crates: [], ledges: [], groups: [], zones: [], mines: [], jets: [], tunnels: [], pits: [] };
    let x = 0, lv = 0, seg = { x: -400, y: GROUND }, tun = null; const top = () => GROUND - lv;
    const close = () => { if (x > seg.x) W.solids.push({ x: seg.x, y: seg.y, w: x - seg.x, h: 760 - seg.y, g: true }); };
    const open = nx => { x = nx; seg = { x, y: top() }; };
    const ledge = (lx, up, w, o) => W.ledges.push(Object.assign({ x: lx, y: top() - up, w, h: 12, base: top() }, o));
    const gap = n => { close(); W.pits.push({ x, w: n, y: top() }); const a = x; open(x + n); return a; };
    for (const tok of map.trim().split(/\s+/)) {
      const c = tok[0], n = +tok.slice(1) || 0;
      if (c === 'f') x += n;
      else if (c === 'u' || c === 'd') { close(); lv += c === 'u' ? n : -n; open(x); }
      else if (c === 'p') gap(n);
      else if (c === 'm') { const a = gap(n); ledge(a + 10, 0, 100, { mv: [n - 120, 0, 2.6 + n / 160], x0: a + 10, y0: top() }); }
      else if (c === 'v') { const a = gap(110); ledge(a + 5, 0, 100, { mv: [0, -n, 4.4], x0: a + 5, y0: top() }); }
      else if (c === 'b') { const a = gap(n), k = Math.round(n / 65); for (let i = 0; i < k; i++) ledge(a + i * n / k + 2, 0, n / k - 4, { crumble: true, y0: top(), plank: true }); }
      else if (c === '(') tun = x;
      else if (c === ')') { W.solids.push({ x: tun, y: top() - 180, w: x - tun, h: 60, roof: true }); W.tunnels.push({ x: tun, w: x - tun, y: top() - 120, h: 120 }); tun = null; }
      else if (c === 'l') ledge(x - 60, n, 130);
      else if (c === 'h') { const h0 = top(); W.solids.push({ x: x + 10, y: h0 - 220, w: 14, h: 130 }, { x: x + n - 24, y: h0 - 220, w: 14, h: 130 }); ledge(x + 24, 110, n * .55, { noleg: true }); ledge(x + n * .3, 220, n * .7 - 24, { noleg: true }); W.tunnels.push({ x: x + 10, w: n - 20, y: h0 - 220, h: 220, house: true }); x += n; }
      else if (c === 'x') { ledge(x, 90, 130); ledge(x + 100, 180, 130); x += 240; }
      else if (c === 'c') { W.solids.push({ x, y: top() - 44, w: 44, h: 44 }); x += 44; }
      else if (c === 'k') { for (let i = 0; i < n; i++) W.crates.push({ x: x + i * 44, y: top() - 40, w: 40, h: 40, hp: 80 }); if (n > 1) W.crates.push({ x: x + 22, y: top() - 80, w: 40, h: 40, hp: 80 }); x += n * 44; }
      else if (c === 'w') { for (let i = 0; i < (tun == null ? 4 : 3); i++) W.crates.push({ x, y: top() - 40 * (i + 1), w: 40, h: 40, hp: 110, wall: true }); x += 40; }
      else if (c === 'i' || c === 'g' || c === 'e' || c === 'E') { W.zones.push({ k: { i: 'ice', g: 'mud', e: 'belt', E: 'belt' }[c], dir: c === 'E' ? -1 : 1, x, w: n, y: top() }); x += n; }
      else if (c === 'o') { for (let i = 0; i < n; i++) W.mines.push({ x: x + 45 + i * 105, y: top() }); x += 60 + n * 105; }
      else if (c === 'j') { for (let i = 0; i < n; i++) W.jets.push({ x: x + 50 + i * 120, y: top(), ph: i * .9 }); x += 40 + n * 120; }
      else if (c === 'a') { W.zones.push({ k: 'fire', x, w: n, y: top(), next: 0 }); x += 160; }
      else if (c === '!') W.groups.push({ x, list: [...tok.slice(1)].map(k => FOE[k]), done: false });
      else throw new Error('unknown piece ' + tok);
    }
    x += 400; close(); W.len = x - 400; W.solids.push({ x: -60, y: -400, w: 60, h: 860 }, { x: W.len, y: -400, w: 60, h: 1200 });
    return W;
  }
  window.BattleFields = { MISSIONS, FIELDS, build };
})();

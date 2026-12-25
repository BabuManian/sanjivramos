/* Sanji Kart: the 68 built-in tracks. Every one is drawn by hand as its own route.
   Row: [name, theme, road width, metres per grid square, height profile, features, route]
   Route: corner points "x,y" on a grid (the first edge is the start straight), or "fn:…" for a curve.
   Roads may cross: the later pass becomes a bridge over the earlier one.
   Height profile: metres at even steps along the lap. "auto" bridges are added on top of it.
   Features, a letter and a count:
     T tunnel · S split route · J jump · P boost pad · I ice · M mud · B conveyor · Q quicksand
     H swinging hammer · R rolling barrier · G geyser · D sliding gate · C crusher · W spinner · O oil · U bumper · K crates · N cones · L pillars */
(() => {
const TRACKS = [
  // ---- the first twelve: one idea each, then two
  ['Sunny Speedway', 'sunny', 19, 46, '0 0 3 5 3 0', 'P3 J1 N2 K1 S1', '1,6 7,6 9,5 9,2 7,1 5.5,2.4 4,1 1,1 0,3 0,5'],
  ['Candy Canyon', 'candy', 16, 44, '0 2 6 10 8 4 1', 'P2 J1 U3 M1 T1', '0,8 9,8 9,0 0,0 0,4.7 6,4.7 6,2 3,2 3,6.5 0,6.5'],
  ['Frostbite Pass', 'frost', 15, 44, '0 0 3 8 13 18 22 16 6', 'I3 P2 J1 L2 T1 R1', '0,6 8,6 8,1 1,1 1,2.1 6,2.1 6,3.2 1,3.2 1,4.3 6,4.3 6,5 0,5'],
  ['Magma Loop', 'lava', 15, 40, '0 0 2 4 6 3 1', 'G3 C2 P2 J1 O1', '0,7 7,7 8,5 2,1 0,2 0,4 2,5 8,1 10,2 10,8.3 1,8.3'],
  ['Neon Boulevard', 'neon', 17, 44, '0 0 0 6 6 0 0', 'B2 D2 P3 T1 W1 S1', '0,6 5,6 5,4 8,4 8,6 10,6 10,0 7,0 7,2 3,2 3,0 0,0'],
  ['Coconut Bay', 'beach', 17, 46, '0 1 4 7 3 5 1', 'Q2 J2 P2 K2 S1', '0,5 4,6 7,5.4 9,6.6 10,4 8.5,2.5 9,0.5 6,0 5,2 3.4,3.4 2.4,1.4 0.5,1'],
  ['Orbit Ring', 'space', 16, 42, '0 3 8 14 10 5 2', 'W2 J2 P2 U2 T1 D1', '1,8.7 6.5,8.7 9,6 9,2.5 6.5,0 2.5,0 0,2.5 0,4.5 2,5.6 5.5,5.6 6.9,3.8 5.3,2 3.3,2.2 3,4 3,7.2 0,7.2'],
  ['Haunted Hollow', 'haunt', 14, 45, '0 2 1 6 3 9 2', 'H3 M2 L2 T1 O1 P1', '0,7 5,7 4,5.4 7,5.4 6,3.8 9,3.8 8,1 6,2.2 5,0 3,2.6 1,1 0,4'],
  ['Dune Rally', 'desert', 18, 48, '0 6 1 8 2 10 3', 'Q3 J3 R2 P2 S1', '0,6 6,6 8,7 10,5.5 9.5,3 6.5,3.8 5.5,2.3 8,0.5 4,0 2.5,1.8 3,4 0.8,3.5'],
  ['Jungle Falls', 'jungle', 14, 42, '0 2 5 3 8 4 2', 'M2 R2 T2 J1 K2 P2', '0,7 8,7 8,2 2,2 2,5 10,5 10,0 5,0 5,3.5 0,3.5'],
  ['Cloud Highway', 'sky', 17, 48, '0 8 16 24 14 6 2', 'J3 B2 P3 S1 H1', '0,4 9,4 10,3 9,2 4,2 4,1 10,1 10,0 1,0 0,1'],
  ['Iron Keep', 'castle', 14, 44, '0 0 4 8 8 4 0', 'D2 H2 C2 T2 L2 P2', '0,8 8,8 8,6 6.5,6 6.5,4.5 8,4.5 8,0 5.5,0 5.5,1.8 3.5,1.8 3.5,0 0,0 0,3 1.6,3 1.6,5 0,5'],
  // ---- fifty-two more, harder cup by cup
  ['Windmill Fields', 'sunny', 16, 46, '0 0 4 2 6 3 0', 'W3 P2 J1 N2 S1', '0,6 4,6 4,8 6,8 6,5 10,5 10,3 7,3 7,0 4.5,0 4.5,3.5 0,3.5'],
  ['Lighthouse Point', 'beach', 16, 46, '0 2 9 12 6 2 0', 'Q2 R1 P2 J1 S1 K1', '0,5 5,5 10,8 11,7 6.5,3.8 6.5,0 3,0 3.5,2.5 0,2'],
  ['Cursive Clouds', 'sky', 15, 42, '0 4 10 6 12 6 2', 'J2 P3 B1 H1 U2', '8,9.6 0,9.6 -1,7.7 0,6 4,6 5,4 3.5,2.3 2,4 3,8 8,8 9.6,6 8,4.2 6.6,6'],
  ['Caldera Rim', 'lava', 15, 44, '10 12 12 12 2 0 2 10', 'G3 C1 P2 J2 T1', '0,6 3,8 7.5,8 10,5.5 10,2.5 7.5,0 6,4.5 4.5,4.5 3,0 0.5,2'],
  ['Mesa Boomerang', 'desert', 17, 46, '0 0 9 9 14 4 0', 'Q2 J2 S2 R1 P2', '1,0 5.5,4.5 10,0 11.5,1 6.5,7 4.5,7 -0.5,1'],
  ['Pretzel Factory', 'candy', 15, 42, '0 1 2 4 2 1 0', 'B3 U3 C1 P2 T1', 'fn:knot,2,3,150,56'],
  ['Comet Tail', 'space', 16, 44, '0 0 6 12 18 8 2', 'W2 J2 D2 P3 S1', '0,3.5 7,3.5 8,1 10.5,0.5 12,3 11,6 8,6.5 6.5,5 0,6.5 -1.2,5'],
  ["Dragon's Spine", 'castle', 14, 43, '0 0 8 3 8 3 10 4', 'H3 D1 L2 T1 J1 P2', '0,8 9,8 10.5,6.5 9,5 7.5,6.5 6,5 4.5,6.5 3,5 3,3 8,3 8,1.5 1,1.5 0,3'],
  ['Pixel Maze', 'neon', 14, 40, '0 0 0 5 5 0 5 0', 'D3 B2 C1 P2 T1', '0,8 7,8 7,6.6 2,6.6 2,3 4,3 4,5.2 6,5.2 6,3 8,3 8,5 10,5 10,1 0,1'],
  ['Vine Loop', 'jungle', 14, 1, '0 3 9 14 8 3', 'M2 R2 K2 T2 J1 P2', 'fn:limacon,105,215'],
  ['Snowflake Ring', 'frost', 15, 1, '0 5 1 6 2 7 1', 'I4 U3 R1 P2 J1', 'fn:petal,175,46,6'],
  ['Spiderweb Twist', 'haunt', 14, 42, '0 0 4 9 5 1 8', 'H2 O2 M2 T2 L1 P2', '0,9 7,9 10,5 7.5,0.5 2.5,0.5 0,4 2,6.3 6,6.3 7.8,4.3 6.3,2.3 3.8,2.3 3.2,4 3.2,7.6 0,7.6'],
  ['Clover Interchange', 'sunny', 14, 1, '0 0 0 0', 'B2 N2 P3 R1 K1', 'fn:trochoid,175,62,5'],
  ['Riptide', 'beach', 15, 44, '0 0 2 8 1 9 2 11 3', 'Q3 J2 R2 P2 U2', '0,7.5 10,7.5 11,5.5 9.5,3.5 8,5.5 6.5,3 5,5.5 3.5,2.5 2,5.5 0.5,2.5 -1,5'],
  ['Feather Drop', 'sky', 16, 46, '28 30 26 20 9 0 3 12 22', 'J3 H2 P3 S1 B1', '0,2 8,2 10,0.5 12,2 11.5,5 8,4.2 5,6 1,5.5 -1,4'],
  ['Ember Hourglass', 'lava', 15, 48, '0 0 9 0 0 9', 'G3 S2 C2 J2 P1', '0,7 8,7 4.9,4 8,1 0,1 3.3,4'],
  ['Pyramid Steps', 'desert', 14, 46, '0 0 6 12 18 24 18 9 2', 'C3 Q2 D2 J1 T1 P1', '0,8 10,8 10,6.5 8.5,6.5 8.5,4.5 7,4.5 7,2.5 5.5,2.5 5.5,0.5 3.5,0.5 3.5,3 2,3 2,5.5 0,5.5'],
  ['Lollipop Swirl', 'candy', 14, 40, '0 0 4 9 6 3 2', 'U4 B2 M1 P3 J1', '0,6.5 5.5,6.5 7,9 10.5,9 13,6.5 12.5,2.5 9.5,0.8 7,2.2 6.8,4.8 8.5,6.6 10.6,5.4 10.2,3.3 8.6,3.6 5,4.8 0,4.8'],
  ['Nebula Knot', 'space', 14, 1, '0 2 4 2', 'W3 D2 P3 T1 G2', 'fn:knot,2,5,145,42'],
  ['Drawbridge Dash', 'castle', 14, 46, '0 0 2 6 4 2 0', 'D3 H2 C2 J2 P2', '0,3 6,3 6,8 10,8 10,5 3,5 3,0 0,0'],
  ['Synth Overpass', 'neon', 16, 46, '0 0 4 0 0 4', 'B3 S1 D2 P3 W2', '1,2 9,6 11,5.5 11,2.5 9,2 1,6 -1,5.5 -1,2.5'],
  ['Canopy Serpent', 'jungle', 13, 42, '0 5 12 5 14 5 16 8 2', 'M3 R3 K2 T1 J1 P1', '0,0 9,0 9,5.5 7.7,5.5 7.7,1.6 6.3,1.6 6.3,6.5 4.9,6.5 4.9,1.6 3.5,1.6 3.5,4.5 0,4.5'],
  ['Frozen Lake', 'frost', 18, 46, '6 3 0 0 0 4 9', 'I5 R3 J1 P2 S1', '0,5 5,5 6,7 9,7.5 11,5.5 11,2 8.5,0.5 6,1.5 4.5,3.2 0.5,2.5'],
  ['Graveyard Shift', 'haunt', 14, 42, '0 0 5 9 3 8 2', 'H4 L3 M2 O2 T1 P1', '0,7 6,7 6,5 2,4.5 8.5,3 9,8.5 11,8 10.5,0.5 1,1'],
  ['Peanut Park', 'sunny', 16, 42, '0 0 7 0 0 7 0', 'S2 U3 W2 J2 P2', '0.5,7.5 4,7.5 5.5,4.8 7,7.5 10.5,7.5 12,5.5 12,2.5 10.5,0.5 7,0.5 5.5,3.4 4,0.5 0.5,0.5 -1,2.5 -1,5.5'],
  ['Heart Reef', 'beach', 15, 46, '0 6 12 3 12 6', 'Q3 R2 S1 J2 P2', '4,8.3 0,4.3 0,1.5 1.8,0 3,0 4,1.7 5,0 6.2,0 8,1.5 8,4.3'],
  ['Zephyr Stairs', 'sky', 14, 46, '0 5 10 15 20 25 12 4', 'J2 D2 H2 B2 P2', '0,8 4,8 4,6.4 6,6.4 6,4.8 8,4.8 8,3.2 10,3.2 10,0 7.5,0 2.5,4 0,5'],
  ['Scorch Switch', 'lava', 13, 48, '0 0 5 12 6 16 5', 'G4 C3 T1 J2 P1', '0,7 9,7 9,5.5 3.5,5.2 9,2 8,0.3 4.5,2.5 4,0.5 1,0.5 2,4'],
  ['Cactus Braid', 'desert', 15, 44, '0 0 3 0 3 0', 'Q3 R2 L3 J2 P2', '0,1 2.5,1 5,4 8,4 10.5,1 13,1 14,2.5 13,4 10.5,4 8,1 5,1 2.5,4 0,4 -1,2.5'],
  ['Frosting Fork', 'candy', 13, 40, '0 3 8 3 0 3 8 3', 'U4 C2 B2 K2 P2 T1', '0,3 5,3 5,0 11,0 11,1.4 6.5,1.4 6.5,5.6 11,5.6 11,7 5,7 5,4.4 0,4.4'],
  ['Starlight Star', 'space', 14, 1, '0 10 0 10 0 10 0 10 0 10', 'W4 D2 G2 J2 P2', 'fn:star,5,250,135'],
  ["Knight's Gambit", 'castle', 13, 45, '0 0 6 3 10 5 12 3', 'H3 D3 C2 L2 T1 P1', '0,6 5,6 5,8 10,8 10,3 7.5,3 7.5,0 5,0 5,4 2.5,4 2.5,1 0,1'],
  ['Laser Lattice', 'neon', 13, 35, '0 0 0 0 0', 'D3 B3 W2 P3 C1', '0,3 8,3 8,8 4,8 4,0 11,0 11,6 6,6 6,10 0,10'],
  ['Serpent Falls', 'jungle', 13, 38, '30 26 22 18 12 7 2 0 9 20', 'M3 R3 T2 J2 H1 P1', '0,0 8,0 10,2 8,4 3,3.2 1.5,5 3.5,7 9,6.3 11,8 9,9.5 -1,9 -2,4'],
  ['Summit Bore', 'frost', 13, 42, '0 0 8 14 18 10 3', 'I4 T3 R2 J1 C1 P1', '0,6 7,6 7,3 3,3 3,8 10,8 10,0 0,0'],
  ['Phantom Fangs', 'haunt', 13, 41, '8 0 8 0 8 0 6 0', 'H4 O3 M2 G2 T1 P1', '1,0 3.3,5.5 5.5,2 7.7,5.5 10,0 11.6,0.8 8.5,8.2 6.8,8.2 5.5,5 4.2,8.2 2.5,8.2 -0.6,0.8'],
  ['Hedgerow Esses', 'sunny', 14, 45, '0 4 9 3 8 2 10 4', 'R3 W2 M2 S1 J2 P2', '0,6 5,7 8,6 9,7.5 11,7 11.5,4.5 9.5,3.5 10,1.5 7.5,1 6.5,3 4.5,2 4.8,0 2,0 1.5,3 -0.5,3.5'],
  ['Lagoon Leap', 'beach', 14, 46, '0 0 5 5 0 0 5 5', 'J4 Q3 G2 S1 R1 P1', '0,5 4,5.5 5,3.7 8,3.7 9,5.5 12,5 12.5,2 10,0.5 8,1.7 5,1.7 3,0 0,1'],
  ['Skyline Stack', 'sky', 13, 1, '0 3 6 3', 'H3 B2 J1 D2 P2', 'fn:trochoid,165,80,4'],
  ['Pincer Point', 'lava', 13, 44, '0 6 12 6 0 4 10 4', 'G4 C3 D1 J2 P1 T1', '-1,8 7,8 10,6 10,2 7,0 2,0 2,1.5 6.2,1.5 8.4,3 8.4,5 6.2,6.5 -1,6.5'],
  ['Mirage Mile', 'desert', 16, 42, '0 3 0 3 0 8 2 8 2', 'Q4 S1 R3 J2 P2 C1', '0,2 13,2 14,3.3 13,4.6 11,4 10,5.6 8.5,4 7,5.6 5.5,4 4,5.6 0,5'],
  ['Gumball Machine', 'candy', 13, 48, '0 0 10 18 18 10 0', 'U5 B3 C2 W2 P2', '1,8 8,8 8,6.3 6.8,5.5 9,4 9,1.5 6.5,-0.5 2.5,-0.5 0,1.5 0,4 2.2,5.5 1,6.3'],
  ['Wormhole Weave', 'space', 13, 1, '0 4 0 4', 'T2 D3 W3 G2 P3', 'fn:knot,3,2,108,66'],
  ['Bastion Star', 'castle', 13, 50, '0 7 0 7 0 7 0 7', 'H4 D3 C3 L2 T1 P1', '0,0 3,1.2 6,1.2 9,0 7.8,3 7.8,5 9,8 6,6.8 3,6.8 0,8 1.2,5 1.2,3'],
  ['Midnight Downtown', 'neon', 13, 36, '0 0 5 5 0 0 5', 'D4 B3 C3 T2 P2', '0,0 6,0 6,2 9,2 9,6 5,6 5,4 3,4 3,8 11,8 11,-1.6 -1.6,-1.6'],
  ['Temple Coils', 'jungle', 13, 46, '0 6 12 18 12 6 14 4', 'R4 M3 H2 T2 J2 P1', '0,7 4,7 5.5,5 4,3 5.5,1 9,1 10.5,3 9,5 10.5,7.5 8,9 2,9 0,8.5'],
  ['Blizzard Six', 'frost', 13, 44, '20 14 6 0 5 12 18 26', 'I5 R3 H2 J1 C2 P1', '7,9 2,9 0,6.5 1,3 5,0 9,0 9,1.5 5.5,2 3,4.5 6,4 9,5.5 9,8'],
  ['Bat Wings', 'haunt', 13, 46, '0 0 8 2 12 2 9 3', 'H4 G3 O3 T2 D1 P1', '0,6 7,6 9,8 11,6 9,4 11,2 9,0 7,2 3,2 1.5,4 -0.5,3.5'],
  ['Grand Circuit', 'sunny', 14, 43, '0 3 8 4 10 5 2 6', 'S1 R3 W3 C2 J2 P2 T1', '0,8 6,8 8,6.7 7,5.2 8.5,3.6 7,2 9,0.5 11,2 10.8,5.6 3,5.6 2,3 -1,3 -1.5,7'],
  ['Hurricane Eye', 'beach', 13, 1, '0 5 12 18 9 3', 'Q4 R3 G2 J2 H1 P1', 'fn:knot,2,1,135,62'],
  ['Stairway to Heaven', 'sky', 13, 44, '0 6 13 20 27 34 28 20 10', 'J4 H4 D3 B2 P2', '0,9 10,9 12,7 10,5 8,6.5 6,5 8,3 6,1 4,3 2,1 0,3 1.5,5.5 0,7'],
  ['Dragonfire Finale', 'lava', 13, 46, '0 2 4 2 0', 'G5 H3 C3 D2 T1 J1 P2', '0,8.2 8,8.2 10,5.5 2,2.5 0.5,4.3 1.5,6 10.5,1.5 8.5,0 4.5,0 4.5,6.7 0,6.7'],
  // ---- New Year cup, last so that every older track keeps its number (records and cups use them)
  ['Midnight Mile', 'ny', 17, 44, '0 0 2 7 7 3 0 4 0', 'B3 D3 J2 S1 P3 T1', '-1,6 12,6 13.4,4.4 12,2.8 9.4,2.8 8,4.4 6,4.4 5,2.8 6.4,1.2 12.4,1.2 13.4,-0.6 11,-1.8 1,-1.8 -0.6,0 1.8,1.8 -2.2,3.6'],
  ['Champagne Heights', 'ny', 15, 46, '0 0 5 12 18 22 22 18 12 5', 'U4 G3 J2 W2 S1 P2', '-1,9 7,9 7,7.5 4.2,6.7 4.2,4 8,1.8 8,-0.6 -2,-0.6 -2,1.8 1.8,4 1.8,6.7 -1,7.5'],
  ['Icicle Countdown', 'frost', 15, 46, '16 16 14 4 14 5 14 6 14 8 14', 'I4 L2 R2 H2 J1 P2', '-1,0 11.4,0 12.6,1.6 11.4,8 9.6,2.2 8.2,6.8 6.8,2.2 5.5,5.8 4.2,2.2 3,4.9 1.8,2.2 0.6,4.2 -1.4,2'],
  ['Twelve Strokes', 'ny', 14, 46, '0 3 8 12 8 3 0 5 10 5 2 0', 'H4 D3 C3 W2 J1 P2', '0,0 0,-5 2.5,-4.3 3.9,-2.3 5,0 3.9,2.3 2.5,4.3 0,4.5 -2.5,4.3 -3.9,2.3 -5,0 -3.9,-2.3 -2.5,-4.3'],   // a clock at five to midnight: the hands are roads, every hour a kink
];

const N = 640, lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** the closed centre line of a route as dense points: straights joined by round corners, or a curve */
function outline(route, cell, rmax = 34) {
  const out = [];
  if (route.startsWith('fn:')) {
    const [k, ...a] = route.slice(3).split(','), n = a.map(Number), M = 2400;
    for (let i = 0; i < M; i++) {
      const t = i / M * Math.PI * 2; let x, y;
      if (k === 'knot') { const th = t * n[0], r = n[2] + n[3] * Math.cos(t * n[1]); x = r * Math.cos(th) * 1.25; y = r * Math.sin(th); }
      else if (k === 'limacon') { const r = n[0] + n[1] * Math.cos(t); x = r * Math.cos(t); y = r * Math.sin(t); }
      else if (k === 'petal') { const r = n[0] + n[1] * Math.cos(t * n[2]); x = r * Math.cos(t) * 1.15; y = r * Math.sin(t); }
      else if (k === 'trochoid') { x = n[0] * Math.cos(t) + n[1] * Math.cos(t * n[2]); y = n[0] * Math.sin(t) + n[1] * Math.sin(t * n[2]); }
      else if (k === 'star') { const q = (t / 6.28319 * n[0] * 2 + 0.55) % (n[0] * 2), j = Math.floor(q), u = q - j, p = j2 => { const r = j2 % 2 ? n[2] : n[1], an = j2 / n[0] * Math.PI; return [Math.cos(an) * r, Math.sin(an) * r]; }, A = p(j), B = p(j + 1); x = lerp(A[0], B[0], u); y = lerp(A[1], B[1], u); }
      out.push([x, y]);
    }
    if (k === 'star') for (let p = 0; p < 2000; p++) for (let i = 0; i < M; i++) { const a2 = out[(i + M - 1) % M], b = out[(i + 1) % M], c = out[i]; c[0] = (a2[0] + b[0] + c[0] * 2) / 4; c[1] = (a2[1] + b[1] + c[1] * 2) / 4; }
    return out;
  }
  const V = route.trim().split(/\s+/).map(s => s.split(',').map(Number)).map(p => [p[0] * cell, p[1] * cell]), n = V.length;
  const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(l / 1.5)); for (let i = 0; i < k; i++) out.push([lerp(a[0], b[0], i / k), lerp(a[1], b[1], i / k)]); };
  const C = V.map((p, i) => {
    const a = V[(i + n - 1) % n], b = V[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], half = Math.acos(clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1)) / 2;
    const cut = Math.min(la * 0.49, lb * 0.49, rmax / Math.tan(half)), r = cut * Math.tan(half), m = [ua[0] + ub[0], ua[1] + ub[1]], ml = Math.hypot(m[0], m[1]) || 1, d = r / Math.sin(half);
    return { s: [p[0] + ua[0] * cut, p[1] + ua[1] * cut], e: [p[0] + ub[0] * cut, p[1] + ub[1] * cut], c: [p[0] + m[0] / ml * d, p[1] + m[1] / ml * d], r };
  });
  // the start line sits two thirds of the way down the first edge
  const s0 = [lerp(C[0].e[0], C[1].s[0], 0.68), lerp(C[0].e[1], C[1].s[1], 0.68)];
  line(s0, C[1].s);
  for (let k = 1; k <= n; k++) {
    const c = C[k % n], a0 = Math.atan2(c.s[1] - c.c[1], c.s[0] - c.c[0]); let a1 = Math.atan2(c.e[1] - c.c[1], c.e[0] - c.c[0]) - a0; while (a1 > Math.PI) a1 -= Math.PI * 2; while (a1 < -Math.PI) a1 += Math.PI * 2;
    const m = Math.max(2, Math.ceil(Math.abs(a1) * c.r / 1.5)); for (let i = 0; i < m; i++) out.push([c.c[0] + Math.cos(a0 + a1 * i / m) * c.r, c.c[1] + Math.sin(a0 + a1 * i / m) * c.r]);
    line(c.e, k === n ? s0 : C[(k + 1) % n].s);
  }
  return out;
}
function resample(D) {
  const M = D.length, cum = [0]; for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(D[i % M][0] - D[i - 1][0], D[i % M][1] - D[i - 1][1]));
  const L = cum[M], P = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = i / N * L; while (j < M - 1 && cum[j + 1] < s) j++; const a = D[j], b = D[(j + 1) % M], u = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]); P.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]); }
  return { P, L };
}
/** where the road crosses itself: [first pass, later pass] */
function crossings(P) {
  const X = [];
  for (let i = 0; i < N; i++) for (let j = i + 3; j < N; j++) {
    if (i === 0 && j > N - 3) continue;
    const a = P[i], b = P[(i + 1) % N], c = P[j], d = P[(j + 1) % N];
    if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0) X.push([i, j]);
  }
  return X;
}
const CLEAR = 9.5;   // metres between a bridge and the road under it
function compile(ti) {
  const [n, th, w, cell, prof, feat, route, rmax] = Array.isArray(ti) ? ti : TRACKS[ti], { P, L } = resample(outline(route, cell, rmax)), mpi = L / N;
  let cx = 0, cz = 0; for (const p of P) { cx += p[0] / N; cz += p[1] / N; } for (const p of P) { p[0] -= cx; p[1] -= cz; }
  // height: the profile, smoothed, then bridges
  const hp = prof.split(' ').map(Number), H = [], W = new Array(N).fill(w / 2);
  for (let i = 0; i < N; i++) { const u = i / N * hp.length, k = Math.floor(u), f = u - k; H.push(lerp(hp[k % hp.length], hp[(k + 1) % hp.length], f * f * (3 - 2 * f))); }
  const cyc = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); }, X = crossings(P);
  for (let i = 0; i < N; i++) { const e = cyc(i, 0) * mpi; if (e < 100) H[i] = lerp(H[0], H[i], clamp((e - 40) / 60, 0, 1)); }
  // a crossing first flattens towards one level, then the later pass is lifted: long flat deck, then a ramp down
  for (let it = 0; it < 10; it++) { let moved = 0; for (const [u, o] of X) { const need = CLEAR - (H[o] - H[u]); if (need <= 0.05) continue; moved = 1; for (let i = 0; i < N; i++) { const d = cyc(i, o) * mpi, k = d < 30 ? 1 : d > 118 ? 0 : 0.5 + 0.5 * Math.cos((d - 30) / 88 * Math.PI); H[i] += need * k; } } if (!moved) break; }
  let mn = Math.min(...H); for (let i = 0; i < N; i++) H[i] = H[i] - mn;
  return { n, th, w, P, H, W, L, X, mpi, feat, objs: [] };
}
/** sideways room around each point: how far the nearest other stretch of road is, ignoring roads well above or below */
function room(c) {
  const { P, H, mpi } = c, R = new Array(N).fill(1e9), near = new Array(N).fill(-1);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { let d = Math.abs(i - j); d = Math.min(d, N - d); if (d * mpi < 75) continue; const q = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (q < R[i]) { R[i] = q; near[i] = j; } }
  return { R, near };
}
/** put the track's features where they fit. Same track, same places, every time */
function furnish(c, ti) {
  const { P, H, W, mpi, X, feat, n } = c, r = rng(hash(n)), tier = ti < 12 ? ti / 14 : 0.6 + (ti - 12) / 52, { R: rm } = room(c);
  const T = P.map((_, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const wrap = i => ((i % N) + N) % N, cyc = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); }, m2i = m => Math.max(1, Math.round(m / mpi));
  const bend = (i, m) => { const a = T[wrap(i)], b = T[wrap(i + m2i(m))]; return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); };
  const turnIn = (i, m) => { let s = 0; for (let k = 0; k < m2i(m); k += 2) s += Math.abs(bend(i + k, 2 * mpi)); return s; };
  const busy = [];   // [from, to] in points, padded
  const free = (i, len, pad) => { if (i - m2i(pad) < m2i(45) || i + len + m2i(pad) > N - m2i(95)) return false; return !busy.some(([a, b]) => i < b + m2i(pad) && i + len > a - m2i(pad)); };
  const crossNear = (i, len, m) => X.some(([a, b]) => [a, b].some(q => q > i - m2i(m) && q < i + len + m2i(m)));
  const U = i => +(wrap(i) / N).toFixed(4), objs = c.objs, count = {}; for (const f of feat.split(' ')) count[f[0]] = +f.slice(1);
  /** best start for a stretch of `m` metres by score, or -1 */
  const spot = (m, pad, score) => { const len = m2i(m); let best = -1, bs = -1e9; for (let i = m2i(50); i < N - m2i(100) - len; i += 3) { if (!free(i, len, pad)) continue; const s = score(i, len); if (s == null) continue; const v = s + r() * 0.25; if (v > bs) { bs = v; best = i; } } return best; };
  const take = (i, len) => busy.push([i, i + len]);
  // split routes first: they need the most room
  for (let k = 0; k < (count.S || 0); k++) {
    const m = 95 + r() * 25, i = spot(m, 14, (i, len) => { if (crossNear(i, len, 45)) return null; let mr = 1e9; for (let q = i; q < i + len; q += 4) mr = Math.min(mr, rm[wrap(q)]); if (mr < 42) return null; const t = turnIn(i, m); return t > 1.1 ? null : 1 - t * 0.6 + Math.min(mr, 90) / 200; });
    if (i < 0) continue; const len = m2i(m), s = Math.sign(bend(i, m)) || (r() < 0.5 ? -1 : 1); take(i, len);
    objs.push({ t: 'split', u: U(i), len: +(len / N).toFixed(4), l: s * 0.3 });
    const mid = (a) => i + Math.round(len * a);
    objs.push({ t: 'pad', u: U(mid(0.34)), l: s * 0.68 }, { t: 'coin', u: U(mid(0.42)), l: -s * 0.35 });
    objs.push(tier > 0.5 ? { t: 'hammer', u: U(mid(0.6)), l: s * 0.68 } : { t: 'cone', u: U(mid(0.6)), l: s * 0.6 });
    if (tier > 0.9) objs.push({ t: 'mud', u: U(mid(0.5)), len: +(m2i(22) / N).toFixed(4), l: -s * 0.35 });
  }
  for (let k = 0; k < (count.T || 0); k++) { const m = 60 + r() * 50, i = spot(m, 6, (i, len) => crossNear(i, len, 26) ? null : 0.4 + Math.min(turnIn(i, m), 1.4) * 0.4); if (i < 0) continue; const len = m2i(m); take(i, len); objs.push({ t: 'tunnel', u: U(i), len: +(len / N).toFixed(4) }); if (tier > 0.3 && k % 2 === 0) objs.push({ t: r() < 0.5 ? 'mover' : 'oil', u: U(i + (len >> 1)), l: r() < 0.5 ? -0.4 : 0.4 }); }
  for (let k = 0; k < (count.J || 0); k++) { const i = spot(62, 8, (i, len) => { if (crossNear(i, len, 12)) return null; const t = turnIn(i, 62); return t > 0.5 ? null : 1 - t + clamp((H[wrap(i)] - H[wrap(i + len)]) * 0.12, -0.5, 0.6); }); if (i < 0) continue; const at = i + m2i(8); take(i, m2i(62)); objs.push({ t: 'ramp', u: U(at) }); if (tier > 0.6 && r() < 0.6) objs.push({ t: 'mud', u: U(at + m2i(5)), len: +(m2i(12) / N).toFixed(4) }); }
  const nBox = c.L > 1700 ? 5 : 4; for (let k = 0; k < nBox; k++) { const want = (k + 0.5) / nBox * N, i = spot(8, 9, i => 2 - Math.abs(i - want) / N * 14 - turnIn(i, 14)); if (i >= 0) { take(i, 3); objs.push({ t: 'box', u: U(i) }); } }
  const zone = (t, k, m, sc) => { for (let q = 0; q < k; q++) { const mm = m * (0.85 + r() * 0.4), i = spot(mm, 6, (i, len) => sc(i, mm, len)); if (i < 0) continue; const len = m2i(mm); take(i, len); objs.push(Object.assign({ t, u: U(i), len: +(len / N).toFixed(4) }, t === 'mud' || t === 'sand' ? { l: r() < 0.5 ? -0.5 : 0.5 } : {})); } };
  zone('ice', count.I || 0, 58, (i, m) => 0.3 + Math.min(1.6, turnIn(i, m)) * 0.5);
  zone('mud', count.M || 0, 34, (i, m) => 0.5 + turnIn(i, m) * 0.2);
  zone('sand', count.Q || 0, 46, (i, m) => 0.5 + turnIn(i, m) * 0.2);
  zone('belt', count.B || 0, 48, (i, m) => turnIn(i, m) > 0.6 ? null : 1 - turnIn(i, m));
  const haz = (t, k, m, sc, make) => { for (let q = 0; q < k; q++) { const i = spot(m, 11 - tier * 4, sc); if (i < 0) continue; const len = m2i(m); take(i, len); make(i, len, q); } };
  const calm = m => i => { const t = turnIn(i, m + 20); return t > 0.9 ? null : 1 - t; }, bendy = i => 0.2 + Math.min(1.5, turnIn(i, 26));
  haz('H', count.H || 0, 14 + tier * 12, calm(14), i => { objs.push({ t: 'hammer', u: U(i), l: 0 }); if (tier > 0.9) objs.push({ t: 'hammer', u: U(i + m2i(20)), l: 0 }); });
  haz('R', count.R || 0, 16 + tier * 10, calm(16), i => { objs.push({ t: 'mover', u: U(i), l: 0 }); if (tier > 1.05) objs.push({ t: 'mover', u: U(i + m2i(18)), l: 0 }); });
  haz('D', count.D || 0, 14, calm(14), i => objs.push({ t: 'gate', u: U(i), l: 0 }));
  haz('G', count.G || 0, 22, calm(20), (i, len, q) => { for (let k = 0; k < (tier > 0.8 ? 3 : 2); k++) objs.push({ t: 'geyser', u: U(i + m2i(k * 10)), l: [-0.5, 0.45, 0][(k + q) % 3] }); });
  haz('C', count.C || 0, 10 + tier * 14, calm(12), (i, len, q) => { objs.push({ t: 'crusher', u: U(i), l: q % 2 ? 0.42 : -0.42 }); if (tier > 0.55) objs.push({ t: 'crusher', u: U(i + m2i(14)), l: q % 2 ? -0.42 : 0.42 }); });
  haz('W', count.W || 0, 12, calm(14), i => objs.push({ t: 'spinner', u: U(i), l: 0 }));
  haz('U', count.U || 0, 14, bendy, i => { const s = Math.sign(bend(i, 30)) || 1; objs.push({ t: 'bumper', u: U(i + m2i(8)), l: 0.66 * s }); if (tier > 0.7) objs.push({ t: 'bumper', u: U(i + m2i(3)), l: -0.1 * s }); });
  haz('O', count.O || 0, 10, bendy, i => { const s = Math.sign(bend(i, 30)) || 1; objs.push({ t: 'oil', u: U(i + m2i(5)), l: -0.42 * s }); });
  haz('L', count.L || 0, 14, calm(14), i => { objs.push({ t: 'pillar', u: U(i), l: -0.55 }, { t: 'pillar', u: U(i), l: 0.55 }); if (tier > 0.6) objs.push({ t: 'pillar', u: U(i + m2i(13)), l: 0 }); });
  haz('K', count.K || 0, 8, () => 0.5, i => { const l0 = (r() - 0.5) * 0.7; for (let k = 0; k < 3; k++) objs.push({ t: 'crate', u: U(i), l: +(l0 + (k - 1) * 0.24).toFixed(2) }); });
  haz('N', count.N || 0, 40, calm(40), i => { for (let k = 0; k < 6; k++) objs.push({ t: 'cone', u: U(i + m2i(k * 7)), l: k % 2 ? 0.4 : -0.4 }); });
  for (let k = 0; k < (count.P || 0); k++) { const i = spot(6, 8, i => { const t = turnIn(i, 45); return t > 0.7 ? null : 1 - t; }); if (i < 0) continue; take(i, 3); objs.push({ t: 'pad', u: U(i), l: [-0.5, 0.5, 0][k % 3] }); }
  for (let k = 0; k < 6; k++) { const want = (k + 0.3) / 6 * N, i = spot(16, 3, i => 2 - Math.abs(i - want) / N * 10); if (i >= 0) { take(i, m2i(16)); objs.push({ t: 'coin', u: U(i), l: +((r() - 0.5) * 1.1).toFixed(2) }); } }
  for (let k = 0; k < 2; k++) { const want = (k + 0.6) / 2 * N, i = spot(4, 2, i => 2 - Math.abs(i - want) / N * 6); if (i >= 0) { take(i, 2); objs.push({ t: 'arch', u: U(i) }); } }
  return c;
}
const cache = {};
/** one track as a normal track spec ({ v, n, th, w, pts, obj }) plus its exact road in `poly` */
function spec(ti) {
  if (cache[ti]) return cache[ti];
  const c = furnish(compile(ti), ti), pts = [];
  for (let k = 0; k < 78; k++) { const i = Math.round(k / 78 * N) % N; pts.push([c.P[i][0], c.P[i][1], c.H[i], c.w].map(v => Math.round(v * 10) / 10)); }
  const s = { v: 1, n: c.n, th: c.th, w: c.w, pts, obj: c.objs, seed: hash(c.n), tier: ti };
  Object.defineProperty(s, 'poly', { value: { P: c.P, H: c.H, W: c.W, L: c.L }, enumerable: false });
  return (cache[ti] = s);
}
window.KartTracks = { TRACKS, spec, compile, room, N, CLEAR };
})();

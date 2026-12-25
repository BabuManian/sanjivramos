/* The model library: every Blender model of the games as a finished thing you can place, recolour and photograph (used by the Game Maker).
   Needs gl3d.js, models3d.js, people3d.js and models/index.js; the packs themselves are loaded when a model is first needed.

   GL3DLibrary.items                       Map id → { id, label, cat, t, u, … }        GL3DLibrary.cats  [[id, label], …]
   GL3DLibrary.load([ids])                 Promise: the packs of these models are there (false when one could not be loaded)
   GL3DLibrary.draw(R, id, matrix, { t, u, time, walk, alpha, emit, far })             draws it with a game's own renderer
   GL3DLibrary.box(id)                     { lo, hi } in metres, standing on y = 0, front towards -z
   GL3DLibrary.solids(id, scale, turn)     boxes [x0, y0, z0, x1, y1, z1] to bump into and stand on (you walk under tree tops and through arches)
   GL3DLibrary.picture(id, { view, ry, t, u, px, walk })   { c: canvas, w, h } in metres, or null while it is being made (see onready)
   GL3DLibrary.turntable(canvas, id, { ry, t, u })         one frame of the turning preview                                    */
(() => {
  'use strict';
  if (!window.GL3D || !window.GL3DModels || window.GL3DLibrary) return;
  const { T, S, RX, RY, RZ, chain } = GL3D.M, INDEX = window.GL3DIndex || {}, PI = Math.PI, sin = Math.sin;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- things made of several models ---------- */
  const legs = (name, x, y, z, k = 1, swing = 0.5) => (t, w) => [[-1, -1, 0], [1, -1, PI], [-1, 1, PI], [1, 1, 0]].map(([sx, sz, ph]) => [name + (sx < 0 ? '~' : ''), chain(T(sx * x, y, sz * z), RX(w ? sin(w + ph) * swing : 0), S(k))]);
  const car = (name, wheel, x, z, d, wide = 1, tint = '#cbd5e1') => (t, w) => [[name, S(1)], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [wheel + (sx < 0 ? '~' : ''), chain(T(sx * x, d / 2, sz * z), RX(-w * 2), S(wide, d, d)), { tint, tint2: tint }])];
  const KARTS = [[1.7, 2.7, 0], [1.6, 3, 1], [1.9, 2.5, 2], [1.8, 2.3, 3], [2.1, 3.1, 4], [0.7, 2.6, 1], [1.9, 2.8, 5]], WR = [0.36, 0.33, 0.56, 0.3, 0.44, 0.42], WW = [0.32, 0.38, 0.52, 0.26, 0.4, 0.34];
  const kart = b => (t, w) => {
    const [W, L, k] = KARTS[b], r = WR[k], ww = WW[k], out = [['kart' + b, T(0, 0.02, 0)]];
    if (b === 6) { out[0][1] = T(0, 0.25 + sin(t * 2) * 0.05, 0); return out; }   // the hover pod floats
    if (b !== 5) out.push(['steering', chain(T(0, 0.94, -0.42), RX(0.95))]);
    for (const [sx, z] of b === 5 ? [[0, -L / 2 + 0.3], [0, L / 2 - 0.3]] : [[-1, -L / 2 + 0.42], [1, -L / 2 + 0.42], [-1, L / 2 - 0.42], [1, L / 2 - 0.42]]) out.push([(k === 2 ? 'wheel_off' : 'wheel_kart') + (sx < 0 ? '~' : ''), chain(T(sx * (W / 2 + ww / 2 - 0.02), r + 0.02, z), RX(-w * 2), S(ww / 0.42, r * 2, r * 2)), { tint: '#cbd5e1' }]);
    return out;
  };
  const both = (name, x, y, z, a, k = 1) => [[name + '~', chain(T(-x, y, z), RX(a), S(k))], [name, chain(T(x, y, z), RX(a), S(k))]];
  const pet = (n, wing) => (t, w) => { const hop = n === 8 ? Math.abs(sin(w || t * 2)) * 0.05 : n === 3 || n === 6 || n === 7 ? 0.12 + sin(t * 3) * 0.04 : 0, out = [['w_pet' + n, T(0, hop, 0)]]; if (wing) for (const s of [-1, 1]) out.push([wing + (s < 0 ? '~' : ''), chain(T(s * 0.07, 0.24 + hop, 0), RZ(s * sin(t * (n === 3 ? 15 : 8)) * 0.6))]); return out; };

  const fire = (y, k) => t => [1, 0.68].map((q, i) => ['fire', chain(T(0, y, 0), RY(Math.floor(t * (8 + i * 3)) * 2.4), S(k * q, k * q * (1 + sin(t * 20 + i) * 0.12), k * q))]);

  /* ---------- the list ---------- */
  const cats = [['nature', 'Nature'], ['places', 'Buildings and streets'], ['rooms', 'Furniture'], ['rides', 'Vehicles'], ['people', 'People'], ['beasts', 'Animals and monsters'], ['things', 'Items'], ['tools', 'Tools and weapons'], ['wear', 'Hats and outfits']], items = new Map();
  /* [id, label, { t, u: default colours · s: size · parts(time, walk): several models · look: a person }] */
  const list = (cat, rows) => { for (const [id, label, o] of rows) items.set(id, Object.assign({ id, label, cat, s: 1 }, o)); };
  list('nature', [
    ['pine', 'Pine tree'], ['pine_snow', 'Snowy pine'], ['oak', 'Oak tree'], ['oak_tint', 'Coloured tree', { t: '#e0713a' }], ['jungle', 'Jungle tree'], ['palm', 'Palm tree'], ['dead_tree', 'Dead tree'], ['festive_tree', 'Christmas tree'],
    ['bush', 'Bush'], ['fern', 'Fern', { s: 1.6 }], ['grass', 'Grass', { s: 1.6 }], ['flower', 'Flower', { t: '#f472b6', s: 1.8 }], ['mushroom', 'Mushroom', { t: '#ef4444', s: 2.4 }], ['cactus', 'Cactus'], ['pumpkin', 'Pumpkin lantern'], ['stump', 'Tree stump'], ['log', 'Log'],
    ['rock', 'Rock'], ['rock_moss', 'Mossy rock'], ['rock_red', 'Red rock'], ['rock_snow', 'Snowy rock'], ['mesa', 'Desert rock tower'], ['lava_rock', 'Lava rock'], ['ice', 'Ice spikes'], ['crystal', 'Crystal', { t: '#22d3ee' }], ['cloud', 'Cloud'], ['snowman', 'Snowman', { t: '#dc2626' }],
    ['lollipop', 'Giant lollipop', { t: '#f472b6' }], ['candy_cane', 'Giant candy cane'], ['cupcake', 'Giant cupcake', { t: '#f9a8d4' }], ['island', 'Floating island', { t: '#4ade80' }], ['spike', 'Spike', { t: '#9ca3af' }], ['asteroid', 'Asteroid', { t: '#8b8378' }], ['planet', 'Planet', { t: '#60a5fa', u: '#fbbf24' }], ['crater', 'Crater'],
  ]);
  list('places', [
    ['house', 'House'], ['barn', 'Barn'], ['castle_tower', 'Castle tower', { t: '#dc2626' }], ['moon_base', 'Moon base'], ['tower_a', 'Skyscraper', { s: 4 }], ['tower_b', 'Office tower', { s: 4 }], ['tower_c', 'Tall tower', { s: 4 }], ['stand', 'Crowd stand'], ['arch_ny', 'New Year arch'], ['mast', 'Radio mast'],
    ['lamp', 'Street lamp'], ['pole_light', 'Flood light'], ['fence', 'Fence'], ['gate', 'Yard gate', { t: '#6b7480', u: '#4a525d' }], ['arrow_sign', 'Arrow sign'], ['cone_marker', 'Traffic cone'], ['tyres', 'Tyre stack', { t: '#ef4444' }], ['flag', 'Flag', { t: '#22c55e' }],
    ['crate', 'Wooden crate'], ['crate_tint', 'Coloured crate', { t: '#3b82f6' }], ['crate_supply', 'Supply crate'], ['container', 'Shipping container', { t: '#dc2626' }], ['barrel', 'Metal barrel', { t: '#2563eb' }], ['wood_barrel', 'Wooden barrel'], ['tank', 'Water tank'], ['hay', 'Hay bale'], ['generator', 'Generator', { t: '#eab308' }], ['console', 'Control desk'],
    ['tent', 'Tent', { t: '#c2410c' }], ['campfire', 'Campfire', { parts: t => [['firepit', S(1)], ...fire(0.16, 1)(t)] }], ['fire', 'Fire', { parts: fire(0, 1.2) }], ['beacon', 'Signal fire', { parts: t => [['beacon', S(1)], ...fire(2.9, 2.2)(t)] }], ['well', 'Well'], ['scarecrow', 'Scarecrow'], ['hive', 'Beehive'],
    ['log_wall', 'Log wall'], ['stone_wall', 'Stone wall'], ['rail_fence', 'Rail fence'], ['spikes', 'Wooden stakes'], ['sandbags', 'Sandbags'], ['pallet', 'Pallet'], ['solar_lamp', 'Solar lamp', { t: '#d9f1ff' }], ['marker', 'Marker light', { t: '#ef4444' }],
    ['planting_bed', 'Vegetable patch', { t: '#f97316', parts: () => [['planting_bed', S(1)], ...[-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => ['crop', T(x * 0.62, 0.08, z * 0.62)]))] }], ['crop', 'Vegetable plant', { t: '#f97316', s: 1.6 }], ['flowerbox', 'Flower box'], ['compost', 'Compost box', { parts: () => [['compost', S(1)], ['heap', T(0, 0.32, 0)]] }],
    ['water_wheel', 'Water wheel', { parts: t => [['water_wheel', chain(T(0, 2.28, 0), RX(t * 0.6))]] }], ['mill_sails', 'Windmill sails', { parts: t => [['mill_hub', chain(T(0, 6.2, 0), RZ(t * 0.8))], ...[0, 1, 2, 3].map(i => ['mill_sail', chain(T(0, 6.2, 0), RZ(t * 0.8 + i * PI / 2))])] }], ['derrick', 'Oil pump', { parts: t => [['derrick', S(1)], ['drill_rod', T(0, 1.21 + sin(t * 4) * 0.5, 0)]] }],
    ['sprinkler', 'Sprinkler', { parts: t => [['sprinkler', S(1)], ['sprinkler_arm', chain(T(0, 1.12, 0), RY(t * 4))]] }], ['turret', 'Crossbow turret', { parts: t => [['turret', S(1)], ['turret_bow', chain(T(0, 1.37, 0), RY(sin(t * 0.8) * 0.5))]] }], ['plane_wreck', 'Crashed plane'], ['telescope', 'Telescope'], ['gondola', 'Ski lift cabin', { t: '#dc2626', u: '#f1f5f9' }], ['lift_tower', 'Ski lift mast', { t: '#94a3b8', u: '#facc15' }], ['piste_flag', 'Slope marker flag', { t: '#f97316' }],
    ['f_barrier', 'Road barrier', { t: '#facc15' }], ['f_ruin', 'Broken wall', { t: '#a8a29a' }], ['f_snowwall', 'Snow wall'], ['f_sandbags', 'Sandbag block'], ['f_aircon', 'Air conditioner', { t: '#cbd5e1' }], ['f_skylight', 'Skylight'], ['f_server', 'Server rack', { t: '#22d3ee' }], ['f_core', 'Energy core', { t: '#22d3ee' }], ['f_pad', 'Jump pad', { t: '#4ade80' }],
  ]);
  list('rooms', [
    ['table', 'Table'], ['table_set', 'Table with lamp'], ['chair', 'Chair', { t: '#b91c1c' }], ['armchair', 'Armchair', { t: '#7f1d1d' }], ['sofa', 'Sofa', { t: '#2563eb' }], ['bed', 'Bed', { t: '#4f7cac' }], ['crib', 'Crib'], ['wardrobe', 'Wardrobe', { t: '#6b4423' }], ['shelf', 'Bookshelf'], ['clock', 'Grandfather clock'], ['fireplace', 'Fireplace'],
    ['stove', 'Stove'], ['counter', 'Kitchen counter'], ['locker', 'Locker', { t: '#64748b' }], ['chest', 'Treasure chest', { t: '#8a5a2b' }], ['door', 'Door', { t: '#7a4a24', parts: () => [['door', chain(T(-0.55, 0, 0), S(1.1, 2.15, 0.12))]] }], ['pillar', 'Pillar', { t: '#d6d3d1' }], ['pew', 'Church bench'], ['altar', 'Altar'], ['planter', 'Plant box'], ['rocking_horse', 'Rocking horse'],
    ['gurney', 'Hospital bed'], ['radio', 'Radio station'], ['lever_box', 'Lever'], ['ice_core', 'Ice core'],
    ['chest_open', 'Open chest', { t: '#8a5a2b' }], ['safe', 'Safe', { parts: () => [['safe', S(1)], ['safe_door', T(0.45, 0.4, -0.2)]] }], ['fuse_box', 'Fuse box', { t: '#22c55e' }], ['terminal', 'Old computer', { t: '#4dff80' }], ['camp_table', 'Camp table'], ['map_table', 'Map table'], ['workbench', 'Workbench'], ['bedroll', 'Sleeping bag', { t: '#dc2626', u: '#1e3a8a' }], ['rug', 'Rug'],
    ['pot', 'Cooking pot', { parts: () => [['pot', S(1)], ['stew', T(0, 0.85, 0), { tint: '#c2410c' }]] }], ['rack', 'Drying rack', { t: '#b91c1c', parts: () => [['rack', S(1)], ...[0, 1, 2, 3, 4].map(i => ['meat', T(-0.42 + i * 0.25, 1.72, 0)])] }], ['grinder', 'Scrap grinder', { parts: t => [['grinder', S(1)], ['grinder_teeth', chain(T(0, 1.25, 0), RX(t * 2))]] }], ['biofuel', 'Fuel still'],
  ]);
  list('rides', [
    ...[['Classic kart', '#ef4444'], ['Speed kart', '#3b82f6'], ['Monster kart', '#22c55e'], ['Bubble kart', '#f472b6'], ['Tank kart', '#eab308'], ['Motorbike', '#a855f7'], ['Hover pod', '#22d3ee']].map(([n, t], i) => ['kart' + i, n, { t, u: '#f1f5f9', parts: kart(i) }]),
    ['car_roadster', 'Roadster', { t: '#dc2626', u: '#111827', parts: car('car_roadster', 'wheel_car', 1.05, 1.35, 0.84) }], ['car_muscle', 'Muscle car', { t: '#f97316', u: '#111827', parts: car('car_muscle', 'wheel_car', 1.05, 1.35, 0.84) }], ['car_rally', 'Rally car', { t: '#2563eb', u: '#f8fafc', parts: car('car_rally', 'wheel_car', 1.05, 1.35, 0.84) }],
    ['car_hyper', 'Hypercar', { t: '#facc15', u: '#111827', parts: car('car_hyper', 'wheel_car', 1.05, 1.35, 0.84) }], ['car_truck', 'Pickup truck', { t: '#16a34a', u: '#111827', parts: car('car_truck', 'wheel_off', 1.05, 1.6, 0.95) }], ['car_buggy', 'Buggy', { t: '#eab308', u: '#111827', parts: car('car_buggy', 'wheel_off', 1.05, 1.35, 0.84) }],
    ['car_formula', 'Formula car', { t: '#dc2626', u: '#f8fafc', parts: car('car_formula', 'wheel_car', 1.1, 1.6, 0.84, 1.35) }], ['car_kart', 'Go-kart', { t: '#22c55e', u: '#f8fafc', parts: car('car_kart', 'wheel_car', 0.95, 1.2, 0.6) }],
    ['snowcat', 'Snow truck', { t: '#dc2626' }], ['helicopter', 'Helicopter', { t: '#b91c1c', parts: t => [['helicopter', S(1)], ['rotor', chain(T(0, 3.05, 0), RY(t * 9))]] }], ['rocket', 'Rocket', { t: '#ef4444', s: 3, parts: () => [['rocket', chain(T(0, 0.4, 0), RX(PI / 2))]] }], ['glider', 'Glider', { t: '#fde047', u: '#ef4444' }], ['caravan', 'Caravan', { t: '#ea580c', u: '#f8fafc' }], ['lorry', 'Log truck', { t: '#2563eb' }], ['rowboat', 'Rowing boat', { t: '#2563eb', u: '#f8fafc' }], ['mine_cart', 'Mine cart'],
  ]);
  const P = o => Object.assign({ skin: '#f8c9a0', hair: '#4a2f1d', eye: '#1f2937', shirt: '#3b82f6', shirt2: '#f1f5f9', pants: '#334155', shoes: '#111827', hairStyle: 0, eyes: 0, brows: 0, mouth: 0, faceMark: 0, shirtStyle: 0, hat: 0, acc: 0, body: 1, held: 0, pet: 0 }, o);
  list('people', [
    ['boy', 'Boy', { look: P({ shirt: '#ef4444', shirtStyle: 1 }) }], ['girl', 'Girl', { look: P({ hairStyle: 8, hair: '#8a5a2b', shirt: '#a855f7', shirtStyle: 7, body: 0 }) }], ['villager', 'Villager', { look: P({ shirt: '#2563eb', shirtStyle: 8, pants: '#1f2937', hair: '#78350f', faceMark: 4 }) }], ['farmer', 'Farmer', { look: P({ hat: 9, hatColor: '#d6a756', shirt: '#dc2626', shirtStyle: 8, pants: '#1e3a8a', hair: '#8a5a2b' }), k: 'hatColor' }],
    ['wizard', 'Wizard', { look: P({ hat: 7, hatColor: '#6d28d9', shirt: '#6d28d9', shirt2: '#facc15', shirtStyle: 11, pants: '#4c1d95', hair: '#e5e7eb', hairStyle: 2, faceMark: 4, held: 2, heldColor: '#facc15' }), k: 'hatColor' }], ['witch', 'Witch', { look: P({ hat: 43, hatColor: '#1f2937', shirt: '#1f2937', shirt2: '#a855f7', shirtStyle: 7, hair: '#7c3aed', hairStyle: 15, body: 0 }), k: 'hatColor' }],
    ['knight', 'Knight', { look: P({ hat: 34, hatColor: '#cbd5e1', shirt: '#94a3b8', shirt2: '#dc2626', shirtStyle: 5, pants: '#475569', held: 1, heldColor: '#e5e7eb' }), k: 'hatColor' }], ['king', 'King', { look: P({ hat: 3, hatColor: '#facc15', acc: 6, accColor: '#b91c1c', shirt: '#7f1d1d', shirt2: '#facc15', shirtStyle: 2, hair: '#9ca3af', faceMark: 4 }), k: 'accColor' }], ['queen', 'Queen', { look: P({ hat: 37, hatColor: '#facc15', acc: 10, shirt: '#be185d', shirt2: '#fde68a', shirtStyle: 7, hair: '#8a5a2b', hairStyle: 15, body: 0 }) }],
    ['ninja', 'Ninja', { look: P({ hat: 40, hatColor: '#111827', shirt: '#111827', shirt2: '#dc2626', shirtStyle: 10, pants: '#111827', eyes: 5 }), k: 'hatColor' }], ['samurai', 'Samurai', { look: P({ hat: 35, hatColor: '#b91c1c', shirt: '#7f1d1d', shirt2: '#facc15', shirtStyle: 5, pants: '#111827', held: 1, heldColor: '#e5e7eb' }), k: 'hatColor' }], ['viking', 'Viking', { look: P({ hat: 19, shirt: '#78350f', shirtStyle: 4, hair: '#d6a756', faceMark: 4, held: 11, heldColor: '#9ca3af', body: 2 }) }],
    ['pirate', 'Pirate', { look: P({ hat: 10, hatColor: '#111827', acc: 11, accColor: '#111827', shirt: '#dc2626', shirtStyle: 3, pants: '#1f2937', faceMark: 4, held: 1, heldColor: '#facc15' }) }], ['cowboy', 'Cowboy', { look: P({ hat: 9, hatColor: '#92400e', shirt: '#b45309', shirtStyle: 4, pants: '#1e3a8a', shoes: '#78350f', faceMark: 3 }), k: 'hatColor' }], ['chef', 'Chef', { look: P({ hat: 16, hatColor: '#f8fafc', shirt: '#f8fafc', shirt2: '#cbd5e1', shirtStyle: 2, faceMark: 3 }) }],
    ['builder', 'Builder', { look: P({ hat: 6, hatColor: '#facc15', shirt: '#f97316', shirt2: '#fef08a', shirtStyle: 4, pants: '#1e3a8a', shoes: '#92400e', held: 11, heldColor: '#9ca3af' }) }], ['scientist', 'Scientist', { look: P({ acc: 1, accColor: '#111827', shirt: '#22c55e', shirtStyle: 13, hair: '#e5e7eb', hairStyle: 14 }) }], ['agent', 'Secret agent', { look: P({ acc: 2, accColor: '#111827', shirt: '#111827', shirt2: '#dc2626', shirtStyle: 6, pants: '#111827', hairStyle: 9 }) }],
    ['astronaut', 'Astronaut', { look: P({ hat: 39, hatColor: '#f8fafc', acc: 13, shirt: '#f1f5f9', shirt2: '#f97316', shirtStyle: 2, pants: '#e5e7eb', shoes: '#64748b' }) }], ['alien', 'Alien', { look: P({ skin: '#86efac', hair: '#22c55e', hairStyle: 7, eye: '#111827', eyes: 3, brows: 3, hat: 22, hatColor: '#a3e635', shirt: '#7c3aed', shirt2: '#a3e635', shirtStyle: 10, pants: '#4c1d95' }), k: 'skin' }], ['robot', 'Robot', { look: P({ skin: '#cbd5e1', hairStyle: 7, eye: '#0ea5e9', eyes: 3, brows: 3, mouth: 2, hat: 22, hatColor: '#38bdf8', shirt: '#94a3b8', shirt2: '#38bdf8', shirtStyle: 5, pants: '#64748b', shoes: '#334155' }), k: 'skin' }],
    ['santa', 'Santa', { look: P({ hat: 18, hatColor: '#dc2626', shirt: '#dc2626', shirt2: '#f8fafc', shirtStyle: 2, pants: '#b91c1c', hair: '#f8fafc', faceMark: 4, body: 2, acc: 5, accColor: '#92400e' }), k: 'hatColor' }], ['angel', 'Angel', { look: P({ hat: 14, acc: 7, accColor: '#f8fafc', shirt: '#f8fafc', shirt2: '#fde68a', shirtStyle: 11, pants: '#e5e7eb', hair: '#f3e3a0', hairStyle: 2 }) }], ['demon', 'Demon', { look: P({ skin: '#dc2626', hat: 15, hatColor: '#1f2937', acc: 14, accColor: '#b91c1c', shirt: '#111827', shirtStyle: 9, pants: '#1f2937', hair: '#111827', eyes: 9, brows: 1, mouth: 8 }), k: 'skin' }],
    ['pharaoh', 'Pharaoh', { look: P({ hat: 44, hatColor: '#facc15', acc: 10, skin: '#c68652', shirt: '#f1f5f9', shirt2: '#facc15', shirtStyle: 11, pants: '#e5e7eb' }) }], ['shadow_knight', 'Shadow knight', { look: P({ hat: 25, hatColor: '#4c1d95', shirt: '#1f2937', shirt2: '#7c3aed', shirtStyle: 5, pants: '#111827', held: 1, heldColor: '#a855f7' }), k: 'hatColor' }], ['pumpkin_man', 'Pumpkin head', { look: P({ hat: 36, shirt: '#1f2937', shirt2: '#f97316', shirtStyle: 2, pants: '#111827' }) }],
    ['statue', 'Statue', { t: '#a8a29e', look: P({ skin: '#a8a29e', hair: '#8f8a84', eye: '#8f8a84', shirt: '#a8a29e', shirt2: '#968f88', shirtStyle: 5, pants: '#9b948d', shoes: '#8f8a84', hairStyle: 9, brows: 3, held: 1, heldColor: '#a8a29e' }), all: true, still: true }],
  ]);
  list('beasts', [
    ['dog', 'Dog', { parts: (t, w) => [['dog', T(0, 0.27, 0)], ...legs('dog_leg', 0.12, 0.3, 0.3)(t, w), ['dog_tail', chain(T(0, 0.56, 0.36), RX(0.35), RZ(sin(t * 9) * 0.35))]] }],
    ['cat', 'Cat', { t: '#f97316', u: '#fef3c7', s: 1.3, parts: pet(1) }], ['puppy', 'Puppy', { t: '#a16207', u: '#fef3c7', s: 1.3, parts: pet(2) }], ['bird', 'Bird', { t: '#3b82f6', u: '#fde047', s: 1.3, parts: pet(3, 'w_wing3') }], ['bunny', 'Bunny', { t: '#f1f5f9', u: '#f9a8d4', s: 1.3, parts: pet(8) }],
    ['wolf', 'Wolf', { t: '#7c818c', u: '#a8adb7', parts: (t, w) => [['beast', chain(T(0, 0.38, 0), S(1.12, 1.08, 1.1))], ...legs('beast_leg', 0.16, 0.44, 0.4, 0.42, 0.55)(t, w), ['beast_tail', chain(T(0, 0.74, 0.66), RX(0.7 + sin(t * 3) * 0.1), S(0.45))]] }],
    ['bear', 'Bear', { t: '#5b3a1e', u: '#8a6238', parts: (t, w) => [['bear', T(0, 0.38, 0)], ...[[-1, -1, 0], [1, -1, PI], [-1, 1, PI], [1, 1, 0]].map(([sx, sz, ph]) => ['beast_leg' + (sx < 0 ? '~' : ''), chain(T(sx * 0.285, 0.44, sz * 0.41), RX(w ? sin(w + ph) * 0.5 : 0), S(0.8, 0.43, 0.8))])] }],
    ['baby_dragon', 'Baby dragon', { t: '#22c55e', u: '#fde68a', s: 1.5, parts: pet(7, 'w_wing7') }], ['pet_robot', 'Little robot', { t: '#94a3b8', s: 1.4, parts: pet(5) }], ['little_ghost', 'Little ghost', { t: '#f1f5f9', s: 1.5, parts: pet(6) }], ['pet_slime', 'Slime', { t: '#22c55e', s: 2, parts: t => [['w_pet4', S(1 - 0.05 * sin(t * 6), 1 + 0.08 * sin(t * 6), 1 - 0.05 * sin(t * 6))]] }], ['slime', 'Slime puddle', { t: '#4ade80' }],
    ['crawler', 'Ice crawler', { t: '#cbd5e1', parts: (t, w) => [['crawler', T(0, 0.42, 0)], ...[[-1, -0.35, 0], [1, -0.35, PI], [-1, 0.4, PI], [1, 0.4, 0]].map(([s, z, ph]) => ['crawler_leg' + (s < 0 ? '~' : ''), chain(T(s * 0.3, 0.78, z), RX(w ? sin(w + ph) * 0.4 : 0))])] }],
    ['widow', 'Ghost widow', { t: '#e2e8f0', u: '#cbd5c8', parts: t => [['ghost_dress', T(0, 0.05 + sin(t * 2) * 0.04, 0)], ...both('widow_arm', 0.27, 1.95, 0, 0.9 + sin(t * 1.5) * 0.12)] }], ['thin_man', 'Thin man', { t: '#d6d3cb', parts: (t, w) => [['pale_man', T(0, 1.33, 0)], ['thin_leg~', chain(T(-0.14, 1.4, 0), RX(w ? sin(w) * 0.5 : 0))], ['thin_leg', chain(T(0.14, 1.4, 0), RX(w ? -sin(w) * 0.5 : 0))], ...both('thin_arm', 0.3, 2.5, 0, 0.12)] }],
    ['shade', 'Shade', { t: '#1f1b2e', parts: t => [['shade', T(0, sin(t * 2) * 0.05, 0)], ...both('shade_arm', 0.36, 1.38, -0.08, 0.7 + sin(t * 2.2) * 0.15)] }], ['tung', 'Tung Tung', { parts: (t, w) => [['tung', S(1)], ['tung_jaw', T(0, -0.05 - 0.05 * Math.abs(sin(t * 3)), 0)], ...both('tung_leg', 0.22, 0.58, 0, 0).map(([n, m], i) => [n, w ? chain(m, RX(sin(w) * (i ? 0.6 : -0.6))) : m]), ['tung_arm~', chain(T(-0.52, 1.92, 0), RZ(-0.12), RX(w ? -sin(w) * 0.6 : 0.05))], ['tung_arm', chain(T(0.52, 1.92, 0), RX(1.05 + sin(w ? w : t * 2) * 0.35))], ['bat', chain(T(0.52, 1.92, 0), RX(1.05 + sin(w ? w : t * 2) * 0.35), T(0.05, -0.7, 0), RX(-1.45), S(1.2)), { tint: '#cda062' }]] }], ['grin_mask', 'Grin mask', { s: 2 }],
  ]);
  list('things', [
    ['coin', 'Coin', { t: '#facc15' }], ['gem', 'Gem', { t: '#22d3ee' }], ['star', 'Star', { t: '#fde047' }], ['heart', 'Heart', { t: '#ef4444' }], ['power', 'Power orb', { t: '#a855f7' }], ['key', 'Key', { t: '#facc15' }], ['gift', 'Present', { t: '#dc2626', u: '#facc15' }], ['trophy', 'Trophy', { t: '#facc15' }], ['itembox', 'Item box', { t: '#a855f7' }], ['balloon', 'Balloon', { t: '#ef4444' }],
    ['berries', 'Berries', { t: '#dc2626' }], ['apple', 'Apple', { t: '#dc2626' }], ['carrot', 'Carrot'], ['fish', 'Fish', { t: '#3b82f6' }], ['pie', 'Pie', { t: '#b91c1c' }], ['bowl', 'Bowl of stew', { t: '#a4481f' }], ['honey_jar', 'Honey'], ['bar', 'Chocolate bar', { t: '#7c3aed' }], ['soda_can', 'Drink can', { t: '#dc2626' }],
    ['seed_bag', 'Seeds', { t: '#d8b25a' }], ['pelt', 'Fur', { t: '#9ca3af' }], ['cloth_pile', 'Cloth', { t: '#4f7cac', u: '#dfe6ee' }], ['bandage', 'Bandage'], ['ammo_box', 'Box of bullets', { t: '#a16207' }], ['arrows', 'Arrows'], ['rope_coil', 'Rope'], ['chain_coil', 'Chain', { t: '#9aa3ad' }], ['kettle', 'Kettle', { t: '#b91c1c' }],
    ['boot', 'Old boot'], ['cog', 'Cog wheel', { t: '#8b93a0' }], ['bolts', 'Bolts', { t: '#8b93a0' }], ['pipe_bend', 'Pipe', { t: '#9aa3ad' }], ['teddy', 'Teddy bear', { t: '#dc2626' }], ['bike', 'Bicycle', { t: '#0ea5e9' }], ['bike_wheel', 'Bike wheel'], ['tin', 'Tin of beans', { t: '#b45309' }], ['alarm_clock', 'Alarm clock', { t: '#ef4444' }],
    ['ball_orb', 'Energy ball', { t: '#f97316' }], ['s_orb', 'Fireball', { t: '#ff7a1c' }], ['s_flame', 'Flame'], ['s_wave', 'Energy slash'], ['lantern', 'Lantern', { t: '#ffd27a' }], ['flashlight', 'Flashlight', { s: 1.5 }], ['battery', 'Battery', { t: '#22c55e', s: 1.5 }], ['fuse', 'Fuse', { t: '#facc15', s: 1.5 }], ['medkit', 'First aid kit'], ['fuel_can', 'Fuel can', { t: '#dc2626' }], ['page', 'Note', { s: 1.8 }], ['planks', 'Planks'], ['candle', 'Candle', { s: 1.8 }], ['padlock', 'Padlock', { t: '#facc15', s: 3 }], ['bear_trap', 'Bear trap', { parts: () => [['bear_trap', S(1)], ['trap_jaw', chain(T(0, 0.05, 0), RZ(-1.4))], ['trap_jaw~', chain(T(0, 0.05, 0), RZ(1.4))]] }],
    ['w_held5', 'Guitar', { t: '#b45309' }], ['w_held6', 'Ice cream', { t: '#f9a8d4', u: '#fef3c7', s: 1.6 }], ['w_held7', 'Hand flag', { t: '#ef4444', u: '#f8fafc' }], ['w_held9', 'Phone', { t: '#1f2937', s: 1.8 }], ['w_held10', 'Umbrella', { t: '#ef4444', u: '#f8fafc' }], ['w_held13', 'Lollipop', { t: '#f472b6', u: '#f8fafc', s: 1.6 }],
  ]);
  list('tools', [
    ['w_held1', 'Sword', { t: '#cbd5e1' }], ['s_katana', 'Katana', { t: '#e5e7eb', u: '#ef4444' }], ['s_glove', 'Boxing glove', { t: '#f1f5f9', u: '#dc2626', s: 2 }], ['w_held3', 'Shield', { t: '#2563eb', u: '#facc15' }], ['axe', 'Axe', { t: '#c2410c' }], ['strongaxe', 'Battle axe', { t: '#1e3a5f' }], ['spear', 'Spear', { t: '#b91c1c' }], ['w_held11', 'War hammer', { t: '#9ca3af' }], ['hammer', 'Claw hammer', { t: '#d97706' }], ['w_held12', 'Bow', { t: '#92400e', u: '#f8fafc' }], ['w_held2', 'Magic wand', { t: '#facc15' }], ['torch', 'Torch', { t: '#f97316' }], ['chainsaw', 'Chainsaw', { t: '#ea580c', u: '#d6d9de' }], ['w_held14', 'Fishing rod', { t: '#92400e' }], ['bat', 'Baseball bat', { t: '#c08a4e' }], ['crook', 'Staff', { t: '#6b4423' }], ['ski', 'Ski', { t: '#38bdf8', u: '#f1f5f9' }], ['ski_pole', 'Ski pole', { t: '#cbd5e1', u: '#1f2430' }],
    ['revolver', 'Revolver', { t: '#4b5261', u: '#7a4424', s: 2 }], ['w_pistol', 'Pistol', { t: '#334155', s: 2 }], ['w_smg', 'Small machine gun', { t: '#334155', s: 1.5 }], ['w_rifle', 'Rifle', { t: '#4d5b3c', s: 1.4 }], ['w_shotgun', 'Shotgun', { t: '#7a4a24', s: 1.4 }], ['w_sniper', 'Long rifle', { t: '#4d5b3c', s: 1.3 }], ['w_lmg', 'Big machine gun', { t: '#334155', s: 1.3 }], ['w_launcher', 'Launcher', { t: '#4d5b3c', s: 1.3 }], ['w_blade', 'Combat knife', { t: '#334155', s: 2 }],
    ['w_grenade', 'Grenade', { t: '#4d5b3c', s: 2.5 }], ['bomb', 'Bomb'], ['mine', 'Mine', { t: '#ef4444', s: 1.5 }],
  ]);
  const HATS = [0, 'Cap #ef4444', 'Beanie #3b82f6', 'Crown #facc15', 'Top hat #1f2937 #dc2626', 'Headband #ef4444', 'Helmet #facc15', 'Wizard hat #6d28d9', 'Headphones #1f2937', 'Cowboy hat #92400e', 'Pirate hat #111827', 'Party hat #ec4899 #fde047', 'Bunny ears #f9a8d4', 'Cat ears #1f2937', 'Halo', 'Horns #7f1d1d', 'Chef hat #f8fafc', 'Flower for the hair #f472b6', 'Santa hat #dc2626', 'Viking helmet', 'Propeller cap #ef4444 #3b82f6', 'Hair bow #f472b6', 'Antennae #a3e635', 'Fedora #57534e', 'Sparkle fedora #a855f7', 'Shadow hood #4c1d95', 'Winged helmet #cbd5e1', 'Crystal crown #22d3ee', 'Flame helmet #f97316', 'Frost horns #7dd3fc', 'Royal helmet #facc15', 'Storm wings helmet #38bdf8', 'Angel wing helmet #fde68a', 'Dragon helmet #dc2626', 'Knight helmet #cbd5e1', 'Samurai helmet #b91c1c', 'Pumpkin mask', 'Tiara #f9a8d4', 'Cone hat', 'Space helmet #f8fafc', 'Ninja hood #111827', 'Gear top hat #78350f', 'Dark crown #a855f7', 'Witch hat #1f2937 #a855f7', 'Pharaoh headdress #facc15'];
  const ACCS = { 1: 'Glasses #111827', 2: 'Sunglasses #111827', 3: 'Face mask #60a5fa', 4: 'Scarf #ef4444 #f8fafc', 5: 'Backpack #2563eb #facc15', 6: 'Cape #b91c1c #7f1d1d', 7: 'Wings #f8fafc #cbd5e1', 8: 'Bow tie #ef4444 #7f1d1d', 9: 'Tie #dc2626 #7f1d1d', 10: 'Necklace #22d3ee', 13: 'Jetpack #cbd5e1' };
  const split = s => { const [, n, t, u] = /^(.*?)(?: (#\w+))?(?: (#\w+))?$/.exec(s); return [n, t, u]; };
  const light = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) / 255; };
  list('wear', [
    ...HATS.map((h, i) => { if (!h) return null; const [n, t, u] = split(h); return ['w_hat' + i, n, { t, u: u || (t && (light(t) > 0.5 ? '#334155' : '#f1f5f9')), s: 1.8, parts: i === 20 ? (tm => [['w_hat20', S(1)], ['w_prop', chain(T(0, 0.33, 0.02), RY(tm * 12))]]) : i === 39 ? (() => [['w_hat39', S(1)], ['w_bubble', S(1), { alpha: 0.26 }]]) : null }]; }).filter(Boolean),
    ...Object.entries(ACCS).map(([i, h]) => { const [n, t, u] = split(h); return ['w_acc' + i, n, { t, u: u || t, s: 1.8, parts: i === '7' ? (tm => [-1, 1].map(s => ['w_acc7' + (s < 0 ? '~' : ''), RY(s * (0.25 + sin(tm * 3) * 0.15))])) : null }]; }),
    ['s_horns', 'Horns', { t: '#7f1d1d', u: '#7f1d1d', s: 1.8 }], ['s_visor', 'Light visor', { t: '#22d3ee', u: '#22d3ee', s: 1.8 }], ['s_mohawk', 'Mohawk', { t: '#f97316', u: '#f97316', s: 1.8 }], ['ski_helmet', 'Ski helmet', { t: '#f1f5f9', u: '#38bdf8', s: 1.8 }], ['goggles', 'Ski goggles', { t: '#f59e0b', u: '#1f2430', s: 1.8 }], ['ski_boot', 'Ski boot', { t: '#ef4444', u: '#f1f5f9', s: 1.8 }],
  ]);
  for (const [id, it] of items) { if (!it.look && !it.parts && !INDEX[id]) items.delete(id); it.walks = !!it.look || (!!it.parts && it.parts.length > 1); }   // walks: has legs or wheels that move

  /* ---------- packs ---------- */
  const listeners = new Set();
  const has = name => GL3DModels.has(name), bare = n => (n.endsWith('~') ? n.slice(0, -1) : n);
  const namesOf = it => it.names || (it.names = it.look ? ['p_head', ...wornBy(it.look)] : it.parts ? [...new Set(it.parts(0, 0).map(p => bare(p[0])))] : [it.id]);
  const wornBy = l => [l.hat && 'w_hat' + l.hat, l.acc && 'w_acc' + l.acc, l.held && 'w_held' + l.held].filter(n => n && INDEX[n]);
  const packsOf = id => { const it = items.get(id); return it ? [...new Set(namesOf(it).map(n => (INDEX[n] || [])[0]).filter(Boolean))] : []; };
  const load = ids => Promise.all([...new Set([].concat(ids).flatMap(packsOf))].map(GL3DModels.load)).then(l => l.every(Boolean));
  const ready = id => { const it = items.get(id); return !!it && namesOf(it).every(has); };

  /* ---------- drawing ---------- */
  const lift = new Map();   // hats, swords and coins have their origin in the head, the hand, the middle: stand them on the ground
  function foot(it) { let y = lift.get(it.id); if (y == null) { const r = INDEX[it.id]; y = it.look || !r || (it.parts && it.cat !== 'wear') ? 0 : -r[1][1]; lift.set(it.id, y); } return y; }
  function lookOf(it, o) {
    if (!o.t && !o.u) return it.look; const l = Object.assign({}, it.look);
    if (it.all) { if (o.t) for (const k of ['skin', 'hair', 'eye', 'shirt', 'shirt2', 'pants', 'shoes', 'heldColor']) l[k] = o.t; return l; }
    if (o.t) { l.shirt = o.t; if (it.k) l[it.k] = o.t; } if (o.u) l.pants = o.u; return l;
  }
  /** o: { t, u: colours · time: seconds (idle movement) · walk: phase of the steps (0 = standing) · alpha, emit · far: use the simple far-away version if there is one } */
  function draw(R, id, m, o = {}) {
    const it = items.get(id); if (!it) return false; const s = it.s;
    if (it.look) {
      if (!has('p_head') && !R.low) return false;
      const k = Math.hypot(m[0], m[1], m[2]) * s;
      R.person(lookOf(it, o), m[12], m[13], m[14], Math.atan2(m[8], m[10]), { walk: o.walk || 0, speed: o.walk ? 1 : 0, scale: k, shadow: !!o.shadow, noPet: true });
      return true;
    }
    const t = o.t || it.t, c = { tint: t, tint2: o.u || it.u || t, alpha: o.alpha, emit: o.emit || 0 };
    if (!it.parts) { const y = foot(it), n = o.far && INDEX[id + '_lo'] ? id + '_lo' : id; return GL3DModels.draw(R, n, s === 1 && !y ? m : chain(m, S(s), T(0, y, 0)), c); }
    const y0 = foot(it), base = s === 1 && !y0 ? m : chain(m, S(s), T(0, y0, 0)); let ok = false;
    for (const [n, mm, own] of it.parts(it.still ? 0 : o.time || 0, o.walk || 0)) ok = GL3DModels.draw(R, n, chain(base, mm), own ? Object.assign({}, c, own) : c) || ok;
    return ok;
  }
  /** size and place in metres, standing on the ground */
  function box(id) {
    const it = items.get(id); if (!it) return null; if (it.box) return it.box;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], s = it.s;
    const take = (r, m) => { for (let i = 0; i < 8; i++) { const x = r[i & 1 ? 2 : 1][0], y = r[i & 2 ? 2 : 1][1], z = r[i & 4 ? 2 : 1][2]; for (let a = 0; a < 3; a++) { const v = m[a] * x + m[a + 4] * y + m[a + 8] * z + m[a + 12]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } } };
    const flip = r => [r[0], [-r[2][0], r[1][1], r[1][2]], [-r[1][0], r[2][1], r[2][2]]];
    if (it.look) { const h = it.look.hat && INDEX['w_hat' + it.look.hat]; take([0, [-0.42, 0, -0.28], [0.42, h ? Math.max(1.95, 1.72 + h[2][1]) : 1.97, 0.28]], S(s)); if (it.look.acc === 7) { lo[0] = -0.95 * s; hi[0] = 0.95 * s; } if (it.look.held) { lo[2] = Math.min(lo[2], -0.55 * s); } }
    else if (it.parts) for (const [n, m] of it.parts(0, 0)) { const r = INDEX[bare(n)]; if (r) take(n.endsWith('~') ? flip(r) : r, chain(S(s), T(0, foot(it), 0), m)); }
    else take(INDEX[id], chain(S(s), T(0, foot(it), 0)));
    return it.box = { lo, hi };
  }

  /* ---------- what you bump into ---------- */
  const solidCache = new Map(), STEP = 0.25, ROWS = 40;
  function solids(id, k = 1, ry = 0) {
    const it = items.get(id); if (!it) return []; const key = id + '|' + k.toFixed(3) + '|' + ry.toFixed(3); if (solidCache.has(key)) return solidCache.get(key);
    if (it.look) { const w = 0.32 * k * it.s; return [[-w, 0, -w, w, box(id).hi[1] * k * 0.95, w]]; }
    if (!ready(id)) return [];
    const pts = [], base = chain(RY(ry), S(k * it.s)); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [n, mm] of it.parts ? it.parts(0, 0) : [[id, S(1)]]) {
      const d = GL3DModels.data(n), m = chain(base, T(0, foot(it), 0), mm); if (!d || n === 'fire') continue;
      for (const l of 'STUGH') { const v = d[l]; if (v) for (let i = 0; i < v.length; i += 9) { const x = m[0] * v[i] + m[4] * v[i + 1] + m[8] * v[i + 2] + m[12], y = m[1] * v[i] + m[5] * v[i + 1] + m[9] * v[i + 2] + m[13], z = m[2] * v[i] + m[6] * v[i + 1] + m[10] * v[i + 2] + m[14]; pts.push(x, y, z); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
    }
    let out = [];
    for (let cell = clamp(Math.max(x1 - x0, z1 - z0) / 14, 0.2, 0.9), go = 0; go < 4; go++, cell *= 1.6) {
      const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell)), cx = (x1 - x0) / nx || 1, cz = (z1 - z0) / nz || 1, on = new Uint8Array(nx * nz * ROWS), top = new Float32Array(nx * nz * ROWS);
      const mark = (x, y, z) => { const r = Math.floor(y / STEP); if (r >= ROWS || y < -0.3) return; const q = (clamp(Math.floor((z - z0) / cz), 0, nz - 1) * nx + clamp(Math.floor((x - x0) / cx), 0, nx - 1)) * ROWS + Math.max(0, r); on[q] = 1; if (y > top[q]) top[q] = y; };
      const fine = Math.min(cell, STEP) * 0.8;
      for (let i = 0; i < pts.length; i += 9) {
        const e = Math.max(Math.hypot(pts[i] - pts[i + 3], pts[i + 1] - pts[i + 4], pts[i + 2] - pts[i + 5]), Math.hypot(pts[i] - pts[i + 6], pts[i + 1] - pts[i + 7], pts[i + 2] - pts[i + 8]), Math.hypot(pts[i + 3] - pts[i + 6], pts[i + 4] - pts[i + 7], pts[i + 5] - pts[i + 8])), n = Math.min(60, Math.max(1, Math.ceil(e / fine)));
        for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, w = 1 - u - v; mark(pts[i] * w + pts[i + 3] * u + pts[i + 6] * v, pts[i + 1] * w + pts[i + 4] * u + pts[i + 7] * v, pts[i + 2] * w + pts[i + 5] * u + pts[i + 8] * v); }
      }
      /* each column: the lowest thing in it, together with everything above that leaves no room to walk under */
      const cols = [];
      for (let q = 0; q < nx * nz; q++) {
        let from = -1, to = -1, h = 0;
        for (let r = 0; r < ROWS; r++) if (on[q * ROWS + r]) { if (from < 0) { if (r * STEP > 1.5) break; from = r; } else if ((r - to - 1) * STEP >= 1.9) break; to = r; h = top[q * ROWS + r]; }
        cols.push(from < 0 || h < 0.14 ? null : [from * STEP < 0.5 ? 0 : from * STEP, Math.round(h * 10) / 10]);
      }
      const used = new Uint8Array(nx * nz), same = (a, b) => a && b && Math.abs(a[0] - b[0]) < 0.3 && Math.abs(a[1] - b[1]) < 0.16; out = [];
      for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
        const c = cols[z * nx + x]; if (!c || used[z * nx + x]) continue; let w = 1, d = 1, hi = c[1];
        while (x + w < nx && !used[z * nx + x + w] && same(c, cols[z * nx + x + w])) w++;
        for (; z + d < nz; d++) { let ok = true; for (let i = 0; i < w; i++) if (used[(z + d) * nx + x + i] || !same(c, cols[(z + d) * nx + x + i])) { ok = false; break; } if (!ok) break; }
        for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { used[(z + j) * nx + x + i] = 1; hi = Math.max(hi, cols[(z + j) * nx + x + i][1]); }
        out.push([x0 + x * cx, c[0], z0 + z * cz, x0 + (x + w) * cx, hi, z0 + (z + d) * cz]);
      }
      if (out.length <= 26) break;
    }
    solidCache.set(key, out); return out;
  }

  /* ---------- pictures ---------- */
  let PR = null, PC = null, broken = false, made = 0, showing = 0;
  const shots = new Map(), waiting = new Map(); let busy = false;
  function renderer() {
    if (PR || broken) return PR;
    try { PC = document.createElement('canvas'); PC.width = PC.height = 128; PR = GL3D.create(PC, { picture: true }); if (PR) PC.addEventListener('webglcontextlost', () => { PR = null; }); else broken = true; } catch (e) { console.warn('model pictures off', e); broken = true; }
    return PR;
  }
  const VIEWS = { angle: [PI * 0.75, -0.36], front: [PI, -0.05], side: [PI / 2, -0.05], above: [PI * 0.75, -0.95], map: [0, -1.12], game: [PI, -0.28] };   // map: from above, the far side of the level at the top; game: how you see it walking down a 3D level
  /** how wide and high a model looks from one side, in metres */
  function across(id, view, ry = 0) { const b = box(id), [yaw, pitch] = VIEWS[view] || VIEWS.angle, c = Math.abs(Math.cos(yaw - ry)), s = Math.abs(sin(yaw - ry)), w = b.hi[0] - b.lo[0], d = b.hi[2] - b.lo[2]; return [w * c + d * s, (b.hi[1] - b.lo[1]) * Math.cos(pitch) + (w * s + d * c) * Math.abs(sin(pitch))]; }
  /** renders one picture into the shared WebGL canvas; returns metres per pixel */
  function shoot(id, o, w, h, pad = 1.03) {
    const R = renderer(), b = box(id); if (!R || !b) return 0;
    const [yaw, pitch] = VIEWS[o.view] || VIEWS.angle, turn = o.ry || 0, c = Math.cos(turn), s = sin(turn), f = GL3D.dirOf(yaw, pitch), r = [Math.cos(yaw), 0, -sin(yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9, far = 0; const span = o.whole ? Math.max(Math.hypot(b.lo[0], b.lo[2]), Math.hypot(b.hi[0], b.hi[2]), Math.hypot(b.lo[0], b.hi[2]), Math.hypot(b.hi[0], b.lo[2])) : 0;   // whole: room for a full turn
    for (let i = 0; i < 8; i++) { let x = b[i & 1 ? 'hi' : 'lo'][0], z = b[i & 4 ? 'hi' : 'lo'][2]; const y = b[i & 2 ? 'hi' : 'lo'][1]; if (span) { x = Math.sign(x || 1) * span * 0.72; z = Math.sign(z || 1) * span * 0.72; } const px = x * c + z * s, pz = -x * s + z * c, a = px * r[0] + y * r[1] + pz * r[2], v = px * u[0] + y * u[1] + pz * u[2]; X0 = Math.min(X0, a); X1 = Math.max(X1, a); Y0 = Math.min(Y0, v); Y1 = Math.max(Y1, v); far = Math.max(far, Math.hypot(px, y, pz)); }
    const ax = (X0 + X1) / 2, ay = (Y0 + Y1) / 2; let hw = (X1 - X0) / 2 * pad + 0.01, hh = (Y1 - Y0) / 2 * pad + 0.01;
    if (!w) { const k = (o.px || 128) / Math.max(hw, hh); w = Math.max(8, Math.round(hw * k)); h = Math.max(8, Math.round(hh * k)); } if (hw / hh > w / h) hh = hw * h / w; else hw = hh * w / h;
    if (PC.width !== w || PC.height !== h) { PC.width = w; PC.height = h; }
    const D = far * 9 + 4, q = [0, 1, 2].map(i => r[i] * ax + u[i] * ay), right = [r[0], 0, r[2]], sun = [0, 1, 2].map(i => -f[i] * 0.75 - right[i] * 0.6 + (i === 1 ? 1 : 0));
    R.begin({ eye: q.map((v, i) => v - f[i] * D), yaw, pitch, fov: 2 * Math.atan(hh / D), near: Math.max(0.1, D - far * 2.2), far: D + far * 2.2 }, { sky: '#dbe6f2', skyTop: '#8fb4de', skyHorizon: '#eef3f9', skyGround: '#6f727c', hemi: [[1.16, 1.16, 1.2], [0.72, 0.7, 0.7]], sun, sunCol: [0.86, 0.82, 0.74], amb: [0.5, 0.52, 0.57], spec: 0.24, rim: 0.3, fog: [9e4, 1e5], sunShadow: false });
    draw(R, id, RY(turn), { t: o.t, u: o.u, time: o.time || 0, walk: o.walk || 0 }); R.end();
    return 2 * hh / h;
  }
  const keyOf = (id, o) => id + '|' + (o.view || 'angle') + '|' + (o.ry || 0).toFixed(2) + '|' + (o.t || '') + '|' + (o.u || '') + '|' + (o.px || 128) + '|' + (o.walk || 0).toFixed(2);
  const CROP = document.createElement('canvas');
  function make(id, o) {
    const mpp = shoot(id, o, 0, 0); if (!mpp) return null;
    const w = PC.width, h = PC.height; if (CROP.width < w || CROP.height < h) { CROP.width = Math.max(CROP.width, w); CROP.height = Math.max(CROP.height, h); }
    const g = CROP.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, CROP.width, CROP.height); g.drawImage(PC, 0, 0);
    const d = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) return null;
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(CROP, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    if (++made > 36 && !showing) { made = 0; GL3DModels.release(PR); }
    return { c, w: c.width * mpp, h: c.height * mpp };
  }
  const tell = () => { for (const f of listeners) f(); };
  function work() {
    const end = performance.now() + 14; let n = 0;
    for (const [key, [id, o, then]] of waiting) {
      if (!ready(id)) continue; waiting.delete(key);
      let p = null; try { p = make(id, o); } catch (e) { console.warn('picture of ' + id, e); } shots.set(key, p || { bad: true }); n++; for (const f of then) f(p);
      if (performance.now() > end) break;
    }
    if (shots.size > 700) for (const k of shots.keys()) { shots.delete(k); if (shots.size < 550) break; }
    busy = false; if (n) tell(); if ([...waiting.values()].some(([id]) => ready(id))) wake();
  }
  function wake() { if (!busy) { busy = true; setTimeout(work, 0); } }
  function ask(id, o, then) {
    const key = keyOf(id, o); let w = waiting.get(key); if (!w) { waiting.set(key, w = [id, Object.assign({}, o), []]); if (ready(id)) wake(); else load([id]).then(ok => { if (ok) wake(); else { waiting.delete(key); for (const f of w[2]) f(null); } }); }
    if (then) w[2].push(then);
  }
  /** { c, w, h } or null: null means it is on its way (onready tells when) or cannot be made */
  function picture(id, o = {}) { const p = shots.get(keyOf(id, o)); if (p) return p.bad ? null : p; if (items.has(id) && !broken) ask(id, o); return null; }
  /** Promise of one picture (null when it cannot be made) */
  const photo = (id, o = {}) => { const p = shots.get(keyOf(id, o)); return p ? Promise.resolve(p.bad ? null : p) : !items.has(id) || !renderer() ? Promise.resolve(null) : new Promise(ok => ask(id, o, ok)); };
  function turntable(canvas, id, o = {}) {
    if (!ready(id) || !renderer()) return false; showing = performance.now();
    const g = canvas.getContext('2d'); if (!shoot(id, Object.assign({ whole: true }, o), canvas.width, canvas.height, 1.08)) return false;
    g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(PC, 0, 0, canvas.width, canvas.height); clearTimeout(turntable.off); turntable.off = setTimeout(() => { showing = 0; }, 1500); return true;
  }
  const search = (q, cat) => { q = (q || '').trim().toLowerCase(); return [...items.values()].filter(it => (!cat || it.cat === cat) && (!q || q.split(/\s+/).every(w => (it.label + ' ' + it.id + ' ' + cats.find(c => c[0] === it.cat)[1]).toLowerCase().includes(w)))); };
  /** which of the two colours does this model use? */
  const colours = id => { const it = items.get(id); if (!it) return ''; if (it.look) return it.all ? 'T' : 'TU'; const k = namesOf(it).filter(n => !/^wheel|^steering|^rotor/.test(n)).map(n => (INDEX[n] || [])[3] || '').join(''); return (/[TH]/.test(k) ? 'T' : '') + (/U/.test(k) ? 'U' : ''); };
  window.GL3DLibrary = { cats, items, load, ready, packsOf, draw, box, across, solids, picture, photo, turntable, search, colours, onready: f => { listeners.add(f); return () => listeners.delete(f); }, get works() { return !broken; } };
})();

/* Runway Rush 3D — the data contract (see SPEC-3D.md). Items, slots, hair, faces, patterns, finishes, themes, poses and the judge.
   window.RWC = { SEGS, SLOTS, ITEMS, BY_ID, HAIR, EYES, MOUTHS, BROWS, MAKEUP, PATTERNS, FINISHES, COLORS, SKINS, HAIRC, THEMES, THEME,
                  POSES, WALKS, DUO_POSES, FX, SONG_IDS, base(), clean(o), fit(o, theme), duoFit(a, b, theme), randomOutfit(theme, skill, rng), models(item) } */
(() => {
  'use strict';
  const SEGS = ['chest', 'hips', 'skirt', 'thigh', 'shin', 'arm', 'fore', 'head', 'grip', 'back'];
  const SLOTS = [
    { id: 'body', n: 'Body', e: '🧍' }, { id: 'face', n: 'Face', e: '💄' }, { id: 'hair', n: 'Hair', e: '💇' },
    { id: 'top', n: 'Tops', e: '👕', clears: ['dress'] }, { id: 'dress', n: 'Dresses', e: '👗', clears: ['top', 'bottom'] },
    { id: 'bottom', n: 'Bottoms', e: '👖', clears: ['dress'] }, { id: 'shoes', n: 'Shoes', e: '👠' }, { id: 'outer', n: 'Jackets', e: '🧥' },
    { id: 'back', n: 'Back', e: '🪽' }, { id: 'hat', n: 'Hats', e: '👒' }, { id: 'eyes', n: 'Glasses', e: '🕶️' },
    { id: 'neck', n: 'Neck', e: '📿' }, { id: 'ears', n: 'Earrings', e: '💎' }, { id: 'hands', n: 'Gloves & wrists', e: '🧤' }, { id: 'bag', n: 'Props & bags', e: '👜' },
  ];
  /* row: [id, name, slot, tags, colour a, colour b, models, pattern, finish]
     models: space-separated. 'chest' = r_<id>_chest in segment chest; 'head=w_hat3' reuses a model; '@x,y,z' = offset inside the segment; ':pair' = also the mirror on the left (x negated) */
  const R = [];
  const add = (slot, rows) => rows.forEach(r => R.push([r[0], r[1], slot, ...r.slice(2)]));
  add('top', [
    ['tee', 'Classic tee', 'casual street cool school', '#ffffff', '#141417', 'chest arm', 'solid', 'cotton'],
    ['tank', 'Tank top', 'casual summer beach sporty', '#ff7f6e', '#ffffff', 'chest', 'solid', 'cotton'],
    ['longtee', 'Long sleeve', 'casual cozy school cool', '#2b4cdb', '#ffffff', 'chest arm fore', 'solid', 'cotton'],
    ['crop', 'Crop top', 'y2k trendy summer cute festival', '#ff6ec7', '#ffffff', 'chest arm', 'solid', 'cotton'],
    ['hoodie', 'Hoodie', 'street cozy casual cool sporty', '#6b7280', '#ffffff', 'chest arm fore', 'solid', 'cotton'],
    ['blouse', 'Puff blouse', 'cottage vintage cute formal soft', '#fff3b0', '#e8799a', 'chest arm', 'solid', 'silk'],
    ['corset', 'Corset top', 'goth glam vintage fantasy royal', '#141417', '#e11d48', 'chest', 'solid', 'satin'],
    ['sweater', 'Chunky sweater', 'cozy winter cottage casual school', '#c17f3e', '#f4ead2', 'chest arm fore', 'solid', 'velvet'],
    ['tube', 'Tube top', 'summer y2k glam beach', '#e8b923', '#ffffff', 'chest', 'solid', 'satin'],
    ['jersey', 'Team jersey', 'sporty hero street school', '#e11d48', '#ffffff', 'chest arm', 'solid', 'cotton'],
    ['shirt', 'Button shirt', 'formal preppy school chef', '#ffffff', '#1b2a6b', 'chest arm fore', 'solid', 'cotton'],
    ['offshoulder', 'Off-shoulder top', 'glam boho summer festival', '#ffffff', '#ff7f6e', 'chest arm', 'solid', 'silk'],
    ['turtleneck', 'Turtleneck', 'formal winter cozy cool dark', '#141417', '#c4c7cf', 'chest arm fore', 'solid', 'cotton'],
    ['sequincami', 'Sequin cami', 'glam disco sparkle y2k festival', '#c4c7cf', '#ff6ec7', 'chest', 'sequins', 'glitter'],
    ['armor', 'Knight armor', 'knight fantasy adventure hero', '#c4c7cf', '#e8b923', 'chest arm fore', 'solid', 'metal'],
    ['spacesuit', 'Space suit top', 'space scifi adventure cool', '#ffffff', '#ff7a00', 'chest arm fore', 'solid', 'matte'],
    ['ninja', 'Ninja wrap', 'ninja dark costume sporty', '#141417', '#e11d48', 'chest arm fore', 'solid', 'matte'],
    ['chefcoat', 'Chef jacket', 'chef food formal', '#ffffff', '#141417', 'chest arm fore', 'solid', 'cotton'],
    ['pirateshirt', 'Pirate shirt', 'pirate adventure vintage boho', '#f5f0e6', '#7a4a2a', 'chest arm fore', 'solid', 'cotton'],
    ['herosuit', 'Hero suit top', 'hero costume sporty bold', '#2b4cdb', '#e8b923', 'chest arm fore', 'solid', 'latex'],
    ['pjtop', 'Pajama top', 'sleep cozy cute pastel', '#bde0fe', '#ffffff', 'chest arm fore', 'stars', 'cotton'],
    ['halter', 'Halter top', 'summer festival glam boho', '#2ec4d6', '#e8b923', 'chest', 'solid', 'satin'],
    ['ruffle', 'Ruffle blouse', 'royal vintage glam formal', '#ffffff', '#e8b923', 'chest arm fore', 'solid', 'silk'],
    ['bustier', 'Bustier', 'glam goth formal', '#9f1239', '#141417', 'chest', 'solid', 'velvet'],
    ['mesh', 'Mesh top', 'cyber edgy rock y2k neon', '#141417', '#00e5ff', 'chest arm fore', 'solid', 'sheer'],
    ['sailor', 'Sailor top', 'school cute sea preppy', '#ffffff', '#1b2a6b', 'chest arm', 'solid', 'cotton'],
  ]);
  add('dress', [
    ['gown', 'Ball gown', 'royal formal glam fantasy', '#c8a2ff', '#e8b923', 'chest skirt', 'solid', 'satin'],
    ['mini', 'Mini dress', 'glam trendy y2k summer cute', '#e11d48', '#ffffff', 'chest skirt', 'solid', 'satin'],
    ['slip', 'Maxi slip dress', 'glam formal boho soft', '#e6a58f', '#ffffff', 'chest skirt', 'solid', 'silk'],
    ['mermaid', 'Mermaid gown', 'sea glam formal fantasy', '#14b8a6', '#c8a2ff', 'chest skirt', 'scales', 'glitter'],
    ['sundress', 'Sundress', 'cottage summer spring cute nature', '#fff3b0', '#ff7f6e', 'chest skirt', 'flowers', 'cotton'],
    ['tutudress', 'Tutu dress', 'cute pastel fairy fantasy soft', '#ffc8dd', '#ffffff', 'chest skirt', 'solid', 'sheer'],
    ['robe', 'Wizard robe', 'fantasy costume spooky halloween', '#5b1a6b', '#e8b923', 'chest skirt arm fore', 'galaxy', 'velvet'],
    ['wrap', 'Wrap dress', 'formal glam boho', '#9f1239', '#e8b923', 'chest skirt arm', 'flowers', 'silk'],
    ['flapper', 'Fringe dress', 'retro disco glam festival vintage', '#e8b923', '#141417', 'chest skirt', 'solid', 'glitter'],
    ['icegown', 'Ice queen gown', 'winter royal fantasy sparkle formal', '#d6f1ff', '#8fd3ff', 'chest skirt arm fore back', 'sequins', 'glitter'],
    ['jumpsuit', 'Jumpsuit', 'retro disco cool space trendy', '#ff7a00', '#ffffff', 'chest hips thigh shin arm fore', 'solid', 'satin'],
    ['pinafore', 'Pinafore', 'school preppy cottage cute', '#3b5b92', '#ffffff', 'chest skirt', 'check', 'cotton'],
    ['bubble', 'Bubble dress', 'y2k cute glam fun', '#ff6ec7', '#ffffff', 'chest skirt', 'solid', 'satin'],
    ['tiered', 'Tiered ruffle gown', 'royal glam formal vintage', '#e11d48', '#141417', 'chest skirt', 'solid', 'silk'],
    ['highlow', 'High-low gown', 'glam formal festival', '#2b4cdb', '#e8b923', 'chest skirt', 'ombre', 'satin'],
    ['column', 'Sequin column gown', 'glam formal sparkle disco', '#e8b923', '#ffffff', 'chest skirt', 'sequins', 'glitter'],
    ['prom', 'Puff-sleeve prom dress', 'cute formal pastel royal', '#bde0fe', '#ffffff', 'chest skirt arm', 'solid', 'satin'],
    ['sailordress', 'Sailor dress', 'school cute sea preppy', '#ffffff', '#1b2a6b', 'chest skirt arm', 'solid', 'cotton'],
  ]);
  add('bottom', [
    ['jeans', 'Jeans', 'casual street western cool', '#3b5b92', '#e8b923', 'hips thigh shin', 'denim', 'cotton'],
    ['skinny', 'Skinny jeans', 'edgy rock cool trendy', '#141417', '#c4c7cf', 'hips thigh shin', 'denim', 'cotton'],
    ['wide', 'Wide-leg trousers', 'formal trendy retro boho', '#e8cf9c', '#7a4a2a', 'hips thigh shin', 'solid', 'silk'],
    ['shorts', 'Shorts', 'summer beach casual sporty', '#a3e635', '#ffffff', 'hips thigh', 'solid', 'cotton'],
    ['miniskirt', 'Mini skirt', 'y2k trendy glam cute', '#ff6ec7', '#ffffff', 'skirt', 'solid', 'leather'],
    ['pleated', 'Pleated skirt', 'school preppy cute vintage', '#9f1239', '#1b2a6b', 'skirt', 'check', 'cotton'],
    ['longskirt', 'Long skirt', 'boho cottage vintage festival', '#9cb380', '#f4ead2', 'skirt', 'flowers', 'cotton'],
    ['cargo', 'Cargo pants', 'street adventure sporty cool', '#6b7a3a', '#141417', 'hips thigh shin', 'camo', 'cotton'],
    ['flares', 'Flares', 'retro disco boho festival', '#ff7a00', '#ffffff', 'hips thigh shin', 'solid', 'cotton'],
    ['leggings', 'Leggings', 'sporty casual cozy', '#7b2cff', '#00e5ff', 'hips thigh shin', 'solid', 'latex'],
    ['joggers', 'Joggers', 'sporty street cozy casual', '#6b7280', '#ffffff', 'hips thigh shin', 'solid', 'cotton'],
    ['tutu', 'Tutu', 'cute fairy pastel fantasy fun', '#ffc8dd', '#ffffff', 'skirt', 'solid', 'sheer'],
    ['overalls', 'Overalls', 'cottage casual western cute', '#3b5b92', '#e8b923', 'chest hips thigh shin', 'denim', 'cotton'],
    ['pjpants', 'Pajama pants', 'sleep cozy cute pastel', '#bde0fe', '#ffffff', 'hips thigh shin', 'stars', 'cotton'],
    ['herotights', 'Hero tights', 'hero costume sporty bold', '#2b4cdb', '#e11d48', 'hips thigh shin', 'solid', 'latex'],
    ['grass', 'Grass skirt', 'beach summer festival fun', '#9cb380', '#e8cf9c', 'skirt', 'solid', 'matte'],
    ['kilt', 'Kilt', 'school vintage adventure', '#2f6b3a', '#e11d48', 'skirt', 'check', 'cotton'],
    ['greaves', 'Armor greaves', 'knight fantasy adventure', '#c4c7cf', '#e8b923', 'hips thigh shin', 'solid', 'metal'],
    ['leatherpants', 'Leather pants', 'rock edgy goth cool', '#141417', '#c4c7cf', 'hips thigh shin', 'solid', 'leather'],
    ['pencil', 'Pencil skirt', 'formal glam vintage', '#141417', '#e8b923', 'skirt', 'solid', 'satin'],
    ['ballskirt', 'Ballgown skirt', 'royal formal glam fantasy', '#e11d48', '#e8b923', 'skirt', 'solid', 'satin'],
    ['biker', 'Biker shorts', 'sporty y2k street', '#141417', '#ff2bd6', 'hips thigh', 'solid', 'latex'],
  ]);
  add('shoes', [
    ['sneakers', 'Sneakers', 'casual street sporty cool school', '#ffffff', '#e11d48', 'shin', 'solid', 'leather'],
    ['ankleboots', 'Ankle boots', 'casual western rock vintage', '#7a4a2a', '#141417', 'shin', 'solid', 'leather'],
    ['kneeboots', 'Knee-high boots', 'glam rock goth fantasy winter', '#141417', '#c4c7cf', 'shin', 'solid', 'leather'],
    ['thighboots', 'Thigh-high boots', 'glam edgy goth', '#141417', '#c4c7cf', 'thigh shin', 'solid', 'latex'],
    ['stilettos', 'Stiletto heels', 'glam formal royal', '#e11d48', '#e8b923', 'shin', 'solid', 'gloss'],
    ['platforms', 'Platform shoes', 'y2k disco retro trendy', '#ff6ec7', '#ffffff', 'shin', 'solid', 'gloss'],
    ['sandals', 'Sandals', 'beach summer boho', '#c17f3e', '#e8b923', 'shin', 'solid', 'leather'],
    ['cowboyboots', 'Cowboy boots', 'western adventure vintage', '#a0663a', '#e8b923', 'shin', 'solid', 'leather'],
    ['flats', 'Ballet flats', 'cute cottage soft formal', '#ffc8dd', '#ff6ec7', 'shin', 'solid', 'satin'],
    ['skates', 'Roller skates', 'retro disco fun sporty', '#ffffff', '#ff6ec7', 'shin', 'solid', 'leather'],
    ['bunnies', 'Bunny slippers', 'sleep cozy cute fun', '#ffffff', '#ffc8dd', 'shin', 'solid', 'velvet'],
    ['combat', 'Combat boots', 'goth rock edgy ninja adventure street', '#141417', '#c4c7cf', 'shin', 'solid', 'leather'],
    ['crystal', 'Crystal heels', 'royal fantasy sparkle formal winter', '#bfe9ff', '#ffffff', 'shin', 'solid', 'sheer'],
    ['moonboots', 'Moon boots', 'space scifi winter cozy', '#c4c7cf', '#ff7a00', 'shin', 'metallic', 'metal'],
    ['flippers', 'Flippers', 'sea beach fun costume', '#14b8a6', '#ffffff', 'shin', 'solid', 'latex'],
    ['loafers', 'Loafers', 'preppy school formal vintage', '#7a4a2a', '#e8b923', 'shin', 'solid', 'leather'],
    ['maryjanes', 'Mary Janes', 'cute school vintage goth', '#141417', '#ffffff', 'shin', 'solid', 'gloss'],
    ['hightops', 'High-tops', 'street sporty cool', '#e11d48', '#ffffff', 'shin', 'solid', 'leather'],
    ['wedges', 'Wedges', 'summer boho festival glam', '#e8cf9c', '#7a4a2a', 'shin', 'solid', 'matte'],
    ['iceskates', 'Ice skates', 'winter sporty fantasy', '#ffffff', '#c4c7cf', 'shin', 'solid', 'leather'],
  ]);
  add('outer', [
    ['blazer', 'Blazer', 'formal preppy school glam', '#1b2a6b', '#e8b923', 'chest arm fore', 'solid', 'matte'],
    ['leather', 'Leather jacket', 'rock edgy cool street goth', '#141417', '#c4c7cf', 'chest arm fore', 'solid', 'leather'],
    ['puffer', 'Puffer jacket', 'winter street cozy sporty', '#ff7a00', '#141417', 'chest arm fore', 'solid', 'gloss'],
    ['cape', 'Royal cape', 'royal fantasy hero formal', '#9f1239', '#e8b923', 'back chest', 'solid', 'velvet'],
    ['trench', 'Trench coat', 'vintage formal cool adventure', '#c3b091', '#7a4a2a', 'chest skirt arm fore', 'solid', 'cotton'],
    ['kimono', 'Kimono jacket', 'boho festival glam formal', '#e8799a', '#2f6b3a', 'chest arm fore', 'flowers', 'silk'],
    ['cardigan', 'Cardigan', 'cottage cozy school vintage soft', '#f4ead2', '#c17f3e', 'chest arm fore', 'solid', 'velvet'],
    ['waistcoat', 'Waistcoat', 'formal vintage western steampunk', '#7a4a2a', '#e8b923', 'chest', 'solid', 'satin'],
    ['varsity', 'Varsity jacket', 'school sporty street preppy', '#9f1239', '#f4ead2', 'chest arm fore', 'solid', 'cotton'],
    ['denimjacket', 'Denim jacket', 'casual western street festival', '#3b5b92', '#e8b923', 'chest arm fore', 'denim', 'cotton'],
    ['furcoat', 'Faux fur coat', 'glam winter royal cozy', '#f5f0e6', '#e6a58f', 'chest skirt arm fore', 'solid', 'velvet'],
    ['tabard', 'Knight tabard', 'knight fantasy adventure royal', '#2b4cdb', '#e8b923', 'chest skirt', 'solid', 'cotton'],
    ['labcoat', 'Lab coat', 'scifi school chef', '#ffffff', '#2b4cdb', 'chest skirt arm fore', 'solid', 'cotton'],
    ['raincoat', 'Raincoat', 'adventure casual cute spring', '#ffe14d', '#141417', 'chest skirt arm fore', 'solid', 'gloss'],
    ['bolero', 'Bolero', 'formal glam vintage', '#141417', '#e8b923', 'chest arm', 'solid', 'velvet'],
    ['tuxedo', 'Tuxedo jacket', 'formal glam', '#141417', '#ffffff', 'chest skirt arm fore', 'solid', 'satin'],
    ['poncho', 'Poncho', 'boho western festival', '#d9a514', '#9f1239', 'chest', 'zigzag', 'cotton'],
    ['sash', 'Pageant sash', 'glam royal formal fun', '#e11d48', '#e8b923', 'chest', 'solid', 'satin'],
  ]);
  add('back', [
    ['angel', 'Angel wings', 'fantasy fairy soft royal', '#ffffff', '#ffe14d', 'back', 'solid', 'matte'],
    ['butterfly', 'Butterfly wings', 'fairy nature spring cute festival', '#ff7f6e', '#141417', 'back', 'solid', 'sheer'],
    ['batwings', 'Bat wings', 'goth spooky halloween dark', '#3d1a5b', '#141417', 'back', 'solid', 'leather'],
    ['fairywings', 'Fairy wings', 'fairy fantasy pastel sparkle soft', '#a8f0d0', '#c8a2ff', 'back', 'sequins', 'sheer'],
    ['dragonwings', 'Dragon wings', 'fantasy knight adventure bold', '#2f6b3a', '#a3e635', 'back', 'scales', 'leather'],
    ['backpack', 'Backpack', 'school adventure casual cute', '#ff7a00', '#141417', 'chest=w_acc5', 'solid', 'cotton'],
    ['jetpack', 'Jetpack', 'space scifi hero cool', '#c4c7cf', '#ff7a00', 'chest=w_acc13', 'solid', 'metal'],
    ['bigbow', 'Giant bow', 'cute pastel glam fun', '#ff6ec7', '#ffffff', 'back', 'solid', 'satin'],
    ['guitarback', 'Guitar on back', 'rock music festival cool', '#c0392b', '#141417', 'back', 'solid', 'gloss'],
    ['shellcape', 'Seashell cape', 'sea fantasy beach', '#ffc8dd', '#2ec4d6', 'back', 'solid', 'satin'],
    ['quiver', 'Arrow quiver', 'adventure fantasy nature', '#7a4a2a', '#e11d48', 'back', 'solid', 'leather'],
    ['peacock', 'Peacock fan', 'glam royal fantasy bold', '#14b8a6', '#2b4cdb', 'back', 'solid', 'satin'],
    ['train', 'Royal train', 'royal formal glam', '#ffffff', '#e8b923', 'back', 'solid', 'satin'],
    ['herocape', 'Hero cape', 'hero costume bold', '#e11d48', '#e8b923', 'back=w_acc6@0,1.42,0.12', 'solid', 'satin'],
    ['tail', 'Fluffy tail', 'costume cute fun', '#ff7a00', '#ffffff', 'hips=w_acc14@0,0.83,0.12', 'solid', 'velvet'],
  ]);
  /* hats: most come from the hats pack (w_hatN, number = look.js hat list) */
  const HATS = [[1, 'Cap', 'sporty street casual school'], [2, 'Beanie', 'winter cozy street casual'], [3, 'Crown', 'royal fantasy glam'], [4, 'Top hat', 'formal vintage steampunk glam'],
    [5, 'Headband', 'ninja sporty hero'], [6, 'Helmet', 'sporty adventure'], [7, 'Wizard hat', 'fantasy costume spooky halloween'], [8, 'Headphones', 'music cool street y2k'],
    [9, 'Cowboy hat', 'western adventure vintage'], [10, 'Pirate hat', 'pirate adventure costume'], [11, 'Party hat', 'fun festival rainbow'], [12, 'Bunny ears', 'cute costume spring fun pastel'],
    [13, 'Cat ears', 'cute costume fun halloween'], [14, 'Halo', 'fantasy soft fairy royal'], [15, 'Horns', 'spooky halloween goth edgy'], [16, 'Chef hat', 'chef food'],
    [17, 'Flower', 'cottage spring nature cute'], [18, 'Santa hat', 'winter cozy fun'], [19, 'Viking helmet', 'knight adventure fantasy bold'], [21, 'Hair bow', 'cute pastel vintage glam'],
    [22, 'Antennae', 'space scifi fun costume'], [23, 'Fedora', 'vintage cool formal'], [24, 'Sparkle fedora', 'glam sparkle disco'], [27, 'Crystal crown', 'royal winter fantasy sparkle'],
    [29, 'Frost horns', 'winter fantasy'], [30, 'Royal helm', 'royal knight'], [35, 'Knight helm', 'knight fantasy adventure'], [37, 'Tiara', 'royal glam sparkle formal fantasy'],
    [39, 'Space helmet', 'space scifi adventure cool'], [40, 'Ninja hood', 'ninja dark costume'], [41, 'Gear top hat', 'steampunk vintage'], [42, 'Dark crown', 'goth royal dark'],
    [43, 'Witch hat', 'spooky halloween fantasy goth'], [36, 'Pumpkin head', 'halloween spooky costume']];
  add('hat', HATS.map(([n, name, tags]) => ['hat' + n, name, tags, '#ef4444', '#e8b923', 'head=w_hat' + n, 'solid', 'matte']).concat([
    ['beret', 'Beret', 'vintage trendy cool school', '#9f1239', '#141417', 'head', 'solid', 'velvet'],
    ['flowercrown', 'Flower crown', 'cottage fairy spring nature boho festival', '#ff6ec7', '#ffe14d', 'head', 'solid', 'matte'],
    ['bucket', 'Bucket hat', 'street festival beach y2k casual', '#ffe14d', '#141417', 'head', 'check', 'cotton'],
    ['sunhat', 'Sun hat', 'beach summer cottage glam', '#e8cf9c', '#ff7f6e', 'head', 'solid', 'matte'],
    ['fascinator', 'Fascinator', 'formal glam vintage royal', '#141417', '#e11d48', 'head', 'solid', 'satin'],
    ['veil', 'Bridal veil', 'formal royal glam soft', '#ffffff', '#e8b923', 'head', 'solid', 'sheer'],
    ['headscarf', 'Headscarf', 'vintage cottage boho', '#e11d48', '#ffffff', 'head', 'polka', 'silk'],
    ['visorcap', 'Visor', 'sporty summer y2k', '#ffffff', '#ff2bd6', 'head', 'solid', 'gloss'],
  ]));
  add('eyes', [
    ['glasses', 'Glasses', 'school vintage preppy cool', '#141417', '#ffffff', 'head=w_acc1', 'solid', 'gloss'],
    ['shades', 'Sunglasses', 'cool summer beach street glam', '#141417', '#c4c7cf', 'head=w_acc2', 'solid', 'gloss'],
    ['mask', 'Face mask', 'ninja costume', '#141417', '#ffffff', 'head=w_acc3', 'solid', 'matte'],
    ['eyepatch', 'Eye patch', 'pirate adventure costume', '#141417', '#000000', 'head=w_acc11', 'solid', 'leather'],
    ['monocle', 'Monocle', 'steampunk vintage formal', '#e8b923', '#000000', 'head=w_acc12', 'solid', 'metal'],
    ['heartglasses', 'Heart glasses', 'cute y2k festival fun', '#ff2bd6', '#ff6ec7', 'head', 'solid', 'gloss'],
    ['starglasses', 'Star glasses', 'fun festival rainbow y2k', '#ffe14d', '#000000', 'head', 'solid', 'gloss'],
    ['visor', 'Cyber visor', 'cyber scifi neon space', '#00e5ff', '#ff2bd6', 'head', 'solid', 'neon'],
    ['masquerade', 'Masquerade mask', 'formal glam spooky royal', '#e8b923', '#7b2cff', 'head', 'sequins', 'glitter'],
    ['catglasses', 'Cat-eye glasses', 'vintage glam', '#e11d48', '#ffffff', 'head', 'solid', 'gloss'],
    ['goggles', 'Brass goggles', 'steampunk adventure scifi', '#b87333', '#2ec4d6', 'head', 'solid', 'metal'],
  ]);
  add('neck', [
    ['pearls', 'Pearl necklace', 'formal glam royal vintage', '#f5f0e6', '#000000', 'chest', 'solid', 'gloss'],
    ['goldchain', 'Gold chain', 'street cool rock glam', '#e8b923', '#000000', 'chest=w_acc10', 'solid', 'metal'],
    ['scarf', 'Scarf', 'winter cozy vintage cottage', '#e11d48', '#ffffff', 'chest=w_acc4', 'stripes', 'velvet'],
    ['bowtie', 'Bow tie', 'formal preppy vintage fun', '#e11d48', '#000000', 'chest=w_acc8', 'solid', 'satin'],
    ['tie', 'Necktie', 'formal school preppy', '#1b2a6b', '#e11d48', 'chest=w_acc9', 'diag', 'silk'],
    ['choker', 'Choker', 'goth edgy y2k glam', '#141417', '#e11d48', 'chest', 'solid', 'velvet'],
    ['lei', 'Flower lei', 'beach summer fun festival', '#ff6ec7', '#ffe14d', 'chest', 'solid', 'matte'],
    ['medal', 'Gold medal', 'sporty hero fun', '#e8b923', '#2b4cdb', 'chest', 'solid', 'metal'],
    ['bandana', 'Bandana', 'western adventure street pirate', '#e11d48', '#ffffff', 'chest', 'polka', 'cotton'],
    ['ruff', 'Royal ruff', 'royal vintage costume fantasy', '#ffffff', '#c4c7cf', 'chest', 'solid', 'sheer'],
    ['pendant', 'Gem pendant', 'fantasy glam royal sparkle', '#c4c7cf', '#7b2cff', 'chest', 'solid', 'chrome'],
    ['boa', 'Feather boa', 'glam disco retro fun', '#ff6ec7', '#ffffff', 'chest', 'solid', 'velvet'],
  ]);
  add('ears', [
    ['hoops', 'Hoop earrings', 'street glam boho', '#e8b923', '#000000', 'head=w_acc15', 'solid', 'metal'],
    ['studs', 'Diamond studs', 'formal glam sparkle', '#ffffff', '#c4c7cf', 'head', 'solid', 'chrome'],
    ['drops', 'Drop earrings', 'formal glam royal', '#e8b923', '#e11d48', 'head', 'solid', 'metal'],
    ['stars', 'Star earrings', 'y2k fun festival sparkle', '#ffe14d', '#ffffff', 'head', 'solid', 'metal'],
    ['pearlears', 'Pearl earrings', 'vintage formal soft', '#f5f0e6', '#e8b923', 'head', 'solid', 'gloss'],
    ['feathers', 'Feather earrings', 'boho festival nature', '#14b8a6', '#e8b923', 'head', 'solid', 'matte'],
  ]);
  add('hands', [
    ['operagloves', 'Opera gloves', 'formal glam royal vintage', '#141417', '#ffffff', 'fore', 'solid', 'satin'],
    ['lacegloves', 'Lace gloves', 'goth vintage formal soft', '#ffffff', '#141417', 'fore', 'lace', 'sheer'],
    ['mittens', 'Mittens', 'winter cozy cute', '#e11d48', '#ffffff', 'fore', 'solid', 'velvet'],
    ['bracelets', 'Bangles', 'boho festival glam', '#e8b923', '#e11d48', 'fore', 'solid', 'metal'],
    ['watch', 'Watch', 'formal cool preppy', '#c4c7cf', '#141417', 'fore', 'solid', 'chrome'],
    ['sportgloves', 'Sport gloves', 'sporty hero', '#141417', '#e11d48', 'fore', 'solid', 'leather'],
  ]);
  const HELD = [[1, 'Sword', 'knight fantasy adventure hero pirate'], [2, 'Magic wand', 'fantasy fairy cute sparkle'], [3, 'Shield', 'knight hero adventure fantasy'], [4, 'Balloon', 'cute fun festival'],
    [5, 'Electric guitar', 'rock music festival bold'], [6, 'Ice cream', 'food summer cute fun'], [7, 'Flag', 'sporty fun adventure'], [9, 'Phone', 'y2k trendy street cool'],
    [10, 'Umbrella', 'vintage spring adventure'], [13, 'Lollipop', 'cute food fun pastel']];
  add('bag', HELD.map(([n, name, tags]) => ['held' + n, name, tags, '#9ca3af', '#e11d48', 'grip=w_held' + n, 'solid', 'matte']).concat([
    ['handbag', 'Handbag', 'glam formal trendy', '#e11d48', '#e8b923', 'grip', 'solid', 'leather'],
    ['clutch', 'Clutch', 'formal glam', '#e8b923', '#141417', 'grip', 'sequins', 'glitter'],
    ['tote', 'Tote bag', 'casual cottage trendy', '#f4ead2', '#2f6b3a', 'grip', 'solid', 'cotton'],
    ['bouquet', 'Bouquet', 'formal spring cottage nature soft', '#ff6ec7', '#ffffff', 'grip', 'solid', 'matte'],
    ['fan', 'Folding fan', 'vintage royal formal glam', '#9f1239', '#e8b923', 'grip', 'flowers', 'silk'],
    ['parasol', 'Lace parasol', 'vintage cottage royal soft', '#ffffff', '#e8799a', 'grip', 'lace', 'sheer'],
    ['scepter', 'Scepter', 'royal fantasy glam', '#e8b923', '#7b2cff', 'grip', 'solid', 'metal'],
    ['trident', 'Trident', 'sea fantasy royal', '#e8b923', '#2ec4d6', 'grip', 'solid', 'metal'],
    ['mic', 'Microphone', 'music rock glam festival', '#c4c7cf', '#141417', 'grip', 'solid', 'chrome'],
    ['orb', 'Crystal orb', 'fantasy spooky scifi', '#c8a2ff', '#ffffff', 'grip', 'galaxy', 'sheer'],
    ['staff', 'Wizard staff', 'fantasy spooky adventure', '#7a4a2a', '#00e5ff', 'grip', 'solid', 'matte'],
    ['skateboard', 'Skateboard', 'street sporty cool', '#ff7a00', '#141417', 'grip', 'solid', 'gloss'],
    ['camera', 'Camera', 'trendy vintage adventure festival', '#141417', '#c4c7cf', 'grip', 'solid', 'gloss'],
    ['teacup', 'Teacup', 'cottage vintage royal food soft', '#ffffff', '#e8799a', 'grip', 'flowers', 'gloss'],
    ['spatula', 'Spatula', 'chef food fun', '#c4c7cf', '#141417', 'grip', 'solid', 'metal'],
    ['laserblade', 'Laser blade', 'scifi space cyber hero neon', '#39ff14', '#c4c7cf', 'grip', 'solid', 'neon'],
    ['lantern', 'Lantern', 'spooky halloween vintage adventure', '#e8b923', '#ff7a00', 'grip', 'solid', 'metal'],
    ['surfboard', 'Surfboard', 'beach summer sea sporty', '#2ec4d6', '#ffffff', 'grip', 'bands', 'gloss'],
  ]));

  /* model list of an item: [[seg, modelName, offset|null, pair]] */
  function parseModels(id, spec) {
    return spec.split(' ').filter(Boolean).map(tok => {
      let [segPart, at] = tok.split('@'); let pair = false;
      if (at && at.endsWith(':pair')) { pair = true; at = at.slice(0, -5); }
      const [seg, model] = segPart.split('=');
      return [seg, model || `r_${id}_${seg}`, at ? at.split(',').map(Number) : null, pair];
    });
  }
  const ITEMS = R.map(([id, n, s, t, a, b, m, p, f]) => ({ id, n, s, t: t.split(' '), a, b, p: p || 'solid', f: f || 'matte', m: parseModels(id, m) }));
  const BY_ID = {}; ITEMS.forEach(i => BY_ID[i.id] = i);

  /* hair: people pack styles + new runway styles (T = hair colour) */
  const HAIR = [['p_hair0', 'Short'], ['p_hair3', 'Bob'], ['p_hair2', 'Long'], ['p_hair15', 'Long waves'], ['p_hair8', 'Ponytail'], ['p_hair12', 'Pigtails'], ['p_hair5', 'Bun'],
    ['p_hair6', 'Curly'], ['p_hair10', 'Afro'], ['p_hair11', 'Braids'], ['p_hair9', 'Side part'], ['p_hair1', 'Spiky'], ['p_hair4', 'Mohawk'], ['p_hair13', 'Flat top'], ['p_hair14', 'Messy'],
    ['r_hair_highpony', 'High ponytail'], ['r_hair_spacebuns', 'Space buns'], ['r_hair_mermaid', 'Mermaid waves'], ['r_hair_updo', 'Elegant updo'], ['r_hair_pixie', 'Pixie cut'],
    ['r_hair_bangs', 'Long with bangs'], ['r_hair_crownbraid', 'Crown braid'], ['r_hair_twintails', 'Twin tails'], ['r_hair_curlbob', 'Curly bob'], ['r_hair_slick', 'Slicked back'], ['none', 'Bald']];
  const EYES = [[0, 'Classic'], [2, 'Sleepy'], [3, 'Big'], [5, 'Side glance'], [8, 'Cat'], [9, 'Sly'], [11, 'Sparkly'], [1, 'Happy'], [6, 'Wink'], [7, 'Closed']];
  const MOUTHS = [[0, 'Smile'], [1, 'Grin'], [4, 'Smirk'], [2, 'Neutral'], [3, 'Surprised'], [6, 'Teeth'], [7, 'Pout'], [9, 'Frown'], [5, 'Tongue out'], [10, 'Cat']];
  const BROWS = [[0, 'Soft'], [1, 'Arched'], [2, 'Straight'], [4, 'Bold'], [3, 'None']];
  const MAKEUP = { shadow: 'r_mk_shadow', blush: 'r_mk_blush', lips: 'r_mk_lips', liner: 'r_mk_liner', freckles: 'r_mk_freckles', stars: 'r_mk_stars', heart: 'r_mk_heart' };
  const PATTERNS = [['solid', 'Solid'], ['stripes', 'Stripes'], ['bands', 'Bands'], ['diag', 'Diagonal'], ['polka', 'Polka dots'], ['check', 'Plaid'], ['gingham', 'Gingham'], ['houndstooth', 'Houndstooth'], ['argyle', 'Argyle'],
    ['stars', 'Stars'], ['hearts', 'Hearts'], ['flowers', 'Flowers'], ['sequins', 'Sequins'], ['ombre', 'Ombré'], ['metallic', 'Metallic'], ['leopard', 'Leopard'], ['zebra', 'Zebra'], ['camo', 'Camo'],
    ['denim', 'Denim'], ['zigzag', 'Zigzag'], ['scales', 'Scales'], ['galaxy', 'Galaxy'], ['lace', 'Lace'], ['tiedye', 'Tie-dye']];
  const FINISHES = [['matte', 'Matte'], ['cotton', 'Cotton'], ['satin', 'Satin'], ['silk', 'Silk'], ['gloss', 'Gloss'], ['leather', 'Leather'], ['latex', 'Latex'], ['metal', 'Metal'], ['chrome', 'Chrome'],
    ['glitter', 'Glitter'], ['velvet', 'Velvet'], ['sheer', 'Sheer'], ['neon', 'Neon glow']];
  const COLORS = [
    ['Snow', '#ffffff'], ['Silver', '#c4c7cf'], ['Slate', '#6b7280'], ['Charcoal', '#33363d'], ['Black', '#141417'], ['Cherry', '#e11d48'], ['Crimson', '#9f1239'], ['Coral', '#ff7f6e'], ['Orange', '#ff7a00'],
    ['Tangerine', '#ffa94d'], ['Mustard', '#d9a514'], ['Lemon', '#ffe14d'], ['Butter', '#fff3b0'], ['Lime', '#a3e635'], ['Neon green', '#39ff14'], ['Sage', '#9cb380'], ['Forest', '#2f6b3a'], ['Olive', '#6b7a3a'],
    ['Mint', '#a8f0d0'], ['Teal', '#14b8a6'], ['Turquoise', '#2ec4d6'], ['Cyan', '#00e5ff'], ['Sky', '#8fd3ff'], ['Ice', '#d6f1ff'], ['Royal blue', '#2b4cdb'], ['Navy', '#1b2a6b'], ['Denim', '#3b5b92'],
    ['Lilac', '#c8a2ff'], ['Violet', '#7b2cff'], ['Plum', '#5b1a6b'], ['Hot pink', '#ff2bd6'], ['Bubblegum', '#ff6ec7'], ['Blush', '#ffc8dd'], ['Rose', '#e8799a'], ['Cream', '#f4ead2'], ['Sand', '#e8cf9c'],
    ['Khaki', '#c3b091'], ['Caramel', '#c17f3e'], ['Brown', '#7a4a2a'], ['Espresso', '#3e2618'], ['Gold', '#e8b923'], ['Copper', '#b87333'], ['Rose gold', '#e6a58f'], ['Pearl', '#f5f0e6'], ['Glass', '#bfe9ff']];
  const SKINS = ['#ffe7d6', '#ffe0c7', '#f9d1b0', '#eebd95', '#e0a77a', '#c68654', '#a8683e', '#8a5230', '#6b3c22', '#4d2a17', '#b9e3ff', '#c7f0c1', '#e5d0ff', '#ffd1e8'];
  const HAIRC = ['#1d140f', '#3e2618', '#6b4226', '#a0663a', '#d9a35b', '#f2d27a', '#f7f0dc', '#b8b8c0', '#c0392b', '#ff6ec7', '#7b2cff', '#2b4cdb', '#14b8a6', '#39ff14', '#ff7a00', '#ffffff'];

  const T = (id, n, e, blurb, tags, cols, light) => ({ id, n, e, blurb, tags: tags.split(' '), colors: cols === 'rainbow' ? null : cols.split(' '), rainbow: cols === 'rainbow', light: light || (cols === 'rainbow' ? '#ff3d9a' : cols.split(' ')[0]) });
  const THEMES = [
    T('y2k', 'Y2K Pop', '💿', 'Glitter, butterflies and baby-tees straight out of the year 2000.', 'y2k sparkle trendy cute pastel', '#ff6ec7 #8fd3ff #c4c7cf #c8a2ff #a3e635'),
    T('royal', 'Fantasy Royalty', '👑', 'Rule the kingdom — crowns, capes and gowns fit for a throne.', 'royal fantasy formal glam', '#e8b923 #5b1a6b #9f1239 #ffffff #7b2cff'),
    T('street', 'Streetwear', '🛹', 'Hoodies, sneakers and attitude. Make the sidewalk your runway.', 'street sporty casual cool', '#141417 #ffffff #e11d48 #6b7a3a #ff7a00', '#ff7a00'),
    T('goth', 'Goth Night', '🦇', 'Dark, dramatic and a little bit spooky.', 'goth dark spooky edgy', '#141417 #9f1239 #3d1a5b #c4c7cf', '#9f1239'),
    T('beach', 'Beach Day', '🏖️', 'Sun, sand and something cute to wear to the waves.', 'beach summer casual cute sea', '#2ec4d6 #ff7f6e #ffe14d #ffffff #e8cf9c'),
    T('space', 'Space Explorer', '🚀', 'Suit up for a mission to the stars.', 'space scifi adventure cool', '#c4c7cf #1b2a6b #ffffff #00e5ff #ff7a00', '#00e5ff'),
    T('cottage', 'Cottagecore', '🌼', 'Picnics, wildflowers and freshly baked bread.', 'cottage nature cute vintage soft spring', '#f4ead2 #9cb380 #ffc8dd #7a4a2a #fff3b0', '#ffe14d'),
    T('sport', 'Sports Star', '🏆', 'Champion energy. Jerseys, sneakers and medals.', 'sporty street casual hero', '#e11d48 #2b4cdb #ffffff #ffe14d'),
    T('rock', 'Rockstar', '🎸', 'Leather, chains and a sold-out stadium tour.', 'rock edgy dark cool music', '#141417 #e11d48 #c4c7cf', '#e11d48'),
    T('winter', 'Winter Wonderland', '❄️', 'Cozy layers for a snowy day.', 'winter cozy sparkle', '#ffffff #d6f1ff #c4c7cf #1b2a6b #e11d48', '#8fd3ff'),
    T('cyber', 'Cyberpunk', '🌃', 'Neon city, glowing visors and chrome.', 'cyber scifi edgy neon', '#ff2bd6 #00e5ff #141417 #7b2cff'),
    T('pirate', 'Pirate Captain', '🏴‍☠️', 'Sail the seven seas in style.', 'pirate adventure vintage', '#7a4a2a #141417 #9f1239 #e8b923 #f5f0e6', '#e8b923'),
    T('fairy', 'Fairy Garden', '🧚', 'Wings, petals and a sprinkle of magic.', 'fairy fantasy nature cute sparkle', '#a8f0d0 #c8a2ff #ffc8dd #e8b923'),
    T('gala', 'Red Carpet Gala', '🌹', 'The cameras are flashing. Serve elegance.', 'formal glam sparkle royal', '#141417 #e8b923 #e11d48 #c4c7cf #ffffff', '#e8b923'),
    T('halloween', 'Spooky Halloween', '🎃', 'Trick or treat! Costumes encouraged.', 'spooky halloween costume goth', '#ff7a00 #141417 #7b2cff #a3e635'),
    T('hero', 'Superhero', '🦸', 'Capes on. Save the city in style.', 'hero costume sporty bold', '#e11d48 #2b4cdb #ffe14d #141417'),
    T('pastel', 'Pastel Dream', '🍬', 'Soft, sweet and dreamy colours only.', 'pastel cute soft', '#ffc8dd #bde0fe #a8f0d0 #c8a2ff #fff3b0'),
    T('black', 'All Black', '🖤', 'Head to toe in black. Silhouette is everything.', 'edgy dark formal cool goth', '#141417 #33363d', '#ffffff'),
    T('rainbow', 'Rainbow Explosion', '🌈', 'Every colour, all at once. The louder the better.', 'rainbow bold fun festival', 'rainbow'),
    T('70s', 'Retro 70s', '🕺', 'Flares, platforms and a disco ball.', 'retro disco vintage boho', '#ff7a00 #d9a514 #7a4a2a #14b8a6 #e8b923'),
    T('safari', 'Safari Adventure', '🦁', 'Into the wild — practical and stylish.', 'adventure nature casual', '#c3b091 #6b7a3a #7a4a2a #f4ead2', '#ffa94d'),
    T('sea', 'Under the Sea', '🐚', 'Mermaids, pearls and ocean shimmer.', 'sea fantasy beach glam', '#2ec4d6 #14b8a6 #ff7f6e #f5f0e6 #c8a2ff'),
    T('west', 'Wild West', '🤠', 'Saddle up, partner.', 'western vintage adventure', '#7a4a2a #c3b091 #9f1239 #3b5b92', '#ffa94d'),
    T('school', 'School Days', '🎒', 'Back to class in your best uniform.', 'school preppy casual', '#1b2a6b #ffffff #9f1239 #6b7280', '#ffffff'),
    T('pjs', 'Pajama Party', '🛌', 'Sleepover time. Comfy and cute.', 'sleep cozy cute pastel', '#bde0fe #ffc8dd #ffffff #c8a2ff'),
    T('ninja', 'Ninja Shadow', '🥷', 'Silent, swift and very cool.', 'ninja dark sporty costume', '#141417 #33363d #e11d48', '#e11d48'),
    T('spring', 'Spring Bloom', '🌷', 'Everything is blooming.', 'spring nature cute pastel cottage', '#ffc8dd #9cb380 #fff3b0 #ffffff #e8799a'),
    T('steam', 'Steampunk', '⚙️', 'Brass, gears and Victorian adventure.', 'steampunk vintage adventure', '#7a4a2a #b87333 #e8b923 #141417', '#e8b923'),
    T('knight', 'Knights & Dragons', '🐉', 'Defend the castle!', 'knight fantasy adventure hero', '#c4c7cf #9f1239 #e8b923 #2f6b3a', '#e8b923'),
    T('chef', "Chef's Kitchen", '👩‍🍳', 'Five-star fashion, five-star food.', 'chef food casual', '#ffffff #e11d48 #141417', '#ffe14d'),
    T('fest', 'Music Festival', '🎪', 'Main stage, flower crowns and sunshine.', 'festival boho fun sparkle music', '#d9a514 #ff7f6e #2ec4d6 #ffffff'),
    T('ice', 'Ice Queen', '🧊', 'Frozen elegance that sparkles.', 'winter royal fantasy sparkle', '#d6f1ff #ffffff #c4c7cf #c8a2ff #8fd3ff', '#8fd3ff'),
    T('arcade', 'Neon Arcade', '🕹️', 'Insert coin. Glow like a high score.', 'neon retro fun cyber', '#39ff14 #ff2bd6 #00e5ff #ffe14d'),
    T('blue', 'Monochrome Blue', '💙', 'Only blues. Any shade you like.', 'cool', '#2b4cdb #1b2a6b #8fd3ff #3b5b92 #d6f1ff'),
    T('candy', 'Candy Land', '🍭', 'Sugar-sweet and bursting with fun.', 'cute food pastel fun', '#ff6ec7 #ffc8dd #a8f0d0 #ffe14d #ffffff'),
    T('vintage', 'Vintage Glam', '🎞️', 'Old Hollywood with pearls and fans.', 'vintage glam formal', '#9f1239 #f5f0e6 #141417 #e8b923', '#e8b923'),
    T('wedding', 'Fairytale Wedding', '💍', 'Something old, something new, something sparkly.', 'formal royal soft glam', '#ffffff #f5f0e6 #e8b923 #ffc8dd', '#ffffff'),
    T('preppy', 'Preppy Club', '🎾', 'Tennis whites, blazers and loafers.', 'preppy school formal sporty', '#ffffff #1b2a6b #2f6b3a #e11d48', '#ffffff'),
    T('metal', 'Chrome Future', '🤖', 'Liquid metal and mirror shine.', 'scifi cyber space cool', '#c4c7cf #ffffff #141417 #00e5ff', '#c4c7cf'),
    T('boho', 'Boho Sunset', '🌅', 'Fringe, flowers and golden-hour vibes.', 'boho festival vintage nature', '#d9a514 #c17f3e #ff7f6e #f4ead2', '#ffa94d'),
  ];
  const THEME = {}; THEMES.forEach(t => THEME[t.id] = t);

  const POSES = [['hip', 'Hand on hip'], ['strut', 'Strut'], ['wave', 'Wave'], ['peace', 'Peace'], ['power', 'Power pose', { lvl: 2 }], ['twirl', 'Twirl', { lvl: 2 }], ['lean', 'Lean', { lvl: 3 }],
    ['shy', 'Cute & shy', { lvl: 3 }], ['flex', 'Flex', { lvl: 4 }], ['bow', 'Curtsy', { lvl: 5 }], ['kiss', 'Blow a kiss', { lvl: 5 }], ['shades', 'Look over shoulder', { lvl: 6 }], ['jump', 'Jump for joy', { wins: 3 }], ['vogue', 'Vogue hands', { wins: 5 }]];
  const WALKS = [['classic', 'Classic catwalk'], ['sassy', 'Sassy hips'], ['power', 'Power stride', { lvl: 2 }], ['bounce', 'Cute bounce', { lvl: 3 }], ['glide', 'Royal glide', { lvl: 4 }], ['robot', 'Robot', { lvl: 6 }], ['skip', 'Skip', { wins: 2 }]];
  const DUO_POSES = [['highfive', 'High five'], ['backtoback', 'Back to back'], ['hearthands', 'Heart hands'], ['twirlpair', 'Twirl together', { lvl: 2 }], ['mirror', 'Mirror pose', { lvl: 3 }], ['dip', 'Dramatic dip', { lvl: 5 }], ['armlink', 'Arm in arm']];
  const FX = [['none', 'No effect'], ['sparkle', '✨ Sparkles'], ['hearts', '💖 Hearts'], ['stars', '⭐ Stars', { lvl: 2 }], ['petals', '🌸 Petals', { lvl: 2 }], ['bubbles', '🫧 Bubbles', { lvl: 3 }], ['snow', '❄️ Snow', { lvl: 3 }],
    ['confetti', '🎉 Confetti', { lvl: 4 }], ['notes', '🎵 Music notes', { lvl: 4 }], ['aura', '💫 Glow aura', { lvl: 5 }], ['butterflies', '🦋 Butterflies', { lvl: 5 }], ['flames', '🔥 Flames', { lvl: 6 }],
    ['bats', '🦇 Bats', { lvl: 6 }], ['lightning', '⚡ Lightning', { lvl: 7 }], ['rainbow', '🌈 Rainbow trail', { lvl: 8 }], ['spotlight', '🔦 Gold spotlight', { lvl: 9 }], ['crowns', '👑 Crown rain', { wins: 5 }]];

  const HEX = /^#[0-9a-f]{6}$/i, okC = (v, d) => typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d;
  const PAT = new Set(PATTERNS.map(p => p[0])), FIN = new Set(FINISHES.map(f => f[0])), HAIRS = new Set(HAIR.map(h => h[0]));
  const inList = (v, list, d) => list.some(x => x[0] === v) ? v : d;
  const base = () => ({ v: 2, body: { skin: SKINS[2], h: 1, bw: 1, eye: '#5b3a1e', eyes: 0, mouth: 0, brows: 0, lip: '#d77a7a', shadow: null, blush: null, liner: false, mark: null, markColor: '#ff6ec7', nails: '#e11d48' },
    hair: { s: 'p_hair3', a: '#6b4226', b: null }, slots: { top: { i: 'tee' }, bottom: { i: 'jeans' }, shoes: { i: 'sneakers' } } });
  /** everything that comes from the network or storage passes through here before it is drawn */
  function clean(o) {
    const B = base(); if (!o || typeof o !== 'object' || o.v !== 2) return B;
    const b = o.body || {}, h = o.hair || {};
    const r = { v: 2, body: { skin: okC(b.skin, B.body.skin), h: Math.max(.9, Math.min(1.1, +b.h || 1)), bw: Math.max(.85, Math.min(1.2, +b.bw || 1)), eye: okC(b.eye, B.body.eye),
      eyes: inList(b.eyes, EYES, 0), mouth: inList(b.mouth, MOUTHS, 0), brows: inList(b.brows, BROWS, 0), lip: okC(b.lip, B.body.lip), shadow: b.shadow ? okC(b.shadow, null) : null,
      blush: b.blush ? okC(b.blush, null) : null, liner: !!b.liner, mark: ['freckles', 'stars', 'heart'].includes(b.mark) ? b.mark : null, markColor: okC(b.markColor, B.body.markColor), nails: okC(b.nails, B.body.nails) },
      hair: { s: HAIRS.has(h.s) ? h.s : B.hair.s, a: okC(h.a, B.hair.a), b: h.b ? okC(h.b, null) : null }, slots: {} };
    const sl = o.slots && typeof o.slots === 'object' ? o.slots : {};
    for (const s of SLOTS) {
      const w = sl[s.id]; if (!w || typeof w !== 'object') continue; const it = BY_ID[w.i]; if (!it || it.s !== s.id) continue;
      const x = { i: it.id }; if (w.a) x.a = okC(w.a, it.a); if (w.b) x.b = okC(w.b, it.b); if (PAT.has(w.p)) x.p = w.p; if (FIN.has(w.f)) x.f = w.f;
      if (w.ps) x.ps = Math.max(.5, Math.min(2, +w.ps || 1)); if (w.c) x.c = 1; r.slots[s.id] = x;
    }
    return r;
  }

  /* ---------- the style judge ---------- */
  const hex = h => { const n = parseInt(String(h).slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const dist = (x, y) => { const a = hex(x), b = hex(y); return Math.sqrt((a[0] - b[0]) ** 2 * .3 + (a[1] - b[1]) ** 2 * .59 + (a[2] - b[2]) ** 2 * .11); };
  const hue = h => { const [r, g, b] = hex(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .12) return -1; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  const worn = o => SLOTS.map(s => o && o.slots && o.slots[s.id]).filter(w => w && BY_ID[w.i]);
  const colsOf = o => { const c = []; for (const w of worn(o)) { const it = BY_ID[w.i]; if (['eyes', 'ears'].includes(it.s)) continue; c.push(w.a || it.a); const p = w.p || it.p; if (p !== 'solid') c.push(w.b || it.b); } return c; };
  const tagsOf = o => worn(o).flatMap(w => BY_ID[w.i].t);
  /** 0..1: how well a look matches a theme (tags of the pieces, colour story, readability, a complete outfit) */
  function fit(o, th) {
    if (typeof th === 'string') th = THEME[th]; if (!th || !o) return 0;
    const W = worn(o); if (!W.length) return 0;
    let tag = 0; for (const w of W) tag += Math.min(2, BY_ID[w.i].t.filter(t => th.tags.includes(t)).length);
    const tagScore = Math.min(1, tag / Math.max(6, W.length * 1.6));
    const cols = colsOf(o); let colScore = .5;
    if (cols.length) {
      if (th.rainbow) colScore = Math.min(1, new Set(cols.map(hue).filter(h => h >= 0).map(h => Math.floor(h / 45))).size / 6);
      else colScore = cols.reduce((s, c) => s + Math.max(0, 1 - Math.min(...th.colors.map(t => dist(c, t))) / 120), 0) / cols.length;
    }
    const pats = new Set(W.map(w => w.p || BY_ID[w.i].p).filter(x => x !== 'solid')).size;
    const covered = (o.slots.dress || (o.slots.top && o.slots.bottom)) ? 1 : (o.slots.top || o.slots.bottom) ? .5 : 0;
    const clarity = Math.max(0, 1 - Math.max(0, pats - 2) * .25) * (W.length >= 4 ? 1 : W.length / 4);
    return Math.max(0, Math.min(1, tagScore * .5 + colScore * .3 + clarity * .1 + covered * .1));
  }
  /** 0..1: how well two partners' looks go together (shared colours and shared style tags) — duo bonus */
  function duoFit(a, b, th) {
    const ca = colsOf(a), cb = colsOf(b); if (!ca.length || !cb.length) return 0;
    const col = (ca.reduce((s, x) => s + Math.max(0, 1 - Math.min(...cb.map(y => dist(x, y))) / 100), 0) / ca.length + cb.reduce((s, x) => s + Math.max(0, 1 - Math.min(...ca.map(y => dist(x, y))) / 100), 0) / cb.length) / 2;
    const ta = new Set(tagsOf(a)), tb = new Set(tagsOf(b)), inter = [...ta].filter(t => tb.has(t)).length, uni = new Set([...ta, ...tb]).size || 1;
    const both = th ? (fit(a, th) + fit(b, th)) / 2 : .5;
    return Math.max(0, Math.min(1, col * .45 + (inter / uni) * .35 + both * .2));
  }
  /** a CPU-styled look; skill 0..1 = how hard it tries to match the theme */
  function randomOutfit(th, skill = .6, rng = Math.random) {
    if (typeof th === 'string') th = THEME[th];
    const pick = a => a[Math.floor(rng() * a.length)];
    const o = base(); o.slots = {};
    o.body = Object.assign(o.body, { skin: pick(SKINS.slice(0, 10)), h: +(0.94 + rng() * .1).toFixed(2), bw: +(0.9 + rng() * .2).toFixed(2), eyes: pick(EYES.slice(0, 7))[0], mouth: pick(MOUTHS.slice(0, 7))[0], brows: pick(BROWS)[0],
      lip: pick(['#d77a7a', '#c0392b', '#e8799a', '#9f1239', '#b86b4b', '#ff6ec7']), shadow: rng() < .4 ? pick(COLORS)[1] : null, blush: rng() < .4 ? '#ff8fab' : null, liner: rng() < .3 });
    o.hair = { s: pick(HAIR.slice(0, -1))[0], a: rng() < .8 ? pick(HAIRC.slice(0, 8)) : pick(HAIRC), b: rng() < .15 ? pick(HAIRC) : null };
    const choose = slot => {
      const pool = ITEMS.filter(i => i.s === slot); if (!pool.length) return null; if (!th) return pick(pool);
      const sc = pool.map(i => ({ i, s: i.t.filter(t => th.tags.includes(t)).length + rng() * (1.6 - skill * 1.4) })).sort((a, b) => b.s - a.s);
      return rng() < skill ? sc[0].i : pick(sc.slice(0, Math.max(3, Math.round(pool.length * (1 - skill))))).i;
    };
    const color = (it, k) => { if (th && th.colors && rng() < skill + .15) return pick(th.colors); if (th && th.rainbow) return pick(COLORS)[1]; return rng() < .5 ? it[k] : pick(COLORS)[1]; };
    const put = slot => { const it = choose(slot); if (!it) return; o.slots[slot] = { i: it.id, a: color(it, 'a'), b: color(it, 'b'), p: rng() < .2 ? pick(PATTERNS)[0] : it.p, f: rng() < .2 ? pick(FINISHES)[0] : it.f }; };
    if (rng() < .3) put('dress'); else { put('top'); put('bottom'); } put('shoes');
    ['outer', 'hat', 'eyes', 'neck', 'ears', 'hands', 'bag', 'back'].forEach(s => { if (rng() < (s === 'back' ? .2 : .4)) put(s); });
    return o;
  }
  /** which model pack holds a model (packs load on demand; see build_runway.py) */
  const SLOT_PACK = { top: 'rwtop', outer: 'rwtop', dress: 'rwdress', back: 'rwdress', bottom: 'rwlower', shoes: 'rwlower', bag: 'rwlower', hat: 'rwacc', eyes: 'rwacc', neck: 'rwacc', ears: 'rwacc', hands: 'rwacc' };
  const MODEL_PACK = {}; ITEMS.forEach(i => i.m.forEach(([, n]) => { if (n.startsWith('r_')) MODEL_PACK[n] = SLOT_PACK[i.s]; }));
  const PACKS = ['runway', 'rwtop', 'rwdress', 'rwlower', 'rwacc'];
  function packOf(n) {
    n = String(n || '').replace(/~$/, '');
    if (/^r_(body|mk|hair|stage)_/.test(n)) return 'runway';
    if (MODEL_PACK[n]) return MODEL_PACK[n];
    if (n.startsWith('w_hat')) return 'hats';
    if (n.startsWith('w_')) return 'wear';
    if (n.startsWith('p_')) return 'people';
    return null;
  }
  /** models an item needs (for preloading packs) */
  const models = it => (typeof it === 'string' ? BY_ID[it] : it).m.map(x => x[1]);

  window.RWC = { SEGS, SLOTS, ITEMS, BY_ID, HAIR, EYES, MOUTHS, BROWS, MAKEUP, PATTERNS, FINISHES, COLORS, SKINS, HAIRC, THEMES, THEME, POSES, WALKS, DUO_POSES, FX, base, clean, fit, duoFit, randomOutfit, models, worn, packOf, PACKS, MODEL_PACK };
})();

# Runway Rush 3D — shared contract (read this first)

Three parts are built in parallel. They meet ONLY through the names and frames below and the data in `catalog3d.js`.
Do not rename anything here without updating this file and telling the others.

```
models/src/props_runway.py  →  sj-gamekit/models/runway.glb + runway.js   (Blender, pack "runway")      — the modeller
sj-runway/rw3d.js           →  window.RW3D: renderer, rigged fashion figure, stage, cameras, effects   — the renderer
sj-runway/game.js + index.html → rounds, solo/duo/online, dressing room UI, results                    — the game
sj-runway/catalog3d.js      →  window.RWC: items, slots, themes, judge (data contract, owned by the lead)
```

Load order in index.html:
`../sj-gamekit/kit.js, ../sj-gamekit/gl3d.js, ../sj-gamekit/models3d.js, ../sj-gamekit/models/people.js, ../sj-gamekit/models/hats.js, ../sj-gamekit/models/wear.js, ../sj-gamekit/models/runway.js, catalog3d.js, rw3d.js, game.js`
(gl3d.js is only needed for GL3D.M matrix helpers and GL3D.hex; rw3d.js has its OWN WebGL renderer.)

## 1. Skeleton (same joints as people3d.js / props_people.py)

Metres. Blender: Z up, the figure looks towards +Y. Exported/games: Y up, looks towards -Z (export.py converts).
```
HIP = 0.80 (hip joint height), legs at x = ±0.109*bw      KNEE = 0.385 below the hip
SHOULDER = 1.35, arms at x = ±0.268*bw                    ELBOW = 0.29 below the shoulder, FORE (elbow→hand) = 0.352
NECK = 1.45, HEAD = 1.72 (centre of the head)
```
`bw` = body build (0.85 … 1.2): chest/hips are scaled S(bw, 1, 1+(bw-1)*0.55), limbs S(1+(bw-1)*0.75, 1, same).
Height `h` (0.9 … 1.1) scales the whole figure about the floor.

## 2. Segment frames — every model is modelled in ONE of these frames

| seg     | origin (Blender coords)                       | what is drawn with it | moves with |
|---------|-----------------------------------------------|-----------------------|-----------|
| `chest` | on the floor, figure standing (like p_shirt*) | tops, bodices, jackets, necklaces, backpacks | torso |
| `hips`  | on the floor (like p_hips)                    | waistbands, belts, trouser tops | pelvis |
| `skirt` | on the floor (like p_skirt7), hangs from z≈0.92 | skirts, dress skirts, coat tails, trains | pelvis + sway: the renderer rotates it about (0, 0.80, 0) |
| `thigh` | hip joint of the RIGHT leg at the origin, knee at z = -0.385 (like p_leg) | trouser legs, thigh boots, stockings | thigh |
| `shin`  | knee at the origin (like p_shin); the sole of the foot at z = -0.415 | trouser lower legs, shoes, boots, socks | shin |
| `arm`   | RIGHT shoulder joint at the origin, elbow at z = -0.29 (like p_arm1) | sleeves | upper arm |
| `fore`  | elbow at the origin, wrist ≈ -0.30, hand to -0.352 (like p_fore1) | cuffs, long sleeves, gloves, bracelets | forearm |
| `head`  | centre of the head (like p_head, p_hair*, w_hat*) | hair, hats, glasses, earrings, makeup | head |
| `grip`  | the grip of the RIGHT hand, exactly like w_held* in props_wear.py | props, bags, wands | right hand |
| `back`  | same as `chest` (floor origin) but swings: the renderer rotates it about (0, 1.42, 0.12) (cape/wing attach point) | capes, wings, trains from the shoulders | torso + sway |

LEFT limbs: the renderer draws the mirrored model `name~` (models3d.js makes it). So model only the RIGHT side (+X in Blender).
Garments must sit 3–12 mm OUTSIDE the base body (section 3) so they never poke through, including at the knee/elbow bend
(the renderer bends the knee up to ~1.4 rad and the elbow up to ~2.4 rad: keep geometry near the joints round).

## 3. Model names in pack `runway`

Base body (T = skin colour), slimmer, smoother "runway" proportions, joints as section 1:
`r_body_chest` (torso + neck, floor origin), `r_body_hips`, `r_body_thigh`, `r_body_shin` (with a bare foot, sole at -0.415),
`r_body_arm`, `r_body_fore` (with an open, relaxed hand). The head is the people pack's `p_head` (+ p_eye*, p_mouth*, p_brow*, p_hair*).

Makeup (head frame, thin decals 1–2 mm over p_head, T = colour): `r_mk_shadow` (eyelids), `r_mk_blush` (cheeks), `r_mk_lips` (over the mouth area, for p_mouth0/2/4), `r_mk_liner` (wing liner, S black), `r_mk_freckles`, `r_mk_stars` (face gems), `r_mk_heart`.

Garment models are named `r_<item id>_<seg>` (item ids are in catalog3d.js, field `m`). Materials:
`T_` = the item's main colour (the game puts patterns ONLY on T), `U_` = accent colour, `S` = fixed colours (buttons, metal, gems), `G_` glow.
Use surfaces: cloth for fabric ('T~cloth'), 'S#hex' polished for satin/leather, 'M#hex' metal, 'W#hex' glass. Each item's list in catalog3d.js says which models exist.

Reused models from other packs (do NOT rebuild): hats `w_hat1…44` (head frame), `w_acc1…15` (see catalog3d), `w_held1…14` (grip), hair `p_hair0…15` (no 7).

Triangle budget per model: limb pieces ≤ 900, chest/skirt ≤ 2400, head items ≤ 1800, props ≤ 2200, stage props ≤ 4000.
The whole pack should stay under ~6 MB of runway.js.

Stage props (floor origin, ground=True), used by the renderer: `r_stage_runway` (catwalk 2.4 m wide × 14 m long, raised 0.6 m, glossy, LED edge strips as G_), `r_stage_arch` (entrance arch / backdrop frame 6 m wide, 5 m tall, with G_ light panels), `r_stage_truss` (lighting truss segment 4 m), `r_stage_spot` (stage spotlight can, aims down -Z when rotated), `r_stage_chair` (audience chair), `r_stage_podium1` / `r_stage_podium2` / `r_stage_podium3` (winner blocks with the number), `r_stage_camera` (press camera on a tripod), `r_stage_speaker`, `r_stage_plant` (decor), `r_stage_mirror` (dressing room mirror with bulbs as G_), `r_stage_rack` (clothes rail), `r_stage_floor` (round platform 3 m for the dressing room turntable).

## 4. Outfit format v2 (what the game stores, sends and passes to RW3D)

```js
{ v: 2,
  body: { skin:'#f1c4a0', h:1, bw:1, eye:'#5b3a1e', eyes:0 /*p_eye n*/, mouth:0 /*p_mouth n*/, brows:0 /*p_brow n*/,
          lip:'#d77a7a', shadow:null|'#hex', blush:null|'#hex', liner:false, mark:null|'freckles'|'stars'|'heart', markColor:'#hex', nails:'#hex' },
  hair: { s:'p_hair3' | 'r_hair_…', a:'#hex', b:null|'#hex' /* tips (ombré) */ },
  slots: { top|dress|bottom|shoes|outer|back|hat|face|neck|ears|hands|bag: { i:'item id', a:'#hex', b:'#hex', p:'pattern id', ps:1 /*pattern scale 0.5–2*/, f:'finish id' } } }
```
Patterns (procedural, in the renderer's fragment shader, on T vertices, in the figure's REST-pose coordinates so they run across seams):
`solid stripes bands diag polka check gingham stars hearts flowers sequins ombre metallic leopard zebra camo denim zigzag scales galaxy houndstooth argyle lace tiedye`.
Finishes: `matte cotton satin silk gloss leather latex metal chrome glitter velvet sheer neon`.

## 5. RW3D API (rw3d.js) — what the game calls

```js
const V = RW3D.create(canvas, { low:false })   // one WebGL context per canvas; low = phone/low-end mode
V.scene(name)            // 'dress' (turntable platform, mirror, rack, soft studio light) | 'runway' (catwalk, audience, spots) | 'podium' | 'home' (showcase)
V.setTheme(themeId)      // stage colours / backdrop text / light colour from RWC.THEMES
V.figures([ { id, outfit, x:0, z:0, yaw:0, pose:'hip', walk:'classic', anim:'idle'|'walk'|'pose'|'duo', duo:{partner:id, pose:'highfive'}, fx:'sparkle', name:'Aria', highlight:false } ])
V.walk({ ids:[id] | [idA, idB], dur:9000, pose, duoPose, walkStyle, fx, start:performance.now() })   // runway show for one model or a duo pair side by side
V.camera(mode, opt)      // 'orbit' (dressing room, drag to rotate, pinch/wheel zoom, focus:'full'|'face'|'feet'|'hands') | 'runway' (auto cinematic) | 'podium' | 'free'
V.focusSlot(slotId)      // dressing room camera zooms to the slot being edited
V.flash()                // camera flash
V.react(emoji, fromName) // floating 3D-ish reaction sprite above the audience
V.thumb(itemId, colours) → Promise<dataURL>   // 96×96 icon of one item on an invisible mannequin, cached
V.snapshot(w, h) → dataURL                    // for the lookbook
V.resize(); V.destroy(); V.fps                // fps for the auto low-quality switch
```
RW3D must never throw on unknown item/model names (draw nothing, or a simple box), and must work while packs are still loading.
For headless tests keep the draw path compatible with ~/.sjtest/glcapture.js: drawArrays with 9-float vertices (pos, normal, colour) and uniforms named `uM`, `uVP`, `uCam`.

## 6. Duo mode (game)

Teams of two style a coordinated look for the theme, see each other's outfit live, walk the runway together with a duo pose, and are rated as a team.
Judge bonus: colour/tag harmony between partners (RWC.duoFit). Solo duo = you + a CPU partner whose look you can also edit. Online = host pairs players (lobby order, odd one gets a CPU partner).

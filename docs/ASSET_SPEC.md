# HOLLOWBOUND asset specification

Everything the game loads is built from scripts in `tools/assets/**` so it can be regenerated and audited.

## Art direction

Premium stylised fantasy, painterly rather than photoreal or cartoon. Believable anatomy, strong readable silhouettes,
layered leather/metal/cloth. World palette: warm amber lantern light against teal, blue-green and slate shadow.
Costumes are dark and desaturated so they catch amber rims; magic and crystal are teal/green, used sparingly.
Reference paintings supplied by the client guide mood only. They are never copied into the repository or traced.

## Conventions

- glTF binary (`.glb`), metres, **Y up, model faces +Z**, origin on the ground between the feet (props: base centre).
- Characters rest in a relaxed A-pose (arms ~40 degrees below horizontal), identical bone directions between humans.
- Textures: WebP, power of two, max 2048 for characters / 1024 for tiling sets. Base colour sRGB; normal OpenGL (+Y).
- ORM packing: R = ambient occlusion, G = roughness, B = metalness.
- Budgets (LOD0): hero 35-50k tris, NPC 15-25k, companion 12-20k (fur shells multiply this), enemy 5-14k, Warden 50-65k,
  large prop <= 4k, small prop <= 1k. File budget: hero <= 5 MB, companion <= 3 MB, enemy <= 2 MB, all props <= 12 MB.
- No bones named with dots. Left/right suffix `_l` / `_r`, from the character's point of view (left = +X when facing +Z).
- Blender: `pip install bpy==5.3.1`; Cycles CPU baking is fine (use <= 2 threads per job, low samples + denoise).

### Human skeleton (shared by all heroes and NPCs)

`root > hips > spine1 > spine2 > chest > neck > head > (jaw, eye_l, eye_r)`;
`chest > clavicle_x > upperarm_x > forearm_x > hand_x > (thumb1_x > thumb2_x, index1_x > index2_x, grip1_x > grip2_x)`
(`grip` drives middle+ring+little); `hips > thigh_x > calf_x > foot_x > toe_x`.
Cloth chains, present only when worn: `cloak_c1..c4, cloak_l1..l4, cloak_r1..r4` (parent `chest`), `coat_f_l1..2, coat_f_r1..2,
coat_b_l1..2, coat_b_r1..2` (parent `hips`), `hair1..3`. Simulated at runtime with springs that keep clear of the body
(`src/render/anim/cloth_body.ts`).
The body and head meshes carry `_LAYER`, one byte per vertex: how many layers of clothing cover this point, 60 to a layer, written by
`tools/assets/heroes/tuck.py`. `src/render/layers.ts` draws covered points a little further away, so that a shirt never comes through the
coat over it. Faces stay 0.
Sockets (bones with no weights): `sock_hand_r, sock_hand_l` (grip: weapon handle along local +Y, palm centre),
`sock_back` (between shoulder blades), `sock_hip_l, sock_hip_r, sock_lantern` (belt, left hip).

### Quadruped skeleton (fen, onyx, bristle)

`root > hips > spine1 > spine2 > chest > neck1 > neck2 > head > (jaw, ear_l, ear_r, eye_l, eye_r)`; `hips > tail1..tail6`;
front: `chest > scapula_x > humerus_x > radius_x > carpus_x > paw_f_x`; hind: `hips > femur_x > tibia_x > tarsus_x > paw_h_x`.
Fur length 0..1 per vertex in custom attribute `_FUR` (arrives as `_fur` in three.js).

### Files

| File | Content |
|---|---|
| `public/assets/chars/{kael,nyra,bram,elara}.glb` | Playable heroes, unique baked PBR set |
| `public/assets/chars/{elder,smith,merchant,miner}.glb` | Townsfolk. `miner` is the injured survivor, also used for quarters crew |
| `public/assets/chars/gear.glb` | Named nodes, handle/grip at origin along +Y: `kael_sword kael_bow kael_arrow nyra_blade nyra_knife bram_hammer bram_shield elara_staff lantern lantern_compact` plus upgraded `*_t2` weapon variants |
| `public/assets/chars/{fen,onyx,bristle,rune}.glb` | Companions |
| `public/assets/chars/{skitterer,stalker,crawler,goblin,orc,warden}.glb` | Enemies. The goblin carries its bow, string, quiver and a nocked arrow as bones, the orc its battle axe. The same goblin model is the raider: shield, cleaver, cap and shoulder piece are bones too (`shield blade cap pauld`), and the animator hides whichever kit is not worn. Coats, stripes, scars and wounds are painted on at runtime by `src/render/hide.ts`, three coats for each kind (two for the orc) |
| `public/assets/chars/{thornshot,pothelm,warbraid,skullmother,champion,longbow}.glb` | The women of the goblins and orcs: five with names, and the longbow archers. They are human models on the human skeleton (`src/render/anim/human_style.ts` gives each her own stance and gait), with simulated braids, hair and cloth |
| `public/assets/chars/wargear.glb` | Their weapons: `thorn_bow thorn_arrow pot_cleaver pot_lid war_bow war_arrow war_knife skull_maul pit_axe pit_great` |
| `public/assets/chars/spoils_{kael,nyra,bram,elara}.glb` | The weapons that orcs have plundered, four for each hero: `<weapon>_<kind>` with the kinds `ember red storm pit` (`kael_sword_red`, `nyra_blade_ember`, `bram_hammer_storm`, `elara_staff_pit`). Grip at the origin, blade or head along +Y, cutting edge +Z, flat side +X, one material each. Only the file of the hero being played is loaded |
| `public/assets/anim/human.glb` or `.json` | Human clip library |
| `public/assets/props/*.glb` | Prop kits; every prop is a named top-level node |
| `public/assets/tex/{name}_{albedo,nrm,orm}.webp` | Tiling material sets |

### Falling water

`npx tsx tools/world/bakeWater.ts`, run after props have moved, finds what stands in running water and where water can drip, and writes `src/world/waterSpots.ts`. The great wheel's numbers are
in `src/world/mill.ts`.

Waterfalls are listed in `src/world/layout.ts`. `npx tsx tools/world/bakeFalls.ts` lets the water run down the finished rock, strand by strand, and writes where it clings, leaves the
edge, strikes a ledge and lands to `public/assets/world/falls.hbz`. The rock is worn where the water runs, so this comes first of all world bakes:
`bakeFalls`, `calm` (after something that hangs on a wall, or a timber frame, has moved), `bakeMesh`, `ledges` (trees on the mountain, after its shape in `src/world/cliff.ts` has changed), `dress` (loose rock, dripstone and crystal of the first two levels, after `src/world/hewn.ts` or `src/world/built.ts` has changed), `bakePlace`, `bakeNav human` and `small`, `bakeLight`, `bakeMap`, `bakeWater` (where drips fall). The columns of the third level are described once, in `src/world/basalt.ts`, for the rock and for its surface alike: the joints that are drawn lie where the rock is cut. Its halls, with their windows, niches, domes and breaches, are
in `src/world/built.ts`, and the surface takes their measures from there. `src/render/world/water.ts` draws sheets, foam, spray, mist and wet rock from it, and
`src/app/soundscape.ts` takes the places the sound comes from.

### Prop kits: material library

Props do not embed textures. Each primitive uses a material **named** from the shared library, UVs in metres (1 UV = 1 m,
grain along +V), and `COLOR_0` = tint x baked AO x edge wear (linear, white = untinted). Runtime binds the tiling sets by name.
Library: `wood_aged wood_planks iron_worn canvas roof_shingle plaster straw rope leaf bark` (kit A), `rock masonry stone_carved
moss crystal shroom_cap shroom_stem glow bronze water_plain` (kit B), ground/wall sets for terrain: `rock_cave rock_cliff gravel dirt_path
grass cobble masonry paving`. `glow` is unlit emissive tinted by `COLOR_0`; `crystal` and `shroom_cap` are lit + emissive by `COLOR_0`.
`foliage` is made at load time: a leaf atlas drawn on a canvas and cut out by alpha. `src/render/world/foliage.ts` builds the firs, bushes,
ferns and tufts from it and puts them in place of the kit's low-poly plants; colliders still come from the kit. Vertex alpha on plants is
wind strength, never opacity.
Moving parts are child nodes with their origin on the pivot (e.g. `lever/lever_handle`, `winch/winch_wheel`).

## Animation contract

`src/render/anim/types.ts` defines `ActorView` and `Animator`. The simulation owns position, heading and action timing; animators
only pose bones. Attack `phase`: 0..1 wind-up, 1..2 active, 2..3 recovery, so poses always line up with damage frames even when
timings are tuned. Other timed actions use 0..1; looping actions receive seconds.

Human actions: `light1`..`light6` (two strings of three) `heavy heavy2 dash riposte parry stagger2 shoot cast bash dodge hit stagger downed revive interact lever crank kneel_aid
drink command jump land mantle talk cheer sit work`. Hold states: `guard`, `aim`. `dodge` is a different clip for each adventurer
(`kael_roll nyra_dive bram_ram elara_blink`), always keyed straight ahead: the simulation turns the body into the direction of travel.
`mantle` is blended from three clips for each adventurer (`kael_haul0`..`2` and so on, for ledges of rising height), and `climb` is one pair of rungs on a ladder. Hands and feet are put on the real edge and the
real rungs while the game runs; `tools/assets/anim/moves_climb.py` and `src/sim/haul.ts` hold the same curves for the way of the body and have to be changed together.
`leap_on stab_on vault_off` (Nyra only) take her onto somebody's back, keep her there and bring her off it. The seat follows the chest of whoever carries her (`SEATS` in `src/sim/prowl.ts`), and the stabs land at the times in `WAYS` there.
Quadruped actions: `bite snap shake seize drag grip` (Fen; the last two run on `extra.rideT`, seconds since his teeth met) `claw rake whirl` (Onyx) `toss barrel rush rage` (Bristle; `rage` is his fury, and with `extra.crawl` the same on somebody's back, legs driven by the way he has gone in `extra.crawlN` and `extra.crawlD`) `pounce slam howl dig sniff interact dodge hop hit downed revive
shakeoff sit rest brace nuzzle climb land`, and `plunge` (Onyx: down from a height, forepaws first).
Bristle's way over an orc, the crawler and the Warden is a closed loop of spots on their skin in `src/data/crawl.ts`. `tools/check/crawl.ts` measures it on the models; run it again when one of the three changes (a test notices).
Raven actions: `peck talons dive gust caw grab drop interact hit downed revive preen perch takeoff land swoop flurry bow mimic`. `flurry` runs on `extra.rideT`, and its pecks land at the times in `src/sim/bout.ts`, which simulation and animation share.
Enemy actions: `attack1`..`attack7` (as many as the kind has) `special taunt hit stagger death emerge`, and its ways out of trouble: `hop block parry` (skitterer)
`feint special slip parry veil duck` (stalker) `tuck brace` (crawler) `tumble duck flip` (goblin) `tumble parry flip` (raider) `catch sway` (orc). The goblin also has `taunt moon beckon whistle`, and leans past an edge with `extra.peek` (-1 to 1, its left is positive). `swat` is for somebody with a raven in its face, `leap land` for whoever comes down from above. `src/data/enemies.ts` says which is which.
`ActorView.extra` carries what a clip cannot know: `flip` mirrors a one-sided move, `way` is the side it goes to, `jolt` the recoil of a stopped blow
(1 falling to 0), `stance` which of two guards, `nerve build hue` what makes one creature differ from the next. Warden: see `src/render/anim/warden.ts`;
its model carries every plate that can come off on a bone of its own (`brk_*`), the crystals that grow underneath (`grow1..12`) and three chains (`chain_a1..`), which swing at runtime.
Streaks behind weapons (`src/render/fx/ribbon.ts`) are laid through the real path of the blade, axe or claws (`ActorsView.edge`), so a new clip needs no extra data.
Runtime materials are patched through `addPatch` in `src/render/shaderPatch.ts`; never assign `onBeforeCompile` directly.

## Provenance

Every source is recorded in `docs/ASSET_LICENSES.md`. Allowed: original work, CC0, and licences that permit commercial games.

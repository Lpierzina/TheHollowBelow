# HOLLOWBOUND

**Phase 1: Echoes Beneath Stonehaven.** A third-person fantasy adventure for the browser about an adventurer and an animal who can
only get through the dark together. You play both, and change between them whenever you like.

![Kael and Fen outside the mine at Stonehaven](docs/images/title.jpg)

| | |
| --- | --- |
| ![Choosing Bram and Bristle in the expedition hall](docs/images/hall.jpg) | ![Elara and Rune in the Crystal Grotto](docs/images/grotto.jpg) |
| ![Nyra and Onyx at the Deep Chasm](docs/images/chasm.jpg) | ![Kael and Fen in the Ancient Workshop](docs/images/workshop.jpg) |
| ![The First Seal, open onto the Fungal Kingdom](docs/images/seal.jpg) | |

This repository holds one complete chapter: the village of Stonehaven, a connected mine and older places below it, a boss, and the
way home. The browser build is for playtesting. It is not a finished Steam product; see [the roadmap](docs/STEAM_ROADMAP.md).

## Run it

Node 22.12 or later.

```bash
npm ci
npm run dev          # http://localhost:5173
```

```bash
npm run build        # type check and static build in dist/
npm run preview      # serves dist/ at http://localhost:4173
```

`dist/` is self-contained, uses relative paths only and needs no server code.

**Desktop version** (Windows, Linux, Steam Deck): `npm run desktop` starts it in its own window. To test without building anything, download it from
**Actions › Desktop builds** on GitHub. See [docs/DESKTOP.md](docs/DESKTOP.md).

The hosted game on Shadw.cloud is the prebuilt copy in `site/`; `fluid.json` points there and no build runs on the host. After changing
the game, run this and commit `site/`:

```bash
npm run build:site
```

[docs/DEPLOY.md](docs/DEPLOY.md) covers Shadw.cloud and other static hosts.

It needs WebGL 2 and a real graphics card. Chrome, Edge and Firefox on a desktop computer are the targets.

## The four pairs

| Adventurer | Fights with | Companion | Only the companion can |
| --- | --- | --- | --- |
| Kael Thornwood, ranger | Sword and bow | Fen, gray wolf | Follow scents, dig through rubble, slip through low passages, drag off small enemies, hold big ones |
| Nyra Voss, shadowblade | Twin blades, and from the backs of giants | Onyx, black panther | See in the dark, climb, leap across chasms, stalk |
| Bram Stoneheart, guardian | Warhammer and shield | Bristle, stoneback badger | Tunnel through soft earth, break mineral crust, feel tremors, tear into whoever is stunned, turn every enemy's back to Bram |
| Elara Moonveil, arcanist | Elemental magic | Rune, raven | Fly over any gap, carry small things, work delicate switches, peck at somebody's eyes until it has forgotten Elara, scout ahead and count what waits there |

Each pair gets through the mine by its own routes and opens the Warden's core in its own way.

## Controls

| | Keyboard and mouse | Xbox controller |
| --- | --- | --- |
| Move, camera | WASD, mouse | Left stick, right stick |
| Jump / fly up | Space | A |
| Roll / fly down | V or Left Alt | B |
| Interact, dig | E | X |
| **Switch character** | Tab | Y |
| Light, heavy attack | Left button, R | RB, RT |
| Guard and aim; companion senses | Right button (hold) | LT |
| Shoot at the crosshair | Guard + light, hold to draw further | LT + RB |
| Signature move | Guard + heavy | LT + RT |
| Companion: tap to stay or follow, hold to recall | C | LB |
| Companion's call | G | D-pad left |
| Sprint, crouch | Left Shift, X | L3, D-pad right |
| Lock on, heal, lantern | Q, H, F | R3, D-pad up, D-pad down |
| Map, journal, inventory | M, J, I | View for the map; all three from the pause menu |
| Pause | Esc | Menu |
| Performance display | F3 | |

Everyone rolls in their own way. Kael tumbles low and is up again at once. Nyra dives flat and rolls out of the landing. Bram rams with his
shield shoulder, which hurts and staggers whoever is in the way, and rolls on. Elara blinks a few strides ahead, through creatures but never
through walls or over an edge.
Nyra and Elara are the light-footed ones: they can break off a blow to get out of the way, shake off a light knock, and do it often. Let something go through where they have just been, and their breath comes back and the next blow is a sharper one. Their strong attacks bite deeper into whoever has Onyx on its back or Rune at its eyes.

**Learning the moves.** Seven pilgrim stones stand on the way down. Touch one and it calls up an echo: an enemy made of light, which fights slowly, hurts nobody and comes back as often as it is struck down. A card shows what the stone wants to see from your own pair, with the buttons
for it, and who of the two should do it. The stones begin with a strike, a heavy blow and a roll, and end with fighting as two. Each remembers how far you got, heals both of you when it is done, and can be used again. The notes at the foot of the screen come back at the right moment, a few times at
most, until you have done what they speak of. **Journal › Moves** lists everything your pair can do, what you have done already, and which stone teaches the rest.

**Fen and Kael together.** A heavy attack close to a goblin, a skitterer or a stalker, and Fen has it by the neck: he hauls it backwards, away from Kael, shakes it from side to side, lets it fall dazed and hops back unharmed. Steer him with
the stick while he drags. Close to an orc or the Warden the same attack closes his jaws on its weapon arm: for 2.7 seconds it can neither strike nor guard, and Kael's blows count half as much again (the Warden's sealed stone lets a little under half of
them through). Jump lets go sooner. Crouched he is hard to see and hear, and whoever small has not noticed him goes down in one pounce. Play Kael, and Fen does all this by himself.

**Bristle and Bram together.** Bram's heavy blows stun. Whoever reels from one belongs to Bristle: a heavy attack close by, and he goes round a goblin, a skitterer or a stalker in a storm of claws and teeth, nine blows in under two seconds.
An orc, the crystal crawler or the Warden he crawls all over, scratching and biting eleven times on the way, and leaps off with a kick. None of them gets a blow in while he is at it; jump lets go sooner. His growl turns every enemy near round to him,
and its back to Bram, whose blows then hurt more and stun sooner. Bristle slips out from under some blows, feels the light ones hardly at all, is back on his feet eight seconds after going down, and his wounds close by themselves when he is left alone.
Play Bram, and Bristle growls when they crowd him and falls on whoever he stuns without being asked.

**Rune and Elara together.** A heavy attack close by, and Rune is in somebody's face: nine quick pecks from three sides and a rake with both feet to finish. Each of them is small. What counts is that it turns after her, slaps at the air and has no eyes for
Elara, whose blows meanwhile hurt a third more. It works on everybody, the Warden too; jump lets go sooner. Play Elara, and Rune picks the moment herself: whoever is about to strike at her, or has crept up from behind. In between she darts in for a peck and is gone before the paw comes up.

**A clever bird.** Nobody has to tell Rune what to do. She flies ahead from one lookout to the next and waits there. She says how many lie in wait, one caw for each. She fetches what glitters and puts it in Elara's hand, and she warns of whoever strikes from behind. When Elara stands about, she comes onto
her shoulder; when that goes on for long, she flies a little way towards whatever has to be done next, calls and bows. And she repeats, at the worst moment, whatever she has heard down there. Whistle, and she comes straight to the shoulder.

**Onyx hunts.** Crouch and come from behind: a heavy attack on somebody who has not noticed her is one leap, and the end of it; the large crystal crawler takes more than one. She growls at whatever has seen her, never at prey. On an orc or the Warden, a heavy attack from the side or from behind takes her onto its back,
where she tears at it and springs away. Run at a drop and she leaps down, forepaws first, and runs on.

**Nyra and Onyx together.** While an orc or the Warden is after Onyx, Nyra's heavy attack from the side or from behind takes her up on its back too: four stabs, and a somersault out of its reach. Onyx's call draws their eye. Whichever of the two you
are not playing does her part by herself.

**Climbing.** Jump at a ledge and hold towards it: everyone pulls up on the real edge, each in their own way. Walk into a ladder to climb it, pull back to go down, jump to let
go. The rope-bound timbers on some walls are for the animals; no adventurer gets up there, that is what the partner is for.

**Aiming.** The camera looks over the right shoulder. Hold guard and it moves in: a light attack now goes to the crosshair instead of the nearest
creature. Kael draws his bow, Nyra throws a knife, Bram throws his shield and gets it back, Elara looses a bolt. Hold the attack and the ring round the
crosshair fills: a full draw flies faster and hits harder, and a hit on the head counts half as much again. With something at arm's length, guard is a guard and the attack is a
blow, as ever. Settings has a switch for the left shoulder and one for the crosshair.

**Fighting.** Repeated light attacks alternate between two strings of three. A light attack out of a sprint or a roll strikes on the run. A heavy
attack straight after a light one is a wide, quicker blow. Stop something on your guard and attack at once, and the answer hits harder. Every companion
has four attacks of its own and picks between them; when you drive it, light and heavy each bring one of two.

Creatures have several attacks, string some together, sometimes only pretend, and remember what they did last. Many also defend themselves:
they hop aside, duck, block or knock a blade away, though never against a blow from behind or in the middle of their own swing. A heavy attack
breaks through anything that is merely blocked. Some are bold and some are careful, and the same one always stays that way.

Everything can be rebound in Settings, along with sensitivity, dead zone, vibration, text size, volumes and picture quality.
PlayStation controllers show their own symbols.

## Saving

There are four slots. The game saves by itself at waylights (the checkpoint lanterns), after every step of the story, and when you
choose Save in the pause menu. It cannot save while creatures are hunting you or during the Warden fight. Saves are versioned, checked when they are read,
and kept with a backup copy in the browser's storage for that site.

What a save holds: both characters' positions and health, the last waylight, quest steps, doors, bridges, the lift and the
waterworks, opened chests and found pages, items, upgrades, experience, the explored map and your marks on it, rescued people, and
the Warden.

**Goblin archers** shoot from a distance (one long draw, two quick arrows, or three at once), run, hide behind whatever is near and come back for more. The arrowhead flares just before the
string goes: roll, raise a guard or step behind something. Any hit spoils their aim, and one that is chased hard enough runs out of breath.
There are forty-one goblins of all kinds, quicker on their feet than they used to be, most of them in threes and fours, and together they are clever. They squat behind things and put one eye past the edge. One comes out into the open, waves, sings, or turns its back and slaps it, and runs as soon as anybody comes, round the corner to where the others wait. Then there is a whistle,
they are everywhere at once for four seconds, and gone again. Do not run after the one that laughs: go round, or pick off whoever peeks. The ones with the shields wait beside the trap and come with the whistle. When one of them falls in the middle of it, the rest run.

**Goblin raiders** are the ones who come up close: round shield, cleaver, iron cap. What strikes the shield rings and does next to nothing, and whoever goes on hammering on it gets it in the face. Break it with a heavy blow, and they stand there dazed;
or wait until they strike themselves, or let your partner go round behind them.

**Five women to remember.** They look like nobody else down there, and they fight like nobody else.
*Thornshot* is the tall goblin with the red mohawk and the scarf over her face. She shoots, and then she struts, waves and laughs until somebody is annoyed enough to run into the next arrow.
*Pot-Helm* is the short one under the cooking pot. Her shield is the lid, and it rings like one; she butts with the pot, too.
*Warbraid* stands off and sends arrows as long as a spear, slow to draw and hard enough to throw you back. Come close and she takes two knives, and swings the iron ball in her braid all the way round her: duck out, or stay out.
*Skullmother* is the fastest of the orcs. She runs rings round you with a two-handed maul and leaps in from where you are not looking.
The *Pit Champion* is the shortest and the strongest. She throws her hand axes and goes to fetch them again. Keep her away from them and she takes the great axe from her back. She waits in the workshop, on the way to the relic, and she does not share a fight: she cheers the others on until they are down, and then it is her turn. Strike her sooner and she comes sooner.

*Longbow* orcs stand as far off as they can see and shoot, two in a row if you hold still. They look for a clear line past their own people, give way when somebody runs at them, and draw a knife only when there is nowhere left to go. Get round a corner, or get to them while somebody else has their eye.

**Orcs hunt in pairs.** One stands in front of you and the other walks round behind, and the second axe comes right after the first. Stagger one and the other one hurries to help it; hurt the one in front and they change places; bring one down and the other loses its temper. Keep both of them on the same side of you, and use the moment between: they wait for each other, they do not all strike at once.

**Plundered weapons.** Of every pair of orcs, wherever they come from, one carries something on its back that was never made for it, and it glows, so you see it from afar. Bring that orc down and the weapon flies loose and stands in the floor in a shaft of light, with a mark on the screen that says what it is and how far off. Walk over it to take it. What you have missed, or left behind, some other orc carries later on. Find one you already have and it makes yours keener, up to three times.
It always suits whoever you play: a sword for Kael, twin blades for Nyra, a hammer for Bram, a staff for Elara. Sixteen weapons in all, four for each, and every one of them strikes harder than your own and can do something of its own:

| Glow | Who has it | What it does |
| --- | --- | --- |
| Orange, black iron | the vault guard in the chasm, or the next orc | heavy strikes set enemies on fire |
| Red, horn and bone | Skullmother, or the next orc | gives you back a little health with every blow |
| Blue, jagged steel | Warbraid, or the next orc | every fourth blow sends lightning on to the next enemies |
| Gold | the Pit Champion | the heaviest: breaks guards and shells sooner, and staggers |

You keep them all. Choose the one to fight with in the inventory, under Gear; your own weapon stays there too. What Hesta does at the forge counts for every one of them.

**Ambushes.** The first ones in a big room are not all there are. When most of them are down, something scratches in the roof or a whistle goes, and a second wave drops from above or comes out of the dark: two seconds to turn round. In the chasm a third follows it,
and the workshop has one more in store when the old machine runs again, with an orc. Whoever beats an ambush finds a healing draught. It comes only once, and it gives somebody who is badly hurt a few seconds to drink something first.

**Nobody fights the same way twice.** Every creature has six to eight attacks and two to five ways of getting out of trouble. Skitterers rear up and box blows aside. Stalkers shriek, duck under a swing and vanish behind their wings. The crawler drives a row of crystal spikes through the floor: step aside or jump.
Orcs kick, and catch a blade on the axe. Archers throw fire pots and shoot while they leap.

**Two orc guards** with battle axes hold a locked vault off the lift hall, past the red banner. They are slow and hit terribly hard, but every heavy
blow is raised for a full second first. Blows from the front glance off the axe: strike from behind, while they let it sink for a breath, or while the blade is stuck in the floor. Hammering on it brings the butt of the haft. They stay
by their gate and leave travellers on the road alone. The key falls once both are down. The chest holds the Belt of the Deep Kings (more health, heavier
blows, room for two more draughts) and the ore and glowquartz to reforge a weapon.

**The Stone Warden** carries its age: straps of bronze, rusted chains, roots. Every wound opens glowing cracks in it, and with each new phase plates of its armour break off and lie on the
floor of the hall, crystals push out from underneath, and its blows split the ground.
It is not alone. Two orcs look on from the gallery. One leaps down when the Warden seals its core, the other when the roof begins to fall, and sooner if somebody goes for them up there. They take turns and keep out from under the hammer, but the Warden does not look where it treads: lure them under it. The burst out of an open conduit
dazes them as well. Whoever brought Bristle has more to do: after a while it scratches overhead, and skitterers drop out of the roof, go round in a ring and rush in one after another, again and again.

**Creatures.** A defeated creature stays gone for 15 minutes of play and never comes back while you are near its home. Resting at a
waylight brings all of them back. The ambush at the lost camp, the orc guards and the Warden happen once and never return.

## How it is built

TypeScript, Vite, Three.js (WebGL 2), Rapier for physics, Recast for navigation. The interface is plain HTML and CSS over the canvas.

| Folder | Holds |
| --- | --- |
| `src/world/` | The level as data: rooms, passages, props, doors, creatures, the shape function everything is baked from |
| `src/sim/` | The game itself, 60 fixed steps a second, with no rendering or browser code: movement, companion AI, combat, quests, boss, saves |
| `src/data/` | Heroes, companions, enemies, items, dialogue text |
| `src/render/` | Scene, light volume, characters and their animation, cameras, effects, post-processing |
| `src/audio/`, `src/input/`, `src/ui/` | Sound, devices and bindings, screens and HUD |
| `src/app/`, `src/platform/` | The loop that ties them together; storage, achievements and window control behind one interface |
| `tools/` | Generators for every asset, the world baker, viewers used during development |
| `public/assets/` | Generated assets, committed so that a build needs none of the generators |

The simulation runs without a browser, which is how the tests play the whole chapter in seconds.

`npm run world:bake` rebuilds terrain, lighting, navigation and the map after changing `src/world/`. Asset generators need Python; each
one is described in [docs/licenses](docs/licenses).

F3 shows frame rate, frame times, what is holding them back, the graphics card and the size of the picture. A browser does not tell a page how
busy or how hot the card is; the desktop version does ([docs/DESKTOP.md](docs/DESKTOP.md)). It is off until F3 is pressed. Add
`?quality=low|medium|high|ultra` to the address to force a preset, or `?dev` to start with the display open.

## Tests

```bash
npm test                 # unit and sequence tests
npm run test:play        # a scripted player finishes the chapter with all four pairs, without a browser
npm run build && npm run test:browser    # the production build in Chromium: keyboard, controller, saves, menus
npm run test:chapter     # the whole chapter in the real page, once per pair
```

The browser tests need Playwright with Chromium. It is not a dependency; install it with
`npm i --no-save playwright && npx playwright install chromium`. Results of the last run are in [docs/TESTING.md](docs/TESTING.md).

## Assets and licences

Everything was made for this game or comes from sources that allow commercial use: MakeHuman's base mesh (CC0), CMU motion capture
and two OFL typefaces. The full list is in [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md).

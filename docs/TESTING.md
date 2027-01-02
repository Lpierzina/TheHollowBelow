# What was tested, and what was not

Last full run: 2 January 2027. The browser suites ran against the committed build in `site/`, the one Shadw.cloud serves.
Machine: a 4-core Linux container **without a graphics card**. Chromium drew everything in software.

## Results

| Suite | What it covers | Result |
| --- | --- | --- |
| `npm test` | 726 checks: save format and damaged saves, asset files, packing and bundles, the hosting files, the desktop shell, unusual play sequences for all four pairs, camera line of sight, companion passages walked with corners cut, every lever and lock worked from several sides, aiming for all four, walking round the furniture, nothing to walk into or look through, plugs that fill their passages, animals climbing in front of the timbers and over the edge, nobody on two legs hopping up a wall, the three ladders up and down, the objective never falling back behind somebody who took another way, creatures finding their way back from ledges and off the top of things, the four rolls, the goblin archers, the raiders and their shields, the ambushes, the orc guards and their vault, how varied and how fair the fighting is, that no closed door can be walked round, waiting beside the lift, capes and coats against the body, clothing layers in the right order, how the animals walk and trot, how steadily they follow, villagers standing on the ground, the smith hitting her anvil, the F3 display and its graphics card readings, the way to the conduit in the Warden fight, running water, drips, wading and their sounds, the panther's leaps, hunting and riding, Nyra's part in it, the mark on every mechanism behind a passage | 585 passed |
| `npm run test:play` | A scripted player finishes the chapter without a browser. It saves and reloads at 17 points and finds the secrets | 4 of 4 pairs, 10.1 to 13.1 minutes of direct play. Defeats in the last run: none for Bram and Elara, one each for Kael and Nyra, and up to three in the runs before it; the orcs are meant to be harder since 0.18. Every pair came home with three or four kinds of plundered weapon. It does not visit the orc vault |
| `npm run test:browser`, `pairs` | Every pair from title to play in the production build with real key and mouse events: previews, opening scene, walk, sprint, jump, roll, lantern, switch, companion movement, Rune's flight, pause, leave | passed |
| ... `gamepad` | A simulated Xbox controller: menus, both sticks, dead zone, jump, roll, switch, button symbols, map, pause, unplugging and reconnecting | passed |
| ... `saves` | Four stages of the story: load, save from the pause menu, reload the page, Continue; damaged save falls back to its backup; garbage is reported; deletion | passed |
| ... `menus` | Mouse capture refused by the browser, settings, credits, map and marks, journal, inventory, world paused behind menus, rebinding, settings kept across a reload, four window sizes, lost focus, F3 opening and closing the performance display | passed |
| ... `ready` | The first look at ten regions after loading: at most 2 shaders, 12 models and 12 textures may still have to be prepared in one frame | passed; the version before fails it |
| ... `hosting` | A stand-in for Shadw.cloud's limits (100 requests in 10 seconds, its file types, headers and caching): a first visit, five quick reloads, and a host that refuses or cuts off every asset download once | passed: 28 requests for a visit, 23 for five quick reloads, none refused |
| `npm run test:chapter` | The whole chapter in the page of the production build, once per pair, with save, leave, Continue at every stage and the secrets | 4 of 4 pairs passed, 0 defeats, 12.2 to 16.4 minutes of play |

The raw picture was searched for broken pixels (negative, infinite or absurdly bright), which bloom turns into a coloured burst, in 42 views
of the title and all regions at the high preset: none found. Before the fix of 27 December, 40 of the 42 had some.

The browser suites fail on any console error, any warning (except three known graphics driver notices), any missing file and any request
to another site. They serve the build from `/games/hollow below/v1/` to prove that its paths are relative.

In `test:chapter` a script inside the page plays by sending the game its player input directly. Real key and mouse events are covered
by `pairs` and `menus`, and controller events by `gamepad`, over shorter stretches.

The browser suites measure walking on the game's own clock. On this machine a suite that loads next door can hold up the pictures, and the game with them, for seconds; twice
in the runs for 0.13 that made the controller suite fail at a companion who "did not move". Since the change it passed four times out of four next to a loading suite.

The roll checks cover distance, direction, breath and safety from blows for all four, Bram's ram throwing a creature out of his path once, and
Elara's blink from several hundred places all over the mountain: she never ends up anywhere she could not have walked to, and never falls.
(On 31 December the check found one ledge whose rounded rim she could blink onto and slip from. She now lands only where the ground around her feet carries her.)
The look of each roll was checked in still frames of the running game, from behind and from the side.

The goblin checks place an archer in five rooms and watch it for 45 seconds each: it shoots, gets out of sight, comes back and shoots again; it never
draws without a clear line and always gives about a second of warning; its arrow hurts, hurts less through a guard and misses someone who rolls; a blow
spoils its aim; it can be run down; two of them take turns; every one of the archers stands on open ground with cover in reach. In 70 further measured
fights the longest pause between two shots was 15 seconds. Their look was checked in still frames of the running game.

The orc checks cover both guards standing at their post, ignoring travellers on the road, being slower than every adventurer, and taking a third or more of
a hero's health with one heavy blow (a quarter from Bram); a well-timed roll avoids it; blows from the front are blocked, blows from behind or on a stuck axe
hurt more; they return to their post and mend; the key comes only when both are down; the gate, the chest, a reload, a defeat and a rest. In 24 further
scripted fights, the careful player won 12 of 12 in 23 to 65 seconds, and the one who only hammers the attack button lost 4 of 12. The gate, the key, the
chest and the messages were also walked through in the running game.

The fight checks (`tests/unit/bouts.test.ts`) put each pair and each kind of creature on open floor. Every kind uses at least three or four different attacks and
rarely the same one more than twice running, never more than four times (the crawler could stomp four times in a row until 31 December; in 120 fights since, never more than twice); the Warden uses at least five, six and seven in its three phases and takes cover behind its slab when hammered
on; every blow, also in the middle of a string, is announced for at least a quarter of a second; creatures defend themselves, yet at least three blows in ten
land and fewer than half are even answered; a heavy blow goes through a block; nothing is dodged from behind; heroes alternate between two strings, strike out
of a run and answer out of a guard; companions mix their attacks. No kind walks into the mill race of the waterworks to get at somebody, and each climbs
out again when it is knocked in. The new moves were looked at in still frames, in the viewer and in the running game.

`tests/unit/doors.test.ts` floods the floor in front of every closed door and looks for a way past it. It was written on 28 December, after the scripted player had
strolled round the gate to the chasm. Three more doors had such a gap, the Warden's among them; all four were turned or moved into their openings.

Two limits in it rest on chance. One asked for at least five attacks in every single fight of 26 seconds and failed about once in thirty runs, with the old rules as with the new ones; it now asks for that on
average, and for three in the quietest fight.

`tests/unit/prowl.test.ts` is about Onyx and Nyra. Onyx leaps off a ledge and runs on without getting hurt, stops at the rim while creeping, and keeps her head out of the rock. In 100 scripted hunts from behind she
reached 82 creatures, had been noticed by 7 of them, and brought down all 82 in one leap. On the back of an orc she holds on at every post and from both sides, and is unhurt and out of its reach half a second after letting go; the
same goes for the Warden in each of its three phases. Nyra is let onto a back only when it is a large one and its owner minds Onyx: not while it looks at her, and not onto goblins or smaller creatures. She rides at every orc post from both sides
and on the Warden in each phase after a roar from Onyx, lands on her feet, and does it of her own accord while the player is Onyx. A defeat or a loaded save in the middle of a ride ends it for both. Leaps, stabs and somersault were looked at in still frames, in the viewer and in the running game.

A recording of version 0.6.0 on the Ultra preset showed that the promise of one leap was too broad: two creatures marked "Take it down" lived through it. One had looked up while she was in the air, the other was the crystal crawler,
which is too large to go down at once. A leap begun unnoticed now counts to the end, and the mark over the crawler says "Pounce on it". The same recording led to four more checks: everybody sinks to the ground when knocked down and does not
stand on, the way to the Waterworks is one instruction and does not change back and forth, Onyx lands on her forepaws first, and an arrow no longer keeps anybody from helping the other up, while a heavy blow does.

The unusual sequences in `npm test` include rapid switching, saving at each stage and saving again, defeat and return to the last waylight, a
downed companion, recall, falling into the chasm, landing on a ledge with no way out, approaching the seal alone, collecting an item twice, forging twice, leaving and
restarting the boss, creature return, and mashing buttons through dialogue.
Another walks past the elder, Tobin and the clues in the Upper Works: the objective moves on with the player, and Tobin still hands over his supplies later. A playtest on
29 December had found the objective stuck on Tobin deep inside the mine.
The browser suite `menus` also reads the journal page as a player would: for one build the crosshair's style had hidden the current objective there.

`tests/unit/mechanisms.test.ts` has 94 checks and works every lever, winch, wheel, switch, lock and chest from up to six sides, for each adventurer and animal that can use it: the
character walks up, stays within reach of the handle, moves smoothly, sets what it should set and ends up on the floor. Every door has something that opens it; a lever let go halfway
falls back and can be tried again; one that is held fast gives a little and no more; a reload remembers what was worked. The mechanisms were also looked at in still frames.

`tests/unit/aim.test.ts` covers aiming for all four: the shot goes to the crosshair and not to the nearest creature, a full draw hits harder, a hit on the head
counts half as much again, Bram is without his shield until it is back, a roll or a blow lets go of the string, and somebody at arm's length gets a blow instead of an arrow.

`tests/unit/walk.test.ts` walks a person and the wolf between spots round every solid piece of furniture, without a single jump. It was written after two of four scripted
players had stopped for good at a plank pile and a crate in the lost camp; the cause was a step that the physics engine sometimes refused. A few places ask for a jump on purpose. The
steep bank of the stream in the grotto used to hold the wolf up in 33 of 72 walks across it; animals now get up a low lip by themselves, and none of the 72 stops there (`climbs.test.ts` repeats this for all three that walk).

On the way back over the chasm the wolf used to miss his leap in one try out of ten, because he had hardly any floor to land on. There is a stone slab now: none missed in 260 tries.

## How the characters move

Three measuring tools replace looking at still pictures alone; their limits are part of `npm test`.

| Tool | Measures | Before this round | Now |
| --- | --- | --- | --- |
| `tools/check/cloth.ts` | Body points that come through a cape or coat, standing | Nyra 46 %, Kael 25 % | 0.6 %, 2.2 % |
| `tools/check/layers.ts` | Outer clothing that something worn underneath shows through, mean of seven moves | Kael 5.2 %, Nyra 4.6 %, Bram 3.3 %, Elara 1.8 % | 1.0 %, 0.8 %, 0.3 %, 0.3 % |
| `tools/check/gait.ts` | Largest hitch of a leg joint in one frame, walk and trot | Fen 74 and 122 mm, Onyx 84 and 87 mm | 34 and 61 mm, 42 and 63 mm |
| `tests/unit/bodies.test.ts` | Changes of gait, Fen behind a running adventurer | 248 a minute | 45 a minute |

`npx tsx tools/check/cloth.ts`, `layers.ts` and `gait.ts` print the numbers for every character and move.

### Scenery and the camera

A playtester's recording showed planks and crates cut open by the camera, a raven inside the rail sleepers, an adventurer coming apart when
the camera was pressed against her, and daylight beside the earth that plugs a crawl passage. `tools/check/clip.ts` looks for all of these
over the whole chapter:

| Measured | Before | Now |
| --- | --- | --- |
| `clip.ts`: places where somebody can walk into scenery | 154 | 52, mostly ferns, open doors and edges of a few centimetres |
| `clip.ts --lens`: looks in which the camera cuts something open | 1889 of 68,140 | 173 of 68,690 |
| `clip.ts --gaps`: open view past a plug in a passage | up to 1.2 m² | at most 0.04 m² |

The figures now fade as a whole when the camera comes within about 60 centimetres. That, the rails, the plugs and all nine climbing walls
were looked at in still frames of the running game. `tests/unit/clip.test.ts` keeps the numbers from getting worse.

Solid scenery brought an old fault to light: in one browser run a creature of the camp ambush had scrambled onto a ledge that no way leads
down from, and the fight could not be finished. Of 198 creatures set down on and between things near their homes, 39 had not found
their way back after 15 seconds; now at most two have not. `tests/unit/stranded.test.ts` repeats this.

### Climbing, and the way through the Waterworks

A playtester stood in the Waterworks on 30 December and did not know how to get the sluice to work. The recording showed two faults behind that. An
adventurer could hop up the timbers meant for the animals, and had come past the second gate that way; and the objective then stayed at the camp for good, so nothing
on the screen spoke of the sluice. Now:

- Only what a foot can rest on counts as ground, so hopping against a steep wall leads nowhere. `tests/unit/climbs.test.ts` tries it at all nine climbing walls with all four
  adventurers; the version before fails it, by up to 10.6 metres.
- `npx tsx tools/check/reach.ts` lets each adventurer run, jump, pull up, roll and blink at every wall and edge of eight places and goes on from wherever that leads.
  From 16,643 starting points and 3,443 places off the floor nobody got where only a companion should, or past a gate that was still shut.
  In the Deep Chasm a barrier that only people feel closes the ledges along the east wall.
- A step of the story that somebody has walked past is behind them, also in a save made before. The marker leads along the companion's route, bend by bend, and the hint names the
  companion, the place and the button. The tests put each of the four companions at every bend of its two routes and look where the marker goes next; a scripted player that saw
  nothing but the marker flew Rune to the locking pin.

Pulling up onto ledges, going up and down ladders and the animals' climbing were looked at in still frames of the running game: all four adventurers at three heights and on the
ladders, Onyx up, resting, down and over the edge, and Fen and Bristle at low ledges. How it feels in motion is for a person to say. Rune flies and has nothing to climb.

### Behind the companion's passage

A recording made with version 0.4.0 showed a playtester going back and forth as the panther behind the second gate. The marker had led her through the passage and then pointed at the shut gate again, not at the lever a few steps
away, and one of the openings she tried belonged to another animal's passage and led nowhere. Both faults were still there in 0.5.0, for all four pairs.

- At all seven such places the objective now names the mechanism (lever, winch, pin, brake), the marker and the trail end at it, and a shaft of light stands on it. The tests put all four companions at the far end of all seven passages.
- The far ends of passages that belong to other animals are filled with rubble. The tests look for gaps around it (none wider than 3 centimetres) and load a save made behind it.

### Mechanisms, cliffs, falling water and the Stone Warden

A fourth recording, of 31 December, showed hands and bodies passing through levers and winches. All mechanisms were gone through again:

- `npx tsx tools/check/overlap.ts` compares every piece of scenery, mechanism, door (shut and open) and pickup with its neighbours and, for what is used, with the rock. Leaving out the distant ruins,
  it named 96 places before and 74 now. What is left are joints: wall against wall, a gate in its frame, bridge decks end to end. A unit test keeps mechanisms clear of everything else.
- Each lever, winch, wheel, lock and pedestal on the way through the chapter was looked at close up in still frames of the running game, with each of the four pairs working it.
- Somebody who stands on a crate or on the winch itself climbs down and walks to the handle; a lever out of reach is not pulled.
- Rock and water changed shape in the Deep Chasm, so the attempts to get up walls and past shut gates (`reach.ts`, above) were all made again.
- One bend of Bristle's passage to the relic was only just wide enough, and a new bake of the same rock was enough to catch it. That bend and its three sisters are round now.

One browser run of the chapter ended in a black screen, and the cause was older than this version: the bank of the mill race in the Waterworks counted as safe ground although the water takes everybody
who stands there. Whoever came out at that spot was put back into the water without end, and a save made there led straight back. Such places no longer count, a save made there by an earlier
version starts at the waylight, and three rescues in a row end at the waylight as well. `tests/unit/stranded.test.ts` tries it on the whole bank; the version before fails it.

The Warden was looked at in still frames of the running game: asleep, rising, all three phases, both changes of phase, slam, stomp and fall. Tests check that armour comes off with each phase
and stays off, that its chains stay whole, never pass through the floor and hang still within half a second of a blow. The sounds of water and of the Warden's core were measured for level, seams and hiss.
A playtester has heard the water since and found it much better than before.

### Running water in the Waterworks and the grotto (0.5)

The great wheel turned against the current until now; it turns with it, and a test holds it to that. Its paddles carry water up and shed it, the race is white behind it, stream and race break on
the stones and piers that stand in them, and water drips in 87 places. `tests/unit/water.test.ts` checks that every drop falls free from the roof to water or stone, that it is heard once and at the
moment it is seen to land, and that spray from a step in the stream rises from the surface; before, it was thrown up at the bed, where the water hid it. Dull grey spots on
stream and race, there since the first version, were ripples so steep that they faced away from the viewer; no ripple does now. Wheel, race, stream, drops and rings were looked at in still frames. The new sounds (wheel, race, drops) were measured for level, seams and hiss: the loops hold almost nothing above 6 kHz. **Nobody has listened to them yet.**

The browser run `pairs` failed once in this round: with other work on the same machine the picture came so slowly that the script asked for a roll while the hero was still in the air from the jump
before, and the game drops a roll asked for more than 0.2 s before landing. The script waits for the landing now.

### Fen's jaws and paws (0.8)

- `tests/unit/jaws.test.ts` has him seize a skitterer, a goblin and a stalker from four sides each: they land no blow while he has them, end up further from Kael, lie dazed, and he comes away unharmed. He takes an orc by the arm from six sides
  and the Warden, holds on for two to three seconds, and Kael's blows count half as much again meanwhile. Played by the game himself, he does both unasked.
- In one scripted playthrough as Kael he dragged off eight small ones and held the Warden once. A simple stand-in for a player, set against both orcs of the vault, won 4 of 12 fights with Fen's hold and none of 12 without it, and landed about three
  blows in each hold. That is a small sample, and the stand-in is a poor fighter.
- Three faults turned up on the way. In a test, somebody taken out of the world while in his jaws stopped the game's physics for good; swinging round his prey beside a ledge he could end up in the air (1 of 84 drags); both are gone. And on one steep spot of the
  stream's bank an animal could be thrown back again and again (about 1 walk in 100, in earlier versions as well); 924 walks across it now pass.
- Whoever walked close past the ladder in the grotto took hold of it (19 of 150 walks). Now it has to be walked at (0 of 60).

### Bristle's fury, his growl and his gaits (0.9)

- `tests/unit/fury.test.ts` lets him loose on a stunned goblin, skitterer and stalker, and on an orc, the crawler and the Warden, from four sides each: nine or eleven blows land, nobody strikes back meanwhile, he comes away unhurt and on his feet.
  He does not take anybody who has not been stunned, lets go when told to, and stays on the floor and out of the walls beside eight walls. Whoever he is on stays where it is.
- The growl turns a goblin, an orc, a stalker and the Warden to him, their backs to Bram, for more than two seconds. Somebody held like that can still be stunned.
- Damage a second in fights of 60 seconds, 0.8 and now, three or more fights each, with a simple stand-in for a player who cannot die. Bram played: two goblins 71 and 94, the crawler 109 and 117, the Warden 78 and 84, two orcs 32 and 93.
  Bristle played: 58 and 68, 86 and 109, 29 and 36, 47 and 71. The orcs have lost most.
- The Warden gets fewer blows in against this pair: 6 a minute instead of 11 while Bram hammers at it without a pause, 27 in 100 seconds instead of 30 while he only keeps close. That is why Bristle waits 12 seconds between two crawls on it, twice as long as on others.
- His gaits were rebuilt: head low, back arched, a rolling walk, a bounding run. In a full gallop his paws used to slide at 1.3 metres a second; now it is 0.16. A test keeps it there.
- On the Warden he used to be out of sight for two of his two and a half seconds, and was stone grey on stone. Now he keeps to the side from which he is watched, with a pale light round his edges, and leaps off towards the player. A test follows him from both sides.
- Faults that turned up on the way, all gone: the crawler shot round the hall with him on its belly, pushed by his own body. A flash meant for single blows turned whoever he was on pink for two seconds. His growl came so often that the Warden fought with
  fewer kinds of attack (4 to 7 in 100 seconds instead of 6 or 7; now 6 or 7 again). And, since 0.8, whoever Fen let go of beside a ledge could slide over it (9 of 120 drags; now none).

### Pairs of orcs, longbows, quicker goblins, larger waves, and weapons that are found (0.18)

- A playtester came back without a single plundered weapon. The reason: only four particular orcs carried one, those in the ambushes and in the Warden fight never did, one of the four stood off the way, and in a save where they had already been beaten there was nothing left to find.
  Now one of every pair of orcs has one, whatever brought them, and what was missed or left behind turns up on a later one. In the last run of the scripted player all four came home with three or four of the four kinds.
- `tests/unit/spoils.test.ts`: the same with a save in which the named carriers are gone; one per pair; walking over it is enough; a second one makes the first keener, three times at most; something left more than 32 m behind is carried by the next orc, and is never in two places.
- `tests/unit/pack.test.ts`: two of them get somebody between them, and their blows come within 1.2 seconds of each other; who is badly hurt gives up the front; the other one comes to help; alone they fight as before; with six of them about, never more than four blows are under way at one person at once.
  The longbows keep more than 7.5 m away while nobody comes, do not shoot through their own, give way, and take knives only when cornered. Every one of them has a long view and an orc of the same band near by.
- `tests/unit/gang.test.ts`, `pack.test.ts`: 41 goblins instead of 27; 14 to 16 % faster, still slower than a sprint; the shields wait beside the trap and come with the whistle.
- `tests/unit/ambush.test.ts`: every wave comes in full, in all six rooms, the third one in the chasm included.
- `tests/unit/agile.test.ts`: Nyra and Elara break off a blow to get away, at three different moments of it; a light knock does not hold them and a heavy one does; a near miss gives back breath and one sharper blow, once; their strong attacks do a quarter more while the companion is at it. Kael and Bram are as they were.

- `tests/unit/edges.test.ts`: six half minutes of fighting on the very edge of the mill race and of the chasm, led by the game. The scripted player's browser run found the fault: whoever the game leads did look for edges, but took the floor under the racing water for ground and never looked where a lunge or a dodge ends, and was washed away or fell up to twenty times in one chapter. In this test it was 82 falls at the race and 5 at the chasm, and is two at most at each now. The player's own steps are not held back by this.
- The same file: who walks into the passage behind the return gate from above was led, by the trail and as a follower, through the shut gate instead of back round. The scripted player stood in front of it for a minute. The way round is found now, and nobody is carried through.
- The same file: who was led by the game went on with a fight of their own however far the other one had gone; Rune once stayed a whole cave behind. At 19 m they break off now and come after. And somebody in a corner no path leads to, behind a bench in the workshop for instance, comes out of it instead of waiting there.
- A longbow with one of its own before it and a wall on either side shuffled on the spot for a minute. After two seconds it now walks to another place with a free line.
- Kael was the weakest of the four against the quicker orcs (the scripted player, who fights head on and never guards, lost with him two or three times in a chapter). He takes a little more now: 125 instead of 110 health, a firmer guard, a harder counter. It is one to three defeats still.
- `ready` no longer counts the small table of bone positions every creature owns as a picture prepared too late; with 14 more goblins about, ten new ones come into view at once in the grotto.

### Plundered weapons (0.17)

- `tests/unit/spoils.test.ts`: every carrier drops what it has, once, on firm ground that can be walked to; picking up, choosing and the way back to one's own weapon; what each of the four does, that it does not work on its own, and that it stays within bounds; saves, damaged saves and saves from before 0.17.
- The scripted player picks up what has been dropped, as anybody would, and plays on with it.
- Every weapon was looked at in the game itself, on the back of the one who carries it, in the floor and in the hand.
- Seen from behind, Skullmother's and Thornshot's belts stood away from the back. Both now wear something under them: a laced hide wrap and a long shirt.
- The scripted player once found Bristle under the floor beside a pillar. 758 fights staged on that very spot did not bring it about again, so the cause is not known. What is fixed is the rest of it: until now somebody who got under a floor could be taken for standing there, and stayed.
  Now hero and companion are back on top within half a second, and a test puts both of them down there in three places.

### Five women of the goblins and orcs (0.16)

- `tests/unit/warband.test.ts`: each of them uses at least four different attacks and can be beaten; Thornshot shoots and mocks, the pot lid rings, Warbraid changes from bow to knives and back, Skullmother circles at a run, and the Champion's axes leave her hand, lie where they fell, and are fetched.
  Also that every sound they ask for exists, and that each of them lives somewhere in the chapter.
- The tests of Fen's jaws, Bristle's fury, Rune's flurry and the mill race now cover them too.
- Every model was looked at from four sides, and the moves filmed in the viewer and in the game itself.
- The scripted player showed up an older fault: since 0.14 a crack of a hand's breadth between the ledge and the near end of the chasm bridge counted as an edge for paws, so the guidance
  sent a companion the long way round, through a passage only Bristle can dig. The bridge now overlaps the ledge, and a test crosses it both ways on boots and on paws.
- The scripted player now walks back after a defeat, as anybody would. Before, a defeat late in the chapter could end the run for want of time.

### More enemies, more moves, and ambushes (0.15)

- The six big rooms hold half as many again as before: twenty more creatures that stand there from the start, each on free floor with a way home. Another twenty-four come in waves.
- `tests/unit/ambush.test.ts` springs all five ambushes that follow a fight, with two pairs each: a warning first, nobody before two seconds are up, all of them on free floor and nobody on top of somebody. Not before most of the others are down, not in a room that
  nobody fought in, once and never again out of a save. In the chasm the third wave follows the second; the old machine brings one into the workshop, with an orc. Left alone in the middle of a wave, nobody is struck at by more than three at once.
- `tests/unit/raider.test.ts`: the shield stops what comes from the front and nothing from behind, a heavy blow beats it down, it is lowered before every strike, and whoever keeps hammering on it is shoved. It also has every new attack of all six kinds land on somebody who stands still, and miss somebody who rolls.
- All new moves were looked at frame by frame, and measured for jumps between frames and sliding feet at 30, 60 and 144 pictures a second. The ambushes, the fire pot, the spikes and the shriek were filmed in the game itself. That found spikes that did not show at all: their material did not compile.
- The next wave waits up to nine seconds longer for somebody who is badly hurt, and gives up when they leave the room.
- New effects are now made ready while loading, like everything else.

### The rock and the halls of the third level (0.14)

- The great chasm is basalt now: six-sided columns in flows one above the other, red baked earth between two flows, thin bent columns in the crown, their tops in the ground, and far down a light that runs along the joints. The Ancient Workshop has round windows with bronze gears and the courses of the planets on
  its ceiling, the Warden's hall eight pairs of stone watchers in high niches, names in runes and a dome with golden stars, the chamber of the First Seal tall slits of light and a night sky.
- `tests/unit/rock.test.ts` checks that the columns have whole faces with steps between them, that no window, niche or breach opens a way into another room or passage, that people and animals reach every place, that the way from the broken bridge to the seal is free up to 2.3 metres above the ground, and that all eight
  pairs stand on solid stone in plain sight.
- The checks found that the new rock had narrowed the crawl passage to the brake by nearly a metre on one side: Bristle stuck there when he cut a corner. The ledge behind it was trimmed, and the passage has its old width.
- They also found a fault older than the new rock: behind a pair of statues in the Warden's hall the wolf got stuck in the gap to the wall (14 of 486 walks in 0.13). Both statues now stand with their backs against the wall. In 1,097 further walks round them nobody was held up.
- The same kind of walk found a place in the lost camp, as old, where a person caught between a broken barrel and a tool rack (10 of 489 walks). The barrel has moved; 889 walks there since without a snag.
- The scripted player finished the chapter sixteen times on the new rock, four times with each pair, without a defeat. Between the runs the stones and statues named here were still being set right; the last four runs, and all checks, belong to the released state.
- The check that the camera cuts no scenery open takes ten looks from every spot, and one unlucky spot could make it fail. It now judges the mean of three samples against the same limits.
- In 16 views of the third level the picture takes 2 to 45 percent more triangles than in 0.13, in the fullest 1.5 million at high (1.3 million before). **How that runs on a real graphics card was not measured.**

### The rock of the second level (0.13)

- The den, the Crystal Grotto and the passages round them are water-worn limestone now: bays, curtains of flowstone and seams of crystal that give off light. The Waterworks have blind arches with glazed tiles, a coffered ceiling, and five places where the masonry has come down and the raw rock shows. The lift station is cut into
  the same rock as the mine above. `tests/unit/rock.test.ts` checks that up to above head height none of this comes further into a room than before, that arches, ceiling and breaches open no way into a neighbouring room, that people and animals still reach every place, and that every glowing seam sits in a wall with its light in the open.
- The checks found a gap, up to a metre wide and four and a half deep, between the grotto's high ledge and the newly worn wall behind it. The ledge now runs on into the wall, and a test keeps it closed.
- They also found a fault older than the new rock: a creature that stood with its middle just over the rim of the mill race was thrown in, although it had firm ground right behind it (9 of 30 fights with a skitterer there). It now takes a step back. `tests/unit/bouts.test.ts` scans the rim in steps of two centimetres.
- The scripted walker of the passages now steps back down when a leap over the broken bridge in the chasm lands it on top of the low opening behind, as a player would; before, it pushed against the rock until its time was up. The rock there has not changed.
- The four scripted playthroughs, all fights and the walks round the furniture were run again on the new rock.
- In five further rounds of walks the wolf was held up once at a boulder before the lost camp and once at that same post in the entrance hall; 3,200 walks through just these two corners did not find it again.
- In 14 views of the second level that can be compared, the picture takes 3 percent fewer to 43 percent more triangles than in 0.12, and nearly twice as many in one narrow tunnel (190,000). The fullest view of the grotto or the Waterworks has 740,000 at high, the lift station 1.5 million, the entrance hall above 3.4 million. **How that runs on a real graphics card was not measured.**

### The rock of the first level (0.12)

- From the mouth of the mine to the lost camp the walls have beds, blocks, clefts and bays of their own. `tests/unit/rock.test.ts` checks that up to above head height they never come further into a room than before, that they stay even where something hangs or somebody climbs, that every room can still
  be reached, and that the loose rock along the walls lies in the open and off the way through the mine. The four scripted playthroughs and the walks round all furniture were run again on the new rock.
- `npx tsx tools/check/buried.ts` lists set dressing that the rock has swallowed. It found the two heaps of the collapsed tunnel 16 metres up inside solid rock, where they had been since the first version, and the grotto's giant crystal, a pine and four hanging roots. The heaps and the crystal now stand where they belong,
  the rest is gone, and a test keeps it that way.
- The walks found faults that were older than the new rock. About one drop in 200 beside a wall ended with the figure held in the air by a lip, Elara's blink among them; animals stopped dead at low steps of bare rock and at single steep facets; and Fen did not fit between the workbench and the fallen statue
  before the Warden's hall. Rune, whistled for from behind a corner, flew straight at the rock and gave up. All of it is corrected, and `tests/unit/ground.test.ts` keeps the first two that way. In about 5,000 extra walks round all furniture of 0.12 the wolf was last held up only at two places on the bank of the grotto's stream, 70 cm high, where it has to jump, and once at the corner of a timber post in the entrance hall.
- In six views of the first rooms there are 13 to 29 percent more triangles to draw than in 0.11 (entrance: 3.4 million at high, before 3.0). **How that runs on a real graphics card was not measured**; this machine has none.

### Learning the moves, and the mountain over the village (0.11)

- `tests/unit/training.test.ts`: a scripted pupil who has nothing but the buttons goes through all seven pilgrim stones with each of the four pairs, 28 lessons in all. Each can be finished, leaves both of them unhurt and counts for no kills. The other checks: an echo strikes and does no harm; the partner and
  everything else in the mine leave it alone; it goes when the stone is touched again, when they walk off or when something real comes, and the stone remembers how far they got; what has been learned goes into the save and comes back out of it; the last stone gives the cord, once; notes return while the move has
  not been done, at most four times in all, and stop as soon as it has; every note, move and stone has its words; every stone can be reached and stands clear of levers, doors, ladders, the lift and the animals' passages.
- These checks found two stones in bad places before anybody else could: one in the lift's shaft, one in front of the mouth of Bristle's tunnel.
- The stones, the echoes, the card, the page of moves and the map were looked at in still frames of the running game. Whether the lessons are fun, and whether they come at the right moment, is for players to say.
- The mountain was looked at from nine places in the village, near and far. Its new foot caught a walker at a boulder and at a pine; it was made again, and nobody catches there now.
- The seven new sounds were only measured. **Nobody has listened to them yet.**

### The Warden's helpers, the raven and the goblin gang (0.10)

- `tests/unit/muster.test.ts`: the two orcs stay on the gallery through the first phase, come down one after the other onto free floor with a roar first, never strike together, never step under the hammer, are hit by the Warden's blows and dazed by the burst out of its core.
  Skitterers fall out of the roof for Bristle and nobody else, one by one and in a ring, twice in each phase at the most, and never while the last ones are still about.
- The fight with the Warden is harder now. The same simple stand-in for a player, slowed down to a person's pace, lost this much health in a fight in 0.9 and now (five to eight fights each): Kael 75 and 124, Nyra 92 and 163, Bram 55 and 83, Elara 65 and 48. It won all of them; Nyra
  went down for good once in six before she did. How hard it feels is for a person to say.
- `tests/unit/raven.test.ts`: Rune's flurry on all six kinds of enemy from four sides each: nine pecks and a rake, no blow comes back, she leaves unhurt. Played by the game she does it unasked, whoever she is at turns its back on Elara, and Elara gets her blows in. She scouts, counts, fetches,
  shows the way, warns, rides on the shoulder and along in the lift. On four walks through the mine she was ahead of Elara 52 to 96 percent of the time.
  She shows the way from 9 of the 12 places where it was tried; in the other three she stays with Elara, and the marker and the hint have to do.
- `tests/unit/gang.test.ts`: in the five places where goblins live together, somebody who runs after the one that taunts runs into the others; they attack together, never more than two at once or in the same breath, and get out of sight again. They lean out on the open side of what they hide behind.
- Faults that turned up on the way, all gone: the orcs wanted back up to the gallery and hopped to and fro below it instead of fighting (in one fight out of ten they never struck a blow). Rune could be carried into the rock by somebody with its nose to the wall, was left hovering when
  the lift went, and sat on a ledge until she was fetched when Elara had walked on round a corner. Two orcs could strike at the same moment after a provocation.
- The new sounds (taunts, laughter, the whistle, the leap and the landing of an orc, the roof coming alive, the raven's scolding and her imitations) were measured for level and hiss. **Nobody has listened to them yet.**
- Nyra's coat was measured once per run against a limit of 2; the same movement gives 0.96 to 2.21, so the check failed by chance now and then. It takes the middle one of three now.

### The way to the conduit

A recording of the Warden fight (31 December, version 0.4.0) showed the core sealed for 100 seconds, with Bristle sent back and forth and the conduit never found. Three things kept it hidden, for all four
pairs: the hint said "north-east" while the compass makes room for the Warden's strength, the companion's trail led to the Warden, and there was no marker. Since 0.4.1 the trail runs to the conduit
along the way each animal takes, a marker shows it with its distance and moves to the edge of the picture when it is out of sight, a shaft of light stands over it, the texts name places in the hall, and
hints say which button to press. `tests/unit/conduit.test.ts` follows the trail from seven places in the hall for each pair, checks that it never runs through rock, that no text names a compass
direction, and lets Bristle open the core by following it. All four were looked at in still frames. **Whether it is clear enough in the heat of the fight has not been tried by a person yet.**

## Load on the machine

| Measured | Value |
| --- | --- |
| Simulation | 0.6 to 1 ms per tick on this container's CPU (16.7 ms are available) |
| Heaviest view of six directions from six places | Stonehaven: 3.2 million triangles at medium, 3.7 million at high, about 900 draw calls |
| Mine entrance, medium / high | 875 calls, 2.8 million / 884 calls, 3.2 million |
| Deep Chasm, medium / high | 351 calls, 1.5 million / 394 calls, 1.9 million |
| Warden's hall, medium / high | 512 calls, 2.3 million / 536 calls, 2.4 million |
| Cost of the new cliffs and falls (0.4), Deep Chasm in play, three directions | medium 160 to 441 calls before, 186 to 468 now, 0.6 to 1.0 against 0.8 to 1.3 million triangles; high 245 to 566 calls before, 292 to 592 now, 1.4 to 1.7 against 2.0 to 2.3 million. Village and Warden's hall are unchanged. On the one graphics card measured there is plenty of room, see below |
| Cost of the December visual upgrade, drawn in software | Village up to a fifth slower than before (medium 1.8 to 2.1 s a frame here, low 1.1 to 1.3 s); underground 0 to 14 percent. On a graphics card this is not measured |
| Page memory during play | about 250 MB of buffers and 280 MB of textures before mipmaps; decoded sound is estimated at 170 to 185 MB |
| Build | 101 MB, of which a browser loads about 94; title after about 46 MB |

### On a real graphics card

Three screen recordings by a playtester (40, 112 and 113 seconds) of the desktop version on 29 December 2026, with F3 open and the recorder running: Windows laptop,
GeForce RTX 5070 Ti Laptop GPU, 2560 × 1600, High, all three with 0.2. Two more on 31 December with 0.4.0: the Warden fight (136 seconds) and the Deep Chasm (48 seconds).

| What | Reading |
| --- | --- |
| Frame rate, Upper Works, collapsed tunnel and the edge of the camp | 203 to 240 fps; most likely held at 240 by the screen |
| Village | 130 to 160 fps near the mine, 160 to 202 around the forge |
| Mine entrance | 137 to 230 fps |
| Deep Chasm with the new cliffs and falls (0.4.0) | 198 to 238 fps; graphics card 3.1 to 4.4 ms a frame; longest frame 12.6 ms |
| Warden fight (0.4.0) | 167 to 240 fps, mostly above 200; graphics card 3.1 to 5.3 ms a frame; slowest 1 percent 65 to 224 fps, longest frame 16.7 ms |
| Fights in the Upper Works | mostly 165 to 240 fps, lowest 130; slowest 1 percent down to 38 fps for about two seconds |
| Single long frames | 58 ms on entering the mine, 46 ms leaving a crawl passage, 25 ms entering the village: models and textures reached the card only when first seen. 0.3 sends them during loading |
| Slowest 1 percent | mostly 8.4 ms (119 fps); longest single frame 20.9 ms, on reaching the camp while the game saved |
| Graphics card | 2.8 to 4.0 ms a frame, 61 to 85 percent busy, 74 to 77 °C, 95 to 107 W, 2.5 of 11.9 GB |
| Processor | 0.1 to 0.3 ms for the game's rules, 2.8 to 4.9 ms for drawing |
| Views | 316 to 534 draw calls, 0.9 to 1.5 million triangles |

The grotto, the Waterworks and the workshop were not in these recordings. A later one of version 0.6.0 (31 December, 166 seconds, same laptop, Ultra at 2561 × 1601, full resolution) went from the camp to the grotto: mostly about 160
frames per second, 114 to 136 in the fights of the grotto, 4 to 6 ms a frame on the graphics card, 3 to 6.4 ms of drawing and 0.2 to 1.0 ms of rules on the processor, 2.4 of 11.9 GB, 66 to 71 °C. In those fights single frames took 17 to 29
ms. Their cause was not found: a fight replayed here makes no new shader, model or buffer on the way. What did turn up is that every part of a body sent its bones to the card by itself; 0.7 sends them once for each character, 9 times a frame
instead of 30 in that fight.

## Not verified

- **Frame rate on ordinary graphics cards.** 60 frames per second at 1080p is the design target. One fast laptop is far above it (see above);
  nothing slower has been measured. The game picks a preset from the graphics card's name on first run and
  lowers its resolution when frames take too long; both need checking on modest hardware: press F3.
- **The new fighting by hand.** How the varied attacks, parries and answers feel, and whether their warnings are easy to read, was judged from
  numbers and still pictures. A playtester has fought the Warden and called it a good fight; the others have not been judged by hand.
- **Real people.** The scripted player knows the way. The 25 to 40 minute estimate for a first visit, the difficulty and the clarity of the
  hints need human playtests.
- **Sound by ear.** The first listener found the music on the title and the choice of pairs scratchy. Its coding errors were measured, the
  instruments and the files were made again, and the errors in the high range are now 5 to 16 dB lower than before. Whether it sounds clean
  is for ears to say. The same goes for Onyx's growl, which 0.7 makes deeper: the middle of its energy went from 438 to 267 Hz, that of her roar
  from 616 to 331 Hz. Fen's three new growls (0.8) have the middle of their energy between 320 and 470 Hz and about 1 percent or less of it above 3 kHz, where hiss begins.
  Bristle's growl (0.9) is made of single uneven knocks of the throat instead of a note: its middle went from about 660 to 340 Hz, what lies above 3 kHz from 1.8 to 0.1 percent. Whether it sounds as mean as it should is for ears to say.
- **Fen's new holds and gaits in motion (0.8).** Judged from film strips of single frames and from measurements (his teeth and the arm they hold stay within centimetres of each other). How they look and feel at full speed is for a person to say.
- **Bristle's fury, crawl and gaits in motion (0.9).** Judged from film strips of single frames and from measurements as well.
- **Real controllers.** The automated tests use a simulated standard gamepad. The recording above was played on a real one, walking and
  looking only. Vibration and PlayStation controllers were never felt or seen on a device.
- **Firefox and Safari.** Only Chromium was available.
- **Shadw.cloud itself.** The limits above were reproduced in a local test server. The game is deployed and has been played there, but the
  live address cannot be reached from here.
- **Readings from AMD cards.** NVIDIA's load, temperature, power, clock and memory have been seen working on a real card; AMD's files were
  only checked with copies in a test folder.
- **Long sessions.** The longest continuous run in one page was about five minutes of real time, or eight minutes of play.

## Known imperfections

- A cape or coat still touches the body for moments in fast moves: on average 0 to 2.5 percent of the covered points, by the check in
  `tools/check/cloth.ts`.
- Bristle curls up and uncurls very quickly.
- On the Warden Bristle is small, and now and then one of its arms passes in front of him.
- In the follow-through of Nyra's answering blow the blade grazes her chest, and in two of Elara's new blows the staff grazes her hip.
- A creature knocked over an edge waits for about a second before it climbs back out.
- In the narrowest tunnels the camera leaves the shoulder and sits close behind the character. It fades the character rather than passing through rock.

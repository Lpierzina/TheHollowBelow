# What was tested, and what was not

Last full run: 27 December 2026. The browser suites ran against the committed build in `site/`, the one Shadw.cloud serves.
Machine: a 2-core Linux container **without a graphics card**. Chromium drew everything in software.

## Results

| Suite | What it covers | Result |
| --- | --- | --- |
| `npm test` | 138 checks: save format and damaged saves, asset files, packing and bundles, the hosting files, the desktop shell, unusual play sequences for all four pairs, camera line of sight, companion passages walked with corners cut, the four rolls, the goblin archers, the orc guards and their vault, waiting beside the lift | 138 passed |
| `npm run test:play` | A scripted player finishes the chapter without a browser. It saves and reloads at 17 points and finds the secrets | 4 of 4 pairs, 7.0 to 14.1 minutes of direct play, no defeats. It does not visit the orc vault |
| `npm run test:browser`, `pairs` | Every pair from title to play in the production build with real key and mouse events: previews, opening scene, walk, sprint, jump, roll, lantern, switch, companion movement, Rune's flight, pause, leave | passed |
| ... `gamepad` | A simulated Xbox controller: menus, both sticks, dead zone, jump, roll, switch, button symbols, map, pause, unplugging and reconnecting | passed |
| ... `saves` | Four stages of the story: load, save from the pause menu, reload the page, Continue; damaged save falls back to its backup; garbage is reported; deletion | passed |
| ... `menus` | Mouse capture refused by the browser, settings, credits, map and marks, journal, inventory, world paused behind menus, rebinding, settings kept across a reload, four window sizes, lost focus | passed |
| ... `hosting` | A stand-in for Shadw.cloud's limits (100 requests in 10 seconds, its file types, headers and caching): a first visit, five quick reloads, and a host that refuses or cuts off every asset download once | passed: 24 requests for a visit, 22 for five quick reloads, none refused |
| `npm run test:chapter` | The whole chapter in the page of the production build, once per pair, with save, leave, Continue at every stage and the secrets | 4 of 4 pairs passed, 0 defeats, 7.8 to 9.9 minutes of play |

The raw picture was searched for broken pixels (negative, infinite or absurdly bright), which bloom turns into a coloured burst, in 42 views
of the title and all regions at the high preset: none found. Before the fix of 27 December, 40 of the 42 had some.

The browser suites fail on any console error, any warning (except three known graphics driver notices), any missing file and any request
to another site. They serve the build from `/games/hollow below/v1/` to prove that its paths are relative.

In `test:chapter` a script inside the page plays by sending the game its player input directly. Real key and mouse events are covered
by `pairs` and `menus`, and controller events by `gamepad`, over shorter stretches.

The roll checks cover distance, direction, breath and safety from blows for all four, Bram's ram throwing a creature out of his path once, and
Elara's blink from several hundred places all over the mountain: she never ends up anywhere she could not have walked to, and never falls.
The look of each roll was checked in still frames of the running game, from behind and from the side.

The goblin checks place an archer in five rooms and watch it for 45 seconds each: it shoots, gets out of sight, comes back and shoots again; it never
draws without a clear line and always gives about a second of warning; its arrow hurts, hurts less through a guard and misses someone who rolls; a blow
spoils its aim; it can be run down; two of them take turns; every one of the ten stands on open ground with cover in reach. In 70 further measured
fights the longest pause between two shots was 15 seconds. Their look was checked in still frames of the running game.

The orc checks cover both guards standing at their post, ignoring travellers on the road, being slower than every adventurer, and taking a third or more of
a hero's health with one heavy blow (a quarter from Bram); a well-timed roll avoids it; blows from the front are blocked, blows from behind or on a stuck axe
hurt more; they return to their post and mend; the key comes only when both are down; the gate, the chest, a reload, a defeat and a rest. In 24 further
scripted fights, the careful player won 12 of 12 in 23 to 65 seconds, and the one who only hammers the attack button lost 4 of 12. The gate, the key, the
chest and the messages were also walked through in the running game.

The unusual sequences in `npm test` include rapid switching, saving at each stage and saving again, defeat and return to the last waylight, a
downed companion, recall, falling into the chasm, landing on a ledge with no way out, approaching the seal alone, collecting an item twice, forging twice, leaving and
restarting the boss, creature return, and mashing buttons through dialogue.

## Load on the machine

| Measured | Value |
| --- | --- |
| Simulation | 0.6 to 1 ms per tick on this container's CPU (16.7 ms are available) |
| Heaviest view of six directions from six places | Stonehaven: 3.2 million triangles at medium, 3.7 million at high, about 900 draw calls |
| Mine entrance, medium / high | 875 calls, 2.8 million / 884 calls, 3.2 million |
| Deep Chasm, medium / high | 351 calls, 1.5 million / 394 calls, 1.9 million |
| Warden's hall, medium / high | 512 calls, 2.3 million / 536 calls, 2.4 million |
| Cost of the December visual upgrade, drawn in software | Village up to a fifth slower than before (medium 1.8 to 2.1 s a frame here, low 1.1 to 1.3 s); underground 0 to 14 percent. On a graphics card this is not measured |
| Page memory during play | about 250 MB of buffers and 280 MB of textures before mipmaps; decoded sound is estimated at 170 to 185 MB |
| Build | 80 MB in 23 requests; title after about 48 MB |

## Not verified

- **Frame rate.** 60 frames per second at 1080p is the design target, not a measurement. There was no graphics card to measure on. The game picks a
  preset from the graphics card's name on first run and lowers its resolution when frames take too long; both need checking on real
  hardware. Add `?dev` to the address to see frame times.
- **Real people.** The scripted player knows the way. The 25 to 40 minute estimate for a first visit, the difficulty and the clarity of the
  hints need human playtests.
- **Sound by ear.** Levels, loops, clipping and tuning were measured. Nobody has listened to the mix yet.
- **Real controllers.** Tested with a simulated standard gamepad only. Vibration and PlayStation controllers were never felt or seen
  on a device.
- **Firefox and Safari.** Only Chromium was available.
- **Shadw.cloud itself.** The limits above were reproduced in a local test server. The deployment and the live address have not been tried
  from here.
- **Long sessions.** The longest continuous run in one page was about five minutes of real time, or eight minutes of play.

## Known imperfections

- Elara's thigh can show through her robe in deep crouches and long strides, and Kael's front skirt plates sink into his legs when he
  crouches.
- Bristle's hind leg can jerk once when he goes from standing to a full run in an instant.
- The camera sits close behind the character in the narrowest tunnels. It fades the character rather than passing through rock.

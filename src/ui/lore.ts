import { ENEMIES } from '../data/enemies.ts';
import type { Sim } from '../sim/sim.ts';

export interface LoreEntry { id: string; group: 'People' | 'Places' | 'Creatures' | 'The old kingdom'; title: string; icon: string; body: string[]; known: (s: Sim) => boolean }
const at = (id: string) => (s: Sim): boolean => s.has('visited_' + id), has = (f: string) => (s: Sim): boolean => s.has(f);
/** Journal notes, written in the adventurer's hand as things are met. */
export const LORE: LoreEntry[] = [
  { id: 'maren', group: 'People', title: 'Elder Maren', icon: 'person', known: has('quest_started'), body: ['Keeps the village ledger, the well key and most of its secrets. Has not slept since the deep crew stopped answering.', 'She asked for the two of us, not for one.'] },
  { id: 'tobin', group: 'People', title: 'Tobin', icon: 'kettle', known: has('supplies'), body: ['Sells rope, oil and opinions. Brews emberroot over a flame he will not let anyone else tend.'] },
  { id: 'hesta', group: 'People', title: 'Hesta', icon: 'anvil', known: has('met_smith'), body: ['The smith. Listens to metal before she strikes it.', 'With enough lodestone and singing quartz she can make an old weapon better than new.'] },
  { id: 'joss', group: 'People', title: 'Joss', icon: 'person', known: has('miner_found'), body: ['One of the seven. Barred himself in the powder store and counted in the dark for two days.', 'He heard the big one walking before he ever saw it.'] },
  { id: 'stonehaven', group: 'Places', title: 'Stonehaven', icon: 'flag', known: () => true, body: ['Nine roofs, one well and a rail line that runs straight into the mountain. The mine is older than the village, and something is older than the mine.'] },
  { id: 'entrance', group: 'Places', title: 'The Forgotten Mines', icon: 'door', known: at('entrance'), body: ['The lamps were still lit when we came in. Whoever filled them expected to be back by supper.'] },
  { id: 'camp', group: 'Places', title: 'The lost camp', icon: 'pack', known: at('camp'), body: ['Seven bedrolls, one of them slept in.'] },
  { id: 'den', group: 'Places', title: 'The hidden den', icon: 'paw', known: at('den'), body: ['A dry hollow behind the grotto, lined with old straw. Something was loved here, a long time ago. It left a gift.'] },
  { id: 'grotto', group: 'Places', title: 'Crystal Grotto', icon: 'crystal', known: at('grotto'), body: ['Water, light and a sound like a wet finger on glass. The quartz answers if you hum at it.'] },
  { id: 'waterworks', group: 'Places', title: 'Ancient Waterworks', icon: 'gear', known: at('waterworks'), body: ['Dressed stone and a wheel taller than the lodge. The controls sit where hands can reach and where hands cannot. That is not a mistake. It was built for two.'] },
  { id: 'chasm', group: 'Places', title: 'The Deep Chasm', icon: 'fall', known: at('chasm'), body: ['There are streets on the far side, and lights in some of the windows.'] },
  { id: 'skitterer', group: 'Creatures', title: ENEMIES.skitterer.name, icon: 'skull', known: at('upper_works'), body: ['They come out of the walls when the lamps fail. Small, quick and never alone.', ENEMIES.skitterer.weak] },
  { id: 'stalker', group: 'Creatures', title: ENEMIES.stalker.name, icon: 'skull', known: has('ambush'), body: ['It stands so still that you count it as part of the rock. Then the rock has eyes.', ENEMIES.stalker.weak] },
  { id: 'crawler', group: 'Creatures', title: ENEMIES.crawler.name, icon: 'skull', known: at('grotto'), body: ['Quartz has grown over its back like barnacles on a hull.', ENEMIES.crawler.weak] },
  { id: 'goblin', group: 'Creatures', title: ENEMIES.goblin.name, icon: 'skull', known: at('upper_works'), body: ['Small, quick and light-fingered. The mine\'s missing rope, hoods and arrowheads all went the same way.', ENEMIES.goblin.weak] },
  { id: 'raider', group: 'Creatures', title: ENEMIES.raider.name, icon: 'skull', known: at('upper_works'), body: ['The ones with the archers\' bad manners and somebody else\'s shield. They are sent ahead, and they seem to think it an honour.', ENEMIES.raider.weak] },
  { id: 'orc', group: 'Creatures', title: ENEMIES.orc.name, icon: 'skull', known: has('seen_vault'), body: ['Two of them, in front of a gate that is older than either. They have not been paid in a long time and have not noticed.', ENEMIES.orc.weak] },
  { id: 'thornshot', group: 'Creatures', title: ENEMIES.thornshot.name, icon: 'skull', known: at('grotto'), body: ['There is always a Thornshot. When one falls another takes up the bow, ties up her hair with twine and learns the walk.', ENEMIES.thornshot.weak] },
  { id: 'pothelm', group: 'Creatures', title: ENEMIES.pothelm.name, icon: 'skull', known: at('upper_works'), body: ['The deep crew\'s kitchen went missing first. It has come back for us, one pot at a time.', ENEMIES.pothelm.weak] },
  { id: 'warbraid', group: 'Creatures', title: ENEMIES.warbraid.name, icon: 'skull', known: at('chasm'), body: ['Her arrows are as long as my arm. The iron ball in her braid is for anybody who thinks that archers are harmless up close.', ENEMIES.warbraid.weak] },
  { id: 'longbow', group: 'Creatures', title: ENEMIES.longbow.name, icon: 'skull', known: at('grotto'), body: ['They hunt for the clan, and the clan eats well. Two of our lamps went out before anybody heard the string.', ENEMIES.longbow.weak] },
  { id: 'skullmother', group: 'Creatures', title: ENEMIES.skullmother.name, icon: 'skull', known: at('waterworks'), body: ['The red hands on her are her own. The skulls are not.', ENEMIES.skullmother.weak] },
  { id: 'champion', group: 'Creatures', title: ENEMIES.champion.name, icon: 'skull', known: at('workshop'), body: ['Somebody down here keeps a ring of sand and wagers on who walks out of it. She always has. The iron on her broken tusk was the prize.', ENEMIES.champion.weak] },
  { id: 'warden', group: 'Creatures', title: 'The Stone Warden', icon: 'skull', known: has('warden_dead'), body: ['A guardian with a borrowed heart. The miners broke its song, and it tried to mend the world by emptying it.', 'It kept its watch longer than anyone remembered to thank it.'] },
  { id: 'pairs', group: 'The old kingdom', title: 'Always in pairs', icon: 'secret', known: has('read_tablet1'), body: ['Every carving shows two figures, one upright and one on four feet or on the wing. Never one without the other.', 'One to carry the light. One to walk where light does not.'] },
  { id: 'song', group: 'The old kingdom', title: 'The song of the seal', icon: 'secret', known: has('warden_gate'), body: ['The seal hums. The machine hums with it. When the miners cut through the wall above, the note went sour, and everything that listened for it woke up wrong.'] },
  { id: 'seal', group: 'The old kingdom', title: 'The First Seal', icon: 'secret', known: has('seal_seen'), body: ['First. The word is carved plainly enough. There are others.', 'It opened for the two of us, standing side by side. The wind on the other side was warm, and full of green dust.'] },
];
/** Lines for the chapter card. */
export const EPIGRAPHS: { text: string; by?: string }[] = [
  { text: 'One to carry the light. One to walk where light does not.', by: 'Tablet in the Ancient Workshop' },
  { text: 'Anyone hearing knocking from the pump house pipes should count the knocks. Do not knock back.', by: 'Stonehaven notice board' },
  { text: 'I would rather be shut in with my crew than have something follow the night shift home.', by: "Foreman's ledger" },
  { text: 'You two go places people cannot. Together, I mean. I have watched you.', by: 'Elder Maren' },
  { text: 'A waylight remembers whoever lit it. Rest beside one and it will keep your place.' },
  { text: 'When the way is shut, look for a gap too small for you. Then look at who is standing next to you.' },
];

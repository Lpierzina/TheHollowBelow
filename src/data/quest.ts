import type { CompanionId, RouteId } from '../world/entities.ts';
import type { V3 } from '../world/layout.ts';

export interface QuestStep {
  id: string; title: string;
  /** Objective shown on the HUD; {c} companion name, {h} hero name. */
  text: string;
  /** Step is complete when every flag is set. */
  done: string[];
  /** Once one of these is set somebody has got beyond this step, one way or another: the objective moves on, done or not, and never sends anybody back. */
  passed?: string[];
  /** Map marker. */
  at: V3;
  /** Route the companion must take, when the step hinges on one. */
  route?: RouteId;
  hint?: Partial<Record<CompanionId, string>>;
  log: string;
}
export const QUEST_NAME = 'Echoes Beneath Stonehaven';
export const QUEST: QuestStep[] = [
  { id: 'elder', title: 'A Quiet Village', text: 'Speak with Elder Maren', done: ['quest_started'], passed: ['entered_mines'], at: [3.2, 0, 57.5], log: 'Three days without word from the deep crew. Elder Maren asked for us by the well.' },
  { id: 'supplies', title: 'Provisions', text: 'Collect expedition supplies from Tobin', done: ['supplies'], passed: ['entered_mines'], at: [16.2, 0, 67], log: 'The crew found an old stone doorway, then nothing. Tobin is packing supplies.' },
  { id: 'enter', title: 'Into the Mountain', text: 'Enter the Forgotten Mines', done: ['entered_mines'], passed: ['gate1_open', 'seen_upper'], at: [0, -0.4, 21], log: 'Up the rail line and through the great portal. The lamps are still burning.' },
  { id: 'switch', title: 'Two Minds', text: 'Switch to {c}', done: ['learned_switch'], passed: ['gate1_open', 'seen_upper'], at: [0, -2, 1], log: 'The first gate is down and the winch is on the wrong side. {c} is already looking for another way.' },
  { id: 'gate', title: 'The First Gate', text: 'Find a way past the gate as {c}', done: ['gate1_open'], passed: ['seen_upper'], at: [3.1, -3, -13.4], route: 'gate1', log: 'Somebody lowered this gate from the inside.',
    hint: { fen: 'Dig through the debris on the west wall', onyx: 'Climb the rough timbers beside the gate', bristle: 'Excavate the soft earth on the east wall', rune: 'Fly through the vent above the gate' } },
  { id: 'upper', title: 'The Upper Works', text: 'Investigate the Upper Works', done: ['clue_claws', 'clue_note'], passed: ['gate2_open', 'miner_found', 'seen_grotto', 'seen_water'], at: [9.5, -6, -48.6], log: 'Tools dropped where people stood. Look for anything that says why.' },
  { id: 'collapse', title: 'The Collapsed Tunnel', text: 'Find a way around the cave-in', done: ['gate2_open'], passed: ['miner_found', 'seen_grotto', 'seen_water'], at: [47.2, -8.1, -42.8], route: 'collapse', log: 'The east tunnel is choked with stone, but the maintenance passage has a gate and the gate has a lever. On the far side, naturally.',
    hint: { fen: 'Follow the scent into the evacuation passage', onyx: 'Climb the damaged timbers to the ledge', bristle: 'Dig under the rubble', rune: 'Fly over the rubble' } },
  { id: 'camp', title: 'The Lost Camp', text: 'Search the mining camp for survivors', done: ['miner_found'], passed: ['seen_water'], at: [70.2, -10, -65], route: 'camp', log: 'Cold fire, warm lantern. Someone is still here.',
    hint: { fen: 'Track the survivor by scent', onyx: 'Look for a high way into the powder store', bristle: 'Dig toward the sound of breathing', rune: 'Scout for an opening above the powder store' } },
  { id: 'rescue', title: 'Joss', text: 'Tend to the injured miner', done: ['miner_rescued'], passed: ['seen_water'], at: [70.2, -10, -65], log: 'His name is Joss. He barred the door and waited in the dark for two days.' },
  { id: 'secure', title: 'Hold the Camp', text: 'Defend the camp', done: ['camp_secured'], passed: ['seen_water'], at: [60, -10, -48], log: 'They followed the light.' },
  { id: 'return', title: 'A Way Home', text: 'Raise the return gate for Joss', done: ['return_open'], passed: ['seen_water'], at: [62.8, -10, -41], log: 'The return passage runs straight back to the Upper Works. Joss can walk that far.' },
  { id: 'water', title: 'The Waterworks', text: 'Restore the Ancient Waterworks', done: ['ww_power'], at: [-4, -26, -104], log: 'Joss says the old lift ran on water. The wheel is older than the lift. Older than the village.',
    hint: {} },
  { id: 'lift', title: 'The Old Lift', text: 'Reactivate the lift', done: ['lift_on'], at: [-32.4, -28, -63.4], log: 'Water moves the wheel, the wheel moves the gears, and the gears run toward the lift.' },
  { id: 'chasm', title: 'The Deep Chasm', text: 'Cross the Deep Chasm', done: ['chasm_crossed'], passed: ['seen_workshop', 'relic_taken'], at: [-52, -30.6, -155], route: 'chasm', log: 'There are lights on the far side. There should not be lights on the far side.',
    hint: { fen: 'Find the low passage along the west wall', onyx: 'Leap the broken bridge', bristle: 'Dig down along the west wall', rune: 'Fly to the central pillar' } },
  { id: 'workshop', title: 'The Workshop', text: 'Explore the Ancient Workshop', done: ['seen_workshop'], passed: ['relic_taken'], at: [-14, -33, -157.5], log: 'Dressed stone, bronze gearing. Nobody from Stonehaven built this.' },
  { id: 'relic', title: 'The Heart', text: "Retrieve the relic from the alcove as {c}", done: ['relic_taken'], at: [-4, -28, -174.6], route: 'relic', log: 'The great machine is missing its heart. It sits in an alcove no person could reach.',
    hint: { fen: 'Dig out the low passage behind the machine', onyx: 'Climb the timbers to the alcove', bristle: 'Break the mineral crust behind the machine', rune: 'Fly up to the alcove' } },
  { id: 'origin', title: 'What Woke It', text: 'Set the relic in the great machine', done: ['warden_gate'], at: [-4, -33, -155.2], log: 'Put the heart back. See what remembers.' },
  { id: 'warden', title: 'The Stone Warden', text: 'Defeat the Stone Warden', done: ['warden_dead'], at: [-52, -32, -196], log: 'The miners broke the seal\'s song when they dug here. The Warden has been answering it wrong ever since.',
    /* the compass gives way to the Warden's strength here, so the places are named by what can be seen from the way in */
    hint: { fen: 'Rubble low in the left wall, as you face the great round gate. Dig in and follow the passage', onyx: 'Rough timber on the right wall, as you face the great round gate. Climb it to the ledge', bristle: 'Loose earth to the right of the great round gate, by the stone figures. Dig there', rune: 'High above the middle of the hall. Fly up to it' } },
  { id: 'seal', title: 'The First Seal', text: 'Approach the gateway together', done: ['seal_seen'], at: [-52, -33, -240], log: 'Beyond the Warden, a gateway. It leans toward both of us, or toward neither.' },
  { id: 'home', title: 'The Long Way Up', text: 'Return to Stonehaven', done: ['returned'], at: [0, 0, 40], log: 'The lift will carry us. Maren needs to hear this from someone who saw it.' },
  { id: 'report', title: 'What We Found', text: 'Report to Elder Maren', done: ['quest_complete'], at: [3.2, 0, 57.5], log: 'Tell her everything.' },
];
export const EPILOGUE = { title: 'Chapter Two: The Fungal Kingdom', text: 'The First Seal is awake, and something beneath it is growing. The way down opens in the next chapter.' };

/** What waits at the far end of each of the partner's ways, and what is said once it has got there. `id` is the thing to be used. */
export const GOALS: Partial<Record<RouteId, { id: string; name: string; text: string; hint: string; from: string }>> = {
  gate1: { id: 'gate1_release', name: 'Winch', text: 'Open the first gate', hint: 'The winch is beside the gate, on this side. Let the counterweight go', from: 'the winch beside the gate' },
  collapse: { id: 'gate2_release', name: 'Lever', text: 'Open the maintenance gate for {h}', hint: 'You are past the cave-in. Drag down the iron lever beside the way into the camp', from: 'the iron lever' },
  camp: { id: 'survivor', name: 'Survivor', text: 'Go to the survivor', hint: 'You are inside the powder store. Go up to him', from: 'the survivor' },
  intake: { id: 'ww_pin', name: 'Locking pin', text: 'Free the locking pin', hint: 'This is the intake chamber. Pull the pin out of the great drum', from: 'the locking pin' },
  brake: { id: 'ww_brake', name: 'Wheel brake', text: 'Release the wheel brake', hint: 'This is the loft. Pull the brake lever beside the wheel', from: 'the brake lever' },
  chasm: { id: 'chasm_mech', name: 'Bridge mechanism', text: 'Wake the bridge for {h}', hint: 'You are across. Turn the old mechanism on the pillar and the bridge will rise', from: 'the bridge mechanism' },
  relic: { id: 'relic', name: 'Relic', text: 'Take the relic', hint: 'This is the alcove. The relic lies on the pedestal', from: 'the relic' },
};
/** Waterworks alternates partners; the HUD follows the live stage. */
export const WATER_STAGES: { until: string; who: 'human' | 'companion'; text: string; at: V3; route?: RouteId; hint?: Partial<Record<CompanionId, string>> }[] = [
  { until: 'ww_pin', who: 'companion', text: 'Free the locking pin in the intake chamber as {c}', at: [-4, -20, -125], route: 'intake', hint: { fen: 'Dig into the drain in the north-west corner', onyx: 'Climb the timbers to the opening in the north wall', bristle: 'Dig in the north-east corner', rune: 'Fly through the vent high in the north wall, up to the right of the capstan' } },
  { until: 'ww_flow', who: 'human', text: 'Turn the sluice capstan', at: [-4.4, -26, -112.4] },
  { until: 'ww_brake', who: 'companion', text: 'Release the wheel brake in the west loft as {c}', at: [-23.6, -21.4, -106], route: 'brake', hint: { fen: 'Dig into the culvert on the west wall', onyx: 'Climb the timbers on the west side to the loft', bristle: 'Break through the crust on the west wall', rune: 'Fly up to the loft above the timbers on the west side' } },
  { until: 'ww_power', who: 'human', text: 'Engage the great gears', at: [-15.6, -26, -101.4] },
];

/** What the hero says at a machine that is held fast: what holds it, who can get there, and where. */
/** The way to the conduit once it has been dug free. */
export const DUG: Partial<Record<CompanionId, string>> = { fen: 'Through the low passage in the left wall, as you face the great round gate', bristle: 'The conduit you dug up, to the right of the great round gate' };
export const STUCK: Record<'ww_pin' | 'ww_brake', Record<CompanionId, string>> = {
  ww_pin: { fen: 'Pinned, from behind that wall. {c}, the drain in the north-west corner. Dig us a way in.', onyx: 'Pinned, from behind that wall. {c}, the opening at the top of those timbers. Up you go.', bristle: 'Pinned, from behind that wall. {c}, the soft ground in the north-east corner. Dig.', rune: 'Pinned, from behind that wall. {c}, the vent, high up on the right. In you go.' },
  ww_brake: { fen: 'There is a brake on the wheel, up in that loft. {c}, the culvert in the west wall. Dig.', onyx: 'There is a brake on the wheel, up in that loft. {c}, climb the timbers and let it go.', bristle: 'There is a brake on the wheel, up in that loft. {c}, that crust on the west wall will not stop you.', rune: 'There is a brake on the wheel, up in that loft. {c}, fly up and let it go.' },
};

export interface Line { who: string; text: string }
type Lines = Line[];
const L = (who: string, ...t: string[]): Lines => t.map((text) => ({ who, text }));
export const DIALOGUE: Record<string, Lines> = {
  elder_start: [...L('Elder Maren', 'You came. Good. Sit, or do not. I have stopped sitting, these three days.', 'Our deep crew broke through into something old. A doorway, Joss wrote. Stone, taller than the lodge, and warm to the touch.', 'Nobody has come up since. Not one of the seven.'), ...L('Elder Maren', 'I will not send miners after miners. But you two go places people cannot. Together, I mean. I have watched you.', 'Find whoever is left. Find out what that door is. Tobin has supplies set aside for you.')],
  elder_wait: L('Elder Maren', 'The portal is up the rail line. Whatever is down there, do not face it apart from one another.'),
  elder_joss: L('Elder Maren', 'Joss is by the lodge fire, eating like three men. You brought one home. Hold on to that.', 'The door, though. Please.'),
  elder_end: [...L('{h}', 'The door is a seal. There was a guardian. It had been hurt, and it did not know friend from thief.'), ...L('Elder Maren', 'And the others?'), ...L('{h}', 'No bodies. The gateway is waking, and there is something green and living on the other side of it. If they are anywhere, they are past it.'), ...L('Elder Maren', 'Then this is not finished. Rest. Eat. Let your friend sleep on something soft for once.', 'Hesta made something for you out of what the guardian left behind. Wear it when you go down again.')],
  elder_after: L('Elder Maren', 'When you are ready, the Seal will be there. It has been there a very long time.'),
  merchant_first: L('Tobin', 'Two draughts of emberroot, lamp oil, dried meat. The meat is not for you.', 'Bring me glowquartz and I can brew more of the red stuff.'),
  merchant: L('Tobin', 'Still breathing? Then you are still a customer.'),
  smith_first: L('Hesta', 'Let me see that. Hm. Good work, and tired of it.', 'Six lumps of lodestone ore and three of that singing quartz, and I will make it remember what it is for.'),
  smith: L('Hesta', 'Ore and quartz. You bring it, I beat it.'),
  smith_done: L('Hesta', 'Finest thing I have made. Do not bring it back clean.'),
  joss_found: [...L('Joss', 'Oh. Oh, hello. You are real, are you? You are warm.', 'If there is somebody with you, tell them the bar is off the door.')],
  joss_aid: [...L('Joss', 'Easy, easy. Ribs. They came out of the walls when the lamps failed. Eyes first.', 'The rest ran deeper, toward the old doors. I heard the big one walking. The ground hears it before you do.', 'Did you put a lamp up out there? Put it out. Put it OUT, they follow the...')],
  joss_safe: L('Joss', 'Gone? You are sure? Then I can walk. Slowly.', 'Get that return gate up for me and I will see myself home. The lift down there runs on water, if you can get the wheel turning. You will need it.'),
  joss_home: L('Joss', 'I keep waking up and counting. One, I get to, every time. That is thanks to your friend there.', 'Seven went in. I mean to go back down for the other six, once I can lift a pick.'),
  machine: [...L('{h}', 'A model of the mountain. All of it. And under Stonehaven, a door, and under the door...')],
  origin: [...L('{h}', 'It is showing us. People, and beasts beside them, always in pairs. They built the Seal together. It only answers to two.', 'The miners cut through the wall above it. The song broke. The Warden woke up inside a wrong note, and it has been trying to put the world right by emptying it.', 'The gate north of the chasm is opening. It knows we are here.')],
  seal: [...L('{h}', 'Together, then.'), ...L('', 'Stone petals turn. Somewhere below, a warm wind rises, carrying spores like slow green snow.')],
};
export const DOCS: Record<string, { title: string; body: string[] }> = {
  notice: { title: 'Village notice', body: ['DEEP CREW OVERDUE. Mine closed to all but Elder Maren\'s party.', 'Anyone hearing knocking from the pump house pipes should count the knocks and report the number. Do not knock back.'] },
  claws: { title: 'Claw marks', body: ['Four parallel gouges, deep enough to lose a finger in. They run down the post, not up it.', 'Whatever made them came from the ceiling.'] },
  ledger: { title: "Foreman's ledger", body: ['Day 41. East tunnel sound. Seven down to the camp.', 'Day 42. Lamps on the lower line keep going out. Oil is fine. Wicks are fine.', 'Day 43. Lowering the first gate from inside tonight. I would rather be shut in with my crew than have something follow the night shift home.'] },
  journal: { title: "Joss's journal", body: ['We touched it. Everyone touched it, even Bern, who does not touch anything. The stone is warm and it hums if you put your teeth together.', 'There is a second hum under the first one now. It sounds like the first one, but sulking.', 'The dog would not come near the door. Went straight past us and home. I should have gone with the dog.'] },
  lift: { title: 'Lift controls', body: ['Dead. The drive shaft runs east through the wall, toward the sound of dripping water. Whatever powers this is over there.'] },
  machine: { title: 'The great machine', body: ['Rings of bronze around an empty socket the size of a fist. A narrow alcove in the wall behind it holds something that glints.'] },
  tablet1: { title: 'Weathered tablet', body: ['The runes come slowly.', 'ONE TO CARRY THE LIGHT. ONE TO WALK WHERE LIGHT DOES NOT. NEITHER SHALL OPEN THE DEEP ALONE.'] },
  tablet2: { title: 'Weathered tablet', body: ['WE GAVE THE WARDEN A HEART SO THAT IT WOULD KNOW US. SHOULD THE SONG BREAK, IT WILL KNOW NO ONE. FORGIVE IT.'] },
};
/** Short remarks, shown as subtitles. {h} {c} */
export const BARKS: Record<string, { who: string; text: string }> = {
  enter_mines: { who: '{h}', text: 'Lamps are still lit. Stay close, {c}.' },
  no_supplies: { who: '{h}', text: 'We never saw Tobin about supplies. His stall is still open if we need it, {c}.' },
  seen_upper: { who: '{h}', text: 'All these tools. They left in a hurry.' },
  seen_collapse: { who: '{h}', text: 'No getting through that. Not on two legs.' },
  seen_camp: { who: '{h}', text: 'The camp. Someone was here not long ago.' },
  seen_grotto: { who: '{h}', text: 'Would you look at that.' },
  seen_water: { who: '{h}', text: 'The village never built this.' },
  left_camp: { who: '{h}', text: 'The village never built this. And somebody lit that lantern in the camp, {c}. We should still go back and look.' },
  ww_pin: { who: '{h}', text: 'I heard it drop. The capstan is free.' },
  ww_brake: { who: '{h}', text: 'The wheel is loose. Now the great gears.' },
  seen_lift: { who: '{h}', text: 'The old lift. If we can wake it, we have a road home.' },
  seen_chasm: { who: '{h}', text: 'There are buildings over there. Whole streets of them.' },
  watch: { who: '{h}', text: 'Orcs, up on the gallery. They are only watching. For now.' },
  bait: { who: '{h}', text: 'Look at it. It wants us to come after it, {c}. So where are the others?' },
  trap: { who: '{h}', text: 'They were waiting for us! All sides, {c}!' },
  watch_comes: { who: '{h}', text: 'One of them is coming down! Mind the axe, {c}.' },
  swarm: { who: '{h}', text: 'Something is scratching in the roof. {c}, to me! Back to back!' },
  amb_roof: { who: '{h}', text: 'Dust from the roof. There are more of them up there, {c}!' },
  amb_raid: { who: '{h}', text: 'That was a signal. Here come the ones with the shields!' },
  amb_pair: { who: '{h}', text: 'Orcs, and not one alone. They mean to have us between them, {c}. Keep them both in sight!' },
  amb_third: { who: '{h}', text: 'Do they never run out? Stay close, {c}. Once more.' },
  amb_machine: { who: '{h}', text: 'The whole deep heard that. Something heavy is coming, {c}!' },
  seen_vault: { who: '{h}', text: 'Orc colours, {c}. Nobody posts guards on an empty room.' },
  vault_key: { who: '{h}', text: 'And here is the key. Let us see what was worth all that.' },
  vault_chest: { who: '{h}', text: 'Kings wore this. It still fits like it was made for work.' },
  chasm_crossed: { who: '{h}', text: 'Pilgrims walked here once. In pairs, by the look of the steps.' },
  seen_workshop: { who: '{h}', text: 'This is older than the mountain\'s name.' },
  stone: { who: '{h}', text: 'Light, and nothing in it. So this is how the pilgrims learned, {c}. Our turn.' },
  spoil_seen: { who: '{h}', text: 'Look at its back, {c}. That weapon glows, and it was never made for an orc.' },
  spoil_taken: { who: '{h}', text: 'Whoever carried this before got as far as here. It can come the rest of the way with us.' },
  stones_all: { who: '{h}', text: 'That was the last of the stones. Whoever set them walked in twos as well.' },
};
/** Contextual teaching, shown once as a small prompt. {action} tokens become device glyphs. */
export const HINTS: Record<string, string> = {
  move: '{move} to walk, {look} to look around', sprint: 'Hold {sprint} to run', jump: '{jump} to clear the fallen beam', roll: '{dodge} to roll out of harm\'s way', lantern: '{lantern} raises or shutters the lantern',
  switch: '{switch} to see through {c}\'s eyes', become: '{switch} to go as {c}', back: '{switch} to go on as {h}', ladder: 'Walk into a ladder to climb it. {jump} lets go', recall: 'Hold {command} to call your partner back', command: 'Tap {command}: stay or follow', sense: 'Hold {guard} to use {c}\'s senses',
  combat: '{light} strike, {heavy} heavy strike, {dodge} roll, {guard} guard', lock: '{lock} locks on to an enemy', signature: 'Hold {guard} and press {heavy}: signature attack', heal: '{heal} to drink a draught',
  fly: '{jump} to rise, {dodge} to descend, move to glide', climb: 'Walk into rough timber to climb', leap: 'Sprint and {jump} to make a great leap', dig: '{interact} to dig', approach: 'Stay low with {crouch} to move unseen', waylight: 'Waylights keep your place. Rest at one to recover', wait: '{c} cannot follow here and will wait. Hold {command} to call', distract: '{ability} draws enemies away', archer: 'Arrows can be rolled through with {dodge} or caught on a guard with {guard}',
  aim: 'Hold {guard} to take aim and {light} to loose at the crosshair. Keep {light} held for a harder shot, and go for the head',
  conduit: '{switch} to go as {c}, who can open the core', scent: 'Hold {guard} to see {c}\'s trail to the conduit', strike: '{switch} to go on as {h}. Strike the core while it is open',
  bait: 'A goblin that dances about in the open is not alone. The others squat behind corners near by: go round, or go as {c} and hold {guard} to find them',
  harry: '{heavy} near an enemy: {c} flies in its face, pecks at its eyes from three sides and is gone before it can hit her. {jump} breaks off sooner', harried: 'It has eyes for nobody but {c}: strike as often as you like. Every blow counts for more',
  takedown: '{heavy} while it has not noticed {c}: one pounce brings it down. Crystal takes more than one', spring: 'Get behind it, then {heavy}: {c} leaps onto its back, tears at it and springs away. {jump} lets go sooner', duo: 'While it is after {c}, {heavy} from the side or behind: {h} leaps onto its back, stabs and flips away. {ability} has {c} draw its eye', drag: '{heavy} close to a small enemy: {c} takes it by the neck, hauls it away from {h} and shakes it. {jump} lets go sooner', arm: '{heavy} close to one of the big ones: {c} hangs on to its weapon arm while {h} strikes. {jump} lets go sooner', rage: 'Stunned enemies are {c}\'s: {heavy}, and he flies at them tooth and claw. The big ones he crawls all over. {jump} lets go sooner', raging: 'Stun an enemy and {c} is all over it. Strike on while it cannot strike back', growl: '{ability}: {c} growls, and every enemy near turns round to him. Strike them from behind', pinned: '{c} has it by the arm. Strike while it is held fast', brink: 'Run at the edge, or {jump}, to leap down',
  shield: 'What strikes a raider\'s shield only rings. {heavy} beats it down, or go round it while {c} holds its eye',
  greatbow: 'A long draw, and quite still for it: step out of the line before the arrow is loosed. Stone stops it, and so does another orc. Chase the archer down and the bow has to go',
  spoil: 'Every weapon you take stays yours. Choose the one to fight with under Gear in your pack',
  axes: 'She has thrown an axe and wants it back. Stand by it, or strike while she bends down for it',
  guarded: 'It guards itself. A heavy strike with {heavy} breaks through', counter: 'Stop a blow on your guard, then {light} at once to strike back', chain: '{light} out of a sprint or a roll strikes on the run. {heavy} right after a quick strike sweeps wide',
  stone: 'A pilgrim stone. {interact} calls up an echo of an enemy to practise on. Nothing it does can hurt you',
  n_string: 'Three in a row, {light} {light} {light}: the third strike is the strongest', n_evade: '{dodge} as the blow falls, and it does you no harm', n_guard: 'Hold {guard} facing a blow to stop it', n_veil: 'Hold {guard} to fade from sight, then {light} out of the shadows: one deadly cut',
  n_swing: 'More than one of them: {light}, then {heavy} sweeps wide and takes them all', n_dash: '{light} out of a sprint or a roll, and the run goes into the blow', n_draw: 'Keep {light} held while you take aim: at full draw it hits far harder', n_head: 'Put the crosshair on its head: that does half as much again', n_turned: 'It is after {c} and has its back to you. Strike from behind',
};

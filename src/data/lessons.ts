import type { HeroId } from '../world/entities.ts';
import { COMPANIONS } from './companions.ts';
import { HEROES } from './heroes.ts';
import type { EnemyKind } from '../world/entities.ts';

/** Everything a pair can do that wants learning. What has been done once in earnest, or at a stone, is known from then on. */
export type Deed = 'string' | 'heavy' | 'swing' | 'dash' | 'evade' | 'break' | 'guard' | 'counter' | 'veil' | 'stun' | 'aim' | 'draw' | 'head' | 'signature' | 'duo' | 'joint' | 'turned'
  | 'takedown' | 'drag' | 'arm' | 'spring' | 'rage' | 'harry' | 'call' | 'sense' | 'dig' | 'climb' | 'fly';
export interface MoveDef { id: Deed; who: 'hero' | 'comp'; name: string; /** Glyph tokens, as in the notes. */ keys: string; text: string }

const PAIR: Record<HeroId, { shot: string; shotText: string; third: string; joint: string; hero: Deed[]; comp: Deed[] }> = {
  kael: { shot: 'Bow', shotText: 'With nobody at arm\'s length, hold the guard to take up the bow, and loose at the crosshair.', third: 'Three cuts in a row. The third one bites deepest.', joint: 'While {c} hangs on to one of them it cannot strike back. Every blow counts for more.', hero: ['string', 'heavy', 'swing', 'dash', 'evade', 'guard', 'counter', 'break', 'aim', 'draw', 'head', 'signature', 'turned', 'joint'], comp: ['sense', 'dig', 'call', 'takedown', 'drag', 'arm'] },
  nyra: { shot: 'Throwing knife', shotText: 'With nobody at arm\'s length, hold the veil to take aim, and throw at the crosshair.', third: 'Three cuts in a row. The third one goes all the way round.', joint: 'While {c} is on top of one of them it has no thought for anybody else. Every blow counts for more.', hero: ['string', 'heavy', 'swing', 'dash', 'evade', 'veil', 'break', 'aim', 'draw', 'head', 'signature', 'turned', 'duo'], comp: ['sense', 'climb', 'call', 'takedown', 'spring'] },
  bram: { shot: 'Shield throw', shotText: 'With nobody at arm\'s length, hold the guard to take aim, and hurl the shield at the crosshair. It comes back to his arm.', third: 'Three swings in a row. The third one sends them reeling.', joint: 'While {c} is at it tooth and claw it cannot strike back. Every blow counts for more.', hero: ['string', 'heavy', 'stun', 'swing', 'dash', 'evade', 'guard', 'counter', 'break', 'aim', 'draw', 'head', 'signature', 'turned', 'joint'], comp: ['sense', 'dig', 'call', 'rage'] },
  elara: { shot: 'Spark', shotText: 'Hold the barrier to take aim, and loose at the crosshair.', third: 'Three bolts in a row. The third one splits.', joint: 'While {c} is at its eyes it strikes at the air. Every blow counts for more.', hero: ['string', 'heavy', 'swing', 'dash', 'evade', 'guard', 'counter', 'break', 'aim', 'draw', 'head', 'signature', 'turned', 'joint'], comp: ['sense', 'fly', 'call', 'harry'] },
};

/** The moves of a pair, in the order in which they are best learned. */
export function movesOf(hero: HeroId): MoveDef[] {
  const h = HEROES[hero], c = COMPANIONS[h.companion], q = PAIR[hero], near = hero === 'elara';
  const T: Record<Deed, [string, string, string]> = {
    string: ['Three in a row', '{light} {light} {light}', q.third],
    heavy: ['Heavy strike', '{heavy}', near ? 'A cone of frost. Slow to gather, and it throws back whatever it strikes.' : 'Slow, and worth waiting for. It shakes whoever it hits.'],
    swing: ['Wide strike', '{light} then {heavy}', 'A heavy strike right after a quick one takes in everybody round about.'],
    dash: ['Running strike', '{sprint} then {light}', 'Strike out of a sprint, or straight out of a roll, and the run goes into the blow.'],
    evade: [h.roll.name, '{dodge}', h.roll.text + (h.roll.kind === 'ram' ? '' : ' A blow that lands meanwhile does no harm.')],
    guard: [h.guard.name, '{guard}', h.guard.text],
    counter: ['Counter', '{guard} then {light}', 'Stop a blow, then strike at once, before whoever dealt it has found its feet.'],
    veil: [h.guard.name, '{guard} then {light}', h.guard.text],
    break: ['Through the guard', '{heavy}', 'Something that covers itself turns quick blows aside. A heavy one goes straight through.'],
    stun: ['Knock it silly', '{heavy} {heavy}', 'Heavy blows, one after the other, until it reels and sees stars. Then it is {c}\'s.'],
    aim: [q.shot, '{guard} + {light}', q.shotText], draw: ['Full draw', 'Hold {guard}, hold {light}', 'Keep {light} held until it is drawn all the way. It flies faster and hits far harder.'],
    head: ['At the head', '{guard} + {light}', 'A well-aimed shot at the head does half as much again.'],
    signature: [h.signatureName, 'Hold {guard} + {heavy}', h.signatureText + ' Costs focus, which every hit gives back a little of.'],
    duo: ['Onto its back', '{heavy}', 'While one of the big ones is after {c}, leap onto its back from the side or behind, stab, and flip away.'],
    joint: ['Two against one', '{light} {light} {light}', q.joint],
    turned: ['Behind its back', '{light}', 'Strike from behind while it has eyes for {c} alone.'],
    takedown: ['Unseen', '{crouch} then {heavy}', 'Creep up on something that has not noticed {c}. One pounce brings it down.'],
    drag: ['Drag it away', '{heavy}', 'Close to a small enemy: {c} takes it by the neck, hauls it off and shakes it, then hops clear.'],
    arm: ['By the arm', '{heavy}', 'Close to one of the big ones: {c} hangs on to its weapon arm while {h} strikes, then hops clear.'],
    spring: ['Onto its back', '{heavy}', 'From behind one of the big ones: {c} leaps onto its back, tears at it and springs away.'],
    rage: ['Tooth and claw', '{heavy}', 'Anything that is stunned is {c}\'s. He flies at it, and the big ones he crawls all over.'],
    harry: ['In its face', '{heavy}', '{c} flies at its eyes, pecks from three sides and is gone. Meanwhile it has eyes for nobody else.'],
    call: [c.distract.name, '{ability}', 'Every enemy near turns round to {c}, and turns its back on {h}.'],
    sense: [`${c.name}'s senses`, 'Hold {guard}', 'Shows the way on, what lies hidden, and who is waiting round the corner.'],
    dig: ['Dig', '{interact}', 'Loose earth is a door to {c}.'], climb: ['Climb', 'Walk into rough timber', 'Claws go up where nobody else can.'], fly: ['Fly', '{jump} up, {dodge} down', 'Over the gap, through the window, and back to tell.'],
  };
  const to = (who: 'hero' | 'comp') => (id: Deed): MoveDef => ({ id, who, name: T[id][0], keys: T[id][1], text: T[id][2] });
  return [...q.hero.map(to('hero')), ...q.comp.map(to('comp'))];
}

/** How the echo carries itself: it faces whoever plays; strikes, slowly; covers itself; has not noticed anybody; stands dazed; is a long way off; or minds only the partner of whoever is meant to do it. */
export type EchoMode = 'stand' | 'strike' | 'ward' | 'aside' | 'dazed' | 'far' | 'minds';
export interface Step { deed: Deed; n: number; as: EnemyKind; mode: EchoMode; /** The partner joins in. */ joint?: boolean; /** So many different moves, without being touched. */ mix?: boolean; text?: string }
export interface StoneDef { id: string; /** Where it stands and which way its face looks. */ p: readonly [number, number, number]; yaw: number; /** How far in front of it the echo appears, and how far when it is to be shot at. */ out: number; far?: readonly [number, number, number]; need?: string; title: string; text: string; steps: Record<HeroId, Step[]> }

const S = (deed: Deed, n: number, as: EnemyKind, mode: EchoMode, o: Partial<Step> = {}): Step => ({ deed, n, as, mode, ...o });
const all = (f: (h: HeroId) => Step[]): Record<HeroId, Step[]> => ({ kael: f('kael'), nyra: f('nyra'), bram: f('bram'), elara: f('elara') });
/** The stones, in the order in which they are passed on the way down. */
export const STONES: readonly StoneDef[] = [
  { id: 'stone_hall', p: [6, -1.81, -6.5], yaw: 330, out: 3.5, title: 'First steps', text: 'Strike, strike hard, and do not be there when the answer comes.',
    steps: all(() => [S('string', 1, 'goblin', 'stand'), S('heavy', 1, 'goblin', 'stand'), S('evade', 2, 'goblin', 'strike')]) },
  { id: 'stone_gate', p: [1.4, -3.38, -19], yaw: 330, out: 3.2, title: 'Four feet, two hands', text: 'One of you sees what the other does not.',
    steps: {
      kael: [S('takedown', 1, 'goblin', 'aside'), S('drag', 1, 'goblin', 'stand')], nyra: [S('takedown', 1, 'goblin', 'aside'), S('turned', 2, 'goblin', 'minds', { joint: true })],
      bram: [S('stun', 1, 'goblin', 'stand'), S('rage', 1, 'goblin', 'dazed')], elara: [S('harry', 1, 'goblin', 'stand'), S('joint', 3, 'goblin', 'stand', { joint: true })],
    } },
  { id: 'stone_camp', p: [63.5, -9.93, -44], yaw: 300, out: 3.3, need: 'camp_secured', title: 'The raised hand', text: 'A blow that is stopped is half a blow struck back.',
    steps: all((h) => [...(h === 'nyra' ? [S('veil', 2, 'skitterer', 'stand')] : [S('guard', 2, 'goblin', 'strike'), S('counter', 1, 'goblin', 'strike')]), S('break', 1, 'skitterer', 'ward')]) },
  { id: 'stone_grotto', p: [33, -18.98, -87.5], yaw: 130, out: 3.4, far: [25, -18.9, -86.5], title: 'The far eye', text: 'Most of it is waiting. The rest is letting go.',
    steps: all((h) => [S('aim', 2, 'goblin', 'far'), S('draw', 1, 'goblin', 'far'), S('head', 1, 'goblin', 'far'), S('signature', 1, 'goblin', h === 'bram' ? 'stand' : 'far')]) },
  { id: 'stone_water', p: [11, -22.96, -106], yaw: 300, out: 3.5, title: 'Never in one place', text: 'Water does not stop to strike.',
    steps: all((h) => [S('dash', 1, 'goblin', 'stand'), S('swing', 1, 'goblin', 'stand'), S('call', 1, 'goblin', 'stand'), ...(h === 'nyra' ? [] : [S('turned', 1, 'goblin', 'minds', { joint: true })])]) },
  { id: 'stone_lift', p: [-47, -27.9, -67], yaw: 90, out: 4, title: 'The big ones', text: 'What is too much for one is not too much for two.',
    steps: {
      kael: [S('arm', 1, 'orc', 'stand'), S('joint', 3, 'orc', 'stand', { joint: true })], nyra: [S('spring', 1, 'orc', 'minds', { joint: true }), S('duo', 1, 'orc', 'minds', { joint: true })],
      bram: [S('stun', 1, 'orc', 'stand'), S('joint', 3, 'orc', 'dazed', { joint: true })], elara: [S('evade', 2, 'orc', 'strike'), S('joint', 4, 'orc', 'stand', { joint: true })],
    } },
  { id: 'stone_warden', p: [-47.4, -30.44, -153], yaw: 90, out: 3.2, title: 'Two as one', text: 'Everything the other stones have told you, and not a scratch.',
    steps: all(() => [S('string', 4, 'orc', 'strike', { mix: true, text: 'Land four different moves without being struck' })]) },
];

/** What of a stone is in the way, in the world: the stone itself, and the slab before it. */
export function stoneBoxes(q: StoneDef): { c: [number, number, number]; h: [number, number, number]; yaw: number }[] {
  const yaw = q.yaw * Math.PI / 180, s = Math.sin(yaw), c = Math.cos(yaw), at = (x: number, y: number, z: number): [number, number, number] => [q.p[0] + x * c + z * s, q.p[1] + y, q.p[2] - x * s + z * c];
  return [{ c: at(0, 0.78, -0.02), h: [0.47, 0.78, 0.22], yaw }, { c: at(0.02, 0.05, 0.4), h: [0.57, 0.05, 0.31], yaw }];
}

/** Notes that come back until what they speak of has been done. */
export const NOTES: Record<string, readonly Deed[]> = {
  combat: ['string', 'heavy', 'evade'], signature: ['signature'], aim: ['aim'], chain: ['dash', 'swing'], distract: ['call'], growl: ['call'], guarded: ['break'], counter: ['counter'], takedown: ['takedown'], drag: ['drag'], arm: ['arm'], spring: ['spring'], duo: ['duo'], rage: ['rage'], harry: ['harry'],
  raging: ['joint'], pinned: ['joint'], harried: ['joint'], sense: ['sense'], dig: ['dig'], climb: ['climb'], fly: ['fly'],
  n_string: ['string'], n_evade: ['evade'], n_guard: ['guard'], n_veil: ['veil'], n_swing: ['swing'], n_dash: ['dash'], n_draw: ['draw'], n_head: ['head'], n_turned: ['turned'],
};

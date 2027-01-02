import { SPOILS } from './spoils.ts';

export interface ItemDef { id: string; name: string; text: string; kind: 'consumable' | 'material' | 'charm' | 'key' | 'gear'; icon: string; max?: number; effect?: Partial<Record<'hp' | 'stamina' | 'focus' | 'damage' | 'companion' | 'armor', number>> }
const D = (d: ItemDef): ItemDef => d;
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  D({ id: 'draught', name: 'Emberroot draught', text: 'Restores 45% health to the one who drinks it.', kind: 'consumable', icon: 'draught', max: 6 }),
  D({ id: 'ore', name: 'Lodestone ore', text: 'Dense mountain iron. Hesta can work it.', kind: 'material', icon: 'ore' }),
  D({ id: 'glowquartz', name: 'Glowquartz', text: 'Still warm. Still faintly singing.', kind: 'material', icon: 'crystal' }),
  D({ id: 'bronze', name: 'Old-kingdom bronze', text: 'Metal nobody living knows how to pour.', kind: 'material', icon: 'gear' }),
  D({ id: 'ironwood', name: 'Ironwood heart', text: 'A mine prop older than the mine.', kind: 'material', icon: 'wood' }),
  D({ id: 'lore_tag', name: "Shift captain's tag", text: 'Seventeen names. Three are crossed out in charcoal.', kind: 'key', icon: 'tag' }),
  D({ id: 'relic_moon', name: 'Moon sigil', text: 'A charm of the old people. Stamina returns 30% faster.', kind: 'charm', icon: 'moon', effect: { stamina: 0.3 } }),
  D({ id: 'relic_sun', name: 'Sun sigil', text: 'A charm of the old people. 25 more health.', kind: 'charm', icon: 'sun', effect: { hp: 25 } }),
  D({ id: 'relic_star', name: 'Star sigil', text: 'A charm of the old people. Hits restore focus twice as fast.', kind: 'charm', icon: 'star', effect: { focus: 1 } }),
  D({ id: 'relic_cord', name: "Pilgrims' cord", text: 'Two strands, one knot. 10% heavier blows from both of you.', kind: 'charm', icon: 'moves', effect: { damage: 0.1, companion: 0.1 } }),
  D({ id: 'den_token', name: 'Kindred charm', text: 'Worn by your companion: 40% stronger strikes, and they rise twice as quickly when downed.', kind: 'gear', icon: 'paw', effect: { companion: 0.4 } }),
  D({ id: 'heartstone', name: "The Warden's heart", text: 'A bronze and crystal device. It beats, very slowly.', kind: 'key', icon: 'heart' }),
  D({ id: 'vault_key', name: 'Vault key', text: 'Cut from an orc\'s belt. It opens the gate the two of them were guarding.', kind: 'key', icon: 'key' }),
  D({ id: 'war_belt', name: 'Belt of the Deep Kings', text: 'Gold plates on old hide, with loops for two more draughts. 35 more health and 15% heavier blows.', kind: 'gear', icon: 'belt', effect: { hp: 35, damage: 0.15 } }),
  D({ id: 'mantle', name: 'Warden-bronze mantle', text: 'Forged from what the guardian left behind. Absorbs 12% of all damage.', kind: 'gear', icon: 'mantle', effect: { armor: 0.12 } }),
  D({ id: 'spoil_ember', name: 'Cinder weapon', text: SPOILS.ember.power, kind: 'gear', icon: 'weapon', max: 1, effect: { damage: 0.12 } }),
  D({ id: 'spoil_red', name: 'Redfang weapon', text: SPOILS.red.power, kind: 'gear', icon: 'weapon', max: 1, effect: { damage: 0.1 } }),
  D({ id: 'spoil_storm', name: 'Storm weapon', text: SPOILS.storm.power, kind: 'gear', icon: 'weapon', max: 1, effect: { damage: 0.14 } }),
  D({ id: 'spoil_pit', name: 'Weapon of the Pit', text: SPOILS.pit.power, kind: 'gear', icon: 'weapon', max: 1, effect: { damage: 0.22 } }),
  D({ id: 'weapon_t2', name: 'Reforged weapon', text: 'Hesta reworked your weapon: 35% more damage and a brighter edge. Whatever you take from an orc gets the same edge.', kind: 'gear', icon: 'weapon', effect: { damage: 0.35 } }),
].map((d) => [d.id, d]));
/** What lies in the chest behind the two guards: the belt, and everything Hesta needs to reforge a weapon. */
export const VAULT: readonly (readonly [string, number])[] = [['ore', 6], ['glowquartz', 3], ['war_belt', 1], ['draught', 3]];
export const RECIPES = {
  weapon_t2: { name: 'Reforge weapon', cost: { ore: 6, glowquartz: 3 } as Record<string, number>, text: '35% more damage' },
  draught: { name: 'Brew emberroot draught', cost: { glowquartz: 1 } as Record<string, number>, text: 'Restores 45% health' },
} as const;
/** Experience needed to reach each level. Each level grants 8 health and 5% damage to both partners. */
export const LEVELS = [0, 60, 150, 280, 460, 700];

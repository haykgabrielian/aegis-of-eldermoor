import type { DamageType } from './towers';

export type EnemyId = 'goblin' | 'skeleton' | 'orc' | 'knight' | 'troll' | 'dragon' | 'boss';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  desc: string;
  hp: number;
  speed: number;
  gold: number;
  /** Castle health removed when it gets through. */
  damage: number;
  /** Fraction of physical and explosive damage blocked. */
  armor: number;
  resist: Partial<Record<DamageType, number>>;
  flying: boolean;
  /** Visual scale and hit radius. */
  scale: number;
  radius: number;
  height: number;
  /** Walk cycle speed (radians per unit travelled). */
  stride: number;
  /** How strongly slows and freezes apply (1 = full). */
  chill: number;
  regen: number;
  traits: string[];
  cap: number;
}

export const ENEMY_ORDER: EnemyId[] = ['goblin', 'skeleton', 'orc', 'knight', 'troll', 'dragon', 'boss'];

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  goblin: {
    id: 'goblin', name: 'Scavenger', desc: 'Quick, wiry dune runners. Fragile alone, dangerous in swarms.',
    hp: 42, speed: 4.3, gold: 6, damage: 1, armor: 0, resist: {}, flying: false,
    scale: 0.62, radius: 0.5, height: 1.25, stride: 5.2, chill: 1, regen: 0,
    traits: ['Fast', 'Weak'], cap: 90,
  },
  skeleton: {
    id: 'skeleton', name: 'Husk', desc: 'Sun-bleached bones that still walk. Bolts slip through, poison finds nothing to rot.',
    hp: 90, speed: 3.0, gold: 9, damage: 1, armor: 0, resist: { poison: 0.25, physical: 0.75, explosive: 1.5, magic: 1.2 }, flying: false,
    scale: 0.92, radius: 0.55, height: 1.8, stride: 3.6, chill: 1, regen: 0,
    traits: ['Resists poison', 'Weak to explosives'], cap: 70,
  },
  orc: {
    id: 'orc', name: 'Marauder', desc: 'Sun-hardened raider. Slow but soaks up punishment.',
    hp: 240, speed: 2.1, gold: 16, damage: 2, armor: 0.15, resist: { poison: 1.2 }, flying: false,
    scale: 1.08, radius: 0.75, height: 2.1, stride: 2.9, chill: 1, regen: 0,
    traits: ['Tough', 'Weak to poison'], cap: 60,
  },
  knight: {
    id: 'knight', name: 'Ironclad', desc: 'Plate armor turns aside bolts and shrapnel. Vulnerable to arcane and lightning.',
    hp: 330, speed: 2.25, gold: 24, damage: 2, armor: 0.6, resist: { lightning: 1.6, magic: 1.2, poison: 0.8 }, flying: false,
    scale: 1.02, radius: 0.7, height: 2.1, stride: 3.1, chill: 1, regen: 0,
    traits: ['Heavy armor', 'Weak to lightning'], cap: 50,
  },
  troll: {
    id: 'troll', name: 'Colossus', desc: 'A lumbering sandstone giant that knits itself back together unless poisoned.',
    hp: 1150, speed: 1.85, gold: 48, damage: 4, armor: 0.1, resist: { poison: 1.5, frost: 0.7 }, flying: false,
    scale: 1.75, radius: 1.2, height: 3.5, stride: 1.7, chill: 0.6, regen: 0.012,
    traits: ['Regenerates', 'Weak to poison', 'Resists chill'], cap: 28,
  },
  dragon: {
    id: 'dragon', name: 'Sand Wyvern', desc: 'Ignores the road and soars straight for the citadel. Cannons and poison cannot reach it.',
    hp: 390, speed: 2.8, gold: 55, damage: 1, armor: 0.1, resist: { frost: 1.6, magic: 0.85 }, flying: true,
    scale: 1.25, radius: 1.5, height: 1.6, stride: 2.3, chill: 1, regen: 0,
    traits: ['Flying', 'Weak to frost'], cap: 28,
  },
  boss: {
    id: 'boss', name: 'Dread Warlord', desc: 'Rallies nearby troops, stuns towers with a ground slam and summons reinforcements as he weakens.',
    hp: 3000, speed: 1.45, gold: 400, damage: 6, armor: 0.3, resist: { poison: 0.6, frost: 0.8 }, flying: false,
    scale: 2.7, radius: 1.8, height: 5.2, stride: 1.25, chill: 0.3, regen: 0,
    traits: ['War cry', 'Tower stun', 'Summons', 'Immune to freeze'], cap: 3,
  },
};

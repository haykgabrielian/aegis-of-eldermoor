import type { DamageType } from './towers';

export type EnemyId = 'stag' | 'vishap' | 'behemoth' | 'goblin' | 'skeleton' | 'orc' | 'knight' | 'troll' | 'dragon' | 'shaman' | 'bearer' | 'bat' | 'boss' | 'wyrm' | 'treant' | 'giant' | 'titan' | 'lich' | 'roc' | 'infernal' | 'herald' | 'golem' | 'kraken' | 'nhang' | 'dev';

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
  /** Size of the model. Looks only: change `height` with it so bars and shots line up. */
  scale: number;
  /** Hit size for splash and shots. Part of the balance, so it does not follow `scale`. */
  radius: number;
  height: number;
  /** Walk cycle speed (radians per unit travelled). */
  stride: number;
  /** How strongly slows and freezes apply (1 = full). */
  chill: number;
  regen: number;
  traits: string[];
  cap: number;
  /** Bosses get the big health bar, cannot be frozen or staggered, and run their own ability script. */
  boss?: boolean;
  /** Heals allies within 7 by this share of their health every 3 s. */
  heal?: number;
  /** Allies within 6 take this much less damage while it lives (0.35 = 35% less). */
  guard?: number;
  /** Strikes the nearest tower within 6.5: once every `every` seconds, at most `hits` times in its life. */
  raid?: { every: number; hits: number };
}

/** The Dev's heads in the order they fall. Each halves its two kinds of damage while it stands; the last falls with him. */
export const DEV_HEADS: [name: string, wards: DamageType[]][] = [
  ['Iron head', ['physical', 'explosive']], ['Witch head', ['magic', 'lightning']], ['Horned head', ['frost', 'poison']],
];

export const ENEMY_ORDER: EnemyId[] = ['goblin', 'skeleton', 'orc', 'knight', 'troll', 'dragon', 'shaman', 'bearer', 'bat', 'boss', 'wyrm', 'stag', 'treant', 'giant', 'titan', 'lich', 'roc', 'infernal', 'golem', 'kraken', 'herald', 'vishap', 'nhang', 'dev', 'behemoth'];

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  goblin: {
    id: 'goblin', name: 'Scavenger', desc: 'Quick, wiry dune runners. Fragile alone, dangerous in swarms.',
    hp: 42, speed: 4.3, gold: 6, damage: 1, armor: 0, resist: {}, flying: false,
    scale: 0.95, radius: 0.5, height: 1.9, stride: 3.4, chill: 1, regen: 0,
    traits: ['Fast', 'Weak'], cap: 90,
  },
  skeleton: {
    id: 'skeleton', name: 'Husk', desc: 'Sun-bleached bones that still walk. Bolts slip through, poison finds nothing to rot.',
    hp: 90, speed: 3.0, gold: 9, damage: 1, armor: 0, resist: { poison: 0.25, physical: 0.75, explosive: 1.5, magic: 1.2 }, flying: false,
    scale: 1.25, radius: 0.55, height: 2.45, stride: 2.65, chill: 1, regen: 0,
    traits: ['Resists poison', 'Weak to explosives'], cap: 70,
  },
  orc: {
    id: 'orc', name: 'Marauder', desc: 'Sun-hardened raider. Slow but soaks up punishment, and from wave 8 it swings at the nearest tower unless it is chilled.',
    hp: 240, speed: 2.1, gold: 16, damage: 2, armor: 0.15, resist: { poison: 1.2 }, flying: false,
    scale: 1.45, radius: 0.75, height: 2.8, stride: 2.15, chill: 1, regen: 0,
    traits: ['Tough', 'Weak to poison', 'Strikes towers'], cap: 60, raid: { every: 6, hits: 3 },
  },
  knight: {
    id: 'knight', name: 'Ironclad', desc: 'Plate armor turns aside bolts and shrapnel. Vulnerable to arcane and lightning.',
    hp: 330, speed: 2.25, gold: 24, damage: 2, armor: 0.6, resist: { lightning: 1.6, magic: 1.2, poison: 0.8 }, flying: false,
    scale: 1.38, radius: 0.7, height: 2.85, stride: 2.3, chill: 1, regen: 0,
    traits: ['Heavy armor', 'Weak to lightning'], cap: 50,
  },
  troll: {
    id: 'troll', name: 'Colossus', desc: 'A lumbering sandstone giant that knits itself back together unless poisoned.',
    hp: 1150, speed: 1.85, gold: 48, damage: 4, armor: 0.1, resist: { poison: 1.5, frost: 0.7 }, flying: false,
    scale: 1.9, radius: 1.2, height: 3.8, stride: 1.55, chill: 0.6, regen: 0.012,
    traits: ['Regenerates', 'Weak to poison', 'Resists chill', 'Smashes towers'], cap: 28, raid: { every: 6, hits: 5 },
  },
  dragon: {
    id: 'dragon', name: 'Sand Wyvern', desc: 'Ignores the road and soars straight for the citadel. Cannons and poison cannot reach it.',
    hp: 390, speed: 2.8, gold: 55, damage: 1, armor: 0.1, resist: { frost: 1.6, magic: 0.85 }, flying: true,
    scale: 1.5, radius: 1.5, height: 1.6, stride: 2.3, chill: 1, regen: 0,
    traits: ['Flying', 'Weak to frost'], cap: 28,
  },
  shaman: {
    id: 'shaman', name: 'Shaman', desc: 'A masked healer who walks in the middle of the pack. Every few seconds it mends everything around it. Kill it first.',
    hp: 80, speed: 2.0, gold: 16, damage: 1, armor: 0, resist: { magic: 0.8, physical: 1.15 }, flying: false,
    scale: 1.32, radius: 0.7, height: 2.9, stride: 1.65, chill: 1, regen: 0, heal: 0.07,
    traits: ['Heals allies', 'Fragile', 'Resists arcane'], cap: 20,
  },
  bearer: {
    id: 'bearer', name: 'Shield Bearer', desc: 'Carries a ward-shield that covers the troops around it: while it lives they take a third less damage. Armored, but lightning finds the gaps.',
    hp: 170, speed: 1.7, gold: 20, damage: 1, armor: 0.35, resist: { lightning: 1.35, magic: 1.15, poison: 0.8 }, flying: false,
    scale: 1.5, radius: 0.85, height: 3.1, stride: 1.6, chill: 0.9, regen: 0, guard: 0.35,
    traits: ['Shields allies', 'Armored', 'Weak to lightning'], cap: 20,
  },
  bat: {
    id: 'bat', name: 'Bat Swarm', desc: 'Dozens of small, fast flyers that head straight for the citadel together. One arrow at a time will not stop them; chains and frost will.',
    hp: 24, speed: 4.2, gold: 3, damage: 1, armor: 0, resist: { lightning: 1.3, frost: 1.2 }, flying: true,
    scale: 0.8, radius: 0.5, height: 1.0, stride: 1, chill: 1, regen: 0,
    traits: ['Flying', 'Swarm', 'Fast', 'Weak to lightning'], cap: 70,
  },
  boss: {
    id: 'boss', name: 'Dread Warlord', desc: 'Rallies nearby troops, stuns towers with a ground slam and summons reinforcements as he weakens.',
    hp: 3000, speed: 1.45, gold: 400, damage: 6, armor: 0.3, resist: { poison: 0.6, frost: 0.8 }, flying: false,
    scale: 2.7, radius: 1.8, height: 5.2, stride: 1.25, chill: 0.3, regen: 0,
    traits: ['War cry', 'Tower stun', 'Summons', 'Immune to freeze'], cap: 3, boss: true,
  },
  // ---- realm guardians: one per realm, met on the final wave
  wyrm: {
    id: 'wyrm', name: 'Dune Wyrm', desc: 'A horned serpent of the deep sand. It dives under the dunes where nothing can touch it, then erupts further down the road with scavengers in its wake.',
    hp: 2500, speed: 1.6, gold: 450, damage: 6, armor: 0.2, resist: { frost: 1.3, poison: 0.8 }, flying: false,
    scale: 1.7, radius: 1.9, height: 4.6, stride: 1.5, chill: 0.3, regen: 0,
    traits: ['Burrows', 'Untargetable underground', 'Summons', 'Immune to freeze'], cap: 2, boss: true,
  },
  stag: {
    id: 'stag', name: 'Blossom Stag', desc: 'The old spirit of the orchards, wearing a flowering tree for antlers. When it tosses its head, a storm of petals hides the road from every tower around it.',
    hp: 3100, speed: 1.45, gold: 450, damage: 6, armor: 0.2, resist: { explosive: 1.2, poison: 0.8 }, flying: false,
    scale: 2.3, radius: 1.9, height: 6.4, stride: 1.3, chill: 0.3, regen: 0,
    traits: ['Petal storm', 'Shortens tower range', 'Weak to explosives', 'Immune to freeze'], cap: 2, boss: true,
  },
  treant: {
    id: 'treant', name: 'Antari Hska', desc: 'The oldest tree of the jungle, walking. It binds nearby towers in vines and regrows its bark, unless poison rots it.',
    hp: 3300, speed: 1.3, gold: 450, damage: 6, armor: 0.4, resist: { poison: 1.35, lightning: 0.8, frost: 0.9 }, flying: false,
    scale: 2.5, radius: 1.9, height: 6.0, stride: 1.2, chill: 0.3, regen: 0.004,
    traits: ['Entangles towers', 'Regrows', 'Thick bark', 'Immune to freeze'], cap: 2, boss: true,
  },
  giant: {
    id: 'giant', name: 'Frost Giant', desc: 'Winter given legs. Towers near it fire slower, it hurls ice at your strongest tower, and cold cannot slow it at all.',
    hp: 3100, speed: 1.35, gold: 450, damage: 6, armor: 0.25, resist: { frost: 0.25, magic: 1.25, explosive: 1.15 }, flying: false,
    scale: 2.8, radius: 1.9, height: 6.4, stride: 1.2, chill: 0, regen: 0,
    traits: ['Chilling aura', 'Freezes a tower', 'Immune to slow', 'Weak to arcane'], cap: 2, boss: true,
  },
  titan: {
    id: 'titan', name: 'Rockslide Titan', desc: 'A piece of the canyon wall that stood up. It hurls boulders that bury a tower for a long while, and bolts and shells barely chip it.',
    hp: 3200, speed: 1.25, gold: 450, damage: 6, armor: 0.5, resist: { magic: 1.3, lightning: 1.15, poison: 0.7 }, flying: false,
    scale: 2.7, radius: 2.0, height: 6.2, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Buries towers', 'Stone hide', 'Weak to arcane', 'Immune to freeze'], cap: 2, boss: true,
  },
  lich: {
    id: 'lich', name: 'Lich King', desc: 'The crowned dead of Tsopk. He keeps raising husks from the graves beside the road and drinks strength from every one that falls near him.',
    hp: 2600, speed: 1.35, gold: 450, damage: 6, armor: 0.1, resist: { poison: 0.4, physical: 0.8, explosive: 1.3, magic: 1.15 }, flying: false,
    scale: 2.3, radius: 1.7, height: 5.6, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Raises husks', 'Feeds on the fallen', 'Resists poison', 'Immune to freeze'], cap: 2, boss: true,
  },
  roc: {
    id: 'roc', name: 'Storm Roc', desc: 'A thunderbird the size of a tower. It flies straight for the citadel, its gales blow arrows aside, and wyverns answer its call.',
    hp: 800, speed: 0.95, gold: 450, damage: 6, armor: 0, resist: { frost: 1.3, lightning: 0.75 }, flying: true,
    scale: 1.9, radius: 2.4, height: 2.6, stride: 1, chill: 0.3, regen: 0,
    traits: ['Flying', 'Gale deflects arrows', 'Calls wyverns', 'Weak to frost'], cap: 2, boss: true,
  },
  infernal: {
    id: 'infernal', name: 'Infernal Lord', desc: 'A furnace in the shape of a king. Everything marching near him runs hot and fast, and his eruptions knock out the towers around him.',
    hp: 3000, speed: 1.3, gold: 450, damage: 6, armor: 0.3, resist: { frost: 1.35, explosive: 0.6, poison: 0.8 }, flying: false,
    scale: 2.6, radius: 1.9, height: 6.2, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Hastening aura', 'Eruption stuns towers', 'Weak to frost', 'Immune to freeze'], cap: 2, boss: true,
  },
  herald: {
    id: 'herald', name: 'Void Herald', desc: 'A robed thing from between the stars. It tears rifts ahead of itself that pour troops onto the road, and steps through space when badly hurt.',
    hp: 2700, speed: 1.3, gold: 450, damage: 6, armor: 0.15, resist: { magic: 0.6, lightning: 1.25, physical: 1.1 }, flying: false,
    scale: 2.4, radius: 1.7, height: 5.8, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Opens rifts', 'Blinks forward', 'Resists arcane', 'Immune to freeze'], cap: 2, boss: true,
  },
  golem: {
    id: 'golem', name: 'Crystal Golem', desc: 'A stone heart grown over with living crystal. The shell turns aside half of every blow until it breaks, and then the thing inside runs.',
    hp: 2900, speed: 1.15, gold: 450, damage: 6, armor: 0.3, resist: { explosive: 1.3, magic: 0.8, lightning: 0.85 }, flying: false,
    scale: 2.7, radius: 2.0, height: 6.2, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Crystal shell', 'Charges when cracked', 'Weak to explosives', 'Immune to freeze'], cap: 2, boss: true,
  },
  nhang: {
    id: 'nhang', name: 'Salt Nhang', desc: 'A river monster of the old tales, grown huge in the salt lake. A crust of salt stops almost every blow until enough hits crack it, and soon it grows back.',
    hp: 3050, speed: 1.3, gold: 450, damage: 6, armor: 0.15, resist: { lightning: 1.2, frost: 0.85 }, flying: false,
    scale: 2.4, radius: 2.0, height: 5.4, stride: 1.3, chill: 0.3, regen: 0,
    traits: ['Salt crust', 'Crust grows back', 'Weak to fast towers', 'Immune to freeze'], cap: 2, boss: true,
  },
  dev: {
    id: 'dev', name: 'Three-Headed Dev', desc: 'The giant of Armenian folk tales. The iron head shrugs off arrows and shells, the witch head magic and lightning, the horned head frost and poison. The first two fall as it is hurt.',
    hp: 3050, speed: 1.2, gold: 450, damage: 6, armor: 0.1, resist: {}, flying: false,
    scale: 2.6, radius: 2.0, height: 6.6, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Three heads', 'Each head halves two damage types', 'Stuns towers when a head falls', 'Immune to freeze'], cap: 2, boss: true,
  },
  behemoth: {
    id: 'behemoth', name: 'Behemoth', desc: 'The beast too big for the Ark. It swam the flood instead, and still carries it: every heavy step throws up a wave that soaks the towers around it.',
    hp: 3000, speed: 1.25, gold: 450, damage: 6, armor: 0.25, resist: { lightning: 1.3, frost: 0.8, physical: 0.9 }, flying: false,
    scale: 2.5, radius: 2.1, height: 5.6, stride: 1.15, chill: 0.3, regen: 0,
    traits: ['Flood waves', 'Soaked towers fire slowly', 'Weak to lightning', 'Immune to freeze'], cap: 2, boss: true,
  },
  vishap: {
    id: 'vishap', name: 'Storm Vishap', desc: 'The thunder-dragon of the old mountain tales. It calls lightning down on the highest tower near it, and the bolt leaps to every tower standing close by.',
    hp: 2800, speed: 1.35, gold: 450, damage: 6, armor: 0.25, resist: { lightning: 0.4, frost: 1.25 }, flying: false,
    scale: 2.4, radius: 2.0, height: 6.0, stride: 1.25, chill: 0.3, regen: 0,
    traits: ['Calls lightning', 'Strikes high towers', 'Bolts leap', 'Resists lightning', 'Immune to freeze'], cap: 2, boss: true,
  },
  kraken: {
    id: 'kraken', name: 'Kraken', desc: 'The terror of the isles, hauled up onto the road. Its tentacles drag the nearest towers under, and arrows slide off its hide.',
    hp: 2900, speed: 1.3, gold: 450, damage: 6, armor: 0.15, resist: { lightning: 1.35, physical: 0.85, frost: 0.9 }, flying: false,
    scale: 2.5, radius: 2.0, height: 6.6, stride: 1.2, chill: 0.3, regen: 0,
    traits: ['Drags towers under', 'Slippery hide', 'Weak to lightning', 'Immune to freeze'], cap: 2, boss: true,
  },
};

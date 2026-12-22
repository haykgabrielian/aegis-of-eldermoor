export type DamageType = 'physical' | 'explosive' | 'frost' | 'magic' | 'poison' | 'lightning';
export type TowerId = 'archer' | 'cannon' | 'ice' | 'magic' | 'poison' | 'lightning' | 'banner';
export type Priority = 'first' | 'last' | 'strong' | 'weak';

export interface TowerLevel {
  /** Cost to build (level 1) or to upgrade to this level. */
  cost: number;
  damage: number;
  range: number;
  cooldown: number;
  splash?: number;
  slow?: number;
  slowTime?: number;
  freezeTime?: number;
  dot?: number;
  dotTime?: number;
  chains?: number;
  /** Support towers: fire-rate and damage bonus given to towers in range (0.15 = +15%). */
  haste?: number;
  power?: number;
  note: string;
}

export interface TowerDef {
  id: TowerId;
  name: string;
  role: string;
  desc: string;
  damageType: DamageType;
  hitsAir: boolean;
  hitsGround: boolean;
  color: string;
  hotkey: string;
  /** Does not attack; empowers other towers in range. */
  support?: boolean;
  levels: [TowerLevel, TowerLevel, TowerLevel];
}

export const TOWER_ORDER: TowerId[] = ['archer', 'cannon', 'ice', 'magic', 'poison', 'lightning', 'banner'];

export const TOWERS = {
  archer: {
    id: 'archer', name: 'Archer Tower', role: 'Rapid single target',
    desc: 'Fast ballista bolts with the longest reach. Reliable against air and ground, blunted by heavy armor.',
    damageType: 'physical', hitsAir: true, hitsGround: true, color: '#d9a35a', hotkey: '1',
    levels: [
      { cost: 70, damage: 13, range: 15, cooldown: 0.58, note: 'Long range, hits air' },
      { cost: 65, damage: 22, range: 16.5, cooldown: 0.5, note: 'Hardened bolts, faster reload' },
      { cost: 130, damage: 35, range: 18, cooldown: 0.42, note: 'Master marksmen: every 4th bolt pierces armor for double damage' },
    ],
  },
  cannon: {
    id: 'cannon', name: 'Cannon Tower', role: 'Explosive area damage',
    desc: 'Lobs heavy shells that blast every ground enemy near the impact. Slow to reload and cannot aim at the sky.',
    damageType: 'explosive', hitsAir: false, hitsGround: true, color: '#b9bcc4', hotkey: '2',
    levels: [
      { cost: 120, damage: 48, range: 12, cooldown: 1.8, splash: 3.3, note: 'Area blast, ground only' },
      { cost: 105, damage: 88, range: 13, cooldown: 1.65, splash: 3.8, note: 'Bigger shells, wider blast' },
      { cost: 190, damage: 155, range: 14, cooldown: 1.45, splash: 4.4, note: 'Siege mortar: blasts stagger enemies briefly' },
    ],
  },
  ice: {
    id: 'ice', name: 'Ice Tower', role: 'Slow and freeze',
    desc: 'Frost shards chill everything near the target. Every fourth attack releases a nova that freezes all enemies in range.',
    damageType: 'frost', hitsAir: true, hitsGround: true, color: '#7fd6ff', hotkey: '3',
    levels: [
      { cost: 100, damage: 8, range: 10, cooldown: 1.3, splash: 2.6, slow: 0.35, slowTime: 2.2, freezeTime: 0.9, note: 'Slows 35%, freezing nova' },
      { cost: 90, damage: 14, range: 11, cooldown: 1.2, splash: 3.0, slow: 0.45, slowTime: 2.6, freezeTime: 1.2, note: 'Slows 45%, longer freeze' },
      { cost: 160, damage: 24, range: 12, cooldown: 1.05, splash: 3.4, slow: 0.55, slowTime: 3.0, freezeTime: 1.6, note: 'Slows 55%, frozen enemies take +25% damage' },
    ],
  },
  magic: {
    id: 'magic', name: 'Magic Tower', role: 'High arcane damage',
    desc: 'Hurls seeking orbs of arcane energy that ignore armor entirely. Ideal against ironclads, colossi and bosses.',
    damageType: 'magic', hitsAir: true, hitsGround: true, color: '#c77dff', hotkey: '4',
    levels: [
      { cost: 160, damage: 72, range: 13, cooldown: 1.6, note: 'Ignores armor' },
      { cost: 140, damage: 130, range: 14, cooldown: 1.5, note: 'Empowered orbs' },
      { cost: 240, damage: 225, range: 15, cooldown: 1.35, splash: 2.2, note: 'Arcane burst: orbs detonate for 40% splash' },
    ],
  },
  poison: {
    id: 'poison', name: 'Poison Tower', role: 'Damage over time',
    desc: 'Flings flasks that burst into lingering toxic clouds. Everything walking through is poisoned. Halts colossus regeneration.',
    damageType: 'poison', hitsAir: false, hitsGround: true, color: '#8be04e', hotkey: '5',
    levels: [
      { cost: 130, damage: 6, range: 11, cooldown: 1.9, splash: 3.0, dot: 11, dotTime: 4, note: '11 poison/sec for 4s, ground only' },
      { cost: 115, damage: 10, range: 12, cooldown: 1.8, splash: 3.4, dot: 20, dotTime: 4.5, note: '20 poison/sec, larger cloud' },
      { cost: 200, damage: 16, range: 13, cooldown: 1.65, splash: 3.9, dot: 34, dotTime: 5, note: '34 poison/sec, poisoned enemies move 15% slower' },
    ],
  },
  lightning: {
    id: 'lightning', name: 'Lightning Tower', role: 'Chain lightning',
    desc: 'Strikes instantly and arcs between nearby enemies. Devastating against ironclads.',
    damageType: 'lightning', hitsAir: true, hitsGround: true, color: '#7fe9ff', hotkey: '6',
    levels: [
      { cost: 200, damage: 42, range: 11, cooldown: 1.1, chains: 3, note: 'Arcs to 3 enemies' },
      { cost: 170, damage: 68, range: 12, cooldown: 1.0, chains: 4, note: 'Arcs to 4 enemies' },
      { cost: 290, damage: 104, range: 13, cooldown: 0.9, chains: 6, note: 'Storm coil: arcs to 6, no damage falloff' },
    ],
  },
} as Record<TowerId, TowerDef>;

TOWERS.banner = {
  id: 'banner', name: 'War Banner', role: 'Empowers nearby towers',
  desc: 'Does not attack. Every tower inside its circle fires faster, so plant it where your best towers stand together. Banners do not stack.',
  damageType: 'physical', hitsAir: false, hitsGround: false, color: '#ff8a5a', hotkey: '7', support: true,
  levels: [
    { cost: 120, damage: 0, range: 14, cooldown: 1, haste: 0.2, note: 'Towers in range fire 20% faster' },
    { cost: 110, damage: 0, range: 16, cooldown: 1, haste: 0.3, note: 'Wider circle, 30% faster' },
    { cost: 200, damage: 0, range: 18, cooldown: 1, haste: 0.4, power: 0.15, note: 'Royal standard: 40% faster and +15% damage' },
  ],
};

export const PRIORITIES: { id: Priority; label: string; tip: string }[] = [
  { id: 'first', label: 'First', tip: 'Closest to the castle' },
  { id: 'last', label: 'Last', tip: 'Furthest from the castle' },
  { id: 'strong', label: 'Strong', tip: 'Highest health' },
  { id: 'weak', label: 'Weak', tip: 'Lowest health' },
];

export const SELL_REFUND = 0.7;

export const DMG_COLORS: Record<DamageType, string> = {
  physical: '#f2e6c8', explosive: '#ffb05a', frost: '#9fe4ff', magic: '#dba2ff', poison: '#a6f063', lightning: '#9ff5ff',
};

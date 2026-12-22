import type { EnemyId } from './enemies';

export interface WaveGroup {
  type: EnemyId;
  count: number;
  /** Seconds between spawns in this group. */
  gap: number;
  /** Seconds after wave start before the group begins. */
  delay?: number;
  /** Extra health multiplier for this group. */
  hp?: number;
}

export interface WaveDef {
  name: string;
  special?: 'swarm' | 'boss' | 'air' | 'final';
  hint?: string;
  groups: WaveGroup[];
}

const g = (type: EnemyId, count: number, gap: number, delay = 0, hp = 1): WaveGroup => ({ type, count, gap, delay, hp });

export const WAVES: WaveDef[] = [
  { name: 'Scouting Party', groups: [g('goblin', 8, 1.2)] },
  { name: 'Raiders', groups: [g('goblin', 14, 0.9)] },
  { name: 'Rattling Bones', groups: [g('skeleton', 7, 1.4), g('goblin', 8, 0.8, 7)] },
  { name: 'The First Brutes', groups: [g('skeleton', 10, 1.2), g('orc', 3, 2.6, 5)] },
  {
    name: 'Scavenger Stampede', special: 'swarm', hint: 'A flood of scavengers. Area damage and slows shine here.',
    groups: [g('goblin', 22, 0.38), g('goblin', 22, 0.34, 12), g('orc', 4, 2.0, 6)],
  },
  { name: 'Marauder Warband', groups: [g('orc', 7, 2.0), g('skeleton', 10, 1.0, 4)] },
  { name: 'Steel on the Road', hint: 'Ironclads shrug off bolts and shells.', groups: [g('knight', 4, 2.8), g('goblin', 14, 0.6, 3), g('skeleton', 6, 1.2, 10)] },
  { name: 'Wings on the Horizon', hint: 'Wyverns fly straight to the citadel. Cannons and poison cannot hit them.', groups: [g('orc', 8, 1.8), g('dragon', 2, 5, 6)] },
  { name: 'The Mountain Walks', hint: 'Colossi regenerate unless poisoned.', groups: [g('troll', 1, 1), g('knight', 6, 2.2, 3), g('skeleton', 12, 0.9, 8)] },
  {
    name: 'The Warlord Arrives', special: 'boss', hint: 'The Dread Warlord stuns nearby towers and rallies his troops.',
    groups: [g('orc', 6, 1.6), g('boss', 1, 1, 8), g('goblin', 14, 0.7, 12), g('knight', 4, 2.5, 20)],
  },
  { name: 'Bones and Blades', groups: [g('skeleton', 18, 0.7), g('knight', 7, 2.0, 5), g('dragon', 3, 4, 10)] },
  { name: 'Colossus Crossing', groups: [g('troll', 3, 5), g('goblin', 24, 0.45, 4)] },
  { name: 'Iron Column', groups: [g('knight', 11, 1.5), g('orc', 9, 1.6, 6), g('dragon', 4, 3.5, 12)] },
  { name: 'Horde of the Deep', groups: [g('troll', 4, 4), g('skeleton', 18, 0.7, 2), g('orc', 12, 1.3, 10)] },
  {
    name: 'Skyfire Raid', special: 'air', hint: 'A full flight of wyverns. Only archers, ice, magic and lightning can reach them.',
    groups: [g('dragon', 5, 2.2), g('knight', 8, 1.8, 4), g('dragon', 5, 2.0, 16)],
  },
  { name: 'Red Tide', groups: [g('orc', 20, 1.0), g('troll', 5, 3.5, 6), g('goblin', 20, 0.4, 14)] },
  { name: 'The Black Legion', groups: [g('knight', 16, 1.2), g('dragon', 6, 3, 6), g('goblin', 26, 0.35, 12)] },
  { name: 'Earthshakers', groups: [g('troll', 8, 3), g('skeleton', 22, 0.6, 3), g('dragon', 6, 3, 12)] },
  { name: 'Eve of Ruin', groups: [g('knight', 14, 1.2), g('orc', 14, 1.1, 4), g('troll', 6, 3.2, 10), g('dragon', 8, 2.5, 14)] },
  {
    name: "The Dread Lord's Last March", special: 'final', hint: 'Everything they have left, led by the Warlord himself.',
    groups: [
      g('knight', 10, 1.3), g('troll', 4, 4, 4), g('boss', 1, 1, 14, 1.9), g('orc', 16, 1.0, 18),
      g('dragon', 8, 2.4, 22), g('goblin', 30, 0.35, 30), g('troll', 4, 3, 40),
    ],
  },
];

/** Health scaling by wave index (0-based). */
export const waveHpMul = (w: number) => 1 + 0.1 * w + 0.008 * w * w;
/** Gold scaling by wave index so late kills stay rewarding. */
export const waveGoldMul = (w: number) => 1 + 0.025 * w;
export const waveClearBonus = (w: number) => 40 + 10 * w;

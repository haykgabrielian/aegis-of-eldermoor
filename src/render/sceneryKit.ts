import type * as THREE from 'three';
import type { LevelDef, Palette } from '../config/levels';
import type { LevelMap } from '../game/LevelMap';
import type { Environment } from './Environment';

export type Item = { x: number; y: number; z: number; s: number; rot: number; tint: number };

/** What a realm's own scenery gets to work with. */
export interface Kit {
  env: Environment;
  map: LevelMap;
  pal: Palette;
  /** The realm's seeded random. */
  r: () => number;
  /** Instances of one model; `place` also splits off those the shadow map never reaches. */
  put: (geo: THREE.BufferGeometry, items: Item[], shadow: boolean, sways: boolean) => void;
  place: (geo: THREE.BufferGeometry, items: Item[], sways: boolean) => void;
  /** Ground height, or -99 where something else stands: at least `road` from the road and `pad` from build spots. */
  free: (x: number, z: number, road: number, pad: number) => number;
  /** The realm's trees; scenery may keep clear of them or add to them. */
  pines: Item[];
}

/** Scenery only one realm has. It arrives with the on-demand file (scenery.ts), which every battle start waits for. */
export const SCENERY: Partial<Record<LevelDef['biome'], (k: Kit) => void>> = {};

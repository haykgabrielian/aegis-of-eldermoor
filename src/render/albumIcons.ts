import { TOWER_ORDER, TowerId } from '../config/towers';
import { LEVELS } from '../config/levels';
import { buildTowerModel, disposeTowerModel } from './towerModels';
import { Environment } from './Environment';
import { disposeTree } from './geo';
import { studio } from './icons';

// Portraits only the About pages show, kept apart from icons.ts so they load with those pages.

/** A portrait of each realm's citadel, keyed by realm id, for the About screen. Rendered on demand. */
export function renderCitadels(): Record<string, string> {
  const st = studio(300);
  const out: Record<string, string> = {};
  for (const l of LEVELS) {
    const c = Environment.citadel(l.biome, l.palette);
    out[l.id] = st.shoot(c, 0.62, 0.3);
    disposeTree(c);
  }
  st.dispose();
  return out;
}

/** Portraits of every tower at each of its three levels, for the About screen. Rendered on demand. */
export function renderTowerLevels(): Record<TowerId, string[]> {
  const st = studio(176);
  const out = {} as Record<TowerId, string[]>;
  for (const id of TOWER_ORDER) {
    out[id] = [0, 1, 2].map((lv) => {
      const m = buildTowerModel(id, lv + 1);
      m.head.rotation.y = 0.6;
      const url = st.shoot(m.root, 0.6, 0.32);
      disposeTowerModel(m);
      return url;
    });
  }
  st.dispose();
  return out;
}

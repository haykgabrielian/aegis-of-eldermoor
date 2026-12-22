import * as THREE from 'three';
import { TOWER_ORDER, TowerId } from '../config/towers';
import { ENEMY_ORDER, EnemyId } from '../config/enemies';
import { buildTowerModel, disposeTowerModel } from './towerModels';
import { buildEnemyPreview } from './enemyModels';
import { Environment } from './Environment';
import { disposeTree } from './geo';
import { LEVELS } from '../config/levels';

const FLY = ['dragon', 'roc', 'bat'];

export interface Icons {
  towers: Record<TowerId, string>;
  enemies: Record<EnemyId, string>;
}

/** Renders small portraits of the real 3D models for the interface. */
export function renderIcons(): Icons {
  // Portraits are drawn the first time each set is asked for: the menu needs none of them, so they
  // stay off the loading path. `warmIcons` fills both sets in idle time before the player needs them.
  let towers: Record<TowerId, string> | null = null;
  let enemies: Record<EnemyId, string> | null = null;
  return {
    get towers() { return (towers ??= shootTowers()); },
    get enemies() { return (enemies ??= shootEnemies()); },
  };
}

function shootTowers() {
  const st = studio(176);
  const towers = {} as Record<TowerId, string>;
  for (const id of TOWER_ORDER) {
    const m = buildTowerModel(id, 2);
    m.head.rotation.y = 0.6;
    towers[id] = st.shoot(m.root, 0.6, 0.32);
    disposeTowerModel(m);
  }
  st.dispose();
  return towers;
}

function shootEnemies() {
  const st = studio(176);
  const enemies = {} as Record<EnemyId, string>;
  for (const id of ENEMY_ORDER) enemies[id] = st.shoot(buildEnemyPreview(id), FLY.includes(id) ? 0.9 : id === 'wyrm' ? 1.0 : 0.55, FLY.includes(id) ? 0.45 : 0.2);
  st.dispose();
  return enemies;
}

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

/** A tiny offscreen photo studio: one renderer, soft key light and rim light, auto-framing camera. */
function studio(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x4a3a2a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x88aaff, 1.2);
  rim.position.set(-4, 2, -3);
  scene.add(rim);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();

  const shoot = (obj: THREE.Object3D, yaw: number, pitch: number): string => {
    scene.add(obj);
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
    box.getCenter(c);
    box.getSize(s);
    const rad = Math.max(s.y, Math.hypot(s.x, s.z) * 0.9) * 0.5;
    const d = (rad / Math.tan((cam.fov * Math.PI) / 360)) * 1.12;
    cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
    cam.lookAt(c);
    r.render(scene, cam);
    const url = canvas.toDataURL('image/png');
    scene.remove(obj);
    return url;
  };

  const dispose = () => {
    r.dispose();
    r.forceContextLoss();
  };
  return { shoot, dispose };
}

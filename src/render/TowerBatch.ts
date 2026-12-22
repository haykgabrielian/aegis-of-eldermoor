import * as THREE from 'three';
import { MAT } from './geo';

interface Batched {
  id: string;
  level: number;
  settled: boolean;
  model: { root: THREE.Group };
}

const CAP = 64;

/**
 * Draws the static body of every finished tower with one instanced mesh per tower type and
 * level, so tower bodies cost draw calls per kind instead of per tower. A tower shows its own
 * body mesh only while its build or upgrade animation is playing.
 */
export class TowerBatch {
  readonly group = new THREE.Group();
  dirty = true;
  private meshes = new Map<string, THREE.InstancedMesh>();

  rebuild(towers: readonly Batched[]) {
    this.dirty = false;
    for (const m of this.meshes.values()) m.count = 0;
    for (const t of towers) {
      const body = t.model.root.children[0] as THREE.Mesh;
      body.visible = !t.settled;
      if (!t.settled) continue;
      const key = t.id + t.level;
      let inst = this.meshes.get(key);
      if (!inst) {
        inst = new THREE.InstancedMesh(body.geometry, MAT, CAP);
        inst.count = 0;
        inst.castShadow = inst.receiveShadow = true;
        inst.frustumCulled = false;
        this.meshes.set(key, inst);
        this.group.add(inst);
      }
      if (inst.count >= CAP) {
        body.visible = true;
        continue;
      }
      t.model.root.updateMatrix();
      inst.setMatrixAt(inst.count++, t.model.root.matrix);
    }
    for (const m of this.meshes.values()) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}

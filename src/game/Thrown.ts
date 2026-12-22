import * as THREE from 'three';
import { C } from '../render/Fx';
import type { RGB } from '../render/Particles';
import type { Tower } from './Towers';
import type { Game } from './Game';

const CAP = 24;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color();
const BRAND: RGB = [5.0, 2.0, 0.4], ROCK: RGB = [0.62, 0.56, 0.48];

interface Shot { x0: number; y0: number; z0: number; tower: Tower; by: string; t: number; dur: number; fire: boolean; size: number; spin: number; trail: number }

/**
 * What raiders throw at towers: a Marauder's firebrand or a Colossus's boulder. The thrower keeps
 * walking; the blow lands when the missile does. All of them are drawn in one instanced mesh.
 */
export class ThrownSystem {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private live: Shot[] = [];

  constructor(private game: Game) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);
  }

  throwAt(x: number, y: number, z: number, tower: Tower, by: string, fire: boolean, size: number) {
    if (this.live.length >= CAP) { this.game.strikeTower(tower, by); return; }
    const d = Math.hypot(tower.x - x, tower.z - z);
    this.live.push({ x0: x, y0: y, z0: z, tower, by, t: 0, dur: 0.9 + d * 0.06, fire, size, spin: Math.random() * 6, trail: 0 });
    this.game.audio.play('whoosh');
  }

  update(dt: number) {
    const g = this.game, L = this.live;
    if (!L.length) return;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const s = L[i], T = s.tower;
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      const ty = T.y + 1.6;
      const x = s.x0 + (T.x - s.x0) * k, z = s.z0 + (T.z - s.z0) * k;
      const y = s.y0 + (ty - s.y0) * k + Math.sin(k * Math.PI) * (3.2 + s.dur * 2.4);
      if (k >= 1) {
        // the tower may have been sold or torn down while the missile was in the air
        if (g.towers.includes(T)) g.strikeTower(T, s.by);
        if (s.fire) g.fx.burst(true, x, ty, z, 14, 6, 0.5, 0.5, 0.05, C.fire, C.ember, -6, 1, 1);
        else g.fx.burst(false, x, ty, z, 12, 5, 0.6, 0.6, 0.1, C.stone, C.dustD, -9, 1, 1);
        continue;
      }
      if ((s.trail -= dt) <= 0) {
        s.trail = 0.02;
        if (s.fire) { g.particles.emit(true, x, y, z, 0, 0.8, 0, 0.5, s.size * 2.4, 0.05, C.fire, C.ember); g.particles.emit(false, x, y, z, 0, 0.5, 0, 0.7, s.size * 1.4, s.size * 2.6, C.smoke, C.smokeL, 0.35); }
        else g.particles.emit(false, x, y, z, 0, 0.2, 0, 0.7, s.size * 1.2, s.size * 0.3, C.dust, C.dustD, 0.8);
      }
      s.spin += dt * 9;
      _e.set(s.spin, s.spin * 0.7, 0);
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.setScalar(s.size));
      this.mesh.setMatrixAt(n, _m);
      const c = s.fire ? BRAND : ROCK;
      this.mesh.setColorAt(n, _c.setRGB(c[0], c[1], c[2]));
      L[n++] = s;
    }
    L.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.live.length = 0;
    this.mesh.count = 0;
  }
}

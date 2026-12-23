import * as THREE from 'three';
import { Particles, RGB } from './Particles';

const R = Math.random;
const sph = (out: number[], speed: number) => {
  const a = R() * 6.283, u = R() * 2 - 1, s = Math.sqrt(1 - u * u) * speed;
  out[0] = Math.cos(a) * s;
  out[1] = u * speed;
  out[2] = Math.sin(a) * s;
};
const V: number[] = [0, 0, 0];

// HDR colours (linear). Values above 1 feed the bloom pass.
export const C = {
  fire: [3.2, 1.5, 0.3] as RGB, fireHot: [4.0, 3.0, 1.2] as RGB, ember: [1.6, 0.25, 0.02] as RGB, smoke: [0.16, 0.15, 0.14] as RGB, smokeL: [0.5, 0.48, 0.45] as RGB,
  ice: [0.7, 1.7, 3.0] as RGB, iceW: [2.2, 2.8, 3.2] as RGB, iceD: [0.1, 0.4, 1.2] as RGB, iceMist: [0.5, 0.68, 0.85] as RGB,
  magic: [2.6, 0.7, 3.4] as RGB, magicD: [0.5, 0.05, 1.2] as RGB, magicW: [3.2, 2.2, 3.6] as RGB,
  poison: [0.7, 2.4, 0.25] as RGB, poisonD: [0.12, 0.5, 0.05] as RGB, poisonS: [0.3, 0.55, 0.12] as RGB,
  bolt: [1.6, 2.8, 3.6] as RGB, boltD: [0.2, 0.5, 1.6] as RGB,
  gold: [3.0, 2.1, 0.5] as RGB, goldD: [1.2, 0.6, 0.05] as RGB,
  blood: [0.9, 0.08, 0.05] as RGB, bone: [0.9, 0.87, 0.78] as RGB, dust: [0.55, 0.47, 0.36] as RGB, dustD: [0.4, 0.34, 0.26] as RGB,
  white: [2.5, 2.5, 2.5] as RGB, red: [3.0, 0.3, 0.15] as RGB, portal: [1.6, 0.5, 2.8] as RGB, stone: [0.55, 0.54, 0.5] as RGB,
};

interface Ring { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; dur: number; r0: number; r1: number }
interface Bolt { pts: Float32Array; n: number; t: number; dur: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number; jag: number; reroll: number; w: number }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Visual effects: particle recipes, expanding shock rings and instanced lightning bolts. */
export class Fx {
  readonly group = new THREE.Group();
  private rings: Ring[] = [];
  private bolts: Bolt[] = [];
  private boltPool: Bolt[] = [];
  private boltMesh: THREE.InstancedMesh;
  shake = 0;

  constructor(readonly p: Particles) {
    const geo = new THREE.RingGeometry(0.86, 1, 48);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 9;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, t: 0, dur: 0, r0: 0, r1: 1 });
    }
    this.boltMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 640);
    this.boltMesh.count = 0;
    this.boltMesh.frustumCulled = false;
    this.boltMesh.setColorAt(0, _c.set(1, 1, 1));
    this.group.add(this.boltMesh);
  }

  ring(x: number, y: number, z: number, r0: number, r1: number, dur: number, color: RGB) {
    let best = this.rings[0];
    for (const r of this.rings) {
      if (!r.mesh.visible) {
        best = r;
        break;
      }
      if (r.dur - r.t < best.dur - best.t) best = r;
    }
    best.mesh.visible = true;
    best.mesh.position.set(x, y, z);
    best.mat.color.setRGB(color[0], color[1], color[2]);
    best.t = 0;
    best.dur = dur;
    best.r0 = r0;
    best.r1 = r1;
  }

  bolt(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width = 0.14, dur = 0.2) {
    const b = this.boltPool.pop() ?? { pts: new Float32Array(16 * 3), n: 0, t: 0, dur: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, jag: 0, reroll: 0, w: 0 };
    b.ax = ax; b.ay = ay; b.az = az; b.bx = bx; b.by = by; b.bz = bz;
    b.t = 0;
    b.dur = dur;
    b.w = width;
    b.reroll = 0;
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    b.n = Math.max(4, Math.min(15, Math.round(len / 1.1) + 2));
    b.jag = Math.min(0.9, 0.25 + len * 0.05);
    this.bolts.push(b);
  }

  private rollBolt(b: Bolt) {
    for (let i = 0; i < b.n; i++) {
      const t = i / (b.n - 1), mid = Math.sin(t * Math.PI) * b.jag;
      b.pts[i * 3] = b.ax + (b.bx - b.ax) * t + (R() - 0.5) * 2 * mid;
      b.pts[i * 3 + 1] = b.ay + (b.by - b.ay) * t + (R() - 0.5) * 2 * mid;
      b.pts[i * 3 + 2] = b.az + (b.bz - b.az) * t + (R() - 0.5) * 2 * mid;
    }
  }

  update(dt: number) {
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - (1 - k) * (1 - k);
      const s = r.r0 + (r.r1 - r.r0) * e;
      r.mesh.scale.set(s, 1, s);
      r.mat.opacity = (1 - k) * 0.85;
    }
    let n = 0;
    const mesh = this.boltMesh;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      if (b.t >= b.dur) {
        this.bolts[i] = this.bolts[this.bolts.length - 1];
        this.bolts.pop();
        this.boltPool.push(b);
        continue;
      }
      b.reroll -= dt;
      if (b.reroll <= 0) {
        this.rollBolt(b);
        b.reroll = 0.045;
      }
      const fade = 1 - b.t / b.dur;
      for (let k = 0; k < b.n - 1 && n < 638; k++) {
        const o = k * 3;
        _p.set((b.pts[o] + b.pts[o + 3]) / 2, (b.pts[o + 1] + b.pts[o + 4]) / 2, (b.pts[o + 2] + b.pts[o + 5]) / 2);
        _d.set(b.pts[o + 3] - b.pts[o], b.pts[o + 4] - b.pts[o + 1], b.pts[o + 5] - b.pts[o + 2]);
        const len = _d.length();
        _q.setFromUnitVectors(UP, _d.divideScalar(len || 1));
        _m.compose(_p, _q, _s.set(b.w * fade, len * 1.05, b.w * fade));
        mesh.setMatrixAt(n, _m);
        mesh.setColorAt(n++, _c.setRGB(2.6 * fade, 3.4 * fade, 4.0 * fade));
        _m.compose(_p, _q, _s.set(b.w * 3.2, len * 1.05, b.w * 3.2));
        mesh.setMatrixAt(n, _m);
        mesh.setColorAt(n++, _c.setRGB(0.1 * fade, 0.3 * fade, 0.75 * fade));
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  clear() {
    for (const r of this.rings) r.mesh.visible = false;
    this.boltPool.push(...this.bolts.splice(0));
    this.boltMesh.count = 0;
    this.p.clear();
    this.shake = 0;
  }

  // ------------------------------------------------------------- recipes
  burst(additive: boolean, x: number, y: number, z: number, n: number, speed: number, life: number, s0: number, s1: number, c0: RGB, c1: RGB, grav = 0, drag = 0, up = 0, alpha = 1) {
    for (let i = 0; i < n; i++) {
      sph(V, speed * (0.35 + R() * 0.65));
      this.p.emit(additive, x, y, z, V[0], V[1] + up, V[2], life * (0.6 + R() * 0.6), s0 * (0.7 + R() * 0.6), s1, c0, c1, alpha, grav, drag);
    }
  }

  explosion(x: number, y: number, z: number, r: number) {
    const k = r / 3.3;
    this.burst(true, x, y + 0.4, z, 26, 9 * k, 0.45, 1.5 * k, 0.2, C.fireHot, C.ember, 2, 3, 2);
    this.burst(true, x, y + 0.3, z, 16, 15 * k, 0.6, 0.35, 0.05, C.fire, C.ember, 16, 0.8, 5);
    this.burst(false, x, y + 0.8, z, 12, 3.5 * k, 1.3, 1.6 * k, 4.2 * k, C.smoke, C.smokeL, -1.2, 1.5, 1.5, 0.7);
    this.burst(false, x, y + 0.2, z, 8, 7 * k, 0.7, 0.4, 0.15, C.dustD, C.dust, 18, 0.5, 6, 1);
    this.p.emit(true, x, y + 0.6, z, 0, 0, 0, 0.16, 7 * k, 2, C.fireHot, C.fire, 1);
    this.ring(x, y + 0.25, z, 0.5, r * 1.15, 0.4, C.fire);
    this.shake = Math.min(1, this.shake + 0.22 * k);
  }

  muzzle(x: number, y: number, z: number, dx: number, dz: number) {
    for (let i = 0; i < 10; i++) {
      const s = 4 + R() * 9;
      this.p.emit(true, x, y, z, dx * s + (R() - 0.5) * 3, (R() - 0.3) * 3, dz * s + (R() - 0.5) * 3, 0.14 + R() * 0.16, 0.9, 0.1, C.fireHot, C.ember, 1, 0, 5);
    }
    for (let i = 0; i < 6; i++) {
      const s = 1.5 + R() * 3;
      this.p.emit(false, x, y, z, dx * s + (R() - 0.5) * 1.5, 0.6 + R() * 1.2, dz * s + (R() - 0.5) * 1.5, 0.9 + R() * 0.6, 0.7, 2.2, C.smokeL, C.smoke, 0.55, -0.4, 1.6);
    }
  }

  spark(x: number, y: number, z: number, c: RGB, n = 6) {
    this.burst(true, x, y, z, n, 5, 0.25, 0.3, 0.02, c, c, 10, 1, 1.5);
  }

  frostHit(x: number, y: number, z: number, r: number) {
    // bright sparks stay small and the mist stays below the bloom threshold, so chilled enemies stay visible
    this.burst(true, x, y, z, 12, 5, 0.45, 0.32, 0.04, C.ice, C.iceD, 4, 2.5, 1);
    this.burst(false, x, y, z, 4, 1.6, 0.8, 0.8, 2.2, C.iceMist, C.iceMist, -0.3, 1.5, 0.4, 0.2);
    this.ring(x, y - 0.3, z, 0.3, r, 0.35, C.ice);
  }

  frostNova(x: number, y: number, z: number, r: number) {
    this.ring(x, y, z, 0.5, r, 0.55, C.ice);
    for (let i = 0; i < 40; i++) {
      const a = R() * 6.283, s = r * (1.2 + R() * 0.8);
      this.p.emit(true, x, y + 0.4 + R() * 0.8, z, Math.cos(a) * s, R() * 2, Math.sin(a) * s, 0.5 + R() * 0.35, 0.42, 0.05, C.ice, C.iceD, 0.9, 2, 1.8);
    }
  }

  magicHit(x: number, y: number, z: number, big: boolean) {
    this.burst(true, x, y, z, big ? 30 : 18, big ? 9 : 6, 0.5, 0.6, 0.02, C.magicW, C.magicD, -1, 3, 0);
    this.p.emit(true, x, y, z, 0, 0, 0, 0.18, big ? 6 : 3.6, 0.5, C.magicW, C.magic, 1);
    this.ring(x, y, z, 0.2, big ? 2.6 : 1.5, 0.3, C.magic);
  }

  poisonSplash(x: number, y: number, z: number, r: number) {
    this.burst(true, x, y + 0.3, z, 14, 6, 0.5, 0.45, 0.05, C.poison, C.poisonD, 12, 1, 3);
    this.ring(x, y + 0.2, z, 0.3, r, 0.45, C.poison);
  }
  poisonCloud(x: number, y: number, z: number, r: number) {
    const a = R() * 6.283, d = Math.sqrt(R()) * r * 0.85;
    this.p.emit(false, x + Math.cos(a) * d, y + 0.3 + R() * 0.6, z + Math.sin(a) * d, (R() - 0.5) * 0.6, 0.35 + R() * 0.5, (R() - 0.5) * 0.6, 1.3 + R() * 0.7, 1.4, 3.0, C.poisonS, C.poisonD, 0.34, 0, 0.3);
    if (R() < 0.5) this.p.emit(true, x + Math.cos(a) * d, y + 0.2, z + Math.sin(a) * d, 0, 1 + R(), 0, 0.7, 0.22, 0.02, C.poison, C.poisonD, 1);
  }

  zap(x: number, y: number, z: number) {
    this.burst(true, x, y, z, 9, 7, 0.22, 0.32, 0.02, C.bolt, C.boltD, 6, 2, 1);
    this.p.emit(true, x, y, z, 0, 0, 0, 0.12, 3.2, 0.6, C.bolt, C.boltD, 1);
  }

  death(x: number, y: number, z: number, scale: number, c: RGB) {
    const n = Math.min(40, Math.round(8 + scale * 9));
    this.burst(false, x, y, z, n, 3.2 + scale, 0.7, 0.34 * scale + 0.15, 0.05, c, C.dustD, 14, 0.6, 3.5 * Math.sqrt(scale));
    this.burst(false, x, y * 0.5, z, 5, 1.6, 0.8, 0.9 * scale, 2.0 * scale, C.dust, C.dustD, -0.4, 1.4, 0.5, 0.45);
  }

  coins(x: number, y: number, z: number, n: number) {
    this.burst(true, x, y, z, n, 3.2, 0.7, 0.32, 0.05, C.gold, C.goldD, 13, 0.4, 5.5);
  }

  buildPoof(x: number, y: number, z: number) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283, s = 4 + R() * 2;
      this.p.emit(false, x + Math.cos(a) * 1.4, y + 0.3, z + Math.sin(a) * 1.4, Math.cos(a) * s, 0.8 + R() * 1.5, Math.sin(a) * s, 0.7 + R() * 0.4, 1.0, 2.6, C.dust, C.dustD, 0.6, 0, 3);
    }
    this.ring(x, y + 0.4, z, 0.8, 3.4, 0.45, C.gold);
  }
  upgradeFx(x: number, y: number, z: number, h: number) {
    for (let i = 0; i < 36; i++) {
      const a = R() * 6.283, r = 1.1 + R() * 0.5;
      this.p.emit(true, x + Math.cos(a) * r, y + R() * 0.6, z + Math.sin(a) * r, 0, 3.5 + R() * 4, 0, 0.6 + R() * 0.5, 0.42, 0.02, C.gold, C.goldD, 1, 0, 0.5);
    }
    this.ring(x, y + 0.4, z, 0.6, 3.0, 0.5, C.gold);
    this.ring(x, y + h, z, 0.3, 2.0, 0.6, C.white);
  }

  castleHit(x: number, y: number, z: number) {
    this.burst(false, x, y, z, 20, 7, 0.9, 0.5, 0.2, C.stone, C.dustD, 16, 0.5, 5);
    this.burst(false, x, y + 0.5, z, 9, 3, 1.3, 1.6, 4.0, C.dust, C.dustD, -0.5, 1.4, 1, 0.6);
    this.burst(true, x, y + 0.5, z, 14, 8, 0.4, 0.5, 0.05, C.red, C.ember, 6, 2, 2);
    this.ring(x, y - 1, z, 0.5, 6, 0.5, C.red);
    this.shake = Math.min(1.4, this.shake + 0.6);
  }

  stomp(x: number, y: number, z: number, r: number) {
    this.ring(x, y + 0.3, z, 1, r, 0.6, C.red);
    this.ring(x, y + 0.3, z, 0.5, r * 0.7, 0.8, C.fire);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283, s = r * 1.4;
      this.p.emit(false, x + Math.cos(a) * 1.5, y + 0.3, z + Math.sin(a) * 1.5, Math.cos(a) * s, 1 + R() * 2.5, Math.sin(a) * s, 0.8, 1.3, 3.2, C.dust, C.dustD, 0.6, 0, 2.2);
    }
    this.shake = Math.min(1.5, this.shake + 0.9);
  }
}

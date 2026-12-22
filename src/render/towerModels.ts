import * as THREE from 'three';
import type { TowerId } from '../config/towers';
import { Model, MAT, glowMat } from './geo';

export interface TowerModel {
  root: THREE.Group;
  /** Rotates to face the target. */
  head: THREE.Object3D;
  /** Kicks back along its local Z when firing. */
  recoil: THREE.Object3D | null;
  spin: THREE.Object3D[];
  float: THREE.Object3D[];
  glow: THREE.Mesh | null;
  glowBase: number;
  muzzleY: number;
  muzzleLen: number;
  height: number;
}

const STONE = 0xcfae82, STONE_D = 0xa88560, STONE_L = 0xe6cda0, WOOD = 0x8f5f32, WOOD_D = 0x5e3b1c, IRON = 0x3d4149, IRON_L = 0x6a7079, GOLD = 0xe8b84a;
const PI = Math.PI;

const cache = new Map<string, THREE.BufferGeometry>();
function G(key: string, make: () => Model): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make().build();
    g.userData.shared = true;
    cache.set(key, g);
  }
  return g;
}
function mesh(geo: THREE.BufferGeometry, mat: THREE.Material = MAT): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function ringOf(m: Model, n: number, r: number, y: number, w: number, h: number, d: number, color: number) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2;
    m.box(w, h, d, color, { p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [0, -a + PI / 2, 0], shade: 0.1 });
  }
}

function archer(L: number): TowerModel {
  const sh = 2.5 + L * 0.55, H = 0.5 + sh;
  const roof = [0xb5532f, 0xb5532f, 0x1f8a8a][L - 1];
  const base = G('archer-b' + L, () => {
    const m = new Model()
      .cyl(1.5, 1.75, 0.5, 10, STONE_D, { p: [0, 0.25, 0] })
      .cyl(1.0, 1.28, sh, 8, STONE, { p: [0, 0.5 + sh / 2, 0] })
      .cyl(1.6, 1.15, 0.45, 8, WOOD, { p: [0, H + 0.22, 0] })
      .cyl(1.6, 1.6, 0.1, 8, WOOD_D, { p: [0, H + 0.5, 0], shade: 0 })
      .box(0.5, 0.9, 0.12, 0x1c1612, { p: [0, 1.5, 1.14], shade: 0 })
      .box(0.22, 0.6, 0.1, 0x1c1612, { p: [0, 0.5 + sh * 0.72, 0.98], shade: 0 });
    ringOf(m, 8, 1.48, H + 0.78, 0.55, 0.5, 0.24, STONE_L);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.15, 1.9, 0.15, WOOD_D, { p: [sx * 0.98, H + 1.45, sz * 0.98] });
    m.cone(1.95, 1.5, 4, roof, { p: [0, H + 3.1, 0], r: [0, PI / 4, 0] });
    m.cyl(1.0, 1.4, 0.12, 4, WOOD_D, { p: [0, H + 2.38, 0], r: [0, PI / 4, 0], shade: 0 });
    if (L >= 2) m.cyl(1.2, 1.24, 0.2, 8, GOLD, { p: [0, 0.5 + sh * 0.45, 0], shade: 0 }).cone(0.14, 0.5, 5, GOLD, { p: [0, H + 4.05, 0] });
    if (L >= 3) {
      m.cyl(1.66, 1.66, 0.12, 8, GOLD, { p: [0, H + 0.58, 0], shade: 0 });
      m.cyl(0.04, 0.04, 1.3, 4, IRON, { p: [0, H + 4.4, 0] });
      m.poly([[0, H + 5.0, 0], [1.0, H + 4.8, 0], [0, H + 4.5, 0]], 0xd9a23a);
      for (const sx of [-1, 1]) m.box(0.5, 1.4, 0.06, roof, { p: [sx * 1.0, 0.5 + sh * 0.6, 0.95 * 0.9], r: [0, sx * 0.5, 0] });
    }
    return m;
  });
  const headGeo = G('archer-h', () =>
    new Model()
      .cyl(0.14, 0.24, 0.6, 6, IRON, { p: [0, -0.35, 0] })
      .box(0.2, 0.18, 1.7, WOOD_D, { p: [0, 0, 0.1] })
      .box(1.0, 0.09, 0.12, WOOD, { p: [0.46, 0, 0.72], r: [0, 0.42, 0] })
      .box(1.0, 0.09, 0.12, WOOD, { p: [-0.46, 0, 0.72], r: [0, -0.42, 0] })
      .box(0.03, 0.03, 0.95, 0xe8e2d0, { p: [0.45, 0, 0.1], r: [0, -0.95, 0], shade: 0 })
      .box(0.03, 0.03, 0.95, 0xe8e2d0, { p: [-0.45, 0, 0.1], r: [0, 0.95, 0], shade: 0 }));
  const boltGeo = G('archer-bolt', () => new Model().box(0.06, 0.06, 1.3, 0xd8d2c0, { p: [0, 0.13, 0.35] }).cone(0.09, 0.3, 4, IRON_L, { p: [0, 0.13, 1.1], r: [PI / 2, 0, 0] }));
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = H + 1.25;
  head.add(mesh(headGeo));
  const bolt = mesh(boltGeo);
  head.add(bolt);
  root.add(head);
  return { root, head, recoil: bolt, spin: [], float: [], glow: null, glowBase: 0, muzzleY: H + 1.4, muzzleLen: 1.0, height: H + 4 };
}

function cannon(L: number): TowerModel {
  const h = 1.5 + L * 0.3;
  const base = G('cannon-b' + L, () => {
    const m = new Model()
      .cyl(1.75, 1.95, 0.45, 10, STONE_D, { p: [0, 0.22, 0] })
      .cyl(1.5, 1.75, h, 10, STONE, { p: [0, 0.2 + h / 2, 0] })
      .cyl(1.72, 1.5, 0.35, 10, STONE_D, { p: [0, h + 0.3, 0], shade: 0 });
    ringOf(m, 10, 1.56, h + 0.68, 0.5, 0.42, 0.3, STONE_L);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + PI / 4;
      m.box(0.55, h * 0.8, 0.7, STONE_D, { p: [Math.cos(a) * 1.6, h * 0.4, Math.sin(a) * 1.6], r: [0, -a, 0] });
    }
    if (L >= 2) m.cyl(1.66, 1.7, 0.2, 10, IRON, { p: [0, 0.2 + h * 0.5, 0], shade: 0 });
    if (L >= 3) m.cyl(1.56, 1.58, 0.16, 10, GOLD, { p: [0, 0.2 + h * 0.86, 0], shade: 0 });
    // stacked cannonballs
    m.ball(0.22, 0x23262b, { p: [1.25, h + 0.68, 0.35] }).ball(0.22, 0x23262b, { p: [1.1, h + 0.68, 0.7] }).ball(0.22, 0x23262b, { p: [1.33, h + 0.68, 0.72] });
    return m;
  });
  const turret = G('cannon-t' + L, () =>
    new Model()
      .cyl(0.95, 1.08, 0.5, 10, IRON, { p: [0, 0.25, 0] })
      .ball(0.78, IRON_L, { p: [0, 0.55, 0], s: [1, 0.62, 1] })
      .box(0.3, 0.7, 0.9, WOOD_D, { p: [0.62, 0.7, 0.2] })
      .box(0.3, 0.7, 0.9, WOOD_D, { p: [-0.62, 0.7, 0.2] }));
  const len = 2.0 + L * 0.25, br = 0.3 + L * 0.04;
  const barrel = G('cannon-g' + L, () => {
    const m = new Model()
      .cyl(br, br + 0.1, len, 10, 0x2a2d33, { p: [0, 0, len / 2 - 0.3], r: [PI / 2, 0, 0], shade: 0.1 })
      .cyl(br + 0.12, br + 0.12, 0.22, 10, L >= 3 ? GOLD : IRON_L, { p: [0, 0, len - 0.35], r: [PI / 2, 0, 0], shade: 0 })
      .cyl(br + 0.14, br + 0.14, 0.18, 10, L >= 2 ? GOLD : IRON_L, { p: [0, 0, 0.35], r: [PI / 2, 0, 0], shade: 0 })
      .ball(br + 0.08, 0x2a2d33, { p: [0, 0, -0.32] })
      .cyl(br - 0.1, br - 0.1, 0.05, 10, 0x050505, { p: [0, 0, len - 0.24], r: [PI / 2, 0, 0], shade: 0 });
    return m;
  });
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = h + 0.48;
  head.add(mesh(turret));
  const tilt = new THREE.Group();
  tilt.position.y = 0.85;
  tilt.rotation.x = -0.22;
  const gun = mesh(barrel);
  tilt.add(gun);
  head.add(tilt);
  root.add(head);
  return { root, head, recoil: gun, spin: [], float: [], glow: null, glowBase: 0, muzzleY: h + 1.8, muzzleLen: len, height: h + 2.2 };
}

function ice(L: number): TowerModel {
  const sh = 2.1 + L * 0.45, H = 0.5 + sh;
  const base = G('ice-b' + L, () => {
    const m = new Model()
      .cyl(1.5, 1.8, 0.5, 6, 0x7f93a8, { p: [0, 0.25, 0] })
      .cyl(0.85, 1.3, sh, 6, 0xb5cade, { p: [0, 0.5 + sh / 2, 0] })
      .cyl(1.3, 0.9, 0.35, 6, 0x6f8fb0, { p: [0, H + 0.1, 0], shade: 0 });
    const n = 4 + L;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2 + 0.3;
      m.cone(0.3, 1.5 + (k % 2) * 0.6, 4, 0x9fe4ff, { p: [Math.cos(a) * 1.25, 1.0, Math.sin(a) * 1.25], r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], glow: 1.5 });
    }
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * PI * 2;
      m.cone(0.2, 1.3, 4, 0xd8f4ff, { p: [Math.cos(a) * 1.0, H + 0.75, Math.sin(a) * 1.0], r: [-Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4], glow: 1.4 });
    }
    if (L >= 2) m.cyl(1.0, 1.06, 0.16, 6, 0xe6f6ff, { p: [0, 0.5 + sh * 0.55, 0], shade: 0 });
    if (L >= 3) m.cyl(1.36, 1.36, 0.1, 6, GOLD, { p: [0, H + 0.3, 0], shade: 0 });
    return m;
  });
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = H + 1.75 + L * 0.1;
  const crystal = new THREE.Mesh(G('ice-c', () => new Model().gem(0.62, 0xffffff, { s: [1, 1.75, 1], shade: 0 })), glowMat(0xa8ecff, 0x2fa8ff, 1.6, 0.94));
  crystal.scale.setScalar(0.9 + L * 0.12);
  crystal.castShadow = true;
  head.add(crystal);
  const orbit = new THREE.Group();
  const n = L === 1 ? 0 : L === 2 ? 3 : 6;
  // all orbiting shards share one merged mesh: one draw call instead of one per shard
  if (n)
    orbit.add(mesh(G('ice-s' + n, () => {
      const m = new Model();
      for (let k = 0; k < n; k++) {
        const a = (k / n) * PI * 2;
        m.gem(0.2, 0xbfeeff, { p: [Math.cos(a) * 1.25, (k % 2) * 0.5 - 0.25, Math.sin(a) * 1.25], s: [1, 1.9, 1], glow: 2.2, shade: 0 });
      }
      return m;
    })));
  head.add(orbit);
  root.add(head);
  return { root, head, recoil: null, spin: [crystal, orbit], float: [head], glow: crystal, glowBase: 1.6, muzzleY: H + 1.9, muzzleLen: 0, height: H + 3 };
}

function magic(L: number): TowerModel {
  const sh = 3.0 + L * 0.5, H = 0.5 + sh;
  const base = G('magic-b' + L, () => {
    const m = new Model()
      .cyl(1.5, 1.8, 0.5, 8, 0x3f3456, { p: [0, 0.25, 0] })
      .cyl(0.72, 1.12, sh, 8, 0x66578a, { p: [0, 0.5 + sh / 2, 0] })
      .cyl(1.28, 0.78, 0.5, 8, 0x3a2e52, { p: [0, H + 0.2, 0], shade: 0.1 })
      .cyl(1.3, 1.3, 0.1, 8, L >= 2 ? GOLD : 0x8a7ab0, { p: [0, H + 0.5, 0], shade: 0 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * PI * 2 + PI / 4;
      m.box(0.2, 0.7, 0.08, 0xe9b8ff, { p: [Math.cos(a) * 0.94, 0.5 + sh * 0.55, Math.sin(a) * 0.94], r: [0, -a + PI / 2, 0], glow: 3.5, shade: 0 });
      m.box(0.4, 1.4, 0.5, 0x3a2e52, { p: [Math.cos(a) * 1.35, 0.9, Math.sin(a) * 1.35], r: [0, -a, 0] });
    }
    const claws = 3 + (L >= 3 ? 1 : 0);
    for (let k = 0; k < claws; k++) {
      const a = (k / claws) * PI * 2;
      m.cone(0.2, 1.9, 5, 0x2a2140, { p: [Math.cos(a) * 1.05, H + 1.35, Math.sin(a) * 1.05], r: [-Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32] });
      if (L >= 2) m.gem(0.13, GOLD, { p: [Math.cos(a) * 0.76, H + 2.32, Math.sin(a) * 0.76], shade: 0 });
    }
    if (L >= 3) m.cyl(0.98, 1.02, 0.16, 8, GOLD, { p: [0, 0.5 + sh * 0.3, 0], shade: 0 });
    return m;
  });
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = H + 1.75;
  const orb = new THREE.Mesh(G('magic-o', () => new Model().ball(0.52, 0xffffff, { shade: 0 }, 1)), glowMat(0xe2a8ff, 0xb040ff, 2.2));
  orb.scale.setScalar(0.9 + L * 0.1);
  head.add(orb);
  const spin: THREE.Object3D[] = [orb];
  const ringGeo = G('magic-r', () => new Model().torus(0.95, 0.045, 0xf0c8ff, { glow: 3, shade: 0 }, 20));
  for (let k = 0; k < L - 1; k++) {
    const r = mesh(ringGeo);
    r.rotation.set(k ? 1.2 : 0.5, 0, k ? 0.4 : 0);
    r.castShadow = false;
    const holder = new THREE.Group();
    holder.add(r);
    head.add(holder);
    spin.push(holder);
  }
  root.add(head);
  return { root, head, recoil: null, spin, float: [head], glow: orb, glowBase: 2.2, muzzleY: H + 1.75, muzzleLen: 0, height: H + 2.6 };
}

function poison(L: number): TowerModel {
  const sh = 1.7 + L * 0.35, H = 0.5 + sh;
  const base = G('poison-b' + L, () => {
    const m = new Model()
      .cyl(1.55, 1.85, 0.5, 8, 0x56634a, { p: [0, 0.25, 0] })
      .cyl(1.15, 1.4, sh, 8, 0x7b745c, { p: [0, 0.5 + sh / 2, 0] })
      .cyl(1.45, 1.15, 0.3, 8, WOOD_D, { p: [0, H + 0.1, 0], shade: 0 });
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + 0.4;
      m.ball(0.3 + (k % 2) * 0.12, 0x4f8a2b, { p: [Math.cos(a) * 1.5, 0.45, Math.sin(a) * 1.5], s: [1, 0.6, 1] }, 0);
    }
    const tanks = L;
    for (let k = 0; k < tanks; k++) {
      const a = (k / 3) * PI * 2 + PI;
      const x = Math.cos(a) * 1.42, z = Math.sin(a) * 1.42;
      m.cyl(0.36, 0.4, 1.3, 7, WOOD, { p: [x, 1.25, z] });
      m.cyl(0.42, 0.42, 0.1, 7, IRON, { p: [x, 0.95, z], shade: 0 }).cyl(0.4, 0.4, 0.1, 7, IRON, { p: [x, 1.6, z], shade: 0 });
      m.ball(0.3, 0x9dff4a, { p: [x, 2.05, z], glow: 2.4, shade: 0 }, 1);
      m.cyl(0.07, 0.07, H - 1.2, 5, 0xb87333, { p: [x * 0.8, (H + 2.0) / 2, z * 0.8] });
    }
    if (L >= 3) m.cyl(1.22, 1.26, 0.16, 8, GOLD, { p: [0, 0.5 + sh * 0.6, 0], shade: 0 });
    return m;
  });
  const pot = G('poison-p' + L, () => {
    const m = new Model()
      .cyl(1.08, 0.72, 0.95, 10, 0x2c3036, { p: [0, 0.5, 0] })
      .torus(1.06, 0.1, L >= 2 ? GOLD : IRON_L, { p: [0, 0.98, 0], r: [PI / 2, 0, 0], shade: 0 }, 14)
      .cyl(0.16, 0.24, 1.1, 6, 0xb87333, { p: [0, 1.05, 0.95], r: [0.9, 0, 0] })
      .cyl(0.2, 0.2, 0.14, 6, 0x8a5524, { p: [0, 1.38, 1.36], r: [0.9, 0, 0], shade: 0 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * PI * 2 + PI / 3;
      m.box(0.16, 0.6, 0.16, IRON, { p: [Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72] });
    }
    return m;
  });
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = H + 0.4;
  head.add(mesh(pot));
  const goo = new THREE.Mesh(G('poison-g', () => new Model().cyl(0.96, 0.96, 0.08, 10, 0xffffff, { shade: 0 })), glowMat(0x9dff4a, 0x58e010, 1.8));
  goo.position.y = 0.9;
  head.add(goo);
  root.add(head);
  return { root, head, recoil: null, spin: [], float: [], glow: goo, glowBase: 1.8, muzzleY: H + 1.9, muzzleLen: 1.3, height: H + 2 };
}

function lightning(L: number): TowerModel {
  const sh = 3.3 + L * 0.5, H = 0.5 + sh;
  const coils = 3 + L;
  const base = G('lightning-b' + L, () => {
    const m = new Model()
      .cyl(1.5, 1.8, 0.5, 8, 0x39404d, { p: [0, 0.25, 0] })
      .cyl(1.1, 1.35, 0.7, 8, 0x4b5565, { p: [0, 0.85, 0] })
      .cyl(0.3, 0.72, sh - 0.7, 8, 0x5c6677, { p: [0, 1.2 + (sh - 0.7) / 2, 0] });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * PI * 2;
      m.box(0.14, sh * 0.72, 0.14, 0x2a2f38, { p: [Math.cos(a) * 0.82, 1.2 + sh * 0.3, Math.sin(a) * 0.82], r: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] });
      m.cyl(0.2, 0.26, 0.5, 6, 0xc9d2de, { p: [Math.cos(a) * 1.2, 1.4, Math.sin(a) * 1.2] });
    }
    for (let k = 0; k < coils; k++) {
      const t = k / (coils - 1);
      m.torus(0.92 - t * 0.42, 0.085, 0xc77b3a, { p: [0, 1.75 + t * (sh - 1.6), 0], r: [PI / 2, 0, 0], shade: 0 }, 14);
    }
    m.cyl(0.42, 0.3, 0.3, 8, L >= 2 ? GOLD : 0x8a94a4, { p: [0, H + 0.1, 0], shade: 0 });
    if (L >= 3)
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * PI * 2 + PI / 3;
        m.cone(0.1, 1.2, 4, GOLD, { p: [Math.cos(a) * 0.75, H + 0.6, Math.sin(a) * 0.75], r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] });
      }
    return m;
  });
  const root = new THREE.Group();
  root.add(mesh(base));
  const head = new THREE.Group();
  head.position.y = H + 0.75;
  const orb = new THREE.Mesh(G('lightning-o', () => new Model().ball(0.5, 0xffffff, { shade: 0 }, 1)), glowMat(0xc8f6ff, 0x38c8ff, 2.0));
  orb.scale.setScalar(0.85 + L * 0.12);
  head.add(orb);
  root.add(head);
  return { root, head, recoil: null, spin: [orb], float: [], glow: orb, glowBase: 2.0, muzzleY: H + 0.75, muzzleLen: 0, height: H + 1.6 };
}

const BUILDERS: Record<TowerId, (L: number) => TowerModel> = { archer, cannon, ice, magic, poison, lightning };

export function buildTowerModel(id: TowerId, level: number): TowerModel {
  const m = BUILDERS[id](level);
  // Only the tower body casts a shadow: the small moving head pieces would each cost an extra
  // draw call in the shadow pass for a shadow nobody can see from the strategy camera.
  m.head.traverse((o) => (o.castShadow = false));
  return m;
}

/** Frees per-instance materials (geometries are cached and shared). */
export function disposeTowerModel(m: TowerModel) {
  m.root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (mat && !mat.userData.shared) mat.dispose();
  });
  m.root.removeFromParent();
}

import * as THREE from 'three';
import type { EnemyId } from '../config/enemies';
import { Model, MAT } from './geo';

export type PartKind = 'body' | 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'wingL' | 'wingR' | 'tail' | 'headL' | 'headR' | 'shell';
export interface EnemyPart {
  kind: PartKind;
  geo: THREE.BufferGeometry;
  pivot: [number, number, number];
}
export interface EnemyVisual {
  parts: EnemyPart[];
  /** Walk swing amplitude and forward lean. */
  swing: number;
  lean: number;
  /** Tentacled: limbs coil and lash all the time instead of swinging in step. */
  writhe?: boolean;
}

const PI = Math.PI;
const IRON = 0x4a4f58, STEEL = 0xb4bcc8, STEEL_D = 0x7d8794, WOOD = 0x7a4f2a, WOOD_D = 0x4e321a, BONE = 0xe4dfcf, GOLD = 0xe8b84a;

interface HOpts { skin: number; cloth: number; dark: number; bulk: number; head: number; arm: number; leg: number }
type Rig = Record<'body' | 'head' | 'armL' | 'armR' | 'legL' | 'legR', Model> & { pivots: Record<string, [number, number, number]>; hand: number; o: HOpts };

/** Base humanoid: six parts with geometry centred on their joint pivots. Faces +Z. */
function humanoid(o: HOpts): Rig {
  const b = o.bulk, L = 0.8 * o.leg, A = 0.72 * o.arm;
  const leg = () => new Model().box(0.27 * b, L, 0.3 * b, o.cloth, { p: [0, -L / 2, 0] }).box(0.29 * b, 0.16, 0.46 * b, o.dark, { p: [0, -L + 0.08, 0.08] });
  const arm = () => new Model().box(0.23 * b, A, 0.25 * b, o.skin, { p: [0, -A / 2 + 0.08, 0] }).ball(0.15 * b, o.skin, { p: [0, -A + 0.02, 0] }, 0);
  const body = new Model()
    .box(0.8 * b, 0.82, 0.48 * b, o.cloth, { p: [0, 0.43, 0] })
    .box(0.84 * b, 0.16, 0.52 * b, o.dark, { p: [0, 0.06, 0], shade: 0 });
  const hr = 0.3 * o.head;
  const head = new Model().ball(hr, o.skin, { p: [0, hr * 0.95, 0] }, 1);
  return {
    body, head, armL: arm(), armR: arm(), legL: leg(), legR: leg(), hand: -A + 0.02, o,
    pivots: { body: [0, L, 0], head: [0, L + 0.84, 0], armL: [0.53 * b, L + 0.74, 0], armR: [-0.53 * b, L + 0.74, 0], legL: [0.2 * b, L, 0], legR: [-0.2 * b, L, 0] },
  };
}
function eyes(m: Model, hr: number, color: number, glow: number, spread = 0.38) {
  for (const sx of [-1, 1]) m.box(hr * 0.26, hr * 0.2, 0.06, color, { p: [sx * hr * spread, hr * 1.02, hr * 0.9], glow, shade: 0 });
}
function finish(r: Rig, swing: number, lean: number, kinds: (keyof Rig['pivots'])[] = ['body', 'head', 'armL', 'armR', 'legL', 'legR']): EnemyVisual {
  return {
    swing, lean,
    parts: kinds.map((k) => {
      const geo = (r as unknown as Record<string, Model>)[k as string].build();
      geo.userData.shared = true;
      return { kind: k as PartKind, geo, pivot: r.pivots[k as string] };
    }),
  };
}

function goblin(): EnemyVisual {
  const r = humanoid({ skin: 0xc98f5a, cloth: 0x8a6a4a, dark: 0x3b2817, bulk: 0.95, head: 1.5, arm: 1.05, leg: 0.8 });
  const hr = 0.45;
  eyes(r.head, hr, 0xfff06a, 3.5);
  r.head.cone(0.14, 0.7, 4, 0xc98f5a, { p: [0.52, hr * 1.2, -0.05], r: [0, 0, -1.15] }).cone(0.14, 0.7, 4, 0xc98f5a, { p: [-0.52, hr * 1.2, -0.05], r: [0, 0, 1.15] });
  r.head.cone(0.09, 0.26, 4, 0xb07a48, { p: [0, hr * 0.8, hr * 1.02], r: [PI / 2, 0, 0] });
  r.head.cone(0.34, 0.4, 6, 0xd9c8a0, { p: [0, hr * 1.95, -0.02] });
  r.body.box(0.5, 0.5, 0.1, 0x8a6a3a, { p: [0, 0.5, 0.26] });
  r.armR.box(0.07, 0.07, 0.75, 0xcfd4da, { p: [0, r.hand, 0.38], glow: 1.2 }).box(0.26, 0.07, 0.07, WOOD_D, { p: [0, r.hand, 0.06] });
  return finish(r, 0.85, 0.2);
}

function skeleton(): EnemyVisual {
  const r = humanoid({ skin: BONE, cloth: BONE, dark: 0x8a8576, bulk: 0.55, head: 1.05, arm: 1, leg: 1 });
  // replace torso with a ribcage
  r.body = new Model().box(0.12, 0.86, 0.12, BONE, { p: [0, 0.43, -0.05] }).box(0.46, 0.12, 0.3, 0xcfc9b6, { p: [0, 0.05, 0] });
  for (let k = 0; k < 4; k++) r.body.box(0.6 - k * 0.05, 0.08, 0.36, BONE, { p: [0, 0.78 - k * 0.15, 0.02], shade: 0 });
  r.body.box(0.72, 0.1, 0.16, BONE, { p: [0, 0.84, 0] });
  const hr = 0.315;
  r.head.box(0.3, 0.2, 0.26, 0xd6d0bd, { p: [0, 0.08, 0.06] });
  eyes(r.head, hr, 0x101010, 1, 0.42);
  for (const sx of [-1, 1]) r.head.box(0.05, 0.05, 0.04, 0x8affd0, { p: [sx * hr * 0.42, hr * 1.02, hr * 0.93], glow: 5, shade: 0 });
  r.armR.box(0.08, 0.05, 1.15, 0x9a8f80, { p: [0, r.hand, 0.56] }).box(0.32, 0.07, 0.07, 0x5a4a3a, { p: [0, r.hand, 0.04] });
  r.armL.cyl(0.36, 0.36, 0.06, 8, 0x6a5a48, { p: [0.14, r.hand + 0.25, 0.05], r: [0, 0, PI / 2] }).ball(0.09, IRON, { p: [0.19, r.hand + 0.25, 0.05] }, 0);
  return finish(r, 0.7, 0.05);
}

function orc(): EnemyVisual {
  const r = humanoid({ skin: 0x9a5a3a, cloth: 0x5a4030, dark: 0x2e2118, bulk: 1.38, head: 1.1, arm: 1.1, leg: 0.9 });
  const hr = 0.33;
  eyes(r.head, hr, 0xff5a3a, 3);
  r.head.box(0.42, 0.2, 0.32, 0x86492e, { p: [0, 0.14, 0.16] });
  for (const sx of [-1, 1]) r.head.cone(0.05, 0.22, 4, 0xf4efe0, { p: [sx * 0.16, 0.3, 0.3] });
  r.head.box(0.1, 0.34, 0.5, 0x2a1d14, { p: [0, hr * 1.9, -0.05] });
  for (const sx of [-1, 1]) r.body.ball(0.3, IRON, { p: [sx * 0.62, 0.86, 0], s: [1, 0.7, 1] }, 0).cone(0.1, 0.34, 4, STEEL_D, { p: [sx * 0.68, 1.08, 0] });
  r.body.box(0.3, 0.9, 0.56, 0x6e4e34, { p: [0, 0.44, 0.05], r: [0, 0, 0.6] });
  // axe
  r.armR.cyl(0.05, 0.05, 1.5, 5, WOOD_D, { p: [0, r.hand, 0.4], r: [PI / 2, 0, 0] });
  r.armR.box(0.08, 0.62, 0.5, STEEL_D, { p: [0, r.hand + 0.12, 1.0] }).box(0.05, 0.76, 0.14, STEEL, { p: [0, r.hand + 0.12, 1.3], shade: 0 });
  return finish(r, 0.6, 0.16);
}

function knight(): EnemyVisual {
  const r = humanoid({ skin: STEEL, cloth: STEEL_D, dark: 0x4a5260, bulk: 1.1, head: 1.0, arm: 1, leg: 1 });
  const hr = 0.3;
  r.head.cyl(0.34, 0.34, 0.5, 8, STEEL, { p: [0, 0.3, 0] }).cone(0.36, 0.3, 8, STEEL_D, { p: [0, 0.68, 0] });
  r.head.box(0.46, 0.07, 0.1, 0x0c0c10, { p: [0, 0.36, 0.31], shade: 0 }).box(0.07, 0.3, 0.1, 0x0c0c10, { p: [0, 0.26, 0.31], shade: 0 });
  r.head.box(0.08, 0.5, 0.6, 0xc92f2f, { p: [0, 0.95, -0.12], r: [-0.4, 0, 0] });
  r.body.box(0.6, 0.95, 0.06, 0x2f58a8, { p: [0, 0.34, 0.3] }).gem(0.13, GOLD, { p: [0, 0.52, 0.34], s: [1, 1, 0.4], shade: 0 });
  for (const sx of [-1, 1]) r.body.ball(0.28, STEEL, { p: [sx * 0.52, 0.86, 0], s: [1, 0.75, 1] }, 0);
  r.body.box(0.7, 1.15, 0.06, 0x24468a, { p: [0, 0.2, -0.3], r: [0.12, 0, 0] });
  // kite shield
  r.armL.poly([[0.2, 0.1, -0.3], [0.2, 0.1, 0.34], [0.2, -0.5, 0.26], [0.2, -0.95, 0.02], [0.2, -0.5, -0.22]], 0x2f58a8).box(0.05, 0.7, 0.1, GOLD, { p: [0.23, -0.35, 0.02], shade: 0 }).box(0.05, 0.1, 0.5, GOLD, { p: [0.23, -0.25, 0.02], shade: 0 });
  r.armR.box(0.09, 0.05, 1.3, 0xe4e9f0, { p: [0, r.hand, 0.68], glow: 1.25 }).box(0.36, 0.08, 0.08, GOLD, { p: [0, r.hand, 0.06], shade: 0 });
  return finish(r, 0.5, 0.03);
}

function troll(): EnemyVisual {
  const r = humanoid({ skin: 0xb89a6a, cloth: 0x5a4a3a, dark: 0x3a2c20, bulk: 1.55, head: 0.95, arm: 1.5, leg: 0.8 });
  const hr = 0.285;
  eyes(r.head, hr, 0xffd23a, 3);
  r.head.box(0.44, 0.22, 0.34, 0xa3875a, { p: [0, 0.1, 0.14] }).cone(0.1, 0.24, 5, 0xa3875a, { p: [0, 0.3, 0.34], r: [PI / 2, 0, 0] });
  for (const sx of [-1, 1]) {
    r.head.cone(0.06, 0.26, 4, 0xf0ead8, { p: [sx * 0.17, 0.26, 0.28] });
    r.head.cone(0.1, 0.34, 4, 0xb89a6a, { p: [sx * 0.34, 0.34, 0], r: [0, 0, -sx * 1.2] });
  }
  r.body.ball(0.62, 0xc8ab7a, { p: [0, 0.3, 0.14], s: [1.1, 0.95, 0.9] }, 1).ball(0.5, 0xb89a6a, { p: [0, 0.92, -0.14], s: [1.5, 0.7, 1] }, 0);
  for (let k = 0; k < 3; k++) r.body.cone(0.1, 0.3, 4, 0x8a6f48, { p: [(k - 1) * 0.3, 1.25, -0.25] });
  r.armR.cyl(0.26, 0.1, 1.9, 6, WOOD, { p: [0, r.hand - 0.1, 0.75], r: [PI / 2, 0, 0] });
  for (let k = 0; k < 4; k++) r.armR.cone(0.07, 0.22, 4, 0xcfd4da, { p: [Math.cos(k * 1.57) * 0.25, r.hand - 0.1 + Math.sin(k * 1.57) * 0.25, 1.4], r: [Math.sin(k * 1.57) * 1.57, 0, -Math.cos(k * 1.57) * 1.57] });
  return finish(r, 0.5, 0.3);
}

function boss(): EnemyVisual {
  const r = humanoid({ skin: 0x1f1d24, cloth: 0x18161c, dark: 0x0e0d12, bulk: 1.3, head: 1.0, arm: 1.05, leg: 1 });
  const RED = 0x9c1f1f;
  r.head.cyl(0.34, 0.36, 0.52, 8, 0x26232c, { p: [0, 0.3, 0] }).cone(0.37, 0.28, 8, 0x1a181f, { p: [0, 0.68, 0] });
  for (const sx of [-1, 1]) {
    r.head.box(0.13, 0.07, 0.1, 0xff4a1a, { p: [sx * 0.13, 0.36, 0.32], glow: 7, shade: 0 });
    r.head.cone(0.1, 0.7, 5, 0xd8cfb8, { p: [sx * 0.46, 0.68, 0], r: [0, 0, -sx * 0.75] });
    r.head.cone(0.06, 0.4, 5, 0xd8cfb8, { p: [sx * 0.7, 1.05, 0], r: [0, 0, sx * 0.15] });
  }
  r.head.gem(0.1, GOLD, { p: [0, 0.6, 0.33], shade: 0 });
  r.body.box(0.9, 0.5, 0.56, 0x2a2730, { p: [0, 0.62, 0.02] }).box(0.36, 0.86, 0.08, RED, { p: [0, 0.4, 0.34] }).gem(0.14, 0xff6a2a, { p: [0, 0.6, 0.4], s: [1, 1, 0.5], glow: 5, shade: 0 });
  for (const sx of [-1, 1]) {
    r.body.ball(0.36, 0x2a2730, { p: [sx * 0.68, 0.9, 0], s: [1.1, 0.8, 1.1] }, 0);
    for (let k = 0; k < 3; k++) r.body.cone(0.07, 0.34, 4, GOLD, { p: [sx * (0.6 + k * 0.13), 1.14 - k * 0.04, 0], r: [0, 0, -sx * (0.2 + k * 0.3)] });
  }
  r.body.poly([[-0.62, 0.9, -0.32], [0.62, 0.9, -0.32], [0.9, -0.85, -0.75], [0, -0.7, -0.9], [-0.9, -0.85, -0.75]], RED, { shade: 0.5 });
  r.body.box(1.08, 0.2, 0.64, GOLD, { p: [0, 0.06, 0], shade: 0 });
  // greatsword
  r.armR.box(0.16, 0.06, 2.1, 0x3a3540, { p: [0, r.hand, 1.1] }).box(0.05, 0.02, 1.9, 0xff5a1a, { p: [0, r.hand + 0.04, 1.1], glow: 5, shade: 0 });
  r.armR.box(0.6, 0.1, 0.12, GOLD, { p: [0, r.hand, 0.08], shade: 0 }).cone(0.09, 0.34, 4, 0x3a3540, { p: [0, r.hand, 2.3], r: [PI / 2, 0, 0] });
  for (const k of ['armL', 'armR'] as const) r[k].box(0.36, 0.3, 0.38, 0x2a2730, { p: [0, r.hand + 0.24, 0] });
  for (const k of ['legL', 'legR'] as const) r[k].box(0.4, 0.34, 0.44, 0x2a2730, { p: [0, -0.5, 0.02] }).cone(0.08, 0.22, 4, GOLD, { p: [0, -0.36, 0.26], r: [PI / 2, 0, 0] });
  return finish(r, 0.42, 0.04);
}

const mk = (kind: PartKind, m: Model, pivot: [number, number, number]): EnemyPart => {
  const geo = m.build();
  geo.userData.shared = true;
  return { kind, geo, pivot };
};

/** Dune Wyrm: a horned sand serpent. Long, low silhouette with a reared head. */
function wyrm(): EnemyVisual {
  const SAND = 0xc9a25a, SAND_D = 0x8a6a34, BELLY = 0xead9a8, HORN = 0x3a2a1c;
  const body = new Model();
  const coil: [number, number, number][] = [[0.55, 0.55, 0.5], [0.72, 0.62, -0.35], [0.5, 0.56, -1.25], [0.34, 0.5, -2.1], [0.26, 0.42, -2.9]];
  for (const [y, r, z] of coil) {
    body.ball(r, SAND, { p: [0, y, z], s: [1, 0.95, 1.25] }, 1);
    body.ball(r * 0.8, BELLY, { p: [0, y - r * 0.35, z], s: [0.9, 0.7, 1.2] }, 0);
    body.cone(r * 0.3, r * 0.85, 4, SAND_D, { p: [0, y + r * 0.95, z] });
  }
  body.cyl(0.4, 0.58, 2.0, 7, SAND, { p: [0, 1.4, 0.95], r: [0.38, 0, 0] });
  for (let k = 0; k < 4; k++) body.box(0.6 - k * 0.05, 0.1, 0.3, BELLY, { p: [0, 0.75 + k * 0.4, 1.12 + k * 0.16], r: [0.38, 0, 0], shade: 0 });
  for (let k = 0; k < 3; k++) body.cone(0.12, 0.4, 4, SAND_D, { p: [0, 1.0 + k * 0.45, 0.42 + k * 0.18], r: [-1.0, 0, 0] });
  const head = new Model()
    .box(0.96, 0.56, 1.3, SAND, { p: [0, 0.1, 0.5] })
    .box(0.76, 0.24, 1.1, SAND_D, { p: [0, -0.34, 0.46], r: [0.26, 0, 0] })
    .box(1.12, 0.42, 0.5, SAND_D, { p: [0, 0.18, -0.14] });
  for (const sx of [-1, 1]) {
    head.cone(0.16, 1.2, 5, HORN, { p: [sx * 0.44, 0.62, -0.36], r: [-0.95, 0, -sx * 0.35] });
    head.cone(0.1, 0.6, 4, HORN, { p: [sx * 0.66, 0.24, -0.2], r: [-0.3, 0, -sx * 1.2] });
    head.box(0.1, 0.14, 0.26, 0xffb02a, { p: [sx * 0.46, 0.26, 0.76], glow: 6, shade: 0 });
    for (let k = 0; k < 3; k++) head.cone(0.06, 0.26, 4, 0xf4efe0, { p: [sx * 0.34, -0.16, 0.6 + k * 0.22], r: [PI, 0, 0] });
    head.cone(0.08, 0.5, 4, 0xf4efe0, { p: [sx * 0.36, -0.26, 1.16], r: [PI * 0.62, 0, 0] });
  }
  const tail = new Model()
    .cyl(0.08, 0.24, 1.5, 6, SAND, { p: [0, 0, -0.7], r: [-PI / 2, 0, 0] })
    .gem(0.22, HORN, { p: [0, 0.04, -1.55], s: [0.8, 0.8, 1.5] });
  for (let k = 0; k < 3; k++) tail.cone(0.06, 0.3, 4, SAND_D, { p: [0, 0.2, -0.3 - k * 0.4] });
  return { swing: 0.6, lean: 0, parts: [mk('body', body, [0, 0, 0]), mk('head', head, [0, 2.35, 1.3]), mk('tail', tail, [0, 0.4, -3.1])] };
}

/** Elder Treant: a walking tree. Wide canopy crown and branch arms. */
function treant(): EnemyVisual {
  const BARK = 0x5e4630, BARK_D = 0x3a2a1c, MOSS = 0x4f8a36, LEAF = 0x3f9a44, LEAF_L = 0x7cc24a;
  const r = humanoid({ skin: BARK, cloth: BARK, dark: BARK_D, bulk: 1.3, head: 1.0, arm: 1.35, leg: 0.9 });
  r.body.cyl(0.5, 0.62, 0.9, 7, BARK, { p: [0, 0.45, 0] }).box(0.5, 0.2, 0.5, MOSS, { p: [0.22, 0.86, 0.02], shade: 0 }).box(0.4, 0.3, 0.1, MOSS, { p: [-0.2, 0.3, 0.3] });
  r.body.gem(0.17, 0xb6ff5a, { p: [0, 0.55, 0.33], s: [1, 1.3, 0.5], glow: 5, shade: 0 });
  for (const sx of [-1, 1]) r.body.ball(0.34, BARK_D, { p: [sx * 0.64, 0.84, 0], s: [1.1, 0.8, 1] }, 0).cone(0.09, 0.5, 4, BARK, { p: [sx * 0.74, 1.1, -0.05], r: [0, 0, -sx * 0.5] });
  r.head = new Model().cyl(0.3, 0.38, 0.5, 7, BARK, { p: [0, 0.25, 0] }).box(0.3, 0.1, 0.1, BARK_D, { p: [0, 0.1, 0.33], shade: 0 });
  for (const sx of [-1, 1]) r.head.box(0.12, 0.09, 0.08, 0xb6ff5a, { p: [sx * 0.15, 0.32, 0.31], glow: 7, shade: 0 }).cone(0.07, 0.5, 4, BARK_D, { p: [sx * 0.34, 0.5, 0], r: [0, 0, -sx * 0.9] });
  const crown: [number, number, number, number][] = [[0, 0.95, 0, 0.62], [0.5, 0.78, 0.1, 0.42], [-0.5, 0.8, -0.1, 0.44], [0.1, 0.82, -0.48, 0.4], [-0.08, 1.34, 0.05, 0.4]];
  crown.forEach(([x, y, z, rr], k) => r.head.ball(rr, k % 2 ? LEAF_L : LEAF, { p: [x, y, z], s: [1.1, 0.85, 1.1] }, 1));
  for (const k of ['armL', 'armR'] as const) {
    const sx = k === 'armL' ? 1 : -1;
    for (let f = 0; f < 3; f++) r[k].cone(0.07, 0.46, 4, BARK_D, { p: [sx * (f - 1) * 0.12, r.hand - 0.2, (f - 1) * 0.12], r: [PI + (f - 1) * 0.35, 0, sx * 0.2] });
    r[k].ball(0.24, LEAF, { p: [sx * 0.12, 0.05, -0.05], s: [1, 0.7, 1] }, 0);
  }
  for (const k of ['legL', 'legR'] as const) for (let f = 0; f < 3; f++) r[k].cone(0.12, 0.5, 4, BARK_D, { p: [(f - 1) * 0.22, -0.62, 0.22 - Math.abs(f - 1) * 0.1], r: [PI * 0.62, 0, (f - 1) * -0.5] });
  return finish(r, 0.38, 0.06);
}

/** Frost Giant: a towering ice-blue brute with a crystal maul. */
function giant(): EnemyVisual {
  const SKIN = 0x9fc6e6, SKIN_D = 0x6c93b8, FUR = 0xeef4fa, HIDE = 0x4c5a74, ICE = 0xbff2ff;
  const r = humanoid({ skin: SKIN, cloth: HIDE, dark: 0x2c3448, bulk: 1.45, head: 1.0, arm: 1.2, leg: 1 });
  const hr = 0.3;
  eyes(r.head, hr, 0x7af0ff, 7);
  r.head.box(0.46, 0.2, 0.32, SKIN_D, { p: [0, 0.14, 0.14] }).box(0.52, 0.12, 0.4, 0x3a4660, { p: [0, 0.52, 0.02] });
  for (let k = 0; k < 5; k++) r.head.cone(0.07, 0.34 + (k === 2 ? 0.16 : 0), 4, FUR, { p: [(k - 2) * 0.1, -0.04, 0.26], r: [PI, 0, 0] });
  for (const sx of [-1, 1]) r.head.cone(0.1, 0.56, 5, ICE, { p: [sx * 0.34, 0.66, 0], r: [0, 0, -sx * 0.6], glow: 1.6 });
  r.body.ball(0.6, SKIN, { p: [0, 0.5, 0.06], s: [1.15, 0.9, 0.85] }, 1).box(1.3, 0.2, 0.66, 0x2c3448, { p: [0, 0.08, 0], shade: 0 });
  for (const sx of [-1, 1]) r.body.ball(0.4, FUR, { p: [sx * 0.66, 0.92, -0.02], s: [1.1, 0.75, 1.1] }, 1);
  r.body.ball(0.36, FUR, { p: [0, 0.98, -0.2], s: [1.6, 0.6, 1] }, 0);
  for (let k = 0; k < 3; k++) r.body.cone(0.13, 0.62 - Math.abs(k - 1) * 0.14, 4, ICE, { p: [(k - 1) * 0.34, 1.02, -0.34], r: [-0.45, 0, (k - 1) * -0.3], glow: 2.2 });
  // crystal maul
  r.armR.cyl(0.07, 0.07, 1.7, 5, 0x3a2f28, { p: [0, r.hand, 0.6], r: [PI / 2, 0, 0] });
  r.armR.gem(0.46, ICE, { p: [0, r.hand, 1.5], s: [1, 1.2, 1], glow: 2.6 }).box(0.6, 0.12, 0.3, 0x3a4660, { p: [0, r.hand, 1.5] });
  r.armL.box(0.34, 0.3, 0.36, HIDE, { p: [0, r.hand + 0.26, 0] });
  for (const k of ['legL', 'legR'] as const) r[k].box(0.46, 0.22, 0.5, FUR, { p: [0, -0.56, 0.04] });
  return finish(r, 0.4, 0.05);
}

/** Rockslide Titan: boulders stacked into a man. */
function titan(): EnemyVisual {
  const ROCK = 0xa8553a, ROCK_D = 0x6e3524, ROCK_L = 0xc97a52, GLOW = 0xffb347;
  const r = humanoid({ skin: ROCK, cloth: ROCK_D, dark: 0x3e1f16, bulk: 1.5, head: 0.85, arm: 1.3, leg: 0.85 });
  r.body.ball(0.72, ROCK, { p: [0, 0.5, 0], s: [1.2, 0.95, 0.9] }, 0).ball(0.5, ROCK_L, { p: [0.3, 0.95, -0.1], s: [1.2, 0.7, 1] }, 0).ball(0.46, ROCK_D, { p: [-0.36, 0.9, 0.05] }, 0);
  r.body.box(0.12, 0.5, 0.08, GLOW, { p: [0.05, 0.5, 0.6], r: [0, 0, 0.4], glow: 4, shade: 0 }).box(0.1, 0.34, 0.08, GLOW, { p: [-0.2, 0.34, 0.58], r: [0, 0, -0.6], glow: 4, shade: 0 });
  r.head = new Model().ball(0.34, ROCK_D, { p: [0, 0.26, 0], s: [1.1, 0.9, 1] }, 0).box(0.4, 0.07, 0.08, GLOW, { p: [0, 0.3, 0.3], glow: 6, shade: 0 });
  for (const k of ['armL', 'armR'] as const) r[k].ball(0.36, ROCK_L, { p: [0, r.hand, 0], s: [1, 1.1, 1] }, 0).ball(0.3, ROCK_D, { p: [0, 0.02, 0] }, 0);
  r.armR.ball(0.5, ROCK, { p: [0, r.hand - 0.1, 0.5] }, 0);
  for (const k of ['legL', 'legR'] as const) r[k].ball(0.3, ROCK_L, { p: [0, -0.5, 0.05], s: [1.1, 0.8, 1.3] }, 0);
  return finish(r, 0.36, 0.1);
}

/** Lich King: robed skeleton with a crown and a soul-fire staff. */
function lich(): EnemyVisual {
  const ROBE = 0x2c2440, ROBE_L = 0x4a3a6e, SOUL = 0x6affc8;
  const r = humanoid({ skin: BONE, cloth: ROBE, dark: 0x16121f, bulk: 0.9, head: 1.05, arm: 1.1, leg: 1.05 });
  r.body.cyl(0.36, 0.7, 1.75, 7, ROBE, { p: [0, -0.02, 0] }).box(0.2, 1.5, 0.06, ROBE_L, { p: [0, 0.05, 0.5], r: [-0.2, 0, 0] });
  for (const sx of [-1, 1]) r.body.cone(0.3, 0.5, 5, ROBE_L, { p: [sx * 0.5, 0.86, 0], r: [0, 0, -sx * 0.5] });
  r.body.gem(0.13, SOUL, { p: [0, 0.6, 0.34], glow: 6, shade: 0 });
  const hr = 0.315;
  eyes(r.head, hr, SOUL, 8, 0.42);
  r.head.box(0.3, 0.2, 0.26, 0xd6d0bd, { p: [0, 0.08, 0.06] }).cyl(0.34, 0.32, 0.12, 8, GOLD, { p: [0, 0.56, 0], shade: 0 });
  for (let k = 0; k < 5; k++) r.head.cone(0.06, 0.3, 4, GOLD, { p: [Math.sin(k * 1.257) * 0.3, 0.74, Math.cos(k * 1.257) * 0.3], shade: 0 });
  r.armR.cyl(0.05, 0.05, 2.5, 5, 0x1a1622, { p: [0, r.hand + 0.5, 0.2] }).gem(0.24, SOUL, { p: [0, r.hand + 1.9, 0.2], glow: 7, shade: 0 });
  for (const sx of [-1, 1]) r.armR.cone(0.06, 0.4, 4, BONE, { p: [sx * 0.2, r.hand + 1.78, 0.2], r: [0, 0, sx * 0.5] });
  return finish(r, 0.3, 0.04);
}

/** Infernal Lord: a horned, molten-cracked king with a burning blade. */
function infernal(): EnemyVisual {
  const ASH = 0x2a2226, ASH_L = 0x45383c, LAVA = 0xff6a1a, HOT = 0xffc24a;
  const r = humanoid({ skin: ASH, cloth: ASH_L, dark: 0x140f12, bulk: 1.35, head: 1.0, arm: 1.1, leg: 1 });
  const hr = 0.3;
  eyes(r.head, hr, HOT, 8);
  r.head.box(0.3, 0.06, 0.08, LAVA, { p: [0, 0.12, 0.28], glow: 5, shade: 0 });
  for (const sx of [-1, 1]) r.head.cone(0.12, 0.8, 5, 0x1a1416, { p: [sx * 0.36, 0.66, -0.05], r: [-0.3, 0, -sx * 0.5] }).cone(0.07, 0.4, 4, LAVA, { p: [sx * 0.52, 1.0, -0.14], r: [-0.3, 0, -sx * 0.2], glow: 3, shade: 0 });
  r.body.box(0.95, 0.5, 0.58, ASH_L, { p: [0, 0.64, 0.02] }).gem(0.2, HOT, { p: [0, 0.6, 0.34], s: [1, 1, 0.5], glow: 7, shade: 0 });
  for (let k = 0; k < 4; k++) r.body.box(0.07, 0.34, 0.06, LAVA, { p: [(k - 1.5) * 0.24, 0.3 + (k % 2) * 0.12, 0.3], r: [0, 0, (k - 1.5) * 0.3], glow: 5, shade: 0 });
  for (const sx of [-1, 1]) r.body.ball(0.38, ASH, { p: [sx * 0.7, 0.92, 0], s: [1.1, 0.8, 1.1] }, 0).cone(0.12, 0.5, 4, LAVA, { p: [sx * 0.8, 1.2, 0], r: [0, 0, -sx * 0.4], glow: 3 });
  r.body.poly([[-0.6, 0.9, -0.32], [0.6, 0.9, -0.32], [0.8, -0.8, -0.7], [0, -0.55, -0.85], [-0.8, -0.8, -0.7]], 0x7a1c10, { shade: 0.5 });
  r.armR.box(0.2, 0.07, 2.2, 0x1a1416, { p: [0, r.hand, 1.15] }).box(0.1, 0.03, 2.0, HOT, { p: [0, r.hand + 0.05, 1.15], glow: 7, shade: 0 }).box(0.6, 0.1, 0.12, ASH_L, { p: [0, r.hand, 0.08] });
  for (const k of ['legL', 'legR'] as const) r[k].box(0.42, 0.3, 0.46, ASH_L, { p: [0, -0.5, 0.02] }).box(0.1, 0.3, 0.06, LAVA, { p: [0, -0.3, 0.2], glow: 4, shade: 0 });
  return finish(r, 0.42, 0.04);
}

/** Void Herald: a tall hooded figure with a star for a face and orbiting shards. */
function herald(): EnemyVisual {
  const ROBE = 0x1c1840, ROBE_L = 0x3a2f7a, STAR = 0xc9a8ff, CYAN = 0x7ae8ff;
  const r = humanoid({ skin: 0x0e0c20, cloth: ROBE, dark: 0x0a0818, bulk: 0.85, head: 1.1, arm: 1.25, leg: 1.1 });
  r.body.cyl(0.3, 0.78, 1.9, 6, ROBE, { p: [0, -0.06, 0] }).box(0.16, 1.6, 0.06, ROBE_L, { p: [0, 0, 0.54], r: [-0.22, 0, 0] });
  r.body.cyl(0.62, 0.5, 0.2, 6, ROBE_L, { p: [0, 0.86, 0] });
  for (let k = 0; k < 3; k++) r.body.gem(0.14, k === 1 ? CYAN : STAR, { p: [Math.sin(k * 2.1) * 0.95, 0.9 + k * 0.25, Math.cos(k * 2.1) * 0.8 - 0.2], s: [0.7, 1.5, 0.7], glow: 6, shade: 0 });
  r.head = new Model().cone(0.42, 0.95, 6, ROBE, { p: [0, 0.5, -0.06] }).ball(0.26, 0x05040c, { p: [0, 0.3, 0.1] }, 0).gem(0.14, STAR, { p: [0, 0.32, 0.32], glow: 9, shade: 0 });
  for (const k of ['armL', 'armR'] as const) r[k].cone(0.24, 0.6, 5, ROBE_L, { p: [0, r.hand + 0.3, 0], r: [PI, 0, 0] });
  r.armL.gem(0.2, CYAN, { p: [0, r.hand - 0.3, 0.1], glow: 8, shade: 0 });
  return finish(r, 0.22, 0.02);
}

/** Crystal Golem: a stone core grown over with glowing crystal. */
function golem(): EnemyVisual {
  const ROCK = 0x4a5068, ROCK_D = 0x2e3244, CRY = 0x5ae0ff, CRY2 = 0xb07aff;
  const r = humanoid({ skin: ROCK, cloth: ROCK_D, dark: 0x1c1e2c, bulk: 1.5, head: 0.85, arm: 1.3, leg: 0.85 });
  r.body.ball(0.7, ROCK, { p: [0, 0.5, 0], s: [1.2, 0.95, 0.9] }, 0).gem(0.22, CRY, { p: [0, 0.5, 0.52], glow: 6, shade: 0 });
  for (let k = 0; k < 5; k++) r.body.cone(0.2, 0.9 + (k % 2) * 0.45, 5, k % 2 ? CRY2 : CRY, { p: [(k - 2) * 0.3, 1.05, -0.15], r: [-0.4, 0, (k - 2) * -0.35], glow: 3, shade: 0 });
  r.head = new Model().ball(0.32, ROCK_D, { p: [0, 0.26, 0] }, 0).box(0.36, 0.07, 0.08, CRY, { p: [0, 0.3, 0.28], glow: 7, shade: 0 }).cone(0.12, 0.5, 5, CRY2, { p: [0, 0.72, 0], glow: 3, shade: 0 });
  for (const k of ['armL', 'armR'] as const) r[k].gem(0.34, CRY, { p: [0, r.hand, 0], s: [1, 1.4, 1], glow: 2.5, shade: 0 }).ball(0.3, ROCK, { p: [0, 0.02, 0] }, 0);
  for (const k of ['legL', 'legR'] as const) r[k].ball(0.3, ROCK, { p: [0, -0.5, 0.05], s: [1.1, 0.8, 1.3] }, 0);
  return finish(r, 0.34, 0.1);
}

type V3 = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);

/** A cone from a base point to a tip: teeth, claws and spines. */
function spike(m: Model, from: V3, to: V3, r: number, seg: number, color: number, t: { glow?: number; shade?: number } = {}) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), len = d.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  a.addScaledVector(d, 0.5);
  m.cone(r, len, seg, color, { p: [a.x, a.y, a.z], r: [e.x, e.y, e.z], ...t });
}

/** A smooth tapering tentacle through the given points, with pale suckers down the inside of its curl. */
function tentacle(m: Model, pts: V3[], r0: number, r1: number, color: number, sucker: number, suckers: number, rings = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
  const seg = 6, geo = new THREE.TubeGeometry(curve, rings, 1, seg);
  const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  const rad = (k: number) => (k === 1 ? 0 : r0 + (r1 - r0) * Math.pow(k, 0.8)); // closed to a point at the tip
  for (let i = 0; i <= rings; i++) {
    curve.getPointAt(i / rings, c);
    for (let j = 0; j <= seg; j++) {
      const n = i * (seg + 1) + j;
      v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(rad(i / rings)).add(c);
      pos.setXYZ(n, v.x, v.y, v.z);
    }
  }
  m.add(geo, color, { shade: 0.45 });
  const t0 = new THREE.Vector3(), t1 = new THREE.Vector3();
  for (let i = 0; i < suckers; i++) {
    const k = 0.3 + (0.62 * i) / Math.max(1, suckers - 1);
    curve.getPointAt(k, c);
    curve.getTangentAt(k - 0.06, t0);
    curve.getTangentAt(k + 0.06, t1);
    t1.sub(t0).normalize().multiplyScalar(rad(k) * 0.9);
    m.gem(rad(k) * 0.62, sucker, { p: [c.x + t1.x, c.y + t1.y, c.z + t1.z], shade: 0 });
  }
}

/**
 * Kraken: a black-violet abyssal thing. A ring of fangs around a burning throat, a crowd of slit eyes under
 * a horned brow, a spined mantle swept back like a hood, and two barbed tentacles reared up to strike.
 */
function kraken(): EnemyVisual {
  const HIDE = 0x3a1f4c, HIDE_D = 0x21122e, BELLY = 0x7a2f52, SUCK = 0xe0a8a0, FANG = 0xf2e8cc, EYE = 0xd8ff3a, MAW = 0xff3a18;
  const body = new Model()
    .ball(0.85, HIDE, { p: [0, 0.12, 0], s: [1.15, 0.85, 1.05], shade: 0.5 }, 1)
    .ball(0.6, BELLY, { p: [0, 0.12, 0.5], s: [1.15, 1, 0.8] }, 1);
  // the maw, tipped up so that it shows from the battle camera
  const tilt = -0.45, ct = Math.cos(tilt), st = Math.sin(tilt);
  const maw = (x: number, y: number, z: number): V3 => [x, 0.24 + y * ct - z * st, 0.86 + y * st + z * ct];
  body.torus(0.46, 0.13, HIDE_D, { p: maw(0, 0, 0.06), r: [tilt, 0, 0], s: [1.25, 1, 1], shade: 0 }, 12);
  body.ball(0.42, 0x12040a, { p: maw(0, 0, 0), r: [tilt, 0, 0], s: [1.25, 1, 0.3], shade: 0 }, 1);
  body.ball(0.3, MAW, { p: maw(0, 0, 0.06), r: [tilt, 0, 0], s: [1.3, 0.95, 0.3], glow: 1.1, shade: 0.7 }, 1);
  body.ball(0.13, 0x0a0206, { p: maw(0, -0.02, 0.14), r: [tilt, 0, 0], s: [1.5, 1, 0.4], shade: 0 }, 1);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * PI * 2 + PI / 12, x = Math.cos(a) * 1.25, y = Math.sin(a), len = Math.abs(y) > 0.9 ? 0.46 : 0.28;
    spike(body, maw(x * 0.45, y * 0.45, 0.1), maw(x * (0.45 - len * 0.55), y * (0.45 - len * 0.55), 0.1 + len * 0.9), 0.085, 4, FANG, { shade: 0 });
  }

  const head = new Model()
    .ball(0.74, HIDE, { p: [0, 0.42, -0.22], s: [1, 1.05, 1.1], shade: 0.5 }, 1);
  spike(head, [0, 0.55, -0.35], [0, 1.6, -1.35], 0.66, 7, HIDE, { shade: 0.3 });
  // crest of spines down the hood, and torn fins either side
  for (let k = 0; k < 4; k++) spike(head, [0, 1.0 + k * 0.13, -0.2 - k * 0.26], [0, 1.5 + k * 0.15, -0.35 - k * 0.32], 0.1, 4, FANG);
  for (const s of [-1, 1]) {
    head.poly([[s * 0.45, 0.5, -0.3], [s * 1.35, 1.25, -0.55], [s * 1.05, 0.85, -0.75], [s * 1.4, 0.75, -1.05], [s * 0.95, 0.6, -1.0], [s * 1.05, 0.3, -1.3], [s * 0.4, 0.5, -0.95]], BELLY, { shade: 0.3 });
    // heavy brow in a scowl, with a horn at its outer end
    head.box(0.6, 0.17, 0.32, HIDE_D, { p: [s * 0.32, 0.62, 0.46], r: [0.25, s * 0.35, s * 0.5], shade: 0 });
    spike(head, [s * 0.55, 0.72, 0.3], [s * 0.98, 1.35, 0.42], 0.13, 5, FANG);
    // one great slit eye a side, two lesser ones behind it
    head.ball(0.19, EYE, { p: [s * 0.34, 0.42, 0.5], s: [1.15, 0.75, 0.6], r: [0, s * 0.4, s * 0.45], glow: 3, shade: 0 }, 1);
    head.box(0.05, 0.24, 0.05, 0x050208, { p: [s * 0.36, 0.42, 0.615], r: [0, s * 0.4, s * 0.1], shade: 0 });
    head.ball(0.085, EYE, { p: [s * 0.63, 0.46, 0.24], glow: 3, shade: 0 }, 0);
    head.ball(0.065, EYE, { p: [s * 0.7, 0.62, 0.04], glow: 3, shade: 0 }, 0);
  }

  // striking tentacles: reared up over the head, hooked claws around the tips
  const arm = (s: number) => {
    const m = new Model();
    tentacle(m, [[0, -0.15, -0.1], [s * 0.6, -0.05, 0], [s * 1.05, 0.5, 0.05], [s * 1.0, 1.2, 0.1], [s * 0.72, 1.65, 0.45], [s * 0.42, 1.55, 0.9], [s * 0.35, 1.15, 1.1]], 0.27, 0.1, HIDE, SUCK, 8, 16);
    spike(m, [s * 0.35, 1.2, 1.08], [s * 0.3, 0.7, 1.12], 0.15, 5, FANG);
    for (const [x, y, z] of [[1.0, 1.25, 0.05], [0.8, 1.62, 0.35], [0.5, 1.66, 0.75]]) spike(m, [s * x, y, z], [s * (x + 0.22), y + 0.36, z + 0.05], 0.09, 4, FANG);
    return m;
  };
  // crawling tentacles: three a side, spread over the ground with lifted tips
  const legs = (s: number) => {
    const m = new Model();
    tentacle(m, [[0, 0.05, 0.1], [s * 0.35, -0.22, 0.7], [s * 0.5, -0.5, 1.2], [s * 0.85, -0.5, 1.6], [s * 1.2, -0.25, 1.55], [s * 1.2, 0.05, 1.3]], 0.27, 0.06, HIDE, SUCK, 4);
    tentacle(m, [[0, 0.05, 0], [s * 0.75, -0.2, 0.1], [s * 1.3, -0.5, 0.25], [s * 1.85, -0.48, 0.05], [s * 2.05, -0.2, -0.3], [s * 1.85, 0.08, -0.45]], 0.29, 0.06, HIDE, SUCK, 4);
    tentacle(m, [[0, 0.05, -0.1], [s * 0.45, -0.22, -0.65], [s * 0.75, -0.5, -1.2], [s * 0.6, -0.5, -1.75], [s * 0.9, -0.3, -2.05], [s * 1.15, -0.02, -1.9]], 0.27, 0.06, HIDE_D, SUCK, 3);
    return m;
  };
  return {
    swing: 0.3, lean: 0.05, writhe: true,
    parts: [mk('body', body, [0, 0.85, 0]), mk('head', head, [0, 1.3, 0]), mk('armL', arm(1), [0.72, 1.15, 0.05]), mk('armR', arm(-1), [-0.72, 1.15, 0.05]), mk('legL', legs(1), [0.45, 0.62, 0]), mk('legR', legs(-1), [-0.45, 0.62, 0])],
  };
}

/** Storm Roc: a broad-winged thunderbird. */
function roc(): EnemyVisual {
  const FEATHER = 0xeef2f8, WING = 0x3f5f9a, WING_D = 0x27406e, BEAK = 0xf0b63a, BOLT = 0x9fe8ff;
  const body = new Model().ball(1, FEATHER, { s: [0.7, 0.66, 1.35] }, 1).ball(0.6, WING, { p: [0, 0.3, -0.3], s: [0.9, 0.6, 1.4] }, 0);
  for (const sx of [-1, 1]) body.cone(0.12, 0.5, 4, BEAK, { p: [sx * 0.35, -0.7, 0.1], r: [PI, 0, 0] });
  const head = new Model().ball(0.44, FEATHER, { p: [0, 0.1, 0.2] }, 1).cone(0.2, 0.7, 4, BEAK, { p: [0, 0, 0.85], r: [PI / 2 + 0.25, 0, 0] });
  for (const sx of [-1, 1]) head.box(0.08, 0.1, 0.14, BOLT, { p: [sx * 0.32, 0.2, 0.42], glow: 8, shade: 0 });
  for (let k = 0; k < 3; k++) head.cone(0.08, 0.6, 4, BOLT, { p: [(k - 1) * 0.16, 0.52, -0.1], r: [-0.8, 0, (k - 1) * -0.3], glow: 2.5 });
  const wing = (s: number) =>
    new Model()
      .poly([[0, 0, 0.7], [s * 2.2, 0.2, 0.9], [s * 4.0, 0.1, 0.3], [s * 3.6, 0, -0.5], [s * 2.8, 0, -0.2], [s * 2.3, 0, -0.9], [s * 1.5, 0, -0.5], [s * 0.9, 0, -1.1], [0, 0, -0.7]], WING, { shade: 0 })
      .poly([[0, 0.06, 0.6], [s * 1.9, 0.24, 0.8], [s * 1.6, 0.06, -0.2], [0, 0.06, -0.3]], FEATHER, { shade: 0 })
      .box(1.2, 0.05, 0.1, BOLT, { p: [s * 3.2, 0.14, 0.4], r: [0, s * 0.3, 0], glow: 4, shade: 0 });
  const tail = new Model().poly([[0, 0, 0], [0.9, 0, -1.9], [0.3, 0, -1.5], [0, 0, -2.2], [-0.3, 0, -1.5], [-0.9, 0, -1.9]], WING_D, { shade: 0 });
  return { swing: 0.75, lean: 0, parts: [mk('body', body, [0, 0, 0]), mk('head', head, [0, 0.4, 1.3]), mk('wingL', wing(1), [0.4, 0.3, 0.1]), mk('wingR', wing(-1), [-0.4, 0.3, 0.1]), mk('tail', tail, [0, 0, -1.2])] };
}

const NO_ARMS: (keyof Rig['pivots'])[] = ['body', 'head', 'legL', 'legR'];

/** Shaman: feathered mask and a glowing staff. Arms are part of the body to save draw calls. */
function shaman(): EnemyVisual {
  const r = humanoid({ skin: 0xb07a4a, cloth: 0x2f6a5a, dark: 0x1c3a34, bulk: 0.85, head: 1.25, arm: 1, leg: 0.85 });
  const hr = 0.375, HEAL = 0x7dff9a;
  r.head.box(0.5, 0.6, 0.08, 0xe8dcc0, { p: [0, hr, hr * 0.92] }).box(0.1, 0.3, 0.05, 0xd9482f, { p: [0, hr * 0.7, hr * 0.92 + 0.05], shade: 0 });
  for (const sx of [-1, 1]) r.head.box(0.12, 0.08, 0.05, HEAL, { p: [sx * 0.13, hr * 1.25, hr * 0.92 + 0.05], glow: 7, shade: 0 });
  for (let k = 0; k < 5; k++) r.head.cone(0.08, 0.6, 4, k % 2 ? 0xd9482f : 0xf0b63a, { p: [(k - 2) * 0.17, hr * 2.1 - Math.abs(k - 2) * 0.08, -0.05], r: [0, 0, (k - 2) * -0.28] });
  r.body.box(0.2, 0.7, 0.22, 0xb07a4a, { p: [0.48, 0.5, 0.1], r: [-0.5, 0, 0] }).box(0.2, 0.7, 0.22, 0xb07a4a, { p: [-0.48, 0.45, 0], r: [0.2, 0, 0] });
  r.body.cyl(0.05, 0.05, 2.2, 5, WOOD_D, { p: [0.5, 0.75, 0.42] }).gem(0.22, HEAL, { p: [0.5, 1.95, 0.42], glow: 7, shade: 0 });
  r.body.box(0.6, 0.5, 0.1, 0x3f8a72, { p: [0, 0.2, 0.26] });
  return finish(r, 0.7, 0.1, NO_ARMS);
}

/** Shield Bearer: a broad soldier behind a glowing tower shield. */
function bearer(): EnemyVisual {
  const r = humanoid({ skin: 0x8a7a6a, cloth: 0x6a5a40, dark: 0x3a3020, bulk: 1.2, head: 1.0, arm: 1, leg: 0.95 });
  const hr = 0.3, WARD = 0x8fd8ff;
  r.head.cyl(0.33, 0.35, 0.34, 8, STEEL_D, { p: [0, 0.42, 0] }).box(0.4, 0.06, 0.08, 0x0c0c10, { p: [0, 0.34, 0.3], shade: 0 });
  eyes(r.head, hr, WARD, 3);
  r.body.box(0.24, 0.7, 0.26, STEEL_D, { p: [0.58, 0.5, 0.2], r: [-0.9, 0, 0] }).box(0.24, 0.7, 0.26, STEEL_D, { p: [-0.58, 0.45, 0] });
  // tower shield held in front
  r.body.box(0.95, 1.15, 0.1, 0x3d5f8a, { p: [0.3, 0.3, 0.6] }).box(1.03, 0.1, 0.14, GOLD, { p: [0.3, 0.87, 0.6], shade: 0 }).box(1.03, 0.1, 0.14, GOLD, { p: [0.3, -0.27, 0.6], shade: 0 });
  r.body.gem(0.22, WARD, { p: [0.3, 0.32, 0.68], s: [1, 1.3, 0.4], glow: 6, shade: 0 });
  return finish(r, 0.5, 0.08, NO_ARMS);
}

/** One bat of the swarm: three parts only. */
function bat(): EnemyVisual {
  const FUR = 0x3a2f4a, SKIN = 0x5a4670;
  const body = new Model().ball(0.5, FUR, { s: [0.8, 0.8, 1.2] }, 0).ball(0.34, FUR, { p: [0, 0.12, 0.55] }, 0);
  for (const sx of [-1, 1]) body.cone(0.12, 0.4, 4, FUR, { p: [sx * 0.2, 0.46, 0.5] }).box(0.08, 0.08, 0.06, 0xff5a3a, { p: [sx * 0.14, 0.18, 0.86], glow: 6, shade: 0 });
  const wing = (s: number) => new Model().poly([[0, 0, 0.45], [s * 1.3, 0.1, 0.6], [s * 2.3, 0, 0.1], [s * 1.8, 0, -0.35], [s * 1.25, 0, -0.1], [s * 0.7, 0, -0.5], [0, 0, -0.35]], SKIN, { shade: 0 });
  return { swing: 0.75, lean: 0, parts: [mk('body', body, [0, 0, 0]), mk('wingL', wing(1), [0.25, 0.1, 0]), mk('wingR', wing(-1), [-0.25, 0.1, 0])] };
}

function dragon(): EnemyVisual {
  const RED = 0xb5372a, RED_D = 0x7a1f1a, BELLY = 0xe2b46a;
  const body = new Model()
    .ball(1, RED, { s: [0.72, 0.62, 1.55] }, 1)
    .ball(0.8, BELLY, { p: [0, -0.2, 0.1], s: [0.62, 0.5, 1.35] }, 1)
    .cyl(0.3, 0.46, 1.3, 6, RED, { p: [0, 0.42, 1.55], r: [0.95, 0, 0] });
  for (let k = 0; k < 5; k++) body.cone(0.13, 0.42, 4, RED_D, { p: [0, 0.6 - Math.abs(k - 2) * 0.05, -0.9 + k * 0.5] });
  for (const sx of [-1, 1]) body.box(0.2, 0.6, 0.24, RED_D, { p: [sx * 0.5, -0.6, 0.6], r: [0.5, 0, 0] }).box(0.22, 0.6, 0.26, RED_D, { p: [sx * 0.5, -0.6, -0.7], r: [0.7, 0, 0] });
  const head = new Model()
    .box(0.52, 0.42, 0.9, RED, { p: [0, 0.05, 0.4] })
    .box(0.4, 0.2, 0.55, RED_D, { p: [0, -0.2, 0.55] })
    .box(0.3, 0.08, 0.3, 0xf2efe2, { p: [0, -0.07, 0.78], shade: 0 });
  for (const sx of [-1, 1]) {
    head.cone(0.09, 0.6, 5, 0xe8dcc0, { p: [sx * 0.2, 0.4, -0.12], r: [-0.9, 0, 0] });
    head.box(0.07, 0.09, 0.14, 0xffe04a, { p: [sx * 0.27, 0.16, 0.5], glow: 5, shade: 0 });
  }
  const wing = (s: number) =>
    new Model()
      .poly([[0, 0, 0.55], [s * 2.0, 0.25, 0.95], [s * 3.5, 0.1, 0.2], [s * 2.9, 0, -0.75], [s * 1.9, 0.05, -0.45], [s * 1.2, 0, -1.15], [0, 0, -0.75]], RED_D, { shade: 0 })
      .box(2.1, 0.12, 0.14, RED, { p: [s * 1.0, 0.14, 0.72], r: [0, s * -0.2, s * 0.1] })
      .box(1.7, 0.09, 0.1, RED, { p: [s * 2.7, 0.18, 0.62], r: [0, s * 0.45, 0] })
      .cone(0.07, 0.3, 4, 0xe8dcc0, { p: [s * 2.0, 0.36, 0.98] });
  const tail = new Model()
    .cyl(0.14, 0.42, 1.5, 6, RED, { p: [0, 0, -0.7], r: [-PI / 2, 0, 0] })
    .cyl(0.04, 0.15, 1.3, 5, RED, { p: [0, 0, -2.05], r: [-PI / 2, 0, 0] })
    .poly([[0, 0.38, -2.5], [0, 0, -3.2], [0, -0.38, -2.5], [0, 0, -2.3]], RED_D, { shade: 0 });
  return {
    swing: 0.75, lean: 0,
    parts: [mk('body', body, [0, 0, 0]), mk('head', head, [0, 0.95, 1.95]), mk('wingL', wing(1), [0.45, 0.35, 0.1]), mk('wingR', wing(-1), [-0.45, 0.35, 0.1]), mk('tail', tail, [0, 0, -1.2])],
  };
}

/** Salt Nhang: a crocodile-jawed river dragon. The salt crust is a part of its own, hidden while it is cracked. */
function nhang(): EnemyVisual {
  const HIDE = 0x5fae9c, HIDE_D = 0x36786e, BELLY = 0xcdd8b4, FIN = 0xe0587e, FANG = 0xfaf4e6, SALT = 0xfff2f0, SALT_P = 0xffc4d2, EYE = 0xffe04a;
  const body = new Model(), shell = new Model();
  const spine: [number, number, number][] = [[1.0, 0.62, 0.7], [0.98, 0.8, -0.2], [0.92, 0.72, -1.1], [0.8, 0.5, -1.85]];
  spine.forEach(([y, r, z], k) => {
    body.ball(r, HIDE, { p: [0, y, z], s: [1.1, 0.9, 1.15] }, 1).ball(r * 0.85, BELLY, { p: [0, y - r * 0.32, z], s: [1, 0.75, 1.1] }, 0);
    body.poly([[0, y + r * 0.7, z + 0.35], [0, y + r * 1.5, z - 0.25], [0, y + r * 0.7, z - 0.4]], FIN, { shade: 0.4 });
    // plates and spurs of salt over the back
    for (const sx of [-1, 0, 1]) {
      shell.add(new THREE.DodecahedronGeometry(r * 0.62, 0), sx ? SALT : 0xffffff, { p: [sx * r * 0.72, y + r * (sx ? 0.38 : 0.72), z], s: [1, 0.62, 1.15], r: [0.3 * k, k, sx * -0.5] });
      shell.cone(r * 0.2, r * (0.9 + ((k + sx) & 1) * 0.5), 5, (k + sx) & 1 ? SALT_P : 0xffffff, { p: [sx * r * 0.85, y + r * (sx ? 0.85 : 1.35), z - 0.1], r: [-0.35, 0, -sx * 0.7], glow: 1.15 });
    }
  });
  // neck, reared up
  body.cyl(0.36, 0.56, 1.3, 7, HIDE, { p: [0, 1.5, 1.2], r: [0.55, 0, 0] }).cyl(0.26, 0.42, 1.1, 5, BELLY, { p: [0, 1.4, 1.42], r: [0.55, 0, 0] });
  shell.cyl(0.42, 0.62, 0.5, 6, SALT, { p: [0, 1.4, 1.1], r: [0.55, 0, 0] });
  const head = new Model()
    .box(0.8, 0.5, 0.8, HIDE, { p: [0, 0.2, 0.1] })
    .cyl(0.26, 0.44, 1.35, 5, HIDE, { p: [0, 0.26, 1.0], r: [PI / 2 + 0.06, 0, 0], s: [1, 1, 0.55] })
    .cyl(0.2, 0.36, 1.2, 5, HIDE_D, { p: [0, -0.2, 0.86], r: [PI / 2 + 0.42, 0, 0], s: [1, 1, 0.4] })
    .box(0.4, 0.06, 0.9, 0xff5a78, { p: [0, -0.04, 0.8], r: [0.3, 0, 0], glow: 2, shade: 0 });
  for (const sx of [-1, 1]) {
    head.ball(0.17, HIDE_D, { p: [sx * 0.32, 0.5, 0.36] }, 0).box(0.09, 0.15, 0.13, EYE, { p: [sx * 0.42, 0.5, 0.47], glow: 6, shade: 0 });
    head.cone(0.12, 0.95, 5, FANG, { p: [sx * 0.36, 0.72, -0.35], r: [-1.0, 0, -sx * 0.35] });
    head.poly([[sx * 0.4, 0.4, -0.1], [sx * 1.0, 0.7, -0.5], [sx * 0.95, 0.1, -0.55], [sx * 0.4, -0.1, -0.2]], FIN, { shade: 0.3 });
    for (let k = 0; k < 4; k++) head.cone(0.055, 0.26, 4, FANG, { p: [sx * (0.34 - k * 0.04), 0.06, 0.6 + k * 0.3], r: [PI, 0, 0] });
    for (let k = 0; k < 2; k++) head.cone(0.05, 0.22, 4, FANG, { p: [sx * 0.24, -0.16 - k * 0.12, 0.85 + k * 0.32] });
  }
  const legs = (sx: number) => {
    const m = new Model();
    for (const z of [0, -1.75]) {
      m.cyl(0.26, 0.18, 0.75, 5, HIDE, { p: [sx * 0.16, -0.3, z], r: [0, 0, sx * 0.3] }).box(0.42, 0.16, 0.55, HIDE_D, { p: [sx * 0.28, -0.7, z + 0.14] });
      for (let k = -1; k <= 1; k++) m.cone(0.05, 0.24, 4, FANG, { p: [sx * 0.28 + k * 0.14, -0.72, z + 0.5], r: [PI / 2, 0, 0] });
    }
    return m;
  };
  const tail = new Model();
  for (let k = 0; k < 4; k++) tail.ball(0.42 - k * 0.09, HIDE, { p: [Math.sin(k * 0.7) * 0.2, -k * 0.1, -k * 0.55], s: [0.9, 0.8, 1.35] }, 0);
  tail.poly([[0.1, 0.2, -1.3], [0.2, 0.65, -2.3], [0.2, -0.3, -2.5], [0.1, -0.5, -1.6]], FIN, { shade: 0.3 });
  return { swing: 0.5, lean: 0, parts: [mk('body', body, [0, 0, 0]), mk('head', head, [0, 2.05, 1.55]), mk('legL', legs(1), [0.62, 0.8, 0.6]), mk('legR', legs(-1), [-0.62, 0.8, 0.6]), mk('tail', tail, [0, 0.75, -2.2]), mk('shell', shell, [0, 0, 0])] };
}

/** Three-Headed Dev: a hulking ogre. Iron-helmed head on its left, witch head on its right, horned head between. */
function dev(): EnemyVisual {
  const SKIN = 0x8a5c48, SKIN_D = 0x5c382c, FUR = 0x3a261e, FELL = 0x9c2f24, IRONC = 0x70767e, TUSK = 0xf2e8d0, WITCH = 0x6f8a62, SPELL = 0xd07aff, FIRE = 0xffb02a;
  const r = humanoid({ skin: SKIN, cloth: FUR, dark: 0x1e1410, bulk: 1.55, head: 1.0, arm: 1.35, leg: 0.9 });
  r.body.ball(0.66, SKIN, { p: [0, 0.42, 0.1], s: [1.15, 0.95, 0.95] }, 1).ball(0.55, SKIN_D, { p: [0, 0.92, -0.12], s: [1.75, 0.6, 0.95] }, 1);
  r.body.box(1.36, 0.22, 0.86, FELL, { p: [0, 0.04, 0], shade: 0 }).gem(0.17, GOLD, { p: [0, 0.06, 0.46], s: [1, 1, 0.5], shade: 0 });
  for (let k = -2; k <= 2; k++) r.body.cone(0.17, 0.55, 4, k & 1 ? FUR : 0x54392c, { p: [k * 0.26, -0.22, 0.34], r: [PI, 0, 0] });
  // a string of skulls across the chest
  for (let k = -2; k <= 2; k++) r.body.ball(0.12, BONE, { p: [k * 0.24, 0.66 + k * k * 0.045, 0.62 - k * k * 0.04] }, 0);
  const face = (skin: number, dark: number, eye: number) => {
    const m = new Model().ball(0.36, skin, { p: [0, 0.36, 0], s: [0.95, 1.05, 0.95] }, 1).cyl(0.2, 0.28, 0.34, 6, skin, { p: [0, 0, -0.04] });
    m.box(0.5, 0.12, 0.2, dark, { p: [0, 0.5, 0.26], r: [0.25, 0, 0] }).box(0.4, 0.2, 0.26, dark, { p: [0, 0.14, 0.2] }).box(0.3, 0.07, 0.06, 0x2a0a08, { p: [0, 0.2, 0.34], shade: 0 }).cone(0.09, 0.22, 4, skin, { p: [0, 0.34, 0.38], r: [PI / 2, 0, 0] });
    for (const sx of [-1, 1]) m.box(0.11, 0.07, 0.06, eye, { p: [sx * 0.15, 0.41, 0.34], r: [0, 0, sx * 0.3], glow: 7, shade: 0 }).cone(0.05, 0.28, 4, TUSK, { p: [sx * 0.14, 0.28, 0.35], r: [0.15, 0, -sx * 0.15] });
    return m;
  };
  // horned head, the leader
  r.head = face(SKIN, SKIN_D, FIRE);
  for (const sx of [-1, 1]) r.head.cyl(0.1, 0.15, 0.6, 5, 0x4a382e, { p: [sx * 0.42, 0.72, 0], r: [0, 0, -sx * 1.0] }).cone(0.115, 0.68, 5, TUSK, { p: [sx * 0.68, 1.12, 0], r: [0, 0, sx * 0.08] });
  r.head.cone(0.3, 0.5, 5, FUR, { p: [0, -0.08, 0.22], r: [PI, 0, 0] });
  const iron = face(SKIN, SKIN_D, 0xff5a2a)
    .cyl(0.3, 0.41, 0.4, 7, IRONC, { p: [0, 0.68, -0.02] }).cone(0.31, 0.2, 7, IRONC, { p: [0, 0.97, -0.02] }).cone(0.08, 0.42, 4, IRONC, { p: [0, 1.2, -0.02], glow: 1.2 })
    .box(0.09, 0.4, 0.08, 0x4a4f58, { p: [0, 0.46, 0.4] }).box(0.12, 0.42, 0.4, IRONC, { p: [0.36, 0.34, 0.02] }).box(0.12, 0.42, 0.4, IRONC, { p: [-0.36, 0.34, 0.02] });
  const witch = face(WITCH, 0x43563c, SPELL).ball(0.4, 0xd8d4e2, { p: [0, 0.5, -0.14], s: [1.05, 1, 0.9] }, 0).gem(0.1, SPELL, { p: [0, 0.68, 0.32], glow: 6, shade: 0 });
  for (const sx of [-1, 1]) witch.cone(0.16, 0.95, 4, 0xd8d4e2, { p: [sx * 0.36, 0.08, -0.12], r: [PI, 0, sx * 0.12] });
  // tree-trunk club, spiked
  r.armR.cyl(0.32, 0.12, 2.1, 7, WOOD, { p: [0, r.hand, 0.85], r: [PI / 2, 0, 0] }).cyl(0.36, 0.36, 0.14, 7, IRON, { p: [0, r.hand, 1.4], r: [PI / 2, 0, 0], shade: 0 });
  for (let k = 0; k < 6; k++) { const a = k * 1.05; r.armR.cone(0.08, 0.32, 4, STEEL, { p: [Math.cos(a) * 0.38, r.hand + Math.sin(a) * 0.38, 1.6 - (k % 2) * 0.35], r: [0, 0, a - PI / 2] }); }
  for (const k of ['armL', 'armR'] as const) r[k].box(0.44, 0.3, 0.46, FELL, { p: [0, r.hand + 0.3, 0] }).ball(0.32, SKIN, { p: [0, 0, 0], s: [1.1, 1, 1.1] }, 0);
  for (const k of ['legL', 'legR'] as const) r[k].box(0.5, 0.3, 0.56, 0x54392c, { p: [0, -0.46, 0.02] });
  const v = finish(r, 0.4, 0.06), [, hy] = r.pivots.head;
  v.parts.push(mk('headL', iron, [0.64, hy - 0.08, -0.02]), mk('headR', witch, [-0.64, hy - 0.08, -0.02]));
  v.parts.find((p) => p.kind === 'head')!.pivot = [0, hy + 0.12, 0.12];
  return v;
}

const BUILD: Record<EnemyId, () => EnemyVisual> = { goblin, skeleton, orc, knight, troll, dragon, shaman, bearer, bat, boss, wyrm, treant, giant, titan, lich, roc, golem, kraken, infernal, herald, nhang, dev };
const cache = new Map<EnemyId, EnemyVisual>();
export function enemyVisual(id: EnemyId): EnemyVisual {
  let v = cache.get(id);
  if (!v) cache.set(id, (v = BUILD[id]()));
  return v;
}

/** Static posed copy of an enemy, used to render UI portraits. */
export function buildEnemyPreview(id: EnemyId): THREE.Group {
  const g = new THREE.Group();
  for (const p of enemyVisual(id).parts) {
    const m = new THREE.Mesh(p.geo, MAT);
    m.position.set(p.pivot[0], p.pivot[1], p.pivot[2]);
    g.add(m);
    if (enemyVisual(id).writhe) continue; // already modelled in its pose
    if (p.kind === 'armR') m.rotation.x = -0.5;
    if (p.kind === 'armL') m.rotation.x = 0.25;
    if (p.kind === 'legL') m.rotation.x = -0.3;
    if (p.kind === 'legR') m.rotation.x = 0.3;
    if (p.kind === 'wingL') m.rotation.z = 0.35;
    if (p.kind === 'wingR') m.rotation.z = -0.35;
  }
  return g;
}

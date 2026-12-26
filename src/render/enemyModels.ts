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

export const PI = Math.PI;
export const IRON = 0x4a4f58, STEEL = 0xb4bcc8, STEEL_D = 0x7d8794, WOOD = 0x7a4f2a, WOOD_D = 0x4e321a, BONE = 0xe4dfcf, GOLD = 0xe8b84a;

interface HOpts { skin: number; cloth: number; dark: number; bulk: number; head: number; arm: number; leg: number }
type Rig = Record<'body' | 'head' | 'armL' | 'armR' | 'legL' | 'legR', Model> & { pivots: Record<string, [number, number, number]>; hand: number; o: HOpts };

/** Base humanoid: six parts with geometry centred on their joint pivots. Faces +Z. */
export function humanoid(o: HOpts): Rig {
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
export function eyes(m: Model, hr: number, color: number, glow: number, spread = 0.38) {
  for (const sx of [-1, 1]) m.box(hr * 0.26, hr * 0.2, 0.06, color, { p: [sx * hr * spread, hr * 1.02, hr * 0.9], glow, shade: 0 });
}
export function finish(r: Rig, swing: number, lean: number, kinds: (keyof Rig['pivots'])[] = ['body', 'head', 'armL', 'armR', 'legL', 'legR']): EnemyVisual {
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

export const mk = (kind: PartKind, m: Model, pivot: [number, number, number]): EnemyPart => {
  const geo = m.build();
  geo.userData.shared = true;
  return { kind, geo, pivot };
};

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

const BUILD: Partial<Record<EnemyId, () => EnemyVisual>> = { goblin, skeleton, orc, knight, troll, dragon, shaman, bearer, bat, boss };
/** Adds the realm guardians, whose models arrive in a file of their own (guardianModels.ts). */
export function addModels(more: typeof BUILD) {
  Object.assign(BUILD, more);
}
const cache = new Map<EnemyId, EnemyVisual>();
export function enemyVisual(id: EnemyId): EnemyVisual {
  let v = cache.get(id);
  if (!v) cache.set(id, (v = BUILD[id]!()));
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

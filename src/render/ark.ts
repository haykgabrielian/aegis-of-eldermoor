import * as THREE from 'three';
import { Model } from './geo';
import { ARK, arkBeam, type LevelMap } from '../game/LevelMap';
import { clamp, smoothstep } from '../core/util';

type P3 = [number, number, number];
const PLANKS = [0x9a6d42, 0x86592f, 0xa87d50, 0x74502c, 0x92714c], RIB = 0x5a3a20, RAIL = 0x6b4526, STAIN = 0x65703f;
/** A steady pseudo-random number for a pair of indices, so the wreck is the same on every visit. */
const chance = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A square timber between two points. */
function beam(m: Model, a: P3, b: P3, w: number, color: number, d = w) {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = v.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
  m.box(w, len, d, color, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z], shade: 0.1 });
}

/** How far along the bow a station lies: 0 amidships, 1 at the stem. */
const bow = (x: number) => clamp((-12 - x) / (-12 - ARK.x0), 0, 1);
/** Height of the hull's side above its floor. */
const side = (x: number) => 6 + 2.6 * smoothstep(19, 29, x) + 7.2 * Math.pow(bow(x), 1.7);

/**
 * The wrecked Ark, open to the sky amidships so whoever walks through it stays in sight from above:
 * a door in the stern, ribs along the hold, a breach in the north side and a whole bow with its deckhouse.
 */
export function buildArkModel(map: LevelMap): Model {
  const m = new Model(), F = ARK.h, STEP = 2;
  const at = (x: number, y: number, s: number): P3 => [x, F + y, s * arkBeam(x) * (0.84 + 0.18 * clamp(y / 7, 0, 1.2))];
  const breach = (x: number, s: number) => s < 0 && x > -15.5 && x < -1.5;
  const ROWS = 7;
  let i = 0;
  for (let x = ARK.x1; x > ARK.x0 + 0.1; x -= STEP, i++) {
    const x2 = Math.max(ARK.x0, x - STEP), mid = (x + x2) / 2;
    for (const s of [-1, 1]) {
      let topmost = 0;
      for (let k = 0; k < ROWS; k++) {
        if (breach(mid, s) && k > (chance(i, k) < 0.4 ? 1 : 0)) continue;
        // torn along the open hold, whole at the stern and the bow
        if (mid > -14 && mid < 20 && k >= ROWS - 2 && chance(i + 40 * s, k) < (k === ROWS - 1 ? 0.62 : 0.25)) continue;
        const y = (q: number, f: number) => -1.6 + (side(q) + 1.6) * f;
        const a = at(x, y(x, k / ROWS), s), b = at(x2, y(x2, k / ROWS), s), c = at(x2, y(x2, (k + 0.95) / ROWS), s), d = at(x, y(x, (k + 0.95) / ROWS), s);
        // each strake overlaps the one below by a little
        for (const q of [c, d]) q[2] += s * 0.12;
        m.poly([a, b, c, d], k < 2 && chance(i, k + 9) < 0.6 ? STAIN : PLANKS[Math.floor(chance(Math.floor(i / 3), k + s) * PLANKS.length)], { shade: 0.12, glow: 0.92 + chance(i, k) * 0.16 });
        topmost = k + 1;
      }
      if (topmost === ROWS) beam(m, at(x, side(x) + 0.1, s), at(x2, side(x2) + 0.1, s), 0.5, RAIL);
      // a heavy rubbing strake half way up
      if (!breach(mid, s)) { const w = (q: number) => { const v = at(q, side(q) * 0.52, s); v[2] += s * 0.2; return v; }; beam(m, w(x), w(x2), 0.42, RAIL); }
      // ribs, standing proud of the torn planking
      if (i % 2 === 0 && x > -14 && !breach(x, s)) {
        const lift = side(x) + (x < 19 ? 1 + chance(i, 5) * 1.8 : 0), inn = (y: number, k: number): P3 => { const v = at(x, y, s); v[2] -= s * k; return v; };
        beam(m, inn(-0.6, 0.3), inn(lift * 0.55, 0.25), 0.42, RIB);
        beam(m, inn(lift * 0.55, 0.25), inn(lift, 0.75), 0.36, RIB);
      }
    }
  }
  // bow deck, the broken bulkhead under it, and the stem
  const deck = (x: number) => side(x) - 1.3;
  for (let x = -16; x > -32; x -= 2) m.poly([at(x, deck(x), -1), at(x, deck(x), 1), at(x - 2, deck(x - 2), 1), at(x - 2, deck(x - 2), -1)], PLANKS[(-x / 2) % 4], { shade: 0, glow: 1.05 });
  for (let k = 0; k < 7; k++) {
    const z = (k - 3) * 1.75, h = deck(-16) - (k % 3 === 1 ? 1.8 : 0.1);
    m.box(0.3, h + 1, 1.68, PLANKS[k % 4], { p: [-16.1, F + (h - 1) / 2, z], shade: 0.3, glow: 0.8 });
  }
  beam(m, at(-16, deck(-16), -1), at(-16, deck(-16), 1), 0.6, RAIL);
  const stem: P3[] = [[-32.6, F - 2, 0], [-34, F + 4, 0], [-35.4, F + 9, 0], [-36.2, F + 13.6, 0], [-35.6, F + 17, 0]];
  for (let k = 0; k < 4; k++) beam(m, stem[k], stem[k + 1], 1.15 - k * 0.12, RIB);
  m.ball(0.75, 0xe8b84a, { p: [-35.4, F + 17.4, 0], shade: 0.1 }, 0).cone(0.3, 0.9, 4, 0xe8b84a, { p: [-36.2, F + 17.5, 0], r: [0, 0, Math.PI / 2], shade: 0 });
  // deckhouse: Noah's cabin, two storeys under a pitched roof
  const hy = F + deck(-22) + 0.1;
  m.box(7.6, 4, 6, PLANKS[2], { p: [-21.6, hy + 1.7, 0] }).box(7.9, 0.28, 6.3, RAIL, { p: [-21.6, hy + 1.9, 0], shade: 0 });
  for (const s of [-1, 1]) {
    m.box(9, 0.3, 4.3, 0x6e3f24, { p: [-21.6, hy + 4.7, s * 1.85], r: [s * 0.62, 0, 0], shade: 0.1 });
    for (const q of [-23.6, -19.6]) m.box(0.9, 0.9, 0.12, 0x2a1c10, { p: [q, hy + 2.8, s * 3.02], shade: 0 }).box(0.14, 0.9, 0.16, RAIL, { p: [q, hy + 2.8, s * 3.04], shade: 0 });
  }
  for (const q of [-25.4, -17.8]) m.poly([[q, hy + 3.7, -3], [q, hy + 3.7, 3], [q, hy + 5.9, 0]], PLANKS[1], { shade: 0.1 });
  m.box(0.14, 2, 1.3, 0x2a1c10, { p: [-17.75, hy + 1, 0], shade: 0 }).box(9.4, 0.3, 0.3, RAIL, { p: [-21.6, hy + 6.1, 0], shade: 0 });
  // stern: the great door stands open between two halves of the transom
  const X = ARK.x1, w = arkBeam(X), h = side(X);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) m.box(0.35, h / 5 - 0.04, w - 3.4, PLANKS[(k + (s > 0 ? 2 : 0)) % 5], { p: [X, F + (k + 0.5) * (h / 5), s * (w + 3.4) / 2], shade: 0.1 });
    beam(m, [X + 0.2, F - 1, s * 3.4], [X + 0.2, F + h + 0.8, s * 3.4], 0.7, RIB);
  }
  beam(m, [X + 0.2, F + h + 0.4, -w - 0.4], [X + 0.2, F + h + 0.4, w + 0.4], 0.75, RAIL);
  // flooring along the road, running out of the stern as a ramp
  const p = new THREE.Vector3(), R = map.routes[0];
  for (let k = 0; k < R.n; k += 2) {
    const inside = map.arkGap(R.px[k], R.pz[k]) <= 0 || (R.px[k] > X && R.px[k] < X + 5.5 && Math.abs(R.pz[k]) < 4);
    if (!inside) continue;
    const yaw = map.pathPos(k * map.step, 0, p, 0);
    m.box(5.6, 0.2, 0.95, PLANKS[(k * 7) % 5], { p: [p.x, p.y + 0.13, p.z], r: [0, yaw + (chance(k, 1) - 0.5) * 0.05, 0], shade: 0.05 });
  }
  // creepers over the south side: ragged curtains, no two alike
  for (let k = 0; k < 6; k++) {
    const x = 25 - k * 8.7 - chance(k, 6) * 3, n = 3 + (k % 3), out = (q: number, y: number) => { const v = at(q, y, 1); v[2] += 0.36; return v; };
    for (let q = 0; q < n; q++) {
      const a = x - q * 1.1, top = side(a) * 0.8 + chance(k, q) * 0.8, drop = 1.4 + chance(q, k) * 3.4;
      m.poly([out(a + 0.2, top), out(a - 1.3, top + 0.25), out(a - 1.15, top - drop * 0.75), out(a - 0.5, top - drop), out(a, top - drop * 0.6)], q % 2 ? 0x4c7434 : 0x5d8440, { shade: 0.35 });
    }
  }
  // lookout platforms knocked together from the wreck: a tower on one shoots over the hull's side
  for (const p of map.pads) {
    if (!p.lift) continue;
    const g = p.y - p.lift - 0.4, top = p.y - 0.3, s = Math.sign(p.z), leg = (a: number, b: number, f: number): P3 => [p.x + a * (2.55 - 0.65 * f), g + (top - g) * f, p.z + b * (2.55 - 0.65 * f)];
    for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
      beam(m, leg(a, b, 0), leg(a, b, 1), 0.42, RIB);
      // the next corner round: a rail and a cross-brace on every side
      const [c, d] = [b, -a];
      beam(m, leg(a, b, 0.5), leg(c, d, 0.5), 0.24, RAIL);
      beam(m, leg(a, b, 0.06), leg(c, d, 0.5), 0.2, PLANKS[1]);
      beam(m, leg(a, b, 0.96), leg(c, d, 0.5), 0.2, PLANKS[2]);
    }
    for (let k = 0; k < 6; k++) m.box(4.9 + chance(k, p.index) * 0.5, 0.26, 0.8, PLANKS[(k * 3 + p.index) % 5], { p: [p.x, top + 0.12, p.z + (k - 2.5) * 0.84], shade: 0.05 });
    // a ladder on the side away from the ship
    for (const q of [-0.45, 0.45]) beam(m, [p.x + q, g, p.z + s * 3.7], [p.x + q, top + 0.3, p.z + s * 2.6], 0.14, RAIL);
    for (let k = 1; k < 9; k++) m.box(0.9, 0.1, 0.12, PLANKS[0], { p: [p.x, g + (top - g) * (k / 9), p.z + s * (3.7 - 1.1 * (k / 9))], shade: 0 });
  }
  // wreckage on the grass, wherever no tower is to stand
  const clear = (x: number, z: number, r: number) => map.pads.every((q) => Math.hypot(q.x - x, q.z - z) > r) && map.distToPath(x, z) > 4.5;
  for (const [x, z] of [[-3, 9.6], [2, 11], [24.5, 10.2], [-20, 11], [12, 10.5], [-19, -11], [16, -11], [7, 15]] as const) if (clear(x, z, 3.6)) m.box(1.3, 1.1, 1.2, PLANKS[Math.abs(x) % 5 | 0], { p: [x, map.heightAt(x, z) + 0.4, z], r: [0, x, 0.08] });
  for (const [x, z] of [[4, 17], [-16, 17], [18, 19], [-14, 23], [8, 25]] as const) {
    if (![-7, 0, 7].every((q) => clear(x + q, z + q * 0.2, 3.4))) continue;
    beam(m, [x - 8, map.heightAt(x - 8, z - 1.6) + 0.4, z - 1.6], [x + 8, map.heightAt(x + 8, z + 1.6) + 0.4, z + 1.6], 0.55, RIB);
    break;
  }
  return m;
}

/** A rainbow over the far side of the realm, both feet on the ground. One draw call. */
export function buildRainbow(yaw: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(63, 74, 72, 1, 0, Math.PI), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP;
      void main(){ float t=(length(vP.xy)-63.)/11.;
        vec3 c=clamp(abs(mod((1.-t)*4.7+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);
        gl_FragColor=vec4(mix(c,vec3(1.),.25), .4*smoothstep(0.,.18,t)*smoothstep(1.,.82,t)*(.55+.45*smoothstep(0.,30.,vP.y))); }`,
  }));
  mesh.position.set(-Math.sin(yaw) * 64, -1, -Math.cos(yaw) * 64);
  mesh.rotation.y = yaw;
  mesh.renderOrder = 3;
  return mesh;
}

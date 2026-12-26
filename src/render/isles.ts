import * as THREE from 'three';
import { WATER_Y } from '../game/LevelMap';
import { MAT, Model } from './geo';
import type { Item, Kit } from './sceneryKit';

// The tropical isles: a fishing village on stilts, boats, broad-leaved plants, sea stacks, gulls and dolphins.
const BAMBOO = 0xc9a05c, POST = 0x7a5230, DECK = 0xb08552, THATCH = [0xd8b25c, 0xc69a48, 0xe6c678], PI = Math.PI;

/** A round thatched hut with its floor at `y`, its door turned to `rot`. */
function hut(m: Model, x: number, y: number, z: number, s: number, rot: number) {
  const dx = Math.sin(rot), dz = Math.cos(rot);
  m.cyl(1.35 * s, 1.35 * s, 1.7 * s, 8, BAMBOO, { p: [x, y + 0.85 * s, z] }).cyl(1.42 * s, 1.42 * s, 0.16 * s, 8, POST, { p: [x, y + 1.05 * s, z], shade: 0 });
  m.box(0.85 * s, 1.25 * s, 0.3, 0x33200f, { p: [x + dx * 1.24 * s, y + 0.64 * s, z + dz * 1.24 * s], r: [0, rot, 0], shade: 0 });
  for (let k = 0; k < 3; k++) m.cone((2.15 - k * 0.55) * s, 1.15 * s, 9, THATCH[k], { p: [x, y + (2.05 + k * 0.6) * s, z], r: [0, k * 0.35, 0], shade: 0.45 });
  m.ball(0.2 * s, POST, { p: [x, y + 3.85 * s, z] }, 0);
}

/** A small outrigger with a crab-claw sail. */
function outrigger(sail: number) {
  const m = new Model();
  m.box(0.8, 0.5, 3.6, 0x9a6234, { p: [0, 0.2, 0] });
  for (const s of [-1, 1]) m.cone(0.56, 1.5, 4, 0x9a6234, { p: [0, 0.24, s * 2.45], r: [s * PI / 2, 0, 0], s: [1, 1, 0.62] }).box(1.9, 0.1, 0.12, POST, { p: [0.95, 0.5, s * 0.9], shade: 0 });
  m.box(0.26, 0.26, 3.4, 0xc08a4c, { p: [1.85, 0.12, 0] }).cyl(0.07, 0.1, 4.2, 5, POST, { p: [0, 2.3, 0.4] });
  m.poly([[0, 0.8, 0.5], [0.12, 3.0, 2.0], [0.05, 4.7, 0.5], [0.3, 2.8, -0.7], [0.12, 1.5, -1.5]], sail, { shade: 0.2 });
  m.poly([[0.16, 2.3, 1.3], [0.2, 2.9, 1.5], [0.36, 2.6, -0.6], [0.32, 2.1, -0.7]], 0xfff6e2, { p: [0.03, 0, 0], shade: 0 });
  return m;
}

/** A three-masted ship at anchor. */
function galleon() {
  const m = new Model(), N = 8, L = 6.2;
  const rib = (k: number) => {
    const q = (k / N) * 2 - 1, b = 1.75 * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, q), 2.4))) * (q < -0.6 ? 0.9 : 1), top = 1.7 + (q < -0.35 ? 1.3 : q > 0.62 ? 0.7 : 0);
    return { z: q * L, b, top };
  };
  for (let k = 0; k < N; k++) {
    const a = rib(k), c = rib(k + 1);
    for (const s of [-1, 1]) {
      m.poly([[s * a.b * 0.5, -0.8, a.z], [s * c.b * 0.45, -0.8, c.z], [s * c.b, 0.9, c.z], [s * a.b, 0.9, a.z]], 0x6a3f22, { shade: 0.3 });
      m.poly([[s * a.b, 0.9, a.z], [s * c.b, 0.9, c.z], [s * c.b * 1.03, a.top, c.z], [s * a.b * 1.03, a.top, a.z]], 0xa86a38, { shade: 0.15 });
      m.poly([[s * a.b * 1.05, 1.0, a.z], [s * c.b * 1.05, 1.0, c.z], [s * c.b * 1.05, 1.25, c.z], [s * a.b * 1.05, 1.25, a.z]], 0xf0c860, { shade: 0 });
    }
    m.box((a.b + c.b) * 0.98, 0.12, a.z < c.z ? c.z - a.z : 1, 0xc79a62, { p: [0, a.top - 0.3, (a.z + c.z) / 2], shade: 0 });
  }
  m.box(3.0, 3.6, 0.2, 0x8a5430, { p: [0, 1.1, -L] });
  for (const x of [-0.8, 0, 0.8]) m.box(0.5, 0.6, 0.1, 0xffe08a, { p: [x, 2.2, -L - 0.12], shade: 0, glow: 1.3 });
  m.cyl(0.08, 0.14, 3.6, 5, POST, { p: [0, 2.8, L + 1.2], r: [1.15, 0, 0] });
  for (const [z, h] of [[3.2, 7], [-0.4, 8.4], [-3.9, 6]] as const) {
    m.cyl(0.1, 0.17, h, 6, POST, { p: [0, 1.4 + h / 2, z] });
    for (const [f, w] of [[0.42, 1.95], [0.74, 1.45]] as const) {
      const y = 1.6 + h * f, t = h * 0.13;
      m.box(w * 2.1, 0.1, 0.1, POST, { p: [0, y + t, z], shade: 0 });
      // each sail bellies forward
      m.poly([[-w, y + t, z + 0.1], [w, y + t, z + 0.1], [w * 1.08, y - t * 0.2, z + 0.75], [w * 0.95, y - t, z + 0.3], [-w * 0.95, y - t, z + 0.3], [-w * 1.08, y - t * 0.2, z + 0.75]], 0xfff4dc, { shade: 0.2 });
    }
    m.poly([[0, 1.4 + h, z], [0, 2.0 + h, z], [0, 1.7 + h, z - 1.3]], 0xd8402f, { shade: 0 });
  }
  return m;
}

export function buildIsles({ env, map, pal, r, put, place, free, pines }: Kit) {
  const c = map.castle, s0 = map.spawn, m = new Model();
  const padGap = (x: number, z: number) => Math.min(...map.pads.map((p) => Math.hypot(p.x - x, p.z - z)));
  const far = (list: { x: number; z: number }[], x: number, z: number, d: number) => list.every((q) => Math.hypot(q.x - x, q.z - z) > d);
  const built: { x: number; z: number }[] = [];

  // huts on stilts over the lagoon, each group tied to the beach by a boardwalk
  for (let k = 0; k < 900 && built.length < 4; k++) {
    const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74, h = map.terrain(x, z);
    if (h > -0.7 || h < -1.9 || map.tDP < 13 || map.tDP > 34 || map.tDR < 13) continue;
    if (Math.hypot(x - c.x, z - c.z) < 24 || Math.hypot(x - s0.x, z - s0.z) < 16 || !far(built, x, z, 34)) continue;
    let ux = map.terrain(x + 2, z) - map.terrain(x - 2, z), uz = map.terrain(x, z + 2) - map.terrain(x, z - 2);
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;
    let run = 0;
    while (run < 16 && map.terrain(x + ux * run, z + uz * run) < 0.45) run += 0.5;
    if (run >= 16 || run < 4) continue;
    if ([-6, 0, 6, 12].some((q) => padGap(x + ux * q, z + uz * q) < 5.5)) continue;
    const yaw = Math.atan2(ux, uz), Y = 1.0;
    built.push({ x, z });
    for (let q = -1; q < run + 1.6; q += 0.62) m.box(1.5, 0.12, 0.5, Math.round(q * 9) % 2 ? DECK : 0xc09662, { p: [x + ux * q, Y, z + uz * q], r: [0, yaw, 0], shade: 0 });
    for (let q = 0; q < run; q += 2.6) for (const s of [-0.72, 0.72]) m.cyl(0.1, 0.1, 3.4, 5, POST, { p: [x + ux * q - uz * s, Y - 1.1, z + uz * q + ux * s] });
    for (const [a, b, s] of [[-3.1, -2.6, 1.12], [-3.1, 2.7, 0.95], [-6.6, 0.2, 1.2]] as const) {
      const hx = x + ux * a - uz * b, hz = z + uz * a + ux * b;
      if (map.terrain(hx, hz) > 0.2 || map.tDP < 9 || padGap(hx, hz) < 5) continue;
      m.cyl(2.15 * s, 2.15 * s, 0.18, 9, DECK, { p: [hx, Y, hz], shade: 0 });
      for (let i = 0; i < 5; i++) { const g = i * 1.257; m.cyl(0.11, 0.11, 3.4, 5, POST, { p: [hx + Math.cos(g) * 1.75 * s, Y - 1.1, hz + Math.sin(g) * 1.75 * s] }); }
      hut(m, hx, Y + 0.05, hz, s, Math.atan2(x - ux * 2 - hx, z - uz * 2 - hz));
    }
    m.cyl(2.0, 2.0, 0.14, 8, DECK, { p: [x - ux * 2.4, Y - 0.02, z - uz * 2.4], shade: 0 });
    m.cyl(0.06, 0.08, 1.9, 4, POST, { p: [x + ux * 1 - uz * 0.8, Y + 0.9, z + uz * 1 + ux * 0.8] }).gem(0.22, 0xffb347, { p: [x + ux * 1 - uz * 0.8, Y + 1.95, z + uz * 1 + ux * 0.8], glow: 2.6, shade: 0 });
  }

  // a couple of camps ashore: huts round a fire, a fish rack and barrels
  const camps: { x: number; z: number }[] = [];
  for (let k = 0; k < 700 && camps.length < 3; k++) {
    const x = (r() * 2 - 1) * 66, z = (r() * 2 - 1) * 66;
    if (free(x, z, 11.5, 8) < 1 || map.tDP > 26 || Math.hypot(x - c.x, z - c.z) < 27 || !far([...camps, ...built], x, z, 24)) continue;
    const a0 = r() * 6.28, spots = [0, 1.9, 3.9].map((a) => [x + Math.cos(a0 + a) * 4, z + Math.sin(a0 + a) * 4] as const);
    if (spots.some(([a, b]) => free(a, b, 7.8, 5.6) < 0.8)) continue;
    camps.push({ x, z });
    spots.forEach(([a, b], i) => {
      const y = map.heightAt(a, b) - 0.1;
      env.shadeGround(a, b, 1.4, 3.4, 0.36);
      if (i < 2) return void hut(m, a, y, b, 1.05 - i * 0.12, Math.atan2(x - a, z - b));
      for (const s of [-1, 1]) m.cyl(0.08, 0.1, 1.7, 4, POST, { p: [a + s * 1.2, y + 0.8, b] });
      m.box(2.7, 0.09, 0.09, POST, { p: [a, y + 1.55, b], shade: 0 });
      for (let f = -2; f <= 2; f++) m.gem(0.24, f & 1 ? 0x9fc4d0 : 0xf0a070, { p: [a + f * 0.46, y + 1.12, b], s: [0.5, 1.5, 0.8], shade: 0.1 });
      m.cyl(0.42, 0.42, 0.9, 7, 0x9a6234, { p: [a + 2.1, y + 0.45, b + 0.5] }).cyl(0.42, 0.42, 0.9, 7, 0x86532c, { p: [a + 2.0, y + 0.45, b - 0.5] });
    });
    const y = map.heightAt(x, z);
    for (let i = 0; i < 6; i++) m.gem(0.26, 0x8f8676, { p: [x + Math.cos(i * 1.05) * 0.8, y + 0.1, z + Math.sin(i * 1.05) * 0.8] });
    m.cone(0.4, 0.9, 5, 0xff9a3a, { p: [x, y + 0.45, z], glow: 2.4, shade: 0 });
  }
  for (let i = pines.length - 1; i >= 0; i--) if (!far(camps, pines[i].x, pines[i].z, 7.5)) pines.splice(i, 1);

  // limestone stacks standing out of deep water, undercut by the waves and green on top
  const stacks: { x: number; z: number }[] = [];
  for (let k = 0; k < 500 && stacks.length < 9; k++) {
    const x = (r() * 2 - 1) * 122, z = (r() * 2 - 1) * 122;
    if (map.terrain(x, z) > -2.8 || map.tDP < 24 || Math.hypot(x - c.x, z - c.z) < 34 || !far([...stacks, ...built], x, z, 26)) continue;
    stacks.push({ x, z });
    for (let i = 0; i < 3; i++) {
      const px = x + (i ? (r() * 2 - 1) * 5 : 0), pz = z + (i ? (r() * 2 - 1) * 5 : 0), w = (i ? 1.0 : 1.9) + r() * 0.7, h = (i ? 1.8 : 4.4) + r() * 2.2;
      m.cyl(w, w * 0.72, 1.3, 7, 0xb8a684, { p: [px, 0.3, pz] }).cyl(w * 0.86, w * 1.04, h, 7, 0xe2d3b0, { p: [px, 0.9 + h / 2, pz], r: [0, i, 0.03] });
      m.ball(w * 1.02, 0x5fa844, { p: [px, 0.9 + h, pz], s: [1, 0.42, 1] }, 0).ball(w * 0.6, 0x7cc452, { p: [px + w * 0.4, 1.2 + h, pz], s: [1, 0.5, 1] }, 0);
    }
  }
  const mesh = new THREE.Mesh(m.build(), MAT);
  mesh.castShadow = mesh.receiveShadow = true;
  env.group.add(mesh);

  // broad banana leaves and hibiscus under the palms
  const banana = new Model().cyl(0.12, 0.2, 1.1, 5, 0x8fae4e, { p: [0, 0.5, 0] });
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9, l = 1.5 + (k % 3) * 0.3, x = Math.cos(a), z = Math.sin(a), w = 0.34;
    banana.poly([[0, 1.0, 0], [x * l * 0.5 - z * w, 1.95, z * l * 0.5 + x * w], [x * l, 1.35, z * l], [x * l * 0.5 + z * w, 1.95, z * l * 0.5 - x * w]], k % 2 ? 0x7ccc46 : 0x55ab3c, { shade: 0.35 });
  }
  const hibiscus = new Model().ball(0.75, 0x3f9440, { p: [0, 0.45, 0], s: [1.1, 0.75, 1.1] }, 0).ball(0.5, 0x55aa48, { p: [0.55, 0.35, 0.3] }, 0);
  for (let k = 0; k < 7; k++) hibiscus.gem(0.17, [0xff4f7e, 0xff8a3a, 0xfff0f4][k % 3], { p: [Math.cos(k * 0.9) * 0.68, 0.55 + (k % 3) * 0.2, Math.sin(k * 0.9) * 0.68], shade: 0, glow: 1.1 });
  const bananas: Item[] = [], blooms: Item[] = [], stars: Item[] = [];
  for (let k = 0; k < 1500 && bananas.length + blooms.length < 210; k++) {
    const x = (r() * 2 - 1) * 96, z = (r() * 2 - 1) * 96, h = free(x, z, 5.4, 4.6);
    if (h < 1.3 || !far(camps, x, z, 6)) continue;
    (r() < 0.45 ? bananas : blooms).push({ x, y: h - 0.05, z, s: 0.8 + r() * 0.6, rot: r() * 6.28, tint: 0.9 + r() * 0.2 });
  }
  for (const q of bananas) env.shadeGround(q.x, q.z, 0.2, 1.9 * q.s, 0.3);
  for (const q of blooms) env.shadeGround(q.x, q.z, 0.3, 1.6 * q.s, 0.3);
  place(banana.build(0.3, 0.8), bananas, true);
  place(hibiscus.build(0.35, 0.5), blooms, true);

  // starfish and shells along the strand
  const star = new Model();
  for (let k = 0; k < 5; k++) star.cone(0.15, 0.55, 4, 0xff7a4a, { p: [Math.cos(k * 1.257) * 0.26, 0.05, -Math.sin(k * 1.257) * 0.26], r: [0, k * 1.257, -PI / 2], s: [1, 1, 0.8], shade: 0 });
  star.ball(0.16, 0xfff0e0, { p: [0.9, 0.08, 0.3], s: [1, 0.7, 1.2] }, 0);
  for (let k = 0; k < 1400 && stars.length < 90; k++) {
    const x = (r() * 2 - 1) * 84, z = (r() * 2 - 1) * 84, h = map.terrain(x, z);
    if (h > 0.25 && h < 0.8 && map.tDP > 5 && padGap(x, z) > 4) stars.push({ x, y: h, z, s: 0.9 + r() * 0.5, rot: r() * 6.28, tint: 0.85 + r() * 0.3 });
  }
  put(star.build(), stars, false, false);

  // boats riding the swell
  const afloat = (geo: THREE.BufferGeometry, x: number, z: number, yaw: number, lift: number) => {
    const b = new THREE.Mesh(geo, MAT), ph = x + z;
    b.position.set(x, WATER_Y + lift, z);
    b.rotation.order = 'YXZ';
    b.rotation.y = yaw;
    b.castShadow = true;
    env.group.add(b);
    env.movers.push((t) => {
      b.position.y = WATER_Y + lift + Math.sin(t * 1.1 + ph) * 0.12;
      b.rotation.z = Math.sin(t * 0.9 + ph) * 0.05;
      b.rotation.x = Math.cos(t * 0.7 + ph) * 0.03;
    });
  };
  const open = (x: number, z: number, size: number) => [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size], [size * 0.7, size * 0.7], [-size * 0.7, size * 0.7], [size * 0.7, -size * 0.7], [-size * 0.7, -size * 0.7]].every(([a, b]) => map.terrain(x + a, z + b) < -1.6 && map.tDP > 11);
  const boats: { x: number; z: number }[] = [];
  for (let k = 0; k < 800 && !boats.length; k++) {
    const a = r() * 6.28, d = 34 + r() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!open(x, z, 9) || Math.hypot(x - c.x, z - c.z) < 30 || !far([...built, ...stacks], x, z, 17)) continue;
    boats.push({ x, z });
    afloat(galleon().build(), x, z, r() * 6.28, 0.1);
  }
  const hulls = [0xff8a4a, 0x2fb8a8, 0xffd24a].map((q) => outrigger(q).build());
  let used = 0;
  for (let k = 0; k < 900 && used < 6; k++) {
    const x = (r() * 2 - 1) * 80, z = (r() * 2 - 1) * 80;
    if (!open(x, z, 3.5) || !far([...built, ...stacks, ...boats], x, z, 13)) continue;
    boats.push({ x, z });
    afloat(hulls[used++ % 3], x, z, r() * 6.28, 0);
  }

  // gulls wheeling over the isles
  const flock = new Model();
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7, d = 26 + (k * 7) % 17, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (k * 5) % 7, fx = -Math.sin(a), fz = Math.cos(a);
    for (const s of [-1, 1]) flock.poly([[x + fx * 0.22, y, z + fz * 0.22], [x + Math.cos(a) * s * 0.5, y + 0.3, z + Math.sin(a) * s * 0.5], [x + Math.cos(a) * s * 1.15 - fx * 0.3, y + 0.1, z + Math.sin(a) * s * 1.15 - fz * 0.3], [x - fx * 0.12, y, z - fz * 0.12]], 0xffffff, { shade: 0.1, glow: 1.05 });
  }
  const gulls = new THREE.Mesh(flock.build(), MAT);
  gulls.position.y = 21;
  env.group.add(gulls);
  env.movers.push((t) => { gulls.rotation.y = -t * 0.12; gulls.position.y = 21 + Math.sin(t * 0.5) * 1.2; });

  // a pair of dolphins that leaps now and then
  const fin = new Model().ball(0.55, 0x5f86a4, { s: [0.75, 0.8, 2.3] }, 1).cone(0.16, 0.7, 5, 0x7ea2bc, { p: [0, -0.05, 1.5], r: [PI / 2, 0, 0] }).cone(0.2, 0.6, 3, 0x4c708c, { p: [0, 0.55, -0.1], r: [-0.4, 0, 0] }).box(1.1, 0.07, 0.4, 0x4c708c, { p: [0, 0, -1.4], r: [0.2, 0, 0], shade: 0 });
  const geo = fin.build();
  for (let k = 0, n = 0; k < 600 && n < 2; k++) {
    const x = (r() * 2 - 1) * 60, z = (r() * 2 - 1) * 60, yaw = r() * 6.28;
    if (!open(x, z, 7) || !far([...built, ...stacks, ...boats], x, z, 11)) continue;
    boats.push({ x, z });
    const wait = n++ * 4.3;
    for (const lag of [0, 0.5]) {
      const d = new THREE.Mesh(geo, MAT), dx = Math.sin(yaw), dz = Math.cos(yaw), side = lag * 3.4;
      d.rotation.order = 'YXZ';
      d.rotation.y = yaw;
      env.group.add(d);
      env.movers.push((t) => {
        const q = ((t + wait - lag) % 9) / 1.7;
        d.visible = q >= 0 && q < 1;
        if (!d.visible) return;
        const u = q * 2 - 1;
        d.position.set(x + dx * u * 4 + dz * side, WATER_Y - 0.9 + 3.1 * (1 - u * u), z + dz * u * 4 - dx * side);
        d.rotation.x = u * 0.95;
      });
    }
  }
}

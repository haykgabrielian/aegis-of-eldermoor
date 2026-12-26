import * as THREE from 'three';
import { ARK, arkBeam, WATER_Y } from '../game/LevelMap';
import { buildArkModel, buildRainbow } from './ark';
import { MAT, Model } from './geo';
import { buildIsles } from './isles';
import { SCENERY, type Item, type Kit } from './sceneryKit';

// Scenery that belongs to one realm only. Loaded with the on-demand file, so it adds nothing to the first download.
const WOOD = 0x8a5a2e, WOOD_D = 0x5e3b1c;

/** A wrecked ship aground in the shallows of the salt lake. */
function wreck({ env, map }: Kit) {
  for (let k = 0; k < 60; k++) {
    const a = k * 2.4, rad = 30 + k * 0.6, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (map.terrain(x, z) > -2.7 || map.tDP < 24 || map.tDP > 40) continue;
    const m = new Model()
      .box(2.8, 1.8, 8, WOOD_D, { p: [0, 0.3, 0], r: [0, 0, 0.42] })
      .cone(1.5, 2.6, 4, WOOD_D, { p: [0, 0.3, 5.2], r: [Math.PI / 2, 0, 0.42] })
      .box(3.0, 0.2, 8.2, WOOD, { p: [-0.35, 1.15, 0], r: [0, 0, 0.42] })
      .cyl(0.16, 0.22, 7, 5, WOOD, { p: [-1.6, 4.2, 0.5], r: [0, 0, 0.42] })
      .box(4.2, 0.14, 0.14, WOOD, { p: [-2.4, 6.0, 0.5], r: [0, 0, 0.42] })
      .box(3.4, 2.4, 0.06, 0xd8d0bc, { p: [-1.9, 4.9, 0.5], r: [0, 0, 0.42], shade: 0.2 })
      .box(1.5, 1.0, 0.05, 0x1c1c22, { p: [-3.3, 7.4, 0.5], r: [0, 0, 0.42], shade: 0 });
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.position.set(x, WATER_Y - 0.3, z);
    mesh.rotation.y = a;
    mesh.castShadow = true;
    env.group.add(mesh);
    return;
  }
}

SCENERY.salt = (kit) => {
  const { map, r, put, place, pines } = kit;
  wreck(kit);
  // out on the lake: plates of crust, heaps left by the salt cutters, and flamingos wading
  const floe = new Model()
    .cyl(1.5, 1.7, 0.3, 6, 0xfff6f2, { p: [0, 0, 0], shade: 0.1 })
    .cyl(0.8, 0.95, 0.26, 5, 0xffeeea, { p: [2.1, -0.02, 0.9], r: [0, 0.5, 0], shade: 0.1 })
    .cyl(0.55, 0.7, 0.24, 5, 0xfff6f2, { p: [-1.5, -0.03, 1.6], shade: 0.1 });
  const heap = new Model()
    .cone(1.5, 1.7, 7, 0xffffff, { p: [0, 0.7, 0], shade: 0.25 })
    .cone(1.0, 1.1, 6, 0xf6e8e4, { p: [1.7, 0.4, 0.6], shade: 0.25 })
    .cyl(2.6, 2.8, 0.24, 8, 0xf4e6e0, { p: [0.5, 0, 0.2], shade: 0.1 });
  const bird = new Model()
    .cyl(0.035, 0.035, 1.1, 3, 0xd8586e, { p: [0.08, 0.5, 0] })
    .cyl(0.035, 0.035, 1.1, 3, 0xd8586e, { p: [-0.1, 0.5, 0.06] })
    .ball(0.36, 0xff8fa0, { p: [0, 1.2, 0], s: [0.75, 0.75, 1.25] }, 0)
    .cyl(0.05, 0.08, 0.75, 4, 0xffa0ae, { p: [0, 1.6, 0.42], r: [0.25, 0, 0] })
    .ball(0.13, 0xffa0ae, { p: [0, 2.0, 0.56] }, 0)
    .cone(0.07, 0.28, 4, 0x2a2226, { p: [0, 1.92, 0.74], r: [2.2, 0, 0] });
  const floes: Item[] = [], heaps: Item[] = [], birds: Item[] = [], spires: Item[] = [];
  const wet = (x: number, z: number) => map.terrain(x, z) < -1.2 && map.tDP > 13;
  for (let k = 0; k < 150; k++) {
    const cx = (r() * 2 - 1) * 118, cz = (r() * 2 - 1) * 118, kind = r();
    const [list, n, spread, s0] = kind < 0.5 ? [floes, 4, 9, 0.6] as const : kind < 0.66 ? [heaps, 3, 9, 0.7] as const : kind < 0.86 ? [birds, 7, 5, 0.9] as const : [spires, 3, 6, 0.8] as const;
    for (let i = 0; i < n; i++) {
      const x = cx + (r() * 2 - 1) * spread, z = cz + (r() * 2 - 1) * spread;
      if (wet(x, z)) list.push({ x, y: WATER_Y + 0.02, z, s: s0 + r() * 0.7, rot: r() * 6.28, tint: 0.92 + r() * 0.14 });
    }
  }
  put(floe.build(), floes, false, false);
  place(heap.build(), heaps, false);
  place(bird.build(), birds, false);
  pines.push(...spires);
};

SCENERY.ark = ({ env, map, r, place, free, pines }) => {
  const hull = new THREE.Mesh(buildArkModel(map).build(), MAT);
  hull.castShadow = hull.receiveShadow = true;
  env.group.add(hull, buildRainbow(map.def.camYaw));
  // the passengers never went far: pairs of sheep and oxen grazing round the wreck
  const beast = (coat: number, dark: number, w: number, horn: boolean) => {
    const m = new Model().ball(0.62, coat, { p: [0, 0.95, 0], s: [w, 0.85, 1.35] }, horn ? 0 : 1).box(0.34, 0.36, 0.5, dark, { p: [0, 0.95, 1.0], r: [0.5, 0, 0] });
    for (const sx of [-1, 1]) {
      for (const z of [-0.5, 0.5]) m.box(0.15, 0.6, 0.15, dark, { p: [sx * 0.28, 0.28, z] });
      if (horn) m.cone(0.07, 0.42, 4, 0xe8dcc0, { p: [sx * 0.26, 1.24, 0.95], r: [0, 0, -sx * 0.7] });
    }
    return m;
  };
  const sheep: Item[] = [], oxen: Item[] = [];
  for (let k = 0; k < 260 && sheep.length + oxen.length < 44; k++) {
    const x = (r() * 2 - 1) * 72, z = (r() * 2 - 1) * 72, a = r() * 6.28, herd = k % 3 ? sheep : oxen, s = herd === oxen ? 1.6 : 1.1;
    const x2 = x + Math.cos(a) * 1.9 * s, z2 = z + Math.sin(a) * 1.9 * s;
    map.terrain(x, z);
    if (map.tDP > 26) continue;
    for (const [px, pz] of [[x, z], [x2, z2]]) if (free(x, z, 6, 4.6) > -50 && free(x2, z2, 6, 4.6) > -50 && !pines.some((q) => Math.hypot(q.x - px, q.z - pz) < 2)) herd.push({ x: px, y: map.terrain(px, pz) - 0.04, z: pz, s, rot: a + r(), tint: 0.9 + r() * 0.2 });
  }
  place(beast(0xf4efe2, 0x3a322c, 1.1, false).build(0.3, 0.5), sheep, false);
  place(beast(0x9a5f38, 0x7a4828, 0.95, true).build(0.3, 0.5), oxen, false);
  for (const q of [...sheep, ...oxen]) env.shadeGround(q.x, q.z, 0.3, 1.5 * q.s, 0.3);
  for (let x = ARK.x0 + 3; x < ARK.x1; x += 3) env.shadeGround(x, 0, arkBeam(x) + 0.6, arkBeam(x) + 3.4, 0.36);
};

SCENERY.coast = buildIsles;

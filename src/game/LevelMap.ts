import * as THREE from 'three';
import type { LevelDef } from '../config/levels';
import { Noise, lerp, smoothstep, clamp } from '../core/util';

/** Share of generated build spots removed again, most crowded first. */
const PAD_CUT = 0.15;
/** Most build spots a map may keep. No classic road reaches it. */
const MAX_PADS = 42;

export interface Pad {
  index: number;
  x: number;
  y: number;
  z: number;
  /** How far the spot stands above the ground, on a platform. */
  lift?: number;
  /** Occupying tower (typed loosely to avoid a circular import). */
  tower: unknown | null;
}

export interface BridgeSpan { i0: number; i1: number; r: number }

/**
 * One way from the portal to the citadel. Route 0 is the main road. A fork shares the main road's
 * first and last stretch and leaves it only between samples i0 and i1, which is the part that is
 * drawn, built beside and bridged as its own road.
 */
export interface Route { name: string; px: Float32Array; pz: Float32Array; ph: Float32Array; n: number; length: number; i0: number; i1: number }

export const ROAD_HALF = 2.2;
export const WATER_Y = 0;

/** The wrecked Ark: a hull lying along x with its stern at x1, bow at x0, and its floor h above the water. */
export const ARK = { x0: -33, x1: 29, half: 6.8, h: 8.5 };
/** Half the hull's width at a station along it. */
export const arkBeam = (x: number) => ARK.half * Math.sqrt(1 - clamp((-12 - x) / (-12 - ARK.x0), 0, 1) ** 2) * (1 - 0.14 * clamp((x - 16) / 13, 0, 1) ** 2);

/**
 * Pure level data: the sampled road, river, build pads and the analytic
 * terrain height function. Rendering reads from this; gameplay uses it for
 * movement and placement.
 */
export class LevelMap {
  readonly step = 0.5;
  readonly n: number;
  readonly length: number;
  /** Road samples: x,z pairs. */
  readonly px: Float32Array;
  readonly pz: Float32Array;
  readonly ph: Float32Array;
  readonly riverX: Float32Array;
  readonly riverZ: Float32Array;
  readonly pads: Pad[] = [];
  readonly bridges: BridgeSpan[] = [];
  readonly routes: Route[] = [];
  /** Road length counting each stretch once: the main road plus the forks' own parts. */
  roadLength = 0;
  readonly castle: { x: number; y: number; z: number; yaw: number };
  readonly spawn: { x: number; y: number; z: number; yaw: number };
  readonly noise: Noise;

  // scratch outputs of terrain()
  tH = 0;
  tDP = 0;
  tDR = 0;
  tIdx = 0;
  tRoute = 0;

  constructor(readonly def: LevelDef) {
    this.noise = new Noise(def.seed);

    const main = this.sample(def.path);
    this.n = main.n;
    this.length = main.length;
    this.px = main.px;
    this.pz = main.pz;
    this.ph = main.ph;

    const rc = new THREE.CatmullRomCurve3(def.river.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const rp = rc.getSpacedPoints(260);
    this.riverX = new Float32Array(rp.length);
    this.riverZ = new Float32Array(rp.length);
    rp.forEach((p, i) => {
      this.riverX[i] = p.x;
      this.riverZ[i] = p.z;
    });

    this.heights(main);
    this.routes.push({ name: def.roadName ?? 'Main road', ...main, i0: 0, i1: main.n - 1 });
    this.roadLength = main.length;

    // Forks: full routes of their own for whoever walks them, but only the stretch away from the
    // main road counts as new road. Elsewhere they borrow the main road's heights exactly.
    for (const f of def.forks ?? []) {
      const r = this.sample(f.path);
      this.heights(r);
      let i0 = -1, i1 = -1;
      const at = new Int32Array(r.n);
      for (let i = 0; i < r.n; i++) {
        let best = 1e9;
        for (let j = 0; j < main.n; j++) {
          const dx = r.px[i] - main.px[j], dz = r.pz[i] - main.pz[j], d = dx * dx + dz * dz;
          if (d < best) { best = d; at[i] = j; }
        }
        if (best > 1.44) { if (i0 < 0) i0 = i; i1 = i; }
      }
      if (i0 < 0) continue;
      i0 = Math.max(0, i0 - 8);
      i1 = Math.min(r.n - 1, i1 + 8);
      for (let i = 0; i < r.n; i++) if (i < i0 || i > i1) r.ph[i] = main.ph[at[i]];
      // on the peak a fork climbs evenly between the two places it joins
      if (def.biome === 'storm') for (let i = i0; i <= i1; i++) r.ph[i] = lerp(main.ph[at[i0]], main.ph[at[i1]], (i - i0) / (i1 - i0));
      // ease the fork's own heights into the main road's at both ends, so the junctions are level
      for (let k = 0; k < 16; k++) {
        const w = k / 16;
        if (i0 + k <= i1) r.ph[i0 + k] = lerp(main.ph[at[i0 + k]], r.ph[i0 + k], w);
        if (i1 - k >= i0) r.ph[i1 - k] = lerp(main.ph[at[i1 - k]], r.ph[i1 - k], w);
      }
      this.routes.push({ name: f.name, ...r, i0, i1 });
      this.roadLength += (i1 - i0) * this.step;
    }

    // Bridge spans, on every stretch of road that is its own.
    this.routes.forEach((R, r) => {
      let start = -1;
      for (let i = R.i0; i <= R.i1; i++) {
        const near = this.distToRiver(R.px[i], R.pz[i]) < 6.4;
        if (near && start < 0) start = i;
        if ((!near || i === R.i1) && start >= 0) {
          if (!near) this.bridges.push({ i0: start, i1: i - 1, r });
          start = -1;
        }
      }
    });

    const e = this.n - 1;
    const dx = this.px[e] - this.px[e - 4], dz = this.pz[e] - this.pz[e - 4];
    const dl = Math.hypot(dx, dz);
    const ux = dx / dl, uz = dz / dl;
    this.castle = { x: this.px[e] + ux * 9.5, z: this.pz[e] + uz * 9.5, y: this.ph[e], yaw: Math.atan2(-ux, -uz) };
    const sx = this.px[4] - this.px[0], sz = this.pz[4] - this.pz[0];
    this.spawn = { x: this.px[0], z: this.pz[0], y: this.ph[0], yaw: Math.atan2(sx, sz) };

    this.generatePads();
  }

  /** Evenly spaced samples along a road drawn through the given waypoints. */
  private sample(path: [number, number][]) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const pts = curve.getSpacedPoints(Math.round(curve.getLength() / this.step));
    const n = pts.length, px = new Float32Array(n), pz = new Float32Array(n);
    for (let i = 0; i < n; i++) { px[i] = pts[i].x; pz[i] = pts[i].z; }
    return { px, pz, ph: new Float32Array(n), n, length: (n - 1) * this.step };
  }

  /** Road heights: follow the smoothed macro terrain, hump over rivers. */
  private heights(R: { px: Float32Array; pz: Float32Array; ph: Float32Array; n: number }) {
    const raw = new Float32Array(R.n), climbs = this.def.biome === 'storm';
    for (let i = 0; i < R.n; i++) {
      const dR = this.distToRiver(R.px[i], R.pz[i]);
      // the peak realm: a steady climb from portal to summit, and a rope bridge that sags over its gorge
      if (climbs) { raw[i] = lerp(6, 20, smoothstep(0.02, 0.98, i / (R.n - 1))) - 0.7 * (1 - smoothstep(0, 9, dR)); continue; }
      raw[i] = Math.max(1.0, this.macro(R.px[i], R.pz[i], dR)) + 1.25 * (1 - smoothstep(2.5, 9, dR));
    }
    let a = raw, b = new Float32Array(R.n);
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < R.n; i++) {
        let s = 0, c = 0;
        for (let k = -6; k <= 6; k++) {
          const j = clamp(i + k, 0, R.n - 1);
          s += a[j];
          c++;
        }
        b[i] = s / c;
      }
      [a, b] = [b, a];
    }
    R.ph.set(a);
  }

  private macro(x: number, z: number, dR: number): number {
    // the gorge realm: high banks that keep rising away from the water
    if (this.def.biome === 'forest') return 4.4 + 3.2 * this.noise.fbm(x * 0.018, z * 0.018, 3) + 2.4 * smoothstep(18, 55, dR);
    const m = 1.2 + 5.6 * this.noise.fbm(x * 0.018, z * 0.018, 3);
    // the shoulder of the mountain the Ark came to rest on
    if (this.def.biome === 'ark') return lerp(ARK.h, lerp(0.8, m + 0.6, smoothstep(5, 22, dR)), smoothstep(4, 34, this.arkGap(x, z)));
    return lerp(0.6, m, smoothstep(5, 22, dR));
  }

  /** The peak realm's hillside: every point takes the height of the road nearest to it, so each turn of the road is a terrace. */
  private hillside(x: number, z: number): number {
    let s = 0, w = 0;
    for (const R of this.routes)
      for (let i = R.i0; i <= R.i1; i += 6) {
        const dx = x - R.px[i], dz = z - R.pz[i], d = dx * dx + dz * dz + 3, k = 1 / (d * d * d * d * d);
        s += k * R.ph[i];
        w += k;
      }
    return s / w;
  }

  /** Distance outside the Ark's hull, 0 or less inside it; far away in every other realm. */
  arkGap(x: number, z: number): number {
    if (this.def.biome !== 'ark') return 1e9;
    const dx = Math.max(x - ARK.x1, ARK.x0 - x), dz = Math.abs(z) - arkBeam(x);
    return dx > 0 ? Math.hypot(dx, Math.max(0, dz)) : dz;
  }

  distToRiver(x: number, z: number): number {
    const rx = this.riverX, rz = this.riverZ;
    let best = 1e9;
    for (let i = 0; i < rx.length - 1; i++) {
      const ax = rx[i], az = rz[i];
      const bx = rx[i + 1] - ax, bz = rz[i + 1] - az;
      const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1);
      const dx = x - ax - bx * t, dz = z - az - bz * t;
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /** Distance to the road centre line; nearest sample index in tIdx. */
  distToPath(x: number, z: number): number {
    const px = this.px, pz = this.pz;
    let best = 1e9, bi = 0, br = 0;
    for (let i = 0; i < this.n; i += 2) {
      const dx = x - px[i], dz = z - pz[i];
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    // forks: only the stretch that is not already the main road
    for (let r = 1; r < this.routes.length; r++) {
      const R = this.routes[r];
      for (let i = R.i0; i <= R.i1; i += 2) {
        const dx = x - R.px[i], dz = z - R.pz[i];
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; bi = i; br = r; }
      }
    }
    this.tIdx = bi;
    this.tRoute = br;
    return Math.sqrt(best);
  }

  /** Full terrain sample. Fills tH (height), tDP (road distance), tDR (river distance). */
  terrain(x: number, z: number): number {
    const dR = this.distToRiver(x, z);
    const dP = this.distToPath(x, z);
    const idx = this.tIdx, roadH = this.routes.length ? this.routes[this.tRoute].ph[idx] : 0;
    const nz = this.noise;
    // wind-blown dune ridges on top of the broad terrain
    const d1 = nz.fbm(x * 0.03 + z * 0.012, z * 0.046, 2);
    const ridge = 1 - Math.abs(2 * d1 - 1);
    const biome = this.def.biome;
    let h = this.macro(x, z, dR);
    if (biome === 'desert') h += ridge * ridge * 2.8 * smoothstep(7, 20, dR) - 0.9 + (nz.n2(x * 0.2, z * 0.2) - 0.5) * 0.3;
    else if (biome === 'jungle') h += (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 2.2;
    else if (biome === 'graveyard') h = h * 0.6 + 0.5 + (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.2;
    else if (biome === 'volcano') h += (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.7 + ridge * ridge * ridge * 4.5 * smoothstep(9, 24, dP) * smoothstep(7, 20, dR);
    // low rolling farmland, with one round hill in the crook of the road
    else if (biome === 'orchard') h = h * 0.75 + 0.7 + (nz.fbm(x * 0.07, z * 0.07, 3) - 0.5) * 1.3 + 2.6 * (1 - smoothstep(4, 17, Math.hypot(x - 2, z - 12))) * smoothstep(5, 13, dP);
    // one great peak: terraces inside the spiral, cliffs falling away outside it, a spire behind the citadel
    else if (biome === 'storm') {
      const c = this.castle, ux = -Math.sin(c.yaw), uz = -Math.cos(c.yaw);
      const out = smoothstep(10.5, 19, dP + (nz.n2(x * 0.13, z * 0.13) - 0.5) * 4) * smoothstep(44, 54, Math.hypot(x - c.x, z - c.z));
      const crag = nz.fbm(x * 0.09, z * 0.09, 3);
      // slate breaks into ledges: the ground away from the road steps up and down in shelves
      const slab = nz.fbm(x * 0.055 + z * 0.03 + 60, z * 0.055 - x * 0.03, 3) * 9, shelf = Math.floor(slab) + smoothstep(0.7, 1, slab - Math.floor(slab));
      h = lerp(this.hillside(x, z) + (crag - 0.5) * 1.2 + (shelf - 4.3) * 1.15 * smoothstep(7.5, 12, dP), 1.4 + h * 0.35 + ridge * ridge * ridge * 7 * smoothstep(20, 34, dP), out);
      h += (15 + crag * 9) * (1 - smoothstep(0, 13, Math.hypot(x - c.x - ux * 22, z - c.z - uz * 22) + (crag - 0.5) * 6)) * smoothstep(6, 13, dP);
    }
    // green slopes round the Ark, with flood water left standing in the hollows further down
    else if (biome === 'ark') {
      const gap = this.arkGap(x, z);
      h += ((nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 2.4 + ridge * ridge * ridge * 3 * smoothstep(9, 24, dP)) * smoothstep(1, 12, gap);
      const pool = smoothstep(0.52, 0.6, nz.fbm(x * 0.036 + 70, z * 0.036 + 30, 2)) * smoothstep(10.5, 16, dP) * smoothstep(12, 20, gap) * smoothstep(20, 28, Math.hypot(x - this.castle.x, z - this.castle.z));
      h = lerp(h, -1.7, pool);
    }
    // woods on both banks of a river gorge with sheer sides
    else if (biome === 'forest') h = lerp(-0.6, h + (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.8, smoothstep(5.5, 10.5, dR));
    // gorge: flat floor around the road, stepped walls up to a mesa
    else if (biome === 'canyon') h = h * 0.35 + 0.8 + (7 * smoothstep(13.5, 18, dP) + 5 * smoothstep(22, 26, dP) + ridge * 2.2 * smoothstep(18, 30, dP)) * smoothstep(7, 14, dR) + (nz.n2(x * 0.3, z * 0.3) - 0.5) * 0.4;
    // floating isles: land only near the road and on scattered islets, void elsewhere
    else if (biome === 'sky' || biome === 'void') {
      h = h * 0.5 + 1.6 + (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.6;
      const land = Math.max(1 - smoothstep(14.5, 19, dP + (nz.n2(x * 0.12, z * 0.12) - 0.5) * 7), smoothstep(0.64, 0.7, nz.fbm(x * 0.028 + 40, z * 0.028 + 9, 2)) * smoothstep(26, 34, dP));
      h = lerp(-7, h, land);
    }
    // islands in an open sea: land hugs the road, swelling into isles and thinning to sand spits
    else if (biome === 'coast' || biome === 'salt') {
      const salt = biome === 'salt'; // a low, narrow causeway instead of isles
      h = h * (salt ? 0.22 : 0.4) + (salt ? 1.3 : 1.45) + (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * (salt ? 0.7 : 1.2);
      const w = (salt ? 6 : 8) + (salt ? 7 : 15) * smoothstep(0.38, 0.6, nz.fbm(x * 0.022 + 11, z * 0.022 + 5, 2));
      const out = dP + (nz.n2(x * 0.12, z * 0.12) - 0.5) * 6 - w, f = nz.fbm(x * (salt ? 0.045 : 0.028) + 40, z * (salt ? 0.045 : 0.028) + 9, 2);
      if (salt) h = lerp(-3, h, Math.max(1 - smoothstep(0, 7, out), smoothstep(0.6, 0.68, f) * smoothstep(22, 30, dP)));
      else {
        // broad beaches: the green ends on a flat strand, which slides under a wide shallow lagoon
        const t = Math.min(out, (0.7 - f) * 110 + 24 * (1 - smoothstep(30, 40, dP)));
        h = lerp(lerp(h, 0.55, smoothstep(-3, 2.5, t)), -3, smoothstep(2.5, 17, t));
      }
    }
    // crags rising between the switchbacks (stalagmite ridges underground)
    else h += (nz.fbm(x * 0.09, z * 0.09, 3) - 0.5) * 1.7 + ridge * ridge * ridge * 9 * smoothstep(8, 22, dP) * smoothstep(7, 20, dR);

    const r = Math.hypot(x, z);
    const peaks = biome === 'mountain' || biome === 'cave' || biome === 'storm';
    // in the newest realms the ring stands behind the furthest point the camera can back off to (EYE_R), so no peak gets in front of it
    const mt = biome === 'sky' || biome === 'void' || biome === 'coast' || biome === 'salt' ? 0 : biome === 'storm' || biome === 'ark' ? smoothstep(126, 152, r) : smoothstep(peaks ? 70 : 82, peaks ? 112 : 124, r);
    if (mt > 0) h += mt * mt * ((peaks ? 30 : 18) + (peaks ? 46 : 34) * nz.fbm(x * 0.035 + 7, z * 0.035 + 3, 3)) * smoothstep(4, 30, dR);

    // the salt lake lies in a bowl of low dry hills
    if (biome === 'salt') { const b = smoothstep(94, 146, r + (nz.fbm(x * 0.03, z * 0.03, 2) - 0.5) * 34) * smoothstep(20, 40, dP); h += b * (6 + b * 26 * nz.fbm(x * 0.035 + 7, z * 0.035 + 3, 3)); }

    h = lerp(roadH, h, smoothstep(2.6, 9.5, dP));

    const c = this.castle;
    const dC = Math.hypot(x - c.x, z - c.z);
    if (dC < 22) h = lerp(c.y, h, smoothstep(12.5, 22, dC));

    const s = this.spawn;
    const dS = Math.hypot(x - s.x, z - s.z);
    if (dS < 13) h = lerp(s.y, h, smoothstep(6, 13, dS));

    for (const p of this.pads) {
      const dx = x - p.x, dz = z - p.z;
      if (dx > 4.8 || dx < -4.8 || dz > 4.8 || dz < -4.8) continue;
      const d = Math.hypot(dx, dz);
      if (d < 4.8) h = lerp(p.y - (p.lift ?? 0), h, smoothstep(2.4, 4.8, d));
    }

    h = lerp(-2.4, h, smoothstep(2.0, 6.6, dR));

    this.tH = h;
    // scenery keeps clear of whatever counts as road, and the inside of the Ark does
    this.tDP = Math.min(dP, 2.8 + Math.max(0, this.arkGap(x, z)));
    this.tDR = dR;
    this.tIdx = idx;
    return h;
  }

  private grid: { h: Float32Array; n: number; size: number } | null = null;
  /** Heights of the drawn terrain mesh: `n` x `n` samples over a square `size` units wide. */
  setGrid(h: Float32Array, n: number, size: number) {
    this.grid = { h, n, size };
  }

  /** Ground height, read from the drawn mesh once it exists; worked out from scratch before that or off its edge. */
  heightAt(x: number, z: number): number {
    const g = this.grid;
    if (g) {
      const k = (g.n - 1) / g.size, fx = (x + g.size / 2) * k, fz = (z + g.size / 2) * k;
      const ix = Math.floor(fx), iz = Math.floor(fz);
      if (ix >= 0 && iz >= 0 && ix < g.n - 1 && iz < g.n - 1) {
        const i = iz * g.n + ix, tx = fx - ix;
        return lerp(lerp(g.h[i], g.h[i + 1], tx), lerp(g.h[i + g.n], g.h[i + g.n + 1], tx), fz - iz);
      }
    }
    return this.terrain(x, z);
  }

  /** Position on the road at travelled distance `dist` with a sideways offset. Returns yaw. */
  pathPos(dist: number, lateral: number, out: THREE.Vector3, route = 0): number {
    const R = this.routes[route], px = R.px, pz = R.pz;
    const f = clamp(dist / this.step, 0, R.n - 1.001);
    const i = Math.floor(f), t = f - i;
    const x = lerp(px[i], px[i + 1], t), z = lerp(pz[i], pz[i + 1], t);
    const i0 = Math.max(0, i - 2), i1 = Math.min(R.n - 1, i + 3);
    let tx = px[i1] - px[i0], tz = pz[i1] - pz[i0];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    out.set(x + tz * lateral, lerp(R.ph[i], R.ph[i + 1], t), z - tx * lateral);
    return Math.atan2(tx, tz);
  }

  private generatePads() {
    const tmp = new THREE.Vector3();
    const c = this.castle, s = this.spawn;
    const ok = (x: number, z: number, gap: number) => {
      if (Math.abs(x) > 74 || Math.abs(z) > 74) return false;
      if (this.distToPath(x, z) < 4.9) return false;
      if (this.distToRiver(x, z) < 9.5) return false;
      if (Math.hypot(x - c.x, z - c.z) < 15.5) return false;
      if (Math.hypot(x - s.x, z - s.z) < 9) return false;
      if (this.arkGap(x, z) < 3.4) return false;
      return !this.pads.some((p) => Math.hypot(p.x - x, p.z - z) < gap);
    };
    /** Length of road within typical tower reach of a point. */
    const cover = (x: number, z: number) => {
      let n = 0;
      for (const R of this.routes)
        for (let i = R.i0; i <= R.i1; i++) {
          const dx = R.px[i] - x, dz = R.pz[i] - z;
          if (dx * dx + dz * dz < 132) n++;
        }
      return n * this.step;
    };
    const add = (x: number, z: number) => this.pads.push({ index: this.pads.length, x, y: 0, z, tower: null });

    // 1. Prime spots: the positions that see the most road (inside bends, between two legs of
    //    the route). Few and well separated, so finding and holding them is a real decision.
    const cands: { x: number; z: number; v: number }[] = [];
    // the stretch of each route that is its own road, as distances along that route
    const own = this.routes.map((R, r) => (r ? [R.i0 * this.step + 5, R.i1 * this.step - 5] : [0, R.length]));
    this.routes.forEach((_, r) => {
      for (let d = r ? own[r][0] : 14; d < own[r][1] - (r ? 0 : 10); d += 2.5)
        for (const side of [1, -1])
          for (const lat of [5.6, 8.5, 11.5]) {
            this.pathPos(d, lat * side, tmp, r);
            if (ok(tmp.x, tmp.z, 0)) cands.push({ x: tmp.x, z: tmp.z, v: cover(tmp.x, tmp.z) });
          }
    });
    cands.sort((p, q) => q.v - p.v);
    const primes = Math.round(this.roadLength / 50);
    for (const k of cands) {
      if (this.pads.length >= primes) break;
      if (ok(k.x, k.z, 17)) add(k.x, k.z);
    }

    // 2. Ordinary spots along the road, alternating sides; every third one sits further back,
    //    trading road coverage for safety from the boss's stun.
    const firstOrdinary = this.pads.length;
    let k = 0;
    this.routes.forEach((_, r) => {
      for (let d = r ? own[r][0] : 12; d < own[r][1] - (r ? 0 : 9); d += 8.6, k++) {
        const order = k % 2 === 0 ? [1, -1] : [-1, 1];
        const lat = k % 3 === 2 ? 8.8 : 5.4;
        for (const side of order) {
          this.pathPos(d, lat * side, tmp, r);
          if (!ok(tmp.x, tmp.z, 6.2)) continue;
          add(tmp.x, tmp.z);
          break;
        }
      }
    });
    // the hull keeps ordinary spots away from the road inside it, so three stand along each side of it,
    // on platforms high enough to shoot over the planking
    if (this.def.biome === 'ark') for (const x of [21, 10.5, 0]) for (const side of [1, -1]) if (ok(x, side * 10.8, 6.5)) {
      add(x, side * 10.8);
      this.pads[this.pads.length - 1].lift = 1; // the real height is set below, with the ground's
    }
    const firstSky = this.pads.length;
    // 3. Sky watch: flyers ignore the road and cross straight from portal to citadel, so make
    //    sure that line has build spots within reach even where the road swings wide of it.
    const lx = c.x - s.x, lz = c.z - s.z, ll = Math.hypot(lx, lz) || 1;
    for (const t of this.def.skyWatch ?? [0.38, 0.58, 0.78]) {
      const bx = s.x + lx * t, bz = s.z + lz * t;
      if (this.pads.some((p) => Math.hypot(p.x - bx, p.z - bz) < 8)) continue;
      for (const off of [0, 5, -5, 9, -9]) {
        const x = bx - (lz / ll) * off, z = bz + (lx / ll) * off;
        if (!ok(x, z, 6.2)) continue;
        add(x, z);
        break;
      }
    }

    // 4. Thin the field by 15%: drop the ordinary spot standing closest to a neighbour, again and
    //    again, so the crowded pairs go first. Prime and sky-watch spots are never dropped.
    const keep = this.pads.map(() => true);
    // a long crossroads map is also capped, since every extra spot is another tower to draw
    for (let cut = Math.max(Math.round(this.pads.length * PAD_CUT), this.pads.length - MAX_PADS); cut > 0; cut--) {
      let worst = -1, worstD = Infinity;
      for (let i = firstOrdinary; i < firstSky; i++) {
        if (!keep[i] || this.pads[i].lift) continue;
        let near = Infinity;
        for (let j = 0; j < this.pads.length; j++) {
          if (j === i || !keep[j]) continue;
          const d = Math.hypot(this.pads[i].x - this.pads[j].x, this.pads[i].z - this.pads[j].z);
          if (d < near) near = d;
        }
        if (near < worstD) { worstD = near; worst = i; }
      }
      if (worst < 0) break;
      keep[worst] = false;
    }
    const thinned = this.pads.filter((_, i) => keep[i]);
    this.pads.length = 0;
    for (const q of thinned) { q.index = this.pads.length; this.pads.push(q); }

    // Heights are sampled before pads influence the terrain, then pads flatten it.
    const saved = this.pads.splice(0);
    // on the isles a spot that falls in the sea becomes a sandbank, never a tower under water
    const dry = this.def.biome === 'coast' || this.def.biome === 'salt' || this.def.biome === 'ark' ? 1.1 : -99;
    for (const p of saved) {
      p.y = Math.max(dry, this.terrain(p.x, p.z) + 0.05);
      if (p.lift) { p.lift = ARK.h + 7 - p.y; p.y += p.lift; }
    }
    this.pads.push(...saved);
  }
}

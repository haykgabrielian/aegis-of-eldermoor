import * as THREE from 'three';
import { LevelMap, ROAD_HALF, WATER_Y } from '../game/LevelMap';
import { SCENERY, type Item } from './sceneryKit';
import type { Palette } from '../config/levels';
import { Model, MAT, SWAY, SWAY_DEPTH, WIND, disposeTree, glowMat } from './geo';
import { SHADOW_HALF, sunAxes } from './World';
import { rng, smoothstep, lerp, clamp } from '../core/util';

let STONE = 0xd9b98a, STONE_D = 0xb8946a, STONE_L = 0xead2a6;
const WOOD = 0x8a5a2e, WOOD_D = 0x5e3b1c, IRON = 0x3b3f46, GOLD = 0xe8b84a;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _c2 = new THREE.Color(), _c3 = new THREE.Color();

/** Width of the terrain mesh, and its vertices along each side. */
const GROUND = 310, GROUND_N = 237;
/** Slant of the orchard rows. */
const ROW_A = 0.35, ROW_C = Math.cos(ROW_A), ROW_S = Math.sin(ROW_A);

/** Tiling pattern for the salt lake. Red: distance to the nearest crack between salt plates. Green: soft noise. */
function saltTexture() {
  const N = 256, C = 9, data = new Uint8Array(N * N * 4);
  const rnd = (i: number, j: number, k: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  const noise = (x: number, y: number, n: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = smoothstep(0, 1, x - i), v = smoothstep(0, 1, y - j);
    const g = (a: number, b: number) => rnd(wrap(a, n), wrap(b, n), n);
    return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, cx = Math.floor(u * C), cy = Math.floor(v * C);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = wrap(cx + i, C), b = wrap(cy + j, C);
      const d = Math.hypot(cx + i + rnd(a, b, 1) - u * C, cy + j + rnd(a, b, 2) - v * C);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const o = (y * N + x) * 4;
    data[o] = Math.min(1, d2 - d1) * 255;
    data[o + 1] = (noise(u * 5, v * 5, 5) * 0.55 + noise(u * 11, v * 11, 11) * 0.29 + noise(u * 23, v * 23, 23) * 0.16) * 255;
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Everything static in a level: terrain, road, water, props, castle, portal, sky dressing. */
export class Environment {
  readonly group = new THREE.Group();
  readonly torches: THREE.Vector3[] = [];
  readonly portalPos = new THREE.Vector3();
  readonly gatePos = new THREE.Vector3();
  readonly castleTop = new THREE.Vector3();
  private flags: THREE.Mesh[] = [];
  /** Orchard windmills, and their turning sails. */
  private mills: THREE.Vector3[] = [];
  private sails: THREE.Mesh[] = [];
  /** Movement a realm's own scenery asks for. */
  readonly movers: ((time: number) => void)[] = [];
  /** Distant lightning, 0-1, and a one-off signal that its thunder is due. Storm realm only. */
  flash = 0;
  thunder = false;
  private flashT = 6;
  private skyBolt: THREE.Mesh | null = null;
  private flames!: THREE.InstancedMesh;
  private padRings!: THREE.InstancedMesh;
  private waterTime = { value: 0 };
  private moteTime = { value: 0 };
  private clouds = new THREE.Group();
  private portalDisc!: THREE.Mesh;
  private lights: THREE.PointLight[] = [];
  private rand: () => number;
  /** Ground height around the water line, for the foam along the shore. */
  private shoreTex: THREE.DataTexture | null = null;
  private saltTex: THREE.DataTexture | null = null;
  /** Contact shading: how much light each terrain vertex keeps (1 = all). */
  private groundAO!: Float32Array;
  private groundCol!: THREE.BufferAttribute;

  constructor(readonly map: LevelMap, readonly pal: Palette) {
    this.rand = rng(map.def.seed * 7 + 3);
    setStone(map.def.biome);
    this.buildTerrain();
    this.buildRoad();
    this.buildWater();
    this.buildBridges();
    this.buildPads();
    this.buildVegetation();
    this.buildFences();
    if (map.def.biome === 'orchard') this.buildMills();
    else if (map.def.biome !== 'coast') this.buildRuins();
    if (map.def.biome === 'storm') this.buildFalls();
    this.buildCastle();
    this.buildPortal();
    this.buildTorches();
    this.buildClouds();
    this.buildMotes();
  }

  // ---------------------------------------------------------------- terrain
  private buildTerrain() {
    const map = this.map, pal = this.pal;
    const SIZE = GROUND, SEG = GROUND_N - 1, N = GROUND_N;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const hs = new Float32Array(N * N), dps = new Float32Array(N * N);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = map.terrain(x, z);
      hs[i] = h;
      dps[i] = map.tDP;
      pos.setY(i, h);
    }
    map.setGrid(hs, N, SIZE);
    const cell = SIZE / SEG;
    const col = new Float32Array(pos.count * 3);
    const gA = new THREE.Color(pal.grassA), gB = new THREE.Color(pal.grassB), dirt = new THREE.Color(pal.dirt), rock = new THREE.Color(pal.rock);
    const sand = new THREE.Color(pal.sand), snow = new THREE.Color(pal.snow), road = new THREE.Color(pal.road);
    const nz = map.noise, isles = map.def.biome === 'coast';
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const i = iz * N + ix;
        const x = pos.getX(i), z = pos.getZ(i), h = hs[i];
        const hl = hs[iz * N + Math.max(0, ix - 1)], hr = hs[iz * N + Math.min(N - 1, ix + 1)];
        const hu = hs[Math.max(0, iz - 1) * N + ix], hd = hs[Math.min(N - 1, iz + 1) * N + ix];
        const slope = Math.max(Math.abs(hr - hl), Math.abs(hd - hu)) / (2 * cell);
        const n1 = nz.fbm(x * 0.05 + 3, z * 0.05 + 8, 3), n2 = nz.n2(x * 0.6, z * 0.6);
        _c.copy(gA).lerp(gB, smoothstep(0.3, 0.7, n1));
        // faint wind ripples across the sand
        _c.multiplyScalar(map.def.biome === 'desert' ? 0.92 + n2 * 0.12 + 0.045 * Math.sin(x * 0.9 + z * 0.55 + n1 * 9) : 0.92 + n2 * 0.16);
        _c.lerp(rock, map.def.biome === 'desert' ? smoothstep(0.75, 1.3, slope) : smoothstep(0.55, 1.1, slope));
        _c.lerp(rock, smoothstep(9, 18, h) * 0.8);
        // bands of darker and lighter slate across the cliffs
        if (map.def.biome === 'storm') _c.multiplyScalar(1 + smoothstep(0.4, 0.9, slope) * (0.2 * Math.sin(h * 2.3 + n1 * 7) - 0.12));
        _c.lerp(snow, smoothstep(pal.snowLine, pal.snowLine + 9, h + n1 * 6) * (1 - smoothstep(1.2, 2.2, slope) * 0.6));
        _c.lerp(sand, isles ? smoothstep(1.5, 0.95, h + (n2 - 0.5) * 0.3) : smoothstep(0.9, 0.1, h));
        if (h < -0.4) _c.multiplyScalar(0.7);
        const dP = dps[i];
        if (dP < 5.2) {
          _c2.copy(dirt).lerp(road, 1 - smoothstep(1.4, 3.0, dP));
          _c.lerp(_c2, 1 - smoothstep(2.6, 5.2, dP + (n2 - 0.5) * 1.6));
        }
        col[i * 3] = _c.r;
        col[i * 3 + 1] = _c.g;
        col[i * 3 + 2] = _c.b;
      }
    }
    // dirt aprons around pads and the castle
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let k = 0;
      for (const p of map.pads) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 4) k = Math.max(k, 1 - smoothstep(2.0, 4.0, d));
      }
      const dC = Math.hypot(x - map.castle.x, z - map.castle.z);
      k = Math.max(k, (1 - smoothstep(10, 15, dC)) * 0.9);
      if (k > 0) {
        col[i * 3] = lerp(col[i * 3], dirt.r, k * 0.8);
        col[i * 3 + 1] = lerp(col[i * 3 + 1], dirt.g, k * 0.8);
        col[i * 3 + 2] = lerp(col[i * 3 + 2], dirt.b, k * 0.8);
      }
    }
    this.groundCol = new THREE.BufferAttribute(col, 3);
    this.groundAO = new Float32Array(N * N).fill(1);
    for (const p of map.pads) this.shadeGround(p.x, p.z, 1.9, 3.9, 0.34);
    this.shadeGround(map.castle.x, map.castle.z, 9.5, 16, 0.3);
    const shore = new Uint8Array(N * N);
    for (let i = 0; i < shore.length; i++) shore[i] = clamp((hs[i] - WATER_Y + 4) / 6, 0, 1) * 255;
    this.shoreTex = new THREE.DataTexture(shore, N, N, THREE.RedFormat);
    this.shoreTex.unpackAlignment = 1;
    this.shoreTex.minFilter = this.shoreTex.magFilter = THREE.LinearFilter;
    this.shoreTex.needsUpdate = true;
    geo.setAttribute('color', this.groundCol);
    geo.computeVertexNormals();
    // the ground is smooth-shaded: flat facets read as a checkerboard on pale ground such as snow
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** Darkens the ground around something standing on it: by `k` out to `r0`, fading to nothing at `r1`. */
  shadeGround(x: number, z: number, r0: number, r1: number, k: number) {
    const N = GROUND_N, cell = GROUND / (N - 1), ao = this.groundAO, half = GROUND / 2;
    const i0 = Math.max(0, Math.ceil((x - r1 + half) / cell)), i1 = Math.min(N - 1, Math.floor((x + r1 + half) / cell));
    const j0 = Math.max(0, Math.ceil((z - r1 + half) / cell)), j1 = Math.min(N - 1, Math.floor((z + r1 + half) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const f = 1 - k * (1 - smoothstep(r0, r1, Math.hypot(i * cell - half - x, j * cell - half - z)));
        if (f < ao[j * N + i]) ao[j * N + i] = f;
      }
  }
  /** A drift of fallen petals on the grass under a tree. */
  private strewPetals(x: number, z: number, rad: number) {
    const N = GROUND_N, cell = GROUND / (N - 1), half = GROUND / 2, c = this.groundCol.array as Float32Array;
    _c.setHex(this.pal.leafB).multiplyScalar(1.08);
    for (let j = Math.ceil((z - rad + half) / cell); j <= (z + rad + half) / cell; j++)
      for (let i = Math.ceil((x - rad + half) / cell); i <= (x + rad + half) / cell; i++) {
        // patchy and nearly solid: an even half-mix of pink and green would only turn grey
        const gx = i * cell - half, gz = j * cell - half;
        const k = 0.85 * smoothstep(0.35, 0.6, 1.25 - Math.hypot(gx - x, gz - z) / rad - this.map.noise.n2(gx * 0.9, gz * 0.9) * 0.5), q = (j * N + i) * 3;
        if (i < 0 || j < 0 || i >= N || j >= N || k <= 0) continue;
        c[q] = lerp(c[q], _c.r, k); c[q + 1] = lerp(c[q + 1], _c.g, k); c[q + 2] = lerp(c[q + 2], _c.b, k);
      }
  }
  /** Bakes the contact shading into the terrain colours once everything is placed. */
  private bakeGround() {
    const c = this.groundCol.array as Float32Array, ao = this.groundAO;
    for (let i = 0; i < ao.length; i++) {
      c[i * 3] *= ao[i];
      c[i * 3 + 1] *= ao[i];
      c[i * 3 + 2] *= ao[i];
    }
    this.groundAO = new Float32Array(0);
  }

  private buildRoad() {
    const map = this.map, pal = this.pal;
    const ACROSS = 6;
    const verts: number[] = [], cols: number[] = [], idx: number[] = [];
    const road = new THREE.Color(pal.road), dirt = new THREE.Color(pal.dirt);
    const tmp = new THREE.Vector3();
    const W = ACROSS + 1;
    // one ribbon per road: the main road whole, then each fork's own stretch (a hair higher, so it
    // lies over the main road cleanly where the two meet)
    map.routes.forEach((R, r) => {
     const base = verts.length / 3 / W;
     // a fork's ribbon runs on a little past each junction, to where it lies exactly on the main
     // road, so it has no visible square end
     const j0 = r ? Math.max(0, R.i0 - 24) : R.i0, j1 = r ? Math.min(R.n - 1, R.i1 + 24) : R.i1;
     const M = map.routes[0];
     for (let i = j0; i <= j1; i++) {
      const d = i * map.step;
      for (let a = 0; a <= ACROSS; a++) {
        const k = a / ACROSS;
        const lat = (k * 2 - 1) * ROAD_HALF;
        map.pathPos(d, lat, tmp, r);
        const edge = Math.abs(k * 2 - 1);
        const n = map.noise.n2(tmp.x * 0.9, tmp.z * 0.9);
                // where a fork lies on the main road it takes the plain road colour, so its dirt edges and
        // ruts do not draw lines across the junction
        let on = 0;
        if (r) {
          let best = 1e9;
          for (let q = 0; q < M.n; q += 2) { const dx = M.px[q] - tmp.x, dz = M.pz[q] - tmp.z, dd = dx * dx + dz * dz; if (dd < best) best = dd; }
          on = 1 - smoothstep(ROAD_HALF * 0.6, ROAD_HALF * 1.05, Math.sqrt(best));
        }
        _c.copy(road).lerp(dirt, smoothstep(0.45, 1.0, edge) * 0.85 * (1 - on));
        // wheel ruts
        verts.push(tmp.x, tmp.y + 0.1 - edge * edge * 0.05 * (1 - on) + r * 0.015, tmp.z);
        const rut = !on && Math.abs(Math.abs(k * 2 - 1) - 0.42) < 0.09 ? 0.9 : 1;
        _c.multiplyScalar((0.88 + n * 0.24) * rut);
        cols.push(_c.r, _c.g, _c.b);
      }
     }
     for (let i = 0; i < j1 - j0; i++)
      for (let a = 0; a < ACROSS; a++) {
        const p = (base + i) * W + a;
        idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // scattered edge stones
    const stone = new Model().add(new THREE.DodecahedronGeometry(1, 0), STONE_L, { s: [1, 0.45, 0.8] }).build();
    // main road first, in the same order as ever; forks get their share after it
    const mainCount = Math.floor(map.length / 1.4), count = Math.floor(map.roadLength / 1.4);
    const inst = new THREE.InstancedMesh(stone, MAT, count);
    const r = this.rand;
    const forks = map.routes.slice(1);
    for (let i = 0; i < count; i++) {
      const fk = i < mainCount ? null : forks[(i - mainCount) % forks.length];
      const d = fk ? (fk.i0 + r() * (fk.i1 - fk.i0)) * map.step : r() * map.length, side = r() < 0.5 ? -1 : 1;
      map.pathPos(d, side * (ROAD_HALF + 0.1 + r() * 0.7), tmp, fk ? map.routes.indexOf(fk) : 0);
      const s = 0.12 + r() * 0.22;
      _e.set(r() * 0.4, r() * 6.3, r() * 0.4);
      _m.compose(_p.set(tmp.x, tmp.y + 0.08, tmp.z), _q.setFromEuler(_e), _s.set(s, s, s));
      inst.setMatrixAt(i, _m);
      inst.setColorAt(i, _c.setScalar(0.7 + r() * 0.4));
    }
    inst.receiveShadow = true;
    this.group.add(inst);
  }

  private buildWater() {
    const pal = this.pal;
    const geo = new THREE.PlaneGeometry(320, 320, 80, 80);
    const astral = this.map.def.biome === 'void';
    const lava = pal.waterGlow !== 0 && pal.waterOpacity >= 1 && !astral;
    const clouds = this.map.def.biome === 'sky' || astral;
    const mat = new THREE.MeshStandardMaterial({
      color: pal.water, emissive: pal.waterGlow, emissiveIntensity: lava ? 2.2 : 0.35, flatShading: true,
      roughness: lava || clouds ? 0.95 : 0.18, metalness: lava || clouds ? 0 : 0.25, transparent: pal.waterOpacity < 1, opacity: pal.waterOpacity,
    });
    if (clouds) {
      mat.emissive.setHex(astral ? 0x7a4aff : 0xc8d4f0);
      mat.emissiveIntensity = astral ? 1.0 : 0.22;
    }
    const time = this.waterTime, shore = this.shoreTex, salt = this.map.def.biome === 'salt', sea = salt || this.map.def.biome === 'coast', isles = sea && !salt, foam = sea ? 0.85 : 0.6;
    if (salt) this.saltTex = saltTexture();
    const crust = this.saltTex;
    // the shader text below depends on these, which the function's own source does not show
    mat.customProgramCacheKey = () => `water-${lava}-${clouds}-${astral}-${foam}-${salt}-${isles}`;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.z += sin(position.x*0.45+uTime*1.4)*0.11 + cos(position.y*0.38+uTime*1.1)*0.11 + sin((position.x+position.y)*0.9+uTime*2.0)*0.04;`,
      );
      if (!lava && !clouds) {
        // foam along the shore: a soft edge with ripples rolling in, from the terrain height under each pixel
        sh.uniforms.uShore = { value: shore };
        sh.vertexShader = 'varying vec2 vShore;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vShore = (modelMatrix * vec4(position, 1.0)).xz;');
        if (salt) sh.uniforms.uSalt = { value: crust };
        sh.fragmentShader = 'uniform float uTime;\nuniform sampler2D uShore;\nuniform sampler2D uSalt;\nvarying vec2 vShore;\n' + sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float gh = texture2D(uShore, (vShore / ${GROUND.toFixed(1)} + 0.5) * ${((GROUND_N - 1) / GROUND_N).toFixed(6)} + ${(0.5 / GROUND_N).toFixed(6)}).r * 6.0 - 4.0;
           float near = smoothstep(-1.5, -0.1, gh) * step(max(abs(vShore.x), abs(vShore.y)), ${(GROUND / 2 - 1).toFixed(1)});
${isles ? `
           // lagoon: pale turquoise over the sandbanks, through aqua to deep blue, with reefs and nets of light in the shallows
           float inMap = step(max(abs(vShore.x), abs(vShore.y)), 153.0);
           float deep = mix(-3.0, gh, inMap);
           vec2 q = vShore * 0.11;
           float n = sin(q.x + 1.7 * sin(q.y * 0.8)) * sin(q.y * 1.2 + 1.7 * sin(q.x * 0.7 + 2.0));
           float n2 = sin(vShore.x * 0.61 + 1.3 * sin(vShore.y * 0.47)) * sin(vShore.y * 0.67 + 1.3 * sin(vShore.x * 0.53));
           float d = deep + n * 0.45;
           vec3 aqua = diffuseColor.rgb;
           diffuseColor.rgb = mix(vec3(0.006, 0.21, 0.42) * (1.0 + 0.14 * n), aqua, smoothstep(-3.0, -1.7, d));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.78, 0.72), smoothstep(-1.9, -0.5, d));
           float reef = smoothstep(0.22, 0.5, n2 + n * 0.35) * smoothstep(-2.7, -2.0, deep) * smoothstep(-0.7, -1.3, deep);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.24, 0.27), reef * 0.6);
           vec2 c = vShore * 1.1 + vec2(sin(vShore.y * 0.9 + uTime * 0.7), cos(vShore.x * 0.8 - uTime * 0.6)) * 0.8;
           float net = pow(1.0 - abs(sin(c.x) * sin(c.y)), 7.0);
           diffuseColor.rgb += 0.13 * net * smoothstep(-2.4, -0.8, deep) * inMap;` : ''}
${salt ? `
           // salt lake: deep teal, rose shallows, and sheets of white crust cracked into plates
           float big = texture2D(uSalt, vShore * 0.0052 + 0.13).g, mid = texture2D(uSalt, vShore * 0.019 + uTime * 0.0006).g;
           float shoal = big * 0.72 + mid * 0.28 + smoothstep(-3.0, -0.6, gh) * 0.3 * step(max(abs(vShore.x), abs(vShore.y)), 154.0);
           diffuseColor.rgb = mix(diffuseColor.rgb * 0.62, diffuseColor.rgb * 1.15, smoothstep(0.3, 0.5, shoal));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.47, 0.5), 0.62 * smoothstep(0.52, 0.62, shoal));
           float plate = texture2D(uSalt, vShore * 0.031).r;
           float sheet = smoothstep(0.6, 0.68, shoal);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.86, 0.84), sheet * mix(0.95, 0.5, smoothstep(0.05, 0.22, plate)));
           diffuseColor.rgb += 0.05 * smoothstep(0.62, 0.7, mid) * (1.0 - sheet);` : ''}
           float roll = sin(gh * 6.5 - uTime * 1.3 + sin(vShore.x * 0.31 + vShore.y * 0.23) * 1.5 + sin(vShore.x * 1.1 - vShore.y * 0.9) * 0.5);
           float foam = near * near * (0.3 + 0.7 * smoothstep(0.1, 0.9, roll)) * ${foam.toFixed(2)};
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.96, 1.0), foam);
           diffuseColor.a = max(diffuseColor.a, foam);`,
        );
        return;
      }
      // Surface pattern computed in the shader (no texture): dark crust with glowing cracks on lava,
      // soft billows on the cloud sea. One plane, a few sines per pixel.
      sh.vertexShader = 'varying vec2 vSurf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurf = position.xy;');
      sh.fragmentShader = 'uniform float uTime;\nvarying vec2 vSurf;\n' + sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        lava
          ? `#include <emissivemap_fragment>
             vec2 lp = vSurf * 0.42;
             float ln = sin(lp.x + sin(lp.y * 0.8 + uTime * 0.12) * 1.8) * sin(lp.y * 1.1 + sin(lp.x * 0.7 - uTime * 0.1) * 1.8);
             ln += 0.35 * sin(lp.x * 2.3 - uTime * 0.2) * sin(lp.y * 2.1 + uTime * 0.17);
             float crust = smoothstep(0.12, 0.62, abs(ln));
             diffuseColor.rgb *= mix(1.0, 0.16, crust);
             totalEmissiveRadiance *= mix(1.7, 0.1, crust);`
          : astral
          ? `#include <emissivemap_fragment>
             // nebula sea: slow swirls of violet and teal with pin-point stars
             vec2 np = vSurf * 0.24;
             float nn = sin(np.x + sin(np.y * 0.7 + uTime * 0.03) * 2.2) * sin(np.y * 0.9 + sin(np.x * 0.6 - uTime * 0.025) * 2.2);
             nn += 0.5 * sin(np.x * 2.1 + uTime * 0.04) * sin(np.y * 2.4 - uTime * 0.03);
             float neb = smoothstep(0.15, 1.25, nn);
             vec2 sg = floor(vSurf * 1.6), sf = fract(vSurf * 1.6) - 0.5;
             float sh = fract(sin(dot(sg, vec2(127.1, 311.7))) * 43758.5453);
             float star = step(0.9, sh) * smoothstep(0.16, 0.0, length(sf)) * (0.6 + 0.4 * sin(uTime * 1.5 + sh * 40.0));
             totalEmissiveRadiance = mix(vec3(0.03, 0.02, 0.1), mix(vec3(0.42, 0.16, 0.95), vec3(0.1, 0.75, 0.9), smoothstep(0.5, 1.0, neb)), neb) * 0.5 + vec3(2.6) * star;
             diffuseColor.rgb *= 0.25;`
          : `#include <emissivemap_fragment>
             vec2 cp = vSurf * 0.5;
             float cn = sin(cp.x * 0.6 + sin(cp.y * 0.5 + uTime * 0.05) * 1.6) * sin(cp.y * 0.7 + sin(cp.x * 0.45 - uTime * 0.04) * 1.6);
             cn += 0.4 * sin(cp.x * 1.7 + uTime * 0.08) * sin(cp.y * 1.9);
             float puff = smoothstep(-0.7, 0.9, cn);
             diffuseColor.rgb *= mix(vec3(0.62, 0.7, 0.9), vec3(1.0), puff);
             totalEmissiveRadiance *= mix(0.5, 1.0, puff);`,
      );
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = WATER_Y;
    if (clouds) mesh.scale.setScalar(5);
    if (sea) mesh.scale.set(3, 3, 1);
    mesh.receiveShadow = !lava;
    this.group.add(mesh);
  }

  private buildBridges() {
    const map = this.map;
    if (!map.bridges.length) return;
    const m = new Model();
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const span of map.bridges) {
      const rt = span.r, i0 = Math.max(0, span.i0 - 5), i1 = Math.min(map.routes[rt].n - 1, span.i1 + 5);
      let k = 0;
      if (map.def.biome === 'storm' || map.def.biome === 'ark') {
        // rope bridge: loose planks on two cables, hung between timber posts
        for (let i = i0; i < i1; i += 2, k++) {
          const yaw = map.pathPos(i * map.step, 0, a, rt);
          map.pathPos(Math.min(i + 2, i1) * map.step, 0, b, rt);
          const tx = Math.sin(yaw), tz = Math.cos(yaw), len = a.distanceTo(b) + 0.08, tilt = -Math.atan2(b.y - a.y, len);
          m.box(4.8, 0.2, 0.97, k % 3 ? WOOD : WOOD_D, { p: [a.x, a.y + 0.13, a.z], r: [0, yaw + ((k * 7) % 5 - 2) * 0.02, 0], shade: 0.1 });
          const f = (i - i0) / (i1 - i0), lift = 0.95 + 1.0 * Math.pow(Math.abs(f * 2 - 1), 2.2);
          for (const side of [-1, 1]) {
            const ox = tz * side * 2.4, oz = -tx * side * 2.4, cx = (a.x + b.x) / 2 + ox, cy = (a.y + b.y) / 2, cz = (a.z + b.z) / 2 + oz;
            m.box(0.13, 0.13, len + 0.12, 0xb59a6a, { p: [cx, cy + lift, cz], r: [tilt, yaw, 0], shade: 0 }).box(0.16, 0.16, len, 0x7a6644, { p: [cx, cy - 0.12, cz], r: [tilt, yaw, 0], shade: 0 });
            m.box(0.07, lift, 0.07, 0xb59a6a, { p: [a.x + ox, a.y + lift / 2, a.z + oz], shade: 0 });
          }
        }
        for (const i of [i0, i1]) {
          const yaw = map.pathPos(i * map.step, 0, a, rt), tx = Math.sin(yaw), tz = Math.cos(yaw);
          for (const side of [-1, 1]) {
            const x = a.x + tz * side * 2.6, z = a.z - tx * side * 2.6;
            m.cyl(0.24, 0.32, 3.6, 6, WOOD_D, { p: [x, a.y + 0.7, z] }).cyl(0.36, 0.36, 0.2, 6, 0xb59a6a, { p: [x, a.y + 1.9, z], shade: 0 });
            this.torches.push(new THREE.Vector3(x, a.y + 2.75, z));
          }
        }
        continue;
      }
      for (let i = i0; i < i1; i += 2, k++) {
        const yaw = map.pathPos(i * map.step, 0, a, rt);
        map.pathPos(Math.min(i + 2, i1) * map.step, 0, b, rt);
        const len = a.distanceTo(b) + 0.06;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, cz = (a.z + b.z) / 2;
        const tx = Math.sin(yaw), tz = Math.cos(yaw);
        m.box(5.3, 0.55, len, k % 2 ? STONE : STONE_D, { p: [cx, cy - 0.24, cz], r: [0, yaw, 0], shade: 0.1 });
        for (const side of [-1, 1]) {
          const ox = tz * side * 2.55, oz = -tx * side * 2.55;
          m.box(0.42, 0.75, len, STONE_L, { p: [cx + ox, cy + 0.42, cz + oz], r: [0, yaw, 0], shade: 0.15 });
          if (k % 3 === 0) m.box(0.6, 1.15, 0.6, STONE, { p: [cx + ox, cy + 0.6, cz + oz], r: [0, yaw, 0] });
        }
      }
      // piers and end pylons
      const n = span.i1 - span.i0;
      for (const f of [0.22, 0.5, 0.78]) {
        const i = Math.round(span.i0 + n * f);
        const yaw = map.pathPos(i * map.step, 0, a, rt);
        const top = a.y - 0.5, bot = -2.8;
        m.box(5.6, top - bot, 1.3, STONE_D, { p: [a.x, (top + bot) / 2, a.z], r: [0, yaw, 0], shade: 0.35 });
      }
      for (const i of [i0, i1]) {
        const yaw = map.pathPos(i * map.step, 0, a, rt);
        const tx = Math.sin(yaw), tz = Math.cos(yaw);
        for (const side of [-1, 1]) {
          const x = a.x + tz * side * 2.75, z = a.z - tx * side * 2.75;
          m.box(0.9, 1.9, 0.9, STONE, { p: [x, a.y + 0.75, z], r: [0, yaw, 0] });
          m.cone(0.7, 0.6, 4, STONE_D, { p: [x, a.y + 2.0, z], r: [0, yaw + Math.PI / 4, 0] });
          this.torches.push(new THREE.Vector3(x, a.y + 2.55, z));
        }
      }
    }
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildPads() {
    const pads = this.map.pads;
    const geo = new Model()
      .cyl(2.0, 2.25, 0.36, 12, this.map.def.biome === 'salt' ? this.pal.roof : STONE_D, { p: [0, 0.1, 0], shade: 0.1 }) // turquoise, or it would vanish on white salt
      .cyl(1.72, 1.72, 0.08, 12, STONE_L, { p: [0, 0.31, 0], shade: 0 })
      .cyl(1.2, 1.2, 0.04, 8, STONE, { p: [0, 0.36, 0], shade: 0 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      geo.box(0.34, 0.2, 0.34, STONE, { p: [Math.cos(a) * 1.9, 0.34, Math.sin(a) * 1.9], r: [0, -a, 0] });
    }
    const inst = new THREE.InstancedMesh(geo.build(), MAT, pads.length);
    pads.forEach((p, i) => {
      _m.compose(_p.set(p.x, p.y, p.z), _q.identity(), _s.set(1, 1, 1));
      inst.setMatrixAt(i, _m);
    });
    inst.castShadow = inst.receiveShadow = true;
    this.group.add(inst);

    const ring = new THREE.RingGeometry(1.75, 2.25, 28);
    ring.rotateX(-Math.PI / 2);
    this.padRings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }), pads.length);
    this.padRings.visible = false;
    this.padRings.frustumCulled = false;
    this.group.add(this.padRings);
    this.refreshPadRings();
  }

  /** Free pads get a pulsing ring while the player is placing a tower. */
  refreshPadRings() {
    this.map.pads.forEach((p, i) => {
      const s = p.tower ? 0 : 1;
      _m.compose(_p.set(p.x, p.y + 0.5, p.z), _q.identity(), _s.set(s, s, s));
      this.padRings.setMatrixAt(i, _m);
    });
    this.padRings.instanceMatrix.needsUpdate = true;
  }
  showPadRings(v: boolean) {
    this.padRings.visible = v;
  }

  // ------------------------------------------------------------- vegetation
  private buildVegetation() {
    const map = this.map, pal = this.pal, r = this.rand;
    // palm: curved trunk with drooping fronds
    const palm = new Model()
      .cyl(0.2, 0.26, 1.2, 6, pal.trunk, { p: [0, 0.6, 0] })
      .cyl(0.18, 0.2, 1.2, 6, pal.trunk, { p: [0.1, 1.65, 0], r: [0, 0, -0.12], glow: 1.08 })
      .cyl(0.16, 0.18, 1.2, 6, pal.trunk, { p: [0.3, 2.7, 0], r: [0, 0, -0.22] })
      .cyl(0.14, 0.16, 1.1, 6, pal.trunk, { p: [0.58, 3.7, 0], r: [0, 0, -0.3], glow: 1.08 })
      .ball(0.16, 0x5a3a22, { p: [0.6, 4.05, 0.2] }, 0)
      .ball(0.16, 0x5a3a22, { p: [0.9, 4.05, -0.1] }, 0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2, cx = 0.75, cy = 4.3, L = k % 2 ? 2.5 : 2.1;
      palm.poly(
        [[cx, cy, 0], [cx + Math.cos(a - 0.3) * L * 0.5, cy + 0.42, Math.sin(a - 0.3) * L * 0.5], [cx + Math.cos(a) * L, cy - 0.75, Math.sin(a) * L], [cx + Math.cos(a + 0.3) * L * 0.5, cy + 0.42, Math.sin(a + 0.3) * L * 0.5]],
        pal.pine, { shade: 0.35, glow: k % 2 ? 1.15 : 0.95 },
      );
    }
    // saguaro cactus
    const cactus = new Model()
      .cyl(0.32, 0.38, 2.6, 7, pal.leafA, { p: [0, 1.3, 0] })
      .ball(0.32, pal.leafB, { p: [0, 2.6, 0] }, 0)
      .cyl(0.2, 0.2, 0.7, 6, pal.leafA, { p: [0.55, 1.25, 0], r: [0, 0, Math.PI / 2] })
      .cyl(0.2, 0.22, 1.1, 6, pal.leafB, { p: [0.86, 1.75, 0] })
      .ball(0.2, pal.leafB, { p: [0.86, 2.3, 0] }, 0)
      .cyl(0.18, 0.18, 0.6, 6, pal.leafA, { p: [-0.5, 1.75, 0], r: [0, 0, Math.PI / 2] })
      .cyl(0.18, 0.2, 0.75, 6, pal.leafB, { p: [-0.76, 2.1, 0] })
      .ball(0.18, pal.leafB, { p: [-0.76, 2.48, 0] }, 0)
      .ball(0.09, 0xff8ab0, { p: [0.05, 2.92, 0.05], shade: 0 }, 0);
    // snow-capped fir
    const fir = new Model()
      .cyl(0.16, 0.28, 1.3, 5, pal.trunk, { p: [0, 0.65, 0] })
      .cone(1.55, 2.1, 7, pal.pine, { p: [0, 2.0, 0] })
      .cone(1.2, 1.9, 7, pal.pine, { p: [0, 3.1, 0], glow: 1.12 })
      .cone(0.8, 1.6, 7, 0xf4f8fb, { p: [0, 4.15, 0], glow: 1.22 })
      .cone(1.25, 0.7, 7, 0xf4f8fb, { p: [0, 3.55, 0], shade: 0 })
      .cone(1.6, 0.7, 7, 0xeaf1f6, { p: [0, 2.5, 0], shade: 0 });
    // bare, wind-bent fir for the high slopes
    const snag = new Model()
      .cyl(0.14, 0.24, 1.1, 5, pal.trunk, { p: [0, 0.55, 0] })
      .cone(1.1, 1.8, 6, pal.leafA, { p: [0, 1.7, 0] })
      .cone(0.75, 1.5, 6, pal.leafB, { p: [0.08, 2.7, 0], glow: 1.1 });
    // broad jungle canopy tree with buttress roots and hanging growth
    const canopy = new Model()
      .cyl(0.26, 0.5, 3.0, 6, pal.trunk, { p: [0, 1.5, 0] })
      .cone(0.75, 0.9, 5, pal.trunk, { p: [0, 0.4, 0] })
      .ball(1.9, pal.leafA, { p: [0, 4.2, 0], s: [1.15, 0.62, 1.15] }, 0)
      .ball(1.35, pal.leafB, { p: [1.25, 3.6, 0.4], s: [1, 0.6, 1] }, 0)
      .ball(1.25, pal.leafA, { p: [-1.1, 3.7, -0.6], s: [1, 0.6, 1], glow: 0.9 }, 0)
      .ball(1.1, pal.leafB, { p: [0.2, 5.0, 0.1], s: [1, 0.6, 1], glow: 1.12 }, 0)
      .cyl(0.04, 0.04, 1.3, 3, pal.bush, { p: [1.3, 2.7, 0.5] })
      .cyl(0.04, 0.04, 1.0, 3, pal.bush, { p: [-1.0, 2.9, -0.7] });
    // leafless, scorched or long-dead tree
    const dead = new Model()
      .cyl(0.16, 0.32, 2.6, 5, pal.trunk, { p: [0, 1.3, 0] })
      .cyl(0.08, 0.14, 1.5, 4, pal.trunk, { p: [0.5, 2.7, 0], r: [0, 0, -0.75], glow: 1.15 })
      .cyl(0.07, 0.12, 1.3, 4, pal.trunk, { p: [-0.42, 2.5, 0.2], r: [0.2, 0, 0.8] })
      .cyl(0.06, 0.1, 1.1, 4, pal.trunk, { p: [0.05, 3.2, -0.3], r: [-0.5, 0, 0.1], glow: 1.15 })
      .cyl(0.04, 0.07, 0.8, 3, pal.trunk, { p: [0.95, 3.3, 0], r: [0, 0, -0.2] });
    // weeping tree with a drooping crown
    const willow = new Model()
      .cyl(0.2, 0.36, 2.4, 5, pal.trunk, { p: [0, 1.2, 0] })
      .ball(1.5, pal.leafA, { p: [0, 3.0, 0], s: [1.1, 0.55, 1.1] }, 0)
      .cone(1.55, 2.0, 7, pal.leafB, { p: [0, 2.0, 0], r: [Math.PI, 0, 0], glow: 0.9 });
    // glowing crystal cluster for the astral void
    const crystal = new Model()
      .cone(0.42, 2.6, 5, pal.leafA, { p: [0, 1.3, 0], glow: 1.25 })
      .cone(0.3, 1.7, 5, pal.leafB, { p: [0.5, 0.8, 0.15], r: [0.1, 0, -0.45], glow: 1.2 })
      .cone(0.26, 1.4, 5, pal.pine, { p: [-0.42, 0.65, -0.2], r: [-0.15, 0, 0.5], glow: 1.3 })
      .cone(0.2, 1.0, 5, pal.leafA, { p: [0.1, 0.5, 0.5], r: [0.55, 0, 0.1] });
    // giant glowing mushroom for the caverns
    const shroom = new Model()
      .cyl(0.22, 0.36, 2.2, 6, pal.trunk, { p: [0, 1.1, 0] })
      .ball(1.35, pal.leafA, { p: [0, 2.3, 0], s: [1, 0.48, 1], glow: 1.12 }, 1)
      .cyl(0.12, 0.2, 1.0, 5, pal.trunk, { p: [0.95, 0.5, 0.3] })
      .ball(0.62, pal.leafB, { p: [0.95, 1.05, 0.3], s: [1, 0.5, 1], glow: 1.3 }, 0);
    // autumn trees: a round maple and a slim golden birch
    const maple = new Model()
      .cyl(0.2, 0.36, 2.2, 5, pal.trunk, { p: [0, 1.1, 0] })
      .ball(1.55, pal.leafA, { p: [0, 3.2, 0], s: [1.05, 0.85, 1.05] }, 0)
      .ball(1.1, pal.leafB, { p: [0.75, 2.75, 0.5], glow: 1.05 }, 0)
      .ball(1.05, pal.leafA, { p: [-0.7, 2.8, -0.45], glow: 0.88 }, 0)
      .ball(0.85, pal.leafB, { p: [0.1, 4.25, -0.05], glow: 1.12 }, 0);
    const birch = new Model()
      .cyl(0.11, 0.18, 3.0, 5, 0xe8e2d4, { p: [0, 1.5, 0] })
      .box(0.3, 0.07, 0.3, 0x3a322c, { p: [0, 1.0, 0], shade: 0 })
      .ball(0.95, pal.pine, { p: [0, 3.0, 0], s: [1, 1.3, 1] }, 0)
      .ball(0.68, pal.pine, { p: [0.15, 4.3, 0.05], s: [1, 1.35, 1], glow: 1.12 }, 0);
    // salt lake: banded pillars of salt, and pink tamarisk
    const pillar = new Model()
      .cyl(0.55, 0.85, 1.0, 6, pal.pine, { p: [0, 0.45, 0] })
      .cyl(0.62, 0.5, 0.3, 6, pal.leafB, { p: [0, 1.1, 0], glow: 1.05 })
      .cyl(0.34, 0.6, 1.1, 6, pal.pine, { p: [0.05, 1.8, 0], r: [0, 0.4, -0.06] })
      .cone(0.4, 1.0, 5, 0xffffff, { p: [0.12, 2.8, 0], r: [0, 0, -0.08] })
      .cone(0.36, 1.1, 5, pal.pine, { p: [0.85, 0.5, 0.3], r: [0, 0, -0.2] });
    const tamarisk = new Model()
      .cyl(0.09, 0.16, 1.3, 4, pal.trunk, { p: [0, 0.6, 0], r: [0, 0, 0.15] })
      .ball(0.85, pal.leafA, { p: [-0.1, 1.7, 0], s: [1.2, 0.75, 1.1] }, 0)
      .ball(0.6, pal.leafB, { p: [0.55, 1.95, 0.2], s: [1.1, 0.8, 1] }, 0);
    // orchards: a low, spreading fruit tree in flower, and a tall poplar for the lanes between
    const blossom = new Model()
      .cyl(0.17, 0.3, 1.3, 5, pal.trunk, { p: [0, 0.65, 0] })
      .cyl(0.09, 0.14, 1.1, 4, pal.trunk, { p: [0.4, 1.6, 0.1], r: [0.1, 0, -0.7] })
      .cyl(0.09, 0.14, 1.1, 4, pal.trunk, { p: [-0.4, 1.6, -0.1], r: [-0.1, 0, 0.7] })
      .ball(1.2, pal.leafA, { p: [0, 2.75, 0], s: [1.1, 0.78, 1.1] }, 0)
      .ball(0.95, pal.leafB, { p: [0.95, 2.3, 0.4], s: [1.05, 0.8, 1.05], glow: 1.05 }, 0)
      .ball(0.95, pal.leafA, { p: [-0.9, 2.35, -0.4], s: [1.05, 0.8, 1.05], glow: 0.94 }, 0)
      .ball(0.75, pal.leafB, { p: [-0.25, 2.3, 0.95], s: [1.05, 0.8, 1] }, 0);
    const poplar = new Model()
      .cyl(0.12, 0.2, 1.2, 5, pal.trunk, { p: [0, 0.6, 0] })
      .ball(0.8, pal.pine, { p: [0, 2.5, 0], s: [1, 2.1, 1] }, 0)
      .ball(0.6, pal.pine, { p: [0.05, 4.3, 0], s: [1, 2.0, 1], glow: 1.12 }, 0);
    // storm peaks: a narrow, dark spruce
    const spruce = new Model()
      .cyl(0.14, 0.24, 1.2, 5, pal.trunk, { p: [0, 0.6, 0] })
      .cone(1.25, 2.2, 6, pal.pine, { p: [0, 1.9, 0] }).cone(0.95, 2.0, 6, pal.pine, { p: [0, 3.1, 0], glow: 1.12 }).cone(0.6, 1.7, 6, pal.pine, { p: [0, 4.3, 0], glow: 1.25 });
    // mountain cedar in flat green tiers, and a silvery olive
    const cedar = new Model().cyl(0.16, 0.34, 3.6, 5, pal.trunk, { p: [0, 1.8, 0] });
    for (let k = 0; k < 4; k++) cedar.cone(2.0 - k * 0.42, 0.75, 7, pal.pine, { p: [k % 2 ? 0.22 : -0.18, 1.9 + k * 0.85, k % 2 ? -0.12 : 0.15], r: [0, k, 0], glow: 0.95 + k * 0.1, shade: 0.4 });
    const olive = new Model()
      .cyl(0.16, 0.34, 1.3, 5, pal.trunk, { p: [0, 0.6, 0], r: [0, 0, 0.16] }).cyl(0.09, 0.15, 0.9, 4, pal.trunk, { p: [0.25, 1.5, 0], r: [0, 0, -0.6] })
      .ball(1.0, pal.leafA, { p: [-0.25, 2.2, 0], s: [1.1, 0.75, 1] }, 0).ball(0.8, pal.leafB, { p: [0.7, 2.1, 0.25], s: [1.05, 0.75, 1], glow: 1.05 }, 0).ball(0.6, pal.leafB, { p: [0.1, 2.75, -0.2], s: [1, 0.7, 1], glow: 1.1 }, 0);
    const biome = map.def.biome;
    const pine = { desert: palm, jungle: canopy, mountain: fir, canyon: cactus, graveyard: dead, sky: canopy, volcano: dead, void: crystal, cave: shroom, coast: palm, forest: maple, salt: pillar, orchard: blossom, storm: spruce, ark: cedar }[biome];
    const leaf = { desert: cactus, jungle: palm, mountain: snag, canyon: cactus, graveyard: willow, sky: fir, volcano: dead, void: crystal, cave: crystal, coast: palm, forest: birch, salt: tamarisk, orchard: poplar, storm: snag, ark: olive }[biome];
    const bush = new Model()
      .ball(0.6, pal.bush, { p: [0, 0.35, 0], s: [1, 0.8, 1] }, 0)
      .ball(0.42, pal.bush, { p: [0.45, 0.28, 0.2], glow: 1.15 }, 0)
      .ball(0.38, pal.bush, { p: [-0.4, 0.25, -0.25], glow: 0.9 }, 0);
    const rock = map.def.biome === 'graveyard'
      // tombstone with a leaning cross beside it
      ? new Model()
        .box(0.75, 1.0, 0.2, 0x8a8e9c, { p: [0, 0.5, 0], r: [0.06, 0, 0.04] })
        .cyl(0.375, 0.375, 0.2, 8, 0x8a8e9c, { p: [0, 1.0, 0], r: [Math.PI / 2, 0, 0], glow: 1.1 })
        .box(0.95, 0.14, 0.4, 0x6a6e7c, { p: [0, 0.07, 0] })
        .box(0.14, 1.2, 0.14, 0x777b88, { p: [1.1, 0.6, 0.2], r: [0, 0, -0.12] })
        .box(0.6, 0.14, 0.14, 0x777b88, { p: [1.13, 0.85, 0.2], r: [0, 0, -0.12] })
      : new Model()
        .add(new THREE.DodecahedronGeometry(1, 0), pal.rock, { s: [1, 0.72, 0.85], p: [0, 0.3, 0] })
        .add(new THREE.DodecahedronGeometry(0.55, 0), pal.rock, { s: [1, 0.8, 1], p: [0.8, 0.15, 0.4], r: [0.4, 1, 0], glow: 1.15 });

    const pines: Item[] = [], leaves: Item[] = [], bushes: Item[] = [], rocks: Item[] = [];
    const padDist = (x: number, z: number) => {
      let d = 1e9;
      for (const p of map.pads) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      return d;
    };
    const free = (x: number, z: number, road: number, pad: number) => {
      const h = map.terrain(x, z);
      if (map.tDP < road || map.tDR < 7.2 || h < 0.7) return -99;
      if (Math.hypot(x - map.castle.x, z - map.castle.z) < 21) return -99;
      if (Math.hypot(x - map.spawn.x, z - map.spawn.z) < 9) return -99;
      if (padDist(x, z) < pad) return -99;
      if (this.mills.some((m) => Math.hypot(m.x - x, m.z - z) < 6.5)) return -99;
      return h;
    };
    if (biome === 'orchard') this.siteMills();
    const taken = new Set<number>();
    for (let i = 0; i < 3400; i++) {
      let x = (r() * 2 - 1) * 142, z = (r() * 2 - 1) * 142;
      const tended = biome === 'orchard' && Math.hypot(x, z) < 84;
      if (tended) {
        // planted by hand: trees stand in straight rows, set at a slant to the map
        const u = Math.round((x * ROW_C + z * ROW_S) / 5.6), v = Math.round((z * ROW_C - x * ROW_S) / 5.6), key = u * 1000 + v;
        if (taken.has(key)) continue;
        taken.add(key);
        x = (u * ROW_C - v * ROW_S) * 5.6 + (r() - 0.5) * 0.7;
        z = (u * ROW_S + v * ROW_C) * 5.6 + (r() - 0.5) * 0.7;
      }
      const dens = map.noise.fbm(x * 0.03 + 50, z * 0.03 + 20, 3);
      const edge = smoothstep(66, 90, Math.hypot(x, z));
      const h = free(x, z, 6.8, 5.2);
      if (h < -50 || h > 27) continue;
      const forest = smoothstep(0.4, 0.62, dens) * 0.85 + 0.05 + edge * 0.5;
      const item = { x, y: h - 0.12, z, s: 0.8 + r() * 0.75, rot: r() * 6.28, tint: 0.82 + r() * 0.36 };
      if (biome === 'desert') {
        // sparse scrub, with palms crowding the oasis banks
        const oasis = map.tDR < 19;
        if (r() > forest * 0.3 + (oasis ? 0.55 : 0)) continue;
        (oasis ? r() < 0.85 : r() < 0.12) ? pines.push(item) : leaves.push(item);
      } else if (biome === 'jungle') {
        // thick canopy everywhere, palms along the water
        if (r() > forest * 0.55 + 0.2) continue;
        (map.tDR < 16 ? r() < 0.3 : r() < 0.8) ? pines.push(item) : leaves.push(item);
      } else if (biome === 'mountain' || biome === 'storm') {
        // firs in the valleys thinning out to bare trees near the snow
        if (r() > forest * 0.6) continue;
        (h < 9 || biome === 'storm' ? r() < 0.8 : r() < 0.3) ? pines.push(item) : leaves.push(item);
      } else if (biome === 'canyon') {
        if (r() > forest * 0.22) continue;
        pines.push(item);
      } else if (biome === 'ark') {
        if (r() > forest * 0.42 + 0.03) continue;
        r() < 0.62 ? pines.push(item) : leaves.push(item);
      } else if (biome === 'coast') {
        if (r() > forest * 0.5 + 0.14) continue;
        pines.push(item);
      } else if (tended) {
        // whole fields of fruit trees, fields of vines (below), and a poplar here and there
        if (h > 12) continue;
        item.s = 0.8 + r() * 0.35;
        if (dens > 0.425) { if (r() < 0.94) pines.push(item); }
        else if (r() < 0.1) leaves.push(item);
      } else if (biome === 'orchard') {
        if (r() > forest * 0.42) continue;
        r() < 0.45 ? pines.push(item) : leaves.push(item);
      } else if (biome === 'forest') {
        if (r() > forest * 0.6 + 0.12) continue;
        r() < 0.68 ? pines.push(item) : leaves.push(item);
      } else if (biome === 'salt') {
        if (r() > forest * 0.34 + 0.1) continue;
        r() < 0.5 ? pines.push(item) : leaves.push(item);
      } else if (biome === 'cave') {
        if (r() > forest * 0.4 + 0.06) continue;
        r() < 0.55 ? pines.push(item) : leaves.push(item);
      } else if (biome === 'sky') {
        if (r() > forest * 0.45 + 0.1) continue;
        r() < 0.75 ? pines.push(item) : leaves.push(item);
      } else {
        // graveyard and volcano: scattered dead trees
        if (r() > forest * 0.3 + 0.03) continue;
        r() < (biome === 'graveyard' ? 0.6 : 1) ? pines.push(item) : leaves.push(item);
      }
    }
    for (let i = 0; i < 520; i++) {
      const x = (r() * 2 - 1) * 120, z = (r() * 2 - 1) * 120;
      const h = free(x, z, 4.4, 4.4);
      if (h < -50 || h > 30) continue;
      (r() < ({ desert: 0.6, jungle: 0.8, mountain: 0.2, canyon: 0.35, graveyard: 0.25, sky: 0.7, volcano: 0.15, void: 0.3, cave: 0.3, coast: 0.7, forest: 0.7, salt: 0.6, orchard: 0.75, storm: 0.3, ark: 0.6 }[biome]) ? bushes : rocks).push({ x, y: h - 0.05, z, s: 0.5 + r() * r() * 1.4, rot: r() * 6.28, tint: 0.8 + r() * 0.4 });
    }
    // plants outside the area the shadow map ever covers are drawn apart, without the shadow pass
    const sunR = new THREE.Vector3(), sunU = new THREE.Vector3();
    sunAxes(_p.set(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2]).normalize(), sunR, sunU);
    const reach = SHADOW_HALF + 8;
    const lit = (it: Item) => Math.abs(_p.set(it.x, it.y, it.z).dot(sunR)) < reach && Math.abs(_p.dot(sunU)) < reach;
    const place = (geo: THREE.BufferGeometry, all: Item[], sways: boolean) => {
      put(geo, all.filter(lit), true, sways);
      put(geo, all.filter((it) => !lit(it)), false, sways);
    };
    const put = (geo: THREE.BufferGeometry, items: Item[], shadow: boolean, sways: boolean) => {
      if (!items.length) return;
      const inst = new THREE.InstancedMesh(geo, sways ? SWAY : MAT, items.length);
      if (sways) inst.customDepthMaterial = SWAY_DEPTH;
      items.forEach((it, i) => {
        _e.set(0, it.rot, 0);
        _m.compose(_p.set(it.x, it.y, it.z), _q.setFromEuler(_e), _s.set(it.s, it.s * (0.9 + (it.tint - 0.8) * 0.5), it.s));
        inst.setMatrixAt(i, _m);
        // in the autumn woods no two trees have turned the same colour
        if (biome === 'forest' && sways) _c.setRGB(it.tint * 1.08, it.tint * (0.62 + ((it.rot * 7) % 1) * 0.62), it.tint * 0.8);
        // blossom runs from deep pink to nearly white, tree by tree
        else if (biome === 'orchard' && geo === flowering) { const w = (it.rot * 7) % 1; _c.setRGB(0.98 + it.tint * 0.06, 0.8 + w * 0.42, 0.88 + w * 0.26); }
        else _c.setScalar(it.tint);
        inst.setColorAt(i, _c);
      });
      inst.castShadow = shadow;
      inst.receiveShadow = true;
      this.group.add(inst);
    };
    let flowering: THREE.BufferGeometry | null = null;
    // a model can only be built once; realms that use one model for both lists merge them
    if (leaf === pine) pines.push(...leaves.splice(0));
    // rigid things do not bend in the wind
    const bends = (m: Model) => m !== cactus && m !== dead && m !== crystal && m !== shroom && m !== pillar;
    if (biome === 'orchard') {
      // a length of trellis: posts, wires hidden in leaf, and bunches of grapes
      const vine = new Model()
        .box(0.12, 1.35, 0.12, WOOD_D, { p: [-1.5, 0.65, 0] }).box(0.12, 1.35, 0.12, WOOD_D, { p: [1.5, 0.65, 0] })
        .box(3.1, 0.5, 0.5, pal.bush, { p: [0, 1.0, 0], shade: 0.4 }).box(1.3, 0.34, 0.62, pal.pine, { p: [-0.7, 1.25, 0], glow: 1.2 }).box(1.2, 0.34, 0.6, pal.bush, { p: [0.8, 1.22, 0], glow: 1.25 });
      for (let k = 0; k < 4; k++) vine.cone(0.13, 0.34, 4, 0x7a3f9a, { p: [-1.05 + k * 0.7, 0.68, k & 1 ? 0.24 : -0.24], r: [Math.PI, 0, 0], glow: 1.1 });
      const vines: Item[] = [];
      for (let u = -23; u <= 23; u++) for (let v = -26; v <= 26; v++) {
        const x = (u * ROW_C * 3.15 - v * ROW_S * 2.8), z = (u * ROW_S * 3.15 + v * ROW_C * 2.8);
        if (map.noise.fbm(x * 0.03 + 50, z * 0.03 + 20, 3) > 0.4 || map.noise.n2(x * 0.045 + 9, z * 0.045) < 0.42) continue;
        const h = free(x, z, 5.6, 4.6);
        if (h < -50 || h > 9 || leaves.some((q) => Math.hypot(q.x - x, q.z - z) < 1.8)) continue;
        vines.push({ x, y: h - 0.05, z, s: 1, rot: -ROW_A, tint: 0.9 + r() * 0.2 });
      }
      place(vine.build(0.35, 0.6), vines, false);
      for (const q of vines) this.shadeGround(q.x, q.z, 0.5, 1.9, 0.25);
      for (const q of pines) this.strewPetals(q.x, q.z, 2.9 * q.s);
    }
    SCENERY[biome]?.({ env: this, map, pal, r, put, place, free, pines });
    const trees = pine.build(0.35, 1.2);
    if (biome === 'orchard') flowering = trees;
    place(trees, pines, bends(pine));
    if (leaf !== pine) place(leaf.build(0.35, 1.2), leaves, bends(leaf));
    place(bush.build(0.4, 0.5), bushes, true);
    place(rock.build(0.4, 0.5), rocks, false);
    for (const t of pines) this.shadeGround(t.x, t.z, 0.3, 2.6 * t.s, 0.36);
    for (const t of leaves) this.shadeGround(t.x, t.z, 0.3, 2.2 * t.s, 0.32);
    for (const t of bushes) this.shadeGround(t.x, t.z, 0.2, 1.6 * t.s, 0.28);
    for (const t of rocks) this.shadeGround(t.x, t.z, 0.4, 2.0 * t.s, 0.34);
    this.bakeGround();

    // grass tufts and flowers
    const tuft = new Model();
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7, cx = Math.cos(a) * 0.1, cz = Math.sin(a) * 0.1;
      tuft.poly([[cx - 0.07, 0, cz], [cx + 0.07, 0, cz + 0.03], [cx + Math.cos(a) * 0.22, 0.5 + k * 0.08, cz + Math.sin(a) * 0.22]], 0xffffff, { shade: 0.5 });
    }
    const TUFTS = 3600;
    const tInst = new THREE.InstancedMesh(tuft.build(), SWAY, TUFTS);
    const gA = _c2.setHex(pal.grassA).clone(), gB = _c3.setHex(pal.bush).clone();
    let tn = 0;
    for (let i = 0; i < TUFTS * 2 && tn < TUFTS; i++) {
      const x = (r() * 2 - 1) * 86, z = (r() * 2 - 1) * 86;
      const h = map.terrain(x, z);
      if (map.tDP < 2.9 || h < (biome === 'coast' ? 1.35 : 0.75) || h > 12 || map.tDR < 6.6) continue;
      if (Math.hypot(x - map.castle.x, z - map.castle.z) < 12) continue;
      const s = 0.7 + r() * 0.9;
      _e.set(0, r() * 6.28, 0);
      _m.compose(_p.set(x, h - 0.03, z), _q.setFromEuler(_e), _s.set(s, s, s));
      tInst.setMatrixAt(tn, _m);
      tInst.setColorAt(tn, _c.copy(gA).lerp(gB, r()).multiplyScalar(1.05 + r() * 0.35));
      tn++;
    }
    tInst.count = tn;
    tInst.receiveShadow = true;
    this.group.add(tInst);

    const flower = new Model().ball(0.11, 0xffffff, { p: [0, 0.3, 0], shade: 0 }, 0).ball(0.09, 0xffffff, { p: [0.18, 0.22, 0.08], shade: 0 }, 0).ball(0.08, 0xffffff, { p: [-0.1, 0.26, -0.16], shade: 0 }, 0);
    const FL = 520;
    const fInst = new THREE.InstancedMesh(flower.build(), SWAY, FL);
    let fn = 0;
    for (let i = 0; i < FL * 4 && fn < FL; i++) {
      const cx = (r() * 2 - 1) * 78, cz = (r() * 2 - 1) * 78;
      if (map.noise.fbm(cx * 0.06 + 31, cz * 0.06 + 11, 2) < 0.5) continue;
      const h = map.terrain(cx, cz);
      if (map.tDP < 3 || h < (biome === 'coast' ? 1.35 : 0.8) || h > 10 || map.tDR < 6.8) continue;
      const s = 0.8 + r() * 0.8;
      _e.set(0, r() * 6.28, 0);
      _m.compose(_p.set(cx, h, cz), _q.setFromEuler(_e), _s.set(s, s, s));
      fInst.setMatrixAt(fn, _m);
      fInst.setColorAt(fn, _c.setHex(pal.flowers[Math.floor(r() * pal.flowers.length)]));
      fn++;
    }
    fInst.count = fn;
    this.group.add(fInst);
  }

  // -------------------------------------------------------------- windmills
  /** Picks where the orchards' windmills stand, before anything is planted there. */
  private siteMills() {
    const map = this.map, r = this.rand;
    for (let t = 0; t < 900 && this.mills.length < 3; t++) {
      const x = (r() * 2 - 1) * 68, z = (r() * 2 - 1) * 62, y = map.terrain(x, z);
      if (map.tDP < 12 || map.tDP > 26 || map.tDR < 12 || y < 1) continue;
      if (Math.hypot(x - map.castle.x, z - map.castle.z) < 30 || Math.hypot(x - map.spawn.x, z - map.spawn.z) < 18) continue;
      if (map.pads.some((p) => Math.hypot(p.x - x, p.z - z) < 7.5) || this.mills.some((m) => Math.hypot(m.x - x, m.z - z) < 40)) continue;
      this.mills.push(new THREE.Vector3(x, y, z));
    }
  }
  private buildMills() {
    const m = new Model(), yaw = this.map.def.camYaw + 0.35, sx = Math.sin(yaw), cz = Math.cos(yaw);
    const sail = new Model().cyl(0.26, 0.26, 0.5, 6, WOOD_D, { r: [Math.PI / 2, 0, 0] });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      sail.box(0.13, 3.9, 0.1, WOOD_D, { p: [-s * 2, c * 2, 0.1], r: [0, 0, a], shade: 0 }).box(0.85, 2.9, 0.05, 0xfaf0dc, { p: [-s * 2.4 + c * 0.46, c * 2.4 + s * 0.46, 0.06], r: [0, 0, a], shade: 0.1 });
    }
    const geo = sail.build();
    for (const p of this.mills) {
      m.cyl(1.35, 2.05, 5.4, 9, STONE_L, { p: [p.x, p.y + 2.4, p.z] }).cyl(1.6, 1.6, 0.25, 9, WOOD_D, { p: [p.x, p.y + 5.1, p.z], shade: 0 }).cone(1.75, 1.9, 9, this.pal.roof, { p: [p.x, p.y + 6.15, p.z] })
        .box(0.95, 1.7, 0.4, WOOD_D, { p: [p.x + sx * 1.85, p.y + 0.85, p.z + cz * 1.85], r: [0, yaw, 0] }).box(0.5, 0.6, 0.3, 0x2a1c14, { p: [p.x + sx * 1.55, p.y + 3.3, p.z + cz * 1.55], r: [0, yaw, 0], shade: 0 })
        .cyl(0.13, 0.13, 1.5, 5, WOOD, { p: [p.x + sx * 1.5, p.y + 4.7, p.z + cz * 1.5], r: [Math.PI / 2, 0, -yaw] });
      const s = new THREE.Mesh(geo, MAT);
      s.position.set(p.x + sx * 2.2, p.y + 4.7, p.z + cz * 2.2);
      s.rotation.y = yaw;
      s.castShadow = true;
      this.sails.push(s);
      this.group.add(s);
    }
    if (!this.mills.length) return;
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  // ------------------------------------------------------------ waterfalls
  /** Streams that pour down the cliffs. Each is traced downhill from a high ledge; all share one mesh. */
  private buildFalls() {
    const map = this.map, r = this.rand, cy = map.def.camYaw;
    type Fall = { p: number[]; drop: number };
    const found: Fall[] = [];
    for (let t = 0; t < 2400; t++) {
      const reach = t < 900 ? 72 : 152;
      let x = (r() * 2 - 1) * reach, z = (r() * 2 - 1) * reach, h = map.heightAt(x, z);
      const near = Math.hypot(x, z) < 72;
      // the near side of the valley hides them from the usual camera
      if (h < (near ? 7 : 20) || h > 44 || (!near && x * Math.sin(cy) + z * Math.cos(cy) > 20)) continue;
      const p = [x, z], h0 = h;
      for (let k = 0; k < 46; k++) {
        const gx = map.heightAt(x + 1, z) - map.heightAt(x - 1, z), gz = map.heightAt(x, z + 1) - map.heightAt(x, z - 1), g = Math.hypot(gx, gz);
        if (g < 1.1) break;
        x -= (gx / g) * 1.1; z -= (gz / g) * 1.1;
        const n = map.heightAt(x, z);
        if (n > h || map.distToPath(x, z) < 6 || map.pads.some((q) => Math.hypot(q.x - x, q.z - z) < 4.5) || Math.hypot(x - map.castle.x, z - map.castle.z) < 13) break;
        h = n;
        p.push(x, z);
        if (h < 0.15) break;
      }
      const drop = h0 - h, run = p.length * 0.55;
      if (drop > (near ? 6 : 14) && drop / run > 0.62) found.push({ p, drop: drop * (near ? 3 : 1) });
    }
    found.sort((a, b) => b.drop - a.drop);
    const kept: Fall[] = [];
    for (const f of found) if (kept.length < 8 && !kept.some((q) => Math.hypot(q.p[0] - f.p[0], q.p[1] - f.p[1]) < 22)) kept.push(f);
    if (!kept.length) return;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const { p } of kept) {
      const n = p.length / 2;
      let len = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1;
        const w = 0.9 + (i / n) * 0.9, base = pos.length / 3;
        for (const s of [-1, 0, 1]) {
          const x = p[i * 2] - (dz / l) * w * s, z = p[i * 2 + 1] + (dx / l) * w * s;
          pos.push(x, Math.max(map.heightAt(x, z), WATER_Y) + (s ? 0.12 : 0.5), z);
          uv.push(s, len, i / (n - 1));
        }
        if (i) { idx.push(base - 3, base, base - 2, base - 2, base, base + 1, base - 2, base + 1, base - 1, base - 1, base + 1, base + 2); }
        len += 1.1 + Math.abs(map.heightAt(p[a], p[a + 1]) - map.heightAt(p[b], p[b + 1])) / 2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aFall', new THREE.Float32BufferAttribute(uv, 3));
    geo.setIndex(idx);
    this.group.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.waterTime, uColor: { value: new THREE.Color(this.pal.water) } },
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aFall; varying vec3 vF;
        #include <fog_pars_vertex>
        void main(){ vF=aFall; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vF;
        #include <fog_pars_fragment>
        void main(){ float y=vF.y*0.55-uTime*3.4;
          float s=0.5+0.25*sin(vF.x*9.+sin(y*1.3)*1.4)+0.25*sin(vF.x*17.-y*0.9+sin(y*2.7));
          float w=smoothstep(0.25,0.95,s+0.35*sin(y*1.9+vF.x*3.)+smoothstep(0.8,1.,vF.z)*0.6);
          float a=smoothstep(1.,0.55,abs(vF.x)+0.12*sin(y*2.3))*smoothstep(0.,0.08,vF.z)*smoothstep(1.,0.88,vF.z);
          gl_FragColor=vec4(mix(uColor*1.5,vec3(0.86,0.93,1.),w),a*(0.62+0.38*w));
          #include <fog_fragment>
        }`,
    })));
  }

  // ----------------------------------------------------------------- storm
  /** Rain: slanted streaks falling through the whole valley, moved entirely on the graphics card. One draw call. */
  private buildRain() {
    const r = this.rand, N = 1300, pos = new Float32Array(N * 6), end = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const x = (r() - 0.5) * 190, y = r() * 64, z = (r() - 0.5) * 190, s = r();
      pos.set([x, y, z, x, y, z], i * 6);
      end.set([0, s, 1, s], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 2));
    const rain = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: this.moteTime, uColor: { value: new THREE.Color(this.pal.mote) } }, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime; attribute vec2 aEnd; varying float vA;
        void main(){ vec3 p=position; float f=mod(p.y-uTime*(34.+aEnd.y*12.),64.); p.y=f+aEnd.x*(1.5+aEnd.y); p.x+=(f+aEnd.x*(1.5+aEnd.y))*0.16;
          vec4 mv=modelViewMatrix*vec4(p,1.); vA=(0.2+0.25*aEnd.y)*(1.-aEnd.x*0.7)*smoothstep(4.,14.,-mv.z)*smoothstep(190.,60.,-mv.z);
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor=vec4(uColor,vA); }',
    }));
    rain.frustumCulled = false;
    this.group.add(rain);
    // one forked bolt, moved along the horizon and shown for the length of a flash
    const m = new Model(), fork = (x: number, y: number, n: number, w: number) => {
      for (let k = 0; k < n; k++) {
        const dx = (r() - 0.5) * 13, dy = 7 + r() * 5;
        m.box(w, Math.hypot(dx, dy) * 1.06, w, 0xdcecff, { p: [x + dx / 2, y - dy / 2, 0], r: [0, 0, Math.atan2(dx, dy)], shade: 0, glow: 3 });
        x += dx; y -= dy;
        if (w > 0.6 && k === 3) fork(x, y, 4, w * 0.55);
      }
    };
    fork(0, 118, 12, 0.9);
    this.skyBolt = new THREE.Mesh(m.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 2.0, 2.4), fog: false }));
    this.skyBolt.visible = false;
    this.group.add(this.skyBolt);
  }

  /** Soft flashes far apart: one swell of light each, never a strobe, and none at all under reduced motion. */
  private updateStorm(dt: number) {
    const b = this.skyBolt!, was = this.flashT;
    this.flashT -= dt;
    if (this.flashT <= 0) {
      this.flashT = 11 + Math.random() * 12;
      if (WIND.amp.value > 0) {
        this.flash = 1;
        const a = this.map.def.camYaw + Math.PI + (Math.random() - 0.5) * 1.9;
        b.position.set(Math.sin(a) * 205, 0, Math.cos(a) * 205);
        b.rotation.y = a;
      }
    } else this.flash = Math.max(0, this.flash - dt * 1.7);
    b.visible = this.flash > 0.45;
    // sound follows the light after a moment; the timer only runs down, so it passes this mark once per flash
    const mark = this.boom;
    if (this.flash === 1) this.boom = this.flashT - 1.1;
    else if (was > mark && this.flashT <= mark) { this.thunder = true; this.boom = -1; }
  }
  private boom = -1;

  private buildFences() {
    const map = this.map, r = this.rand;
    const m = new Model();
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    let any = false;
    const stone = map.def.biome === 'orchard'; // dry-stone field walls instead of rails
    const nearBridge = (i: number) => map.bridges.some((s) => s.r === 0 && i > s.i0 - 16 && i < s.i1 + 16);
    // a fence beside the main road must never run across the mouth of a fork
    const onFork = (v: THREE.Vector3) => {
      for (let q = 1; q < map.routes.length; q++) {
        const R = map.routes[q];
        for (let i = R.i0; i <= R.i1; i += 2) if ((R.px[i] - v.x) ** 2 + (R.pz[i] - v.z) ** 2 < 30) return true;
      }
      return false;
    };
    for (const side of [-1, 1]) {
      let d = 14;
      while (d < map.length - 16) {
        const run = 8 + Math.floor(r() * 16);
        if (r() < 0.42) {
          for (let k = 0; k < run; k += 2.4) {
            const dd = d + k;
            const i = Math.round(dd / map.step);
            if (nearBridge(i)) continue;
            const yaw = map.pathPos(dd, side * 3.25, a);
            if (map.pads.some((p) => Math.hypot(p.x - a.x, p.z - a.z) < 3.6)) continue;
            if (onFork(a) || map.arkGap(a.x, a.z) < 5) continue;
            if (!stone) m.box(0.17, 1.0, 0.17, WOOD_D, { p: [a.x, a.y + 0.45, a.z], r: [0, yaw, 0.04 * (r() - 0.5) * 4] });
            any = true;
            if (k + 2.4 < run) {
              map.pathPos(dd + 2.4, side * 3.25, b);
              if (map.pads.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 3.6) || nearBridge(Math.round((dd + 2.4) / map.step)) || onFork(b) || map.arkGap(b.x, b.z) < 5) continue;
              const len = a.distanceTo(b);
              const yy = Math.atan2(b.x - a.x, b.z - a.z);
              const pitch = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
              if (stone) m.box(0.5, 0.75, len + 0.1, STONE_D, { p: [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.25, (a.z + b.z) / 2], r: [pitch, yy, 0] }).box(0.62, 0.16, len + 0.14, STONE_L, { p: [(a.x + b.x) / 2, (a.y + b.y) / 2 + 0.68, (a.z + b.z) / 2], r: [pitch, yy, 0], shade: 0 });
              else for (const hh of [0.42, 0.74])
                m.box(0.07, 0.11, len, WOOD, { p: [(a.x + b.x) / 2, (a.y + b.y) / 2 + hh, (a.z + b.z) / 2], r: [pitch, yy, 0], shade: 0 });
            }
          }
        }
        d += run + 6 + r() * 14;
      }
    }
    if (!any) return;
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildRuins() {
    const map = this.map, r = this.rand;
    const m = new Model();
    let sites = 0;
    for (let tries = 0; tries < 400 && sites < 4; tries++) {
      const x = (r() * 2 - 1) * 66, z = (r() * 2 - 1) * 66;
      const h = map.terrain(x, z);
      if (map.tDP < 9.5 || map.tDP > 24 || map.tDR < 11 || h < 1) continue;
      if (Math.hypot(x - map.castle.x, z - map.castle.z) < 27) continue;
      if (map.pads.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue;
      sites++;
      const n = 6 + Math.floor(r() * 3), R = 3.2 + r() * 1.2;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const cx = x + Math.cos(a) * R, cz = z + Math.sin(a) * R;
        const gy = map.terrain(cx, cz);
        m.box(1.2, 0.4, 1.2, STONE_D, { p: [cx, gy + 0.1, cz], r: [0, a, 0] });
        if (r() < 0.25) {
          // toppled column
          m.cyl(0.38, 0.42, 2.6, 7, STONE_L, { p: [cx + Math.cos(a) * 1.3, gy + 0.4, cz + Math.sin(a) * 1.3], r: [Math.PI / 2, 0, a + 0.4] });
          continue;
        }
        const hh = 1.0 + r() * 3.2;
        m.cyl(0.38, 0.44, hh, 7, STONE_L, { p: [cx, gy + 0.3 + hh / 2, cz] });
        if (hh > 3.4) m.box(1.0, 0.3, 1.0, STONE, { p: [cx, gy + 0.45 + hh, cz], r: [0, a, 0] });
      }
      // broken arch
      const gy = map.terrain(x, z);
      m.box(0.8, 3.4, 0.8, STONE, { p: [x - 1.3, gy + 1.6, z] }).box(0.8, 2.3, 0.8, STONE, { p: [x + 1.3, gy + 1.05, z] });
      m.box(2.2, 0.6, 0.9, STONE_D, { p: [x - 0.6, gy + 3.5, z], r: [0, 0, -0.08] });
      m.box(1.1, 0.5, 0.8, STONE_D, { p: [x + 2.3, gy + 0.2, z + 0.8], r: [0.2, 0.5, 0.3] });
    }
    if (!sites) return;
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  // ----------------------------------------------------------------- castle
  /**
   * The realm's citadel on its own, at the origin, for a portrait on the About screen.
   * Borrows buildCastle through a bare stand-in, so the picture can never drift from the game.
   */
  static citadel(biome: LevelMap['def']['biome'], pal: Palette): THREE.Group {
    const before: [number, number, number] = [STONE, STONE_D, STONE_L];
    setStone(biome);
    const e = Object.create(Environment.prototype) as Environment;
    Object.assign(e as unknown as Record<string, unknown>, {
      map: { def: { biome }, castle: { x: 0, y: 0, z: 0, yaw: 0 } }, pal, group: new THREE.Group(),
      torches: [], flags: [], lights: [], gatePos: new THREE.Vector3(), castleTop: new THREE.Vector3(),
    });
    e.buildCastle();
    for (const l of e.lights) l.removeFromParent();
    [STONE, STONE_D, STONE_L] = before;
    return e.group;
  }

  private buildCastle() {
    const biome = this.map.def.biome;
    const dome = biome === 'desert';
    const c = this.map.castle, pal = this.pal;
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = c.yaw;
    const m = new Model();
    const W = 7.6;
    const PI = Math.PI;
    /**
     * Each realm crowns its towers its own way. Draws a roof of radius r sitting at height y and
     * returns the height of its tip, so poles and flags can stand on it. hs scales the height.
     */
    const roof = (x: number, y: number, z: number, r: number, hs = 1): number => {
      switch (biome) {
        case 'desert': // onion dome with a gold spire
          m.ball(r * 0.93, pal.roof, { p: [x, y + r * 0.14, z], s: [1, 1.2, 1] }, 1).cone(r * 0.1, r * 0.6, 6, GOLD, { p: [x, y + r * 1.48, z] });
          return y + r * 1.78;
        case 'jungle': { // stepped temple roof with a gold idol
          const t = 0.85 * hs;
          // true steps: square stone tiers, each capped with a red-tiled ledge
          for (let k = 0; k < 3; k++) {
            const w = r * (1.06 - k * 0.3);
            m.cyl(w, w, t, 4, k === 2 ? pal.roof : STONE_L, { p: [x, y + t * (k + 0.5), z], r: [0, PI / 4, 0] });
            m.cyl(w * 1.12, w * 1.12, 0.16, 4, pal.roof, { p: [x, y + t * (k + 1) - 0.03, z], r: [0, PI / 4, 0], shade: 0 });
          }
          m.gem(r * 0.2, GOLD, { p: [x, y + t * 3 + r * 0.2, z], s: [1, 1.5, 1], shade: 0 });
          return y + t * 3 + r * 0.5;
        }
        case 'mountain': { // steep slate spire with a snow cap
          const h = r * 2.3 * hs;
          m.cone(r, h, 8, pal.roof, { p: [x, y + h / 2, z] });
          m.cone(r * 0.6, h * 0.54, 8, 0xf4f8ff, { p: [x, y + h * 0.78, z], shade: 0 });
          return y + h;
        }
        case 'canyon': { // flat adobe top: timber beams and a low cloth canopy
          m.cyl(r * 1.04, r * 0.96, 0.4, 8, STONE_D, { p: [x, y + 0.2, z], shade: 0 });
          m.box(r * 2.7, 0.16, 0.16, WOOD_D, { p: [x, y + 0.2, z] }).box(0.16, 0.16, r * 2.7, WOOD_D, { p: [x, y + 0.2, z] });
          for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.box(0.12, r * 0.7, 0.12, WOOD_D, { p: [x + ox * r * 0.6, y + 0.4 + r * 0.35, z + oz * r * 0.6] });
          m.cone(r * 1.15, r * 0.55 * hs, 4, pal.roof, { p: [x, y + 0.4 + r * 0.7 + r * 0.27 * hs, z], r: [0, PI / 4, 0] });
          return y + 0.4 + r * 0.7 + r * 0.55 * hs;
        }
        case 'graveyard': { // gothic needle ringed with pinnacles
          const h = r * 3.1 * hs;
          m.cone(r * 0.82, h, 6, pal.roof, { p: [x, y + h / 2, z] });
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * PI * 2 + PI / 4;
            m.cone(r * 0.2, r * 1.3, 4, 0x2a2438, { p: [x + Math.cos(a) * r * 0.82, y + r * 0.65, z + Math.sin(a) * r * 0.82] });
          }
          return y + h;
        }
        case 'sky': { // slender gilded cone with a crystal floating above it
          const h = r * 1.7 * hs;
          m.cyl(r * 1.04, r * 1.04, 0.16, 10, GOLD, { p: [x, y + 0.08, z], shade: 0 });
          m.cone(r * 0.96, h, 10, 0xf0f4fa, { p: [x, y + 0.16 + h / 2, z] });
          m.cone(r * 0.55, h * 0.52, 10, pal.roof, { p: [x, y + 0.2 + h * 0.8, z], shade: 0 });
          m.gem(r * 0.26, 0xbfeeff, { p: [x, y + h + r * 0.75, z], s: [1, 1.6, 1], glow: 2.4, shade: 0 });
          return y + h + r * 0.3;
        }
        case 'volcano': { // a crown of basalt horns around a burning ember
          m.cyl(r * 0.92, r * 1.04, 0.6, 8, pal.roof, { p: [x, y + 0.3, z] });
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * PI * 2;
            m.cone(r * 0.24, r * 1.6 * hs, 4, 0x2a2224, { p: [x + Math.cos(a) * r * 0.86, y + 0.5 + r * 0.7 * hs, z + Math.sin(a) * r * 0.86], r: [Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38] });
          }
          m.gem(r * 0.42, 0xff8a3a, { p: [x, y + 0.6 + r * 0.5, z], s: [1, 1.4, 1], glow: 3, shade: 0 });
          return y + 0.6 + r * 1.1;
        }
        case 'coast': { // lighthouse lantern glowing under a red cap
          const h = r * 1.15 * hs;
          m.cyl(r * 1.04, r * 1.04, 0.2, 10, 0xf6f2e8, { p: [x, y + 0.1, z], shade: 0 });
          m.cyl(r * 0.6, r * 0.68, r * 0.7, 8, 0xffe9a0, { p: [x, y + 0.2 + r * 0.35, z], glow: 2.6, shade: 0 });
          m.cone(r * 0.98, h, 8, pal.roof, { p: [x, y + 0.2 + r * 0.7 + h / 2, z] });
          return y + 0.2 + r * 0.7 + h;
        }
        case 'forest': { // broad timber roof in two tiers with deep eaves
          const h = r * 0.85 * hs;
          m.cyl(r * 1.15, r * 1.15, 0.24, 4, WOOD_D, { p: [x, y + 0.12, z], r: [0, PI / 4, 0], shade: 0 });
          m.cyl(r * 0.7, r * 1.55, h, 4, pal.roof, { p: [x, y + 0.2 + h / 2, z], r: [0, PI / 4, 0] });
          m.cone(r * 0.95, h, 4, pal.roof, { p: [x, y + 0.1 + h * 1.5, z], r: [0, PI / 4, 0], glow: 1.2 });
          m.box(r * 0.16, r * 0.4, r * 0.16, GOLD, { p: [x, y + h * 2.05, z], shade: 0 });
          return y + h * 2.05 + r * 0.15;
        }
        case 'storm': { // steep slate spire wound with copper, under a charged orb on a rod
          const h = r * 2.0 * hs;
          m.cyl(r * 1.06, r * 1.06, 0.2, 6, 0xb87340, { p: [x, y + 0.1, z], shade: 0 });
          m.cone(r, h, 6, pal.roof, { p: [x, y + 0.2 + h / 2, z] });
          for (const f of [0.28, 0.55]) m.cyl(r * (1.02 - f), r * (1.1 - f), 0.16, 6, 0xb87340, { p: [x, y + 0.2 + h * f, z], shade: 0 });
          m.cyl(0.06, 0.09, r * 0.9, 5, 0xd08a50, { p: [x, y + h + r * 0.4, z], shade: 0 }).gem(r * 0.2, 0xa8e4ff, { p: [x, y + h + r * 0.95, z], glow: 2.6, shade: 0 });
          return y + h + r * 1.1;
        }
        case 'ark': { // an upturned boat for a roof, keel to the sky
          const h = r * 1.15 * hs;
          m.cyl(r * 1.08, r * 1.08, 0.24, 8, WOOD_D, { p: [x, y + 0.12, z], shade: 0 });
          m.ball(1, pal.roof, { p: [x, y + 0.2, z], s: [r * 0.98, h, r * 1.45] }, 1);
          m.box(r * 0.16, r * 0.24, r * 2.5, WOOD_D, { p: [x, y + 0.2 + h * 0.94, z], shade: 0 });
          for (const s of [-1, 1]) m.cone(r * 0.16, r * 0.85, 4, WOOD_D, { p: [x, y + h * 0.95, z + s * r * 1.35], r: [s * 0.5, 0, 0], shade: 0 });
          return y + 0.2 + h;
        }
        case 'orchard': { // tall pointed dome on a drum of arches, as on the old Armenian churches
          const h = r * 1.55 * hs;
          m.cyl(r * 0.86, r * 0.92, r * 0.7, 12, STONE_L, { p: [x, y + r * 0.35, z] });
          for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2 + 0.26; m.box(r * 0.2, r * 0.42, 0.12, 0x3a2028, { p: [x + Math.sin(a) * r * 0.87, y + r * 0.36, z + Math.cos(a) * r * 0.87], r: [0, a, 0], shade: 0 }); }
          m.cyl(r * 1.02, r * 1.02, 0.18, 12, STONE_D, { p: [x, y + r * 0.72, z], shade: 0 });
          m.cone(r, h, 12, pal.roof, { p: [x, y + r * 0.76 + h / 2, z] }).ball(r * 0.13, GOLD, { p: [x, y + r * 0.8 + h, z], shade: 0 }, 0);
          return y + r * 0.85 + h;
        }
        case 'salt': { // turquoise-tiled drum and low cap, tipped with a salt crystal
          m.cyl(r * 1.04, r * 1.04, r * 0.4, 10, pal.roof, { p: [x, y + r * 0.2, z], shade: 0.1 });
          m.cyl(r * 1.1, r * 1.1, 0.14, 10, 0xffffff, { p: [x, y + r * 0.42, z], shade: 0 });
          m.cyl(r * 0.4, r * 0.98, r * 0.55 * hs, 10, pal.roof, { p: [x, y + r * (0.45 + 0.27 * hs), z], glow: 1.15 });
          m.gem(r * 0.36, 0xffe6ee, { p: [x, y + r * (0.45 + 0.55 * hs) + r * 0.4, z], s: [1, 1.8, 1], glow: 1.3, shade: 0 });
          return y + r * (0.45 + 0.55 * hs) + r * 0.95;
        }
        case 'cave': { // squat iron cap, banded in gold, under a forge-fire gem
          const h = r * 0.9 * hs;
          m.cyl(r * 1.12, r * 1.12, 0.3, 4, GOLD, { p: [x, y + 0.15, z], r: [0, PI / 4, 0], shade: 0 });
          m.cyl(r * 0.5, r * 1.06, h, 4, pal.roof, { p: [x, y + 0.3 + h / 2, z], r: [0, PI / 4, 0] });
          m.gem(r * 0.34, 0xffb347, { p: [x, y + 0.3 + h + r * 0.34, z], glow: 3, shade: 0 });
          return y + 0.3 + h + r * 0.6;
        }
        default: { // void: a great glowing crystal with shards at its foot
          const h = r * 1.5 * hs;
          m.gem(r * 0.9, 0x9fe8ff, { p: [x, y + h, z], s: [1, 1.9 * hs, 1], glow: 2.2, shade: 0 });
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * PI * 2 + 0.5;
            m.gem(r * 0.3, 0xd8a8ff, { p: [x + Math.cos(a) * r * 0.75, y + r * 0.4, z + Math.sin(a) * r * 0.75], s: [1, 1.8, 1], glow: 2.2, shade: 0 });
          }
          return y + h + r * 0.9 * 1.9 * hs * 0.55;
        }
      }
    };
    m.box(19, 1.6, 19, STONE_D, { p: [0, -0.6, 0], shade: 0.1 });
    // curtain walls
    const wall = (x: number, z: number, len: number, rot: number) => {
      m.box(len, 4.8, 1.3, STONE, { p: [x, 2.4, z], r: [0, rot, 0] });
      m.box(len, 0.35, 1.7, STONE_D, { p: [x, 4.9, z], r: [0, rot, 0], shade: 0 });
      if (biome === 'mountain') m.box(len, 0.14, 1.5, 0xf4f8ff, { p: [x, 5.12, z], r: [0, rot, 0], shade: 0 });
      if (biome === 'salt') m.box(len, 0.7, 1.36, pal.roof, { p: [x, 3.7, z], r: [0, rot, 0], shade: 0 });
      if (biome === 'jungle' || biome === 'forest' || biome === 'orchard') for (let v = -1; v <= 1; v++) m.box(0.5, 1.6 + (v & 1) * 1.1, 0.12, biome === 'forest' ? 0xb23a1c : biome === 'orchard' ? pal.leafA : 0x3f8a2f, { p: [x + Math.cos(rot) * v * len * 0.3 + Math.sin(rot) * 0.72, 4.0 - (v & 1) * 0.5, z - Math.sin(rot) * v * len * 0.3 + Math.cos(rot) * 0.72], r: [0, rot, 0], shade: 0.2 });
      const n = Math.floor(len / 1.5);
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * 1.5;
        m.box(0.8, 0.7, 0.45, STONE_L, { p: [x + Math.cos(rot) * o + Math.sin(rot) * 0.6, 5.4, z - Math.sin(rot) * o + Math.cos(rot) * 0.6], r: [0, rot, 0], shade: 0 });
      }
    };
    wall(0, -W, 15, Math.PI);
    wall(-W, 0, 15, -Math.PI / 2);
    wall(W, 0, 15, Math.PI / 2);
    wall(-5.0, W, 4.6, 0);
    wall(5.0, W, 4.6, 0);
    // corner towers
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * W, z = sz * W;
        m.cyl(2.0, 2.35, 7.6, 10, STONE, { p: [x, 3.8, z] });
        m.cyl(2.45, 2.0, 0.7, 10, STONE_D, { p: [x, 7.9, z], shade: 0 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          m.box(0.7, 0.6, 0.4, STONE_L, { p: [x + Math.cos(a) * 2.2, 8.5, z + Math.sin(a) * 2.2], r: [0, -a + Math.PI / 2, 0], shade: 0 });
        }
        m.cyl(1.5, 1.6, 1.0, 10, STONE, { p: [x, 8.7, z] });
        const top = roof(x, 9.2, z, 2.2);
        m.cyl(0.05, 0.05, 1.6, 4, IRON, { p: [x, top + 0.5, z] });
        this.addFlag(g, x, top + 1.2, z, 0.9);
      }
    // gatehouse
    m.box(5.8, 7.0, 3.4, STONE, { p: [0, 3.5, W + 0.3] });
    m.box(6.4, 0.5, 4.0, STONE_D, { p: [0, 7.2, W + 0.3], shade: 0 });
    for (let k = 0; k < 4; k++) m.box(0.9, 0.7, 0.5, STONE_L, { p: [(k - 1.5) * 1.6, 7.8, W + 2.05], shade: 0 });
    m.box(3.0, 3.9, 0.5, 0x15100c, { p: [0, 1.95, W + 1.85], shade: 0 });
    m.cyl(1.5, 1.5, 0.46, 12, 0x15100c, { p: [0, 3.9, W + 1.85], r: [Math.PI / 2, 0, 0], shade: 0 });
    m.box(2.7, 3.6, 0.2, WOOD_D, { p: [0, 1.8, W + 2.1] });
    for (const yy of [0.9, 2.3]) m.box(2.8, 0.2, 0.25, IRON, { p: [0, yy, W + 2.16], shade: 0 });
    for (let k = -2; k <= 2; k++) m.box(0.1, 1.15, 0.12, IRON, { p: [k * 0.55, 4.3, W + 2.12], shade: 0 });
    m.box(1.4, 1.5, 0.12, pal.banner, { p: [0, 6.25, W + 2.1], shade: 0.4 });
    m.gem(0.36, GOLD, { p: [0, 6.3, W + 2.2], s: [1, 1.2, 0.4] });
    for (const sx of [-1, 1]) {
      m.cyl(1.0, 1.15, 8.6, 8, STONE, { p: [sx * 3.2, 4.3, W + 1.7] });
      m.cyl(1.3, 1.0, 0.5, 8, STONE_D, { p: [sx * 3.2, 8.8, W + 1.7], shade: 0 });
      roof(sx * 3.2, 9.05, W + 1.7, 1.35);
      this.torches.push(new THREE.Vector3(sx * 2.0, 2.9, W + 2.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw).add(g.position));
      m.box(0.12, 0.12, 0.6, IRON, { p: [sx * 2.0, 2.5, W + 2.3] });
    }
    // keep
    m.box(6.6, 10.5, 6.6, STONE_L, { p: [0, 5.25, -1.4] });
    m.box(7.4, 0.7, 7.4, STONE_D, { p: [0, 10.7, -1.4], shade: 0 });
    for (let k = 0; k < 16; k++) {
      const s = k % 4, o = (Math.floor(k / 4) - 1.5) * 1.75;
      const px = s === 0 ? o : s === 1 ? 3.5 : s === 2 ? o : -3.5;
      const pz = s === 0 ? 3.5 : s === 1 ? o : s === 2 ? -3.5 : o;
      m.box(0.8, 0.7, 0.8, STONE_L, { p: [px, 11.35, pz - 1.4], shade: 0 });
    }
    if (dome) m.cyl(3.3, 3.5, 0.9, 12, STONE, { p: [0, 11.5, -1.4] }).ball(3.3, pal.roof, { p: [0, 12.0, -1.4], s: [1, 1.1, 1] }, 2).cone(0.3, 1.6, 6, GOLD, { p: [0, 16.0, -1.4] });
    const keepTop = dome ? 15.8 : roof(0, 11.1, -1.4, 3.5, 0.8);
    m.cyl(0.07, 0.07, 2.4, 4, IRON, { p: [0, keepTop + 0.8, -1.4] });
    if (dome) m.gem(0.3, GOLD, { p: [0, 15.8, -1.4] });
    this.addFlag(g, 0, keepTop + 1.9, -1.4, 1.5);
    m.cyl(1.15, 1.25, 13.5, 8, STONE, { p: [3.3, 6.75, -4.7] });
    m.cyl(1.45, 1.15, 0.5, 8, STONE_D, { p: [3.3, 13.6, -4.7], shade: 0 });
    roof(3.3, 13.8, -4.7, 1.55);
    // realm touches on the keep
    if (biome === 'canyon') {
      for (let k = -2; k <= 2; k++) for (const yy of [4.2, 8.4]) m.cyl(0.13, 0.13, 0.9, 5, WOOD_D, { p: [k * 1.3, yy, 2.2], r: [PI / 2, 0, 0] });
      m.box(4.6, 0.12, 2.0, pal.banner, { p: [0, 6.2, W + 3.0], r: [0.35, 0, 0], shade: 0.3 });
    } else if (biome === 'graveyard') {
      for (const sx of [-1, 1]) for (const zz of [-3.6, 0.8]) m.box(0.7, 7.5, 1.8, STONE_D, { p: [sx * 3.9, 3.4, zz], r: [0, 0, sx * 0.22] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cone(0.22, 1.6, 4, 0x2a2438, { p: [sx * 3.5, 12.2, sz * 3.5 - 1.4] });
    } else if (biome === 'sky') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(2.1, 2.14, 0.22, 10, GOLD, { p: [sx * W, 6.2, sz * W], shade: 0 });
      m.cyl(3.4, 3.4, 0.2, 4, GOLD, { p: [0, 8.2, -1.4], r: [0, PI / 4, 0], shade: 0 });
    } else if (biome === 'volcano') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cone(0.3, 2.0, 4, 0x2a2224, { p: [sx * 3.4, 12.0, sz * 3.4 - 1.4], r: [sz * 0.3, 0, -sx * 0.3] });
    } else if (biome === 'void') {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2 + 0.4;
        m.gem(0.45 + (k % 2) * 0.2, k % 2 ? 0xd8a8ff : 0x9fe8ff, { p: [Math.cos(a) * 5.6, 9 + (k % 3) * 1.6, Math.sin(a) * 5.6 - 1.4], s: [1, 2, 1], glow: 2.2, shade: 0 });
      }
    } else if (biome === 'coast') {
      // white string course, a striped awning over the gate and a pair of deck guns
      m.cyl(3.4, 3.4, 0.2, 4, 0xf6f2e8, { p: [0, 8.2, -1.4], r: [0, PI / 4, 0], shade: 0 });
      for (let k = -2; k <= 2; k++) m.box(0.92, 0.12, 2.0, k & 1 ? 0xf6f2e8 : pal.roof, { p: [k * 0.92, 6.2, W + 3.0], r: [0.35, 0, 0], shade: 0.3 });
      for (const sx of [-1, 1]) m.cyl(0.2, 0.26, 1.7, 6, IRON, { p: [sx * 3.2, 5.6, W + 1.2], r: [PI / 2 - 0.15, 0, 0] });
    } else if (biome === 'forest') {
      // timber fighting gallery round the keep, propped on beams, and red ivy
      m.box(7.9, 1.7, 7.9, WOOD, { p: [0, 9.3, -1.4] }).box(8.2, 0.18, 8.2, WOOD_D, { p: [0, 8.4, -1.4], shade: 0 });
      for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) m.box(0.3, 1.5, 0.3, WOOD_D, { p: [k * 2.6, 7.7, s * 3.6 - 1.4], r: [s * 0.5, 0, 0] }).box(0.3, 1.5, 0.3, WOOD_D, { p: [s * 3.6, 7.7, k * 2.6 - 1.4], r: [0, 0, -s * 0.5] }).box(0.7, 0.5, 0.1, 0x15100c, { p: [k * 2.2, 9.5, s * 3.96 - 1.4], shade: 0 });
      for (const sx of [-1, 1]) m.box(0.8, 4.6, 0.14, 0xb23a1c, { p: [sx * 2.4, 5.0, 1.98], shade: 0.2 });
    } else if (biome === 'orchard') {
      // carved bands of darker tuff, blossom trailing down the keep, and a flowering tree either side of the gate
      for (const yy of [4.4, 9.4]) m.box(6.76, 0.4, 6.76, STONE_D, { p: [0, yy, -1.4], shade: 0 });
      for (const sx of [-1, 1]) {
        m.box(0.7, 4.8, 0.16, pal.leafA, { p: [sx * 2.7, 8.0, 1.98], shade: 0.25 }).box(0.5, 2.8, 0.2, pal.leafB, { p: [sx * 2.35, 9.1, 2.0], shade: 0.2 });
        m.cyl(0.16, 0.26, 1.8, 5, pal.trunk, { p: [sx * 6.4, 0.9, W + 3.2] }).ball(1.25, pal.leafA, { p: [sx * 6.4, 2.6, W + 3.2], s: [1, 0.85, 1] }, 0).ball(0.85, pal.leafB, { p: [sx * 7.1, 2.2, W + 3.6] }, 0);
      }
    } else if (biome === 'ark') {
      // ship's timber round the keep, an anchor over the gate and ropes of knotted flags
      for (const yy of [4.7, 9.4]) m.box(6.8, 0.5, 6.8, WOOD, { p: [0, yy, -1.4], shade: 0 }).box(6.9, 0.14, 6.9, WOOD_D, { p: [0, yy + 0.3, -1.4], shade: 0 });
      m.box(0.2, 2.4, 0.16, IRON, { p: [0, 7.3, 2.05], shade: 0 }).box(1.1, 0.18, 0.18, IRON, { p: [0, 8.2, 2.05], shade: 0 });
      for (const sx of [-1, 1]) m.box(0.2, 1.1, 0.16, IRON, { p: [sx * 0.42, 6.4, 2.05], r: [0, 0, sx * 0.85], shade: 0 }).box(0.7, 4.4, 0.14, pal.banner, { p: [sx * 2.5, 6.9, 1.98], shade: 0.2 });
    } else if (biome === 'storm') {
      // copper bands and down-conductors on the keep, and buttresses braced against the wind
      for (const yy of [4.6, 9.4]) m.box(6.74, 0.3, 6.74, 0xb87340, { p: [0, yy, -1.4], shade: 0 });
      for (const sx of [-1, 1]) {
        for (const zz of [-3.4, 0.6]) m.box(0.8, 6.4, 1.5, STONE_D, { p: [sx * 3.8, 3.0, zz], r: [0, 0, sx * 0.2] });
        m.box(0.16, 9.5, 0.12, 0xd08a50, { p: [sx * 2.5, 6.6, 1.98], shade: 0 }).gem(0.34, 0xa8e4ff, { p: [sx * 2.5, 11.6, 1.98], glow: 2.6, shade: 0 });
      }
    } else if (biome === 'salt') {
      // turquoise tile bands on the keep, and salt grown up around the walls
      for (const yy of [4.9, 9.6]) m.box(6.76, 0.8, 6.76, pal.roof, { p: [0, yy, -1.4], shade: 0 });
      for (let k = 0; k < 14; k++) {
        const a = 0.75 + (k / 14) * PI * 2, q = 9.9 + (k % 3) * 0.5;
        if (Math.cos(a) > 0.86) continue; // keep the gate clear
        m.cone(0.55 + (k % 2) * 0.3, 1.6 + (k % 3) * 0.7, 5, k % 3 ? 0xffffff : 0xffd8e2, { p: [Math.sin(a) * q, 0.7, Math.cos(a) * q], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] });
      }
    } else if (biome === 'cave') {
      // gold bands round the keep and braziers at its corners
      for (const yy of [4.4, 8.2]) m.cyl(3.4, 3.4, 0.24, 4, GOLD, { p: [0, yy, -1.4], r: [0, PI / 4, 0], shade: 0 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(0.4, 0.26, 0.4, 6, IRON, { p: [sx * 3.4, 11.3, sz * 3.4 - 1.4] }).gem(0.3, 0xffb347, { p: [sx * 3.4, 11.8, sz * 3.4 - 1.4], glow: 3, shade: 0 });
    } else if (biome === 'jungle') {
      for (const sx of [-1, 1]) m.box(0.6, 5.5, 0.14, 0x3f8a2f, { p: [sx * 1.9, 7.4, 1.98], shade: 0.2 }).box(0.14, 4.2, 0.6, 0x3f8a2f, { p: [sx * 3.38, 8.0, -2.6], shade: 0.2 });
    }
    // courtyard details
    m.cyl(0.9, 1.0, 0.7, 8, STONE_D, { p: [-4.2, 0.35, 3.6] }).cyl(0.7, 0.7, 0.1, 8, 0x3a6a8a, { p: [-4.2, 0.72, 3.6], shade: 0 });
    m.box(1.6, 1.0, 1.0, WOOD, { p: [4.2, 0.5, 3.8], r: [0, 0.3, 0] }).box(0.9, 0.9, 0.9, WOOD_D, { p: [4.9, 0.45, 2.6], r: [0, 0.8, 0] });

    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);

    // glowing windows
    const win = new Model();
    for (const yy of [3.5, 6.2, 8.6]) {
      for (const xx of [-1.6, 1.6]) {
        win.box(0.55, 1.1, 0.1, 0xffffff, { p: [xx, yy, 1.93], shade: 0 });
        win.box(0.1, 1.1, 0.55, 0xffffff, { p: [-3.33, yy, -1.4 + xx], shade: 0 });
        win.box(0.1, 1.1, 0.55, 0xffffff, { p: [3.33, yy, -1.4 + xx * 0.6], shade: 0 });
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) win.box(0.4, 0.9, 0.1, 0xffffff, { p: [sx * W, 5.6, sz * W + 2.2], shade: 0 });
    if (biome === 'volcano') {
      for (const xx of [-2.6, 0, 2.6]) win.box(0.16, 5 + Math.abs(xx), 0.08, 0xffffff, { p: [xx, 2.6 + Math.abs(xx) * 0.5, 1.93], r: [0, 0, xx * 0.05], shade: 0 });
      for (const sx of [-1, 1]) win.box(0.08, 6, 0.16, 0xffffff, { p: [sx * 3.33, 3.2, -3.4], shade: 0 });
    }
    const glowBy: Record<string, [number, number, number]> = { graveyard: [0.8, 2.4, 1.1], volcano: [3.0, 1.0, 0.25], void: [1.7, 1.2, 3.0], sky: [1.5, 2.1, 2.8], mountain: [2.6, 1.9, 0.9], cave: [3.0, 1.5, 0.4] };
    const wc = glowBy[biome] ?? [2.6, 1.7, 0.7];
    const wm = new THREE.Mesh(win.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(wc[0], wc[1], wc[2]) }));
    g.add(wm);

    this.group.add(g);
    this.gatePos.set(0, 1.5, W + 3).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw).add(g.position);
    this.castleTop.set(c.x, c.y + 10, c.z);

    const light = new THREE.PointLight(0xffb060, 30, 26, 1.6);
    light.position.copy(this.gatePos).y += 2.5;
    this.group.add(light);
    this.lights.push(light);
  }

  private addFlag(parent: THREE.Object3D, x: number, y: number, z: number, s: number) {
    const geo = new Model().poly([[0, 0, 0], [1.5, -0.12, 0], [1.2, -0.42, 0], [1.5, -0.72, 0], [0, -0.84, 0]], this.pal.banner, { shade: 0.3 }).build();
    const mesh = new THREE.Mesh(geo, MAT);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(s);
    mesh.castShadow = true;
    parent.add(mesh);
    this.flags.push(mesh);
  }

  private buildPortal() {
    const s = this.map.spawn;
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    const D = 0x3a3340, D2 = 0x2a2530;
    const m = new Model()
      .box(1.3, 6.2, 1.4, D, { p: [-3.0, 3.0, 0], r: [0, 0, 0.06] })
      .box(1.3, 6.2, 1.4, D, { p: [3.0, 3.0, 0], r: [0, 0, -0.06] })
      .box(7.8, 1.2, 1.6, D2, { p: [0, 6.5, 0] })
      .box(2.0, 0.8, 1.8, D, { p: [0, 7.3, 0] })
      .cone(0.45, 1.8, 5, D2, { p: [-3.4, 7.7, 0], r: [0, 0, 0.35] })
      .cone(0.45, 1.8, 5, D2, { p: [3.4, 7.7, 0], r: [0, 0, -0.35] })
      .cone(0.35, 1.4, 5, D2, { p: [0, 8.3, 0] })
      .box(1.9, 0.5, 2.0, D2, { p: [-3.0, 0.15, 0] })
      .box(1.9, 0.5, 2.0, D2, { p: [3.0, 0.15, 0] });
    for (const sx of [-1, 1]) {
      m.add(new THREE.DodecahedronGeometry(1.3, 0), D2, { p: [sx * 5.2, 0.5, -0.8], s: [1, 0.8, 1] });
      m.add(new THREE.DodecahedronGeometry(0.8, 0), D, { p: [sx * 4.6, 0.3, 1.6] });
      m.gem(0.28, 0xc77dff, { p: [sx * 3.0, 4.6, 0.75], glow: 5, shade: 0 });
    }
    const mesh = new THREE.Mesh(m.build(), MAT);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.55, 28),
      new THREE.ShaderMaterial({
        uniforms: { uTime: this.waterTime },
        transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          void main(){ vec2 p=vUv-0.5; float r=length(p)*2.; float a=atan(p.y,p.x);
            float sw=sin(a*3.+r*9.-uTime*3.)*0.5+0.5; float core=smoothstep(1.,0.,r);
            vec3 c=mix(vec3(0.35,0.08,0.8),vec3(1.4,0.5,2.2),sw*core);
            gl_FragColor=vec4(c*(0.6+core*1.6), (0.35+0.65*sw)*smoothstep(1.,0.75,r)); }`,
      }),
    );
    disc.position.y = 3.2;
    disc.scale.set(1, 1.18, 1);
    g.add(disc);
    this.portalDisc = disc;
    this.group.add(g);
    this.portalPos.set(s.x, s.y + 3.2, s.z);
    const light = new THREE.PointLight(0xb060ff, 40, 28, 1.6);
    light.position.set(s.x, s.y + 4, s.z);
    this.group.add(light);
    this.lights.push(light);
  }

  private buildTorches() {
    const geo = new THREE.ConeGeometry(0.2, 0.6, 5);
    this.flames = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.5, 0.35) }), Math.max(1, this.torches.length));
    this.torches.forEach((t, i) => {
      _m.compose(_p.copy(t), _q.identity(), _s.set(1, 1, 1));
      this.flames.setMatrixAt(i, _m);
    });
    this.flames.count = this.torches.length;
    this.group.add(this.flames);
  }

  private buildClouds() {
    const r = this.rand;
    const cave = this.map.def.biome === 'cave';
    if (this.map.def.biome === 'void' || cave) {
      // a shell of stars (glow-worms on the cavern roof) instead of clouds: one draw call
      const n = 1400, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, e = Math.asin(r() * 1.1 - 0.25), rad = 620;
        pos[i * 3] = Math.cos(a) * Math.cos(e) * rad; pos[i * 3 + 1] = Math.sin(e) * rad; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * rad;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: cave ? new THREE.Color(0.5, 1.9, 1.7) : new THREE.Color(1.6, 1.7, 2.2), size: cave ? 2.6 : 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
      stars.frustumCulled = false;
      this.clouds.add(stars);
      this.group.add(this.clouds);
      return;
    }
    const mat = new THREE.MeshStandardMaterial({ color: this.pal.cloud, emissive: this.pal.cloud, emissiveIntensity: 0.22, flatShading: true, roughness: 1, fog: false });
    for (let i = 0; i < 16; i++) {
      const m = new Model();
      const n = 4 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) m.ball(5 + r() * 5, 0xffffff, { p: [(k - n / 2) * 6 + r() * 3, r() * 2.5, (r() - 0.5) * 7], s: [1.2, 0.55, 1], shade: 0.3 }, 1);
      const mesh = new THREE.Mesh(m.build(), mat);
      // beyond and above anywhere the camera can go, so a cloud never fills the screen
      const a = r() * Math.PI * 2, rad = 200 + r() * 150;
      mesh.position.set(Math.cos(a) * rad, 78 + r() * 44, Math.sin(a) * rad);
      mesh.rotation.y = r() * 3;
      mesh.scale.setScalar(1 + r() * 1.3);
      this.clouds.add(mesh);
    }
    this.group.add(this.clouds);
  }

  private buildMotes() {
    if (this.map.def.ambient === 'rain') return this.buildRain();
    const kind = this.map.def.ambient, r = this.rand;
    const N = kind === 'snow' ? 1400 : 600, solid = kind === 'snow' || kind === 'leaves';
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (r() - 0.5) * 180;
      pos[i * 3 + 1] = r() * 46;
      pos[i * 3 + 2] = (r() - 0.5) * 180;
      seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const speed = kind === 'snow' ? -3.2 : kind === 'leaves' ? -1.5 : kind === 'embers' ? 2.6 : 0.35;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.moteTime, uColor: { value: new THREE.Color(this.pal.mote) }, uSpeed: { value: speed }, uSize: { value: kind === 'snow' ? 150 : kind === 'leaves' ? 260 : 190 }, uBright: { value: solid ? 1.0 : 2.4 } },
      transparent: true, depthWrite: false, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: `uniform float uTime, uSpeed, uSize; attribute float aSeed; varying float vA;
        void main(){ vec3 p=position; p.y=mod(p.y+uTime*uSpeed*(0.6+aSeed*0.8), 46.0)+0.5;
          p.x+=sin(uTime*0.6+aSeed*40.)*1.6; p.z+=cos(uTime*0.5+aSeed*23.)*1.6;
          vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=uSize*(0.5+aSeed)/max(1.,-mv.z);
          vA=(0.45+0.55*sin(uTime*(1.+aSeed*2.)+aSeed*50.))*smoothstep(46.,38.,p.y)*smoothstep(0.,4.,p.y);
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uBright; varying float vA;
        void main(){ float r=length(gl_PointCoord-0.5)*2.; float a=smoothstep(1.,0.2,r); gl_FragColor=vec4(uColor*uBright, a*vA*0.85); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
  }

  update(time: number, dt: number) {
    this.waterTime.value = WIND.time.value = time;
    this.moteTime.value = time;
    this.clouds.rotation.y += dt * 0.006;
    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i];
      f.rotation.y = Math.sin(time * 2.2 + i * 1.3) * 0.35 + 0.4;
      f.scale.z = f.scale.x;
    }
    if (this.skyBolt) this.updateStorm(dt);
    for (const f of this.movers) f(time);
    for (const s of this.sails) s.rotation.z -= dt * 0.55 * WIND.amp.value;
    if (this.padRings.visible) (this.padRings.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.3 * Math.sin(time * 5);
    for (let i = 0; i < this.torches.length; i++) {
      const t = this.torches[i];
      const s = 0.85 + 0.3 * Math.sin(time * 17 + i * 2.1) * Math.sin(time * 9.3 + i);
      _m.compose(_p.copy(t), _q.identity(), _s.set(s, s * 1.2, s));
      this.flames.setMatrixAt(i, _m);
    }
    this.flames.instanceMatrix.needsUpdate = true;
    this.lights[0].intensity = 28 + 2.5 * Math.sin(time * 3.1) * Math.sin(time * 1.7);
    this.portalDisc.rotation.z = time * 0.3;
  }

  dispose() {
    disposeTree(this.group);
    this.shoreTex?.dispose();
    this.saltTex?.dispose();
    this.group.removeFromParent();
  }
}

export { clamp };

function setStone(biome: LevelMap['def']['biome']) {
  [STONE, STONE_D, STONE_L] = ({
    desert: [0xd9b98a, 0xb8946a, 0xead2a6], jungle: [0x9aa08c, 0x767c6a, 0xb6bba6], mountain: [0xa9a9a6, 0x84858a, 0xc4c6c8],
    canyon: [0xc9906a, 0xa06d4c, 0xdcae8a], graveyard: [0x7c7f8c, 0x5c5f6c, 0x9a9dab], sky: [0xd9dde6, 0xb4bac8, 0xf0f2f6], volcano: [0x6a6062, 0x4a4245, 0x857a7c], void: [0xa8a0d0, 0x8078ac, 0xc8c2ea],
    cave: [0x7e869c, 0x5c6278, 0x9ca4ba], coast: [0xe8e0cc, 0xc4b89c, 0xf6f0e0], forest: [0x77716a, 0x55504b, 0x938c82], salt: [0xe6e2e0, 0xc2bec2, 0xf4f1ee], orchard: [0xd3a08c, 0xa87464, 0xe8c2ae], storm: [0x8490a0, 0x5e6876, 0xa3aebb], ark: [0xd6c9ae, 0xb0a184, 0xece3ce],
  } as const)[biome] as unknown as [number, number, number];
}

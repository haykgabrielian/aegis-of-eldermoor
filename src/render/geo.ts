import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smoothstep } from '../core/util';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export interface Xf {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number] | number;
  /** Strength of the baked bottom-to-top gradient (0 disables). */
  shade?: number;
  /** Brightness multiplier (values above 1 bloom). */
  glow?: number;
}

/**
 * Builds stylised low-poly meshes out of primitives and merges them into a
 * single vertex-coloured geometry, so every model part is one draw call.
 */
export class Model {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color: number, t: Xf = {}): this {
    let geo = g;
    if (g.index) {
      geo = g.toNonIndexed();
      g.dispose();
    }
    geo.deleteAttribute('uv');
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const s = t.s ?? 1;
    const p = t.p ?? [0, 0, 0], r = t.r ?? [0, 0, 0];
    _p.set(p[0], p[1], p[2]);
    _e.set(r[0], r[1], r[2]);
    _q.setFromEuler(_e);
    if (typeof s === 'number') _s.set(s, s, s);
    else _s.set(s[0], s[1], s[2]);
    _m.compose(_p, _q, _s);
    geo.applyMatrix4(_m);

    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const h = Math.max(1e-4, bb.max.y - bb.min.y);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    _c.setHex(color);
    const glow = t.glow ?? 1, shade = t.shade ?? 0.24;
    for (let i = 0; i < pos.count; i++) {
      const k = (pos.getY(i) - bb.min.y) / h;
      const f = (1 - shade + shade * 1.35 * k) * glow;
      col[i * 3] = _c.r * f;
      col[i * 3 + 1] = _c.g * f;
      col[i * 3 + 2] = _c.b * f;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, color: number, t?: Xf) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, t);
  }
  cyl(rTop: number, rBot: number, h: number, seg: number, color: number, t?: Xf) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), color, t);
  }
  cone(r: number, h: number, seg: number, color: number, t?: Xf) {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, t);
  }
  ball(r: number, color: number, t?: Xf, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, t);
  }
  gem(r: number, color: number, t?: Xf) {
    return this.add(new THREE.OctahedronGeometry(r, 0), color, t);
  }
  torus(r: number, tube: number, color: number, t?: Xf, seg = 14) {
    return this.add(new THREE.TorusGeometry(r, tube, 5, seg), color, t);
  }
  /** Double-sided flat polygon (triangle fan) for wings, flags, capes and ears. */
  poly(pts: number[][], color: number, t?: Xf) {
    const v: number[] = [];
    for (let i = 1; i < pts.length - 1; i++) {
      v.push(...pts[0], ...pts[i], ...pts[i + 1]);
      v.push(...pts[0], ...pts[i + 1], ...pts[i]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    g.computeVertexNormals();
    return this.add(g, color, t);
  }

  /** `ao` darkens the model towards the ground (y = 0) over `aoH` units, so it sits on the terrain. */
  build(ao = 0, aoH = 1): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!;
    if (ao > 0) {
      const pos = g.attributes.position, col = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const f = 1 - ao * (1 - smoothstep(0, aoH, pos.getY(i)));
        col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f);
      }
    }
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

/** Shared vertex-colour material used by almost every solid model. */
export const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.0 });
MAT.userData.shared = true;

/** Seconds of wind, and its strength (0 holds plants still for reduced motion). */
export const WIND = { time: { value: 0 }, amp: { value: 1 } };
/** Bends instanced plants in the vertex shader: nothing at the root, most at the top, in gusts that cross the map. */
const sway = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.uniforms.uWind = WIND.time;
  sh.uniforms.uWindAmp = WIND.amp;
  sh.vertexShader = 'uniform float uWind, uWindAmp;\n' + sh.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec2 wr = instanceMatrix[3].xz;
      float wk = uWindAmp * 0.07 * position.y * smoothstep(0.0, 0.5, position.y) / (1.0 + 0.12 * position.y);
      wk *= 0.35 + 0.65 * sin(uWind * 1.3 + wr.x * 0.08 + wr.y * 0.06) + 0.25 * sin(uWind * 3.3 + wr.x * 0.9 + position.x);
      transformed += (vec3(0.85, 0.0, 0.5) * wk) * mat3(instanceMatrix);
    #endif`,
  );
};
/** MAT for plants that move in the wind, and the depth material that makes their shadows move with them. */
export const SWAY = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 });
export const SWAY_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
for (const m of [SWAY, SWAY_DEPTH]) {
  m.userData.shared = true;
  m.onBeforeCompile = sway;
  m.customProgramCacheKey = () => 'sway';
}

export function glowMat(color: number, emissive: number, intensity: number, opacity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity: intensity, flatShading: true, roughness: 0.35, metalness: 0.1,
    transparent: opacity < 1, opacity,
  });
}

export function linearRGB(hex: number): [number, number, number] {
  _c.setHex(hex);
  return [_c.r, _c.g, _c.b];
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    // an instanced mesh owns its matrix and colour buffers; only its own dispose() frees them
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) if (!x.userData.shared) x.dispose();
  });
}

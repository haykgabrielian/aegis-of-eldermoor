import * as THREE from 'three';

const VERT = `attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aSize*uScale/max(0.1,-mv.z), 420.); gl_Position=projectionMatrix*mv; }`;
const FRAG = `varying vec4 vC; void main(){ float r=length(gl_PointCoord-0.5)*2.; float a=smoothstep(1.,0.,r); gl_FragColor=vec4(vC.rgb, vC.a*a*a); }`;
const FRAG_SOFT = `varying vec4 vC; void main(){ float r=length(gl_PointCoord-0.5)*2.; float a=smoothstep(1.,0.25,r); gl_FragColor=vec4(vC.rgb, vC.a*a); }`;

/** One pooled, CPU-simulated point-sprite layer. Dead particles are swap-removed. */
class Layer {
  n = 0;
  readonly pos: Float32Array;
  readonly vel: Float32Array;
  readonly c0: Float32Array;
  readonly c1: Float32Array;
  readonly life: Float32Array;
  readonly max: Float32Array;
  readonly s0: Float32Array;
  readonly s1: Float32Array;
  readonly grav: Float32Array;
  readonly drag: Float32Array;
  readonly bufPos: THREE.BufferAttribute;
  readonly bufCol: THREE.BufferAttribute;
  readonly bufSize: THREE.BufferAttribute;
  readonly points: THREE.Points;
  private uploads: { buf: THREE.BufferAttribute; range: { start: number; count: number } }[];

  constructor(readonly cap: number, additive: boolean, scale: { value: number }) {
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.c0 = new Float32Array(cap * 4);
    this.c1 = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.s0 = new Float32Array(cap);
    this.s1 = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    this.bufPos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.bufCol = new THREE.BufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.bufSize = new THREE.BufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    this.uploads = [this.bufPos, this.bufCol, this.bufSize].map((buf) => ({ buf, range: { start: 0, count: 0 } }));
    geo.setAttribute('position', this.bufPos);
    geo.setAttribute('aColor', this.bufCol);
    geo.setAttribute('aSize', this.bufSize);
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: scale }, vertexShader: VERT, fragmentShader: additive ? FRAG : FRAG_SOFT,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 11 : 10;
  }

  update(dt: number) {
    const { pos, vel, c0, c1, life, max, s0, s1, grav, drag } = this;
    const bp = this.bufPos.array as Float32Array, bc = this.bufCol.array as Float32Array, bs = this.bufSize.array as Float32Array;
    let n = this.n;
    for (let i = 0; i < n; ) {
      life[i] -= dt;
      if (life[i] <= 0) {
        n--;
        if (i !== n) {
          const i3 = i * 3, n3 = n * 3, i4 = i * 4, n4 = n * 4;
          pos[i3] = pos[n3]; pos[i3 + 1] = pos[n3 + 1]; pos[i3 + 2] = pos[n3 + 2];
          vel[i3] = vel[n3]; vel[i3 + 1] = vel[n3 + 1]; vel[i3 + 2] = vel[n3 + 2];
          c1[i3] = c1[n3]; c1[i3 + 1] = c1[n3 + 1]; c1[i3 + 2] = c1[n3 + 2];
          c0[i4] = c0[n4]; c0[i4 + 1] = c0[n4 + 1]; c0[i4 + 2] = c0[n4 + 2]; c0[i4 + 3] = c0[n4 + 3];
          life[i] = life[n]; max[i] = max[n]; s0[i] = s0[n]; s1[i] = s1[n]; grav[i] = grav[n]; drag[i] = drag[n];
        }
        continue;
      }
      const i3 = i * 3, i4 = i * 4;
      const d = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= d;
      vel[i3 + 1] = vel[i3 + 1] * d - grav[i] * dt;
      vel[i3 + 2] *= d;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      const t = 1 - life[i] / max[i];
      bp[i3] = pos[i3]; bp[i3 + 1] = pos[i3 + 1]; bp[i3 + 2] = pos[i3 + 2];
      bc[i4] = c0[i4] + (c1[i3] - c0[i4]) * t;
      bc[i4 + 1] = c0[i4 + 1] + (c1[i3 + 1] - c0[i4 + 1]) * t;
      bc[i4 + 2] = c0[i4 + 2] + (c1[i3 + 2] - c0[i4 + 2]) * t;
      bc[i4 + 3] = c0[i4 + 3] * (1 - t * t) * Math.min(1, t * 12 + 0.25);
      bs[i] = s0[i] + (s1[i] - s0[i]) * t;
      i++;
    }
    this.n = n;
    this.points.geometry.setDrawRange(0, n);
    if (!n) return;
    // send only the live particles to the GPU, reusing one range object per buffer
    for (const u of this.uploads) {
      u.range.count = n * u.buf.itemSize;
      u.buf.updateRanges.length = 0;
      u.buf.updateRanges.push(u.range);
      u.buf.needsUpdate = true;
    }
  }
}

export type RGB = readonly [number, number, number];

/** Pooled particle system with an additive (glow) and an alpha (smoke) layer. */
export class Particles {
  readonly group = new THREE.Group();
  private glow: Layer;
  private smoke: Layer;

  constructor(scale: { value: number }) {
    this.glow = new Layer(7000, true, scale);
    this.smoke = new Layer(2500, false, scale);
    this.group.add(this.smoke.points, this.glow.points);
  }

  emit(
    additive: boolean, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number, c0: RGB, c1: RGB, alpha = 1, grav = 0, drag = 0,
  ) {
    const L = additive ? this.glow : this.smoke;
    if (L.n >= L.cap) return;
    const i = L.n++, i3 = i * 3, i4 = i * 4;
    L.pos[i3] = x; L.pos[i3 + 1] = y; L.pos[i3 + 2] = z;
    L.vel[i3] = vx; L.vel[i3 + 1] = vy; L.vel[i3 + 2] = vz;
    L.c0[i4] = c0[0]; L.c0[i4 + 1] = c0[1]; L.c0[i4 + 2] = c0[2]; L.c0[i4 + 3] = alpha;
    L.c1[i3] = c1[0]; L.c1[i3 + 1] = c1[1]; L.c1[i3 + 2] = c1[2];
    L.life[i] = L.max[i] = life;
    L.s0[i] = s0; L.s1[i] = s1; L.grav[i] = grav; L.drag[i] = drag;
  }

  update(dt: number) {
    this.glow.update(dt);
    this.smoke.update(dt);
  }
  clear() {
    this.glow.n = this.smoke.n = 0;
  }
  get count() {
    return this.glow.n + this.smoke.n;
  }
}

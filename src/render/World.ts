import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Palette } from '../config/levels';

/** Half-width of the ground area shadows can ever cover, in world units seen from the sun. */
export const SHADOW_HALF = 92;

/** The two axes of the shadow map in world space, for sunlight arriving from direction `d`. */
export function sunAxes(d: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3) {
  right.set(0, 1, 0).cross(d).normalize();
  up.copy(d).cross(right);
}

export type ShadowQuality = 'off' | 'low' | 'high';

/** Owns the renderer, scene, camera, lighting, sky and post-processing. */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1600);
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sky: THREE.Mesh;
  private skyUniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  };
  /** Pixels per world unit at distance 1, used for point sprite sizing. */
  pointScale = { value: 1 };
  /** Fraction of the display's pixel ratio actually rendered; lowered automatically on slow GPUs. */
  renderScale = 1;
  adaptive = true;
  private adaptiveWanted = true;
  private fAcc = 0;
  private fN = 0;
  private fStable = 0;
  private scaleCeil = 1;
  private lastAvg = 0;
  private lastDrop = false;
  /** Shadow map size the player asked for, and how many halvings a slow GPU has cost it. */
  private shadowWanted = 2048;
  private shadowDrop = 0;
  private _v = new THREE.Vector3();
  private sunDir = new THREE.Vector3(0, 1, 0);
  private sunRight = new THREE.Vector3(1, 0, 0);
  private sunUp = new THREE.Vector3(0, 0, 1);
  private shadowHalf = SHADOW_HALF;
  /** Fastest average frame interval seen: tells a high-refresh display from a 60 Hz one. */
  private bestAvg = 1000;

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;

    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const sc = s.shadow.camera;
    sc.left = sc.bottom = -SHADOW_HALF;
    sc.right = sc.top = SHADOW_HALF;
    sc.near = 20;
    sc.far = 380;
    s.shadow.bias = -0.0005;
    s.shadow.normalBias = 0.35;
    this.scene.add(s, s.target, this.hemi);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyUniforms,
        vertexShader: 'varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform vec3 uTop,uHorizon,uSun,uSunDir; varying vec3 vDir;
          void main(){ vec3 d=normalize(vDir); float h=clamp(d.y,0.,1.);
            vec3 c=mix(uHorizon,uTop,pow(h,0.55));
            c=mix(c,uHorizon*0.9,smoothstep(0.,-0.25,d.y));
            float s=max(dot(d,normalize(uSunDir)),0.);
            c+=uSun*(pow(s,350.)*6.+pow(s,24.)*0.35+pow(s,4.)*0.12);
            gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    // at 2x pixel density 2 samples already resolve finer than 4 samples at 1x, at half the fill cost
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: window.devicePixelRatio >= 1.75 ? 2 : 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 1.15);
    // bloom is a blur: on dense displays half the resolution looks the same and costs far less
    const full = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => (w > 2200 ? full(Math.round(w / 2), Math.round(h / 2)) : full(w, h));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.resize();
    window.addEventListener('resize', this.resize);
  }

  resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * this.renderScale);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pointScale.value = (h * this.renderer.getPixelRatio() * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
  };

  applyPalette(p: Palette) {
    this.skyUniforms.uTop.value.setHex(p.skyTop);
    this.skyUniforms.uHorizon.value.setHex(p.skyHorizon);
    this.skyUniforms.uSun.value.setHex(p.sun);
    const d = this._v.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]).normalize();
    this.skyUniforms.uSunDir.value.copy(d);
    this.sun.color.setHex(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.sunDir.copy(d);
    sunAxes(d, this.sunRight, this.sunUp);
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);
    this.renderer.toneMappingExposure = p.exposure;
  }

  private lit = 0;
  /** Distant lightning: lifts the light from the sky by `f` (0-1) and lets it fall back. */
  flash(f: number, p: Palette) {
    if (f === this.lit) return;
    this.lit = f;
    this.hemi.intensity = p.hemiIntensity * (1 + f * 0.75);
    this.skyUniforms.uHorizon.value.setHex(p.skyHorizon).multiplyScalar(1 + f * 0.5);
  }

  setShadows(q: ShadowQuality) {
    this.sun.castShadow = q !== 'off';
    this.shadowWanted = q === 'high' ? 4096 : 2048;
    this.applyShadowSize();
  }
  private applyShadowSize() {
    const size = Math.max(1024, this.shadowWanted >> this.shadowDrop);
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }
  setAdaptive(on: boolean) {
    if (on === this.adaptiveWanted) return;
    this.adaptiveWanted = this.adaptive = on;
    this.fAcc = this.fN = this.fStable = 0;
    this.bestAvg = 1000;
    this.scaleCeil = 1;
    this.lastDrop = false;
    if (this.shadowDrop) {
      this.shadowDrop = 0;
      this.applyShadowSize();
    }
    if (this.renderScale !== 1) {
      this.renderScale = 1;
      this.resize();
    }
  }

  /**
   * Dynamic resolution: feed the real frame interval. When the average falls below ~56 FPS
   * (~75 on a display that has shown it can go faster) the internal resolution steps down; after a
   * long steady stretch it tries stepping back up once.
   */
  frame(ms: number) {
    if (!this.adaptive || ms > 100) return; // ignore tab switches and hitches
    this.fAcc += ms;
    if (++this.fN < 90) return;
    const avg = this.fAcc / this.fN;
    this.fAcc = this.fN = 0;
    this.bestAvg = Math.min(this.bestAvg, avg);
    const limit = this.bestAvg < 12 ? 13.4 : 17.8;
    if (this.lastDrop) {
      this.lastDrop = false;
      // a drop that bought nothing means the GPU is not the limit (e.g. a 30 Hz cap): undo it and stop
      if (avg > this.lastAvg * 0.95) {
        this.renderScale = Math.min(1, this.renderScale / 0.85);
        // still at 60: the browser has capped a fast display (energy saver), so aim for 60 from here on
        if (avg < 17.8) this.bestAvg = avg;
        else this.adaptive = false;
        this.resize();
        return;
      }
    }
    if (avg > limit && this.renderScale > 0.56) {
      this.scaleCeil = this.renderScale * 0.999;
      this.renderScale = Math.max(0.55, this.renderScale * 0.85);
      this.lastAvg = avg;
      this.lastDrop = true;
      this.fStable = 0;
      this.resize();
    } else if (avg > limit && this.shadowDrop < 2 && this.sun.castShadow && this.shadowWanted >> this.shadowDrop > 1024) {
      // resolution is at its floor and the frame is still slow: the shadow pass is the next biggest cost
      this.shadowDrop++;
      this.applyShadowSize();
    } else if (avg < limit - 0.6 && ++this.fStable >= 14 && this.renderScale / 0.85 < this.scaleCeil) {
      this.fStable = 0;
      this.renderScale = Math.min(1, this.renderScale / 0.85);
      this.resize();
    }
  }
  setBloom(on: boolean) {
    this.bloom.enabled = on;
  }

  /** World position to CSS pixels; returns false when behind the camera. */
  project(p: THREE.Vector3, out: { x: number; y: number }): boolean {
    const v = this._v.copy(p).project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    return v.z < 1 && v.z > -1;
  }

  /**
   * Fits the shadow map to the ground the camera can see, so shadows sharpen as the player zooms in.
   * The size moves in steps and the centre in whole texels, which keeps shadow edges from crawling.
   */
  private fitShadow() {
    const s = this.sun;
    if (!s.castShadow) return;
    const cam = this.camera, R = this.sunRight, U = this.sunUp;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, ey = cam.position.y;
    const tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * cam.aspect;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 49; i++) {
      const nx = ((i % 7) / 3 - 1) * th, ny = (Math.floor(i / 7) / 3 - 1) * tv;
      const dx = e[0] * nx + e[4] * ny - e[8], dy = e[1] * nx + e[5] * ny - e[9], dz = e[2] * nx + e[6] * ny - e[10];
      // where this line of sight meets the lowest ground and the tallest things standing on it
      for (let k = 0; k < 2; k++) {
        const plane = k ? 16 : -3;
        const t = ey <= plane ? 0 : dy < -1e-4 ? Math.min(260, (plane - ey) / dy) : 260;
        const v = this._v.set(cam.position.x + dx * t, Math.min(ey, plane), cam.position.z + dz * t);
        const lx = Math.max(-SHADOW_HALF, Math.min(SHADOW_HALF, v.dot(R))), ly = Math.max(-SHADOW_HALF, Math.min(SHADOW_HALF, v.dot(U)));
        if (lx < x0) x0 = lx;
        if (lx > x1) x1 = lx;
        if (ly < y0) y0 = ly;
        if (ly > y1) y1 = ly;
      }
    }
    const need = Math.min(SHADOW_HALF, Math.max(16, Math.max(x1 - x0, y1 - y0) / 2 + 2));
    if (need > this.shadowHalf || need < this.shadowHalf * 0.7) {
      const h = (this.shadowHalf = SHADOW_HALF * Math.pow(0.85, Math.floor(Math.log(need / SHADOW_HALF) / Math.log(0.85) + 1e-6)));
      const sc = s.shadow.camera;
      sc.left = sc.bottom = -h;
      sc.right = sc.top = h;
      sc.updateProjectionMatrix();
      // smaller texels need less offset, so shadows also start closer to the foot of what casts them
      const k = h / SHADOW_HALF;
      s.shadow.normalBias = Math.max(0.08, 0.35 * k);
      s.shadow.bias = -0.0005 * Math.max(0.35, k);
    }
    const texel = (2 * this.shadowHalf) / s.shadow.mapSize.x;
    const cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel;
    s.target.position.set(0, 0, 0).addScaledVector(R, cx).addScaledVector(U, cy);
    s.position.copy(s.target.position).addScaledVector(this.sunDir, 190);
  }

  render() {
    this.fitShadow();
    this.sky.position.copy(this.camera.position);
    this.composer.render();
  }
}

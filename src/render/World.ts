import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Palette } from '../config/levels';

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
    sc.left = -92;
    sc.right = 92;
    sc.top = 92;
    sc.bottom = -92;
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
    this.sun.position.copy(d).multiplyScalar(190);
    this.sun.target.position.set(0, 0, 0);
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);
    this.renderer.toneMappingExposure = p.exposure;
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
   * Dynamic resolution: feed the real frame interval. When the average falls below ~51 FPS the
   * internal resolution steps down; after a long steady stretch it tries stepping back up once.
   */
  frame(ms: number) {
    if (!this.adaptive || ms > 100) return; // ignore tab switches and hitches
    this.fAcc += ms;
    if (++this.fN < 90) return;
    const avg = this.fAcc / this.fN;
    this.fAcc = this.fN = 0;
    if (this.lastDrop) {
      this.lastDrop = false;
      // a drop that bought nothing means the GPU is not the limit (e.g. a 30 Hz cap): undo it and stop
      if (avg > this.lastAvg * 0.95) {
        this.renderScale = Math.min(1, this.renderScale / 0.85);
        this.adaptive = false;
        this.resize();
        return;
      }
    }
    if (avg > 19.5 && this.renderScale > 0.56) {
      this.scaleCeil = this.renderScale * 0.999;
      this.renderScale = Math.max(0.55, this.renderScale * 0.85);
      this.lastAvg = avg;
      this.lastDrop = true;
      this.fStable = 0;
      this.resize();
    } else if (avg > 19.5 && this.shadowDrop < 2 && this.sun.castShadow && this.shadowWanted >> this.shadowDrop > 1024) {
      // resolution is at its floor and the frame is still slow: the shadow pass is the next biggest cost
      this.shadowDrop++;
      this.applyShadowSize();
    } else if (avg < 17.6 && ++this.fStable >= 14 && this.renderScale / 0.85 < this.scaleCeil) {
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

  render() {
    this.sky.position.copy(this.camera.position);
    this.composer.render();
  }
}

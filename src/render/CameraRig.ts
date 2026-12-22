import * as THREE from 'three';
import { clamp, lerp } from '../core/util';

/** `h` is the height the camera looks at: ground level unless a shot frames something tall. */
export interface View { x: number; z: number; yaw: number; pitch: number; dist: number; h?: number }
const LOOK_H = 2.5;
interface Shot { view: View; dur: number; hold: number }

/** Furthest the camera's eye may be from the middle of the map; the land ends at 155. */
const EYE_R = 132;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Orbit camera: left-drag pans, right-drag rotates, wheel zooms, plus
 * WASD/arrow panning and Q/E rotation. Also plays scripted cinematic shots.
 */
export class CameraRig {
  readonly cur: View = { x: 0, z: 0, yaw: 0.6, pitch: 0.9, dist: 90 };
  readonly goal: View = { x: 0, z: 0, yaw: 0.6, pitch: 0.9, dist: 90 };
  enabled = false;
  autoOrbit = false;
  /** Furthest the player may zoom out, and the box the look-at point must stay inside: both set per realm. */
  maxDist = 140;
  bounds: [number, number, number, number] = [-80, 80, -80, 80];
  /** The realm's full view. Panning range narrows towards it as the player zooms out. */
  home = { x: 0, z: 0, dist: 104 };
  heightAt: (x: number, z: number) => number = () => 0;
  onClick: (ray: THREE.Ray, button: number, shift: boolean) => void = () => {};
  onHover: (ray: THREE.Ray) => void = () => {};
  onCinematicEnd: (() => void) | null = null;

  private shots: Shot[] = [];
  private from: View | null = null;
  private shotT = 0;
  private keys = new Set<string>();
  private drag: { button: number; x: number; y: number; moved: number } | null = null;
  private ray = new THREE.Ray();
  private ndc = new THREE.Vector2();
  private rc = new THREE.Raycaster();
  private lastMove = { x: 0, y: 0, valid: false };

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement) {
    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.skipCinematic();
      this.drag = { button: e.button, x: e.clientX, y: e.clientY, moved: 0 };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      this.lastMove.x = e.clientX;
      this.lastMove.y = e.clientY;
      this.lastMove.valid = true;
      const d = this.drag;
      if (!d || !this.enabled) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.moved < 5) return;
      const g = this.goal;
      if (d.button === 0) {
        const k = g.dist * 0.00125;
        const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw);
        g.x -= (dx * cy + dy * sy) * k;
        g.z -= (-dx * sy + dy * cy) * k;
        this.clampGoal();
      } else {
        g.yaw -= dx * 0.0055;
        g.pitch = clamp(g.pitch + dy * 0.004, 0.28, 1.42);
      }
    });
    const up = (e: PointerEvent) => {
      const d = this.drag;
      this.drag = null;
      if (!d || !this.enabled) return;
      if (d.moved < 5) this.onClick(this.getRay(e.clientX, e.clientY), d.button, e.shiftKey);
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', () => (this.drag = null));
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        this.skipCinematic();
        this.goal.dist = clamp(this.goal.dist * Math.exp(e.deltaY * 0.0011), 16, this.maxDist);
        this.clampGoal();
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  getRay(cx: number, cy: number): THREE.Ray {
    this.ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    this.rc.setFromCamera(this.ndc, this.camera);
    return this.ray.copy(this.rc.ray);
  }

  private clampGoal() {
    // zoomed in, the whole realm and its surroundings can be reached; pulled right back, about half of that
    const b = this.bounds, h = this.home, s = clamp(1 - (this.goal.dist - 30) / (h.dist * 1.4 - 30), 0.45, 1);
    this.goal.x = clamp(this.goal.x, lerp(h.x, b[0], s), lerp(h.x, b[1], s));
    this.goal.z = clamp(this.goal.z, lerp(h.z, b[2], s), lerp(h.z, b[3], s));
  }

  /**
   * The view that frames a set of ground points from the given angle. Solved by projecting the points
   * and nudging the look-at point and distance until they fill `margin` of the window, because
   * perspective makes the near side larger than the far side and a flat estimate cuts it off.
   */
  fit(pts: [number, number][], yaw: number, pitch: number, margin = 0.7): View {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const tv = Math.tan((this.camera.fov * Math.PI) / 360), th = tv * this.camera.aspect;
    let x = 0, z = 0, dist = 100;
    for (const q of pts) { x += q[0] / pts.length; z += q[1] / pts.length; }
    for (let it = 0; it < 14; it++) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const [qx, qz] of pts) {
        const vx = qx - x - sy * cp * dist, vy = -sp * dist, vz = qz - z - cy * cp * dist;
        const d = -(vx * sy * cp + vy * sp + vz * cy * cp);
        const a = (vx * cy - vz * sy) / (d * th), b = (-vx * sy * sp + vy * cp - vz * cy * sp) / (d * tv);
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, right = am * dist * th, away = (bm * dist * tv) / sp;
      x += cy * right - sy * away;
      z += -sy * right - cy * away;
      dist = clamp(dist * clamp(Math.max(a1 - a0, b1 - b0) / 2 / margin, 0.6, 1.6), 50, 170);
    }
    return { x, z, yaw, pitch, dist };
  }

  get cinematic() {
    return this.shots.length > 0;
  }

  /** Queue scripted shots. Each eases from the current view over `dur`, then holds. */
  play(shots: { view: View; dur: number; hold?: number }[], onEnd?: () => void) {
    this.shots = shots.map((s) => ({ view: s.view, dur: s.dur, hold: s.hold ?? 0 }));
    this.from = { ...this.cur };
    this.shotT = 0;
    this.onCinematicEnd = onEnd ?? null;
  }

  skipCinematic() {
    if (!this.shots.length) return;
    const last = this.shots[this.shots.length - 1].view;
    Object.assign(this.goal, last);
    this.goal.h = last.h ?? LOOK_H;
    this.goal.yaw = this.cur.yaw + angDiff(this.cur.yaw, last.yaw);
    this.shots = [];
    const cb = this.onCinematicEnd;
    this.onCinematicEnd = null;
    cb?.();
  }

  setView(v: View, instant = false) {
    Object.assign(this.goal, v);
    this.goal.h = v.h ?? LOOK_H;
    if (instant) Object.assign(this.cur, this.goal);
  }

  focus(x: number, z: number, dist?: number) {
    this.goal.x = x;
    this.goal.z = z;
    if (dist) this.goal.dist = Math.min(this.goal.dist, dist);
    this.clampGoal();
  }

  update(dt: number, shake: number, time: number) {
    const c = this.cur, g = this.goal;
    if (this.shots.length) {
      const s = this.shots[0], f = this.from!;
      this.shotT += dt;
      const k = ease(clamp(this.shotT / s.dur, 0, 1));
      c.x = lerp(f.x, s.view.x, k);
      c.z = lerp(f.z, s.view.z, k);
      c.yaw = f.yaw + angDiff(f.yaw, s.view.yaw) * k;
      c.pitch = lerp(f.pitch, s.view.pitch, k);
      c.dist = lerp(f.dist, s.view.dist, k);
      c.h = lerp(f.h ?? LOOK_H, s.view.h ?? LOOK_H, k);
      Object.assign(g, c);
      if (this.shotT >= s.dur + s.hold) {
        this.shots.shift();
        this.from = { ...c };
        this.shotT = 0;
        if (!this.shots.length) {
          const cb = this.onCinematicEnd;
          this.onCinematicEnd = null;
          cb?.();
        }
      }
    } else {
      if (this.enabled) {
        const k = this.keys, sp = g.dist * 0.9 * dt;
        let mx = 0, mz = 0;
        if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
        if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
        if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
        if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
        if (mx || mz) {
          const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw);
          g.x += (mx * cy + mz * sy) * sp;
          g.z += (-mx * sy + mz * cy) * sp;
          this.clampGoal();
        }
        if (k.has('KeyQ')) g.yaw += dt * 1.5;
        if (k.has('KeyE')) g.yaw -= dt * 1.5;
        if (k.has('Equal') || k.has('NumpadAdd')) g.dist = clamp(g.dist * (1 - dt * 1.4), 16, this.maxDist);
        if (k.has('Minus') || k.has('NumpadSubtract')) { g.dist = clamp(g.dist * (1 + dt * 1.4), 16, this.maxDist); this.clampGoal(); }
      }
      if (this.autoOrbit) g.yaw += dt * 0.045;
      const a = 1 - Math.exp(-dt * 9);
      c.x = lerp(c.x, g.x, a);
      c.z = lerp(c.z, g.z, a);
      c.yaw = lerp(c.yaw, g.yaw, a);
      c.pitch = lerp(c.pitch, g.pitch, a);
      c.dist = lerp(c.dist, g.dist, a);
      c.h = lerp(c.h ?? LOOK_H, g.h ?? LOOK_H, a);
    }

    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const ty = c.h ?? LOOK_H;
    let px = c.x + Math.sin(c.yaw) * cp * c.dist, py = ty + sp * c.dist, pz = c.z + Math.cos(c.yaw) * cp * c.dist;
    // The player may look at any part of the map, but the eye itself never leaves the world: near
    // the rim the camera slides in closer instead of backing out past the land and under the clouds.
    const eye = Math.hypot(px, pz);
    if (eye > EYE_R) {
      const ox = px - c.x, oz = pz - c.z, a = ox * ox + oz * oz, b = c.x * ox + c.z * oz, cc = c.x * c.x + c.z * c.z - EYE_R * EYE_R;
      const k = clamp((-b + Math.sqrt(Math.max(0, b * b - a * cc))) / a, 0.12, 1);
      px = c.x + ox * k; pz = c.z + oz * k; py = ty + sp * c.dist * k;
    }
    const ground = this.heightAt(px, pz) + 2.5;
    if (py < ground) py = ground;
    // lift the eye over any ridge between it and what it looks at, so a mountain never fills the view
    for (let i = 1; i <= 8; i++) {
      const t = i * 0.075, need = (this.heightAt(lerp(px, c.x, t), lerp(pz, c.z, t)) + 3 - ty * t) / (1 - t);
      if (need > py) py = need;
    }
    if (shake > 0) {
      const s = shake * shake * 0.9;
      px += Math.sin(time * 71) * s;
      py += Math.sin(time * 83 + 1) * s;
      pz += Math.sin(time * 67 + 2) * s;
    }
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(c.x, ty, c.z);

    if (this.lastMove.valid && this.enabled && !this.drag) this.onHover(this.getRay(this.lastMove.x, this.lastMove.y));
  }
}

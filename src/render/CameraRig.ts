import * as THREE from 'three';
import { clamp, lerp } from '../core/util';

export interface View { x: number; z: number; yaw: number; pitch: number; dist: number }
interface Shot { view: View; dur: number; hold: number }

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
        this.goal.dist = clamp(this.goal.dist * Math.exp(e.deltaY * 0.0011), 16, 140);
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
    this.goal.x = clamp(this.goal.x, -80, 80);
    this.goal.z = clamp(this.goal.z, -80, 80);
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
    this.goal.yaw = this.cur.yaw + angDiff(this.cur.yaw, last.yaw);
    this.shots = [];
    const cb = this.onCinematicEnd;
    this.onCinematicEnd = null;
    cb?.();
  }

  setView(v: View, instant = false) {
    Object.assign(this.goal, v);
    if (instant) Object.assign(this.cur, v);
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
        if (k.has('Equal') || k.has('NumpadAdd')) g.dist = clamp(g.dist * (1 - dt * 1.4), 16, 140);
        if (k.has('Minus') || k.has('NumpadSubtract')) g.dist = clamp(g.dist * (1 + dt * 1.4), 16, 140);
      }
      if (this.autoOrbit) g.yaw += dt * 0.045;
      const a = 1 - Math.exp(-dt * 9);
      c.x = lerp(c.x, g.x, a);
      c.z = lerp(c.z, g.z, a);
      c.yaw = lerp(c.yaw, g.yaw, a);
      c.pitch = lerp(c.pitch, g.pitch, a);
      c.dist = lerp(c.dist, g.dist, a);
    }

    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const ty = 2.5;
    let px = c.x + Math.sin(c.yaw) * cp * c.dist, py = ty + sp * c.dist, pz = c.z + Math.cos(c.yaw) * cp * c.dist;
    const ground = this.heightAt(px, pz) + 2.5;
    if (py < ground) py = ground;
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

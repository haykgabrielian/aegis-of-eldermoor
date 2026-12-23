import * as THREE from 'three';
import { Model, MAT, glowMat } from '../render/geo';
import { C } from '../render/Fx';
import type { TowerLevel } from '../config/towers';
import type { Enemy } from './Enemies';
import type { Tower } from './Towers';
import type { Game } from './Game';

export type ProjKind = 'arrow' | 'shell' | 'frost' | 'orb' | 'flask';

class Projectile {
  active = false;
  target: Enemy | null = null;
  /** The target's id at launch: enemies are pooled, so the same object can come back as another enemy. */
  targetId = 0;
  tower: Tower | null = null;
  stats!: TowerLevel;
  level = 1;
  dmg = 0;
  pierce = false;
  // start, aim and current
  sx = 0; sy = 0; sz = 0;
  tx = 0; ty = 0; tz = 0;
  x = 0; y = 0; z = 0;
  t = 0;
  dur = 1;
  arc = 0;
  seed = 0;
  // how it is drawn
  readonly at = new THREE.Vector3();
  readonly rot = new THREE.Quaternion();
  scale = 1;
  spin = 0;
  constructor(readonly kind: ProjKind) {}

  /** The enemy this was fired at, or null once that enemy is gone. */
  get live(): Enemy | null {
    const e = this.target;
    return e && e.alive && e.id === this.targetId ? e : null;
  }
}

interface Zone { x: number; y: number; z: number; r: number; t: number; tick: number; dps: number; time: number; slow: boolean; src: Tower | null }

const SPEED: Record<ProjKind, number> = { arrow: 52, shell: 0, frost: 30, orb: 21, flask: 0 };
const KINDS = Object.keys(SPEED) as ProjKind[];
/** Most missiles of one kind drawn at once; any beyond that still fly and hit. */
const CAP = 256;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);

/** Pooled projectiles, drawn with one instanced mesh per kind, and lingering poison zones. */
export class ProjectileSystem {
  readonly group = new THREE.Group();
  private pools: Record<ProjKind, Projectile[]> = { arrow: [], shell: [], frost: [], orb: [], flask: [] };
  private active: Projectile[] = [];
  private zones: Zone[] = [];
  private meshes = {} as Record<ProjKind, THREE.InstancedMesh>;
  private ranges = {} as Record<ProjKind, { start: number; count: number }>;

  constructor(private game: Game) {
    const mk = (m: Model) => {
      const g = m.build();
      g.userData.shared = true;
      return g;
    };
    const geos: Record<ProjKind, THREE.BufferGeometry> = {
      arrow: mk(new Model().box(0.06, 0.06, 1.25, 0xe8dcc0, { p: [0, 0, -0.3], shade: 0 }).cone(0.1, 0.34, 4, 0xcfd4da, { p: [0, 0, 0.45], r: [Math.PI / 2, 0, 0], shade: 0 }).box(0.22, 0.02, 0.3, 0xc93b3b, { p: [0, 0, -0.85], shade: 0 }).box(0.02, 0.22, 0.3, 0xc93b3b, { p: [0, 0, -0.85], shade: 0 })),
      shell: mk(new Model().ball(0.32, 0x1c1e22, {}, 1)),
      frost: mk(new Model().gem(0.26, 0xffffff, { s: [0.8, 0.8, 2.2], shade: 0 })),
      orb: mk(new Model().ball(0.34, 0xffffff, { shade: 0 }, 1)),
      flask: mk(new Model().ball(0.27, 0xffffff, { shade: 0 }, 1).cyl(0.08, 0.1, 0.22, 6, 0xffffff, { p: [0, 0.3, 0], shade: 0 })),
    };
    const share = <T extends THREE.Material>(m: T) => {
      m.userData.shared = true;
      return m;
    };
    const mats: Record<ProjKind, THREE.Material> = {
      arrow: MAT,
      shell: MAT,
      frost: share(glowMat(0xbfeeff, 0x4fc0ff, 3)),
      orb: share(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.4, 4.2) })),
      flask: share(glowMat(0x9dff4a, 0x58e010, 2.4)),
    };
    for (const k of KINDS) {
      const m = (this.meshes[k] = new THREE.InstancedMesh(geos[k], mats[k], CAP));
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = k === 'shell' || k === 'flask';
      m.frustumCulled = false;
      m.visible = false;
      m.count = 0;
      this.ranges[k] = { start: 0, count: 0 };
      this.group.add(m);
    }
  }

  private get(kind: ProjKind): Projectile {
    let p = this.pools[kind].pop();
    if (!p) p = new Projectile(kind);
    p.active = true;
    p.scale = 1;
    p.t = 0;
    p.seed = Math.random() * 6.28;
    this.active.push(p);
    return p;
  }

  /** Homing shot (arrow, frost shard, magic orb). */
  fireHoming(kind: ProjKind, tower: Tower, x: number, y: number, z: number, target: Enemy, dmg: number, pierce = false) {
    const p = this.get(kind);
    p.tower = tower;
    p.stats = tower.stats;
    p.level = tower.level;
    p.target = target;
    p.targetId = target.id;
    p.dmg = dmg;
    p.pierce = pierce;
    p.x = p.sx = x; p.y = p.sy = y; p.z = p.sz = z;
    p.tx = target.pos.x; p.ty = target.aimY; p.tz = target.pos.z;
    p.at.set(x, y, z);
  }

  /** Lobbed shot that lands where the target is predicted to be. */
  fireLob(kind: ProjKind, tower: Tower, x: number, y: number, z: number, target: Enemy, dmg: number) {
    const p = this.get(kind);
    const map = this.game.map;
    p.tower = tower;
    p.stats = tower.stats;
    p.level = tower.level;
    p.target = null;
    p.dmg = dmg;
    const d0 = Math.hypot(target.pos.x - x, target.pos.z - z);
    p.dur = Math.min(1.25, Math.max(0.45, d0 / (kind === 'shell' ? 20 : 17)));
    let sp = target.def.speed * target.speedJit * (1 - target.slow);
    if (target.freeze > 0 || target.stagger > 0) sp = 0;
    map.pathPos(Math.min(target.dist + sp * p.dur, map.routes[target.route].length), target.lateral, _v, target.route);
    p.sx = p.x = x; p.sy = p.y = y; p.sz = p.z = z;
    p.tx = _v.x; p.ty = _v.y + 0.1; p.tz = _v.z;
    p.arc = 2.2 + d0 * 0.2;
    p.at.set(x, y, z);
  }

  update(dt: number) {
    const g = this.game, fx = g.fx, P = g.particles;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      let done = false;
      if (p.kind === 'shell' || p.kind === 'flask') {
        p.t += dt / p.dur;
        const t = Math.min(1, p.t);
        const px = p.x, py = p.y, pz = p.z;
        p.x = p.sx + (p.tx - p.sx) * t;
        p.z = p.sz + (p.tz - p.sz) * t;
        p.y = p.sy + (p.ty - p.sy) * t + p.arc * 4 * t * (1 - t);
        p.at.set(p.x, p.y, p.z);
        p.spin += dt * 9;
        p.rot.setFromAxisAngle(SIDE, p.spin);
        if (p.kind === 'shell') {
          P.emit(false, px, py, pz, (Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6, 0.55, 0.45, 1.3, C.smokeL, C.smoke, 0.5, -0.5, 1);
          P.emit(true, p.x, p.y, p.z, 0, 0, 0, 0.12, 0.5, 0.05, C.fire, C.ember);
        } else {
          P.emit(true, px, py, pz, (Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8, 0.4, 0.42, 0.04, C.poison, C.poisonD, 1, 4);
        }
        if (p.t >= 1) {
          done = true;
          if (p.kind === 'shell') this.explode(p);
          else this.splashPoison(p);
        }
      } else {
        const e = p.live;
        if (e) {
          p.tx = e.pos.x; p.ty = e.aimY; p.tz = e.pos.z;
        }
        const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z;
        const d = Math.hypot(dx, dy, dz);
        const step = SPEED[p.kind] * dt;
        const hitR = e ? Math.max(0.5, e.def.radius * 0.7) : 0.3;
        if (d <= step + hitR) {
          done = true;
          this.impact(p);
        } else {
          const k = step / d;
          const px = p.x, py = p.y, pz = p.z;
          p.x += dx * k; p.y += dy * k; p.z += dz * k;
          p.t += dt;
          if (p.kind === 'orb') {
            const w = Math.min(0.45, p.t * 1.5);
            p.at.set(p.x + Math.sin(p.t * 14 + p.seed) * w, p.y + Math.cos(p.t * 11 + p.seed) * w, p.z + Math.cos(p.t * 14 + p.seed) * w);
            p.scale = 1 + Math.sin(p.t * 30) * 0.12;
            P.emit(true, p.at.x, p.at.y, p.at.z, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, 0.4, 0.75, 0.02, C.magic, C.magicD);
            P.emit(true, p.at.x, p.at.y, p.at.z, 0, 0, 0, 0.09, 1.7, 0.6, C.magicW, C.magic, 0.7);
          } else {
            p.at.set(p.x, p.y, p.z);
            _v.set(p.x + dx, p.y + dy, p.z + dz);
            p.rot.setFromRotationMatrix(_m.lookAt(_v, p.at, UP));
            if (p.kind === 'arrow') {
              P.emit(true, (px + p.x) / 2, (py + p.y) / 2, (pz + p.z) / 2, 0, 0, 0, 0.16, 0.24, 0.02, p.pierce ? C.gold : C.white, C.dust, p.pierce ? 0.9 : 0.35);
            } else {
              P.emit(true, px, py, pz, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, 0.38, 0.5, 0.03, C.iceW, C.iceD);
              P.emit(true, p.x, p.y, p.z, 0, 0, 0, 0.08, 0.8, 0.3, C.ice, C.iceD, 0.4);
            }
          }
        }
      }
      if (done) {
        p.active = false;
        p.target = null;
        p.tower = null;
        this.active[i] = this.active[this.active.length - 1];
        this.active.pop();
        this.pools[p.kind].push(p);
      }
    }

    this.draw();

    // poison clouds
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      z.tick -= dt;
      for (let k = 0; k < 2; k++) if (Math.random() < dt * 22) fx.poisonCloud(z.x, z.y, z.z, z.r);
      if (z.tick <= 0) {
        z.tick = 0.35;
        const r2 = z.r * z.r;
        for (const e of g.enemies.list) {
          if (!e.alive || e.def.flying) continue;
          const dx = e.pos.x - z.x, dz = e.pos.z - z.z;
          if (dx * dx + dz * dz <= r2) g.enemies.poison(e, z.dps, z.time, z.slow, z.src);
        }
      }
      if (z.t <= 0) {
        this.zones[i] = this.zones[this.zones.length - 1];
        this.zones.pop();
      }
    }
  }

  private draw() {
    for (const k of KINDS) this.meshes[k].count = 0;
    for (const p of this.active) {
      const m = this.meshes[p.kind];
      if (m.count < CAP) m.setMatrixAt(m.count++, _m.compose(p.at, p.rot, _s.setScalar(p.scale)));
    }
    for (const k of KINDS) {
      const m = this.meshes[k], r = this.ranges[k];
      if (!(m.visible = m.count > 0)) continue;
      r.count = m.count * 16;
      m.instanceMatrix.updateRanges.length = 0;
      m.instanceMatrix.updateRanges.push(r);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  private impact(p: Projectile) {
    const g = this.game, live = p.live, en = g.enemies;
    if (p.kind === 'arrow') {
      if (live) {
        if (p.pierce) en.hit(live, (p.dmg * 2) / Math.max(0.2, 1 - live.def.armor), 'physical', p.tower);
        else en.hit(live, p.dmg, 'physical', p.tower);
        g.fx.spark(p.tx, p.ty, p.tz, p.pierce ? C.gold : C.white, p.pierce ? 10 : 5);
        g.audio.play('thunk');
      }
    } else if (p.kind === 'frost') {
      const s = p.stats, r = s.splash ?? 2.5;
      if (live) en.hit(live, p.dmg, 'frost', p.tower);
      for (const o of en.list) {
        if (!o.alive) continue;
        if (Math.hypot(o.pos.x - p.tx, o.aimY - p.ty, o.pos.z - p.tz) <= r + o.def.radius * 0.5) en.slowDown(o, s.slow ?? 0.3, s.slowTime ?? 2);
      }
      g.fx.frostHit(p.tx, p.ty, p.tz, r);
      g.audio.play('frostHit');
    } else if (p.kind === 'orb') {
      const big = p.level >= 3;
      if (live) en.hit(live, p.dmg, 'magic', p.tower);
      if (big) {
        const r = p.stats.splash ?? 2.2;
        for (const o of en.list) {
          if (!o.alive || o === live) continue;
          if (Math.hypot(o.pos.x - p.tx, o.aimY - p.ty, o.pos.z - p.tz) <= r + o.def.radius * 0.5) en.hit(o, p.dmg * 0.4, 'magic', p.tower);
        }
      }
      g.fx.magicHit(p.tx, p.ty, p.tz, big);
      g.audio.play('magicHit');
    }
  }

  private explode(p: Projectile) {
    const g = this.game, en = g.enemies, r = p.stats.splash ?? 3;
    for (const o of en.list) {
      if (!o.alive || o.def.flying) continue;
      const d = Math.hypot(o.pos.x - p.tx, o.pos.z - p.tz) - o.def.radius * 0.5;
      if (d > r) continue;
      const f = d < r * 0.45 ? 1 : 1 - 0.5 * ((d - r * 0.45) / (r * 0.55));
      en.hit(o, p.dmg * f, 'explosive', p.tower);
      if (p.level >= 3 && o.alive && !o.def.boss) o.stagger = Math.max(o.stagger, 0.35);
    }
    g.fx.explosion(p.tx, p.ty, p.tz, r);
    g.audio.play('explosion');
  }

  private splashPoison(p: Projectile) {
    const g = this.game, en = g.enemies, s = p.stats, r = s.splash ?? 3;
    const slow = p.level >= 3;
    for (const o of en.list) {
      if (!o.alive || o.def.flying) continue;
      if (Math.hypot(o.pos.x - p.tx, o.pos.z - p.tz) <= r + o.def.radius * 0.5) {
        en.hit(o, p.dmg, 'poison', p.tower);
        if (o.alive) en.poison(o, s.dot ?? 10, s.dotTime ?? 4, slow, p.tower);
      }
    }
    this.zones.push({ x: p.tx, y: p.ty, z: p.tz, r, t: 3.2, tick: 0.35, dps: s.dot ?? 10, time: s.dotTime ?? 4, slow, src: p.tower });
    g.fx.poisonSplash(p.tx, p.ty, p.tz, r);
    g.audio.play('splash');
  }

  clear() {
    for (const p of this.active) {
      p.active = false;
      p.target = null;
      p.tower = null;
      this.pools[p.kind].push(p);
    }
    this.active.length = 0;
    this.draw();
    this.zones.length = 0;
  }
  get count() {
    return this.active.length;
  }
}

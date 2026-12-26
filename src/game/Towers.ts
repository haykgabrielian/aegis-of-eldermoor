import * as THREE from 'three';
import { TOWERS, TowerDef, TowerId, TowerLevel, Priority, SELL_REFUND } from '../config/towers';
import { buildTowerModel, disposeTowerModel, TowerModel } from '../render/towerModels';
import { C } from '../render/Fx';
import type { Pad } from './LevelMap';
import type { Enemy } from './Enemies';
import type { Game } from './Game';

const R = Math.random;

/** The War Banner's pulse: a faint gold, a fraction of the usual ring brightness. */
const RALLY: [number, number, number] = [C.gold[0] * 0.3, C.gold[1] * 0.3, C.gold[2] * 0.3];
const PETAL: [number, number, number] = [1.5, 0.8, 1.05];
/** Flood water. */
const FLOOD: [number, number, number] = [0.35, 0.8, 0.95];
const STUN_A = [C.red, C.poison, C.iceW, C.dust, C.bolt], STUN_B = [C.ember, C.poisonD, C.ice, C.dustD, C.boltD];

/** Raider blows a tower takes in one wave before it loses a level. */
export const WEAR_MAX = 4;

export class Tower {
  readonly def: TowerDef;
  level = 1;
  model: TowerModel;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  cd = 0.3;
  target: Enemy | null = null;
  priority: Priority = 'first';
  yaw = 0;
  recoil = 0;
  pulse = 0;
  stun = 0;
  /** Blows taken from raiders this wave. At WEAR_MAX the tower loses a level. Mended between waves. */
  wear = 0;
  /** Set when the tower has lost a level this wave: further blows only shake it. */
  braced = false;
  /** Look of the current stun: 0 slam, 1 vines, 2 ice, 3 rubble, 4 lightning. */
  stunFx = 0;
  /** While above zero the tower fires slower (Frost Giant aura). */
  chill = 0;
  /** While above zero the tower sees only part of its range (Blossom Stag's petal storm). */
  blind = 0;
  /** While above zero the tower is soaked and fires at half speed (Behemoth's flood wave). */
  soak = 0;
  /** War Banner bonus currently on this tower: fire rate and damage, with the time it has left. */
  buffT = 0;
  buffRate = 0;
  buffPow = 0;
  /** Seconds since this tower last fired, counted down from 1.2; a War Banner only animates while a tower in its circle has this above zero. */
  firedT = 0;
  /** War Banner only: a tower in its circle is firing. */
  rallying = false;
  kills = 0;
  dealt = 0;
  invested: number;
  shots = 0;
  private retarget = 0;
  private buildT = 0;
  /** True once the pop-in animation is over and the body can be drawn in the shared batch. */
  settled = false;
  private idleT = R();
  private seed = R() * 10;

  constructor(private game: Game, readonly id: TowerId, readonly pad: Pad) {
    this.def = TOWERS[id];
    this.invested = this.def.levels[0].cost;
    this.x = pad.x;
    this.y = pad.y + 0.34;
    this.z = pad.z;
    this.model = buildTowerModel(id, 1);
    this.attach();
    pad.tower = this;
  }

  get stats(): TowerLevel {
    return this.def.levels[this.level - 1];
  }
  /** How far the tower can shoot right now. */
  get reach() {
    return this.stats.range * (this.blind > 0 ? 0.6 : 1);
  }
  get next(): TowerLevel | null {
    return this.level < 3 ? this.def.levels[this.level] : null;
  }
  get sellValue() {
    return Math.round(this.invested * SELL_REFUND);
  }

  private attach() {
    this.model.root.position.set(this.x, this.y, this.z);
    this.model.head.rotation.y = this.yaw;
    this.game.towerGroup.add(this.model.root);
    this.buildT = 0;
    this.settled = false;
    this.game.towerBatch.dirty = true;
  }

  upgrade() {
    const n = this.next;
    if (!n) return;
    this.invested += n.cost;
    this.level++;
    disposeTowerModel(this.model);
    this.model = buildTowerModel(this.id, this.level);
    this.attach();
    this.buildT = 0.5;
  }

  /** Lose one level (never called at level 1: the game removes the tower instead). */
  downgrade() {
    this.invested -= this.stats.cost;
    this.level--;
    disposeTowerModel(this.model);
    this.model = buildTowerModel(this.id, this.level);
    this.attach();
    this.buildT = 0.5;
  }

  dispose() {
    disposeTowerModel(this.model);
    this.pad.tower = null;
    this.game.towerBatch.dirty = true;
  }

  private pick(): Enemy | null {
    const r = this.reach, r2 = r * r, pr = this.priority, id = this.id;
    let best: Enemy | null = null, bs = -1e18;
    for (const e of this.game.enemies.list) {
      if (!e.alive || e.hidden) continue;
      if (e.def.flying ? !this.def.hitsAir : !this.def.hitsGround) continue;
      const dx = e.pos.x - this.x, dz = e.pos.z - this.z;
      if (dx * dx + dz * dz > r2) continue;
      let s = pr === 'first' ? -e.remaining : pr === 'last' ? e.remaining : pr === 'strong' ? e.hp : -e.hp;
      // support towers spread their effect to unaffected enemies first
      if (id === 'poison' && e.poisonT > 0.8) s -= 1e6;
      if (id === 'ice' && e.slowT > 0.6) s -= 1e6;
      if (s > bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }

  update(dt: number, time: number) {
    const m = this.model, g = this.game, s = this.stats;
    // build / upgrade pop-in
    if (this.buildT < 1) {
      this.buildT = Math.min(1, this.buildT + dt * 3.2);
      const k = this.buildT, e = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
      m.root.scale.set(0.85 + 0.15 * e, Math.max(0.05, e), 0.85 + 0.15 * e);
      if (this.buildT >= 1) {
        m.root.scale.set(1, 1, 1);
        this.settled = true;
        g.towerBatch.dirty = true;
      }
    }
    // idle animation
    if (this.firedT > 0) this.firedT -= dt;
    if (!this.def.support || this.rallying) {
      for (let i = 0; i < m.spin.length; i++) m.spin[i].rotation.y += dt * (i % 2 ? -1.6 : 1.1) * (this.def.support ? 0.45 : 1 + this.pulse * 4);
      for (const f of m.float) f.position.y += Math.sin(time * 2 + this.seed) * dt * 0.12;
    }
    this.pulse = Math.max(0, this.pulse - dt * 3.5);
    this.recoil = Math.max(0, this.recoil - dt * 4);
    if (m.recoil) m.recoil.position.z = -this.recoil * (this.id === 'cannon' ? 0.55 : 0.4);
    if (m.glow) (m.glow.material as THREE.MeshStandardMaterial).emissiveIntensity = this.stun > 0 ? 0.2 : (this.def.support && !this.rallying ? 0.25 : m.glowBase) + this.pulse * 6;
    this.idleFx(dt);

    if (this.stun > 0) {
      this.stun -= dt;
      if (R() < dt * 14) g.particles.emit(true, this.x + (R() - 0.5) * 2, this.y + m.height * (0.4 + R() * 0.6), this.z + (R() - 0.5) * 2, 0, 1.2, 0, 0.5, 0.4, 0.05, STUN_A[this.stunFx], STUN_B[this.stunFx]);
      if (this.stun <= 0) this.stunFx = 0;
      return;
    }

    if (this.def.support) {
      // aura: refresh the bonus on every other tower in the circle twice a second
      if ((this.cd -= dt) > 0) return;
      this.cd = 0.5;
      const r2 = s.range * s.range;
      this.rallying = false;
      for (const t of g.towers) {
        if (t.def.support || (t.x - this.x) ** 2 + (t.z - this.z) ** 2 > r2) continue;
        t.buffT = 0.9;
        t.buffRate = Math.max(t.buffRate, s.haste ?? 0);
        t.buffPow = Math.max(t.buffPow, s.power ?? 0);
        if (t.firedT > 0) this.rallying = true;
      }
      if (this.rallying && R() < 0.1) g.fx.ring(this.x, this.y + 0.3, this.z, 1, s.range, 1.1, RALLY);
      return;
    }
    if (this.blind > 0) {
      this.blind -= dt;
      if (R() < dt * 7) g.particles.emit(false, this.x + (R() - 0.5) * 3, this.y + m.height * R(), this.z + (R() - 0.5) * 3, 1.2, 0.3, 0.8, 0.9, 0.3, 0.2, PETAL, PETAL);
    }
    let rate = 1;
    if (this.buffT > 0) {
      rate += this.buffRate;
      if ((this.buffT -= dt) <= 0) this.buffRate = this.buffPow = 0;
      if (R() < dt * 2.5) g.particles.emit(true, this.x + (R() - 0.5) * 1.4, this.y + m.height * R(), this.z + (R() - 0.5) * 1.4, 0, 1.4, 0, 0.6, 0.22, 0.02, C.gold, C.goldD);
    }
    if (this.soak > 0) {
      this.soak -= dt;
      rate *= 0.5;
      if (R() < dt * 9) g.particles.emit(false, this.x + (R() - 0.5) * 2, this.y + m.height * (0.3 + R() * 0.7), this.z + (R() - 0.5) * 2, 0, -1.5, 0, 0.6, 0.16, 0.06, FLOOD, FLOOD);
    }
    if (this.chill > 0) {
      this.chill -= dt;
      this.cd -= dt * 0.62 * rate;
      if (R() < dt * 5) g.particles.emit(true, this.x + (R() - 0.5) * 1.6, this.y + m.height * R(), this.z + (R() - 0.5) * 1.6, 0, -0.5, 0, 0.7, 0.24, 0.02, C.iceW, C.iceD, 0.8);
    } else this.cd -= dt * rate;
    this.retarget -= dt;
    let t = this.target;
    if (t) {
      const dx = t.pos.x - this.x, dz = t.pos.z - this.z;
      if (!t.alive || t.hidden || dx * dx + dz * dz > this.reach * this.reach) t = null;
    }
    if (!t || this.retarget <= 0) {
      t = this.pick();
      this.retarget = 0.25;
    }
    this.target = t;
    if (!t) return;

    const want = Math.atan2(t.pos.x - this.x, t.pos.z - this.z);
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 12);
    if (m.recoil || this.id === 'poison') m.head.rotation.y = this.yaw;

    if (this.cd <= 0 && Math.abs(d) < 0.5) {
      this.cd = s.cooldown;
      this.fire(t);
    }
  }

  private idleFx(dt: number) {
    const g = this.game, m = this.model;
    this.idleT -= dt;
    if (this.idleT > 0) return;
    const hy = this.y + m.muzzleY;
    switch (this.id) {
      case 'poison':
        this.idleT = 0.16 + R() * 0.2;
        g.particles.emit(true, this.x + (R() - 0.5) * 1.2, hy - 0.55, this.z + (R() - 0.5) * 1.2, 0, 0.9 + R(), 0, 0.5 + R() * 0.3, 0.28, 0.03, C.poison, C.poisonD);
        break;
      case 'lightning':
        this.idleT = 0.5 + R() * 1.2;
        if (!this.target) {
          const a = R() * 6.28;
          g.fx.bolt(this.x, hy, this.z, this.x + Math.cos(a) * 1.1, hy - 1.2 - R(), this.z + Math.sin(a) * 1.1, 0.05, 0.12);
        }
        break;
      case 'ice':
        this.idleT = 0.2 + R() * 0.2;
        g.particles.emit(true, this.x + (R() - 0.5) * 1.6, hy + (R() - 0.5), this.z + (R() - 0.5) * 1.6, 0, -0.6, 0, 0.8, 0.22, 0.02, C.iceW, C.iceD, 0.8);
        break;
      case 'magic':
        this.idleT = 0.14 + R() * 0.16;
        {
          const a = R() * 6.28;
          g.particles.emit(true, this.x + Math.cos(a) * 0.8, hy + (R() - 0.5) * 0.8, this.z + Math.sin(a) * 0.8, -Math.cos(a) * 0.9, 0.3, -Math.sin(a) * 0.9, 0.7, 0.26, 0.02, C.magic, C.magicD, 0.9);
        }
        break;
      default:
        this.idleT = 1;
    }
  }

  private fire(t: Enemy) {
    const g = this.game, s = this.stats, m = this.model;
    const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    const mx = this.x + sx * m.muzzleLen, my = this.y + m.muzzleY, mz = this.z + sz * m.muzzleLen;
    this.shots++;
    this.pulse = 1;
    this.firedT = 1.2;
    switch (this.id) {
      case 'archer': {
        const pierce = this.level >= 3 && this.shots % 4 === 0;
        g.projectiles.fireHoming('arrow', this, mx, my, mz, t, s.damage, pierce);
        this.recoil = 1;
        g.audio.play('arrow');
        break;
      }
      case 'cannon':
        g.projectiles.fireLob('shell', this, mx, my, mz, t, s.damage);
        this.recoil = 1;
        g.fx.muzzle(mx, my, mz, sx, sz);
        g.audio.play('cannon');
        break;
      case 'ice':
        if (this.shots % 4 === 0) {
          const r2 = this.reach * this.reach;
          for (const e of g.enemies.list) {
            if (!e.alive) continue;
            const dx = e.pos.x - this.x, dz = e.pos.z - this.z;
            if (dx * dx + dz * dz > r2) continue;
            g.enemies.freezeFor(e, s.freezeTime ?? 1, this.level >= 3);
            g.enemies.slowDown(e, s.slow ?? 0.3, (s.slowTime ?? 2) + (s.freezeTime ?? 1));
            g.enemies.hit(e, s.damage, 'frost', this);
          }
          g.fx.frostNova(this.x, this.y + 0.3, this.z, this.reach);
          this.pulse = 2;
          g.audio.play('nova');
        } else {
          g.projectiles.fireHoming('frost', this, mx, my, mz, t, s.damage);
          g.audio.play('frost');
        }
        break;
      case 'magic':
        g.projectiles.fireHoming('orb', this, mx, my, mz, t, s.damage);
        g.fx.burst(true, mx, my, mz, 10, 3, 0.35, 0.5, 0.03, C.magicW, C.magicD);
        g.audio.play('magic');
        break;
      case 'poison':
        g.projectiles.fireLob('flask', this, mx, my, mz, t, s.damage);
        g.fx.burst(true, mx, my, mz, 6, 2.5, 0.35, 0.4, 0.03, C.poison, C.poisonD, 6);
        g.audio.play('poison');
        break;
      case 'lightning': {
        const hit: Enemy[] = [t];
        let cur = t, dmg = s.damage;
        let px = mx, py = my, pz = mz;
        const falloff = this.level >= 3 ? 1 : 0.8;
        for (let k = 0; k < (s.chains ?? 3); k++) {
          g.fx.bolt(px, py, pz, cur.pos.x, cur.aimY, cur.pos.z, k === 0 ? 0.17 : 0.12, 0.22);
          g.fx.zap(cur.pos.x, cur.aimY, cur.pos.z);
          px = cur.pos.x; py = cur.aimY; pz = cur.pos.z;
          g.enemies.hit(cur, dmg, 'lightning', this);
          dmg *= falloff;
          let nb: Enemy | null = null, nd = 7.5 * 7.5;
          for (const e of g.enemies.list) {
            if (!e.alive || e.hidden || hit.includes(e)) continue;
            const d2 = (e.pos.x - px) ** 2 + (e.aimY - py) ** 2 + (e.pos.z - pz) ** 2;
            if (d2 < nd) {
              nd = d2;
              nb = e;
            }
          }
          if (!nb) break;
          hit.push(nb);
          cur = nb;
        }
        g.particles.emit(true, mx, my, mz, 0, 0, 0, 0.14, 4, 1, C.bolt, C.boltD);
        g.audio.play('lightning');
        break;
      }
    }
  }
}

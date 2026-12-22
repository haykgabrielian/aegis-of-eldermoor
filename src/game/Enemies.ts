import * as THREE from 'three';
import { ENEMIES, ENEMY_ORDER, EnemyDef, EnemyId } from '../config/enemies';
import type { DamageType } from '../config/towers';
import { enemyVisual, EnemyVisual } from '../render/enemyModels';
import { MAT } from '../render/geo';
import { C } from '../render/Fx';
import type { RGB } from '../render/Particles';
import { clamp, lerp, smoothstep } from '../core/util';
import type { Game } from './Game';
import type { Tower } from './Towers';

export class Enemy {
  id = 0;
  type: EnemyId = 'goblin';
  def: EnemyDef = ENEMIES.goblin;
  alive = false;
  dying = false;
  dieT = 0;
  hp = 0;
  maxHp = 0;
  gold = 0;
  hpMul = 1;
  dist = 0;
  remaining = 0;
  lateral = 0;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  phase = 0;
  speedJit = 1;
  slow = 0;
  slowT = 0;
  freeze = 0;
  frostVuln = false;
  poisonDps = 0;
  poisonT = 0;
  poisonTick = 0;
  poisonSlow = false;
  poisonSrc: Tower | null = null;
  haste = 0;
  stagger = 0;
  flash = 0;
  // flight line
  ax = 0;
  az = 0;
  bx = 0;
  bz = 0;
  lineLen = 0;
  // boss timers
  cryT = 0;
  stompT = 0;
  summoned = 0;

  get aimY() {
    return this.pos.y + (this.def.flying ? 0.2 : this.def.height * 0.55);
  }
  get topY() {
    return this.pos.y + (this.def.flying ? 1.6 : this.def.height) + 0.45;
  }
}

const DEATH_COLORS: Record<EnemyId, RGB> = {
  goblin: [0.6, 0.38, 0.2], skeleton: C.bone, orc: [0.45, 0.2, 0.12], knight: [0.6, 0.65, 0.72], troll: [0.6, 0.48, 0.3], dragon: [0.7, 0.15, 0.1], boss: [0.5, 0.05, 0.05],
};
const DIE_TIME = 0.75;
const MAX_BARS = 420;

const _root = new THREE.Matrix4(), _loc = new THREE.Matrix4(), _out = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _e2 = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3();

/** Enemy simulation plus fully instanced rendering (one draw call per body part per type). */
export class EnemySystem {
  readonly list: Enemy[] = [];
  readonly group = new THREE.Group();
  private pool: Enemy[] = [];
  private nextId = 1;
  private visuals = {} as Record<EnemyId, EnemyVisual>;
  private meshes = {} as Record<EnemyId, THREE.InstancedMesh[]>;
  private counts = {} as Record<EnemyId, number>;
  private bars: THREE.Mesh;
  private barPos: THREE.InstancedBufferAttribute;
  private barData: THREE.InstancedBufferAttribute;
  private barGeo: THREE.InstancedBufferGeometry;
  private iceMesh: THREE.InstancedMesh;
  aliveCount = 0;

  constructor(private game: Game) {
    for (const id of ENEMY_ORDER) {
      const vis = (this.visuals[id] = enemyVisual(id));
      const cap = ENEMIES[id].cap;
      this.meshes[id] = vis.parts.map((p) => {
        const m = new THREE.InstancedMesh(p.geo, MAT, cap);
        m.count = 0;
        // limbs are too thin to read as shadows from above; skipping them halves the shadow-pass draws
        m.castShadow = p.kind === 'body' || p.kind === 'head' || p.kind === 'wingL' || p.kind === 'wingR';
        m.frustumCulled = false;
        m.setColorAt(0, _c.set(1, 1, 1));
        this.group.add(m);
        return m;
      });
    }
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = (this.barGeo = new THREE.InstancedBufferGeometry());
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    geo.setAttribute('uv', plane.attributes.uv);
    this.barPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.barData = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.barPos);
    geo.setAttribute('iData', this.barData);
    geo.instanceCount = 0;
    this.bars = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        depthTest: true, depthWrite: false, transparent: true,
        vertexShader: `attribute vec3 iPos; attribute vec3 iData; varying vec2 vUv; varying vec3 vD;
          void main(){ vUv=uv; vD=iData; vec4 mv=viewMatrix*vec4(iPos,1.); float k=max(1.,-mv.z/42.);
            mv.xy+=position.xy*vec2(iData.y,0.26)*k; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `varying vec2 vUv; varying vec3 vD;
          void main(){ float ar=vD.y/0.26; vec2 e=min(vUv,1.-vUv)*vec2(ar,1.);
            float border=step(min(e.x,e.y),0.2);
            vec3 hp=mix(vec3(1.3,0.12,0.08),mix(vec3(1.4,1.0,0.1),vec3(0.25,1.25,0.2),smoothstep(0.45,0.8,vD.x)),smoothstep(0.15,0.5,vD.x));
            if(vD.z>0.5) hp=mix(hp,vec3(0.5,1.2,2.2),0.75);
            vec3 c=vUv.x<vD.x?hp*(0.75+0.5*vUv.y):vec3(0.07,0.05,0.05);
            c=mix(c,vec3(0.01),border); gl_FragColor=vec4(c,0.95); }`,
      }),
    );
    this.bars.frustumCulled = false;
    this.bars.renderOrder = 12;
    this.group.add(this.bars);

    this.iceMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xbfeeff, emissive: 0x2f9fe0, emissiveIntensity: 0.7, transparent: true, opacity: 0.5, flatShading: true, roughness: 0.1, depthWrite: false }),
      120,
    );
    this.iceMesh.count = 0;
    this.iceMesh.frustumCulled = false;
    this.group.add(this.iceMesh);
  }

  spawn(type: EnemyId, hpMul: number, goldMul: number, dist = 0): Enemy | null {
    const def = ENEMIES[type];
    let n = 0;
    for (const o of this.list) if (o.type === type) n++;
    if (n >= def.cap) return null;
    const e = this.pool.pop() ?? new Enemy();
    const map = this.game.map;
    e.id = this.nextId++;
    e.type = type;
    e.def = def;
    e.alive = true;
    e.dying = false;
    e.dieT = 0;
    e.hpMul = hpMul;
    e.maxHp = e.hp = Math.round(def.hp * hpMul);
    e.gold = Math.round(def.gold * goldMul);
    e.dist = Math.max(0, dist);
    e.lateral = (Math.random() * 2 - 1) * (type === 'boss' ? 0.2 : type === 'troll' ? 0.6 : 1.25);
    e.speedJit = 0.94 + Math.random() * 0.12;
    e.phase = Math.random() * 6.28;
    e.slow = e.slowT = e.freeze = e.poisonDps = e.poisonT = e.poisonTick = e.haste = e.stagger = e.flash = 0;
    e.poisonSlow = e.frostVuln = false;
    e.poisonSrc = null;
    e.cryT = 6;
    e.stompT = 9;
    e.summoned = 0;
    if (def.flying) {
      e.ax = map.spawn.x;
      e.az = map.spawn.z;
      e.bx = map.castle.x;
      e.bz = map.castle.z;
      e.lineLen = Math.hypot(e.bx - e.ax, e.bz - e.az) - 4;
      e.lateral *= 3;
    }
    this.place(e, 0);
    this.list.push(e);
    return e;
  }

  private place(e: Enemy, time: number) {
    const map = this.game.map;
    if (e.def.flying) {
      const t = clamp(e.dist / e.lineLen, 0, 1);
      const dx = (e.bx - e.ax) / (e.lineLen + 4), dz = (e.bz - e.az) / (e.lineLen + 4);
      const lat = e.lateral * Math.sin(t * Math.PI);
      const cruise = 14 + Math.sin(time * 1.3 + e.id) * 0.7 + (e.id % 3) * 0.9;
      const up = smoothstep(0, 12, e.dist), down = smoothstep(e.lineLen - 16, e.lineLen, e.dist);
      const y = lerp(lerp(map.spawn.y + 3.5, cruise, up), map.castle.y + 8, down);
      e.pos.set(e.ax + dx * e.dist + dz * lat, y, e.az + dz * e.dist - dx * lat);
      e.yaw = Math.atan2(dx, dz);
      e.remaining = e.lineLen - e.dist;
    } else {
      e.yaw = map.pathPos(e.dist, e.lateral, e.pos);
      e.remaining = map.length - e.dist;
    }
  }

  /** Applies damage with resistances. Returns the damage actually dealt. */
  hit(e: Enemy, amount: number, type: DamageType, src: Tower | null, quiet = false): number {
    if (!e.alive) return 0;
    let mult = e.def.resist[type] ?? 1;
    if (type === 'physical' || type === 'explosive') mult *= 1 - e.def.armor;
    if (e.frostVuln && e.freeze > 0) mult *= 1.25;
    const dmg = amount * mult;
    e.hp -= dmg;
    if (!quiet) e.flash = 1;
    if (src) src.dealt += dmg;
    const g = this.game;
    if (dmg >= 1 && (!quiet || Math.random() < 0.6)) g.hooks.damageText(e.pos.x, e.topY, e.pos.z, Math.round(dmg), type, mult > 1.15 ? 1 : mult < 0.7 ? -1 : 0);
    if (e.hp <= 0) this.kill(e, src);
    return dmg;
  }

  private kill(e: Enemy, src: Tower | null) {
    e.alive = false;
    e.dying = true;
    e.dieT = 0;
    e.hp = 0;
    if (src) src.kills++;
    const g = this.game;
    const s = e.def.scale;
    g.fx.death(e.pos.x, e.aimY, e.pos.z, s, DEATH_COLORS[e.type]);
    if (e.type === 'boss') {
      g.fx.explosion(e.pos.x, e.pos.y + 2, e.pos.z, 7);
      g.fx.ring(e.pos.x, e.pos.y + 0.4, e.pos.z, 1, 16, 1.0, C.red);
      g.audio.play('explosion');
    } else if (e.type === 'dragon') {
      g.fx.burst(true, e.pos.x, e.pos.y, e.pos.z, 20, 7, 0.6, 0.6, 0.05, C.fire, C.ember, 6, 1, 1);
    }
    g.audio.play(e.def.scale > 1.5 ? 'deathBig' : 'death');
    g.onKill(e);
  }

  slowDown(e: Enemy, amount: number, time: number) {
    const a = amount * e.def.chill;
    if (a >= e.slow || e.slowT <= 0) e.slow = a;
    e.slowT = Math.max(e.slowT, time);
  }
  freezeFor(e: Enemy, time: number, vuln: boolean) {
    if (e.type === 'boss') return this.slowDown(e, 0.6, time);
    e.freeze = Math.max(e.freeze, time * e.def.chill);
    e.frostVuln = vuln;
  }
  poison(e: Enemy, dps: number, time: number, slow: boolean, src: Tower | null) {
    if (dps >= e.poisonDps || e.poisonT <= 0) {
      e.poisonDps = dps;
      e.poisonSrc = src;
      e.poisonSlow = slow;
    }
    e.poisonT = Math.max(e.poisonT, time);
  }

  update(dt: number, time: number) {
    const g = this.game, map = g.map;
    let alive = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.dying) {
        e.dieT += dt;
        if (e.dieT >= DIE_TIME) {
          e.dying = false;
          this.list[i] = this.list[this.list.length - 1];
          this.list.pop();
          this.pool.push(e);
        }
        continue;
      }
      if (!e.alive) continue;
      alive++;
      e.flash = Math.max(0, e.flash - dt * 6);
      if (e.freeze > 0) e.freeze -= dt;
      if (e.slowT > 0 && (e.slowT -= dt) <= 0) e.slow = 0;
      if (e.haste > 0) e.haste -= dt;
      if (e.stagger > 0) e.stagger -= dt;
      if (e.poisonT > 0) {
        e.poisonT -= dt;
        e.poisonTick += dt;
        if (e.poisonTick >= 0.5) {
          e.poisonTick -= 0.5;
          this.hit(e, e.poisonDps * 0.5, 'poison', e.poisonSrc, true);
          if (!e.alive) continue;
          if (Math.random() < 0.5) g.particles.emit(true, e.pos.x, e.aimY, e.pos.z, (Math.random() - 0.5) * 1.5, 1.5, (Math.random() - 0.5) * 1.5, 0.6, 0.3, 0.02, C.poison, C.poisonD);
        }
        if (e.poisonT <= 0) e.poisonDps = 0;
      } else if (e.def.regen > 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.def.regen * dt);
      }

      let sp = e.def.speed * e.speedJit;
      if (e.def.flying) sp *= this.game.level.flySpeed ?? 1;
      if (e.freeze > 0 || e.stagger > 0) sp = 0;
      else {
        sp *= 1 - Math.min(0.8, e.slow + (e.poisonSlow && e.poisonT > 0 ? 0.15 * e.def.chill : 0));
        if (e.haste > 0) sp *= 1.45;
      }
      e.dist += sp * dt;
      e.phase += e.def.flying ? dt * (e.freeze > 0 ? 1 : 7.5) : sp * dt * e.def.stride;
      this.place(e, time);

      if (e.type === 'boss') this.bossAI(e, dt);

      if (e.remaining <= 0) {
        e.alive = false;
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
        this.pool.push(e);
        alive--;
        g.onLeak(e);
      }
    }
    this.aliveCount = alive;
  }

  private bossAI(e: Enemy, dt: number) {
    const g = this.game;
    e.cryT -= dt;
    if (e.cryT <= 0) {
      e.cryT = 11;
      let n = 0;
      for (const o of this.list) {
        if (!o.alive || o === e) continue;
        if (o.pos.distanceToSquared(e.pos) < 16 * 16) {
          o.haste = 4.5;
          o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.12);
          n++;
        }
      }
      g.fx.ring(e.pos.x, e.pos.y + 0.5, e.pos.z, 1, 16, 0.8, C.red);
      g.fx.burst(true, e.pos.x, e.pos.y + 4.5, e.pos.z, 24, 6, 0.6, 0.6, 0.05, C.red, C.ember, -2, 2, 2);
      g.audio.play('roar');
      if (n) g.hooks.toast('War Cry! Nearby enemies are hastened and healed', 'bad');
    }
    e.stompT -= dt;
    if (e.stompT <= 0) {
      let any = false;
      for (const t of g.towers) {
        if (Math.hypot(t.x - e.pos.x, t.z - e.pos.z) < 12) {
          t.stun = 2.8;
          any = true;
        }
      }
      if (any) {
        e.stompT = 14;
        e.stagger = 0.6;
        g.fx.stomp(e.pos.x, e.pos.y, e.pos.z, 12);
        g.audio.play('stomp');
        g.hooks.toast('Ground Slam! Nearby towers are stunned', 'bad');
      } else e.stompT = 1.5;
    }
    const frac = e.hp / e.maxHp;
    if ((e.summoned === 0 && frac < 0.7) || (e.summoned === 1 && frac < 0.38)) {
      const kind: EnemyId = e.summoned === 0 ? 'goblin' : 'skeleton';
      const n = e.summoned === 0 ? 8 : 6;
      e.summoned++;
      for (let k = 0; k < n; k++) {
        const s = this.spawn(kind, e.hpMul, 0.5, e.dist - 1.5 - k * 0.9);
        if (s) g.fx.burst(true, s.pos.x, s.pos.y + 1, s.pos.z, 8, 3, 0.5, 0.5, 0.05, C.portal, C.magicD);
      }
      g.audio.play('summon');
      g.hooks.toast('The Warlord summons reinforcements!', 'bad');
    }
  }

  /** Writes all instance transforms. Called once per rendered frame. */
  render(time: number, selected: Enemy | null) {
    for (const id of ENEMY_ORDER) this.counts[id] = 0;
    let bars = 0, ice = 0;
    const bp = this.barPos.array as Float32Array, bd = this.barData.array as Float32Array;
    for (const e of this.list) {
      const vis = this.visuals[e.type], meshes = this.meshes[e.type];
      const idx = this.counts[e.type]++;
      const sc = e.def.scale;
      const sn = Math.sin(e.phase);
      let rx = vis.lean - e.flash * 0.22, rz = 0, y = e.pos.y, s = sc * (1 + e.flash * 0.08);
      if (e.def.flying) {
        rz = Math.sin(time * 0.9 + e.id) * 0.12;
        y += sn * 0.25;
      } else y += Math.abs(sn) * 0.07 * sc;
      if (e.dying) {
        const k = e.dieT / DIE_TIME, ek = 1 - (1 - k) * (1 - k);
        if (e.def.flying) {
          y -= k * k * 9;
          rz += k * 2.4;
          rx += k * 0.9;
        } else {
          rx -= ek * 1.45;
          y -= k * 0.25 * sc;
        }
        s *= 1 - smoothstep(0.65, 1, k);
      }
      _e.set(rx, e.yaw, rz);
      _root.compose(_p.set(e.pos.x, y, e.pos.z), _q.setFromEuler(_e), _s.set(s, s, s));

      // tint
      let r = 1, gg = 1, b = 1;
      if (e.freeze > 0) { r = 0.55; gg = 0.9; b = 1.9; }
      else if (e.slow > 0) { r = 0.72; gg = 0.9; b = 1.3; }
      if (e.poisonT > 0) { r *= 0.75; gg *= 1.3; b *= 0.6; }
      if (e.haste > 0) { r *= 1.5; gg *= 0.8; b *= 0.7; }
      const f = e.flash * 3;
      _c.setRGB(r + f, gg + f, b + f);

      const sw = vis.swing * (e.dying ? 0.2 : 1);
      for (let k = 0; k < vis.parts.length; k++) {
        const part = vis.parts[k];
        let ax = 0, ay = 0, az = 0;
        switch (part.kind) {
          case 'legL': ax = sn * sw; break;
          case 'legR': ax = -sn * sw; break;
          case 'armL': ax = -sn * sw * 0.8; break;
          case 'armR': ax = sn * sw * 0.45 - 0.6; break;
          case 'body': if (e.def.flying) ax = 0; else { az = sn * 0.05; ay = sn * 0.07; } break;
          case 'head': if (e.def.flying) ax = Math.sin(e.phase * 0.5) * 0.12; else { ay = Math.sin(e.phase * 0.5) * 0.14; ax = -vis.lean * 0.8; } break;
          case 'wingL': az = sn * 0.7 + 0.12; break;
          case 'wingR': az = -(sn * 0.7 + 0.12); break;
          case 'tail': ay = Math.sin(e.phase * 0.5) * 0.35; ax = Math.cos(e.phase) * 0.08; break;
        }
        _e2.set(ax, ay, az);
        _loc.makeRotationFromEuler(_e2).setPosition(part.pivot[0], part.pivot[1], part.pivot[2]);
        _out.multiplyMatrices(_root, _loc);
        meshes[k].setMatrixAt(idx, _out);
        meshes[k].setColorAt(idx, _c);
      }

      if (e.alive) {
        if ((e.hp < e.maxHp || e === selected || e.def.scale > 1.2) && bars < MAX_BARS) {
          bp[bars * 3] = e.pos.x;
          bp[bars * 3 + 1] = e.topY;
          bp[bars * 3 + 2] = e.pos.z;
          bd[bars * 3] = e.hp / e.maxHp;
          bd[bars * 3 + 1] = clamp(0.9 + e.def.radius * 0.9, 1.2, 3.4);
          bd[bars * 3 + 2] = e.freeze > 0 || e.slow > 0 ? 1 : 0;
          bars++;
        }
        if (e.freeze > 0 && ice < 120) {
          const h = e.def.flying ? 1.5 : e.def.height * 0.6;
          _e2.set(e.id, e.id * 2.3, 0);
          _out.compose(_v.set(e.pos.x, e.pos.y + (e.def.flying ? 0 : h * 0.9), e.pos.z), _q.setFromEuler(_e2), _s.set(e.def.radius * 1.5, h * 1.05, e.def.radius * 1.5));
          this.iceMesh.setMatrixAt(ice++, _out);
        }
      }
    }
    for (const id of ENEMY_ORDER) {
      const n = this.counts[id];
      for (const m of this.meshes[id]) {
        m.count = n;
        m.visible = n > 0; // skip state setup for unit types not on the field
        if (n) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      }
    }
    this.barGeo.instanceCount = bars;
    this.barPos.needsUpdate = this.barData.needsUpdate = true;
    this.iceMesh.count = ice;
    this.iceMesh.visible = ice > 0;
    this.iceMesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (const e of this.list) {
      e.alive = e.dying = false;
      this.pool.push(e);
    }
    this.list.length = 0;
    this.aliveCount = 0;
  }

  /** Ray pick: nearest living enemy whose bounding sphere the ray hits. */
  pick(ray: THREE.Ray): Enemy | null {
    let best: Enemy | null = null, bd = 1e9;
    for (const e of this.list) {
      if (!e.alive) continue;
      _v.set(e.pos.x, e.aimY, e.pos.z);
      const r = Math.max(1.1, e.def.radius * 1.3 + (e.def.flying ? 0.8 : e.def.height * 0.3));
      const d2 = ray.distanceSqToPoint(_v);
      if (d2 < r * r) {
        const d = ray.origin.distanceToSquared(_v);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
    }
    return best;
  }
}

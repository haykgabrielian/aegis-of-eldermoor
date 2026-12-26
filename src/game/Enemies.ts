import * as THREE from 'three';
import { RAID_FROM_WAVE } from '../config/waves';
const THROW_T = 0.45;
import { DEV_HEADS, ENEMIES, ENEMY_ORDER, EnemyDef, EnemyId } from '../config/enemies';
import type { DamageType } from '../config/towers';
import { enemyVisual, EnemyVisual, PartKind } from '../render/enemyModels';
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
  /** Which road this enemy walks: an index into the map's routes. */
  route = 0;
  /** Wave it was sent with (0-based); -1 for reinforcements summoned on the road. */
  wave = -1;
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
  /** Realm-boss ability timers. */
  abT = 0;
  /** Raiders: time to the next swing at a tower, and swings made so far. */
  raidT = 0;
  /** Counts down while the throwing pose plays. */
  throwT = 0;
  raids = 0;
  ab2T = 0;
  /** Underground: cannot be targeted, hit or slowed. */
  hidden = false;
  sink = 0;
  /** While above zero, physical hits are blown aside (Storm Roc gale). */
  ward = 0;
  /** Hits left in the Salt Nhang's crust. */
  crust = 0;
  /** Seconds of Shield Bearer cover left. */
  guard = 0;

  get aimY() {
    return this.pos.y + (this.def.flying ? 0.2 : this.def.height * 0.55);
  }
  get topY() {
    return this.pos.y + (this.def.flying ? 1.6 : this.def.height) + 0.45;
  }
}

const DEATH_COLORS: Record<EnemyId, RGB> = {
  goblin: [0.6, 0.38, 0.2], skeleton: C.bone, orc: [0.45, 0.2, 0.12], knight: [0.6, 0.65, 0.72], troll: [0.6, 0.48, 0.3], dragon: [0.7, 0.15, 0.1], shaman: [0.3, 0.7, 0.5], bearer: [0.4, 0.55, 0.75], bat: [0.3, 0.22, 0.4], boss: [0.5, 0.05, 0.05],
  wyrm: [0.75, 0.6, 0.3], stag: [1.0, 0.6, 0.72], vishap: [0.3, 0.42, 0.6], behemoth: [0.4, 0.5, 0.4], treant: [0.35, 0.5, 0.2], giant: [0.6, 0.85, 1.0],
  titan: [0.65, 0.35, 0.22], lich: C.bone, roc: [0.8, 0.9, 1.0], infernal: [0.9, 0.3, 0.05], herald: [0.5, 0.3, 0.9], golem: [0.4, 0.9, 1.0], kraken: [0.4, 0.16, 0.55], nhang: [0.95, 0.8, 0.85], dev: [0.5, 0.34, 0.24],
};
/** Which of the Dev's heads wards off a damage type: 0 iron (falls first), 1 witch, 2 horned (falls with him). */
const DEV_HEAD = Object.fromEntries(DEV_HEADS.flatMap(([, wards], i) => wards.map((w) => [w, i]))) as Record<DamageType, number>;
/** Hits the Nhang's salt takes to crack: the crust it arrives in, the thinner one that grows back, and the seconds between. */
const CRUST = 40, CRUST_AGAIN = 26, CRUST_REGROW = 9;
/** The Storm Vishap's lightning: how far it reaches, how far it leaps, seconds of stun, seconds between bolts. */
const BOLT_R = 26, BOLT_LEAP = 9.5, BOLT_STUN = 3.6, BOLT_GAP = 9;
/** The Blossom Stag's storm: its reach, how long it blows, and the seconds between storms. */
const STORM_R = 16, STORM_T = 6, STORM_GAP = 12;
/** The Behemoth's flood wave: its reach, how long towers stay soaked, and the seconds between waves. */
const WAVE_R = 17, WAVE_T = 5.5, WAVE_GAP = 11;
const FLOOD: RGB = [0.35, 0.8, 0.95], FLOOD_D: RGB = [0.12, 0.4, 0.5];
const PETAL: RGB = [1.5, 0.8, 1.05], PETAL_D: RGB = [0.9, 0.35, 0.55];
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
    for (const id of ENEMY_ORDER) if (id === 'boss' || !ENEMIES[id].boss) this.ready(id);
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

  spawn(type: EnemyId, hpMul: number, goldMul: number, dist = 0, route = 0): Enemy | null {
    const def = ENEMIES[type];
    let n = 0;
    for (const o of this.list) if (o.type === type) n++;
    if (n >= def.cap) return null;
    this.ready(type);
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
    e.route = route;
    e.wave = -1;
    e.lateral = (Math.random() * 2 - 1) * (def.boss ? 0.2 : type === 'troll' ? 0.6 : 1.25);
    e.speedJit = 0.94 + Math.random() * 0.12;
    e.phase = Math.random() * 6.28;
    e.slow = e.slowT = e.freeze = e.poisonDps = e.poisonT = e.poisonTick = e.haste = e.stagger = e.flash = 0;
    e.poisonSlow = e.frostVuln = false;
    e.raidT = 1.5 + Math.random() * 3;
    e.raids = 0;
    e.throwT = 0;
    e.poisonSrc = null;
    e.cryT = 6;
    e.stompT = 9;
    e.summoned = 0;
    e.abT = 7;
    e.ab2T = 4;
    e.hidden = false;
    e.sink = e.ward = e.guard = 0;
    e.crust = type === 'nhang' ? CRUST : 0;
    if (!def.boss) e.abT = 1 + Math.random() * 2;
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
      e.yaw = map.pathPos(e.dist, e.lateral, e.pos, e.route);
      e.remaining = map.routes[e.route].length - e.dist;
    }
  }

  /** Applies damage with resistances. Returns the damage actually dealt. */
  hit(e: Enemy, amount: number, type: DamageType, src: Tower | null, quiet = false): number {
    if (!e.alive || e.hidden) return 0;
    if (e.ward > 0 && type === 'physical') return 0;
    let mult = e.def.resist[type] ?? 1;
    if (type === 'physical' || type === 'explosive') mult *= 1 - e.def.armor;
    if (e.frostVuln && e.freeze > 0) mult *= 1.25;
    if (e.guard > 0) mult *= 0.65;
    // the Crystal Golem's shell halves every blow until it breaks
    if (e.type === 'golem' && e.summoned < 10) mult *= 0.5;
    // each of the Dev's heads halves its own two kinds of damage while it stands
    if (e.type === 'dev' && e.summoned <= DEV_HEAD[type] * 10) mult *= 0.5;
    if (e.crust > 0) {
      // the salt lets a tenth through; only a real blow chips it, not poison ticking away
      mult *= 0.1;
      if (!quiet && --e.crust === 0) this.crack(e);
    }
    const dmg = amount * mult * (src ? 1 + src.buffPow : 1);
    e.hp -= dmg;
    if (!quiet) e.flash = 1;
    if (src) src.dealt += dmg;
    const g = this.game;
    if (dmg >= 1 && (!quiet || Math.random() < 0.6)) g.hooks.damageText(e.pos.x, e.topY, e.pos.z, Math.round(dmg), type, mult > 1.15 ? 1 : mult < 0.7 ? -1 : 0);
    if (e.hp <= 0) this.kill(e, src);
    return dmg;
  }

  /** The Nhang's crust gives way: it reels, and is open to harm until the salt grows back. */
  private crack(e: Enemy) {
    const g = this.game;
    e.abT = CRUST_REGROW;
    e.stagger = 0.7;
    g.fx.burst(true, e.pos.x, e.pos.y + 2.5, e.pos.z, 26, 8, 0.7, 0.6, 0.05, C.iceW, C.dust, 6, 2, 2);
    g.fx.ring(e.pos.x, e.pos.y + 0.4, e.pos.z, 1, 8, 0.6, C.iceW);
    g.audio.play('explosion');
    if (e.summoned++ === 0) g.hooks.toast('The salt crust cracks. Strike the Nhang before it grows back', 'good');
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
    if (e.def.boss) {
      g.fx.explosion(e.pos.x, e.pos.y + 2, e.pos.z, 7);
      g.fx.ring(e.pos.x, e.pos.y + 0.4, e.pos.z, 1, 16, 1.0, e.type === 'giant' ? C.ice : e.type === 'treant' ? C.poison : C.red);
      g.audio.play('explosion');
    } else if (e.type === 'dragon') {
      g.fx.burst(true, e.pos.x, e.pos.y, e.pos.z, 20, 7, 0.6, 0.6, 0.05, C.fire, C.ember, 6, 1, 1);
    }
    g.audio.play(e.def.scale > 1.5 ? 'deathBig' : 'death');
    g.onKill(e);
  }

  slowDown(e: Enemy, amount: number, time: number) {
    if (e.hidden) return;
    const a = amount * e.def.chill;
    if (a >= e.slow || e.slowT <= 0) e.slow = a;
    e.slowT = Math.max(e.slowT, time);
  }
  freezeFor(e: Enemy, time: number, vuln: boolean) {
    if (e.def.boss) return this.slowDown(e, 0.6, time);
    e.freeze = Math.max(e.freeze, time * e.def.chill);
    e.frostVuln = vuln;
  }
  poison(e: Enemy, dps: number, time: number, slow: boolean, src: Tower | null) {
    if (e.hidden) return;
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
      if (e.guard > 0) e.guard -= dt;
      if (e.def.heal || e.def.guard) this.supportAI(e, dt);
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
      if (e.hidden) sp = e.def.speed * 3;
      else if (e.freeze > 0 || e.stagger > 0) sp = 0;
      else {
        sp *= 1 - Math.min(0.8, e.slow + (e.poisonSlow && e.poisonT > 0 ? 0.15 * e.def.chill : 0));
        if (e.haste > 0) sp *= 1.45;
      }
      e.dist += sp * dt;
      e.phase += e.def.flying ? dt * (e.freeze > 0 ? 1 : 7.5) : sp * dt * e.def.stride;
      this.place(e, time);

      if (e.throwT > 0) e.throwT -= dt;
      if (e.def.raid) this.raidAI(e, dt);
      if (e.def.boss) {
        if (e.type === 'boss') this.bossAI(e, dt);
        else if (e.type === 'wyrm') this.wyrmAI(e, dt);
        else if (e.type === 'treant') this.treantAI(e, dt);
        else if (e.type === 'giant') this.giantAI(e, dt);
        else this.guardianAI(e, dt);
      }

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
        const s = this.spawn(kind, e.hpMul, 0.5, e.dist - 1.5 - k * 0.9, e.route);
        if (s) g.fx.burst(true, s.pos.x, s.pos.y + 1, s.pos.z, 8, 3, 0.5, 0.5, 0.05, C.portal, C.magicD);
      }
      g.audio.play('summon');
      g.hooks.toast('The Warlord summons reinforcements!', 'bad');
    }
  }

  /** Dune Wyrm: dives under the sand (untouchable, fast) and erupts further along with scavengers. */
  private wyrmAI(e: Enemy, dt: number) {
    const g = this.game;
    e.sink += ((e.hidden ? 1 : 0) - e.sink) * Math.min(1, dt * 6);
    e.abT -= dt;
    if (e.hidden) {
      if (Math.random() < dt * 24) g.fx.burst(false, e.pos.x, e.pos.y + 0.3, e.pos.z, 2, 3, 0.7, 0.5, 1.5, C.dust, C.dustD, 5, 1, 2.5, 0.7);
      if (e.abT > 0) return;
      e.hidden = false;
      e.abT = 12;
      e.stagger = 0.9;
      g.fx.stomp(e.pos.x, e.pos.y, e.pos.z, 8);
      g.fx.burst(false, e.pos.x, e.pos.y + 0.5, e.pos.z, 22, 9, 0.9, 0.6, 2.2, C.dust, C.dustD, 14, 0.6, 7, 0.8);
      g.audio.play('roar');
      for (let k = 0; k < 3; k++) this.spawn('goblin', e.hpMul, 0.5, e.dist - 2 - k, e.route);
    } else if (e.abT <= 0 && e.remaining > 26) {
      e.hidden = true;
      e.abT = 2.8;
      e.slow = e.slowT = e.freeze = 0;
      g.fx.burst(false, e.pos.x, e.pos.y + 0.5, e.pos.z, 18, 7, 0.9, 0.6, 2.0, C.dust, C.dustD, 12, 0.6, 6, 0.8);
      g.audio.play('stomp');
      if (e.summoned++ === 0) g.hooks.toast('The Dune Wyrm dives beneath the sand. Nothing can hit it until it surfaces', 'bad');
    }
  }

  /** Antari Hska: binds nearby towers in vines and mends the troops around it. */
  private treantAI(e: Enemy, dt: number) {
    const g = this.game;
    e.abT -= dt;
    if (e.abT <= 0) {
      let any = false;
      for (const t of g.towers) {
        if (Math.hypot(t.x - e.pos.x, t.z - e.pos.z) > 13) continue;
        t.stun = 3.2;
        t.stunFx = 1;
        any = true;
        g.fx.burst(true, t.x, t.y + 1, t.z, 10, 3, 0.7, 0.4, 0.05, C.poison, C.poisonD, -1, 2, 1);
      }
      if (any) {
        e.abT = 13;
        e.stagger = 0.6;
        g.fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, 1, 13, 0.7, C.poison);
        g.audio.play('stomp');
        if (e.summoned++ === 0) g.hooks.toast('Entangle! Vines bind the towers near Antari Hska', 'bad');
      } else e.abT = 1.5;
    }
    e.ab2T -= dt;
    if (e.ab2T <= 0) {
      e.ab2T = 9;
      for (const o of this.list) {
        if (!o.alive || o === e || o.pos.distanceToSquared(e.pos) > 14 * 14) continue;
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.1);
        g.particles.emit(true, o.pos.x, o.aimY, o.pos.z, 0, 2, 0, 0.7, 0.4, 0.05, C.poison, C.poisonD);
      }
    }
  }

  /** Frost Giant: towers near it fire slower, and it freezes the tower that has hurt it most. */
  /**
   * Raiders throw at the nearest tower in reach while they walk. The rules a player can use: it only happens from
   * wave 8, each raider has a fixed number of swings, and a slowed or frozen raider cannot swing.
   */
  private raidAI(e: Enemy, dt: number) {
    const g = this.game, rd = e.def.raid!;
    if (g.wave < RAID_FROM_WAVE || e.raids >= rd.hits || e.freeze > 0 || e.slow > 0) return;
    if ((e.raidT -= dt) > 0) return;
    let best: Tower | null = null, bd = 6.5 * 6.5;
    for (const t of g.towers) {
      const d = (t.x - e.pos.x) ** 2 + (t.z - e.pos.z) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    if (!best) { e.raidT = 0.4; return; }
    e.raidT = rd.every;
    e.raids++;
    // it throws on the move: no pause, and the blow lands when the missile does
    e.throwT = THROW_T;
    const big = e.type === 'troll';
    g.thrown.throwAt(e.pos.x, e.pos.y + e.def.height * 0.9, e.pos.z, best, e.def.name, !big, big ? 0.9 : 0.42);
  }

  private giantAI(e: Enemy, dt: number) {
    const g = this.game;
    e.ab2T -= dt;
    if (e.ab2T <= 0) {
      e.ab2T = 0.25;
      for (const t of g.towers) if (Math.hypot(t.x - e.pos.x, t.z - e.pos.z) < 13) t.chill = 0.45;
    }
    e.abT -= dt;
    if (e.abT > 0) return;
    let best: Tower | null = null;
    for (const t of g.towers) {
      if (t.stun > 0 || Math.hypot(t.x - e.pos.x, t.z - e.pos.z) > 24) continue;
      if (!best || t.dealt > best.dealt) best = t;
    }
    if (!best) {
      e.abT = 1.5;
      return;
    }
    e.abT = 10;
    e.stagger = 0.5;
    best.stun = 4.5;
    best.stunFx = 2;
    g.fx.bolt(e.pos.x, e.pos.y + e.def.height * 0.8, e.pos.z, best.x, best.y + 2, best.z, 0.16, 0.3);
    g.fx.frostNova(best.x, best.y + 1.2, best.z, 4);
    g.fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, 1, 9, 0.6, C.ice);
    g.audio.play('nova');
    if (e.summoned++ === 0) g.hooks.toast('Glacial Grasp! The Frost Giant freezes your strongest tower', 'bad');
  }

  /** Shaman heal pulse and Shield Bearer cover. */
  private supportAI(e: Enemy, dt: number) {
    if ((e.abT -= dt) > 0) return;
    const heal = e.def.heal, r2 = heal ? 49 : 36;
    e.abT = heal ? 3 : 0.4;
    for (const o of this.list) {
      if (!o.alive || o === e || o.def.flying || o.pos.distanceToSquared(e.pos) > r2) continue;
      if (!heal) {
        if (!o.def.guard) o.guard = 0.6;
      } else if (o.hp < o.maxHp) {
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * (o.def.boss ? heal * 0.2 : heal));
        this.game.particles.emit(true, o.pos.x, o.aimY, o.pos.z, 0, 2, 0, 0.6, 0.36, 0.05, C.poison, C.poisonD);
      }
    }
    if (heal) this.game.fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, 0.5, 7, 0.5, C.poison);
  }

  /** Stuns towers within r of the boss; returns how many. */
  private stunNear(e: Enemy, r: number, time: number, look: number): number {
    let n = 0;
    for (const t of this.game.towers) {
      if (Math.hypot(t.x - e.pos.x, t.z - e.pos.z) > r) continue;
      t.stun = time;
      t.stunFx = look;
      n++;
    }
    return n;
  }
  private rift(kind: EnemyId, n: number, e: Enemy, dist: number, gap: number) {
    const g = this.game;
    for (let k = 0; k < n; k++) {
      const s = this.spawn(kind, e.hpMul * 0.45, 0.5, dist - k * gap, e.route);
      if (s) g.fx.burst(true, s.pos.x, s.pos.y + 1, s.pos.z, 8, 3, 0.5, 0.5, 0.05, C.portal, C.magicD);
    }
    g.audio.play('summon');
  }

  /** Blossom Stag, Behemoth, Storm Vishap, Titan, Salt Nhang, Dev, Lich King, Storm Roc, Infernal Lord and Void Herald. */
  private guardianAI(e: Enemy, dt: number) {
    const g = this.game, x = e.pos.x, y = e.pos.y, z = e.pos.z;
    const first = (msg: string) => e.summoned++ === 0 && g.hooks.toast(msg, 'bad');
    e.abT -= dt;
    e.ab2T -= dt;
    switch (e.type) {
      case 'stag': {
        if (e.summoned && e.ab2T > 0) {
          for (const t of g.towers) if (Math.hypot(t.x - x, t.z - z) < STORM_R) t.blind = 0.3;
          if (Math.random() < dt * 30) g.fx.burst(false, x, y + 4, z, 3, 9, 1.1, 0.4, 0.2, PETAL, PETAL_D, 2, 0.8, 5, 0.9);
        }
        if (e.abT > 0) break;
        if (!g.towers.some((t) => Math.hypot(t.x - x, t.z - z) < STORM_R)) { e.abT = 1.5; break; }
        e.abT = STORM_GAP;
        e.ab2T = STORM_T;
        e.stagger = 0.5;
        g.fx.ring(x, y + 0.4, z, 1, STORM_R, 0.8, PETAL);
        g.audio.play('whoosh');
        first('Petal storm! Towers near the Stag can only see what is close to them');
        break;
      }
      case 'behemoth': {
        if (e.abT > 0) break;
        const wet = g.towers.filter((t) => t.id !== 'lightning' && !t.def.support && Math.hypot(t.x - x, t.z - z) < WAVE_R);
        if (!wet.length) { e.abT = 1.5; break; }
        e.abT = WAVE_GAP;
        e.stagger = 0.6;
        for (const t of wet) t.soak = WAVE_T;
        g.fx.ring(x, y + 0.4, z, 1, WAVE_R, 0.9, FLOOD);
        g.fx.ring(x, y + 0.9, z, 1, WAVE_R * 0.8, 1.1, C.iceW);
        g.fx.burst(false, x, y + 0.8, z, 34, 11, 1.0, 0.5, 0.15, FLOOD, FLOOD_D, 12, 1.1, 6, 0.9);
        g.audio.play('stomp');
        g.audio.play('whoosh');
        first('Flood wave! Soaked towers fire at half speed. Lightning towers do not mind the wet');
        break;
      }
      case 'vishap': {
        if (e.abT > 0) break;
        let top: Tower | null = null;
        for (const t of g.towers) if (t.stun <= 0 && Math.hypot(t.x - x, t.z - z) < BOLT_R && (!top || t.y > top.y)) top = t;
        if (!top) { e.abT = 1.5; break; }
        e.abT = BOLT_GAP;
        e.stagger = 0.6;
        g.fx.bolt(top.x + 3, top.y + 30, top.z - 2, top.x, top.y + 3.5, top.z, 0.34, 0.4);
        g.fx.ring(top.x, top.y + 0.4, top.z, 0.5, BOLT_LEAP, 0.5, C.bolt);
        for (const t of g.towers) {
          if (t !== top && Math.hypot(t.x - top.x, t.z - top.z) > BOLT_LEAP) continue;
          t.stun = Math.max(t.stun, BOLT_STUN);
          t.stunFx = 4;
          if (t !== top) g.fx.bolt(top.x, top.y + 3.5, top.z, t.x, t.y + 3, t.z, 0.16, 0.4);
        }
        g.audio.play('lightning');
        g.audio.play('thunder');
        first('Lightning! The highest tower is struck, and the bolt leaps to its neighbours');
        break;
      }
      case 'titan': {
        if (e.abT > 0) break;
        // bury the furthest-reaching tower in range that is still firing
        let best: Tower | null = null;
        for (const t of g.towers) {
          if (t.stun > 0 || Math.hypot(t.x - x, t.z - z) > 22) continue;
          if (!best || t.stats.range > best.stats.range) best = t;
        }
        if (!best) { e.abT = 1.5; break; }
        e.abT = 8;
        e.stagger = 0.6;
        best.stun = 6;
        best.stunFx = 3;
        g.fx.burst(false, best.x, best.y + 2, best.z, 22, 7, 0.9, 0.7, 2.2, C.stone, C.dustD, 14, 0.6, 5, 0.9);
        g.fx.ring(best.x, best.y + 0.4, best.z, 0.5, 4, 0.5, C.dust);
        g.audio.play('stomp');
        first('Rockslide! A boulder buries one of your towers');
        break;
      }
      case 'golem': {
        if (e.summoned < 10) {
          if (e.hp > e.maxHp * 0.5) break;
          e.summoned = 10;
          e.stagger = 0.8;
          g.fx.burst(true, x, y + 2.5, z, 30, 9, 0.7, 0.6, 0.05, C.ice, C.iceD, 0, 2, 0);
          g.fx.ring(x, y + 0.4, z, 1, 9, 0.6, C.iceW);
          g.audio.play('explosion');
          g.hooks.toast('The crystal shell shatters. The Golem charges!', 'bad');
        }
        if (e.ab2T <= 0) { e.ab2T = 0.5; e.haste = 0.8; }
        break;
      }
      case 'nhang': {
        if (e.crust > 0 || e.abT > 0) break;
        e.crust = CRUST_AGAIN;
        g.fx.ring(x, y + 0.4, z, 6, 1, 0.6, C.iceW);
        g.audio.play('nova');
        break;
      }
      case 'dev': {
        const lost = e.summoned / 10;
        if (lost > 1 || e.hp > e.maxHp * (lost ? 1 / 3 : 2 / 3)) break;
        e.summoned += 10;
        e.stagger = 0.8;
        e.haste = 4;
        this.stunNear(e, 11, 2.4, 0);
        g.fx.burst(false, x, y + 5.5, z, 20, 7, 0.9, 0.6, 1.8, C.stone, C.dustD, 14, 1, 4, 0.9);
        g.fx.stomp(x, y, z, 11);
        g.audio.play('roar');
        g.hooks.toast(lost ? 'The witch head falls. Magic and lightning bite in full' : 'The iron head falls. Arrows and shells bite in full', 'bad');
        break;
      }
      case 'kraken': {
        if (e.abT > 0) break;
        // tentacles drag the two nearest working towers under
        let n = 0;
        for (let k = 0; k < 2; k++) {
          let best: Tower | null = null, bd = 17 * 17;
          for (const t of g.towers) {
            const d = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
            if (t.stun <= 0 && d < bd) { bd = d; best = t; }
          }
          if (!best) break;
          best.stun = 4.5;
          best.stunFx = 3;
          g.fx.burst(false, best.x, best.y + 2, best.z, 18, 7, 0.9, 0.7, 2.2, C.ice, C.iceD, 14, 0.6, 5, 0.9);
          g.fx.ring(best.x, best.y + 0.4, best.z, 0.5, 4, 0.5, C.bolt);
          n++;
        }
        if (!n) { e.abT = 1.5; break; }
        e.abT = 10;
        e.stagger = 0.5;
        g.audio.play('roar');
        first('Tentacles! The Kraken drags your nearest towers under');
        break;
      }
      case 'lich': {
        if (e.ab2T <= 0) {
          // feeds on husks that fell nearby since the last check
          e.ab2T = 0.5;
          for (const o of this.list) if (o.dying && o.dieT < 0.5 && o.pos.distanceToSquared(e.pos) < 144) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.004);
        }
        if (e.abT > 0) break;
        e.abT = 13;
        e.stagger = 0.5;
        this.rift('skeleton', 3, e, e.dist - 1.5, 1);
        g.fx.ring(x, y + 0.3, z, 1, 8, 0.7, C.poison);
        first('The Lich King raises the dead');
        break;
      }
      case 'roc': {
        if (e.ward > 0) {
          e.ward -= dt;
          if (Math.random() < dt * 20) g.fx.burst(true, x, y, z, 2, 9, 0.4, 0.3, 0.05, C.bolt, C.boltD, 0, 2, 0);
        }
        if (e.abT <= 0) {
          e.abT = 10;
          e.ward = 2.5;
          g.fx.ring(x, y, z, 1, 10, 0.7, C.bolt);
          g.audio.play('whoosh');
          first('Gale! Arrows are blown aside while the storm rages');
        }
        const frac = e.hp / e.maxHp;
        if ((e.summoned < 10 && frac < 0.66) || (e.summoned < 20 && frac < 0.33)) {
          e.summoned += 10;
          for (let k = 0; k < 2; k++) this.spawn('dragon', e.hpMul * 0.6, 0.5, Math.max(0, e.dist - 6 - k * 4));
          g.audio.play('roar');
          g.hooks.toast('The Storm Roc calls wyverns to its side', 'bad');
        }
        break;
      }
      case 'infernal': {
        if (e.ab2T <= 0) {
          e.ab2T = 0.5;
          for (const o of this.list) if (o.alive && o !== e && o.pos.distanceToSquared(e.pos) < 144) o.haste = 0.8;
          g.fx.burst(true, x, y + 0.4, z, 3, 4, 0.6, 0.5, 0.05, C.fire, C.ember, -2, 1, 1);
        }
        if (e.abT > 0) break;
        if (!this.stunNear(e, 11, 2.6, 0)) { e.abT = 1.5; break; }
        e.abT = 12;
        e.stagger = 0.6;
        g.fx.explosion(x, y + 1, z, 6);
        g.fx.stomp(x, y, z, 11);
        g.audio.play('explosion');
        first('Eruption! Towers near the Infernal Lord are stunned');
        break;
      }
      default: {
        const frac = e.hp / e.maxHp;
        if ((e.summoned < 10 && frac < 0.66) || (e.summoned < 20 && frac < 0.33)) {
          e.summoned += 10;
          g.fx.burst(true, x, y + 2, z, 24, 8, 0.6, 0.6, 0.05, C.portal, C.magicD, 0, 2, 0);
          e.dist += Math.min(10, Math.max(0, e.remaining - 12));
          g.audio.play('whoosh');
          g.hooks.toast('The Void Herald steps through space', 'bad');
        }
        if (e.abT > 0 || e.remaining < 30) break;
        e.abT = 14;
        e.stagger = 0.5;
        this.rift(e.summoned % 2 ? 'knight' : 'orc', 2, e, e.dist + 11, 1.2);
        g.fx.ring(x, y + 0.3, z, 1, 8, 0.7, C.portal);
        e.summoned++;
        if (e.summoned % 10 === 1) g.hooks.toast('A rift opens ahead of the Void Herald', 'bad');
      }
    }
  }

  /** Makes the meshes for a kind of enemy. Troops get theirs at the start, a guardian when it first appears. */
  private ready(id: EnemyId) {
    if (this.meshes[id]) return;
    // limbs are too thin to read as shadows from above; skipping them halves the shadow-pass work
    const casts = (k: PartKind) => ENEMIES[id].scale > 0.6 && (k === 'body' || k.startsWith('head') || k === 'shell' || k === 'wingL' || k === 'wingR');
    this.visuals[id] = enemyVisual(id);
    this.meshes[id] = this.visuals[id].parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, MAT, ENEMIES[id].cap);
      m.count = 0;
      m.castShadow = casts(p.kind);
      m.frustumCulled = false;
      m.setColorAt(0, _c.set(1, 1, 1));
      this.group.add(m);
      return m;
    });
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
      } else y += Math.abs(sn) * 0.07 * sc - e.sink * (e.def.height + 0.8);
      // throwing pose: rear back, then snap forward and rise a little
      if (e.throwT > 0) { const k = 1 - e.throwT / THROW_T; rx += k < 0.4 ? -0.5 * (k / 0.4) : -0.5 + 1.0 * ((k - 0.4) / 0.6) * (1 - (k - 0.4) / 0.6) * 4 * 0.35 + 0.5 * ((k - 0.4) / 0.6); s *= 1 + Math.sin(k * Math.PI) * 0.12; }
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
      if (e.guard > 0) { r *= 1.05; gg *= 1.15; b *= 1.45; }
      const f = e.flash * 3;
      _c.setRGB(r + f, gg + f, b + f);

      const sw = vis.swing * (e.dying ? 0.2 : 1);
      for (let k = 0; k < vis.parts.length; k++) {
        const part = vis.parts[k];
        // heads that have fallen and salt that has cracked are simply not there
        const gone = part.kind === 'headL' ? e.summoned >= 10 : part.kind === 'headR' ? e.summoned >= 20 : part.kind === 'shell' && e.crust <= 0;
        let ax = 0, ay = 0, az = 0;
        switch (part.kind) {
          case 'legL': ax = sn * sw; break;
          case 'legR': ax = -sn * sw; break;
          case 'armL': ax = -sn * sw * 0.8; break;
          case 'armR': ax = sn * sw * 0.45 - 0.6; break;
          case 'shell':
          case 'body': if (e.def.flying) ax = 0; else { az = sn * 0.05; ay = sn * 0.07; } break;
          case 'head': if (e.def.flying) ax = Math.sin(e.phase * 0.5) * 0.12; else { ay = Math.sin(e.phase * 0.5) * 0.14; ax = -vis.lean * 0.8; } break;
          case 'headL': ay = Math.sin(e.phase * 0.5 + 2) * 0.2; ax = Math.sin(time * 1.1) * 0.1; break;
          case 'headR': ay = Math.sin(e.phase * 0.5 + 4) * 0.2; ax = Math.sin(time * 1.3 + 2) * 0.1; break;
          case 'wingL': az = sn * 0.7 + 0.12; break;
          case 'wingR': az = -(sn * 0.7 + 0.12); break;
          case 'tail': ay = Math.sin(e.phase * 0.5) * 0.35; ax = Math.cos(e.phase) * 0.08; break;
        }
        if (vis.writhe) {
          // left and right coil out of step; the arms lash down while it drags towers under
          const side = part.kind.endsWith('L') ? 1 : -1, w = e.dying ? 0.2 : 1, q = time * 1.9 + e.id + side * 0.9;
          if (part.kind.startsWith('arm')) {
            ax = (Math.sin(q) * 0.2 + (e.stagger > 0 ? Math.sin(Math.min(1, e.stagger * 2) * Math.PI) * 0.9 : 0)) * w;
            ay = Math.sin(q * 0.6) * 0.16 * w;
            az = Math.cos(q * 0.8) * 0.14 * w;
          } else if (part.kind.startsWith('leg')) {
            ax = Math.sin(q * 0.7) * 0.04 * w;
            ay = side * sn * sw + Math.sin(q) * 0.07 * w;
          }
        }
        _e2.set(ax, ay, az);
        if (gone) _loc.makeScale(0, 0, 0);
        else _loc.makeRotationFromEuler(_e2);
        _loc.setPosition(part.pivot[0], part.pivot[1], part.pivot[2]);
        _out.multiplyMatrices(_root, _loc);
        meshes[k].setMatrixAt(idx, _out);
        meshes[k].setColorAt(idx, _c);
      }

      if (e.alive && !e.hidden) {
        if ((e.hp < e.maxHp || e === selected || e.def.radius >= 1.2) && bars < MAX_BARS) {
          bp[bars * 3] = e.pos.x;
          bp[bars * 3 + 1] = e.topY;
          bp[bars * 3 + 2] = e.pos.z;
          bd[bars * 3] = e.hp / e.maxHp;
          bd[bars * 3 + 1] = clamp(0.9 + e.def.radius * 0.9, 1.2, 3.4);
          bd[bars * 3 + 2] = e.freeze > 0 || e.slow > 0 || e.crust > 0 ? 1 : 0;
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
      for (const m of this.meshes[id] ?? []) {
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
      if (!e.alive || e.hidden) continue;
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

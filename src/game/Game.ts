import * as THREE from 'three';
import { World, ShadowQuality } from '../render/World';
import { Environment } from '../render/Environment';
import { Particles } from '../render/Particles';
import { Fx, C } from '../render/Fx';
import { CameraRig, View } from '../render/CameraRig';
import { buildTowerModel, TowerModel } from '../render/towerModels';
import { TowerBatch } from '../render/TowerBatch';

/** Players who ask their system for less motion get no camera shake. */
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
import { AudioEngine } from '../audio/AudioEngine';
import { LEVELS, LevelDef, TOTAL_WAVES } from '../config/levels';
import { WaveDef, waveFor, waveHpMul, waveGoldMul, waveClearBonus } from '../config/waves';
import { TOWERS, TowerId, TOWER_ORDER, DamageType, Priority, PRIORITIES } from '../config/towers';
import { ENEMIES, type EnemyId } from '../config/enemies';
import { LevelMap, Pad, WATER_Y } from './LevelMap';
import { EnemySystem, Enemy } from './Enemies';
import { ProjectileSystem } from './Projectiles';
import { Tower, WEAR_MAX } from './Towers';
import { ThrownSystem } from './Thrown';
import { loadJSON, saveJSON } from '../core/util';
import { TRIAL_MAX_WAVES, TRIAL_WAVES, Medal, medalFor, rushBonus, waveGap } from '../config/timeTrial';
import { WIND } from '../render/geo';

export type Phase = 'menu' | 'intro' | 'prep' | 'wave' | 'won' | 'lost';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  shadows: ShadowQuality;
  bloom: boolean;
  cinematic: boolean;
  dmgNumbers: boolean;
  adaptive?: boolean;
  /** Show the frame-rate readout. */
  fps?: boolean;
}

export interface UIHooks {
  damageText(x: number, y: number, z: number, amount: number, type: DamageType, eff: number): void;
  goldText(x: number, y: number, z: number, amount: number): void;
  toast(msg: string, kind?: 'good' | 'bad' | 'info'): void;
  banner(title: string, sub: string, kind?: 'wave' | 'boss' | 'clear'): void;
  selectionChanged(): void;
  phaseChanged(): void;
  castleHit(): void;
  hint(what: 'gold' | 'build'): void;
}

interface Spawn { t: number; type: EnemyId; hp: number; r: number; w: number }

/** How a finished Time Challenge went. `best` is the record before this run. */
export interface TrialResult { time: number; medal: Medal; best: number | null; record: boolean }

const noHooks: UIHooks = { damageText() {}, goldText() {}, toast() {}, banner() {}, selectionChanged() {}, phaseChanged() {}, castleHit() {}, hint() {} };

/** Terrain-draped range indicator. */
class RangeRing {
  readonly group = new THREE.Group();
  private fill: THREE.Mesh;
  private edge: THREE.Mesh;
  private key = '';
  private static SEG = 64;
  private static RINGS = 5;

  constructor() {
    const S = RangeRing.SEG, R = RangeRing.RINGS;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((R * S + 1) * 3), 3));
    const idx: number[] = [];
    for (let s = 0; s < S; s++) idx.push(0, 1 + ((s + 1) % S), 1 + s);
    for (let r = 0; r < R - 1; r++)
      for (let s = 0; s < S; s++) {
        const a = 1 + r * S + s, b = 1 + r * S + ((s + 1) % S), c = a + S, d = b + S;
        idx.push(a, b, c, b, d, c);
      }
    fg.setIndex(idx);
    this.fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 2 * 3), 3));
    const ei: number[] = [];
    for (let s = 0; s < S; s++) {
      const a = s * 2, b = ((s + 1) % S) * 2;
      ei.push(a, b, a + 1, b, b + 1, a + 1);
    }
    eg.setIndex(ei);
    this.edge = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.fill.frustumCulled = this.edge.frustumCulled = false;
    this.fill.renderOrder = 5;
    this.edge.renderOrder = 6;
    this.group.add(this.fill, this.edge);
    this.group.visible = false;
  }

  show(map: LevelMap, x: number, z: number, r: number, color: number) {
    this.group.visible = true;
    (this.fill.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.edge.material as THREE.MeshBasicMaterial).color.setHex(color);
    const key = `${x.toFixed(1)},${z.toFixed(1)},${r}`;
    if (key === this.key) return;
    this.key = key;
    const S = RangeRing.SEG, R = RangeRing.RINGS;
    const fp = this.fill.geometry.attributes.position as THREE.BufferAttribute;
    const ep = this.edge.geometry.attributes.position as THREE.BufferAttribute;
    const h = (px: number, pz: number) => Math.max(WATER_Y, map.heightAt(px, pz)) + 0.22;
    fp.setXYZ(0, x, h(x, z), z);
    for (let ri = 0; ri < R; ri++) {
      const rr = (r * (ri + 1)) / R;
      for (let s = 0; s < S; s++) {
        const a = (s / S) * Math.PI * 2;
        const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
        const y = h(px, pz);
        fp.setXYZ(1 + ri * S + s, px, y, pz);
        if (ri === R - 1) {
          ep.setXYZ(s * 2, px, y + 0.05, pz);
          ep.setXYZ(s * 2 + 1, x + Math.cos(a) * (rr - 0.28), y + 0.05, z + Math.sin(a) * (rr - 0.28));
        }
      }
    }
    fp.needsUpdate = ep.needsUpdate = true;
  }
  hide() {
    this.group.visible = false;
  }
}

export class Game {
  readonly world: World;
  readonly cam: CameraRig;
  readonly audio = new AudioEngine();
  readonly particles: Particles;
  readonly fx: Fx;
  readonly enemies: EnemySystem;
  readonly projectiles: ProjectileSystem;
  readonly thrown: ThrownSystem;
  readonly towers: Tower[] = [];
  readonly towerGroup = new THREE.Group();
  readonly towerBatch = new TowerBatch();
  map!: LevelMap;
  env!: Environment;
  level!: LevelDef;
  levelIndex = 0;

  phase: Phase = 'menu';
  attract = true;
  paused = false;
  speed = 1;
  time = 0;
  realTime = 0;
  gold = 0;
  lives = 0;
  maxLives = 0;
  /** Number of waves started so far (0 before the first). */
  wave = 0;
  private spawnQ: Spawn[] = [];
  /** Crossroads mode: the realm is played on its branching road. */
  cross = false;
  /** Time Challenge: the classic road against the clock (see config/timeTrial). */
  trial = false;
  /** Battle seconds since the first wave was called. */
  clock = 0;
  /** Time Challenge: seconds until the next wave comes by itself. */
  nextIn = 0;
  trialResult: TrialResult | null = null;
  /** Best Time Challenge time per realm, in seconds. */
  trials: Record<string, number>;
  /** Time Challenge: waves on the road, oldest first, with how many of their enemies are still to be beaten. */
  private open: { w: number; left: number }[] = [];
  private plan: { w: number; r: number[] } | null = null;
  private waveT = 0;
  private attractT = 0;
  stats = { kills: 0, earned: 0, built: 0, leaked: 0, time: 0 };

  selectedTower: Tower | null = null;
  selectedEnemy: Enemy | null = null;
  placing: TowerId | null = null;
  private hoverPad: Pad | null = null;
  hooks: UIHooks = noHooks;
  settings: Settings;
  progress: Record<string, number>;

  private ring = new RangeRing();
  private ghosts = new Map<TowerId, TowerModel>();
  private ghost: TowerModel | null = null;
  private ghostOk = new THREE.MeshBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.45, depthWrite: false });
  private ghostBad = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.4, depthWrite: false });
  private selRing: THREE.Mesh;
  private raidWarned = false;
  private smokeT = 0;
  private torchT = 0;
  private _v = new THREE.Vector3();
  private _s = new THREE.Sphere();

  constructor(canvas: HTMLCanvasElement) {
    this.settings = loadJSON<Settings>('aegis.settings', { master: 0.8, music: 0.55, sfx: 0.8, shadows: 'low', bloom: true, cinematic: true, dmgNumbers: true });
    this.progress = loadJSON<Record<string, number>>('aegis.progress', {});
    this.trials = loadJSON<Record<string, number>>('aegis.trials', {});
    this.world = new World(canvas);
    this.cam = new CameraRig(this.world.camera, canvas);
    this.particles = new Particles(this.world.pointScale);
    this.fx = new Fx(this.particles);
    this.enemies = new EnemySystem(this);
    this.projectiles = new ProjectileSystem(this);
    this.thrown = new ThrownSystem(this);
    this.ghostOk.userData.shared = this.ghostBad.userData.shared = true;

    const rg = new THREE.RingGeometry(0.82, 1, 32);
    rg.rotateX(-Math.PI / 2);
    this.selRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.9, 0.6), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.selRing.visible = false;

    this.world.scene.add(this.towerGroup, this.towerBatch.group, this.enemies.group, this.projectiles.group, this.thrown.group, this.particles.group, this.fx.group, this.ring.group, this.selRing);

    this.cam.onClick = (ray, button, shift) => this.click(ray, button, shift);
    this.cam.onHover = (ray) => this.hover(ray);
    this.applySettings();
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVolumes(s.master, s.sfx, s.music);
    this.world.setShadows(s.shadows);
    this.world.setBloom(s.bloom);
    this.world.setAdaptive(s.adaptive !== false);
    saveJSON('aegis.settings', s);
  }

  // ------------------------------------------------------------ level flow
  private buildLevel(index: number, cross = false) {
    this.clearLevel();
    this.levelIndex = index;
    const base = LEVELS[index];
    this.cross = cross && !!base.cross;
    this.plan = null;
    // crossroads is the same realm on another road; its own id keeps its stars apart
    this.level = this.cross ? { ...base, ...base.cross!, id: base.id + '+x' } : base;
    this.map = new LevelMap(this.level);
    this.env = new Environment(this.map, this.level.palette);
    this.world.scene.add(this.env.group);
    this.world.applyPalette(this.level.palette);
    this.cam.heightAt = (x, z) => this.map.heightAt(x, z);
    const b = this.level.biome;
    this.audio.setAmbient(b === 'jungle' ? 'jungle' : b === 'graveyard' || b === 'sky' || b === 'void' || b === 'cave' ? 'snow' : this.level.ambient);
  }

  private clearLevel() {
    for (const t of this.towers) t.dispose();
    this.towers.length = 0;
    this.enemies.clear();
    this.projectiles.clear();
    this.thrown.clear();
    this.fx.clear();
    this.env?.dispose();
    this.selectedTower = null;
    this.selectedEnemy = null;
    this.setPlacing(null);
    this.ring.hide();
    this.selRing.visible = false;
    this.spawnQ.length = 0;
  }

  /**
   * Low cinematic shots near the map edge can put the camera inside a peak or behind a ridge.
   * Swing the shot around its target, then raise it, until the camera is over the map and has a clear
   * line to what it is looking at.
   */
  private clearShot(v: View): View {
    const map = this.map;
    const ok = (yaw: number, pitch: number) => {
      const cp = Math.cos(pitch), cy = 2.5 + Math.sin(pitch) * v.dist;
      const cx = v.x + Math.sin(yaw) * cp * v.dist, cz = v.z + Math.cos(yaw) * cp * v.dist;
      if (Math.abs(cx) > 118 || Math.abs(cz) > 118) return false;
      // a shot of anything but the citadel must not put the citadel between the eye and its subject
      const k = map.castle, dx = v.x - cx, dz = v.z - cz;
      if (Math.hypot(v.x - k.x, v.z - k.z) > 8) {
        const t = Math.max(0, Math.min(1, ((k.x - cx) * dx + (k.z - cz) * dz) / (dx * dx + dz * dz)));
        if (Math.hypot(cx + dx * t - k.x, cz + dz * t - k.z) < 15) return false;
      }
      for (let i = 0; i <= 6; i++) {
        const t = i / 8;
        if (cy + (2.5 - cy) * t < map.heightAt(cx + (v.x - cx) * t, cz + (v.z - cz) * t) + 1.5) return false;
      }
      return true;
    };
    for (const up of [0, 0.2, 0.4])
      for (const d of [0, -0.5, 0.5, -1, 1, -1.6, 1.6, -2.3, 2.3, 3.14])
        if (ok(v.yaw + d, v.pitch + up)) return d || up ? { ...v, yaw: v.yaw + d, pitch: v.pitch + up } : v;
    return { ...v, pitch: 1 };
  }

  homeView(): View {
    // frame this realm's own road, portal and citadel: the roads are not centred on the map
    const m = this.map, pts: [number, number][] = [...this.level.path, ...(this.level.forks ?? []).flatMap((f) => f.path), [m.castle.x, m.castle.z]];
    const v = this.cam.fit(pts, this.level.camYaw, 0.92);
    // the player can pull back a little past the full view and pan only over the realm itself
    // limits follow the realm, with 40% more room than a tight fit: zoom out to 1.6x the full view,
    // pan 40% past the road's own extent
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, hx = ((x1 - x0) / 2 + 6) * 1.4, hz = ((z1 - z0) / 2 + 6) * 1.4;
    this.cam.maxDist = Math.min(210, v.dist * 1.6);
    this.cam.bounds = [Math.max(-95, mx - hx), Math.min(95, mx + hx), Math.max(-95, mz - hz), Math.min(95, mz + hz)];
    this.cam.home = { x: v.x, z: v.z, dist: v.dist };
    return v;
  }

  /** Menu backdrop: a self-playing battle on the chosen map. */
  startAttract(index = 0) {
    this.buildLevel(index);
    this.trial = false;
    this.attract = true;
    this.phase = 'menu';
    this.paused = false;
    this.speed = 1;
    this.gold = 0;
    this.lives = this.maxLives = 20;
    this.raidWarned = false;
    this.wave = 0;
    const order: TowerId[] = ['archer', 'cannon', 'ice', 'magic', 'lightning', 'poison', 'archer', 'magic'];
    let k = 0;
    this.map.pads.forEach((p, i) => {
      if (i % 2) return;
      const t = new Tower(this, order[k++ % order.length], p);
      if (k % 3 === 0) t.upgrade();
      if (k % 5 === 0) {
        t.upgrade();
        t.upgrade();
      }
      this.towers.push(t);
    });
    this.env.refreshPadRings();
    this.cam.enabled = false;
    this.cam.autoOrbit = true;
    const c = this.map.castle;
    this.cam.setView({ x: c.x * 0.25, z: c.z * 0.25, yaw: this.level.camYaw + 0.4, pitch: 0.5, dist: 78 }, true);
    this.audio.setMusic('menu');
    this.hooks.phaseChanged();
  }

  startLevel(index: number, cross = false, trial = false) {
    this.buildLevel(index, cross && !trial);
    this.trial = trial;
    this.clock = 0;
    this.trialResult = null;
    this.open.length = 0;
    this.attract = false;
    this.paused = false;
    this.speed = 1;
    this.gold = this.level.startGold;
    this.lives = this.maxLives = this.level.lives;
    this.wave = 0;
    this.waveT = 0;
    this.time = 0;
    this.stats = { kills: 0, earned: 0, built: 0, leaked: 0, time: 0 };
    this.env.refreshPadRings();
    this.cam.autoOrbit = false;
    this.cam.enabled = true;
    this.audio.setMusic('calm');
    this.phase = 'intro';

    const m = this.map, s = m.spawn, c = m.castle;
    const mid = new THREE.Vector3();
    m.pathPos(m.length * 0.5, 0, mid);
    this.cam.setView(this.clearShot({ x: s.x, z: s.z, yaw: s.yaw + Math.PI + 0.5, pitch: 0.34, dist: 30 }), true);
    this.audio.play('whoosh');
    this.cam.play(
      [
        { view: this.clearShot({ x: mid.x, z: mid.z, yaw: this.level.camYaw + 0.9, pitch: 0.55, dist: 58 }), dur: 2.3 },
        // far enough back, and aimed at the middle of the walls, that the whole citadel is in frame up to its spires
        { view: { ...this.clearShot({ x: c.x, z: c.z, yaw: c.yaw + 0.55, pitch: 0.3, dist: 66 }), h: c.y + 11 }, dur: 2.2, hold: 0.5 },
        { view: this.homeView(), dur: 2.0 },
      ],
      () => {
        if (this.phase !== 'intro') return;
        this.phase = 'prep';
        this.hooks.phaseChanged();
        this.hooks.banner(this.trial ? 'Time Challenge' : this.level.name, this.trial ? 'The clock starts with your first wave' : 'Build your defenses, then call the first wave', 'wave');
      },
    );
    this.hooks.phaseChanged();
  }

  get nextWave(): WaveDef | null {
    return this.wave < this.totalWaves ? waveFor(this.level, this.wave) : null;
  }
  get currentWave(): WaveDef | null {
    return this.wave > 0 ? waveFor(this.level, this.wave - 1) : null;
  }
  get enemiesLeft() {
    return this.enemies.aliveCount + this.spawnQ.length;
  }

  /** Which road each group of wave `w` (0-based) takes. Drawn once per wave, so the preview and the wave agree. */
  private routesFor(w: number): number[] {
    if (!this.plan || this.plan.w !== w) {
      const n = this.map.routes.length;
      this.plan = { w, r: waveFor(this.level, w).groups.map(() => (n > 1 ? Math.floor(Math.random() * n) : 0)) };
    }
    return this.plan.r;
  }

  /** How many walkers of the shown wave take each road; null on a single-road realm. */
  roadShare(): { name: string; count: number }[] | null {
    if (this.map.routes.length < 2) return null;
    const prep = this.phase === 'prep' || this.phase === 'intro', w = prep ? this.wave : this.wave - 1;
    if (w < 0 || w >= 20) return null;
    const plan = this.routesFor(w), out = this.map.routes.map((R) => ({ name: R.name, count: 0 }));
    waveFor(this.level, w).groups.forEach((grp, i) => { if (!ENEMIES[grp.type].flying) out[plan[i]].count += grp.count; });
    return out;
  }

  /** Waves in this match. */
  get totalWaves() {
    return this.trial ? TRIAL_WAVES : TOTAL_WAVES;
  }
  /** Waves on the road in a Time Challenge. */
  get wavesOut() {
    return this.open.length;
  }
  /** Time Challenge: the next wave may join the ones already on the road. */
  get canRush() {
    return this.trial && this.phase === 'wave' && this.wave < this.totalWaves && this.open.length < TRIAL_MAX_WAVES;
  }
  /** Time Challenge: the countdown to the next wave is on. It starts with the first wave, which is the player's to call. */
  get counting() {
    return this.trial && this.wave > 0 && this.wave < this.totalWaves && (this.phase === 'wave' || this.phase === 'prep');
  }
  /** Gold for calling the next wave right now. */
  get rushGold() {
    return this.counting ? rushBonus(this.wave, this.nextIn, waveGap(this.level.id)) : 0;
  }

  /** One of wave `w`'s own enemies is dead or through the gate; the last one pays the wave's bonus. */
  private settle(w: number) {
    const i = this.open.findIndex((o) => o.w === w);
    if (i < 0 || --this.open[i].left > 0) return;
    this.open.splice(i, 1);
    const bonus = waveClearBonus(w);
    this.gold += bonus;
    this.stats.earned += bonus;
    for (const t of this.towers) { t.wear = 0; t.braced = false; }
    this.audio.play('waveClear');
    this.hooks.toast(`Wave ${w + 1} cleared · +${bonus} gold`, 'good');
    this.hooks.phaseChanged();
  }

  startWave() {
    if (this.paused) return;
    const rush = this.canRush;
    if (this.phase !== 'prep' && !rush) {
      if (this.trial && this.phase === 'wave' && this.wave < this.totalWaves) {
        this.audio.play('error');
        this.hooks.toast(`${TRIAL_MAX_WAVES} waves are already on the road. Clear one first.`, 'bad');
      }
      return;
    }
    const w = this.wave, def = waveFor(this.level, w), early = this.rushGold;
    this.gold += early;
    this.stats.earned += early;
    this.wave++;
    this.phase = 'wave';
    if (!rush) {
      this.waveT = 0;
      this.spawnQ.length = 0;
      this.open.length = 0;
    }
    const t0 = this.waveT, total = def.groups.reduce((n, x) => n + x.count, 0);
    if (this.trial) {
      this.open.push({ w, left: total });
      this.nextIn = waveGap(this.level.id);
    }
    const base = waveHpMul(w) * this.level.hpMul;
    const plan = this.routesFor(w);
    def.groups.forEach((grp, gi) => {
      for (let k = 0; k < grp.count; k++) this.spawnQ.push({ t: t0 + (grp.delay ?? 0) + k * grp.gap + 1.2, type: grp.type, hp: base * (grp.hp ?? 1), r: plan[gi], w });
    });
    this.spawnQ.sort((a, b) => a.t - b.t);
    const boss = def.special === 'boss' || def.special === 'final';
    this.audio.play('horn');
    this.audio.setMusic(boss ? 'boss' : 'battle');
    this.hooks.banner(`Wave ${this.wave}`, early ? `${def.name} · +${early} gold` : def.name, boss ? 'boss' : 'wave');
    if (def.hint) this.hooks.toast(def.hint, 'info');
    // the camera only leaves the player's hands for a boss: wave 10 and the final wave, never against the clock
    if (this.settings.cinematic && boss && !this.trial) {
      const s = this.map.spawn, back = { ...this.cam.goal };
      this.cam.play([
        { view: this.clearShot({ x: s.x, z: s.z, yaw: s.yaw + Math.PI - 0.6, pitch: 0.42, dist: 34 }), dur: 1.3, hold: 1.5 },
        { view: back, dur: 1.2 },
      ]);
    }
    this.hooks.phaseChanged();
  }

  private waveCleared() {
    // a Time Challenge has paid each wave as it fell
    const bonus = this.trial ? 0 : waveClearBonus(this.wave - 1);
    this.gold += bonus;
    this.stats.earned += bonus;
    if (this.wave >= this.totalWaves) {
      this.phase = 'won';
      if (this.trial) this.finishTrial();
      else {
        this.progress[this.level.id] = Math.max(this.progress[this.level.id] ?? 0, this.stars);
        saveJSON('aegis.progress', this.progress);
      }
      this.audio.setMusic('calm');
      this.audio.play('victory');
      this.setPlacing(null);
      const c = this.map.castle;
      this.cam.play([{ view: { x: c.x, z: c.z, yaw: c.yaw + 0.4, pitch: 0.4, dist: 44 }, dur: 2.5 }]);
      this.cam.autoOrbit = true;
    } else {
      this.phase = 'prep';
      for (const t of this.towers) { t.wear = 0; t.braced = false; }
      this.audio.setMusic('calm');
      this.audio.play('waveClear');
      if (this.trial) this.hooks.banner('Road Clear', 'Call the next wave now for more gold', 'clear');
      else this.hooks.banner('Wave Cleared', `+${bonus} gold`, 'clear');
    }
    this.hooks.phaseChanged();
  }

  private finishTrial() {
    const id = this.level.id, best = this.trials[id] ?? null, time = this.clock;
    const record = best === null || time < best;
    this.trialResult = { time, medal: medalFor(id, time), best, record };
    if (!record) return;
    this.trials[id] = time;
    saveJSON('aegis.trials', this.trials);
  }

  get stars() {
    const f = this.lives / this.maxLives;
    return f >= 0.9 ? 3 : f >= 0.5 ? 2 : 1;
  }

  onKill(e: Enemy) {
    if (this.selectedEnemy === e) this.selectEnemy(null);
    if (this.attract) return;
    this.gold += e.gold;
    this.stats.earned += e.gold;
    this.stats.kills++;
    this.hooks.goldText(e.pos.x, e.topY + 0.4, e.pos.z, e.gold);
    this.fx.coins(e.pos.x, e.aimY, e.pos.z, Math.min(12, 2 + Math.round(e.gold / 8)));
    this.audio.play('coin');
    this.settle(e.wave);
  }

  onLeak(e: Enemy) {
    if (this.selectedEnemy === e) this.selectEnemy(null);
    const g = this.env.gatePos;
    this.fx.burst(true, g.x, g.y, g.z, 10, 4, 0.5, 0.6, 0.05, C.portal, C.red);
    if (this.attract || this.phase === 'lost' || this.phase === 'won') return;
    this.lives = Math.max(0, this.lives - e.def.damage);
    this.stats.leaked++;
    this.fx.castleHit(g.x, g.y + 1, g.z);
    this.audio.play('castleHit');
    this.hooks.castleHit();
    if (this.lives <= 0) {
      this.phase = 'lost';
      this.setPlacing(null);
      this.audio.setMusic('off');
      this.audio.play('defeat');
      const c = this.map.castle;
      this.fx.explosion(c.x, c.y + 6, c.z, 9);
      this.cam.play([{ view: { x: c.x, z: c.z, yaw: c.yaw + 0.5, pitch: 0.45, dist: 42 }, dur: 2.2 }]);
      this.cam.autoOrbit = true;
      this.hooks.phaseChanged();
    } else this.settle(e.wave);
  }

  // --------------------------------------------------------------- actions
  setPlacing(id: TowerId | null) {
    if (id && (this.phase === 'won' || this.phase === 'lost' || this.phase === 'menu')) return;
    this.placing = id;
    if (this.ghost) this.ghost.root.removeFromParent();
    this.ghost = null;
    if (id) {
      if (this.selectedTower || this.selectedEnemy) {
        this.selectedTower = null;
        this.selectedEnemy = null;
      }
      let g = this.ghosts.get(id);
      if (!g) {
        g = buildTowerModel(id, 1);
        g.root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            const old = m.material as THREE.Material;
            if (!old.userData.shared) old.dispose();
            m.material = this.ghostOk;
            m.castShadow = m.receiveShadow = false;
          }
        });
        this.ghosts.set(id, g);
      }
      this.ghost = g;
      g.root.visible = false;
      this.world.scene.add(g.root);
    } else this.ring.hide();
    this.env?.showPadRings(!!id);
    this.hooks.selectionChanged();
    this.refreshRing();
  }

  build(id: TowerId, pad: Pad): boolean {
    const cost = TOWERS[id].levels[0].cost;
    if (pad.tower) return false;
    if (this.gold < cost) {
      this.audio.play('error');
      this.hooks.hint('gold');
      return false;
    }
    this.gold -= cost;
    const t = new Tower(this, id, pad);
    this.towers.push(t);
    this.stats.built++;
    this.fx.buildPoof(t.x, t.y, t.z);
    this.audio.play('build');
    this.env.refreshPadRings();
    return true;
  }

  /**
   * A raider's missile landing. Each one shakes the tower for a moment; the third in one wave costs it a level,
   * and a level I tower is torn down. Wear is mended when the wave is cleared.
   */
  strikeTower(t: Tower, by: string) {
    // a tower loses at most one level per wave
    if (!t.braced) t.wear++;
    t.stun = Math.max(t.stun, 0.8);
    t.pulse = 1;
    this.fx.ring(t.x, t.y + 0.4, t.z, 0.6, 4.5, 0.5, [1, 0.35, 0.2]);
    this.audio.play('thunk');
    if (!this.raidWarned) {
      this.raidWarned = true;
      this.hooks.toast(`${by.endsWith('us') ? by.slice(0, -2) + 'i' : by + 's'} are striking your towers. Three blows in one wave cost a tower a level, once per wave. Slowed or frozen raiders cannot swing.`, 'bad');
    }
    if (t.wear < WEAR_MAX) { if (t === this.selectedTower) this.hooks.selectionChanged(); return; }
    t.wear = 0;
    this.fx.buildPoof(t.x, t.y, t.z);
    this.audio.play('explosion');
    if (t.level > 1) {
      t.downgrade();
      t.braced = true;
      this.hooks.toast(`${t.def.name} battered down to level ${'I'.repeat(t.level)}`, 'bad');
    } else {
      this.hooks.toast(`${t.def.name} destroyed`, 'bad');
      t.dispose();
      this.towers.splice(this.towers.indexOf(t), 1);
      if (this.selectedTower === t) this.selectedTower = null;
      this.env.refreshPadRings();
    }
    this.hooks.selectionChanged();
    this.refreshRing();
  }

  upgradeSelected() {
    const t = this.selectedTower;
    if (!t || !t.next) return;
    if (this.gold < t.next.cost) {
      this.audio.play('error');
      this.hooks.hint('gold');
      return;
    }
    this.gold -= t.next.cost;
    t.upgrade();
    this.fx.upgradeFx(t.x, t.y, t.z, t.model.height);
    this.audio.play('upgrade');
    this.hooks.selectionChanged();
    this.refreshRing();
  }

  sellSelected() {
    const t = this.selectedTower;
    if (!t) return;
    const v = t.sellValue;
    this.gold += v;
    this.hooks.goldText(t.x, t.y + 3, t.z, v);
    this.fx.buildPoof(t.x, t.y, t.z);
    this.fx.coins(t.x, t.y + 2, t.z, 10);
    this.audio.play('sell');
    t.dispose();
    this.towers.splice(this.towers.indexOf(t), 1);
    this.selectedTower = null;
    this.env.refreshPadRings();
    this.hooks.selectionChanged();
    this.refreshRing();
  }

  setPriority(p: Priority) {
    if (!this.selectedTower) return;
    this.selectedTower.priority = p;
    this.selectedTower.target = null;
    this.hooks.selectionChanged();
  }
  cyclePriority() {
    const t = this.selectedTower;
    if (!t) return;
    const i = PRIORITIES.findIndex((p) => p.id === t.priority);
    this.setPriority(PRIORITIES[(i + 1) % PRIORITIES.length].id);
  }

  selectTower(t: Tower | null) {
    this.selectedTower = t;
    this.selectedEnemy = null;
    if (t) this.audio.play('select');
    this.hooks.selectionChanged();
    this.refreshRing();
  }
  selectEnemy(e: Enemy | null) {
    this.selectedEnemy = e;
    if (e) {
      this.selectedTower = null;
      this.audio.play('select');
    }
    this.hooks.selectionChanged();
    this.refreshRing();
  }
  focusSelection() {
    if (this.selectedTower) this.cam.focus(this.selectedTower.x, this.selectedTower.z, 42);
    else if (this.selectedEnemy) this.cam.focus(this.selectedEnemy.pos.x, this.selectedEnemy.pos.z, 36);
    else this.cam.setView(this.homeView());
  }

  togglePause(v?: boolean) {
    if (this.phase === 'menu' || this.phase === 'won' || this.phase === 'lost') return;
    this.paused = v ?? !this.paused;
    this.hooks.phaseChanged();
  }
  setSpeed(s: number) {
    this.speed = s;
    this.hooks.phaseChanged();
  }

  private refreshRing() {
    const t = this.selectedTower;
    if (this.placing) return;
    if (t) this.ring.show(this.map, t.x, t.z, t.stats.range, 0xffe6a0);
    else this.ring.hide();
  }

  // ----------------------------------------------------------------- input
  private padUnder(ray: THREE.Ray, occupied: boolean | null): Pad | null {
    let best: Pad | null = null, bd = 1e9;
    for (const p of this.map.pads) {
      if (occupied !== null && !!p.tower !== occupied) continue;
      const tall = p.tower ? (p.tower as Tower).model.height : 0;
      // test a few spheres up the tower so clicking anywhere on it works
      for (let h = 0.4; h <= Math.max(0.4, tall); h += 1.6) {
        this._s.center.set(p.x, p.y + h, p.z);
        this._s.radius = p.tower ? 1.7 : 2.3;
        if (ray.intersectsSphere(this._s)) {
          const d = ray.origin.distanceToSquared(this._s.center);
          if (d < bd) {
            bd = d;
            best = p;
          }
          break;
        }
      }
    }
    return best;
  }

  private groundPoint(ray: THREE.Ray, out: THREE.Vector3): boolean {
    let prev = 0;
    for (let t = 4; t < 400; t += 3) {
      ray.at(t, out);
      if (out.y < this.map.heightAt(out.x, out.z)) {
        let lo = prev, hi = t;
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) / 2;
          ray.at(mid, out);
          if (out.y < this.map.heightAt(out.x, out.z)) hi = mid;
          else lo = mid;
        }
        ray.at(hi, out);
        return true;
      }
      prev = t;
    }
    return false;
  }

  private hoverT = 0;
  private hover(ray: THREE.Ray) {
    if (this.attract || !this.map) return;
    const canvas = this.world.canvas;
    if (this.placing && this.ghost) {
      const def = TOWERS[this.placing];
      const pad = this.padUnder(ray, null);
      this.hoverPad = pad;
      const g = this.ghost;
      let ok = false;
      if (pad) {
        ok = !pad.tower && this.gold >= def.levels[0].cost;
        g.root.visible = !pad.tower;
        g.root.position.set(pad.x, pad.y + 0.34, pad.z);
        this.ring.show(this.map, pad.x, pad.z, def.levels[0].range, ok ? 0x8dffb0 : 0xff6a5a);
      } else if (this.realTime - this.hoverT > 0.03 && this.groundPoint(ray, this._v)) {
        this.hoverT = this.realTime;
        g.root.visible = true;
        g.root.position.copy(this._v);
        this.ring.show(this.map, Math.round(this._v.x * 2) / 2, Math.round(this._v.z * 2) / 2, def.levels[0].range, 0xff6a5a);
      }
      const mat = ok ? this.ghostOk : this.ghostBad;
      g.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat;
      });
      canvas.style.cursor = pad && ok ? 'pointer' : 'not-allowed';
      return;
    }
    const over = this.padUnder(ray, true) || this.enemies.pick(ray) || this.padUnder(ray, false);
    canvas.style.cursor = over ? 'pointer' : 'default';
  }

  private click(ray: THREE.Ray, button: number, shift: boolean) {
    if (this.attract || this.phase === 'menu' || this.phase === 'intro') return;
    if (button === 2) {
      if (this.placing) this.setPlacing(null);
      else if (this.selectedTower || this.selectedEnemy) this.selectTower(null);
      return;
    }
    if (button !== 0) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.placing) {
      const pad = this.padUnder(ray, null);
      if (pad && !pad.tower) {
        const id = this.placing;
        if (this.build(id, pad) && !shift) {
          this.setPlacing(null);
          this.selectTower(pad.tower as Tower);
        }
      } else if (pad?.tower) {
        this.setPlacing(null);
        this.selectTower(pad.tower as Tower);
      } else this.audio.play('error');
      return;
    }
    const tp = this.padUnder(ray, true);
    if (tp) return this.selectTower(tp.tower as Tower);
    const e = this.enemies.pick(ray);
    if (e) return this.selectEnemy(e);
    const fp = this.padUnder(ray, false);
    if (fp) {
      this.selectTower(null);
      this.hooks.hint('build');
      this.audio.play('click');
      return;
    }
    if (this.selectedTower || this.selectedEnemy) this.selectTower(null);
  }

  // ------------------------------------------------------------------ loop
  private sim(dt: number) {
    this.time += dt;
    if (this.trial && this.wave > 0 && (this.phase === 'wave' || this.phase === 'prep')) this.clock += dt;
    if (this.counting) {
      this.nextIn = Math.max(0, this.nextIn - dt);
      // with the road full the wave waits at the portal until there is room
      if (this.nextIn === 0 && (this.phase === 'prep' || this.canRush)) this.startWave();
    }
    if (this.phase === 'wave') {
      this.stats.time += dt;
      this.waveT += dt;
      const q = this.spawnQ;
      while (q.length && q[0].t <= this.waveT) {
        const s = q[0];
        const e = this.enemies.spawn(s.type, s.hp, waveGoldMul(s.w), 0, s.r);
        if (!e) {
          s.t += 0.5;
          break;
        }
        e.wave = s.w;
        q.shift();
        const p = this.env.portalPos;
        this.fx.burst(true, p.x, e.def.flying ? p.y + 1 : p.y - 1.2, p.z, 8, 4, 0.5, 0.7, 0.05, C.portal, C.magicD);
        if (e.def.boss) {
          this.audio.play('roar');
          this.fx.stomp(e.pos.x, e.pos.y, e.pos.z, 9);
        }
      }
    } else if (this.attract) {
      this.attractT -= dt;
      if (this.attractT <= 0) {
        this.attractT = 0.9 + Math.random() * 1.4;
        const r = Math.random();
        const type: EnemyId = r < 0.4 ? 'goblin' : r < 0.62 ? 'skeleton' : r < 0.8 ? 'orc' : r < 0.92 ? 'knight' : r < 0.97 ? 'troll' : 'dragon';
        this.enemies.spawn(type, 2.2, 1);
      }
    }

    this.enemies.update(dt, this.time);
    for (const t of this.towers) t.update(dt, this.time);
    this.projectiles.update(dt);
    this.thrown.update(dt);
    this.fx.update(dt);
    this.particles.update(dt);

    if (this.phase === 'wave' && !this.spawnQ.length && this.enemies.aliveCount === 0) this.waveCleared();

    // ambient emitters: portal wisps, torches, castle damage
    const P = this.particles, env = this.env;
    this.torchT -= dt;
    if (this.torchT <= 0) {
      this.torchT = 0.07;
      for (const t of env.torches) P.emit(true, t.x + (Math.random() - 0.5) * 0.1, t.y + 0.1, t.z + (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), (Math.random() - 0.5) * 0.4, 0.45, 0.55, 0.05, C.fire, C.ember, 0.9);
      const pp = env.portalPos, a = Math.random() * 6.28, rr = 2.2 + Math.random() * 0.6;
      const cy = Math.cos(this.map.spawn.yaw), sy = Math.sin(this.map.spawn.yaw);
      P.emit(true, pp.x + Math.cos(a) * rr * cy, pp.y + Math.sin(a) * rr * 1.15, pp.z - Math.cos(a) * rr * sy, -Math.cos(a) * cy * 1.6, -Math.sin(a) * 1.6, Math.cos(a) * sy * 1.6, 0.9, 0.5, 0.03, C.portal, C.magicD, 0.9);
    }
    if (!this.attract) {
      const f = this.lives / this.maxLives;
      if (f < 0.65) {
        this.smokeT -= dt;
        if (this.smokeT <= 0) {
          this.smokeT = f < 0.3 ? 0.05 : 0.12;
          const c = this.map.castle;
          const ox = (Math.random() - 0.5) * 9, oz = (Math.random() - 0.5) * 9;
          P.emit(false, c.x + ox, c.y + 6 + Math.random() * 5, c.z + oz, 0.6, 2.2 + Math.random() * 1.5, 0.3, 2.4, 1.6, 5.5, C.smoke, C.smokeL, 0.5, -0.2, 0.2);
          if (f < 0.3 || this.phase === 'lost') P.emit(true, c.x + ox, c.y + 5 + Math.random() * 5, c.z + oz, 0, 2.5 + Math.random() * 2, 0, 0.7, 1.4, 0.2, C.fire, C.ember, 0.9);
        }
      }
    }
  }

  tick(dt: number) {
    this.realTime += dt;
    this.cam.update(dt, REDUCED_MOTION.matches ? 0 : this.fx.shake, this.realTime);
    if (!this.paused) for (let i = 0; i < this.speed; i++) this.sim(dt);
    WIND.amp.value = REDUCED_MOTION.matches ? 0 : 1;
    this.env.update(this.realTime, dt);
    this.enemies.render(this.time, this.selectedEnemy);
    if (this.towerBatch.dirty) this.towerBatch.rebuild(this.towers);

    const se = this.selectedEnemy;
    if (se && se.alive) {
      this.selRing.visible = true;
      const r = se.def.radius * 1.6 + 0.4;
      this.selRing.position.set(se.pos.x, se.def.flying ? se.pos.y - 1.2 : se.pos.y + 0.25, se.pos.z);
      this.selRing.scale.set(r, 1, r);
      this.selRing.rotation.y = this.realTime * 1.5;
    } else this.selRing.visible = false;

    this.world.render();
  }
}

export { TOWER_ORDER };

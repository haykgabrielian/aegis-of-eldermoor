import '../src/render/guardianModels';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EnemySystem } from '../src/game/Enemies';
import { ProjectileSystem } from '../src/game/Projectiles';
import { ENEMIES } from '../src/config/enemies';
import { LEVELS } from '../src/config/levels';
import { LevelMap } from '../src/game/LevelMap';
import type { Game } from '../src/game/Game';
import type { Tower } from '../src/game/Towers';

/** Stands in for anything that only draws or makes a noise. */
const quiet = () => new Proxy({}, { get: () => () => {} });
const map = new LevelMap(LEVELS[0]);
let en: EnemySystem, shots: ProjectileSystem, onKill: ReturnType<typeof vi.fn>;
const tower = (over = {}) => ({ buffPow: 0, dealt: 0, kills: 0, level: 1, stats: {}, ...over }) as unknown as Tower;

beforeEach(() => {
  onKill = vi.fn();
  const game = { map, fx: quiet(), audio: quiet(), hooks: quiet(), particles: quiet(), towers: [], onKill, onLeak: vi.fn(), wave: 1, env: { portalPos: new THREE.Vector3() } } as unknown as Game;
  en = new EnemySystem(game);
  Object.assign(game, { enemies: en });
  shots = new ProjectileSystem(game);
});

describe('damage', () => {
  it('is blunted by armour for bolts but not for magic', () => {
    const k = en.spawn('knight', 100, 1)!, d = ENEMIES.knight;
    expect(en.hit(k, 100, 'physical', null)).toBeCloseTo(100 * (d.resist.physical ?? 1) * (1 - d.armor));
    expect(en.hit(k, 100, 'magic', null)).toBeCloseTo(100 * (d.resist.magic ?? 1));
  });
  it('is raised by a War Banner and credited to the tower', () => {
    const e = en.spawn('goblin', 100, 1)!, plain = en.hit(e, 10, 'magic', null), t = tower({ buffPow: 0.5 });
    expect(en.hit(e, 10, 'magic', t)).toBeCloseTo(plain * 1.5);
    expect(t.dealt).toBeCloseTo(plain * 1.5);
  });
  it('is cut by Shield Bearer cover and does nothing underground', () => {
    const e = en.spawn('goblin', 100, 1)!, plain = en.hit(e, 10, 'magic', null);
    e.guard = 1;
    expect(en.hit(e, 10, 'magic', null)).toBeCloseTo(plain * 0.65);
    e.hidden = true;
    expect(en.hit(e, 10, 'magic', null)).toBe(0);
  });
  it('kills once', () => {
    const e = en.spawn('goblin', 1, 1)!, t = tower();
    en.hit(e, 1e6, 'magic', t);
    en.hit(e, 1e6, 'magic', t);
    expect(e.alive).toBe(false);
    expect(onKill).toHaveBeenCalledTimes(1);
    expect(t.kills).toBe(1);
  });
});

describe('the new guardians', () => {
  it('Salt Nhang: the crust lets a tenth through until enough hits crack it, then grows back', () => {
    const e = en.spawn('nhang', 1000, 1)!, first = e.crust;
    const crusted = en.hit(e, 100, 'magic', null);
    en.hit(e, 1, 'poison', null, true); // poison ticking does not chip salt
    expect(e.crust).toBe(first - 1);
    while (e.crust > 0) en.hit(e, 1, 'magic', null);
    expect(en.hit(e, 100, 'magic', null)).toBeCloseTo(crusted * 10);
    for (let t = 0; t < 10; t += 0.1) en.update(0.1, t);
    expect(e.crust).toBeGreaterThan(0);
  });
  it('Blossom Stag: its petal storm cuts the sight of towers near it, then blows over', () => {
    const near = { x: 0, z: 0, blind: 0 }, far = { x: 500, z: 500, blind: 0 };
    (en as unknown as { game: { towers: unknown[] } }).game.towers.push(near, far);
    const e = en.spawn('stag', 1000, 1)!;
    const run = (s: number) => { for (let t = 0; t < s; t += 0.1) { near.x = e.pos.x; near.z = e.pos.z; near.blind = 0; en.update(0.1, t); } };
    run(6);
    expect(near.blind).toBe(0);
    run(2);
    expect([near.blind > 0, far.blind]).toEqual([true, 0]);
    run(7);
    expect(near.blind).toBe(0);
  });
  it('Behemoth: its flood wave soaks towers near it, but not Lightning towers or distant ones', () => {
    const towers = (en as unknown as { game: { towers: unknown[] } }).game.towers;
    towers.length = 0;
    const e = en.spawn('behemoth', 1000, 1)!;
    const at = (id: string, dx: number) => ({ id, def: {}, x: e.pos.x + dx, z: e.pos.z, y: 0, stun: 0, stunFx: 0, blind: 0, soak: 0 });
    const near = at('archer', 8), spark = at('lightning', -8), far = at('archer', 60);
    towers.push(near, spark, far);
    for (let t = 0; t < 12 && !near.soak; t += 0.1) en.update(0.1, t);
    expect([near.soak > 0, spark.soak, far.soak]).toEqual([true, 0, 0]);
    towers.length = 0;
  });
  it('Storm Vishap: its bolt picks the highest tower, leaps to neighbours and spares the rest', () => {
    const towers = (en as unknown as { game: { towers: unknown[] } }).game.towers;
    towers.length = 0;
    const e = en.spawn('vishap', 1000, 1)!;
    const at = (dx: number, y: number) => ({ x: e.pos.x + dx, z: e.pos.z, y, stun: 0, stunFx: 0, blind: 0 });
    const low = at(-12, 2), high = at(8, 9), beside = at(14, 3);
    towers.push(low, high, beside);
    for (let t = 0; t < 8 && !high.stun; t += 0.1) en.update(0.1, t);
    expect([low.stun > 0, high.stun > 0, beside.stun > 0]).toEqual([false, true, true]);
    towers.length = 0;
  });
  it('Three-Headed Dev: each head halves its own damage types until it falls', () => {
    const e = en.spawn('dev', 1000, 1)!, bolt = 100 * (1 - ENEMIES.dev.armor);
    const dealt = () => [en.hit(e, 100, 'physical', null) / bolt, en.hit(e, 100, 'magic', null) / 100, en.hit(e, 100, 'frost', null) / 100].map((v) => +v.toFixed(2));
    expect(dealt()).toEqual([0.5, 0.5, 0.5]);
    e.hp = e.maxHp * 0.6; en.update(0.01, 0);
    expect(dealt()).toEqual([1, 0.5, 0.5]);
    e.hp = e.maxHp * 0.3; en.update(0.01, 0);
    expect(dealt()).toEqual([1, 1, 0.5]);
  });
});

describe('homing shots', () => {
  const fly = () => { for (let i = 0; i < 600 && shots.count; i++) shots.update(1 / 60); };
  it('hit the enemy they were fired at', () => {
    const e = en.spawn('orc', 1, 1)!, hp = e.hp;
    shots.fireHoming('orb', tower(), e.pos.x + 12, e.pos.y + 5, e.pos.z, e, 5);
    fly();
    expect(shots.count).toBe(0);
    expect(e.hp).toBeLessThan(hp);
  });
  it('do not chase a new enemy that reuses the dead target\'s object', () => {
    const e = en.spawn('orc', 1, 1)!;
    shots.fireHoming('orb', tower(), e.pos.x + 12, e.pos.y + 5, e.pos.z, e, 5);
    // the pool hands the same object back as another enemy, with a new id
    e.id += 1000;
    const hp = e.hp;
    fly();
    expect(shots.count).toBe(0);
    expect(e.hp).toBe(hp);
  });
});

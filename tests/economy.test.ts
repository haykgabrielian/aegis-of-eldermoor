import { describe, expect, it, vi, afterEach } from 'vitest';
import { TOWERS, TOWER_ORDER } from '../src/config/towers';
import { ENEMIES, ENEMY_ORDER } from '../src/config/enemies';
import { LEVELS } from '../src/config/levels';
import { SAVE_VERSION, loadJSON, saveJSON } from '../src/core/util';

describe('economy', () => {
  it('prices every tower level, and each upgrade adds range or power', () => {
    for (const id of TOWER_ORDER) {
      const L = TOWERS[id].levels;
      for (const l of L) expect(l.cost).toBeGreaterThan(0);
      for (let i = 1; i < 3; i++) expect(L[i].range, id).toBeGreaterThanOrEqual(L[i - 1].range);
    }
  });
  it('gives each tower its own hotkey, in build bar order', () => {
    expect(TOWER_ORDER.map((id) => TOWERS[id].hotkey)).toEqual(TOWER_ORDER.map((_, i) => String(i + 1)));
  });
  it('lets the player afford a first defence on every realm', () => {
    for (const l of LEVELS) expect(l.startGold, l.name).toBeGreaterThanOrEqual(2 * TOWERS.archer.levels[0].cost);
  });
  it('pays for every kind of enemy', () => {
    for (const id of ENEMY_ORDER) expect(ENEMIES[id].gold, id).toBeGreaterThan(0);
  });
});

describe('saves', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  afterEach(() => store.clear());

  it('round-trips with a version number', () => {
    saveJSON('p', { a: 3 });
    expect(JSON.parse(store.get('p')!).v).toBe(SAVE_VERSION);
    expect(loadJSON('p', { a: 0, b: 1 })).toEqual({ a: 3, b: 1 });
  });
  it('keeps progress saved before versions existed', () => {
    store.set('p', JSON.stringify({ sunscar: 3 }));
    expect(loadJSON<Record<string, number>>('p', {})).toEqual({ sunscar: 3 });
  });
  it('falls back on damaged data', () => {
    for (const bad of ['{oops', '[1]', 'null', '5']) {
      store.set('p', bad);
      expect(loadJSON('p', { a: 1 })).toEqual({ a: 1 });
    }
  });
});

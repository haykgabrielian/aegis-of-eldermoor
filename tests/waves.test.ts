import { describe, expect, it } from 'vitest';
import { WAVES, waveClearBonus, waveFor, waveGoldMul, waveHpMul } from '../src/config/waves';
import { ENEMIES } from '../src/config/enemies';
import { LEVELS } from '../src/config/levels';
import { REALM_TEXT } from '../src/config/realmText';
import { PROVINCES, QUIET } from '../src/config/worldMap';
import { LevelMap } from '../src/game/LevelMap';

describe('waves', () => {
  it('has twenty waves of known enemies with sane timings', () => {
    expect(WAVES).toHaveLength(20);
    for (const w of WAVES)
      for (const g of w.groups) {
        expect(ENEMIES[g.type], `${w.name}: ${g.type}`).toBeDefined();
        expect(g.count).toBeGreaterThan(0);
        expect(g.gap).toBeGreaterThan(0);
      }
  });
  it('gets steadily tougher and pays more', () => {
    for (let w = 1; w < WAVES.length; w++) {
      expect(waveHpMul(w)).toBeGreaterThan(waveHpMul(w - 1));
      expect(waveGoldMul(w)).toBeGreaterThan(waveGoldMul(w - 1));
      expect(waveClearBonus(w)).toBeGreaterThan(waveClearBonus(w - 1));
    }
  });
  it("puts each realm's own guardian in its final wave", () => {
    for (const l of LEVELS) {
      const last = waveFor(l, 19);
      expect(last.groups.some((g) => g.type === (l.finale?.boss ?? 'boss')), l.name).toBe(true);
      expect(waveFor(l, 0)).toBe(WAVES[0]);
    }
  });
});

describe('realms', () => {
  for (const base of LEVELS)
    for (const l of base.cross ? [base, { ...base, ...base.cross }] : [base])
      it(`${base.name}${l === base ? '' : ' (crossroads)'} has a road, build spots and a citadel`, () => {
        const m = new LevelMap(l);
        expect(m.length).toBeGreaterThan(100);
        expect(m.pads.length).toBeGreaterThan(10);
        for (const p of m.pads) expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(m.castle.y)).toBe(true);
      });
  it('each have a place on the realm map and something to say there', () => {
    const ids = LEVELS.map((l) => l.id).sort();
    expect(Object.keys(PROVINCES).sort()).toEqual(ids);
    expect(Object.keys(REALM_TEXT).sort()).toEqual(ids);
    for (const q of QUIET) expect(LEVELS.some((l) => l.name === q.name), q.name).toBe(false);
  });
  it('the Ark has three raised spots on its south side, above the hull', () => {
    const m = new LevelMap(LEVELS.find((l) => l.id === 'ark')!), side = m.pads.filter((p) => p.x > -14 && p.x < 28 && p.z > 0 && p.z < 14);
    expect(side).toHaveLength(3);
    for (const p of side) {
      expect(p.y).toBeCloseTo(15.5);
      expect(m.terrain(p.x, p.z)).toBeCloseTo(p.y - p.lift!);
    }
  });
  it('reads heights from the terrain grid once it is set', () => {
    const m = new LevelMap(LEVELS[0]);
    const n = 3, h = new Float32Array([0, 0, 0, 0, 4, 0, 0, 0, 0]);
    m.setGrid(h, n, 20);
    expect(m.heightAt(0, 0)).toBeCloseTo(4);
    expect(m.heightAt(5, 0)).toBeCloseTo(2);
    expect(m.heightAt(5, 5)).toBeCloseTo(1);
    expect(m.heightAt(50, 50)).toBeCloseTo(m.terrain(50, 50));
  });
});

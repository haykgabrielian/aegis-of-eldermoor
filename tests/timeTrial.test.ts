import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game as GameType } from '../src/game/Game';
import type { Enemy } from '../src/game/Enemies';
import { LEVELS } from '../src/config/levels';
import { waveClearBonus, waveFor } from '../src/config/waves';
import { TRIAL_MAX_WAVES, TRIAL_TIMES, TRIAL_WAVES, clockText, medalFor, medalInReach, rushBonus, waveGap } from '../src/config/timeTrial';

// the game reads the motion setting as it loads
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
const { Game } = await import('../src/game/Game');

/** Stands in for anything that only draws or makes a noise. */
const quiet = () => new Proxy({}, { get: () => () => {}, set: () => true });
const level = LEVELS[0];
const size = (w: number) => waveFor(level, w).groups.reduce((n, g) => n + g.count, 0);

type Match = Omit<GameType, never> & { waveCleared(): void; sim(dt: number): void; open: unknown[]; spawnQ: { t: number; w: number }[]; waveT: number };

/** The real match rules with the drawing left out. */
function match(trial = true): Match {
  const g = Object.create(Game.prototype) as Match;
  Object.assign(g, {
    level, trial, phase: 'prep', paused: false, ring: quiet(), placing: null, ghost: null, wave: 0, waveT: 0, time: 0, clock: 0, gold: 0, lives: 20, maxLives: 20,
    open: [], spawnQ: [], towers: [], trials: {}, progress: {}, trialResult: null, plan: null, attract: false,
    stats: { kills: 0, earned: 0, built: 0, leaked: 0, time: 0 }, settings: { cinematic: false }, selectedEnemy: null,
    map: { routes: [{ name: '' }], castle: { x: 0, y: 0, z: 0, yaw: 0 }, spawn: { yaw: 0 } },
    // enemies that never move, so the road stays busy until a test says otherwise
    enemies: { aliveCount: 1, update() {}, spawn: () => ({ def: {}, pos: {} }) }, projectiles: quiet(), thrown: quiet(), particles: quiet(), torchT: 0,
    audio: quiet(), hooks: quiet(), fx: quiet(), cam: quiet(), env: { gatePos: { x: 0, y: 0, z: 0 }, showPadRings() {}, portalPos: { x: 0, y: 0, z: 0 }, torches: [] },
  });
  return g;
}
const foe = (wave: number) => ({ wave, gold: 0, topY: 0, aimY: 0, pos: { x: 0, y: 0, z: 0 }, def: { damage: 1 } }) as unknown as Enemy;

describe('medals', () => {
  it('has gold and silver times for every realm, gold the faster', () => {
    expect(Object.keys(TRIAL_TIMES).sort()).toEqual(LEVELS.map((l) => l.id).sort());
    for (const [gold, silver] of Object.values(TRIAL_TIMES)) expect(gold).toBeLessThan(silver);
  });
  it('gives the medal for the time, limits included', () => {
    const [gold, silver] = TRIAL_TIMES[level.id];
    expect([gold, gold + 0.1, silver, silver + 0.1].map((t) => medalFor(level.id, t))).toEqual(['gold', 'silver', 'silver', 'bronze']);
    expect(medalInReach(level.id, 0)).toEqual({ medal: 'gold', limit: gold });
    expect(medalInReach(level.id, silver + 1).limit).toBeNull();
  });
  it('writes times as minutes and seconds', () => {
    expect([0, 65.9, 600].map(clockText)).toEqual(['0:00', '1:05', '10:00']);
  });
});

describe('calling waves early', () => {
  let g: ReturnType<typeof match>;
  beforeEach(() => { g = match(); g.startWave(); });

  it('pays more the more of the countdown is left', () => {
    expect(rushBonus(3, 10, 10)).toBeGreaterThan(rushBonus(3, 5, 10));
    expect(rushBonus(3, 0, 10)).toBe(0);
  });
  it('puts at most the allowed number of waves on the road', () => {
    for (let i = 0; i < 5; i++) g.startWave();
    expect(g.wave).toBe(TRIAL_MAX_WAVES);
    expect(g.spawnQ).toHaveLength([0, 1, 2].reduce((n, w) => n + size(w), 0));
  });
  it('keeps waves in play and sends the new one from now', () => {
    g.waveT = 7;
    g.startWave();
    expect(Math.min(...g.spawnQ.filter((s) => s.w === 1).map((s) => s.t))).toBeGreaterThan(7);
    expect(g.spawnQ.filter((s) => s.w === 0)).toHaveLength(size(0));
  });
  it('adds the bonus to the gold', () => {
    const due = g.rushGold;
    g.startWave();
    expect(due).toBeGreaterThan(0);
    expect(g.gold).toBe(due);
  });
  it('pays each wave once, when its last enemy dies or gets through', () => {
    g.startWave();
    g.gold = 0;
    for (let i = 0; i < size(0) - 1; i++) g.onKill(foe(0));
    g.onKill(foe(-1)); // a summoned helper is not part of the wave
    expect(g.gold).toBe(0);
    g.onLeak(foe(0));
    expect(g.gold).toBe(waveClearBonus(0));
    expect(g.wavesOut).toBe(1);
  });
  it('is not possible in the normal game', () => {
    const n = match(false);
    n.startWave();
    n.startWave();
    expect(n.wave).toBe(1);
  });
});

describe('automatic waves', () => {
  const gap = waveGap(level.id);
  /** Runs the clock with nothing on the road moving. */
  const run = (g: Match, seconds: number) => { for (let i = 0; i < seconds * 10; i++) g.sim(0.1); };

  it('wait for the player to call the first wave', () => {
    const g = match();
    run(g, gap * 2);
    expect([g.wave, g.clock]).toEqual([0, 0]);
  });
  it('come when the countdown runs out, and a call starts it again', () => {
    const g = match();
    g.startWave();
    run(g, gap - 2);
    expect(g.wave).toBe(1);
    g.startWave();
    expect(g.nextIn).toBe(gap);
    run(g, gap + 1);
    expect(g.wave).toBe(3);
  });
  it('hold back while the road is full, then come at once', () => {
    const g = match();
    for (let i = 0; i < TRIAL_MAX_WAVES; i++) g.startWave();
    run(g, gap * 2);
    expect(g.wave).toBe(TRIAL_MAX_WAVES);
    for (let i = 0; i < size(0); i++) g.onKill(foe(0));
    run(g, 0.2);
    expect(g.wave).toBe(TRIAL_MAX_WAVES + 1);
  });
  it('never come in the normal game', () => {
    const g = match(false);
    g.startWave();
    run(g, gap * 2);
    expect(g.wave).toBe(1);
  });
});

describe('finishing', () => {
  const finish = (g: ReturnType<typeof match>, clock: number) => {
    Object.assign(g, { wave: TRIAL_WAVES, phase: 'wave', clock });
    g.waveCleared();
  };
  it('ends after the last challenge wave and saves only a better time', () => {
    const g = match();
    finish(g, 500);
    expect(g.phase).toBe('won');
    expect(g.trialResult).toMatchObject({ best: null, record: true });
    finish(g, 700);
    expect(g.trialResult).toMatchObject({ best: 500, record: false });
    expect(g.trials[level.id]).toBe(500);
  });
  it('leaves the campaign stars alone', () => {
    const g = match();
    finish(g, 500);
    expect(g.progress).toEqual({});
  });
});

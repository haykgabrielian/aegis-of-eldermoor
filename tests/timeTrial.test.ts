import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game as GameType } from '../src/game/Game';
import type { Enemy } from '../src/game/Enemies';
import { LEVELS } from '../src/config/levels';
import { WAVES, waveClearBonus, waveFor, waveHpMul } from '../src/config/waves';
import { TRIAL_GAP, TRIAL_MAX_FOES, TRIAL_TIMES, clockText, medalFor, nextMedal } from '../src/config/timeTrial';

// the game reads the motion setting as it loads
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
const { Game } = await import('../src/game/Game');

/** Stands in for anything that only draws or makes a noise. */
const quiet = () => new Proxy({}, { get: () => () => {}, set: () => true });
const level = LEVELS[0];
const size = (w: number) => waveFor(level, w).groups.reduce((n, g) => n + g.count, 0);

type Match = Omit<GameType, never> & { waveCleared(): void; sim(dt: number): void; open: unknown[]; spawnQ: { t: number; w: number }[] };

/** The real match rules with the drawing left out. */
function match(trial = true): Match {
  const g = Object.create(Game.prototype) as Match;
  Object.assign(g, {
    level, trial, phase: 'prep', paused: false, ring: quiet(), placing: null, ghost: null, wave: 0, waveT: 0, time: 0, clock: 0, nextIn: 0, gold: 0, lives: 20, maxLives: 20,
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

/** Runs the battle for a while. Nothing on the road moves or dies unless the test says so. */
const run = (g: Match, seconds: number) => { for (let i = 0; i < Math.round(seconds * 10); i++) g.sim(0.1); };
/** Seconds until the last enemy of wave `w` is out. */
const marchOut = (w: number) => Math.max(...waveFor(level, w).groups.map((x) => (x.delay ?? 0) + (x.count - 1) * x.gap)) + 1.2;
const setAlive = (g: Match, n: number) => { (g.enemies as unknown as { aliveCount: number }).aliveCount = n; };

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() }));

describe('medals', () => {
  it('has rising times for every realm', () => {
    expect(Object.keys(TRIAL_TIMES).sort()).toEqual(LEVELS.map((l) => l.id).sort());
    for (const t of Object.values(TRIAL_TIMES)) expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
  it('gives the best medal the time has earned, limits included', () => {
    const [b, s, g] = TRIAL_TIMES[level.id];
    expect([b - 0.1, b, s, g].map((t) => medalFor(level.id, t))).toEqual([null, 'bronze', 'silver', 'gold']);
    expect(nextMedal(level.id, 0)).toEqual({ medal: 'bronze', at: b });
    expect(nextMedal(level.id, s)).toEqual({ medal: 'gold', at: g });
    expect(nextMedal(level.id, g)).toBeNull();
  });
  it('writes times as minutes and seconds', () => {
    expect([0, 65.9, 600].map(clockText)).toEqual(['0:00', '1:05', '10:00']);
  });
});

describe('endless waves', () => {
  it('repeat the second half once the list runs out, with health still climbing', () => {
    expect(waveFor(level, 20)).toBe(WAVES[10]);
    expect(waveFor(level, 39).special).toBe('final');
    expect(waveFor(level, 500)).toBeDefined();
    expect(waveHpMul(40)).toBeGreaterThan(waveHpMul(30));
  });
  it('wait for the player to start the first one', () => {
    const g = match();
    run(g, 60);
    expect([g.wave, g.clock]).toEqual([0, 0]);
  });
  it('come by themselves a few seconds after the last enemy has marched out', () => {
    const g = match();
    g.startWave();
    run(g, marchOut(0) + TRIAL_GAP - 0.5);
    expect(g.wave).toBe(1);
    run(g, 1);
    expect(g.wave).toBe(2);
  });
  it('keep coming even when the road is empty, and never end in victory', () => {
    const g = match();
    setAlive(g, 0);
    g.startWave();
    g.wave = 25;
    run(g, 120);
    expect(g.wave).toBeGreaterThan(26);
    expect(g.phase).toBe('wave');
  });
  it('cannot be hurried by the player', () => {
    const g = match();
    for (let i = 0; i < 4; i++) g.startWave();
    expect(g.wave).toBe(1);
    expect(g.spawnQ).toHaveLength(size(0));
  });
  it('hold at the portal while the road is full, then march on', () => {
    const g = match();
    g.startWave();
    setAlive(g, TRIAL_MAX_FOES);
    run(g, 60);
    expect(g.spawnQ).toHaveLength(size(0));
    setAlive(g, TRIAL_MAX_FOES - 1);
    run(g, 2);
    expect(g.spawnQ.length).toBeLessThan(size(0));
  });
  it('pay each wave once, when its last enemy dies or gets through', () => {
    const g = match();
    g.startWave();
    for (let i = 0; i < size(0) - 1; i++) g.onKill(foe(0));
    g.onKill(foe(-1)); // a summoned helper is not part of the wave
    expect(g.gold).toBe(0);
    g.onLeak(foe(0));
    expect(g.gold).toBe(waveClearBonus(0));
  });
  it('do not touch the normal game', () => {
    const g = match(false);
    g.startWave();
    run(g, 60);
    expect(g.wave).toBe(1);
    setAlive(g, 0);
    run(g, 0.1);
    expect(g.phase).toBe('prep');
  });
});

describe('the end of a stand', () => {
  const fall = (g: Match, clock: number) => {
    Object.assign(g, { phase: 'wave', clock, lives: 1, trialResult: null });
    g.onLeak(foe(0));
  };
  it('saves the time only when it is longer', () => {
    const g = match();
    fall(g, 500);
    expect(g.phase).toBe('lost');
    expect(g.trialResult).toMatchObject({ time: 500, best: null, record: true });
    fall(g, 300);
    expect(g.trialResult).toMatchObject({ best: 500, record: false });
    expect(g.trials[level.id]).toBe(500);
  });
  it('leaves the campaign stars alone', () => {
    const g = match();
    fall(g, 500);
    expect(g.progress).toEqual({});
  });
});

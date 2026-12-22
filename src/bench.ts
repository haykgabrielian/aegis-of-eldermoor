import type { Game } from './game/Game';
import type { UI } from './ui/UI';
import { TOWER_ORDER } from './config/towers';

/**
 * Repeatable performance run, started with `?bench` (or `?bench=3` for the fourth realm):
 * every build spot filled and upgraded, wave 18 called, real frame intervals sampled for 20 seconds.
 * Loaded on demand so it adds nothing to the normal download.
 */
export function runBench(game: Game, ui: UI, realm: number) {
  const out = document.createElement('pre');
  out.id = 'bench';
  out.textContent = 'Benchmark: setting up';
  document.body.appendChild(out);

  game.settings.cinematic = false;
  // add &x to the address to benchmark the realm's crossroads
  ui.launch(realm, new URLSearchParams(location.search).has('x'));
  const r = game.world.renderer;
  let stage = 0, t0 = 0, last = 0, calls = 0, tris = 0, peak = 0;
  const ms: number[] = [];

  const step = (now: number) => {
    if (stage === 0) {
      if (game.phase === 'intro') game.cam.skipCinematic();
      if (game.phase !== 'prep') return requestAnimationFrame(step);
      game.gold = 1e7;
      game.map.pads.forEach((p, i) => game.build(TOWER_ORDER[i % TOWER_ORDER.length], p));
      for (const t of game.towers) { t.upgrade(); t.upgrade(); }
      game.wave = 17;
      game.startWave();
      game.lives = game.maxLives = 1e6; // the run measures drawing, not the defence
      stage = 1;
      t0 = now;
    } else if (stage === 1) {
      // let the field fill up before sampling
      if (now - t0 > 8000) { stage = 2; t0 = now; r.info.autoReset = false; }
      out.textContent = `Benchmark: warming up ${Math.max(0, 8 - (now - t0) / 1000).toFixed(0)} s`;
    } else {
      ms.push(now - last);
      calls = Math.max(calls, r.info.render.calls);
      tris = Math.max(tris, r.info.render.triangles);
      peak = Math.max(peak, game.enemies.aliveCount);
      r.info.reset();
      if (game.phase === 'prep') { game.wave = 17; game.startWave(); }
      if (now - t0 > 20000) return finish();
      if (ms.length % 30 === 0) out.textContent = `Benchmark: measuring ${Math.max(0, 20 - (now - t0) / 1000).toFixed(0)} s`;
    }
    last = now;
    requestAnimationFrame(step);
  };

  const finish = () => {
    r.info.autoReset = true;
    ms.sort((a, b) => a - b);
    const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
    const low = ms[Math.floor(ms.length * 0.99)];
    const res = {
      realm: game.level.name,
      'average FPS': +(1000 / avg).toFixed(1),
      '1% low FPS': +(1000 / low).toFixed(1),
      'worst frame ms': +ms[ms.length - 1].toFixed(1),
      'draw calls (peak)': calls,
      'triangles (peak)': tris,
      'enemies (peak)': peak,
      towers: game.towers.length,
      'render scale': +game.world.renderScale.toFixed(2),
      canvas: `${r.domElement.width}x${r.domElement.height}`,
    };
    console.table(res);
    (window as unknown as { benchResult: unknown }).benchResult = res;
    out.textContent = 'Benchmark result\n' + Object.entries(res).map(([k, v]) => `${k.padEnd(18)} ${v}`).join('\n');
    game.togglePause(true);
  };
  requestAnimationFrame(step);
}

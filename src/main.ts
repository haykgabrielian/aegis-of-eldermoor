import { LEVELS } from './config/levels';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import '@fontsource/eb-garamond/latin-600.css';
import './style.css';
import { Game } from './game/Game';
import { UI } from './ui/UI';
import { renderIcons } from './render/icons';

async function boot() {
  const t0 = performance.now();
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const icons = renderIcons();
  const game = new Game(canvas);
  const ui = new UI(game, document.getElementById('ui')!, icons);
  game.startAttract(0);
  // Link every shader behind the loading text, in parallel where the browser can, so the first
  // frames do not stall on compilation. Never wait more than a moment for it.
  await Promise.race([
    game.world.renderer.compileAsync(game.world.scene, game.world.camera),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  performance.measure('boot', { start: t0 });

  // optional frame-rate readout (Settings), refreshed twice a second
  const fpsEl = document.createElement('div');
  fpsEl.id = 'fps';
  fpsEl.hidden = true;
  document.body.appendChild(fpsEl);
  let fAcc = 0, fN = 0;

  let last = performance.now();
  const frame = (now: number) => {
    // clamp so a background tab or a hitch never produces a huge step
    const ms = now - last;
    const dt = Math.min(0.05, ms / 1000);
    last = now;
    game.world.frame(ms);
    game.tick(dt);
    ui.update(dt);
    fAcc += ms;
    if (++fN && fAcc >= 500) {
      const on = !!game.settings.fps;
      if (fpsEl.hidden === on) fpsEl.hidden = !on;
      if (on) fpsEl.textContent = `${Math.round((fN * 1000) / fAcc)} FPS · ${(fAcc / fN).toFixed(1)} ms`;
      fAcc = fN = 0;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const bootEl = document.getElementById('boot')!;
  bootEl.classList.add('done');
  // portraits are only needed once a match starts: draw them when the browser is idle
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
  idle(() => ui.warmIcons(), { timeout: 800 });
  // A lost GPU context (driver reset, too many tabs) cannot be drawn to; say so and recover by reloading.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    bootEl.textContent = 'Graphics were reset. Reloading';
    bootEl.classList.remove('done');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  // A hidden tab stops drawing, so stop the match and the sound with it; the player resumes when they return.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !game.paused && game.phase === 'wave') game.togglePause(true);
    game.audio.hush(document.hidden);
  });
  const bench = new URLSearchParams(location.search).get('bench');
  if (bench !== null) void import('./bench').then((m) => m.runBench(game, ui, Math.min(LEVELS.length - 1, Math.max(0, +bench || 0))));
  // debugging handle
  (window as unknown as { game: Game }).game = game;
}

// let the loading text paint before the synchronous world build
setTimeout(boot, 60);

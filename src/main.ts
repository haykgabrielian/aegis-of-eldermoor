import '@fontsource/cinzel/latin-400.css';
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

function boot() {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const icons = renderIcons();
  const game = new Game(canvas);
  const ui = new UI(game, document.getElementById('ui')!, icons);
  game.startAttract(0);

  let last = performance.now();
  const frame = (now: number) => {
    // clamp so a background tab or a hitch never produces a huge step
    const ms = now - last;
    const dt = Math.min(0.05, ms / 1000);
    last = now;
    game.world.frame(ms);
    game.tick(dt);
    ui.update(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const bootEl = document.getElementById('boot')!;
  bootEl.classList.add('done');
  // A lost GPU context (driver reset, too many tabs) cannot be drawn to; say so and recover by reloading.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    bootEl.textContent = 'Graphics were reset. Reloading';
    bootEl.classList.remove('done');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  // debugging handle
  (window as unknown as { game: Game }).game = game;
}

// let the loading text paint before the synchronous world build
setTimeout(boot, 60);

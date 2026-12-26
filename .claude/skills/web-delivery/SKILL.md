---
name: web-delivery
description: Rules for shipping this game as a web page - load time, bundle size, browser support, fonts, favicon, GPU context loss and hosting. Use when changing index.html, build config, dependencies or assets. Subordinate to game-optimization.
---

# Web delivery

1. **Runs from static files.** `npm run build` produces `dist/`; no server code, no engine install. Asset paths are relative (`base: './'` in `vite.config.ts`), so `dist/` works from a domain root or any sub-folder. Keep every URL in `index.html` relative.
2. **Small download:** JS under 225 kB gzipped, CSS under 11 kB gzipped (raised from 10 for the Time Challenge, 2026-12-23; 10.7 kB after the stone menus and battle panels), only the font subsets used, no image or audio files (models, icons and sound are generated at run time) except the main menu logo, `src/assets/logo.webp` (115 kB, added at the owner's request 2026-12-25).
3. **Fast start:** loading text paints first, then the world builds; a level builds in under 250 ms.
4. **One dependency** at run time (three.js). A new dependency needs a size and need justification.
5. **Browser support:** current Chrome, Edge, Firefox and Safari with WebGL 2. Feature-detect anything newer.
6. **Survive GPU context loss:** handle `webglcontextlost` and reload on restore.
7. **Pixel ratio capped at 2** with dynamic resolution, so 4K and Retina screens do not melt laptops.
8. **Tab hidden means paused rendering** (requestAnimationFrame) and a clamped time step on return.
9. **Identity:** title, favicon (`public/favicon.ico`) and theme colour are set in `index.html`.
10. **Saved data** lives in localStorage under `aegis.*` keys and tolerates missing or old fields.
11. **Not supported yet:** touch-only devices (no pinch zoom or tap-to-place flow). Say so rather than implying mobile works.

## Hosting on Vercel (added 2026-12-23)
- `vercel.json` sets the Vite preset, `npm ci`, `npm run build`, output `dist`, and a one-year immutable cache on `/assets/*` (those file names carry a content hash). Never cache `index.html` that way.
- The game is static only: add no serverless or edge functions, so it costs no function or CPU allowance on the free plan.
- The Hobby plan is for non-commercial use; ads or payments need a paid plan.

## On-demand page (added 2026-12-25)
- The realm map, About pages, every dialog's text (Settings, Controls, Credits, end of battle) and the guardian models (`src/render/guardianModels.ts`) load with `src/ui/atlas.ts`, loaded as a file of their own (20 kB gzipped) in idle time once the menu is up. Keep map outlines, ink drawings and page text there, never in `UI.ts`: it is what keeps the first download under 225 kB.

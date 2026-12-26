---
name: game-optimization
description: Performance rules for this Three.js tower defense game. HIGHEST PRIORITY skill - read before any change to rendering, the game loop, particles, models or asset loading, and whenever another skill's advice would cost frame time.
---

# Game optimization (highest priority)

When this skill conflicts with game-design, level-design, character-design or game-dev, this one wins: a feature ships only if it fits the budgets below.

## Budgets (measure, never guess)
- Frame: 16.6 ms total at 60 FPS. Simulation under 1 ms, render submission under 2 ms on a desktop CPU.
- Draw calls: under 500 always, aim for under 150 in a full battle. Read `renderer.info.render.calls`.
- Triangles: under 600k per frame including the shadow pass.
- Zero allocations per frame in `sim()` and `render()` hot paths.
- Level build under 250 ms; initial JS under 225 kB gzipped.

## Rules
1. Measure first with `renderer.info` and `performance.now()` around `game.sim` / `world.render`; re-measure after. Report numbers.
2. Repeated objects use `InstancedMesh` (finished tower bodies go through `TowerBatch`, one instanced mesh per type and level); static scenery of mixed shapes is merged into one geometry. Never one Mesh per enemy, particle, grass blade or projectile.
3. One shared vertex-colour material (`MAT`) for models. A new material or texture needs a reason.
4. Pool everything short-lived: enemies, projectiles, particles, bolts, floating text. Reuse scratch vectors; no `new` in loops.
5. One shadow-casting directional light. No point-light shadows. Small props, grass, particles, tower heads and enemy limbs do not cast shadows. Shadow map 2048 by default.
6. Cap pixel ratio at 2 and keep dynamic resolution on (`World.frame`): fill rate, not CPU, is the limit on laptops and 4K screens.
7. Post-processing stays at three passes (scene, bloom, output). MSAA samples drop to 2 on dense displays.
8. UI: write to the DOM only when a value changed; throttle panels to ~8 Hz; animate with transform/opacity only.
9. Frame-rate independence: all motion uses delta time, clamped so a hitch never produces a huge step.
10. Dispose geometries, materials and render targets when a level is torn down; check `renderer.info.memory` does not grow across level switches.
11. Ship only the font subsets and code actually used.

## Checklist before finishing a change
- [ ] Draw calls, triangles, sim ms and render ms measured in a wave-18 battle with every pad built
- [ ] No new per-frame allocations
- [ ] No console errors; type check and production build pass

## Measured baseline (wave-18 battle, every pad built, 12 towers at level 3)
All seven realms: 143-169 draw calls, 383k-541k triangles, simulation under 0.03 ms, render about 3 ms, level build 116-136 ms, no per-frame heap growth, JS 187 kB gzipped. A change that moves any realm outside the budgets above must be fixed or reverted.

## Audit against published rule sets (2026-12-22)
Compared with current Three.js performance guides and community skill packages (three-best-practices, threejs-performance, threejs-errors-performance). Already met: instancing, merged static scenery, pooling, one shadow light, pixel-ratio cap (`Math.min`), adaptive resolution, `antialias: false` with post-processing, disposal on level switch, delta-time clamp, context-loss recovery.

Measured on Starfall Reach, every pad built, 42 enemies, 1024x768, M4 Pro, `gl.finish()` timing: 155 draw calls, 302k triangles, sim 0.04 ms, GPU frame about 1.6 ms, of which the shadow pass is the largest share (about 0.6 ms without it) and bloom the second (about 1.0 ms without it). Boot in dev mode shows main-thread long tasks of 218, 83 and 520 ms; portraits take 82 ms and 406 kB of data URLs, level build 111 ms.

Outcome of the six gaps (2026-12-22):
1. Shadows: done. When adaptive resolution is at its floor and frames are still slow, `World.frame` halves the shadow map, down to 1024.
2. Draw calls: NOT reduced. Moving enemy parts to two `BatchedMesh`es cut draw calls from 146 to 69 but more than doubled CPU frame cost (1.33 ms to 3.14 ms, 107 enemies, M4 Pro, Chrome/ANGLE), because the multi-draw path is slower than instancing here. Reverted. Do not retry BatchedMesh for enemies; the only remaining lever is merging limbs, which changes the animation and needs the user's say.
3. Startup: done. Portraits render lazily (`renderIcons` getters, `UI.warmIcons` in idle time) and shaders link through `renderer.compileAsync` behind the boot text. Longest boot long task in dev went from about 520 ms to about 170 ms.
4. Hidden tab: done. `visibilitychange` pauses a running wave and suspends the audio context; the player resumes by hand.
5. Measurement: done. Settings has a frame-rate counter; `?bench` or `?bench=N` (realm index) runs a 20 s full-battle run and prints average FPS, 1% low, draw calls and triangles. It is a separate chunk. The Browser pane throttles animation, so run it in a real browser window.
6. Fonts: Cinzel 400 was unused and is gone. Brotli is a host setting.

JS is 202.7 kB gzipped after these changes.

## Real frame rate (Chrome, M4 Pro, 120 Hz display, `?bench`, 2026-12-22)
- Starfall Reach: 118.6 FPS average, 78.7 FPS 1% low, 3456x1812, render scale 1, 187 draw calls peak, 304k triangles.
- Stormcrown Pass: 70.6 FPS average, 39.8 FPS 1% low, render scale dropped to 0.85 (2937x1540), 199 draw calls peak, 397k triangles. This is the heaviest realm measured; look here first.
Test in the user's Chrome, not the Browser pane: the pane throttles animation.

## Level III tower redesign (2026-12-22)
Cannon, Ice, Magic, Poison and Lightning got heavier level III models. All extra detail sits in the batched body geometry, so draw calls did not move (Lightning adds one for its ring).
Verdant Coil, every spot a level III tower, wave 18, Chrome: 120 FPS average, 107 FPS 1% low, 190 draw calls, **586k triangles of the 600k budget** (557k before). First attempt hit 604k; fixed by using flat `cyl` bands instead of `torus` rims (a torus is 5 x seg x 2 triangles, and bodies are drawn twice, once for shadows) and detail-0 spheres for small orbs.
Verdant Coil has about 14k triangles of headroom left: any new scenery or tower detail there needs a trim elsewhere first.

## Realms 9 and 10 (2026-12-22)
Ten realms: Glimmerdeep (cave, index 7) and Corsair Coast (coast, index 8) sit before Starfall Reach (index 9). JS budget raised from 210 to 225 kB for them (210.3 kB after).
Chrome benchmark, every spot level III, wave 18: Glimmerdeep 120 FPS avg / 111 1% low, 165 draw calls, 407k triangles; Corsair Coast 120 / 109, 182 calls, 416k triangles.
Lesson: the first cavern road was a full double spiral with 59 build spots; that run fell to 76-106 FPS with 30 FPS lows and 229 draw calls. Road length sets tower count, and tower count sets cost. Keep a realm near 300-330 road units and 31-41 spots.

## Review fixes (2026-12-23)
- `disposeTree` now calls `InstancedMesh.dispose()`: live GL buffers stay flat across realm switches (they grew by about 16 per switch).
- Projectiles are one `InstancedMesh` per kind (`ProjectileSystem.draw`), hidden when empty.
- Particles upload only live slots through `updateRanges`, reusing one range object per buffer.
- Shadows: `World.fitShadow` fits the map to the ground in view (never wider than `SHADOW_HALF`), in size steps and whole texels. Plants the map can never reach are a separate mesh with no shadow pass.
- Bloom runs at half resolution when the canvas is wider than 2200 px.
- Adaptive resolution steps down below about 56 FPS, or 75 on a display that has shown it can go faster.
- `LevelMap.heightAt` reads the drawn terrain grid; `terrain()` is for building a realm.
- `SWAY` (wind) is the second shared model material, with `SWAY_DEPTH` for its shadows. Use it only for instanced plants.
- Contact shading is baked: `Model.build(ao, aoH)` for models, `Environment.shadeGround` for terrain. No per-frame cost.
- Keep ice effect colours near the bloom threshold (1.15): brighter ones merged into a white blob that hid enemies.

Chrome benchmark, 3456x1924, 120 Hz, M4 Pro, every spot level III, wave 18:
Verdant Coil 120 FPS average / 107.5 1% low, 196 draw calls, 559k triangles. Verdant Coil crossroads 120 / 108.7, 216 calls, 576k triangles. Stormcrown Pass 120 / 107.5, 210 calls, 417k triangles.
Verdant Coil is still the tightest realm: about 41k triangles free, 24k on its crossroads. JS 218.6 kB gzipped of 225.

## Time Challenge (2026-12-23)
`?bench=N&t` plays an endless Time Challenge ahead until the road holds its limit of 60 enemies, every spot level III, then measures. Chrome, 3456x1812, 120 Hz, M4 Pro: Verdant Coil 120 FPS average / 107.5 1% low, 233 draw calls, 577k triangles; Stormcrown Pass 120 / 107.5, 241 calls, 438k triangles. `TRIAL_MAX_FOES` is part of the drawing budget: Verdant has about 23k triangles left, so re-measure before raising it. JS 220.4 kB gzipped of 225.

## Utik, the Blossom Orchards (2026-12-26)
Chrome, 3456x1812, 120 Hz, M4 Pro, every spot level III, wave 18: classic 120 FPS average / 107.5 1% low, 185 draw calls, 508k triangles, level build about 95 ms; crossroads 120 / 107.5, 226 calls, 537k triangles. Time Challenge was not benchmarked here.
JS is 224.9 kB gzipped of 225: the first download was full, and fitted only because realm text, the Settings, Controls and Credits dialogs and the About portraits moved to the on-demand file.

## Mokk, the Storm Peaks (2026-12-26)
Same machine and settings: classic 120 FPS average / 107.5 1% low, 206 draw calls, 399k triangles, level build about 123 ms; crossroads 120 / 107.5, 210 calls, 407k triangles. Rain is one draw call moved in the vertex shader; all waterfalls share one mesh. Time Challenge was not benchmarked here.
Guardian models moved to `guardianModels.ts`, which loads with the on-demand page file. `UI.launch` waits for that file, and `EnemySystem` makes a guardian's meshes when it first appears. The build target is now es2022. JS is 221.1 kB gzipped of 225, so about 4 kB is free.
Later the same day its mountain ring moved outwards, which leaves more forest in view: classic 120 / 107.5, 209 calls, 495k triangles; crossroads 120 / 107.5, 211 calls, 513k triangles. These replace the figures above.

## Ayrarat, the Ark's Landing (2026-12-26)
Same machine and settings: classic 118.9 FPS average / 107.5 1% low, 210 draw calls, 475k triangles, level build 108-136 ms; crossroads 119.6 / 108.7, 222 calls, 514k triangles. Measured before it moved from Korduk to Ayrarat. With the raised platforms: classic 119.7 / 106.4, 202 calls, 480k triangles; crossroads 119.9 / 106.4, 223 calls, 517k triangles. Time Challenge was not benchmarked here.
The JS limit was full again until realm-only scenery moved to the on-demand file later that day.

## Taron, the rebuilt isles (2026-12-26)
Same machine and settings: classic 119.5 FPS average / 106.4 1% low, 215 draw calls, 436k triangles, level build 118-153 ms; crossroads 119.8 / 106.4, 229 calls, 453k triangles. Time Challenge was not benchmarked here. JS is about 222.5 kB gzipped of 225.

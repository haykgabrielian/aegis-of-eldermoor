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
- Level build under 250 ms; initial JS under 200 kB gzipped.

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

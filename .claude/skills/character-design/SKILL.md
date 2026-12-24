---
name: character-design
description: Character and unit design rules for this project's enemies and towers - silhouette, shape language, colour and animation readability from the strategy camera. Use when adding or restyling an enemy, boss or tower model. Subordinate to game-optimization.
---

# Character design

1. **Silhouette first.** Each enemy and tower must be identifiable as a flat black shape from the default top-down-ish camera, at the size it actually appears.
2. **Shape language carries role:** small and spiky reads fast and fragile, square and wide reads tough, triangles read dangerous. Colour and detail support the shape, never replace it.
3. **Size communicates threat.** Scale steps between classes should be obvious (runner < soldier < brute < giant < boss). Heights since 2026-12-24 (user found the troops too small beside the bosses): Scavenger 1.9, soldiers 2.5-3.1, Colossus 3.8, bosses 5.2-6.6. `scale` and `height` are looks; `radius` is balance.
4. **Grayscale test.** Units must separate from the ground and from each other without colour; do not rely on hue alone (colour-blind players).
5. **Small, deliberate palette** with one signature colour per unit. If everything is high-contrast, nothing stands out; keep the brightest values for gameplay-critical things (projectiles, the boss, the selected unit).
6. **Units must pop against every realm's ground.** Re-check after any palette change.
7. **Motion is identity:** distinct gaits (scurry, march, lumber, glide) and a clear hit reaction and death.
8. **Towers show their level.** An upgrade changes the silhouette, not only colour.
9. **Budget:** all instances of a unit type share geometry and are drawn instanced; a new body part is a new draw call (see game-optimization).

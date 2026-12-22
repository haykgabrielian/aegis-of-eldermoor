---
name: level-design
description: Level design rules for this project's maps - road shape, build pad placement, choke points, landmarks and difficulty across realms. Use when adding or editing a realm, path, river or pad layout. Subordinate to game-optimization.
---

# Level design

1. **Placement must matter.** A good spot should clearly outperform a careless one: vary how much road each pad covers (bends and switchbacks cover more than straights).
2. **Fewer, stronger choke points.** Two or three high-value positions per map beat many equal ones; too many makes every choice the same.
3. **Scarcity creates decisions.** Limit pads so the player cannot build everywhere; leave some stretches weakly covered on purpose.
4. **The path should make sense in the world**: it follows valleys, crosses rivers at bridges, and ends at a landmark the player wants to protect.
5. **Readable at a glance.** The road contrasts with the ground from the default camera; spawn and goal are visible landmarks; pads are obvious.
6. **Each realm asks a different question**: long and forgiving, long straights that reward range, short and brutal.
7. **Flying enemies ignore the road**, so each map needs pads that can cover the straight line from portal to citadel.
8. **Teach, then test.** Early waves let one tower type succeed; later waves require combining them.
9. **Scenery never blocks reading** of the road, pads or enemies, and never costs draw calls (instanced, see game-optimization).

## Adding a realm in this project
- Add a `LevelDef` in `src/config/levels.ts`: path waypoints, river polyline (cross the road near-perpendicular so bridges look right), palette, `biome`, `ambient`, `camYaw`.
- Keep waypoints within +-74 units, the last waypoint at least 22 units from the river, and parallel legs at least 24 units apart.
- Give the biome a terrain branch in `LevelMap.terrain`, tree and rock choices in `Environment.buildVegetation`, and stone colours.
- Enemy health (`hpMul`) is tuned per map with the scripted player (see game-design), not a fixed ladder; starting gold rises by 10 per realm.
- Check the straight portal-to-citadel line: if it is much shorter than about 130 units or passes few build spots, flyers will leak. Move the portal or set `flySpeed` below 1.
- Build spots are generated: a few prime spots where the most road is in reach, ordinary spots alternating sides, every third set back.
- A new biome also needs: an entry in `ENEMY_ORDER` for its boss, a roof case and stone colours in `Environment`, a `CITADELS` line and a map glyph in `UI.ts`, a seed in the world map's `SEEDS`, and a `.d-<difficulty>` colour in `style.css`.
- Sea or void realms (land only near the road) must clamp build-spot height above the water (`dry` in `LevelMap`), or towers end up submerged.

## Crossroads mode (2026-12-22)
A realm can carry `cross` in `levels.ts`: a main road plus `forks`, each a full portal-to-citadel waypoint list that repeats the main road's points before the split and after the merge. `LevelMap.routes` holds them; a fork's own stretch (`i0..i1`) is what gets its own ribbon, bridges and build spots. Each wave group draws a road at random (`Game.routesFor`), and the wave panel shows the split before the wave starts: never hide the route completely.
Crossroads is a different, longer road on the same realm, not the classic road with shortcuts (user's choice, 2026-12-22). Built on Sunreach only so far: 3 roads, 503 units of road, 42 spots against 31 classic; 120 FPS, 205 draw calls, 555k triangles on wave 18, which is close to the 600k budget. A longer road with more spots is easier, so `cross.hpMul` is set higher than classic (1.1 against 0.87). Classic must stay byte-for-byte the same road and spots: forks are appended after the main road in every loop that uses the seeded random.
Stars are saved under `<id>+x`. A shortcut makes the realm harder; keep total own-road length near 450 or fewer so spots stay under about 41.

All ten realms have a Crossroads road since 2026-12-22 (main road 343-405 units, two forks each, total own road 447-552). Rules learned:
- Build spots are capped at 42 per map (`MAX_PADS` in LevelMap.ts); no classic road reaches the cap.
- Roadside fences skip any post within about 5.5 units of a fork's own stretch, or they close off the junction visually.
- `cross.hpMul` per realm was set from scripted wave-20 runs: a full level III defence must win, 60% of spots should mostly lose.
- Heaviest crossroads map is Verdant Coil: 589k of 600k triangles with 42 level III towers. Do not add scenery there.
- A fork must not split or merge on the waypoint next to a bridge: the spline bends one segment early and a second bridge is drawn overlapping the main one. Keep one shared waypoint between a bridge and a junction.
- Fork ribbons run 24 samples past each junction and take the plain road colour where they lie on the main road (Environment.buildRoad), so a junction has no square end or edge lines.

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
- A new biome also needs: an entry in `ENEMY_ORDER` for its boss, a roof case and stone colours in `Environment`, a `CITADELS` line and an ink drawing in `INK_LAND` (both in `src/ui/atlas.ts`), a province in `worldMap.ts`, times in `TRIAL_TIMES`, and a `.d-<difficulty>` colour in `style.css`.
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

## The realm map is Great Armenia (user's call, 2026-12-25)
- Realms are historic provinces under English names only, matched to each province's real climate and land (researched 2026-12-25). Level ids stay as they were, because saved progress uses them:
  - greenvale (desert) = Paytakaran: hot, dry Mughan steppe. frostmere (jungle) = Artsakh: mild, forested mountains. emberfall (snow) = Bardzr Hayk: Erzurum highland, long snowy winters.
  - canyon = Tayk: red sandstone canyons near Oltu and Narman. graveyard = Tsopk: rock-cut royal tombs of Sophene. sky = Syunik: peaks to 3,900 m, Tatev above the Vorotan gorge.
  - volcano = Vaspurakan and coast = Taron (swapped 2026-12-26, user's call; it was the other way round). cave = Aghdznik: thousands of caves at Hasankeyf. void = Korduk: the far south (it was Ayrarat until 2026-12-26).
  - forest = Gugark: wooded hills and the deep Debed gorge, drawn in autumn colours. salt = Persarmenia: Lake Urmia, a great salt lake. (Both added 2026-12-25, user's choice.)
  - orchard = Utik: green lowland by the Kura river (added 2026-12-26, user's choice of style). Second in play order.
  - storm = Mokk: closed-in slate mountains south of Lake Van (added 2026-12-26, user's choice of style). Seventh in play order.
  - ark = Ayrarat: the Ark's Landing on the slopes of Ararat, last battle. It was built for Korduk; the user swapped it with the Astral Void the same day, because people place the Ark on Ararat (2026-12-26).
- All fifteen provinces are playable. Outlines are in `src/config/worldMap.ts`; `QUIET` is empty.
- Play order (array order in `levels.ts`) must run between neighbouring provinces, so the road on the map stays short and never crosses itself. Reordering means retuning health, see game-design.
- Map style (user's call, 2026-12-25): an old fantasy chart in brown and red ink on parchment, no realm colours. Land art is in `INK_LAND` in `src/ui/atlas.ts`, one large and one small drawing per biome; unreached provinces stay blank. No Crossroads label on the map. The frame is as wide as the panel below it and every border must be visible.
- `forest` is a gorge: banks stay high right up to the river (`macro` and the `forest` branch in `LevelMap`), which is what makes its bridge high. `salt` shares the `coast` branch with narrower, flatter land; its build spots are ringed in turquoise because they vanish on white.
- The salt lake was flat pink at first; the user found it empty and disliked the pink. It is now teal with rose shallows, cracked salt sheets (`saltTexture` in `Environment.ts`), islets, salt heaps, flamingos and a ring of hills. Never leave a large flat water area without detail.
- `orchard`: its river runs east-west, unlike the others, and the classic road bridges it three times. Fruit trees stand in slanted rows (`ROW_A` in `Environment.ts`), with vines between them, dry-stone walls instead of fences and windmills instead of ruins. Petals on the ground must be nearly solid and patchy: an even mix of pink over green turns grey.
- `storm` is a climb: `heights` raises the road evenly from 6 at the portal to 20 at the summit, `hillside` gives every point the height of the nearest road, so turns become terraces with cliffs between, and forks climb evenly between their junctions. Legs must stay about 28 apart or the cliff eats the build spots. Its bridges are rope, its waterfalls are traced downhill from the terrain (`buildFalls`), and rain and lightning are in `buildRain` and `updateStorm`. Flashes are single, soft, 11-23 s apart, and off under reduced motion.
- Mountains around a realm must not get in front of the camera (user's call, 2026-12-26). The camera's eye goes out to 132 from the centre (`EYE_R`), so Mokk's ring rises only from 126 outwards. Check a new realm from all sides, zoomed out and panned to the edges, not just from the default view.
- Mokk's Crossroads has one fork only, on the lower slope: the user did not want a second one beside the citadel on the summit (2026-12-26).
- `coast` was rebuilt on 2026-12-26 because the user wanted a better tropical island: wide flat beaches sliding under a shallow lagoon (`coast` branch in `LevelMap.terrain`), depth-coloured water with reefs and light nets (`isles` in `buildWater`), and in `src/render/isles.ts` stilt huts, camps, boats, sea stacks, gulls and dolphins instead of the grey ruins. The road is darker than the sand so it still reads.
- Scenery only one realm has goes in `src/render/scenery.ts` or a file it imports, registered in `SCENERY` (`sceneryKit.ts`). It loads on demand and costs the first download nothing. The first realm (menu backdrop) cannot use it.
- Flyers: a gap filled with `skyWatch` spots is not enough if the line runs far from the road, because spots there are bought last. Lay the road so its bends pass under the line. The volcano's Crossroads was fixed this way on 2026-12-26 by moving its citadel to the east (edge 0.14 to 0.39).
- `ark`: the hull (`src/render/ark.ts`, measured by `ARK` in `LevelMap.ts`) lies along x. The road enters by the stern door and leaves by a gap in the side, and the top is open so enemies stay visible. Build spots keep 3.4 clear of the hull; wreckage must keep clear of build spots. Up to three spots per side of the hull stand on platforms (`Pad.lift`) that reach above the planking, so towers visibly shoot over it (user's request, 2026-12-26); the player's side must have exactly three on the classic road. The rainbow is one mesh.
- The realm map draws exactly one Ark, on Ayrarat (`ARK_INK` in `atlas.ts`): the user did not want a fleet of them (2026-12-26).
- Realm subtitles, realm and Crossroads descriptions live in `src/config/realmText.ts`, not in `levels.ts`; a test checks every realm has them and a place on the map.
- Check build spots along the whole portal-to-citadel line: flyers take it. The automatic spots skip rivers and gorges; add positions with `skyWatch` on the level (Gugark had none between 37% and 80% until the user noticed).
- The user wants no "Great Armenia" wording in the interface: the realm select title is "Map of the World".

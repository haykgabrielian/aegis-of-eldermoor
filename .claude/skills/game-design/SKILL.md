---
name: game-design
description: Tower defense game design rules for this project - tower roles, enemy counters, economy, wave pacing and difficulty. Use when changing towers, enemies, waves, costs or balance. Subordinate to game-optimization.
---

# Game design (tower defense)

1. **Focus on thinking.** The player's job is planning, not reflexes: always allow pause, a preparation phase before each wave, and a preview of what is coming.
2. **Every tower has a role and a drawback.** No tower is best everywhere. A level that can be won with one or two tower types is a balance failure - test for it.
3. **Counters must be legible.** Each enemy has a clear weakness and resistance, shown in the wave preview and confirmed by damage-number feedback (effective vs resisted hits look different).
4. **Avoid the death spiral.** Income must not come only from kills: give a guaranteed wave-clear bonus so a leaky defence can still recover. Selling refunds a meaningful fraction.
5. **Escalate complexity, not just numbers.** New enemy types and combinations arrive on a schedule; every fifth wave changes the question being asked (swarm, boss, air).
6. **Spawn timing is a balance lever** as much as health: tight groups favour splash, spread groups favour single-target.
7. **Meaningful upgrades.** The final level of each tower changes behaviour, not only stats.
8. **Economy is bounded by build spots.** Count pads per level when tuning gold.
9. **Balance with data.** Use a scripted player for regressions, but confirm difficulty with human play before calling it tuned.
10. **Feedback on every action:** hit, kill, gold gain, leak, build, upgrade and sell each have a sound and a visual.

## Measured balance (scripted player, not human play)
The script builds a fixed mix of all six towers on the best-covered spots, puts six anti-air towers near the flight line, and upgrades the cheapest tower first. Results vary a lot between runs, so always run each realm at least three times.

| Realm | Enemy health | Script result (3 runs) |
|---|---|---|
| 1 Sunreach | x0.87 | 3 wins, 13-14 lives left |
| 2 Verdant Coil | x0.80 | 3 wins, 5-11 lives |
| 3 Stormcrown Pass | x0.91 | 3 wins of 4, 1-12 lives |
| 4 Redwall Gorge | x0.85 | 2 wins of 3 |
| 5 Hollowmere | x1.00 | 1 win of 3 |
| 6 Aetherholm | x0.98 | 1 win of 3 at x0.97 |
| 7 Ember Wastes | x0.95 | 1 win of 3 at x0.92 |

- Enemy health is tuned per map, not as a uniform ladder: maps differ in how much road and flight path the build spots cover, so equal numbers do not give equal difficulty.
- The jungle's flyers move at 62% speed (`flySpeed`), because the straight line from portal to the central citadel is far shorter than on other maps.
- At enemy health x1.00 on realm 1, no single tower type wins (archer-only falls on wave 20, magic-only on 16, lightning-only on 12, cannon-only on 10). At x0.87 the first realm is forgiving and single-type defences can win.
- Balance is steep: a 5-10% change in enemy health flips win to loss. Change one number at a time and re-run the script. Human difficulty is unverified.

## Realm guardians

- Wave 10 is the Dread Warlord in every realm. Wave 20 is led by the realm's own guardian, set by `finale` in `src/config/levels.ts`; `waveFor()` in `src/config/waves.ts` swaps it into the shared final wave. A realm without `finale` keeps the Warlord.
- A guardian is an `EnemyDef` with `boss: true` and its own ability function in `src/game/Enemies.ts`. Each one must ask a question the realm's normal waves do not: Dune Wyrm (untargetable while burrowed, so cover the end of the road), Elder Treant (vines stun nearby towers, regrows unless poisoned), Frost Giant (slows nearby towers, freezes the highest-damage tower, immune to slow), Rockslide Titan (buries the longest-range tower for 6 s, stone armour), Lich King (raises husks, heals when they die near him), Storm Roc (flying; gales block physical hits; calls wyverns), Infernal Lord (hastens troops near him, eruption stuns towers), Void Herald (rifts spawn troops ahead of it, blinks forward at 66% and 33% health).
- Summoning guardians are the easiest to make too hard: the Lich King and Void Herald both needed their summons cut after the first comparison run.
- A guardian should be about as hard as the Warlord it replaces. Check by running wave 20 with the same towers twice, once with `level.finale` cleared, and comparing lives left.

## Late-game ramp

- Player feedback (2026-12-22): waves 11-20 felt very easy after wave 10. `LATE_RAMP` in `src/config/waves.ts` adds 2.5% enemy health per wave after wave 10 (+25% at wave 20). Tune this number first when the second half feels too easy or too hard; the scripted player is a poor judge of it.

## Support tower and support enemies

- **War Banner** (`support: true`): does not attack; towers within its range get `haste` (fire rate) and at level 3 `power` (damage). Bonuses do not stack; the largest wins. Build spots are sparse (a spot has a median of 2-3 others within 16 units), so the banner's range is 14/16/18. A smaller range covers nothing.
- **Shaman** (`heal`): every 3 s heals allies within 7 by 7% (bosses a fifth of that). **Shield Bearer** (`guard`): allies within 6 take 35% less damage while it lives. **Bat Swarm**: flying, tiny, fast, in groups of 10-20; no shadows and only three parts each to keep draw calls down.
- The new enemies appear from wave 6. They never appear in waves 1-5, so the opening stays the same.

## Rules added 2026-12-22 (user's calls)
- All enemy health is x1.15 on every realm and wave (`HP_ALL` in waves.ts). The user found the game very easy; do not lower it without asking.
- Raiders batter towers: Marauder (5 throws) and Colossus (7 throws), 4 s apart (user set these numbers), from wave 8 (`RAID_FROM_WAVE`). A raider throws at the nearest tower within 6.5 units while it keeps walking (Marauder a firebrand, Colossus a boulder; src/game/Thrown.ts, one instanced mesh), and the blow lands when the missile does; a slowed or frozen raider cannot swing. Each blow stuns the tower 0.8 s; the third blow on one tower in a wave costs it a level (level I is destroyed). A tower loses at most one level per wave and all wear is mended when the wave clears. Keep it rule-based, never random.
- After a classic win the end screen offers that realm's Crossroads first, then Next Realm.

## Time Challenge (2026-12-23)
- Third mode on every realm, opened by winning its classic road. Same road and gold, first 10 waves, ending on the Dread Warlord. Rules and medal times live in `src/config/timeTrial.ts`; best times save under `aegis.trials`, apart from campaign stars.
- Modelled on Bloons TD 6 races (send rounds on top of each other, beat the clock) and Kingdom Rush (early calls pay gold). Ours adds medals against fixed times, since there is no server for a leaderboard.
- Up to 3 waves on the road at once (`TRIAL_MAX_WAVES`). The player calls the first wave; after that waves come by themselves on a countdown (user's call, 2026-12-23), or sooner by hand for gold in proportion to the seconds left. With the road full, the next wave waits for room. Each wave pays its clear bonus, and mends tower wear, when its own last enemy falls.
- Planning stays free: the clock starts with the first wave, counts battle time, stops on pause, and 2x speed does not change it. No boss camera in this mode.
- Ten waves, not twenty: a scripted 20-wave run took over 30 minutes one wave at a time, too long to replay.
- Medal times come from scripted runs, three per realm and pace: gold sits a little above the 3-wave pace, silver above the 2-wave pace. The countdown (`waveGap`) is a tenth of the silver time, so never calling a wave wins every realm by script but lands 2-3 minutes outside silver. The script lost every 3-wave run on Hollowmere, so its gold time is an estimate. No person has tested these times.

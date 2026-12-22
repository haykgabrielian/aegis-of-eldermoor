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

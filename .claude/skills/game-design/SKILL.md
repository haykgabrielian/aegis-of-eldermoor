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
Play order since 2026-12-25 follows neighbouring provinces on the realm map (user's call: short road lines), ending in Ayrarat. Every realm was then retuned so each is harder than the last. "Edge" is the enemy health at which one scripted player just survives wave 20 (25 battles per realm); toughness = health / edge. Win rate is 20 battles with all health divided by 1.51, to put that weak player in range.

| Realm | Enemy health | Edge | Toughness | Win rate |
|---|---|---|---|---|
| 1 Paytakaran | x0.87 | 0.71 | 1.23 | 20/20 |
| 2 Artsakh | x0.70 | 0.54 | 1.31 | 18/20 |
| 3 Syunik | x0.86 | 0.63 | 1.36 | 19/20 |
| 4 Persarmenia | x0.735 | 0.53 | 1.39 | 18/20 |
| 5 Vaspurakan | x0.85 | 0.60 | 1.42 | 16/20 |
| 6 Taron | x0.93 | 0.64 | 1.45 | 8/20 (at x0.95) |
| 7 Aghdznik | x0.97 | 0.63 | 1.53 | 9/20 |
| 8 Tsopk | x0.89 | 0.56 | 1.60 | 7/20 |
| 9 Bardzr Hayk | x0.93 | 0.55 | 1.69 | 10/20 (at x0.91) |
| 10 Tayk | x1.05 | 0.61 | 1.72 | 7/20 |
| 11 Gugark | x0.91 | 0.54 | 1.68 | 10/20 |
| 12 Ayrarat | x0.94 | 0.52 | 1.79 | 0/20 |

- Utik (x1.05) was added as realm 2 on 2026-12-26; the realms above from Artsakh on are now one place later. It was measured with a new, weaker scripted player (400 battles per road), so compare only within this line: toughness Paytakaran 1.57, Utik 1.62, Artsakh 1.70; Crossroads Paytakaran 2.30, Utik 1.88 (x0.85), Artsakh 1.44. The Blossom Stag costs about as many lives as the Warlord (4.9 against 5.3). Its Time Challenge times match Paytakaran's because the stands last equally long (331 s against 330 s).
- Mokk is now x0.84 (toughness 1.92), Crossroads x0.86 (2.62), re-measured after its rim moved out and the summit fork went.
- Mokk (x0.79) was added as realm 7 on 2026-12-26, same weaker player (180 battles averaged): toughness Vaspurakan 1.71, Mokk 1.87, Taron 2.10; Crossroads Vaspurakan 2.66, Mokk 2.43 (x1.10). The Storm Vishap costs as many lives as the Warlord (0.79 against 0.78).
- On 2026-12-26 the Ark became Ayrarat (realm 15) and the Astral Void moved to Korduk (realm 7). Same weaker player, 160 battles (140 for the Ark's Crossroads): toughness Vaspurakan 1.68, Korduk 1.83 (x1.00), Mokk 1.91, Gugark 2.33, Ayrarat 2.62 (x0.86); Crossroads Gugark 3.02, Ayrarat 3.07 (x1.23). Korduk's Crossroads is x1.20, scaled from a run at x1.15 (2.48). This replaces the Ayrarat row in the table. The Behemoth costs about as many lives as the Warlord.
- Later that day the spots beside the Ark became raised platforms, which made classic Ayrarat easier: toughness 2.15 at x0.86 and 2.91 at x1.03 (160 battles each). Set to x0.97, interpolated between the two to land near the old 2.62, not run itself. Crossroads measured 3.16 at x1.23 and was left alone.
- Vaspurakan and Taron swapped maps on 2026-12-26. Same weaker player, 140-160 battles: Persarmenia 1.58, Vaspurakan (volcano, x0.75) 1.67, Korduk 1.83, Mokk 1.91, Taron (isles, x0.98) 1.99, Aghdznik 1.73; Crossroads Vaspurakan 2.55 (x1.00), Korduk 2.66, Mokk 2.48, Taron 2.45 (x1.24), Aghdznik 2.80. Aghdznik measures easier than the realms before it with this player.
- Crossroads health was scaled by the same ratio as its classic road; it was not measured again. Time Challenge medal times were checked and kept (stands moved by 11% at most).
- Enemy health is tuned per map, not as a uniform ladder: maps differ in how much road and flight path the build spots cover, so equal numbers do not give equal difficulty.
- The jungle's flyers move at 62% speed (`flySpeed`), because the straight line from portal to the central citadel is far shorter than on other maps.
- At enemy health x1.00 on realm 1, no single tower type wins (archer-only falls on wave 20, magic-only on 16, lightning-only on 12, cannon-only on 10). At x0.87 the first realm is forgiving and single-type defences can win.
- Balance is steep: a 5-10% change in enemy health flips win to loss. Change one number at a time and re-run the script. Human difficulty is unverified.

## Realm guardians

- Wave 10 is the Dread Warlord in every realm. Wave 20 is led by the realm's own guardian, set by `finale` in `src/config/levels.ts`; `waveFor()` in `src/config/waves.ts` swaps it into the shared final wave. A realm without `finale` keeps the Warlord.
- A guardian is an `EnemyDef` with `boss: true` and its own ability function in `src/game/Enemies.ts`. Each one must ask a question the realm's normal waves do not: Dune Wyrm (untargetable while burrowed, so cover the end of the road), Blossom Stag (petal storms cut the range of towers within 16 by 40% for 6 s of every 12: rewards towers right beside the road), Behemoth (flood waves make towers within 17 fire at half speed for 5.5 s of every 11, Lightning and support towers excepted: rewards spreading out and mixing in Lightning), Storm Vishap (lightning stuns the highest tower within 26 and leaps to any within 9.5 of it, every 9 s: rewards spreading out over all heights), Antari Hska (vines stun nearby towers, regrows unless poisoned), Frost Giant (slows nearby towers, freezes the highest-damage tower, immune to slow), Rockslide Titan (buries the longest-range tower for 6 s, stone armour), Lich King (raises husks, heals when they die near him), Storm Roc (flying; gales block physical hits; calls wyverns), Infernal Lord (hastens troops near him, eruption stuns towers), Void Herald (rifts spawn troops ahead of it, blinks forward at 66% and 33% health), Salt Nhang (a crust lets a tenth of damage through until 40 hits crack it; 26 more each time it grows back, 9 s later: rewards fast towers), Three-Headed Dev (each head halves two damage types; the iron head falls at 2/3 health and the witch head at 1/3, each fall stunning towers within 11: rewards a mix).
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
- Raiders batter towers: Marauder (3 throws) and Colossus (5 throws), 6 s apart (user eased these on 2026-12-24 from 5, 7 and 4 s), from wave 8 (`RAID_FROM_WAVE`). A raider throws at the nearest tower within 6.5 units while it keeps walking (Marauder a firebrand, Colossus a boulder; src/game/Thrown.ts, one instanced mesh), and the blow lands when the missile does; a slowed or frozen raider cannot swing. Each blow stuns the tower 0.8 s; the fourth blow (`WEAR_MAX`) on one tower in a wave costs it a level (level I is destroyed). A tower loses at most one level per wave and all wear is mended when the wave clears. Keep it rule-based, never random.
- After a classic win the end screen offers that realm's Crossroads first, then Next Realm.

## Time Challenge (endless since 2026-12-23)
- Third mode on every realm, opened by winning its classic road. Same road and gold, but the waves never stop and never run out (user's call): hold out as long as you can. Rules and medal times live in `src/config/timeTrial.ts`; the longest stand per realm saves under `aegis.stands`, apart from campaign stars. Quitting or restarting also records the stand.
- The player starts the first wave, so building before it is free. After that nothing is pressed: the next wave comes `TRIAL_GAP` (3) seconds after the last enemy of the one before has left the portal, whether or not the road is clear.
- After wave 20, waves 11-20 come round again (`waveSlot`) while health keeps climbing with the wave number, so every run ends.
- With `TRIAL_MAX_FOES` (60) enemies on the road the portal holds the rest back. This is a drawing limit, see game-optimization.
- Each wave pays its clear bonus, and mends tower wear, when its own last enemy falls. The clock counts battle time, stops on pause, and 2x speed does not change it. No boss camera.
- Medal times come from four scripted runs per realm (4:30 to 7:45, waves 11-16): silver is their average, bronze 60% of it, gold 25% past the best run. No person has tested them, and the script never reached gold.

---
name: game-qa
description: Verification checklist for this game. Use before reporting any change as done - covers type check, build, console, gameplay smoke test, performance re-measure and what must be reported as unverified.
---

# Game QA

Run in this order; stop and fix at the first failure.

1. `npx tsc --noEmit` - zero errors, and `npm test` - all pass (waves, realms, damage, homing shots, economy, saves; in `tests/`).
2. `npm run build` - succeeds.
3. Load the page - no console errors, main menu appears.
4. **Every realm loads:** start each one, confirm pads, bridges and the citadel exist.
5. **Gameplay smoke test on any changed realm:** build each tower type, start wave 1, confirm enemies follow the road, towers fire, kills and gold increase, no lives are lost unfairly.
6. **Tower lifecycle:** build, upgrade to level 3, sell. Counts and gold stay correct.
7. **End states:** victory and defeat screens appear and Restart works.
8. **Performance:** re-measure draw calls, triangles, sim ms and render ms in a wave-18 battle with every pad built (see game-optimization budgets).
9. **Leaks:** switch through the same realms several times; `renderer.info.memory.geometries` and the number of live GL buffers must settle. Count buffers by wrapping `gl.createBuffer`/`gl.deleteBuffer`: `renderer.info` does not see instance buffers, which is how a leak of 16 per switch was missed.
10. **Looks:** screenshot the changed realm from the default camera and close up.

## Always report honestly
- Scripted play is not human play: say that balance and difficulty labels are untested unless a person played them.
- Real frame rate, audio by ear and real mouse placement cannot be checked from a throttled preview pane: say so.
- The automated tests cover rules and numbers only; how the game looks and feels still needs the manual checks above.

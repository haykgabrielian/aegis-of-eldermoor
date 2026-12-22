---
name: game-dev
description: Engineering rules for this project - architecture, game loop, state, input, audio, testing and game feel. Use for any code change to src/. Subordinate to game-optimization.
---

# Game development

1. **Separate layers:** `config/` is data only, `game/` is rules and state, `render/` draws, `ui/` is DOM, `audio/` is sound. Rules never depend on the DOM; UI reads state and calls game methods.
2. **Game loop:** simulation steps use delta time with a clamp against hitches. Prefer a fixed step with an accumulator if determinism or replay is ever needed; cap catch-up steps to avoid a spiral of death.
3. **Data-driven content.** A new tower, enemy, wave or realm is a config entry plus a model, not new control flow.
4. **Pool short-lived objects** and keep hot paths allocation-free (see game-optimization).
5. **Explicit state machine** for phases (menu, intro, prep, wave, won, lost); every transition has one owner.
6. **Game feel:** every hit has a reaction (flash, knock, number, sound); big events add camera shake, a particle burst and a short hold. Keep effects short so they never hide the next decision.
7. **Input:** every mouse action has a keyboard shortcut; invalid actions give a visible and audible refusal.
8. **Persistence** is versioned JSON in localStorage with safe defaults for missing keys.
9. **Verify like a player:** type check, production build, no console errors, then play a full wave with real clicks. Scripted play is a regression check, not proof of fun.
10. **Clean up:** dispose GPU resources and remove listeners on teardown.

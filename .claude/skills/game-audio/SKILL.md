---
name: game-audio
description: Sound and music rules for this game's Web Audio engine - synthesised effects, ambience per realm, music states and mixing. Use when changing src/audio or adding a sound to a new tower, enemy or realm. Subordinate to game-optimization.
---

# Game audio

1. **Everything is synthesised** with the Web Audio API. No audio files, so nothing to download or decode.
2. **Audio starts only after a user gesture** (`unlock()` on first pointer or key press), as browsers require.
3. **Every tower has its own voice** and every player action (build, upgrade, sell, wave start, leak, win, lose, button) has a sound.
4. **Throttle repeats.** The same effect cannot retrigger within its minimum interval, so volleys do not stack into noise.
5. **Mix on buses:** master, effects, music, ambience, each with its own volume setting. Effects never exceed the music by so much that a volley clips.
6. **Music follows state:** menu, calm, battle, boss. Transitions fade; they never cut.
7. **Each realm has an ambience** that matches its biome (wind, birdsong, embers). A new realm picks one or adds one.
8. **Budget:** short envelopes, nodes disconnected when finished, no more than a few dozen live voices.
9. Silence is a valid setting: the game must be fully playable muted.

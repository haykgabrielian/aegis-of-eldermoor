---
name: game-menu-design
description: Menu design patterns for this game - main menu, realm map, pause, settings, confirm dialogs, victory and defeat screens, keyboard focus and screen flow. Use when adding, restyling or reviewing any menu screen or dialog. Builds on game-ui-ux; subordinate to game-optimization.
---

# Game menu design

`game-ui-ux` holds the general interface rules (text sizes, contrast, HUD). This skill covers how menu screens are structured and how they look. Read the matching reference before a restyle:
- `references/title-and-menu-screens.md`: making a menu belong to its game, live backgrounds, the crop test.
- `references/threejs-ui-patterns.md`: HTML over a WebGL canvas, states to cover, overlay traps.

## Look: the menu belongs to this world
1. **Material, not web cards.** Controls borrow from the logo: dark cut stone, bevelled gold edges, the red banner. A dark translucent rounded box with a thin border could be any website.
2. **Crop test:** crop a screenshot to the controls only. If they could belong to any game, restyle them.
3. **Live backdrop.** The battle behind the menu stays; keep the menu column off its focal point and put text on a scrim.
4. **Draw materials in CSS or inline SVG.** The logo is the only image file allowed (see `web-delivery`). Animate transform and opacity only.
5. **Words stay live text.** Only the logo has lettering baked into art. Labels are one to three words.

## Structure: patterns by screen
| Screen | Pattern |
|---|---|
| Main menu | One hero action first, at most six entries, quieter utilities in a corner. Play says what it resumes (for example the realm name). |
| Realm map | State, stars and difficulty visible without selecting. Locked entries show a lock and say why. One level deep from the menu. |
| Pause | Resume first and focused, then Settings and Controls, then the destructive entries (Restart, Main Menu) last and set apart. Battlefield dimmed. |
| Settings | Flat groups, saved on change, no Apply button, effect visible at once. Same screen from the menu and from pause. |
| Confirm | Only when progress is lost. Name the loss ("Wave 14 will be lost"), label buttons with the verb ("Restart"), focus the safe choice. |
| Victory | Result, then reward, then one next step as the hero action. |
| Defeat | Retry is the hero action, one press away. Say how far the player got. |

## Flow and focus
6. **Screens are a stack.** Opening pushes, Escape pops exactly one level, and focus returns to the control that opened the screen.
7. **A dialog takes focus on open** (its first or safest control) and keeps it: nothing behind it can be reached until it closes. Use `inert` on what is behind, plus `role="dialog"`, `aria-modal` and a label.
8. **Arrow keys move through lists.** A one-direction list wraps from last to first; a grid or map does not wrap.
9. **Redrawing keeps focus.** If a click rebuilds the panel, focus the same control again.
10. **Focus is visible on any background:** an outline plus a fill or size change, never a glow alone, and distinct from hover.
11. **Toggles expose state** with `aria-pressed` or `role="switch"`, not a class only.
12. **Same place, same name.** Back, Close and the primary action sit in the same spot and use the same word on every screen.

## Avoid
- Trailers, splash screens or "press any key" before the menu.
- Several buttons of equal weight that differ only by colour.
- Hidden losses: a restart or quit that drops a run with no warning.
- Confirming harmless actions.
- Animated `backdrop-filter`: it costs frame time over WebGL.

## Check before calling a menu done
1. Screenshots at 1024x700, 1280x720 and 1728x962: nothing clipped, hero action found first at thumbnail size.
2. Crop test passes.
3. Complete Menu > Map > battle > pause > settings > back > quit with the keyboard only.
4. Close each dialog and confirm focus returned.
5. Then run `game-qa`.

## How it is built (2026-12-25)
- **Plates:** `.mbtn`, `.slab`, `#lv-info`, `.ab-tabs` and `.ab-card` share one recipe in `style.css`: `::before` is the gold edge (`--edge`), `::after` the stone face (`--face`), `--c` the corner cut. Restyle by setting those variables. The box itself is not clipped, so focus rings show.
- **Battle panels** (`.panel`) use the same recipe with a thin bronze edge and fainter grain; `.gbtn` is the gold action button. They are solid, with no `backdrop-filter`: cheaper over WebGL and easier to read. `::before` and `::after` are taken on every plate, so an extra effect needs its own element (see `.glow`).
- **Stone** is one inline SVG noise tile (`--stone`). Keep it faint behind text; on gold it sits under a colour wash.
- **Dialog titles** hang as the logo's red banner (`#modal-card h3`). Red buttons (`.danger`) only confirm a loss.
- **Dialogs:** always open through `openModal`; it sets the label, blocks the page behind with `inert` and focuses the first control. `backTo` returns to the pause entry that opened the dialog. End screens focus the card, not a button, so a key held from the battle cannot press one.
- **Arrow keys:** `UI.arrows` picks the nearest control in that direction, so new controls need no wiring.
- After a mouse click in battle nothing holds focus, so Space keeps calling the wave.

Checked in Chrome at 1728x962, 1280x720 and 1024x700. Settings scrolls by 26 px at 1024x700. Not checked: a screen reader, a gamepad (not supported), Safari and Firefox.

## Sources (read 2026-12-25)
- Xbox Accessibility Guidelines [101 text](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101), [112 navigation](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/112), [113 focus](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/113), [114 context](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/114)
- [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/)
- [Game settings checklist](https://gamedeveloper.com/design/create-better-game-settings-options-handy-checklist-), Game Developer
- [Creating an intuitive in-game menu](https://indieklem.substack.com/p/9-creating-an-intuitive-in-game-menu), Indieklem
- [Ten Commandments of Video Game Menus](https://kotaku.com/the-ten-commandments-of-video-game-menus-5955855), Kotaku
- Screen stack and focus return: studied in [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0), not copied: its code is for Godot and Unity.

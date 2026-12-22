---
name: game-ui-ux
description: Interface and accessibility rules for this game's HUD, menus, build bar, panels and realm select. Use when changing anything in src/ui or src/style.css. Subordinate to game-optimization.
---

# Game UI and UX

1. **The battlefield is the main content.** Panels are semi-transparent, hug the edges and never cover the road; nothing oversized.
2. **Every number the player needs is on screen:** wave, gold, citadel health, enemies left, speed, pause. Costs sit next to what they buy.
3. **State is shown, not remembered:** unaffordable items are dimmed, the selected tower shows range, valid and invalid placement look different, effective and resisted hits look different.
4. **One click to act, one key as well.** Every mouse action has a shortcut listed under Controls. Escape always backs out.
5. **Readable type:** body text at least 14 px, numerals in a face where 1 and I differ, contrast at least 4.5:1 on panels.
6. **Never colour alone.** Difficulty, damage types and warnings carry a label or icon as well as a hue.
7. **Respect system settings:** `prefers-reduced-motion` removes camera shake and UI animation; volumes and graphics options persist.
8. **Responsive:** usable from 1024x700 up; long lists scroll inside their panel instead of pushing controls off screen.
9. **Cheap to draw:** write to the DOM only when a value changes, animate transform and opacity only (see game-optimization).
10. **No dead buttons.** Anything visible works, or it is not shown.

## Menu screens (main menu, world map, About, Settings, Credits)
Rules gathered from published game-menu guidance and the Xbox and Game Accessibility Guidelines (2026-12-22):
11. **One primary action per screen**, placed where the eye lands first and visibly stronger than the rest (Play on the menu, Reclaim on the map). Secondary actions are quieter.
12. **The menu gets the player into a match fast.** Play resumes the next unclaimed realm; nothing essential sits more than one level deep.
13. **Progress is visible at a glance.** The map shows each realm's state, stars and difficulty without selecting it.
14. **Text sizes:** body and stat text at least 14 px, labels and chips at least 12 px, nothing below 12 px. Check at 1280x720 and at a large window.
15. **Contrast:** 4.5:1 for normal text, 3:1 for large text and for the edges of buttons, sliders and toggles. Text over the 3D scene sits on a scrim.
16. **Keyboard:** every control reachable with Tab and arrow keys, a visible focus ring (`:focus-visible`), Enter activates, Escape goes back one level.
17. **Icon-only buttons carry an `aria-label`**, and each icon means one thing (no icon reused for two destinations).
18. **Scale with the window.** Menu blocks use `clamp()` so they are neither tiny on a large screen nor cramped on a small one; scrolling content shows that it scrolls.
19. **Settings are flat, grouped (Audio, Graphics, Gameplay), saved, and show their current value.**

### Audit, 2026-12-22 (Chrome, 1728x962)
Good: clear Play button, live battle backdrop, consistent dark-and-gold style, one-level-deep navigation, Escape closes dialogs, settings grouped and saved, world map shows progress and stars.
Gaps:
- About: 71 of 112 visible text items on Enemies and 89 of 108 on Towers are under 14 px (stat labels 10.5 px, level captions 10 px, tables about 11 px). Enemy cards have uneven heights and long chip lists.
- World map: realm kicker and difficulty are 11 px; "Uncharted" labels are hard to read over the art; the detail strip is small and far from the realm it describes; territories cannot be reached by keyboard.
- Main menu: the menu block stays 290 px wide on a 1728 px window and the tagline is small italic text straight over the scene.
- No `:focus-visible` style anywhere; only one `aria-` attribute in the interface; the two round sound buttons have a title but no `aria-label`.
- Settings: Effects uses a sword icon and About and Credits share one icon; slider values are tiny.
- About, Realms tab: the grid scrolls (956 px of content in 729 px) with no hint that it does.

### Fixes applied, 2026-12-22
Nothing on a menu page is under 12 px now (stat labels, chips, captions and table headers are 12 px; body and numbers 14 px and up). Main menu scales with `clamp()`. Global `:focus-visible` ring; map territories are focusable and pick with Enter or Space; a keyboard activation keeps focus (the click handler only blurs on mouse clicks, `e.detail > 0`). Escape leaves About. About has its own book icon, Effects a spark icon, sound buttons carry `aria-label` and `aria-pressed`. The About grid fades at the bottom to show it scrolls.
Still open: many labels are 12 to 13 px, under the 14 px body rule; not checked at 1280x720; pause, victory and defeat screens not audited.

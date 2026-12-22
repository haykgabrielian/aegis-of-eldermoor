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

<div align="center">

# 🏰 Aegis of Hayq

**They are coming for your citadel.**

A 3D tower defense game that runs in your browser, set across the provinces of historic Armenia.

### [▶ Play it now](https://aegis-of-hayq.vercel.app)

[![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](https://vite.dev)

<img src="docs/screenshots/kraken.jpg" alt="The Kraken crossing a bridge between the islands of Taron, with towers on both sides of the road" width="100%">

</div>

Build towers along the road, upgrade them as you earn gold, and hold out for 20 waves. Then face the guardian of the realm. There is nothing to install.

- **15 realms**, from amber dunes and blossom orchards to volcanoes and floating islands
- **15 guardians**, one per realm, each with its own tricks
- **7 towers** with three levels each, and enemies that call for different ones
- **3 ways to play** every realm
- **Made of code:** every model, texture and sound is generated while the game runs

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/volcano.jpg" alt="The Infernal Lord crossing a bridge over a river of lava"><br><b>Vaspurakan.</b> The Infernal Lord crosses the lava</td>
    <td width="50%"><img src="docs/screenshots/autumn-forest.jpg" alt="The Three-Headed Dev and his troops marching through poison clouds in an autumn forest"><br><b>Gugark.</b> The Three-Headed Dev marches through the autumn woods</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/astral-void.jpg" alt="Red wyverns flying over violet islands among the stars"><br><b>Korduk.</b> Wyverns over the Astral Void</td>
    <td width="50%"><img src="docs/screenshots/world-map.jpg" alt="A parchment map of the provinces, with the realm of Vaspurakan selected"><br><b>The realm map.</b> Reclaim it province by province</td>
  </tr>
</table>

## Ways to play

| Mode | What changes |
| --- | --- |
| **Classic Road** | 20 waves on one road, with the realm's guardian leading the last. Keep the citadel healthy to earn three stars. |
| **Crossroads** | The same realm on a longer road that splits on the way. Each enemy group picks its own way. |
| **Time Challenge** | The waves never stop. Hold out as long as you can for bronze, silver or gold. |

Win a realm's Classic Road to unlock its other two modes.

## Towers

| Key | Tower | Cost | Best at |
| :-: | --- | :-: | --- |
| `1` | **Archer** | 70 | Fast shots with the longest reach, against ground and air |
| `2` | **Cannon** | 120 | Blasting groups on the ground |
| `3` | **Ice** | 100 | Slowing enemies, and freezing them with every fourth attack |
| `4` | **Magic** | 160 | Heavy damage that ignores armor |
| `5` | **Poison** | 130 | Lingering clouds that stop a Colossus from healing. Ground only |
| `6` | **Lightning** | 200 | Instant strikes that jump between enemies |
| `7` | **War Banner** | 120 | Making nearby towers fire faster |

<details>
<summary><b>The 15 realms and their guardians</b> (spoilers)</summary>
<br>

| Realm | Setting | Guardian | What it does |
| --- | --- | --- | --- |
| Paytakaran | The Amber Dunes | Dune Wyrm | Dives under the sand, where nothing can hit it |
| Utik | The Blossom Orchards | Blossom Stag | Raises petal storms that shorten the range of nearby towers |
| Artsakh | The Emerald Jungle | Antari Hska | Binds towers in vines and regrows its bark |
| Syunik | The Floating Isles | Storm Roc | Flies straight for the citadel and blows arrows aside |
| Persarmenia | The Great Salt Lake | Salt Nhang | Hides under a crust of salt that grows back |
| Vaspurakan | The Volcanic Wastes | Infernal Lord | Speeds up his troops and stuns towers |
| Korduk | The Astral Void | Void Herald | Opens rifts and blinks forward |
| Mokk | The Storm Peaks | Storm Vishap | Strikes your highest tower with lightning that leaps to its neighbours |
| Taron | The Isles of Lake Van | Kraken | Drags the nearest towers under |
| Aghdznik | The Crystal Caverns | Crystal Golem | Charges once its shell breaks |
| Tsopk | The Haunted Graveyard | Lich King | Raises the dead and feeds on the fallen |
| Bardzr Hayk | The High Mountains | Frost Giant | Freezes your strongest tower and cannot be slowed |
| Tayk | The Canyon | Rockslide Titan | Buries towers under boulders |
| Gugark | The Autumn Forest | Three-Headed Dev | Each head halves two kinds of damage |
| Ayrarat | The Ark's Landing | Behemoth | Throws up flood waves that make soaked towers fire at half speed |

</details>

## Controls

| Input | Action |
| --- | --- |
| Left drag, or `W` `A` `S` `D` | Pan the camera |
| Right drag, or `Q` `E` | Rotate the camera |
| Mouse wheel | Zoom |
| `1` to `7` | Choose a tower. Hold `Shift` while clicking to build several |
| `U` / `X` / `T` | Upgrade, sell, or change the target of the selected tower |
| `C` / `H` | Center on the selection, or reset the camera |
| `Space` | Call the next wave |
| `F` / `P` | Double speed, or pause |
| `Esc` | Cancel, or open the menu |

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/haykgabrielian/aegis-of-hayq.git
cd aegis-of-hayq
npm install
npm run dev
```

Then open <http://localhost:5183>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm test` | Runs the tests for combat, economy, waves and Time Challenge |
| `npm run build` | Checks types and builds the game into `dist/` |
| `npm run preview` | Serves the finished build |

To measure performance, add `?bench` to the address. It fills a realm with towers, calls a late wave and reports the frame rate. Use `?bench=3` for the fourth realm, and so on.

## How it is built

The game uses [Three.js](https://threejs.org) for graphics and plain TypeScript for everything else, with no game engine or UI framework. Sound is synthesized live with the Web Audio API.

| Folder | What is inside |
| --- | --- |
| [`src/config`](src/config) | Towers, enemies, waves, realms and the map. Start here to change the balance |
| [`src/game`](src/game) | The rules: enemies, towers, projectiles and the match itself |
| [`src/render`](src/render) | Models, scenery, effects and the camera |
| [`src/audio`](src/audio) | Music and sound effects |
| [`src/ui`](src/ui) | Menus, the in-game display and the realm map |
| [`tests`](tests) | Automated tests |

## Credits

Built by [Hayk Gabrielian](https://github.com/haykgabrielian) with Claude. Set in the Cinzel and EB Garamond typefaces.

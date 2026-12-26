import type { EnemyId } from './enemies';

export interface Palette {
  grassA: number; grassB: number; dirt: number; road: number; rock: number; sand: number; snow: number;
  snowLine: number;
  water: number; waterGlow: number; waterOpacity: number;
  skyTop: number; skyHorizon: number; sun: number; sunIntensity: number; sunDir: [number, number, number];
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  fog: number; fogNear: number; fogFar: number;
  leafA: number; leafB: number; pine: number; trunk: number; bush: number;
  flowers: number[]; cloud: number; roof: number; banner: number;
  mote: number; exposure: number;
}

export interface LevelDef {
  id: string;
  name: string;
  difficulty: string;
  seed: number;
  /** Road waypoints (x, z), spawn first, castle gate last. */
  path: [number, number][];
  river: [number, number][];
  palette: Palette;
  /**
   * Enemy health multiplier. Tuned per map with a scripted player, not a uniform ladder: maps differ in
   * how much road and flight path towers can cover, so equal numbers do not mean equal difficulty.
   */
  hpMul: number;
  startGold: number;
  lives: number;
  ambient: 'motes' | 'snow' | 'embers' | 'leaves' | 'rain';
  biome: 'desert' | 'jungle' | 'mountain' | 'canyon' | 'graveyard' | 'sky' | 'volcano' | 'void' | 'cave' | 'coast' | 'forest' | 'salt' | 'orchard' | 'storm' | 'ark';
  /** Name of the main road, shown where routes are told apart. */
  roadName?: string;
  /**
   * Extra routes. Each is a full road from the portal to the citadel that repeats the main road's
   * first and last waypoints (at least three each) and differs in between.
   */
  forks?: { name: string; path: [number, number][] }[];
  /** Crossroads mode: the same realm on a different, longer road that forks. Replaces path and adds forks. */
  cross?: { roadName: string; path: [number, number][]; forks: { name: string; path: [number, number][] }[]; river?: [number, number][]; camYaw?: number; hpMul?: number };
  /** Flyer speed multiplier, for realms where the straight flight line is unusually short. */
  flySpeed?: number;
  /** Where along the portal-to-citadel line flyers must meet a build spot (0-1). Default 0.38, 0.58, 0.78. */
  skyWatch?: number[];
  /** The realm's own guardian, who leads the final wave in place of the Warlord. */
  finale?: { boss: EnemyId; wave: string; hint: string };
  /** Default camera yaw for the level. */
  camYaw: number;
}

export const LEVELS: LevelDef[] = [
  {
    id: 'greenvale', name: 'Paytakaran',
    difficulty: 'Normal', seed: 1337,
    path: [[-70, -42], [-48, -44], [-26, -32], [-27, -10], [-44, 6], [-40, 28], [-17, 35], [1, 21], [0, -2], [9, -24], [30, -30], [45, -15], [39, 8], [41, 30]],
    river: [[24, -130], [19, -70], [21, -42], [20, -27], [23, -8], [18, 8], [21, 24], [15, 44], [19, 70], [26, 130]],
    hpMul: 0.87, startGold: 280, lives: 20, ambient: 'motes', biome: 'desert', camYaw: 0.55,
    // Crossroads: a road of its own, longer than the classic one, from a portal in the north-west
    // dunes to a citadel in the south-east. It forks twice. The dune pass cuts inside the western
    // loop; the oasis ford crosses the river early and skips the northern loop.
    cross: {
      roadName: 'Long road',
      hpMul: 1.1,
      path: [[-72, 30], [-52, 36], [-36, 22], [-40, 0], [-54, -18], [-44, -38], [-22, -42], [-6, -26], [-8, -4], [-4, 18], [4, 38], [22, 46], [34, 44], [46, 28], [38, 8], [48, -12], [44, -32]],
      forks: [
        { name: 'Dune pass', path: [[-72, 30], [-52, 36], [-36, 22], [-22, 14], [-26, -4], [-20, -20], [-6, -26], [-8, -4], [-4, 18], [4, 38], [22, 46], [34, 44], [46, 28], [38, 8], [48, -12], [44, -32]] },
        { name: 'Oasis ford', path: [[-72, 30], [-52, 36], [-36, 22], [-40, 0], [-54, -18], [-44, -38], [-22, -42], [-6, -26], [-8, -4], [-4, 18], [10, 12], [24, 10], [38, 8], [48, -12], [44, -32]] },
      ],
    },
    finale: { boss: 'wyrm', wave: 'The Dune Wyrm Rises', hint: 'The Dune Wyrm dives under the sand, where nothing can hit it, and surfaces further along. Keep firepower near the end of the road.' },
    palette: {
      grassA: 0xe3ba74, grassB: 0xd19d59, dirt: 0xa9814f, road: 0x9c7a56, rock: 0xb5653f, sand: 0xcdbb84, snow: 0xf2dcae, snowLine: 26,
      water: 0x2fb5b0, waterGlow: 0x000000, waterOpacity: 0.86,
      skyTop: 0x2f86d8, skyHorizon: 0xf3dfb8, sun: 0xfff0cc, sunIntensity: 3.1, sunDir: [0.55, 0.72, 0.42],
      hemiSky: 0xcfe0ff, hemiGround: 0xb08a50, hemiIntensity: 1.0,
      fog: 0xead9b5, fogNear: 140, fogFar: 420,
      leafA: 0x5f9a4a, leafB: 0x78ad55, pine: 0x4f9440, trunk: 0x8a6a42, bush: 0xa89a55,
      flowers: [0xffe08a, 0xff9a6a, 0xffffff], cloud: 0xffffff, roof: 0x1f8a8a, banner: 0xc9452f,
      mote: 0xffe6b0, exposure: 1.0,
    },
  },
  {
    id: 'orchard', name: 'Utik',
    difficulty: 'Moderate', seed: 2718,
    path: [[-74, 34], [-56, 40], [-42, 28], [-42, 4], [-42, -22], [-28, -38], [-14, -26], [-15, 0], [-13, 20], [2, 32], [17, 21], [18, 0], [20, -24], [34, -37], [50, -40]],
    river: [[-130, -4], [-80, -14], [-56, -12], [-42, -10], [-28, -9], [-15, -11], [2, -12], [18, -11], [34, -9], [56, -10], [80, -4], [130, -14]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: 'Orchard road',
      hpMul: 0.85,
      path: [[74, 34], [54, 42], [36, 32], [34, 8], [34, -24], [18, -40], [2, -28], [2, 6], [10, 26], [-6, 42], [-26, 36], [-28, 10], [-28, -26], [-44, -40], [-58, -42]],
      forks: [
        { name: 'Far bridge', path: [[74, 34], [54, 42], [62, 18], [57, -8], [54, -28], [36, -42], [18, -40], [2, -28], [2, 6], [10, 26], [-6, 42], [-26, 36], [-28, 10], [-28, -26], [-44, -40], [-58, -42]] },
        { name: 'Vineyard path', path: [[74, 34], [54, 42], [36, 32], [34, 8], [34, -24], [18, -40], [2, -28], [2, 6], [10, 26], [-9, 21], [-26, 36], [-28, 10], [-28, -26], [-44, -40], [-58, -42]] },
      ],
    },
    hpMul: 1.05, startGold: 285, lives: 20, ambient: 'leaves', biome: 'orchard', camYaw: 0.2,
    finale: { boss: 'stag', wave: 'The Blossom Stag Awakes', hint: 'The Blossom Stag shakes loose storms of petals. Towers near it lose sight of all but the closest enemies, so keep some right beside the road.' },
    palette: {
      grassA: 0x86b84e, grassB: 0x649c42, dirt: 0x8a6a48, road: 0xd8bc90, rock: 0x8f8a80, sand: 0xb8b078, snow: 0xf6f4f2, snowLine: 26,
      water: 0x3f9fae, waterGlow: 0x000000, waterOpacity: 0.86,
      skyTop: 0x4a9ae0, skyHorizon: 0xfbe4e4, sun: 0xfff0d4, sunIntensity: 2.9, sunDir: [0.5, 0.7, 0.42],
      hemiSky: 0xdce6ff, hemiGround: 0x7a8a50, hemiIntensity: 1.05,
      fog: 0xe6dfe2, fogNear: 120, fogFar: 390,
      leafA: 0xf5a3bd, leafB: 0xfcc9d8, pine: 0x4f8f3e, trunk: 0x5a4236, bush: 0x5f9a3c,
      flowers: [0xffffff, 0xffb4cc, 0xffe07a], cloud: 0xffffff, roof: 0x7c2f48, banner: 0xf0bc3a,
      mote: 0xffb8ce, exposure: 1.0,
    },
  },
  {
    id: 'frostmere', name: 'Artsakh',
    difficulty: 'Seasoned', seed: 4242,
    path: [[-78, -40], [-58, -41], [-34, -42], [-6, -45], [24, -42], [46, -28], [54, -2], [46, 24], [24, 40], [-2, 43], [-24, 31], [-31, 10], [-27, -8], [-10, -3]],
    river: [[-52, -130], [-48, -80], [-47, -41], [-50, -10], [-46, 20], [-52, 50], [-48, 90], [-50, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Canopy road",
      hpMul: 0.79,
      path: [[72, 44], [50, 46], [30, 34], [34, 12], [52, 0], [50, -24], [30, -40], [8, -34], [6, -12], [-6, 8], [4, 30], [-14, 44], [-34, 34], [-34, 12], [-24, -6], [-28, -26]],
      forks: [
        { name: "Vine cut", path: [[72, 44], [50, 46], [30, 34], [34, 12], [36, -8], [24, -24], [8, -34], [6, -12], [-6, 8], [4, 30], [-14, 44], [-34, 34], [-34, 12], [-24, -6], [-28, -26]] },
        { name: "Hunter trail", path: [[72, 44], [50, 46], [30, 34], [34, 12], [52, 0], [50, -24], [30, -40], [8, -34], [6, -12], [-6, 8], [-18, 20], [-34, 12], [-24, -6], [-28, -26]] },
      ],
    },
    hpMul: 0.7, startGold: 290, lives: 20, ambient: 'motes', biome: 'jungle', flySpeed: 0.62, camYaw: 0.2,
    finale: { boss: 'treant', wave: 'Antari Hska Wakes', hint: 'Antari Hska binds nearby towers in vines and regrows its bark. Poison stops the regrowth.' },
    palette: {
      grassA: 0x4f9a3c, grassB: 0x3a7d34, dirt: 0x6b5136, road: 0xa08258, rock: 0x6f7a66, sand: 0xb8a870, snow: 0x7fbf5a, snowLine: 30,
      water: 0x2f9a8a, waterGlow: 0x000000, waterOpacity: 0.86,
      skyTop: 0x3a8fd0, skyHorizon: 0xcfe8d8, sun: 0xfff2c8, sunIntensity: 3.0, sunDir: [0.4, 0.75, -0.4],
      hemiSky: 0xc8f0d8, hemiGround: 0x3a5a30, hemiIntensity: 1.05,
      fog: 0xb8d8c0, fogNear: 100, fogFar: 350,
      leafA: 0x2f8a3a, leafB: 0x4aa84a, pine: 0x3aa040, trunk: 0x5a4028, bush: 0x2f7a35,
      flowers: [0xff5a8a, 0xffc23a, 0xb06aff], cloud: 0xffffff, roof: 0xb5532f, banner: 0xe0b030,
      mote: 0xd8ff8a, exposure: 1.0,
    },
  },
  {
    id: 'sky', name: 'Syunik',
    difficulty: 'Hard', seed: 3141,
    path: [[-74, -40], [-50, -42], [-28, -34], [-6, -38], [18, -42], [40, -34], [46, -14], [30, 0], [8, -4], [-14, -8], [-38, -2], [-46, 18], [-30, 34], [-6, 36], [16, 32], [38, 38]],
    river: [[2, -130], [0, -70], [3, -40], [-2, -20], [-1, -6], [3, 14], [1, 34], [-2, 60], [0, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Cloud road",
      hpMul: 1.23,
      path: [[72, 42], [50, 44], [30, 34], [10, 40], [-12, 44], [-32, 36], [-40, 16], [-22, 6], [-2, 12], [18, 6], [38, 12], [54, -2], [46, -22], [24, -30], [2, -26], [-20, -34], [-42, -38]],
      forks: [
        { name: "Blossom bridge", path: [[72, 42], [50, 44], [30, 34], [10, 40], [-12, 44], [-22, 24], [-22, 6], [-2, 12], [18, 6], [38, 12], [54, -2], [46, -22], [24, -30], [2, -26], [-20, -34], [-42, -38]] },
        { name: "Wind stair", path: [[72, 42], [50, 44], [30, 34], [10, 40], [-12, 44], [-32, 36], [-40, 16], [-22, 6], [-2, 12], [18, 6], [38, 12], [34, -10], [24, -30], [2, -26], [-20, -34], [-42, -38]] },
      ],
    },
    hpMul: 0.86, startGold: 300, lives: 20, ambient: 'motes', biome: 'sky', camYaw: -0.5,
    finale: { boss: 'roc', wave: 'Wings of the Storm', hint: 'The Storm Roc flies straight to the citadel. Cannons and poison cannot reach it, and its gales blow arrows aside. Bring ice, magic and lightning.' },
    palette: {
      grassA: 0x5fc272, grassB: 0x46a664, dirt: 0x7a6a5a, road: 0xcbbb98, rock: 0x666c92, sand: 0x7c84a6, snow: 0xa8e0b4, snowLine: 30,
      water: 0xd4def2, waterGlow: 0x000000, waterOpacity: 1,
      skyTop: 0x2f66e0, skyHorizon: 0xf4d4ea, sun: 0xfff2d8, sunIntensity: 2.7, sunDir: [0.5, 0.7, 0.4],
      hemiSky: 0xd4e0ff, hemiGround: 0xa898c0, hemiIntensity: 0.95,
      fog: 0xc8d6f4, fogNear: 320, fogFar: 1000,
      leafA: 0xf07ab0, leafB: 0xf8a4c8, pine: 0x3aa88c, trunk: 0x7a5a4a, bush: 0x6ad0a0,
      flowers: [0xffffff, 0xffe070, 0xc0a0ff], cloud: 0xffffff, roof: 0xe0b040, banner: 0x4a8ae0,
      mote: 0xffffff, exposure: 0.92,
    },
  },
  {
    id: 'salt', name: 'Persarmenia',
    difficulty: 'Fierce', seed: 6161,
    path: [[-74, -10], [-54, -33], [-26, -43], [4, -41], [22, -21], [8, 1], [-20, 7], [-40, 24], [-24, 43], [4, 46], [32, 39], [46, 17], [55, -7]],
    river: [[-6, -130], [-8, -70], [-9, -43], [-6, -18], [-6, 4], [-9, 26], [-9, 45], [-6, 80], [-6, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: 'Salt road',
      hpMul: 0.89,
      path: [[74, 36], [54, 43], [36, 30], [46, 8], [54, -14], [40, -34], [18, -42], [6, -42], [-22, -42], [-37, -42], [-55, -32], [-60, -10], [-46, 6], [-28, 14], [-28, 32], [-46, 43]],
      forks: [
        { name: 'Drowned pier', path: [[74, 36], [54, 43], [36, 30], [20, 12], [18, -10], [22, -28], [18, -42], [6, -42], [-22, -42], [-37, -42], [-55, -32], [-60, -10], [-46, 6], [-28, 14], [-28, 32], [-46, 43]] },
        { name: "Salt cutters' path", path: [[74, 36], [54, 43], [36, 30], [46, 8], [54, -14], [40, -34], [18, -42], [6, -42], [-22, -42], [-37, -42], [-34, -22], [-28, -4], [-28, 14], [-28, 32], [-46, 43]] },
      ],
    },
    hpMul: 0.735, startGold: 310, lives: 20, ambient: 'motes', biome: 'salt', camYaw: 0.25,
    finale: { boss: 'nhang', wave: 'The Salt Nhang Surfaces', hint: 'A crust of salt stops almost all damage until enough hits crack it, and it grows back. Fast towers like Archers crack it soonest.' },
    palette: {
      grassA: 0xe6d9d2, grassB: 0xd6bfbc, dirt: 0xa98a78, road: 0x9c7558, rock: 0xb8957c, sand: 0xf6efe9, snow: 0xffffff, snowLine: 60,
      water: 0x58b4b0, waterGlow: 0x000000, waterOpacity: 1,
      skyTop: 0x5fa6dc, skyHorizon: 0xffe0dc, sun: 0xfff0dc, sunIntensity: 2.5, sunDir: [-0.45, 0.72, 0.4],
      hemiSky: 0xe0e6ff, hemiGround: 0xd8a8a8, hemiIntensity: 0.85,
      fog: 0xf6d4d2, fogNear: 170, fogFar: 520,
      leafA: 0xc25a78, leafB: 0xe08aa0, pine: 0xf2ece8, trunk: 0x8a6a58, bush: 0xa83a50,
      flowers: [0xffffff, 0xff9ab4], cloud: 0xffffff, roof: 0x2aa8a4, banner: 0x1d7f8c,
      mote: 0xffffff, exposure: 0.92,
    },
  },
  {
    id: 'volcano', name: 'Vaspurakan',
    difficulty: 'Veteran', seed: 9002,
    path: [[70, -52], [44, -53], [14, -47], [-14, -46], [-36, -47], [-50, -32], [-46, -8], [-28, 4], [-12, 1], [8, -8], [26, -14], [41, -3], [41, 16], [24, 28], [10, 29], [-10, 31], [-30, 36]],
    river: [[-12, -130], [-15, -75], [-14, -46], [-11, -24], [-12, 1], [-2, 14], [9, 29], [13, 50], [11, 80], [14, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Ash road",
      hpMul: 1,
      path: [[-72, 40], [-52, 46], [-34, 34], [-40, 14], [-58, 2], [-54, -20], [-36, -36], [-12, -44], [10, -40], [30, -48], [48, -36], [52, -14], [34, -2], [14, -12], [8, 8], [26, 20], [45, 20], [65, 12]],
      forks: [
        { name: "Cinder cut", path: [[-72, 40], [-52, 46], [-34, 34], [-40, 14], [-34, -10], [-36, -36], [-12, -44], [10, -40], [30, -48], [48, -36], [52, -14], [34, -2], [14, -12], [8, 8], [26, 20], [45, 20], [65, 12]] },
        { name: "Obsidian stair", path: [[-72, 40], [-52, 46], [-34, 34], [-40, 14], [-58, 2], [-54, -20], [-36, -36], [-12, -44], [10, -40], [22, -26], [14, -12], [8, 8], [26, 20], [45, 20], [65, 12]] },
      ],
    },
    hpMul: 0.75, startGold: 310, lives: 20, ambient: 'embers', biome: 'volcano', camYaw: 2.4,
    finale: { boss: 'infernal', wave: 'The Infernal Lord Ascends', hint: 'Everything near the Infernal Lord moves faster and his eruptions stun towers. Frost hurts him most.' },
    palette: {
      grassA: 0x665a60, grassB: 0x4e444c, dirt: 0x4c3e38, road: 0xb8a088, rock: 0x3e363c, sand: 0x32282c, snow: 0x8a4c3c, snowLine: 34,
      water: 0xff6a1a, waterGlow: 0xff4a00, waterOpacity: 1,
      skyTop: 0x1c1626, skyHorizon: 0xc05a38, sun: 0xffbc90, sunIntensity: 3.3, sunDir: [-0.62, 0.55, -0.5],
      hemiSky: 0xa892c4, hemiGround: 0x74382a, hemiIntensity: 1.5,
      fog: 0x804434, fogNear: 130, fogFar: 420,
      leafA: 0x4a3c38, leafB: 0x5a463c, pine: 0x3a2e2c, trunk: 0x6a564e, bush: 0x8a4a2a,
      flowers: [0xff8a3a, 0xffd04a], cloud: 0x7a5048, roof: 0x8a2a20, banner: 0xf0a030,
      mote: 0xffa040, exposure: 1.2,
    },
  },
  {
    id: 'void', name: 'Korduk',
    difficulty: 'Grim', seed: 4242,
    path: [[-76, 0], [-56, -4], [-44, -26], [-22, -40], [4, -36], [14, -14], [0, 6], [-22, 12], [-34, 32], [-14, 46], [14, 44], [36, 30], [44, 6], [40, -18], [54, -36]],
    river: [[-8, -130], [-6, -70], [-9, -38], [-7, -10], [-9, 9], [-6, 30], [-8, 45], [-10, 80], [-8, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Star road",
      hpMul: 1.2,
      path: [[74, 6], [54, 12], [40, 30], [20, 42], [4, 30], [10, 8], [28, -4], [46, -14], [40, -36], [18, -44], [-4, -40], [-26, -46], [-44, -34], [-40, -12], [-24, 0], [-28, 22], [-48, 28]],
      forks: [
        { name: "Comet trail", path: [[74, 6], [54, 12], [40, 30], [20, 42], [4, 30], [10, 8], [28, -4], [20, -24], [18, -44], [-4, -40], [-26, -46], [-44, -34], [-40, -12], [-24, 0], [-28, 22], [-48, 28]] },
        { name: "Rift walk", path: [[74, 6], [54, 12], [40, 30], [20, 42], [4, 30], [10, 8], [28, -4], [46, -14], [40, -36], [18, -44], [-4, -40], [-26, -46], [-22, -22], [-24, 0], [-28, 22], [-48, 28]] },
      ],
    },
    hpMul: 1, startGold: 315, lives: 20, ambient: 'motes', biome: 'void', camYaw: 0.4,
    finale: { boss: 'herald', wave: 'The Herald of the Void', hint: 'The Void Herald opens rifts ahead of itself and blinks forward when wounded. Keep strong towers near the citadel.' },
    palette: {
      grassA: 0x7f86b4, grassB: 0x666c9c, dirt: 0x555878, road: 0xd6d0ee, rock: 0x3a3a62, sand: 0x2c2648, snow: 0x8a7cc8, snowLine: 30,
      water: 0x0a0822, waterGlow: 0x6a3aff, waterOpacity: 1,
      skyTop: 0x04030c, skyHorizon: 0x2a1458, sun: 0xd8d0ff, sunIntensity: 3.0, sunDir: [0.45, 0.7, 0.35],
      hemiSky: 0x9a8cff, hemiGround: 0x3a2a6a, hemiIntensity: 1.5,
      fog: 0x140c30, fogNear: 320, fogFar: 1000,
      leafA: 0x5ae0ff, leafB: 0xc07aff, pine: 0x7af0d0, trunk: 0x4a4070, bush: 0x8a6ae0,
      flowers: [0x7af0ff, 0xe0a0ff, 0xffffff], cloud: 0x4a2a8a, roof: 0x3a7ae0, banner: 0x7af0ff,
      mote: 0xd0e0ff, exposure: 1.15,
    },
  },
  {
    id: 'storm', name: 'Mokk',
    difficulty: 'Savage', seed: 5150,
    // the road climbs all the way, winding once around the peak to a citadel on the summit
    path: [[-74, 50], [-46, 50], [-12, 47], [24, 43], [47, 24], [52, -6], [39, -34], [10, -46], [-18, -39], [-33, -17], [-31, 7], [-15, 20], [3, 18], [9, 4]],
    river: [[-64, -130], [-58, -75], [-60, -30], [-57, 5], [-51, 30], [-47, 50], [-50, 78], [-46, 130]],
    cross: {
      roadName: 'Peak road',
      hpMul: 0.86,
      path: [[74, 52], [52, 52], [16, 50], [-18, 46], [-47, 27], [-55, -4], [-44, -34], [-14, -50], [18, -44], [36, -22], [34, 4], [16, 18], [-5, 15], [-11, 1]],
      river: [[70, -130], [76, -70], [77, -30], [74, 5], [64, 30], [53, 52], [51, 76], [55, 130]],
      forks: [
        { name: 'Cliff ledge', path: [[74, 52], [52, 52], [16, 50], [-18, 46], [-32, 26], [-34, 0], [-44, -34], [-14, -50], [18, -44], [36, -22], [34, 4], [16, 18], [-5, 15], [-11, 1]] },
      ],
    },
    hpMul: 0.84, startGold: 315, lives: 20, ambient: 'rain', biome: 'storm', camYaw: 0.1, flySpeed: 0.75,
    finale: { boss: 'vishap', wave: 'The Storm Vishap Descends', hint: 'The Storm Vishap calls lightning on the highest tower near it, and the bolt leaps to towers standing close by. Spread your defence out and do not lean on the summit alone.' },
    palette: {
      grassA: 0x6a8a5e, grassB: 0x4f7054, dirt: 0x5a5048, road: 0xb3a792, rock: 0x5c6673, sand: 0x6d7878, snow: 0xe2eaf2, snowLine: 38,
      water: 0x3f7c94, waterGlow: 0x000000, waterOpacity: 0.88,
      skyTop: 0x2b384c, skyHorizon: 0x8a9aab, sun: 0xd6e2f4, sunIntensity: 2.1, sunDir: [-0.45, 0.75, 0.45],
      hemiSky: 0xb2c4dc, hemiGround: 0x46504e, hemiIntensity: 1.2,
      fog: 0x7f8d9c, fogNear: 105, fogFar: 340,
      leafA: 0x44685a, leafB: 0x54786a, pine: 0x35604c, trunk: 0x40342c, bush: 0x4c7250,
      flowers: [0xdfe8f4, 0x9fb4e0, 0xc8a8e8], cloud: 0x657183, roof: 0x34496a, banner: 0xf0b040,
      mote: 0xcfe0f4, exposure: 1.1,
    },
  },
  {
    id: 'coast', name: 'Taron',
    difficulty: 'Brutal', seed: 7373,
    path: [[-74, -44], [-52, -46], [-40, -30], [-40, -8], [-40, 14], [-30, 34], [-8, 42], [8, 30], [10, 10], [10, -12], [16, -34], [36, -44], [56, -36], [60, -14], [58, 10], [50, 30], [34, 44]],
    river: [[-130, 2], [-80, 0], [-56, -2], [-40, 1], [-16, 3], [10, 0], [34, -3], [60, 0], [84, 2], [130, 0]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Coast road",
      hpMul: 1.24,
      path: [[72, 42], [50, 46], [30, 36], [36, 16], [18, 10], [14, -12], [14, -20], [30, -26], [22, -46], [0, -40], [-8, -18], [-20, 6], [-10, 26], [-28, 42], [-48, 34], [-54, 14], [-46, -8], [-56, -28], [-40, -42]],
      forks: [
        { name: "Smugglers' cut", path: [[72, 42], [50, 46], [30, 36], [36, 16], [18, 10], [14, -12], [14, -20], [6, -28], [0, -40], [-8, -18], [-20, 6], [-10, 26], [-28, 42], [-48, 34], [-54, 14], [-46, -8], [-56, -28], [-40, -42]] },
        { name: "Palm walk", path: [[72, 42], [50, 46], [30, 36], [36, 16], [18, 10], [14, -12], [14, -20], [30, -26], [22, -46], [0, -40], [-8, -18], [-20, 6], [-10, 26], [-32, 24], [-54, 14], [-46, -8], [-56, -28], [-40, -42]] },
      ],
    },
    hpMul: 0.98, startGold: 320, lives: 20, ambient: 'motes', biome: 'coast', camYaw: 0.3,
    finale: { boss: 'kraken', wave: 'The Kraken Comes Ashore', hint: 'The Kraken drags the two nearest towers under for a few seconds. Spread your towers out and bring lightning.' },
    palette: {
      grassA: 0x86c452, grassB: 0x58a848, dirt: 0xb08a56, road: 0xdab782, rock: 0xc9b48e, sand: 0xfbe9bc, snow: 0xffffff, snowLine: 60,
      water: 0x14a0b8, waterGlow: 0x000000, waterOpacity: 1,
      skyTop: 0x2a8ae6, skyHorizon: 0xcdeeff, sun: 0xfff4d6, sunIntensity: 3.0, sunDir: [0.5, 0.75, 0.35],
      hemiSky: 0xd0e8ff, hemiGround: 0xc8b480, hemiIntensity: 1.0,
      fog: 0xbfe4f4, fogNear: 220, fogFar: 640,
      leafA: 0x4fa84a, leafB: 0x6cc05a, pine: 0x3f9a44, trunk: 0x8a6a42, bush: 0x5aa04a,
      flowers: [0xff5a86, 0xffd84a, 0xff8a3a, 0xffffff], cloud: 0xffffff, roof: 0xc8402f, banner: 0x1f3a6a,
      mote: 0xffffff, exposure: 0.98,
    },
  },
  {
    id: 'cave', name: 'Aghdznik',
    difficulty: 'Nightmare', seed: 6161,
    path: [[74, 52], [44, 48], [10, 56], [-28, 52], [-52, 30], [-56, -2], [-44, -26], [-14, -34], [14, -30], [30, -10], [28, 14], [10, 28], [-8, 16]],
    river: [[-18, -130], [-22, -80], [-25, -50], [-26, -31], [-32, -12], [-36, 8], [-39, 28], [-42, 42], [-46, 70], [-44, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Deep road",
      hpMul: 0.97,
      path: [[66, 44], [44, 48], [24, 38], [30, 16], [48, 4], [44, -18], [24, -28], [6, -14], [-12, -26], [-10, -48], [-30, -56], [-48, -44], [-56, -22], [-52, 0], [-34, 16], [-18, 30], [-2, 22]],
      forks: [
        { name: "Crystal vein", path: [[66, 44], [44, 48], [24, 38], [30, 16], [26, -6], [24, -28], [6, -14], [-12, -26], [-10, -48], [-30, -56], [-48, -44], [-56, -22], [-52, 0], [-34, 16], [-18, 30], [-2, 22]] },
        { name: "Miners' drift", path: [[66, 44], [44, 48], [24, 38], [30, 16], [48, 4], [44, -18], [24, -28], [6, -14], [-12, -26], [-34, -24], [-56, -22], [-52, 0], [-34, 16], [-18, 30], [-2, 22]] },
      ],
    },
    hpMul: 0.97, startGold: 330, lives: 20, ambient: 'motes', biome: 'cave', camYaw: -2.0, flySpeed: 0.7,
    finale: { boss: 'golem', wave: 'The Crystal Golem Wakes', hint: 'The Crystal Golem takes half damage until its shell breaks at half health, then it charges. Cannons crack crystal best.' },
    palette: {
      grassA: 0x66606e, grassB: 0x524c5c, dirt: 0x4a4450, road: 0xc4bca8, rock: 0x36323e, sand: 0x4a6e7c, snow: 0x8aa0c8, snowLine: 70,
      water: 0x1a8a9a, waterGlow: 0x18c0c0, waterOpacity: 0.9,
      skyTop: 0x04050a, skyHorizon: 0x0e1626, sun: 0xc4dcff, sunIntensity: 2.7, sunDir: [0.3, 0.85, 0.3],
      hemiSky: 0xa4a8cc, hemiGround: 0x4a3a52, hemiIntensity: 1.6,
      fog: 0x0c101c, fogNear: 105, fogFar: 360,
      leafA: 0x1fb8a8, leafB: 0x9a5ae8, pine: 0xffb04a, trunk: 0x9a94a4, bush: 0x2aa898,
      flowers: [0x7af0ff, 0xffd070, 0xe0a0ff], cloud: 0x1a2438, roof: 0x3a3f4c, banner: 0xf0a030,
      mote: 0x9af0e0, exposure: 1.22,
    },
  },
  {
    id: 'graveyard', name: 'Tsopk',
    difficulty: 'Legendary', seed: 6661,
    path: [[-74, 38], [-54, 40], [-40, 26], [-40, 2], [-42, -22], [-28, -40], [-10, -34], [-8, -8], [-6, 16], [8, 36], [26, 30], [28, 4], [30, -22], [42, -40], [54, -32]],
    river: [[-130, -6], [-80, -4], [-40, -7], [-8, -5], [28, -4], [50, 6], [80, 14], [130, 16]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Funeral road",
      hpMul: 1.09,
      path: [[-72, -42], [-50, -46], [-30, -34], [-36, -12], [-30, 10], [-48, 24], [-40, 44], [-18, 46], [-4, 30], [4, 12], [6, -12], [4, -20], [-8, -30], [10, -46], [32, -40], [42, -20], [50, 2], [52, 24], [36, 36]],
      forks: [
        { name: "Crypt lane", path: [[-72, -42], [-50, -46], [-30, -34], [-36, -12], [-30, 10], [-48, 24], [-28, 30], [-4, 30], [4, 12], [6, -12], [4, -20], [-8, -30], [10, -46], [32, -40], [42, -20], [50, 2], [52, 24], [36, 36]] },
        { name: "Gallows path", path: [[-72, -42], [-50, -46], [-30, -34], [-36, -12], [-30, 10], [-48, 24], [-40, 44], [-18, 46], [-4, 30], [4, 12], [6, -12], [4, -20], [20, -22], [42, -20], [50, 2], [52, 24], [36, 36]] },
      ],
    },
    hpMul: 0.89, startGold: 340, lives: 20, ambient: 'motes', biome: 'graveyard', camYaw: 0.9,
    finale: { boss: 'lich', wave: 'The Lich King Rides', hint: 'The Lich King raises husks all the way down the road and heals when they fall near him. Kill him fast; poison barely touches him.' },
    palette: {
      grassA: 0x587a6c, grassB: 0x44625a, dirt: 0x4a443c, road: 0xa39cb0, rock: 0x626878, sand: 0x38464a, snow: 0x6a8478, snowLine: 30,
      water: 0x245868, waterGlow: 0x14705a, waterOpacity: 0.9,
      skyTop: 0x0c1438, skyHorizon: 0x4a5c90, sun: 0xc0d2ff, sunIntensity: 3.2, sunDir: [0.4, 0.62, -0.5],
      hemiSky: 0x8098d8, hemiGround: 0x2c4038, hemiIntensity: 1.6,
      fog: 0x30445e, fogNear: 120, fogFar: 400,
      leafA: 0x3c5a4c, leafB: 0x4a6c58, pine: 0x34483e, trunk: 0x74685c, bush: 0x4a7058,
      flowers: [0x8affc0, 0xc0a0ff], cloud: 0x4a5a80, roof: 0x4a2f6a, banner: 0x6adfa0,
      mote: 0x7affb0, exposure: 1.25,
    },
  },
  {
    id: 'emberfall', name: 'Bardzr Hayk',
    difficulty: 'Epic', seed: 9001,
    path: [[-72, -46], [-40, -46], [-6, -44], [30, -46], [46, -32], [36, -16], [-5, -14], [-36, -16], [-50, -1], [-36, 15], [0, 14], [30, 16], [46, 29], [34, 43], [8, 44], [-18, 44]],
    river: [[-4, -130], [-7, -70], [-5, -44], [-3, -28], [-5, -14], [3, -1], [24, 1], [60, -2], [130, 1]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "High road",
      hpMul: 0.94,
      path: [[70, 40], [48, 44], [26, 34], [30, 14], [10, 12], [-10, 26], [-30, 38], [-50, 26], [-46, 4], [-26, -4], [-30, -24], [-46, -40], [-24, -50], [-2, -46], [20, -50], [42, -42], [48, -24], [30, -20]],
      forks: [
        { name: "Goat track", path: [[70, 40], [48, 44], [26, 34], [30, 14], [10, 12], [-12, 8], [-32, 12], [-46, 4], [-26, -4], [-30, -24], [-46, -40], [-24, -50], [-2, -46], [20, -50], [42, -42], [48, -24], [30, -20]] },
        { name: "Ice gully", path: [[70, 40], [48, 44], [26, 34], [30, 14], [10, 12], [-10, 26], [-30, 38], [-50, 26], [-46, 4], [-26, -4], [-30, -24], [-22, -38], [-24, -50], [-2, -46], [20, -50], [42, -42], [48, -24], [30, -20]] },
      ],
    },
    hpMul: 0.93, startGold: 350, lives: 20, ambient: 'snow', biome: 'mountain', camYaw: -0.35,
    finale: { boss: 'giant', wave: 'The Frost Giant Descends', hint: 'Towers near the Frost Giant fire slower and it freezes your strongest tower. It cannot be slowed; arcane hurts it most.' },
    palette: {
      grassA: 0xdfe8ee, grassB: 0xb9c7d2, dirt: 0x7d776f, road: 0x8d8478, rock: 0x6f7682, sand: 0xc9d2d8, snow: 0xffffff, snowLine: 7,
      water: 0x7cc4e6, waterGlow: 0x000000, waterOpacity: 0.85,
      skyTop: 0x4a86c8, skyHorizon: 0xdcebf5, sun: 0xfff4e0, sunIntensity: 2.8, sunDir: [-0.5, 0.6, 0.5],
      hemiSky: 0xdbeaff, hemiGround: 0x8a93a0, hemiIntensity: 1.05,
      fog: 0xd5e4ef, fogNear: 110, fogFar: 380,
      leafA: 0x3f6b52, leafB: 0x4d7a5c, pine: 0x2f5d48, trunk: 0x5a4636, bush: 0x7f9a8a,
      flowers: [0xffffff, 0xbfd8ff], cloud: 0xffffff, roof: 0x2f5f9a, banner: 0xb03030,
      mote: 0xffffff, exposure: 1.0,
    },
  },
  {
    id: 'canyon', name: 'Tayk',
    difficulty: 'Fabled', seed: 2718,
    path: [[-74, -30], [-40, -32], [0, -30], [36, -28], [54, -10], [40, 10], [0, 8], [-36, 10], [-54, 28], [-40, 44], [-10, 46], [20, 44]],
    river: [[-10, -130], [-13, -70], [-12, -31], [-10, -10], [-12, 9], [-14, 28], [-12, 46], [-10, 80], [-12, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Rim road",
      hpMul: 1.3,
      path: [[72, 38], [50, 44], [28, 36], [10, 22], [26, 6], [48, 10], [56, -10], [42, -28], [22, -36], [2, -44], [-22, -42], [-31, -43], [-44, -44], [-56, -26], [-42, -10], [-26, 4], [-44, 16], [-40, 36]],
      forks: [
        { name: "Dry wash", path: [[72, 38], [50, 44], [28, 36], [10, 22], [8, 0], [14, -20], [22, -36], [2, -44], [-22, -42], [-31, -43], [-44, -44], [-56, -26], [-42, -10], [-26, 4], [-44, 16], [-40, 36]] },
        { name: "Mule path", path: [[72, 38], [50, 44], [28, 36], [10, 22], [26, 6], [48, 10], [56, -10], [42, -28], [22, -36], [2, -44], [-22, -42], [-31, -43], [-30, -24], [-42, -10], [-26, 4], [-44, 16], [-40, 36]] },
      ],
    },
    hpMul: 1.05, startGold: 350, lives: 20, ambient: 'motes', biome: 'canyon', camYaw: 0.1,
    finale: { boss: 'titan', wave: 'The Canyon Wakes', hint: 'The Rockslide Titan buries towers under boulders and shrugs off bolts and shells. Arcane and lightning cut through stone.' },
    palette: {
      grassA: 0xc9703f, grassB: 0xb25a30, dirt: 0x8a5234, road: 0xe2bc92, rock: 0x8a3c22, sand: 0xd9a36a, snow: 0xe0905a, snowLine: 16,
      water: 0x3aa6b0, waterGlow: 0x000000, waterOpacity: 0.86,
      skyTop: 0x2a78d0, skyHorizon: 0xf6d2a0, sun: 0xffe2b0, sunIntensity: 3.2, sunDir: [-0.45, 0.7, 0.35],
      hemiSky: 0xcfe0ff, hemiGround: 0xa05a30, hemiIntensity: 1.0,
      fog: 0xe8b890, fogNear: 130, fogFar: 400,
      leafA: 0x6a8a4a, leafB: 0x7f9a55, pine: 0x5a8a40, trunk: 0x7a5232, bush: 0x9a8a4a,
      flowers: [0xffd070, 0xffffff], cloud: 0xffffff, roof: 0x2f6f8a, banner: 0xf0c040,
      mote: 0xffd8a0, exposure: 1.0,
    },
  },
  {
    id: 'forest', name: 'Gugark',
    difficulty: 'Immortal', seed: 8080,
    path: [[-74, -44], [-50, -47], [-26, -40], [-24, -19], [-46, -11], [-61, 6], [-50, 26], [-26, 29], [2, 27], [27, 28], [50, 30], [60, 12], [44, -4], [26, -14], [28, -35], [49, -42]],
    river: [[4, -130], [0, -80], [2, -44], [-1, -18], [1, 6], [1, 27], [-1, 50], [4, 84], [0, 130]],
    // Crossroads: a road of its own, longer than the classic one, with two forks.
    cross: {
      roadName: "Hunters' road",
      hpMul: 1.1,
      path: [[74, 44], [52, 46], [30, 40], [26, 18], [44, 6], [57, -12], [50, -32], [34, -41], [21, -39], [0, -38], [-22, -38], [-44, -42], [-60, -26], [-46, -8], [-25, 2], [-24, 24], [-40, 35], [-56, 43]],
      forks: [
        { name: 'Charcoal track', path: [[74, 44], [52, 46], [66, 26], [68, 4], [57, -12], [50, -32], [34, -41], [21, -39], [0, -38], [-22, -38], [-44, -42], [-60, -26], [-46, -8], [-25, 2], [-24, 24], [-40, 35], [-56, 43]] },
        { name: 'Fallen oak path', path: [[74, 44], [52, 46], [30, 40], [26, 18], [44, 6], [57, -12], [50, -32], [34, -41], [21, -39], [0, -38], [-22, -38], [-44, -42], [-60, -26], [-46, -8], [-49, 14], [-40, 35], [-56, 43]] },
      ],
    },
    hpMul: 0.91, startGold: 350, lives: 20, ambient: 'leaves', skyWatch: [0.38, 0.47, 0.57, 0.67, 0.78], biome: 'forest', camYaw: 0.15,
    finale: { boss: 'dev', wave: 'The Three-Headed Dev', hint: 'Each of the Dev\'s three heads halves two kinds of damage while it stands. Build a mix of towers, so something always bites.' },
    palette: {
      grassA: 0x9c8a3c, grassB: 0xa8662c, dirt: 0x6a4a30, road: 0xccab7c, rock: 0xa39788, sand: 0x8a7a5c, snow: 0xb87a34, snowLine: 30,
      water: 0x2f7f8c, waterGlow: 0x000000, waterOpacity: 0.88,
      skyTop: 0x5a86b8, skyHorizon: 0xf4dcb4, sun: 0xffdca0, sunIntensity: 3.1, sunDir: [0.55, 0.6, 0.4],
      hemiSky: 0xd8dcf0, hemiGround: 0x8a6040, hemiIntensity: 1.25,
      fog: 0xe0c8a4, fogNear: 95, fogFar: 340,
      leafA: 0xd2521e, leafB: 0xe88a24, pine: 0xf0b02c, trunk: 0x4e3a2c, bush: 0xb04a22,
      flowers: [0xffd060, 0xe86a3a, 0xfff0d0], cloud: 0xfff4e4, roof: 0x7a4426, banner: 0x9c2a1c,
      mote: 0xe07a24, exposure: 1.0,
    },
  },
  {
    id: 'ark', name: 'Ayrarat',
    difficulty: 'Mythic', seed: 7070,
    // along the wrecked Ark's south side, round its stern, in at the stern door and out through the breach (see ARK in LevelMap)
    path: [[-70, 6], [-65, 28], [-46, 42], [-20, 43], [8, 41], [34, 44], [55, 32], [57, 10], [42, 0], [28, 0], [8, 0], [-4, -3], [-13, -14], [-15, -30], [-3, -43], [14, -44], [28, -35]],
    river: [[-36, -130], [-46, -75], [-49, -35], [-45, -5], [-44, 20], [-43, 42], [-47, 70], [-40, 130]],
    // Crossroads: the choice is through the Ark or round its bow; the two roads meet again before the citadel
    cross: {
      roadName: 'Through the Ark',
      hpMul: 1.23, camYaw: 3.14,
      path: [[74, -38], [60, -44], [44, -44], [28, -40], [10, -46], [-8, -45], [-17, -32], [-14, -15], [-4, -3], [8, 0], [28, 0], [44, 0], [60, 6], [67, 24], [58, 42], [43, 47], [28, 42], [22, 28], [8, 27], [2, 38], [2, 48]],
      river: [[50, -130], [46, -75], [44, -44], [45, -20], [44, 0], [41, 22], [43, 47], [40, 75], [46, 130]],
      forks: [
        { name: 'Round the bow', path: [[74, -38], [60, -44], [44, -44], [28, -40], [10, -46], [-8, -45], [-30, -44], [-50, -30], [-56, -6], [-48, 18], [-30, 30], [-10, 27], [2, 38], [2, 48]] },
      ],
    },
    hpMul: 0.97, startGold: 350, lives: 20, ambient: 'motes', biome: 'ark', camYaw: 0, flySpeed: 0.8, skyWatch: [0.12, 0.37, 0.47, 0.6, 0.78],
    finale: { boss: 'behemoth', wave: 'The Behemoth Comes Down', hint: 'The Behemoth throws up waves of flood water. A soaked tower fires at half speed, except Lightning towers, which do not mind the wet.' },
    palette: {
      grassA: 0x739c50, grassB: 0x557f45, dirt: 0x8a6a46, road: 0xcdb48a, rock: 0x8f8a7c, sand: 0x9c8d62, snow: 0xf4f6f2, snowLine: 30,
      water: 0x3f9fa8, waterGlow: 0x000000, waterOpacity: 0.86,
      skyTop: 0x3f8fd8, skyHorizon: 0xe2eef0, sun: 0xffedc0, sunIntensity: 2.9, sunDir: [0.72, 0.7, 0.04],
      hemiSky: 0xcfe4f4, hemiGround: 0x8f9a62, hemiIntensity: 1.05,
      fog: 0xcfe2e6, fogNear: 170, fogFar: 520,
      leafA: 0x93a878, leafB: 0xabbd8c, pine: 0x3f7a48, trunk: 0x6e5238, bush: 0x6fa048,
      flowers: [0xffffff, 0xffd75a, 0x8fb4ff], cloud: 0xffffff, roof: 0x7d4a2a, banner: 0x2a7f8c,
      mote: 0xfff2c0, exposure: 0.98,
    },
  },
];

export const TOTAL_WAVES = 20;

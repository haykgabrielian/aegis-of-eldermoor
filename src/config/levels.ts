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
  subtitle: string;
  desc: string;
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
  ambient: 'motes' | 'snow' | 'embers';
  biome: 'desert' | 'jungle' | 'mountain' | 'canyon' | 'graveyard' | 'sky' | 'volcano' | 'void';
  /** Flyer speed multiplier, for realms where the straight flight line is unusually short. */
  flySpeed?: number;
  /** The realm's own guardian, who leads the final wave in place of the Warlord. */
  finale?: { boss: EnemyId; wave: string; hint: string };
  /** Default camera yaw for the level. */
  camYaw: number;
}

export const LEVELS: LevelDef[] = [
  {
    id: 'greenvale', name: 'Sunreach', subtitle: 'The Amber Dunes',
    desc: 'Golden dunes around a turquoise oasis. A long, winding caravan road gives your towers plenty of time.',
    difficulty: 'Normal', seed: 1337,
    path: [[-70, -42], [-48, -44], [-26, -32], [-27, -10], [-44, 6], [-40, 28], [-17, 35], [1, 21], [0, -2], [9, -24], [30, -30], [45, -15], [39, 8], [41, 30]],
    river: [[24, -130], [19, -70], [21, -42], [20, -27], [23, -8], [18, 8], [21, 24], [15, 44], [19, 70], [26, 130]],
    hpMul: 0.87, startGold: 280, lives: 20, ambient: 'motes', biome: 'desert', camYaw: 0.55,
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
    id: 'frostmere', name: 'Verdant Coil', subtitle: 'The Emerald Jungle',
    desc: 'A jungle road that fords the river, then circles the whole citadel before turning in. Towers inside the ring can strike the road twice.',
    difficulty: 'Seasoned', seed: 4242,
    path: [[-78, -40], [-58, -41], [-34, -42], [-6, -45], [24, -42], [46, -28], [54, -2], [46, 24], [24, 40], [-2, 43], [-24, 31], [-31, 10], [-27, -8], [-10, -3]],
    river: [[-52, -130], [-48, -80], [-47, -41], [-50, -10], [-46, 20], [-52, 50], [-48, 90], [-50, 130]],
    hpMul: 0.8, startGold: 290, lives: 20, ambient: 'motes', biome: 'jungle', flySpeed: 0.62, camYaw: 0.2,
    finale: { boss: 'treant', wave: 'The Elder Treant Wakes', hint: 'The Elder Treant binds nearby towers in vines and regrows its bark. Poison stops the regrowth.' },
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
    id: 'emberfall', name: 'Stormcrown Pass', subtitle: 'The High Mountains',
    desc: 'Snowbound switchbacks climbing between crags, over two icy fords. Long straights reward reach.',
    difficulty: 'Hard', seed: 9001,
    path: [[-72, -46], [-40, -46], [-6, -44], [30, -46], [46, -32], [36, -16], [-5, -14], [-36, -16], [-50, -1], [-36, 15], [0, 14], [30, 16], [46, 29], [34, 43], [8, 44], [-18, 44]],
    river: [[-4, -130], [-7, -70], [-5, -44], [-3, -28], [-5, -14], [3, -1], [24, 1], [60, -2], [130, 1]],
    hpMul: 0.91, startGold: 300, lives: 20, ambient: 'snow', biome: 'mountain', camYaw: -0.35,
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
    id: 'canyon', name: 'Redwall Gorge', subtitle: 'The Canyon',
    desc: 'Two long straights along the floor of a red-rock gorge, joined by a single hairpin. A gauntlet that rewards range and splash.',
    difficulty: 'Veteran', seed: 2718,
    path: [[-74, -30], [-40, -32], [0, -30], [36, -28], [54, -10], [40, 10], [0, 8], [-36, 10], [-54, 28], [-40, 44], [-10, 46], [20, 44]],
    river: [[-10, -130], [-13, -70], [-12, -31], [-10, -10], [-12, 9], [-14, 28], [-12, 46], [-10, 80], [-12, 130]],
    hpMul: 0.85, startGold: 310, lives: 20, ambient: 'motes', biome: 'canyon', camYaw: 0.1,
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
    id: 'graveyard', name: 'Hollowmere', subtitle: 'The Haunted Graveyard',
    desc: 'A moonlit road that doubles back through the tombs in three tight hairpins, each crossing the black river.',
    difficulty: 'Brutal', seed: 6661,
    path: [[-74, 38], [-54, 40], [-40, 26], [-40, 2], [-42, -22], [-28, -40], [-10, -34], [-8, -8], [-6, 16], [8, 36], [26, 30], [28, 4], [30, -22], [42, -40], [54, -32]],
    river: [[-130, -6], [-80, -4], [-40, -7], [-8, -5], [28, -4], [50, 6], [80, 14], [130, 16]],
    hpMul: 1, startGold: 320, lives: 20, ambient: 'motes', biome: 'graveyard', camYaw: 0.9,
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
    id: 'sky', name: 'Aetherholm', subtitle: 'The Floating Isles',
    desc: 'A ribbon of islands above a sea of cloud, stitched together by three bridges. There is no ground to spare.',
    difficulty: 'Nightmare', seed: 3141,
    path: [[-74, -40], [-50, -42], [-28, -34], [-6, -38], [18, -42], [40, -34], [46, -14], [30, 0], [8, -4], [-14, -8], [-38, -2], [-46, 18], [-30, 34], [-6, 36], [16, 32], [38, 38]],
    river: [[2, -130], [0, -70], [3, -40], [-2, -20], [-1, -6], [3, 14], [1, 34], [-2, 60], [0, 130]],
    hpMul: 0.98, startGold: 330, lives: 20, ambient: 'motes', biome: 'sky', camYaw: -0.5,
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
    id: 'volcano', name: 'Ember Wastes', subtitle: 'The Volcanic Wastes',
    desc: 'Black rock split by rivers of lava, crossed three times. The shortest road and the strongest horde.',
    difficulty: 'Legendary', seed: 9002,
    path: [[70, -52], [44, -53], [14, -47], [-14, -46], [-36, -47], [-50, -32], [-46, -8], [-28, 4], [-12, 1], [8, -8], [26, -14], [41, -3], [41, 16], [24, 28], [10, 29], [-10, 31], [-30, 36]],
    river: [[-12, -130], [-15, -75], [-14, -46], [-11, -24], [-12, 1], [-2, 14], [9, 29], [13, 50], [11, 80], [14, 130]],
    hpMul: 0.95, startGold: 340, lives: 20, ambient: 'embers', biome: 'volcano', camYaw: 2.4,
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
    id: 'void', name: 'Starfall Reach', subtitle: 'The Astral Void',
    desc: 'Shards of a broken world adrift among the stars, bound by three bridges over a sea of nebula. The last battle is fought beyond the sky.',
    difficulty: 'Mythic', seed: 4242,
    path: [[-76, 0], [-56, -4], [-44, -26], [-22, -40], [4, -36], [14, -14], [0, 6], [-22, 12], [-34, 32], [-14, 46], [14, 44], [36, 30], [44, 6], [40, -18], [54, -36]],
    river: [[-8, -130], [-6, -70], [-9, -38], [-7, -10], [-9, 9], [-6, 30], [-8, 45], [-10, 80], [-8, 130]],
    hpMul: 0.82, startGold: 350, lives: 20, ambient: 'motes', biome: 'void', camYaw: 0.4,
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
];

export const TOTAL_WAVES = 20;

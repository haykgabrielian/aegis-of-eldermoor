/**
 * What the realm map and About pages say about each realm, keyed by level id: the realm itself, and its Crossroads.
 * Kept out of levels.ts because only those on-demand pages read it, and it would weigh down the first download.
 */
export const REALM_TEXT: Record<string, { subtitle: string; desc: string; cross: string }> = {
  greenvale: {
    subtitle: 'The Amber Dunes',
    desc: 'Golden dunes around a turquoise oasis. A long, winding caravan road gives your towers plenty of time.',
    cross: 'A new, longer road across the dunes. It forks twice and each enemy group picks its way, so watch the wave panel to see which roads will be busy.',
  },
  orchard: {
    subtitle: 'The Blossom Orchards',
    desc: 'Fruit trees in full flower, vineyards and windmills along a slow green river. The road crosses it three times and wraps around one hill, where a tower can watch three stretches at once.',
    cross: 'A new, longer road from the eastern orchards to a palace in the north-west. It forks twice, and each enemy group picks its way.',
  },
  frostmere: {
    subtitle: 'The Emerald Jungle',
    desc: 'A jungle road that fords the river, then circles the whole citadel before turning in. Towers inside the ring can strike the road twice.',
    cross: "A new, longer road from the eastern jungle to a temple in the south-west. It forks twice, and each enemy group picks its way.",
  },
  sky: {
    subtitle: 'The Floating Isles',
    desc: 'A ribbon of islands above a sea of cloud, stitched together by three bridges. There is no ground to spare.',
    cross: "A new, longer chain of isles from the north-east down to a palace in the south-west. It forks twice, and each enemy group picks its way.",
  },
  salt: {
    subtitle: 'The Great Salt Lake',
    desc: 'A narrow causeway of white salt winds across a turquoise lake of flamingos and cracked salt. There is little dry ground to build on, and nowhere to hide.',
    cross: 'A new, longer causeway from the eastern shore to a fort in the south-west. It forks twice, and each enemy group picks its way.',
  },
  coast: {
    subtitle: 'The Isles of Lake Van',
    desc: 'Palm islands in a warm lagoon, with white beaches, fishing huts on stilts and a tall ship at anchor. Three bridges join them. Dry land is scarce, so every build spot counts.',
    cross: "A new, longer road across more islands, over the channel three times, to a fort in the south-west. It forks twice, and each enemy group picks its way.",
  },
  ark: {
    subtitle: "The Ark's Landing",
    desc: 'A giant wooden ship lies wrecked on the green slopes of Ararat, with flood water still standing in the hollows. The road runs the length of its hull, turns at the stern and comes back through the inside. The last battle is fought here.',
    cross: 'A longer road from the east. At the breach it splits: through the Ark or round its bow. Both roads meet again before the citadel, and each enemy group picks its way.',
  },
  storm: {
    subtitle: 'The Storm Peaks',
    desc: 'Black slate, driving rain and waterfalls. One road winds up around a single peak to a citadel on the summit, so a tower on the slope can watch the bend above it and the bend below.',
    cross: 'A longer climb from an eastern portal. The road splits once on the lower slope, and each enemy group picks its way.',
  },
  volcano: {
    subtitle: 'The Volcanic Wastes',
    desc: 'Black rock split by rivers of lava, crossed three times. The road is short, so every tower has to count.',
    cross: "A new, longer road from the north-west, over the lava, to a fortress in the east. It forks twice, and each enemy group picks its way.",
  },
  cave: {
    subtitle: 'The Crystal Caverns',
    desc: 'A cavern under the mountains, lit by crystals and giant mushrooms. The road coils inward around the hold, so one tower can watch several turns.',
    cross: "A new, longer road that crosses the glowing stream twice before it reaches the hold. It forks twice, and each enemy group picks its way.",
  },
  graveyard: {
    subtitle: 'The Haunted Graveyard',
    desc: 'A moonlit road that doubles back through the tombs in three tight hairpins, each crossing the black river.',
    cross: "A new, longer road that crosses the dark river three times on its way to a hold in the north-east. It forks twice, and each enemy group picks its way.",
  },
  emberfall: {
    subtitle: 'The High Mountains',
    desc: 'Snowbound switchbacks climbing between crags, over two icy fords. Long straights reward reach.',
    cross: "A new, longer road down from the north-east peaks to a keep between the rivers. It forks twice, and each enemy group picks its way.",
  },
  canyon: {
    subtitle: 'The Canyon',
    desc: 'Two long straights along the floor of a red-rock gorge, joined by a single hairpin. A gauntlet that rewards range and splash.',
    cross: "A new, longer road from the eastern rim, across the river, to a fort in the north-west. It forks twice, and each enemy group picks its way.",
  },
  forest: {
    subtitle: 'The Autumn Forest',
    desc: 'The road winds down through burning autumn woods to one high bridge over a deep gorge, then climbs the far side. Each bank must hold on its own.',
    cross: 'A new, longer road from the southern woods, over the gorge further north, to a fort in the south-west. It forks twice, and each enemy group picks its way.',
  },
  void: {
    subtitle: 'The Astral Void',
    desc: 'Shards of a broken world adrift among the stars, bound by three bridges over a sea of nebula.',
    cross: "A new, longer path of shards from the east to a citadel in the west. It forks twice, and each enemy group picks its way.",
  },
};

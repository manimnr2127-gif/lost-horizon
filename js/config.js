// LOST HORIZON: THE ISLAND OF SECRETS
// Core world constants, landmark anchors, story documents, missions, puzzles, and 4-tier graphics presets.

export const WORLD = {
  SIZE: 260,
  HALF: 130,
  TERRAIN_SEGMENTS: 144,
  SEA_LEVEL: 0,
  OCEAN_RADIUS: 680,
  GRAVITY: 24,
  PLAYER_HEIGHT: 1.72,
  PLAYER_RADIUS: 0.45,
  WALK_SPEED: 6.4,
  SPRINT_SPEED: 10.6,
  JUMP_FORCE: 8.6,
};

// Landmark anchors used consistently across terrain carving, environment placement,
// compass markers, minimap, spatial 3D audio emitters, and mission objectives.
export const LANDMARKS = {
  spawn:       { x: 0,    z: 62,  name: 'Arrival Pier' },
  pier:        { x: 0,    z: 58,  y: 2.0,  radius: 8,  name: 'Wooden Pier' },
  camp:        { x: 5,    z: 46,  y: 2.3,  radius: 13, name: 'Survivor Camp' },
  crossroads:  { x: 0,    z: 16,  y: 4.5,  radius: 11, name: 'Forest Crossroads' },
  watchtower:  { x: 44,   z: 8,   y: 8.0,  radius: 12, name: 'Ruined Watchtower' },
  lagoon:      { x: -36,  z: -6,  y: 0.35, radius: 10, name: 'Waterfall Lagoon' },
  waterfall:   { x: -38,  z: -20, y: 18.5, radius: 8,  name: 'Silver Cascade' },
  cave:        { x: -24,  z: -14, y: 2.2,  radius: 7,  name: 'Hidden Crystal Cave' },
  monolith:    { x: 28,   z: -24, y: 9.2,  radius: 12, name: 'Monolith Circle' },
  facility:    { x: 0,    z: -28, y: 7.2,  radius: 16, name: 'Station Helios-04' },
  swBeach:     { x: -42,  z: 36,  y: 1.6,  radius: 10, name: 'Amber Cove' },
  seCove:      { x: 44,   z: 36,  y: 1.8,  radius: 10, name: 'Eastern Shoals' },
};

// 4-tier graphics presets + fine-grained user overrides
export const QUALITY_PRESETS = {
  low: {
    label: 'Low',
    pixelRatioCap: 1.0,
    resScale: 0.78,
    shadowQuality: 'off',
    shadowMapSize: 512,
    shadows: false,
    viewDistance: 360,
    textureAnisotropy: 2,
    effectsLevel: 'low',
    rainCount: 280,
    fireflyCount: 26,
    treeCount: 115,
    grassCount: 240,
    fernCount: 90,
    fogMultiplier: 1.18,
    godRays: false,
    oceanSegs: 48,
  },
  medium: {
    label: 'Medium',
    pixelRatioCap: 1.5,
    resScale: 1.0,
    shadowQuality: 'medium',
    shadowMapSize: 1024,
    shadows: true,
    viewDistance: 520,
    textureAnisotropy: 4,
    effectsLevel: 'medium',
    rainCount: 620,
    fireflyCount: 52,
    treeCount: 155,
    grassCount: 440,
    fernCount: 145,
    fogMultiplier: 1.06,
    godRays: true,
    oceanSegs: 64,
  },
  high: {
    label: 'High',
    pixelRatioCap: 2.0,
    resScale: 1.0,
    shadowQuality: 'high',
    shadowMapSize: 2048,
    shadows: true,
    viewDistance: 680,
    textureAnisotropy: 8,
    effectsLevel: 'high',
    rainCount: 1000,
    fireflyCount: 78,
    treeCount: 195,
    grassCount: 680,
    fernCount: 210,
    fogMultiplier: 0.96,
    godRays: true,
    oceanSegs: 88,
  },
  ultra: {
    label: 'Ultra',
    pixelRatioCap: 2.0,
    resScale: 1.25,
    shadowQuality: 'ultra',
    shadowMapSize: 4096,
    shadows: true,
    viewDistance: 780,
    textureAnisotropy: 16,
    effectsLevel: 'ultra',
    rainCount: 1450,
    fireflyCount: 110,
    treeCount: 225,
    grassCount: 820,
    fernCount: 260,
    fogMultiplier: 0.88,
    godRays: true,
    oceanSegs: 108,
  },
};
// Back-compat alias for older save files using 'balanced'
QUALITY_PRESETS.balanced = QUALITY_PRESETS.medium;

export const SHADOW_QUALITY_MAP = {
  off:    { enabled: false, size: 512 },
  low:    { enabled: true,  size: 512 },
  medium: { enabled: true,  size: 1024 },
  high:   { enabled: true,  size: 2048 },
  ultra:  { enabled: true,  size: 4096 },
};

// Symbols used in the Ancient Cipher Lock puzzle
export const CIPHER_SYMBOLS = [
  { id: 'sun',    label: 'SUN',    glyph: '☉', desc: 'Dawn over the eastern ridge' },
  { id: 'wave',   label: 'WAVE',   glyph: '≈', desc: 'Tide beneath the falling water' },
  { id: 'star',   label: 'STAR',   glyph: '✦', desc: 'Beacon aligned in the circle' },
  { id: 'moon',   label: 'MOON',   glyph: '☽', desc: 'Shadow of the sleeping peak' },
  { id: 'leaf',   label: 'LEAF',   glyph: '❦', desc: 'Breath of the ancient canopy' },
  { id: 'anchor', label: 'ANCHOR', glyph: '⚓', desc: 'Weight of the lost vessel' },
];

export const CIPHER_SOLUTION = ['sun', 'wave', 'star'];

// Lore documents scattered across the island
export const DOCUMENTS = {
  journal: {
    id: 'journal',
    title: "Dr. Vance's Torn Journal",
    location: 'Survivor Camp',
    date: 'Day 14 — Oct 19',
    tag: 'MISSION CLUE',
    excerpt: 'Start here: the power grid failed during the storm.',
    body: [
      'If anyone reaches the south pier after me, listen carefully. Station Helios-04 did not go dark by accident. During the solar squall, the Resonance Core overloaded the main breaker and blew both portable fuel cells off the grid.',
      'To protect the island, I pulled the two fuel cells and hid them away: Alpha at the old Watchtower on the eastern cliff, and Beta inside the Crystal Cave beside the western waterfall.',
      'Restore power at the Junction Box outside Station Helios-04. Only then will the cipher terminal wake up. Three symbols open the vault—I split them across the tower, the cavern, and the stone circle above.',
    ],
  },
  watchtowerLog: {
    id: 'watchtowerLog',
    title: 'Watchtower Radio Log',
    location: 'Ruined Watchtower',
    date: 'Day 16 — Oct 21',
    tag: 'CIPHER I',
    cipherHint: 'First Symbol: ☉ SUN',
    excerpt: 'Intercepted burst transmission from the eastern headland.',
    body: [
      '06:12 — Static cleared long enough to catch a repeating pulse from the station roof. The anomaly intensifies every dawn.',
      'I left Alpha Fuel Cell bolted to the generator plinth below. The beam from the stone circle struck the tower parapet right at sunrise.',
      'FIRST LOCK RUNE:  ☉ SUN  — remember the order begins with the morning light on the cliffs.',
    ],
  },
  caveNote: {
    id: 'caveNote',
    title: 'Cave Expedition Note',
    location: 'Hidden Crystal Cave',
    date: 'Day 17 — Oct 22',
    tag: 'CIPHER II',
    cipherHint: 'Second Symbol: ≈ WAVE',
    excerpt: 'Waterproof field sheet pinned beside the turquoise crystals.',
    body: [
      'These crystals hum in harmony with the Resonance Core—no wonder the waterfall pool never freezes and glows after dusk.',
      'I stashed Beta Fuel Cell here so the storm surge could not short it out. Check behind the mist if you lose the trail; the lantern posts point east toward the stone arch.',
      'SECOND LOCK RUNE:  ≈ WAVE  — water carries the island’s memory straight into the chamber.',
    ],
  },
  monolithNote: {
    id: 'monolithNote',
    title: 'Cipher Fragment',
    location: 'Monolith Circle',
    date: 'Undated Carving',
    tag: 'CIPHER III',
    cipherHint: 'Third Symbol: ✦ STAR',
    excerpt: 'Rubbing taken from the central standing stone altar.',
    body: [
      'The builders who raised these stones centuries before Project Horizon understood the pulse beneath the mountain. They aligned the plaza not to the compass, but to the zenith star above the cove.',
      'Our facility was never meant to generate energy—it was built to listen, and to answer.',
      'THIRD LOCK RUNE:  ✦ STAR  — align Dawn, Tide, and Zenith at the facility terminal to unseal the door.',
    ],
  },
  finalReport: {
    id: 'finalReport',
    title: 'Project Horizon Final Report',
    location: 'Station Helios-04 Interior',
    date: 'Day 19 — Oct 24',
    tag: 'CLASSIFIED',
    excerpt: 'Declassified log found beside the Resonance Core console.',
    body: [
      'Conclusion: The island is not deserted—it is dormant. Every harmonic spike matches a distress beacon aimed toward the horizon, waiting for a traveler curious enough to piece the cipher back together.',
      'If the vault is open, the core is safe to ignite. Activate the Resonance Beacon to clear the storm shroud, log our coordinates with the outside world, and let the island wake under clear skies.',
      'Thank you for finding us. — Dr. Elena Vance',
    ],
  },
};

// Collectible inventory items
export const ITEMS = {
  cellAlpha: {
    id: 'cellAlpha',
    name: 'Power Cell Alpha',
    icon: '🔋',
    rarity: 'Key Item',
    desc: 'High-density fuel cell recovered from the Ruined Watchtower.',
  },
  cellBeta: {
    id: 'cellBeta',
    name: 'Power Cell Beta',
    icon: '⚡',
    rarity: 'Key Item',
    desc: 'Crystal-stabilized fuel cell recovered from the Hidden Waterfall Cave.',
  },
  prism: {
    id: 'prism',
    name: 'Horizon Prism',
    icon: '◇',
    rarity: 'Relic',
    desc: 'A warm triangular crystal from the Monolith Circle. It gently hums near the beacon.',
  },
  compass: {
    id: 'compass',
    name: 'Brass Pocket Compass',
    icon: '🧭',
    rarity: 'Relic',
    desc: 'An antique mariner compass washed ashore at Amber Cove, etched with "E.V.".',
  },
};

// High-level story mission stages shown in the HUD tracker
export const MISSIONS = [
  {
    id: 'arrive',
    number: '01',
    title: 'Stranded on Helios',
    desc: 'Search the survivor camp near the arrival pier for Dr. Vance’s journal.',
  },
  {
    id: 'power',
    number: '02',
    title: 'Power the Station',
    desc: 'Recover Power Cell Alpha (Watchtower) and Beta (Waterfall Cave), then restore power at Station Helios-04.',
  },
  {
    id: 'cipher',
    number: '03',
    title: 'Unseal the Vault',
    desc: 'Discover the 3 cipher clues and unlock the security terminal outside Station Helios-04.',
  },
  {
    id: 'beacon',
    number: '04',
    title: 'The Island’s Secret',
    desc: 'Enter the unlocked research chamber and activate the Resonance Beacon.',
  },
  {
    id: 'done',
    number: '★',
    title: 'Beacon Awakened',
    desc: 'Mystery solved! Continue exploring the island freely or hunt remaining relics.',
  },
];

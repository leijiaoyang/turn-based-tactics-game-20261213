// Bannerfall Tactics — static game data: board geometry, terrain, unit
// classes and the three campaign missions. Everything the rules and the
// renderer need to agree on lives here so no other file hard-codes a stat.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 16;
export const BOARD_Y = 104;
export const PANEL_X = 800;
export const PANEL_W = 464;

// Terrain table. `cost` is movement points to enter (Infinity = impassable),
// `def` subtracts from incoming damage, `evade` subtracts from hit chance,
// `blocksSight` stops ranged attacks and spells passing through the tile.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, evade: 0, blocksSight: false,
         note: 'Open ground. No cover.' },
  'R': { name: 'Old Road', cost: 1, def: 0, evade: 0, blocksSight: false,
         note: 'Firm footing, no cover.' },
  'F': { name: 'Pine Forest', cost: 2, def: 2, evade: 20, blocksSight: false,
         note: '+2 defence, attackers −20% to hit. Slow to cross.' },
  'H': { name: 'High Ground', cost: 2, def: 1, evade: 10, blocksSight: false,
         note: '+1 defence; ranged units here gain +1 range and +10% to hit.' },
  '~': { name: 'River', cost: Infinity, def: 0, evade: 0, blocksSight: false,
         note: 'Impassable. Cross at the bridge.' },
  '=': { name: 'Stone Bridge', cost: 1, def: 0, evade: 0, blocksSight: false,
         note: 'The only way across the river.' },
  '#': { name: 'Ruined Wall', cost: Infinity, def: 0, evade: 0, blocksSight: true,
         note: 'Impassable and blocks line of sight.' },
  'S': { name: 'Banner Shrine', cost: 1, def: 2, evade: 10, blocksSight: false,
         note: '+2 defence. The objective tile.' },
};

export function terrainOf(ch) {
  return TERRAIN[ch] || TERRAIN['.'];
}

// Unit classes. `range` is [min, max] in Manhattan tiles. `splash` marks an
// area spell that also wounds every unit beside the target tile; `heal`
// marks a support action aimed at allies instead of enemies.
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: 'K', hp: 32, move: 4, range: [1, 1], dmg: 10,
    armour: 3, hit: 90, crit: 8, splash: 0, heal: 0,
    weapon: 'Oathblade', blurb: 'Armoured anchor. Holds a bridge alone.',
    body: '#2e7f86', trim: '#e8c766', skin: '#e8b98a',
  },
  archer: {
    label: 'Archer', glyph: 'A', hp: 21, move: 4, range: [2, 3], dmg: 8,
    armour: 1, hit: 88, crit: 15, splash: 0, heal: 0,
    weapon: 'Yew Longbow', blurb: 'Deadly at range, helpless up close.',
    body: '#4d8f4a', trim: '#f2e3b3', skin: '#d99e6a',
  },
  mage: {
    label: 'Storm Mage', glyph: 'M', hp: 19, move: 3, range: [1, 2], dmg: 7,
    armour: 0, hit: 85, crit: 10, splash: 4, heal: 0,
    weapon: 'Ember Squall', blurb: 'Area spell: splashes neighbours for 4.',
    body: '#6b4fa1', trim: '#ffb347', skin: '#e8b98a',
  },
  cleric: {
    label: 'Cleric', glyph: 'C', hp: 22, move: 4, range: [1, 2], dmg: 5,
    armour: 1, hit: 85, crit: 5, splash: 0, heal: 10,
    weapon: 'Dawn Mace', blurb: 'Heals an ally for 10 instead of attacking.',
    body: '#e8e2d0', trim: '#c94f4f', skin: '#c98a5a',
  },
  scout: {
    label: 'Scout', glyph: 'S', hp: 24, move: 6, range: [1, 1], dmg: 7,
    armour: 1, hit: 92, crit: 25, splash: 0, heal: 0,
    weapon: 'Twin Knives', blurb: 'Fastest feet in the Vale. Crits often.',
    body: '#b5772e', trim: '#3a2c1c', skin: '#a06a42',
  },
  brute: {
    label: 'Brute', glyph: 'B', hp: 34, move: 3, range: [1, 1], dmg: 11,
    armour: 2, hit: 82, crit: 8, splash: 0, heal: 0,
    weapon: 'Maul', blurb: 'Slow, huge, hits like a falling gate.',
    body: '#8a3b34', trim: '#2c2320', skin: '#b98a68',
  },
  raider: {
    label: 'Raider', glyph: 'R', hp: 24, move: 5, range: [1, 1], dmg: 8,
    armour: 1, hit: 88, crit: 12, splash: 0, heal: 0,
    weapon: 'Hooked Axe', blurb: 'Quick and cruel; hunts the wounded.',
    body: '#a34a2e', trim: '#e0d6c2', skin: '#c98a5a',
  },
  crossbow: {
    label: 'Crossbowman', glyph: 'X', hp: 20, move: 4, range: [2, 3], dmg: 8,
    armour: 1, hit: 86, crit: 10, splash: 0, heal: 0,
    weapon: 'Windlass Bow', blurb: 'Picks at your back line from cover.',
    body: '#6e4a3a', trim: '#d8c9a3', skin: '#d99e6a',
  },
  hexer: {
    label: 'Hexer', glyph: 'H', hp: 19, move: 3, range: [1, 2], dmg: 7,
    armour: 0, hit: 84, crit: 10, splash: 4, heal: 0,
    weapon: 'Ashen Hex', blurb: 'Splashes clustered squads. Spread out.',
    body: '#4a3a5e', trim: '#9fe870', skin: '#b8c4a8',
  },
  warlord: {
    label: 'Warlord', glyph: 'W', hp: 44, move: 4, range: [1, 1], dmg: 13,
    armour: 3, hit: 90, crit: 15, splash: 0, heal: 0,
    weapon: 'Bannerbreaker', blurb: 'Vesskar the Ashen. End him, end the war.',
    body: '#5e2430', trim: '#e8c766', skin: '#b98a68',
  },
};

export const PLAYER_SQUAD = [
  { cls: 'knight', name: 'Bram' },
  { cls: 'archer', name: 'Sella' },
  { cls: 'mage', name: 'Odric' },
  { cls: 'cleric', name: 'Mira' },
  { cls: 'scout', name: 'Fen' },
];

// The campaign. `map` rows are terrain characters, COLS wide and ROWS tall.
// `objective.kind` is 'rout' (defeat every enemy), 'defend' (hold the shrine
// for `turns` turns, or rout) or 'seize' (end a unit's action on the shrine,
// or rout). `reinforcements` arrive at the start of the named enemy turn.
export const MISSIONS = [
  {
    id: 'riverford',
    title: 'Mission 1 — The Riverford',
    place: 'Riverford Crossing',
    brief: 'Ashen raiders hold the far bank. Cross the bridge, use the ' +
      'pines for cover, and rout every enemy on the map.',
    objective: { kind: 'rout', text: 'Rout all enemies' },
    par: 7,
    map: [
      '....F..H....',
      '..F..~~.##F.',
      '.....~~.....',
      '.H.F.~~..F..',
      'RRRRR==RRRRR',
      '..F..~~.....',
      '....H~~.F.#.',
      '.F...~~.....',
      '....F..H..F.',
    ],
    playerStart: [[2, 4], [1, 3], [1, 5], [2, 6], [3, 4]],
    enemies: [
      { cls: 'raider', name: 'Raider', at: [8, 4] },
      { cls: 'brute', name: 'Brute', at: [9, 3] },
      { cls: 'crossbow', name: 'Crossbowman', at: [10, 2] },
      { cls: 'raider', name: 'Raider', at: [9, 6] },
      { cls: 'hexer', name: 'Hexer', at: [10, 5] },
    ],
    reinforcements: [],
  },
  {
    id: 'shrine',
    title: 'Mission 2 — Hold the Shrine',
    place: 'Banner Shrine of the Vale',
    brief: 'The shrine must not fall. Hold it for 6 turns — an enemy ' +
      'ending its turn on the shrine loses the mission. Reinforcements ' +
      'are coming from the east road.',
    objective: { kind: 'defend', turns: 6, text: 'Hold the shrine for 6 turns' },
    par: 6,
    map: [
      '..F...##..F.',
      '.H..F....H..',
      '....##..F...',
      '..F....~~...',
      '.H...S.~~.F.',
      '...F...~~...',
      '....##....H.',
      '.F....F..#..',
      '..H..F....F.',
    ],
    playerStart: [[4, 4], [3, 3], [4, 5], [3, 5], [5, 3]],
    enemies: [
      { cls: 'raider', name: 'Raider', at: [9, 4] },
      { cls: 'brute', name: 'Brute', at: [10, 3] },
      { cls: 'crossbow', name: 'Crossbowman', at: [10, 6] },
      { cls: 'raider', name: 'Raider', at: [9, 1] },
      { cls: 'hexer', name: 'Hexer', at: [11, 5] },
      { cls: 'raider', name: 'Raider', at: [8, 7] },
    ],
    reinforcements: [
      { turn: 3, units: [
        { cls: 'raider', name: 'Raider', at: [11, 2] },
        { cls: 'crossbow', name: 'Crossbowman', at: [11, 7] },
      ] },
    ],
  },
  {
    id: 'bannerfall',
    title: 'Mission 3 — Bannerfall',
    place: 'Vesskar\'s Ruined Keep',
    brief: 'Vesskar the Ashen waits behind his walls. Seize the banner ' +
      'shrine in the keep — end any unit\'s action on it — or rout his ' +
      'whole guard, Vesskar included.',
    objective: { kind: 'seize', text: 'Seize the banner shrine, or rout all' },
    par: 9,
    map: [
      '....F..##S#.',
      '..H....#....',
      '.....F.#.F..',
      '.F...~~.....',
      '.....~~..##.',
      '..H..~~.....',
      '....F~~..F..',
      '.F...==..H..',
      '....H....F..',
    ],
    playerStart: [[2, 4], [1, 3], [1, 6], [2, 7], [3, 5]],
    enemies: [
      { cls: 'warlord', name: 'Vesskar', at: [9, 1], boss: true },
      { cls: 'brute', name: 'Brute', at: [8, 2] },
      { cls: 'crossbow', name: 'Crossbowman', at: [10, 3] },
      { cls: 'hexer', name: 'Hexer', at: [10, 4] },
      { cls: 'raider', name: 'Raider', at: [7, 5] },
      { cls: 'raider', name: 'Raider', at: [8, 7] },
      { cls: 'brute', name: 'Brute', at: [7, 3] },
    ],
    reinforcements: [
      { turn: 4, units: [
        { cls: 'raider', name: 'Raider', at: [11, 8] },
        { cls: 'hexer', name: 'Hexer', at: [11, 6] },
      ] },
    ],
  },
];

export const HELP_LINES = [
  ['Select a unit', 'Click one of your teal units, or Tab to cycle.'],
  ['Move', 'Blue tiles are reachable. Click one to move along the path.'],
  ['Attack / Heal', 'Red tiles are targets in range. Hover for a damage'],
  ['', 'preview, click to strike. Mira heals allies instead.'],
  ['Wait', 'Q or the Wait button ends a unit that has moved.'],
  ['Undo move', 'U takes back a move before the unit acts.'],
  ['End turn', 'E or the End Turn button hands over to the enemy.'],
  ['Terrain', 'Forest: +2 defence, −20% to be hit. Hills extend'],
  ['', 'ranged reach. Walls block sight; rivers block feet.'],
  ['Counterattacks', 'A defender who survives and can reach you hits back'],
  ['', 'at half damage. Archers cannot counter up close.'],
  ['Keyboard', 'Arrows/WASD move the cursor, Enter confirms, Esc'],
  ['', 'cancels, H help, P pause, M mute, R restart mission.'],
];

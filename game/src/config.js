// ABYSSAL LANTERN — Hunt of the Nine Reefs
// config.js: every number, name and table the game runs on. One job: hold the
// game's data (arena, player, stages, enemies, bosses, power-ups, medals) so
// the simulation files never hard-code a value.

export const ARENA = { width: 960, height: 640 };
export const STEP = 1 / 60;
export const PLAYER_START_LIVES = 3;
export const PLAYER_START_BOMBS = 3;

// --- The pilot and her submersible -----------------------------------------
export const PILOT = {
  name: 'Mara Voss',
  ship: 'Glowfin',
  callsign: 'Lantern-One',
};

// --- Stages: 12 reefs, one per dive. Boss stages are 3, 6, 9 and 12. -------
export const STAGES = [
  { name: 'Shallows of Dawn',   tint: '#0b3d5c', depth: '120 m',  boss: null },
  { name: 'Kelp Cathedral',     tint: '#0a4038', depth: '260 m',  boss: null },
  { name: 'The Sunken Choir',   tint: '#123a5e', depth: '410 m',  boss: 'baronBrine' },
  { name: 'Brine Pools',        tint: '#3d2f5e', depth: '560 m',  boss: null },
  { name: 'The Ink Trenches',   tint: '#1c1c40', depth: '740 m',  boss: null },
  { name: 'Murk Hollow',        tint: '#0d2438', depth: '930 m',  boss: 'madameMurk' },
  { name: 'Gilded Grotto',      tint: '#4a3410', depth: '1,150 m', boss: null },
  { name: "The Maw's Teeth",    tint: '#33141f', depth: '1,380 m', boss: null },
  { name: 'Coral Throne',       tint: '#5e1f2e', depth: '1,620 m', boss: 'gildedMaw' },
  { name: 'The Pale Garden',    tint: '#24344d', depth: '1,900 m', boss: null },
  { name: "Queen's Court",      tint: '#2c1f4d', depth: '2,240 m', boss: null },
  { name: 'The Abyssal Heart',  tint: '#120a24', depth: '2,600 m', boss: 'abyssalQueen' },
];

// --- Enemy kinds. `states` lists the readable AI states in order; the HUD
// and the sprite ring always show the current one, so the player can read it.
export const ENEMIES = {
  gloomEel: {
    label: 'Gloom Eel', short: 'Slither', hp: 3, radius: 16, value: 100,
    speed: 70, states: ['PATROL', 'CHASE', 'LUNGE', 'FLEE'],
    colour: '#7fe0a8', bullet: false,
  },
  spikeUrchin: {
    label: 'Spike Urchin', short: 'Bristle', hp: 5, radius: 15, value: 150,
    speed: 26, states: ['DRIFT', 'SPIN-UP', 'BARRAGE', 'DORMANT'],
    colour: '#e0a87f', bullet: true,
  },
  razorRay: {
    label: 'Razor Ray', short: 'Skim', hp: 2, radius: 18, value: 120,
    speed: 150, states: ['GLIDE', 'DIVE', 'SWEEP'],
    colour: '#8fd0ff', bullet: false,
  },
  inkSquid: {
    label: 'Ink Squid', short: 'Blot', hp: 4, radius: 15, value: 180,
    speed: 55, states: ['LURK', 'INK-CLOUD', 'AMBUSH', 'RETREAT'],
    colour: '#c9a7ff', bullet: true,
  },
  crownJelly: {
    label: 'Crown Jelly', short: 'Regent', hp: 6, radius: 17, value: 220,
    speed: 34, states: ['PULSE', 'DRIFT', 'STING', 'BLOOM'],
    colour: '#ffb3d9', bullet: true,
  },
  // Armoured scenery that gates a lane: only heavy fire breaks it quickly.
  coralGate: {
    label: 'Coral Gate', short: 'Gate', hp: 30, radius: 26, value: 400,
    speed: 0, states: ['SEALED', 'CRACKED', 'BROKEN'],
    colour: '#ff9d6b', bullet: false, gate: true,
  },
};

// --- Bosses: one per boss stage. `phases` are the HP fractions where the
// boss changes pattern; below 33% every boss is ENRAGED.
export const BOSSES = {
  baronBrine: {
    name: 'Baron Brine', title: 'Hermit Crab King of the Sunken Choir',
    hp: 420, radius: 64, value: 5000,
    states: ['GUARD', 'CHARGE', 'SHELL-UP', 'ENRAGED'],
    colour: '#ff8a5c', phases: [0.66, 0.33],
  },
  madameMurk: {
    name: 'Madame Murk', title: 'Ink Leviathan of Murk Hollow',
    hp: 640, radius: 72, value: 8000,
    states: ['LURK', 'INKSTORM', 'TENTACLE', 'ENRAGED'],
    colour: '#b78cff', phases: [0.66, 0.33],
  },
  gildedMaw: {
    name: 'The Gilded Maw', title: 'Angler Tyrant of the Coral Throne',
    hp: 900, radius: 78, value: 12000,
    states: ['LURE', 'SNAP', 'SWALLOW', 'ENRAGED'],
    colour: '#ffd76b', phases: [0.66, 0.33],
  },
  abyssalQueen: {
    name: 'The Abyssal Queen', title: 'Crown Jelly Matriarch of the Deep',
    hp: 1250, radius: 88, value: 20000,
    states: ['CORONATION', 'PULSE-WAVE', 'SPAWN', 'ENRAGED'],
    colour: '#ff7fc0', phases: [0.66, 0.33],
  },
};

// --- Power-ups: 6 upgrade lines x 3 marks = 18 items. A line's mark gates
// damage: Coral Gates fall fast only at Twin Lance Mk II or better, and
// Spread Fan Mk III is what shreds a boss's ENRAGED phase.
export const POWERUP_LINES = [
  { id: 'twin',   name: 'Twin Lance',   glyph: 'II', colour: '#7fe0ff',
    blurb: '+1 forward bolt per mark', marks: 3 },
  { id: 'spread', name: 'Spread Fan',   glyph: 'V',  colour: '#ffe27f',
    blurb: 'side bolts fan wider per mark', marks: 3 },
  { id: 'nova',   name: 'Nova Burst',   glyph: 'N',  colour: '#ff9d6b',
    blurb: 'bomb blast grows per mark', marks: 3 },
  { id: 'shield', name: 'Lantern Shield', glyph: 'O', colour: '#9dffb0',
    blurb: 'absorbs a hit, recharges per mark', marks: 3 },
  { id: 'magnet', name: 'Magnet Pearl', glyph: 'M',  colour: '#ffb3d9',
    blurb: 'pearls fly to you, farther per mark', marks: 3 },
  { id: 'fin',    name: 'Swift Fin',    glyph: 'S',  colour: '#c9a7ff',
    blurb: 'thrust faster per mark', marks: 3 },
];
export const POWERUP_DROP_CHANCE = 0.16;
export const PEARL_VALUE = 50;
export const HEART_DROP_CHANCE = 0.02;

// --- Medals: 8 achievements. At least two of replay / saved scores / medals
// are required; this game ships all three.
export const MEDALS = [
  { id: 'firstBlood',  name: 'First Blood',   hint: 'Sink your first foe' },
  { id: 'combo10',     name: 'Chain of Ten',  hint: 'Reach a x10 combo' },
  { id: 'bossSlayer',  name: 'Boss Slayer',   hint: 'Sink any reef boss' },
  { id: 'flawless',    name: 'Flawless Reef', hint: 'Clear a reef without a scratch' },
  { id: 'pearlHoard',  name: 'Pearl Hoarder', hint: 'Gather 500 pearls in one dive' },
  { id: 'fullArsenal', name: 'Full Arsenal',  hint: 'Max out all six upgrade lines' },
  { id: 'reefMaster',  name: 'Reef Master',   hint: 'Clear all twelve reefs' },
  { id: 'lastLantern', name: 'Last Lantern',  hint: 'Reach reef 12 on your final life' },
];

export const HIGHSCORE_KEY = 'abyssal-lantern-scores-v1';
export const MEDALS_KEY = 'abyssal-lantern-medals-v1';
export const REPLAY_KEY = 'abyssal-lantern-replay-v1';
export const MAX_HIGH_SCORES = 5;

// --- Tuning -----------------------------------------------------------------
export const PLAYER = {
  radius: 14, baseSpeed: 260, fireInterval: 0.16, boltSpeed: 560,
  boltDamage: 1, invulnerableSeconds: 2.0,
};
export const COMBO_WINDOW_SECONDS = 4;
export const BOMB_BASE_RADIUS = 170;
export const FREE_DIVE_WAVE_SECONDS = 25;

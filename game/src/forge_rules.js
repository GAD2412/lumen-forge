// Every tuning number of LUMEN FORGE in one place. Units: world units, seconds, points.
export const RUN_SECONDS = 60;
export const STEP = 1 / 120;

export const PHASES = [
  { name: 'ROUND-UP', from: 0 },
  { name: 'BULL BUG', from: 8 },
  { name: 'STAMPEDE', from: 22 },
  { name: 'WILD BULL', from: 36 },
  { name: 'LAST RODEO', from: 50 },
];

export const ARENA_RADIUS = 8.7;

export const PLAYER = {
  radius: 0.62,
  speed: 7.8,
  response: 0.045, // time constant of velocity toward the held direction
  integrity: 3,
  mercy: 2, // seconds of invulnerability after a hit
  graze: 0.6, // share of the drawn bodies that has to overlap before it counts as a hit
  start: { x: 0, z: 0.4 },
};

export const TRAIL = {
  life: 4.8,
  sample: 0.16,
  neck: 1.6, // arc length behind KILO that can never close a loop
  minArea: 2, // less than a bug's own footprint
};

// A golden gate stands from the star to the rim. Fly out through one and back through it, and the gate is the last side
// of the loop.
export const GATE = {
  from: 1.7, to: 6.7, // where it starts and ends, measured from the star
  angles: [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6],
  cells: 4, // bugs it takes to raise one
  hold: 6.2, // seconds the line lasts from the gate on, in place of TRAIL.life
  power: 2, // a loop closed on gold pays this much more
  refill: 2.2, // seconds a gate is dark after it has closed a loop
  apart: 3, // line KILO has to draw before he comes back: a gate that sweeps over him does nothing
  thick: 0.62, // how near a bug can come to it
  stun: 1.4, pulse: 6.5, // a gate that rises throws the bugs near it on their backs
};
export const DOCK = { orbit: 7.75, radius: 0.95 }; // the machines on the rim that raise the gates

// A big catch is the whole game: the second bug in a loop pays twice its worth, the third three times, and so on.
export const CHAIN = { window: 4, max: 8, raise: 3 };
export const GROUP_CAP = 10;
export const groupFactor = (n) => (Math.min(n, GROUP_CAP) + 1) / 2;

export const REWARD = { gate: 1000, rope: 2000, tame: 10000, survive: 1000, flawless: 2000 };

/** The rank on the results screen: the score it takes, best first. */
export const RANKS = [['S', 60000], ['A', 35000], ['B', 18000], ['C', 7000], ['D', 0]];

export const FOES = {
  scarab: { score: 100, radius: 0.7 },
};

export const BUMP = { push: 6.5, again: 0.3 }; // KILO runs into a harmless bug; it hops away and its herd scatters
export const SPAWN = { warp: 0.75, clearance: 4.4, doze: 4 }; // the first herd sleeps for a moment: easy to circle

// The director, one number per phase: how many bugs it keeps on the floor and how big a new herd can be.
export const DIRECTOR = { bugs: [6, 8, 9, 10, 11], herd: [3, 4, 4, 5, 5], clock: [1.4, 1.2, 1, 0.9, 0.7], tamed: { bugs: 15, clock: 0.35 } };

// Bugs never hurt. They keep `shun` away from the dark star, and within `roam`, so KILO can always get round them. They graze in herds, run straight away from KILO, and turn back at his line and at a golden gate.
export const HERD = {
  graze: [4.9, 6.3], roam: 6.75, shun: 3.9, pace: 1.5, gap: 1.75, grip: 9, alone: 3.4, shy: 2.6, // a bug that grazes by itself keeps this far from the others, and moves off this briskly
  fear: 2.3, run: [3, 4.2], // how near is too near, and how fast they run, start and end of the run
  lure: 0.5, // how often a grazing herd goes to a golden gate: bugs love light
};

/**
 * BULL BUG, the only thing that hurts. He stalks KILO, paws the ground, and charges in a straight line that locks before
 * he goes. Whatever stops him, the rim or a golden gate, leaves him dizzy, and a dizzy bull can be roped with a loop.
 * [a, b] runs evenly from the start of the minute to its end.
 */
export const BULL = {
  arrive: 8, enter: 1.3, radius: 1.25,
  walk: 2.6, keep: 5.2, // how fast he stalks, and how near
  patience: [1.7, 0.5], aim: [1.1, 0.7], lock: 0.6, lead: 0.3,
  charge: 15.5, reach: 6.7, // he runs until he is this far from the star
  rest: [4.3, 4.8], // where he sits dizzy: near enough to the star to be circled, too far for the star to be in the loop
  daze: [4.9, 5.2], gate: 1.4, // a golden gate knocks him out for longer
  shake: 0.9,
  recall: 9, wary: 1.2, // for this many seconds he steps out of a loop on ground, or this near it, that KILO has already looped twice
  runs: [1, 1, 1, 2, 2], again: 0.62, // charges in one go, by phase: he turns at the rim and comes straight back after this share of his aim
  tired: 1, spent: 2.4, // in the last ten seconds this many are enough, and he lies there for this much longer
  ropes: 3, gold: 2, // loops it takes to tame him; one closed on gold counts for two
  panic: 9, huddle: 3, crowd: 7, gap: 1.55, flee: 7, bunch: 4.6, // bugs near his charge run together and freeze in one bunch
  bowl: 1.6, daze_bug: 1.2,
  ole: 3.1, // how near KILO lets him pass for it to be an OLE
};
export const OLE = { power: 2, window: 5 }; // a charge dodged by a hair makes the next loop pay double
export const RIDE = { speed: 1.15 }; // on the back of a tamed bull KILO catches whatever he touches

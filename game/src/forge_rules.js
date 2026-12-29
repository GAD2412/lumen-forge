// Every tuning number of LUMEN FORGE in one place. Units: world units, seconds, points.
export const RUN_SECONDS = 60;
export const STEP = 1 / 120;

export const PHASES = [
  { name: 'FIRST LIGHT', from: 0 },
  { name: 'STAMPEDE', from: 12 },
  { name: 'FULL SWARM', from: 27 },
  { name: 'ECLIPSE', from: 40 },
  { name: 'OVERDRIVE', from: 50 },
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
  life: 3.6, // a lap of the whole ring takes longer, so only a loop round something closes
  sample: 0.16,
  neck: 2.2, // arc length behind KILO that can never close a loop
  minArea: 2, // less than a bug's own footprint
};

// A golden gate stands from the star to the rim. Fly out through one and back through it, and the gate is the last side
// of the loop.
export const GATE = {
  from: 1.7, to: 6.7, // where it starts and ends, measured from the star
  angles: [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6],
  cells: 4, // bugs it takes to raise one
  hold: 5, // seconds the line lasts from the gate on, in place of TRAIL.life
  power: 2, // a loop closed on gold pays this much more
  refill: 2.2, // seconds a gate is dark after it has closed a loop
  apart: 3, // line KILO has to draw before he comes back: a gate that sweeps over him does nothing
  thick: 0.62, // how near a bug can come to it
  spin: 0.42, // radians a second in OVERDRIVE
  stun: 1.4, pulse: 6.5, // a gate that rises throws the bugs near it on their backs
};
export const DOCK = { orbit: 7.75, radius: 0.95 }; // the machines on the rim that raise the gates

// A big catch is the whole game: the second bug in a loop pays twice its worth, the third three times, and so on.
export const CHAIN = { window: 4, max: 8, raise: 3 };
export const GROUP_CAP = 10;
export const groupFactor = (n) => (Math.min(n, GROUP_CAP) + 1) / 2;

export const REWARD = { gate: 1500, guardian: 5000, ignition: 10000, survive: 1000, flawless: 2000 };

/** The rank on the results screen: the score it takes, best first. */
export const RANKS = [['S', 60000], ['A', 35000], ['B', 18000], ['C', 7000], ['D', 0]];

export const FOES = {
  scarab: { score: 100, radius: 0.7 },
  goldie: { score: 500, radius: 0.7 },
  stinger: { score: 300, radius: 0.8 },
};

export const BUMP = { push: 6.5, again: 0.3 }; // KILO runs into a harmless bug; it hops away and its herd scatters
export const SPAWN = { warp: 0.75, clearance: 4.4, doze: 4 }; // the first herd sleeps for a moment: easy to circle

// The director, one number per phase: how many bugs it keeps on the floor, how big a herd can be, how many stingers.
export const DIRECTOR = { bugs: [6, 7, 8, 5, 10], herd: [3, 4, 4, 4, 5], stingers: [0, 1, 1, 1, 1], clock: [1.4, 1.2, 1, 1.2, 0.6], ignited: { bugs: 14, clock: 0.35 }, goldie: [9, 14], stay: 9 };

// Bugs never hurt. They keep `shun` away from the dark star, and within `roam`, so KILO can always get round them. They graze in herds, run straight away from KILO, and turn back at his line and at a golden gate.
export const HERD = {
  graze: [4.9, 6.3], roam: 6.75, shun: 3.9, pace: 1.5, gap: 1.75, grip: 9,
  fear: 2.3, run: [3, 4.2], // how near is too near, and how fast they run, start and end of the run
  lure: 0.5, // how often a grazing herd goes to a golden gate: bugs love light
};
export const GOLDIE = { fear: 3.6, run: 5.8 };

// It hurts from the moment it arrives until its dash is spent; then its sting is stuck in the floor and it is easy prey.
export const STINGER = { stalk: 3, patience: 1.9, aim: 1.3, lock: 0.5, dash: 13, dashTime: 0.5, rest: 3, range: 7, bowl: 1.5, daze: 2.4, lead: 0.35 };

export const ECLIPSE = {
  arrive: 40,
  overheat: 50, // from here on its core never closes, but it strikes without rest
  descend: 1.5,
  health: 6, // each gate that stands takes one as it lands
  loop: [2, 3], // what one loop round its open core tears off: drawn alone, or closed on gold
  slip: 0.75, // after a loop it breaks away this soon, so every layer takes a window of its own
  radius: 1.5, // solid: KILO slides round it and is hurt only by its strikes
  perch: 5.2,
  perches: [-Math.PI / 6, (-5 * Math.PI) / 6],
  glide: 1.1,
  telegraph: 1.6,
  strike: 0.4,
  open: 4.2,
  rage: 1.1, // overheated, it strikes again this soon
  recoil: 0.5,
  lances: 4,
  lanceWidth: 0.75,
  embers: 4,
  emberRadius: 1.6,
  sweep: 1.1, // a gate that sweeps into it in OVERDRIVE tears a layer off, this often
};

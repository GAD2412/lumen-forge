// Every tuning number of LUMEN FORGE in one place. Units: world units, seconds, points.
export const RUN_SECONDS = 60;
export const STEP = 1 / 120;

export const PHASES = [
  { name: 'FIRST LIGHT', from: 0 },
  { name: 'AWAKENING', from: 10 },
  { name: 'FRACTURE', from: 22 },
  { name: 'STAR SURGE', from: 35 },
  { name: 'ECLIPSE', from: 44 },
];

export const ARENA_RADIUS = 8.7;

export const PLAYER = {
  radius: 0.5,
  speed: 7.4,
  response: 0.045, // time constant of velocity toward the held direction
  integrity: 3,
  mercy: 1.6, // seconds of invulnerability after a hit
  graze: 0.58, // share of the drawn bodies that has to overlap before it counts as a hit
  start: { x: 0, z: 4.3 },
};

export const TRAIL = {
  life: 4.4,
  fade: 1.0, // the last part of its life, drawn fading before it stops counting
  sample: 0.16,
  neck: 1.5, // arc length behind KILO that can never close a loop
  minArea: 1.1,
};

export const CHAIN = { window: 5, max: 8 };
export const GROUP_BONUS = 0.12;

export const REWARD = {
  relay: 1500,
  allRelays: 3000,
  guardian: 4000,
  ignition: 5000,
  survive: 1000,
  flawless: 2000,
};

export const RELAY = {
  orbit: 5.5,
  radius: 0.95,
  cells: 3, // captured enemies it takes to restore one
  pulse: 7,
  stun: 1.5,
  angles: [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6],
  names: ['ORBIT', 'FLAME', 'TIDE'],
};

export const FOES = {
  scarab: { score: 100, radius: 0.52, threat: 1 },
  stinger: { score: 200, radius: 0.6, threat: 2 },
  sever: { score: 300, radius: 0.8, threat: 3 },
  wisp: { score: 250, radius: 0.66, threat: 2 },
  mine: { score: 0, radius: 0.62, threat: 0 },
};

export const SPAWN = { warp: 0.75, clearance: 3.6 };

export const STINGER = { stalk: 3.1, aim: 0.9, dash: 12.5, dashTime: 0.48, rest: 1.9, range: 6 };
export const SEVER = { walk: 2.9, windup: 0.6, reach: 1.15, rest: 1.8 };
export const WISP = { open: 2.6, shut: 1.7, drift: 1.35 };
export const MINE = { arm: 1.3, life: 15 };

export const ECLIPSE = {
  arrive: 44,
  earliest: 31,
  descend: 1.6,
  health: 6,
  radius: 1.5,
  telegraph: 1.35,
  strike: 0.4,
  open: 3.3,
  openPerRelay: 0.3,
  recoil: 0.7,
  lances: 4,
  lanceWidth: 0.55,
  embers: 5,
  emberRadius: 1.25,
};

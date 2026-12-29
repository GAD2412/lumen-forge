// Every tuning number of LUMEN FORGE in one place. Units: world units, seconds, points.
export const RUN_SECONDS = 60;
export const STEP = 1 / 120;

export const PHASES = [
  { name: 'FIRST LIGHT', from: 0 },
  { name: 'AWAKENING', from: 10 },
  { name: 'FRACTURE', from: 21 },
  { name: 'STAR SURGE', from: 32 },
  { name: 'ECLIPSE', from: 42 },
];

export const ARENA_RADIUS = 8.7;

export const PLAYER = {
  radius: 0.45,
  speed: 7.8,
  response: 0.045, // time constant of velocity toward the held direction
  integrity: 3,
  mercy: 2, // seconds of invulnerability after a hit
  graze: 0.58, // share of the drawn bodies that has to overlap before it counts as a hit
  start: { x: 0, z: 4.3 },
};

export const TRAIL = {
  life: 4.8,
  sample: 0.16,
  neck: 1.5, // arc length behind KILO that can never close a loop
  minArea: 1, // less than a machine's own footprint
};

// The Living Circuit: a restored relay's conduit is a ready-made side of a loop. Crossing it sets an anchor; crossing
// any live conduit again closes the region between the two anchors.
export const CONDUIT = {
  hold: 7.5, // seconds the line lasts from an anchor on, in place of TRAIL.life
  power: [1, 1.5, 2], // points multiplier for a circuit closed by the trail alone, by one conduit, by two of them
  refill: 3, // seconds a conduit is dark after it has lent a loop its side: the next one has to go another way
  reach: 3.8, // how near KILO has to be to a closing edge before the catch is previewed
};

// A big catch is the whole game: the second machine in a loop pays twice its worth, the third three times, and so on. The
// combo climbs only on a real group; a smaller catch keeps it alive.
export const CHAIN = { window: 5, max: 8, raise: 3 };
export const GROUP_CAP = 8;
export const groupFactor = (n) => (Math.min(n, GROUP_CAP) + 1) / 2;

export const REWARD = {
  relay: 1500,
  allRelays: 3000,
  guardian: 5000,
  ignition: 10000,
  survive: 1000,
  flawless: 2000,
};

export const RELAY = {
  orbit: 5.5,
  radius: 0.95,
  cells: 3, // captured enemies it takes to restore one
  pulse: 7,
  stun: 1.5,
  recharge: 6, // seconds between two answers of one relay
  angles: [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6],
  names: ['SOLAR', 'GRAVITY', 'TEMPEST'],
  verbs: ['BLAST', 'PULL', 'SLOW'],
};

// What a relay does where KILO ties his line to its conduit. None of them catches anything: they set up the loop.
export const POWER = {
  solar: { reach: 3.4, force: 4.5, stun: 1.6 }, // a pulse throws machines clear of the crossing and leaves them dazed
  gravity: { ahead: 2.6, reach: 4.4, pull: 3, orbit: 1.5, turn: 1.6, time: 3.2 }, // a well opens ahead of KILO; what it draws in circles there, harmless: fly round it
  tempest: { reach: 4.6, slow: 0.4, time: 3.5 }, // everything in the storm runs at this share of its speed
};

export const FOES = {
  scarab: { score: 100, radius: 0.52, threat: 1 },
  stinger: { score: 200, radius: 0.6, threat: 2 },
  sever: { score: 300, radius: 0.8, threat: 3 },
  wisp: { score: 250, radius: 0.66, threat: 2 },
  mine: { score: 0, radius: 0.62, threat: 0 },
};

export const BUMP = { push: 6.5, again: 0.3 }; // KILO brushes a harmless machine aside; it hops away and its swarm scatters

export const SPAWN = { warp: 0.75, clearance: 3.6, doze: 4 }; // the first swarm sleeps for a moment: harmless, and easy to circle

// The director, one number per phase: how much threat it keeps on the floor, how often it looks, how big a swarm can be,
// and the most of each dangerous kind at once. Later phases mix kinds; they do not pile up bodies.
export const DIRECTOR = {
  threat: [7, 10, 12, 14, 10], clock: [1.2, 1, 0.9, 0.8, 0.9], swarm: [3, 4, 4, 5, 4], distance: 5.4,
  caps: { stinger: [0, 2, 3, 4, 2], sever: [0, 0, 1, 1, 1], wisp: [0, 0, 0, 2, 2], mine: [0, 0, 1, 2, 1] },
  perRelay: 0.8, // every live relay draws more of them: a stronger network has more to catch and more to dodge
  ignited: { threat: 16, clock: 0.4 }, // the run is won: tame scarabs pour in until the clock stops
};

// Scarabs scuttle out of KILO's way, a little less nimbly as the run goes on, and never walk over the drawn line, so
// what he has fenced in stays in. They never hurt him: a touch only knocks them aside and scatters the swarm.
export const SCARAB = { pace: [1.3, 2.6], shy: 1.7, push: [4, 1.5], dodge: [11, 6.5], sight: 2.6, lane: 1.2, grip: 9, gap: 1.5, relay: 0.42, graze: [3.9, 7.2], wary: 4.5 };

// It hurts from the moment it arrives until its dash is spent; then its sting is stuck in the floor and it is easy prey.
export const STINGER = { stalk: 3.1, aim: 1, lock: 0.55, dash: 12.5, dashTime: 0.48, rest: 2.4, range: 6, bowl: 1.05, daze: 2.2, lead: 0.45 };
// How far the slower machines lean out of KILO's lane, so that touching one is a mistake and not an accident.
export const YIELD = { sever: 4.5, wisp: 4.5 };

export const SEVER = { walk: 2.9, windup: 0.6, reach: 1.15, rest: 1.8 };
export const WISP = { open: 2.6, shut: 1.7, drift: 1.35 };
export const MINE = { arm: 1.3, life: 15 };

export const ECLIPSE = {
  arrive: 42,
  overheat: 50, // from here on its core no longer closes by itself: the last seconds always leave a way to win
  earliest: 36, // with all three relays back it is drawn out early, and there is more time to break it
  descend: 1.5,
  health: 6, // each live relay takes one as it lands
  loop: [2, 3], // what one loop round its open core tears off: drawn alone, or closed through the network
  slip: 0.75, // after a loop it breaks away this soon, so every layer takes a window of its own
  short: 3.5, // seconds an arc stays dark where a strike has hit it
  radius: 1.35, // solid: KILO slides round it and is hurt only by its strikes
  perch: 4, // it lands between two conduits, clear of the star: a sweep across both of them goes round it
  perches: [-Math.PI / 6, (-5 * Math.PI) / 6],
  glide: 1.1,
  telegraph: 1.3,
  strike: 0.4,
  open: 3.8,
  openPerRelay: 0.3,
  recoil: 0.5,
  lances: 4,
  lanceWidth: 0.55,
  embers: 5,
  emberRadius: 1.25,
};

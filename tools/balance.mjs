// Plays many whole runs headless and prints how each style of play scores. `node tools/balance.mjs [runs]`
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { STEP } from '../game/src/forge_rules.js';

const RUNS = Number(process.argv[2] ?? 60);

const PILOTS = {
  idle: () => ({ decide: () => ({ x: 0, z: 0 }) }),
  // The exploits worth fearing: circling the rim, and circling the star on the live wires.
  rim: () => ({ decide: (w) => orbit(w, 8.4) }),
  hub: () => ({ decide: (w) => orbit(w, 3.6) }),
  tiny: () => ({ decide: (w) => orbit({ kilo: { x: w.kilo.x, z: w.kilo.z - 4 } }, 1.3) }),
  novice: (seed) => new Autopilot(SKILL.novice, seed),
  regular: (seed) => new Autopilot(SKILL.regular, seed),
  expert: (seed) => new Autopilot(SKILL.expert, seed),
};

function orbit(world, radius) {
  const { x, z } = world.kilo, d = Math.hypot(x, z) || 1, pull = (radius - d) * 0.8;
  const a = Math.round(Math.atan2(x / d + (z / d) * pull, -z / d + (x / d) * pull) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) };
}

export function playRun(pilot, seed, options) {
  const world = new ForgeWorld(seed, options);
  while (!world.over) {
    const d = pilot.decide(world, STEP);
    world.step(STEP, d.x, d.z);
    world.events.length = 0;
  }
  return world;
}

const pct = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

function row(name, make, options) {
  const worlds = Array.from({ length: RUNS }, (_, i) => playRun(make(i * 97 + 11), i + 1, options));
  const get = (f) => worlds.map(f);
  const share = (f) => `${Math.round((100 * worlds.filter(f).length) / RUNS)}%`;
  const firsts = get((w) => w.stats.firstCapture).filter((v) => v !== null);
  return {
    style: name, 'score p10': pct(get((w) => w.score), 0.1), p50: pct(get((w) => w.score), 0.5), p90: pct(get((w) => w.score), 0.9),
    secs: mean(get((w) => w.time)).toFixed(0), survive: share((w) => w.survived), hits: mean(get((w) => w.stats.hits)).toFixed(1),
    first: firsts.length ? pct(firsts, 0.5).toFixed(1) : '-', caught: mean(get((w) => w.stats.captured)).toFixed(0), chain: mean(get((w) => w.stats.bestChain)).toFixed(1),
    relays: mean(get((w) => w.relaysLive)).toFixed(1), 'all 3': share((w) => w.relaysLive === 3), boss: share((w) => w.guardianDown), ignite: share((w) => w.ignited),
    wire: `${Math.round(100 * mean(get((w) => w.stats.wireCircuits / Math.max(1, w.stats.circuits))))}%`,
  };
}

/** One row per worker thread, so the table takes as long as its slowest style of play. */
function inWorker(name, options) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { name, options }, argv: process.argv.slice(2) });
    w.once('message', resolve).once('error', reject);
  });
}

if (!isMainThread && workerData?.name) parentPort.postMessage(row(workerData.name, PILOTS[workerData.name], workerData.options));
else if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const [all, plain] = await Promise.all([
    Promise.all(Object.keys(PILOTS).map((name) => inWorker(name))),
    Promise.all(['regular', 'expert'].map((name) => inWorker(name, { liveWires: false }))),
  ]);
  console.table(all);
  console.log('Same pilots with the live wires switched off (plain lasso):');
  console.table(plain);
}

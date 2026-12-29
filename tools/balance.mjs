// Plays many whole runs headless and prints how each style of play scores. `node tools/balance.mjs [runs]`
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import * as rules from '../game/src/forge_rules.js';

const { STEP } = rules;

// FROM=7001 picks the first seed; ONLY=novice,hub picks styles; JSON=file keeps every run.
// RULES='{"TRAIL":{"life":3.6}}' tries other numbers without editing them.
for (const [name, part] of Object.entries(JSON.parse(process.env.RULES ?? '{}'))) Object.assign(rules[name], part);
const RUNS = Number(process.argv[2] ?? 60), FROM = Number(process.env.FROM ?? 1);

export const PILOTS = {
  idle: () => ({ decide: () => ({ x: 0, z: 0 }) }),
  // The exploits worth fearing: circling the rim, and circling the star.
  rim: () => ({ decide: (w) => orbit(w, 8) }),
  hub: () => ({ decide: (w) => orbit(w, 3.6) }),
  mid: () => ({ decide: (w) => orbit(w, 4.6) }),
  lap: () => ({ decide: (w) => orbit(w, 5) }),
  wide: () => ({ decide: (w) => orbit(w, 5.4) }),
  // The same rectangle again and again, blind: this is what broke V5.
  ...Object.fromEntries([[0.4, 0.4], [0.5, 0.5], [0.6, 0.9], [0.7, 0.7], [0.8, 0.8], [0.9, 0.6], [0.9, 0.9], [1, 1], [1.1, 0.8], [1.2, 1.2]].map(([a, b]) => [`box${a * 10}x${b * 10}`, () => box(a, b)])),
  spin: () => { let t = 0; return { decide: (w, dt) => { t += dt; const a = Math.round((t * 7.8 / 2.4) / (Math.PI / 4)) * (Math.PI / 4); return { x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) }; } }; },
  mash: (seed) => { let s = seed, t = 0, d = { x: 0, z: 0 }; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); return { decide: (w, dt) => { if ((t -= dt) <= 0) { t = 0.15 + r() * 0.4; d = { x: Math.floor(r() * 3) - 1, z: Math.floor(r() * 3) - 1 }; } return d; } }; },
  novice: (seed) => new Autopilot(SKILL.novice, seed),
  regular: (seed) => new Autopilot(SKILL.regular, seed),
  expert: (seed) => new Autopilot(SKILL.expert, seed),
};

function box(a, b) { let t = 0; return { decide: (w, dt) => { const p = t % (2 * (a + b)); t += dt; return p < a ? { x: 1, z: 0 } : p < a + b ? { x: 0, z: 1 } : p < 2 * a + b ? { x: -1, z: 0 } : { x: 0, z: -1 }; } }; }

function orbit(world, radius) {
  const { x, z } = world.kilo, d = Math.hypot(x, z) || 1, pull = (radius - d) * 0.8;
  const a = Math.round(Math.atan2(x / d + (z / d) * pull, -z / d + (x / d) * pull) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) };
}

export function playRun(pilot, seed) {
  const world = new ForgeWorld(seed);
  while (!world.over) {
    const d = pilot.decide(world, STEP);
    world.step(STEP, d.x, d.z);
    if (world.thirdAt === undefined && world.powered === 3) world.thirdAt = world.time;
    world.events.length = 0;
  }
  return world;
}

const pct = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

function row(name, make) {
  const worlds = Array.from({ length: RUNS }, (_, i) => playRun(make((FROM + i) * 97 + 11), FROM + i));
  const get = (f) => worlds.map(f);
  const share = (f) => `${Math.round((100 * worlds.filter(f).length) / RUNS)}%`;
  const firsts = get((w) => w.stats.firstCapture).filter((v) => v !== null);
  return {
    style: name, 'score p10': pct(get((w) => w.score), 0.1), p50: pct(get((w) => w.score), 0.5), p90: pct(get((w) => w.score), 0.9),
    secs: mean(get((w) => w.time)).toFixed(0), survive: share((w) => w.survived), hits: mean(get((w) => w.stats.hits)).toFixed(1),
    first: firsts.length ? pct(firsts, 0.5).toFixed(1) : '-', caught: mean(get((w) => w.stats.captured)).toFixed(0), chain: mean(get((w) => w.stats.bestChain)).toFixed(1),
    gates: mean(get((w) => w.powered)).toFixed(1), third: pct(get((w) => w.thirdAt ?? 60), 0.5).toFixed(0), ropes: mean(get((w) => w.stats.ropes)).toFixed(1), oles: mean(get((w) => w.stats.oles)).toFixed(1), tamed: share((w) => w.tamed),
    golden: `${Math.round(100 * mean(get((w) => w.stats.golden / Math.max(1, w.stats.circuits))))}%`, 'a loop': mean(get((w) => w.stats.captured / Math.max(1, w.stats.circuits))).toFixed(2), biggest: mean(get((w) => w.stats.largest)).toFixed(1), scores: get((w) => w.score),
  };
}

/** One row per worker thread, so the table takes as long as its slowest style of play. */
function inWorker(name) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { name }, argv: process.argv.slice(2) });
    w.once('message', resolve).once('error', reject);
  });
}

if (!isMainThread && workerData?.name) parentPort.postMessage(row(workerData.name, PILOTS[workerData.name]));
else if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const names = process.env.ONLY?.split(',') ?? Object.keys(PILOTS), rows = await Promise.all(names.map((name) => inWorker(name)));
  console.table(rows.map(({ scores, ...r }) => r));
  const of = (name) => rows.find((r) => r.style === name)?.scores, beats = (a, b) => of(a) && of(b) && console.log(`${a} over ${b}: ${Math.round((100 * of(a).filter((v, i) => v > of(b)[i]).length) / RUNS)}%`);
  beats('regular', 'novice'); beats('expert', 'regular'); beats('novice', 'hub');
}

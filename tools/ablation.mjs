// What each part of the Living Circuit is worth: the same pilots and seeds with parts switched off, and two pilots that
// only circle, to see whether mindless crossing pays. node tools/ablation.mjs [runs]
import { digest, survey } from './diagnose.mjs';
const RUNS = Number(process.argv[2] ?? 48), off = { hold: false, power: false, feed: false };
const VARIANTS = { 'no conduits': { conduits: false }, 'closing edge only': off, 'edge + hold': { ...off, hold: true }, 'edge + hold + power': { ...off, hold: true, power: true }, 'edge + hold + feed': { ...off, hold: true, feed: true }, 'all (shipped)': {} };
const table = {};
for (const [name, options] of Object.entries(VARIANTS)) {
  const all = await survey('.', RUNS, name.startsWith('all') ? ['regular', 'expert', 'hub', 'rim'] : ['regular', 'expert'], options);
  for (const [skill, rows] of Object.entries(all)) { const d = digest(rows); table[`${skill} | ${name}`] = { 'score p10/50/90': d.score, survive: d.survive, 'gap p50/90/max': d['gap p50/p90/worst'], 'catches/min': d.capturesPerMin, 'relays at': d['relay 1/2/3 at'], conduit: d.conduitCircuits.split(',')[0], 'catch own/conduit': d['mean catch own/conduit'], ignite: d.ignite }; }
}
console.table(Object.fromEntries(Object.entries(table).sort(([a], [b]) => (a.split(' |')[0] < b.split(' |')[0] ? -1 : 1))));

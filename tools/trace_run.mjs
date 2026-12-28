// Prints what happens in one automated run, event by event: `node tools/trace_run.mjs [skill] [seed]`
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { STEP } from '../game/src/forge_rules.js';

const world = new ForgeWorld(Number(process.argv[3] ?? 1));
const pilot = new Autopilot(SKILL[process.argv[2] ?? 'expert'], 5);
while (!world.over) {
  const d = pilot.decide(world, STEP);
  world.step(STEP, d.x, d.z);
  for (const e of world.events) {
    if (['tick', 'spawn', 'warn', 'dash', 'shield', 'anchor'].includes(e.type)) continue;
    const { type, time, poly, caught, lost, ...rest } = e;
    console.log(time.toFixed(2).padStart(6), type.padEnd(12), caught ? `caught ${caught.map((c) => c.kind).join(',') || '-'}` : '', JSON.stringify(rest, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  }
  world.events.length = 0;
}
console.log(world.report());

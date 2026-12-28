// Finds when things happen in the autopilot's run, for choosing what to photograph: node tools/moments.mjs <seed> [skill]
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { STEP } from '../game/src/forge_rules.js';
export function moments(seed, skill = 'expert') {
  const world = new ForgeWorld(seed), pilot = new Autopilot(SKILL[skill], seed * 97 + 11), list = [];
  while (!world.over) {
    for (let i = 0; i < 2; i += 1) { const d = pilot.decide(world, STEP); world.step(STEP, d.x, d.z); }
    for (const e of world.events) if (['circuit', 'relay', 'guardian', 'guardianHit', 'guardianDown', 'strike', 'ignite', 'hurt', 'sever'].includes(e.type) && !(e.type === 'circuit' && e.caught.length === 0)) list.push({ t: +e.time.toFixed(2), what: e.type, n: e.caught?.length, wire: e.viaWire, area: e.area && +e.area.toFixed(1), chain: e.chain, foes: world.foes.length });
    world.events.length = 0;
  }
  return { list, report: world.report() };
}
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) { const { list, report } = moments(Number(process.argv[2] ?? 1), process.argv[3]); for (const m of list) console.log(Object.values(m).filter((v) => v !== undefined).join(' ')); console.log(JSON.stringify(report)); }

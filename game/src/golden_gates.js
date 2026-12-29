// The golden gates as a map: where they stand, and where a move flies through one. The gates are three spokes from the star; in OVERDRIVE they turn together by `turn` radians.
import { GATE } from './forge_rules.js';
import { crossSegments } from './loop_geometry.js';

const wayOf = (id, turn) => ({ x: Math.cos(GATE.angles[id] + turn), z: Math.sin(GATE.angles[id] + turn) });

/** The floor point `along` units from the star on gate `id`. */
export function onGate(id, along, turn = 0) { const w = wayOf(id, turn); return { x: w.x * along, z: w.z * along }; }

/** A floor point as seen from gate `id`: `along` it from the star, `side` to one side of it. */
export function fromGate(id, x, z, turn = 0) { const w = wayOf(id, turn); return { along: x * w.x + z * w.z, side: z * w.x - x * w.z }; }

/** Where the move from-to first flies through one of `gates` (a list of ids): {gate, along, x, z, t}, or null. */
export function crossGates(gates, from, to, turn = 0) {
  let best = null;
  for (const gate of gates) {
    const hit = crossSegments(from, to, onGate(gate, GATE.from, turn), onGate(gate, GATE.to, turn));
    if (hit && (best === null || hit.t < best.t)) best = { gate, along: GATE.from + hit.u * (GATE.to - GATE.from), x: hit.x, z: hit.z, t: hit.t };
  }
  return best;
}

/** The nearest point of a gate that KILO can fly through. */
export function nearestOnGate(gate, x, z, turn = 0) {
  const along = Math.max(GATE.from + 0.3, Math.min(GATE.to - 0.3, fromGate(gate, x, z, turn).along)), p = onGate(gate, along, turn);
  return { gate, along, x: p.x, z: p.z, d: Math.hypot(p.x - x, p.z - z) };
}

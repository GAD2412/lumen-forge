// The Living Circuit as a map: which conduits stand, where a move crosses them, and the way the light runs between two
// points on it. Every restored relay has a spoke to the star; two restored neighbours are also joined by an arc.
import { RELAY } from './forge_rules.js';
import { crossSegments, nearestOnSegment } from './loop_geometry.js';

const STAR = -1, ARC_STEPS = 12, CLEAR = 1.35; // CLEAR: the ends that a relay's own body covers
const at = (angle) => ({ x: Math.cos(angle) * RELAY.orbit, z: Math.sin(angle) * RELAY.orbit });
const node = (n) => (n === STAR ? { x: 0, z: 0 } : at(RELAY.angles[n]));

function line(id, ends, points) {
  const s = [0];
  for (let i = 1; i < points.length; i += 1) s.push(s[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { id, ends, points, s, length: s[s.length - 1] };
}

/** Conduits 0-2 are the spokes of relays 0-2; conduit 3 + i is the arc from relay i to the next one round. */
export const CONDUITS = [
  ...RELAY.angles.map((_, i) => line(i, [STAR, i], [node(STAR), node(i)])),
  ...RELAY.angles.map((a, i) => line(3 + i, [i, (i + 1) % 3], Array.from({ length: ARC_STEPS + 1 }, (_, n) => at(a + (n / ARC_STEPS) * ((Math.PI * 2) / 3))))),
];

const NETWORKS = new Map();
/** The conduits that carry light when these relays are live; `arcs` says which of the three arcs are not shorted. */
export function standing(relays, arcs) {
  const key = relays.reduce((n, r) => n + (r.live ? 1 << r.index : 0) + (arcs[r.index] ? 8 << r.index : 0), 0);
  if (!NETWORKS.has(key)) NETWORKS.set(key, CONDUITS.filter((c) => (c.id < 3 || key & (1 << c.id)) && c.ends.every((e) => e === STAR || key & (1 << e))));
  return NETWORKS.get(key);
}

/** The relay a point on a conduit belongs to: the spoke's own, or the nearer end of an arc. */
export const ownerOf = (conduit, s) => (conduit.ends[0] === STAR || s > conduit.length / 2 ? conduit.ends[1] : conduit.ends[0]);

/** Where the move from-to first crosses one of `conduits`: {conduit, s, x, z, t}, or null. */
export function crossNetwork(conduits, from, to) {
  let best = null;
  for (const conduit of conduits) for (let i = 0; i + 1 < conduit.points.length; i += 1) {
    const hit = crossSegments(from, to, conduit.points[i], conduit.points[i + 1]);
    if (hit && (best === null || hit.t < best.t)) best = { conduit, s: conduit.s[i] + hit.u * (conduit.s[i + 1] - conduit.s[i]), x: hit.x, z: hit.z, t: hit.t };
  }
  return best;
}

/** The nearest point of a conduit that KILO can actually reach. */
export function nearestOnConduit(conduit, x, z) {
  let best = null;
  for (let i = 0; i + 1 < conduit.points.length; i += 1) {
    const a = conduit.points[i], p = nearestOnSegment(x, z, a, conduit.points[i + 1]), s = conduit.s[i] + Math.hypot(p.x - a.x, p.z - a.z), d = Math.hypot(p.x - x, p.z - z);
    if (s > conduit.length - CLEAR || (conduit.id > 2 && s < CLEAR)) continue;
    if (best === null || d < best.d) best = { conduit, s, x: p.x, z: p.z, d };
  }
  return best;
}

/** The corners between two distances along one conduit, in the order travelled. */
function along({ points, s }, from, to) {
  const inner = points.filter((_, i) => s[i] > Math.min(from, to) + 1e-6 && s[i] < Math.max(from, to) - 1e-6);
  return from <= to ? inner : inner.reverse();
}

/** Light takes the shortest way through the network from `a` to `b`, so a crossing can only ever mean one thing. */
export function route(a, b) {
  if (a.conduit === b.conduit) return along(a.conduit, a.s, b.s);
  let best = null;
  for (const i of [0, 1]) for (const j of [0, 1]) {
    const n = a.conduit.ends[i], m = b.conduit.ends[j], sa = i * a.conduit.length, sb = j * b.conduit.length;
    const between = n === m ? 0 : n === STAR || m === STAR ? RELAY.orbit : RELAY.orbit * 2, length = Math.abs(a.s - sa) + between + Math.abs(b.s - sb);
    if (best === null || length < best.length - 1e-9) best = { length, n, m, sa, sb };
  }
  const { n, m, sa, sb } = best, nodes = n === m ? [n] : n === STAR || m === STAR ? [n, m] : [n, STAR, m];
  return [...along(a.conduit, a.s, sa), ...nodes.map(node), ...along(b.conduit, sb, b.s)];
}

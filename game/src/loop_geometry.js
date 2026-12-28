// The geometry of a drawn circuit: where a trail crosses itself, what polygon that closes, who is inside.
// Points are {x, z} on the arena floor. Nothing here knows about the game.

/** Where segment a-b meets segment c-d, as {t, u, x, z} with t along a-b and u along c-d; null when they miss. */
export function crossSegments(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z;
  const sx = d.x - c.x, sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null; // parallel or no movement
  const qx = c.x - a.x, qz = c.z - a.z;
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: a.x + rx * t, z: a.z + rz * t };
}

export function polygonArea(poly) {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) sum += poly[j].x * poly[i].z - poly[i].x * poly[j].z;
  return Math.abs(sum) / 2;
}

/** Even-odd containment, so a figure-eight counts each of its lobes once. */
export function insidePolygon(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export function nearestOnSegment(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len < 1e-12 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / len));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

export function distanceToSegment(x, z, a, b) {
  const p = nearestOnSegment(x, z, a, b);
  return Math.hypot(x - p.x, z - p.z);
}

/** Inside, or so close to the edge that the drawn line covers it: `slack` world units of benefit of the doubt. */
export function encloses(poly, x, z, slack) {
  if (insidePolygon(poly, x, z)) return true;
  if (slack <= 0) return false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    if (distanceToSegment(x, z, poly[j], poly[i]) <= slack) return true;
  }
  return false;
}

/**
 * The first place the move from-to crosses `trail` (oldest point first; each point carries its arc length `s`),
 * leaving out the last `neck` units behind the head. Returns {index, x, z, t}: the crossed segment runs from
 * trail[index] to trail[index + 1].
 */
export function findTrailCrossing(trail, from, to, headS, neck) {
  let best = null;
  for (let i = 0; i + 1 < trail.length; i += 1) {
    if (headS - trail[i + 1].s < neck) break;
    const hit = crossSegments(from, to, trail[i], trail[i + 1]);
    if (hit && (best === null || hit.t < best.t)) best = { index: i, x: hit.x, z: hit.z, t: hit.t };
  }
  return best;
}

/** The closed polygon of a trail that crossed itself: from the crossing point along the trail and back to it. */
export function closeLoop(trail, crossing) {
  const poly = [{ x: crossing.x, z: crossing.z }];
  for (let i = crossing.index + 1; i < trail.length; i += 1) poly.push({ x: trail[i].x, z: trail[i].z });
  return poly;
}

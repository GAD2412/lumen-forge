import test from 'node:test';
import assert from 'node:assert/strict';
import { closeLoop, crossSegments, encloses, findTrailCrossing, insidePolygon, polygonArea } from '../game/src/loop_geometry.js';

const P = (x, z) => ({ x, z });
const trailOf = (points) => { let s = 0; return points.map((p, i) => { if (i) s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z); return { ...p, s }; }); };
const square = [P(0, 0), P(4, 0), P(4, 4), P(0, 4)];

test('segments cross at the true intersection point', () => {
  const hit = crossSegments(P(0, 0), P(2, 2), P(0, 2), P(2, 0));
  assert.ok(hit); assert.equal(hit.x, 1); assert.equal(hit.z, 1); assert.equal(hit.t, 0.5);
});
test('parallel, collinear, apart and zero-length segments do not cross', () => {
  assert.equal(crossSegments(P(0, 0), P(1, 0), P(0, 1), P(1, 1)), null);
  assert.equal(crossSegments(P(0, 0), P(2, 0), P(1, 0), P(3, 0)), null);
  assert.equal(crossSegments(P(0, 0), P(1, 1), P(3, 0), P(3, 5)), null);
  assert.equal(crossSegments(P(1, 1), P(1, 1), P(0, 0), P(2, 2)), null);
});
test('area does not depend on winding', () => {
  assert.equal(polygonArea(square), 16); assert.equal(polygonArea([...square].reverse()), 16);
});
test('containment, with a concave notch and slack at the edge', () => {
  assert.ok(insidePolygon(square, 2, 2)); assert.ok(!insidePolygon(square, 5, 2));
  const notch = [P(0, 0), P(4, 0), P(4, 4), P(2, 1), P(0, 4)];
  assert.ok(!insidePolygon(notch, 2, 3)); assert.ok(insidePolygon(notch, 0.5, 2));
  assert.ok(!encloses(square, 4.2, 2, 0)); assert.ok(encloses(square, 4.2, 2, 0.25)); assert.ok(!encloses(square, 4.3, 2, 0.25));
});
test('a trail that crosses itself closes only the loop, not the lead-in', () => {
  const trail = trailOf([P(-3, 0), P(-1, 0), P(1, 0), P(3, 0), P(3, 3), P(0, 3), P(0, 0.4)]);
  const head = trail.at(-1).s + 1;
  const hit = findTrailCrossing(trail, P(0, 0.4), P(0, -0.6), head, 1.5);
  assert.ok(hit); assert.equal(hit.index, 1); assert.ok(Math.abs(hit.x) < 1e-9 && Math.abs(hit.z) < 1e-9);
  assert.ok(Math.abs(polygonArea(closeLoop(trail, hit)) - 9) < 1e-9);
});
test('the neck right behind the head never closes a loop', () => {
  const trail = trailOf([P(0, 0), P(0.5, 0), P(0.5, 0.4), P(0.2, 0.4)]);
  assert.equal(findTrailCrossing(trail, P(0.2, 0.4), P(0.2, -0.4), trail.at(-1).s + 0.8, 1.6), null);
});
test('crossing two strands at once takes the nearer one', () => {
  const trail = trailOf([P(-2, 0), P(2, 0), P(2, -1), P(-2, -1), P(-5, -1), P(-5, 5), P(0, 5), P(0, 1)]);
  const hit = findTrailCrossing(trail, P(0, 1), P(0, -2), trail.at(-1).s + 3, 1.5);
  assert.equal(hit.index, 0);
});

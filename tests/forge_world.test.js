import test from 'node:test';
import assert from 'node:assert/strict';
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { makeFoe } from '../game/src/foe_minds.js';
import { ARENA_RADIUS, CHAIN, MINE, PLAYER, RELAY, REWARD, RUN_SECONDS, SPAWN, STEP, TRAIL } from '../game/src/forge_rules.js';

/** A world with nobody in it and a director that never sends anyone. */
function quietWorld() {
  const w = new ForgeWorld(3);
  w.foes = []; w.swarms = []; w.direct = () => {}; w.events = [];
  return w;
}
const place = (w, kind, x, z, extra) => { const f = makeFoe(w, kind, x, z, { age: 5, stun: 99, ...extra }); w.foes.push(f); return f; };
const box = (r, x = 0, z = 0) => [{ x: x - r, z: z - r }, { x: x + r, z: z - r }, { x: x + r, z: z + r }, { x: x - r, z: z + r }];
const seen = (w, type) => w.events.filter((e) => e.type === type);
/** Hold directions for a while: [[ix, iz, seconds], ...] */
const hold = (w, moves) => { for (const [x, z, s] of moves) for (let i = 0; i < Math.round(s / STEP); i += 1) w.step(STEP, x, z); };
const circle = (w, side = 0.36) => hold(w, [[1, 0, side], [0, -1, side], [-1, 0, side], [0, 1, side + 0.12]]);

test('same seed and input give the same run; another seed differs', () => {
  const run = (seed) => { const w = new ForgeWorld(seed), p = new Autopilot(SKILL.regular, 5); while (!w.over && w.time < 25) { const d = p.decide(w, STEP); w.step(STEP, d.x, d.z); } return JSON.stringify([w.score, w.time, w.kilo, w.foes.map((f) => [f.kind, f.x, f.z])]); };
  assert.equal(run(4), run(4)); assert.notEqual(run(4), run(5));
});
test('drawing a small square by hand captures what stands in it, once', () => {
  const w = quietWorld();
  w.kilo.x = -1.3; w.kilo.z = 1.3; w.restartTrail(-1.3, 1.3);
  place(w, 'scarab', 0, 0);
  circle(w);
  assert.equal(seen(w, 'circuit').filter((e) => e.points > 0).length, 1);
  assert.equal(w.stats.captured, 1); assert.equal(w.score, 100); assert.ok(w.time < 2);
  circle(w); circle(w);
  assert.equal(w.stats.captured, 1, 'a captured enemy never scores again');
  assert.equal(w.score, 100, 'empty loops are worth nothing');
});
test('diagonals are not faster and KILO never leaves the floor', () => {
  const w = quietWorld(); hold(w, [[1, 1, 0.5]]);
  assert.ok(Math.abs(Math.hypot(w.kilo.vx, w.kilo.vz) - PLAYER.speed) < 0.01);
  hold(w, [[1, 1, 3]]); assert.ok(Math.hypot(w.kilo.x, w.kilo.z) <= ARENA_RADIUS - PLAYER.radius);
});
test('an old trail stops closing loops', () => {
  const w = quietWorld();
  hold(w, [[1, 0, 0.5], [0, 0, TRAIL.life + 0.2]]);
  assert.ok(w.trail.every((p) => w.time - p.born <= TRAIL.life));
  hold(w, [[0, -1, 0.3], [-1, 0, 0.25], [0, 1, 0.6]]);
  assert.equal(seen(w, 'circuit').length, 0);
});
test('group bonus and chain multiplier follow the published formula and cap at x8', () => {
  const w = quietWorld();
  for (const kind of ['scarab', 'scarab', 'stinger']) place(w, kind, 0, 0);
  w.completeCircuit(box(2), { x: 0, z: 0 }, false);
  assert.equal(w.score, Math.round(400 * 1.24)); assert.equal(w.chain, 2);
  for (let i = 0; i < 12; i += 1) { place(w, 'scarab', 0, 0); w.completeCircuit(box(2), { x: 0, z: 0 }, false); }
  assert.equal(w.chain, CHAIN.max);
  hold(w, [[0, 0, CHAIN.window + 0.1]]); assert.equal(w.chain, 1);
});
test('an enemy on the drawn line counts, one clearly outside does not', () => {
  const w = quietWorld();
  place(w, 'scarab', 2.1, 0); place(w, 'scarab', 2.6, 0);
  w.completeCircuit(box(2), { x: 0, z: 0 }, false);
  assert.equal(w.stats.captured, 1);
});
test('a shielded wisp is not captured; an open one is', () => {
  const w = quietWorld(); const f = place(w, 'wisp', 0, 0, { stun: 0, state: 'shut' });
  w.completeCircuit(box(2), { x: 0, z: 0 }, false); assert.equal(w.stats.captured, 0); assert.equal(seen(w, 'deflect').length, 1);
  f.state = 'open'; w.completeCircuit(box(2), { x: 0, z: 0 }, false); assert.equal(w.stats.captured, 1);
});
test('a mine spoils the capture and the chain but costs no integrity', () => {
  const w = quietWorld(); w.chain = 4;
  place(w, 'mine', 0.5, 0, { age: MINE.arm + 1 }); const f = place(w, 'scarab', 0, 0);
  w.completeCircuit(box(2), { x: 0, z: 0 }, false);
  assert.equal(w.score, 0); assert.equal(w.chain, 1); assert.ok(!f.gone); assert.equal(w.kilo.integrity, PLAYER.integrity); assert.equal(seen(w, 'spoiled').length, 1);
});
test('a relay needs captured enemies, restores once and pays once', () => {
  const w = quietWorld(), r = w.relays[1], around = () => w.completeCircuit(box(2, r.x, r.z), { x: r.x, z: r.z }, false);
  around(); assert.equal(r.cells, 0, 'an empty loop does not charge it');
  for (let i = 0; i < RELAY.cells; i += 1) { place(w, 'scarab', r.x, r.z); around(); }
  assert.ok(r.live); assert.equal(w.tally.relays, REWARD.relay);
  place(w, 'scarab', r.x, r.z); around(); assert.equal(w.tally.relays, REWARD.relay); assert.equal(seen(w, 'relay').length, 1);
});
test('crossing one live wire twice closes a circuit through it; a dead wire does nothing', () => {
  for (const live of [true, false]) {
    const w = quietWorld(), r = w.relays[0]; r.live = live; // the wire runs from the star to (0, -6.1)
    w.kilo.x = -0.6; w.kilo.z = -4.6; w.restartTrail(-0.6, -4.6); place(w, 'scarab', 1.2, -3.2);
    hold(w, [[1, 0, 0.42], [0, 1, 0.36], [-1, 0, 0.42]]);
    assert.equal(w.stats.captured, live ? 1 : 0); assert.equal(w.stats.wireCircuits, live ? 1 : 0);
  }
});
test('two different live wires close through the star', () => {
  const w = quietWorld(); w.relays.forEach((r) => { r.live = true; });
  w.kilo.x = 1; w.kilo.z = 3.4; w.restartTrail(1, 3.4); place(w, 'scarab', 1.4, -1.2);
  w.kilo.x = 4.4; w.kilo.z = 3.4; w.restartTrail(4.4, 3.4);
  hold(w, [[0, -1, 0.95], [-1, -1, 0.3], [-1, 0, 0.6]]);
  assert.equal(w.stats.captured, 1); assert.ok(w.stats.wireCircuits >= 1);
});
test('a sever cuts only the older part of the trail', () => {
  const w = quietWorld(); hold(w, [[1, 0, 0.6]]);
  const before = w.trail.length; w.severTrail(3, { id: 1 });
  assert.equal(w.trail.length, before - 4); assert.equal(w.kilo.integrity, PLAYER.integrity);
});
test('several enemies touching KILO at once cost one segment, then mercy holds', () => {
  const w = quietWorld(); w.chain = 3;
  for (let i = 0; i < 4; i += 1) place(w, 'scarab', w.kilo.x, w.kilo.z, { stun: 0, swarm: { x: 0, z: 0, spread: 1 }, slot: 0 });
  w.step(STEP, 0, 0); assert.equal(w.kilo.integrity, PLAYER.integrity - 1); assert.equal(w.chain, 1);
  hold(w, [[0, 0, PLAYER.mercy - 0.1]]); assert.equal(w.kilo.integrity, PLAYER.integrity - 1);
});
test('the guardian is only hurt while open, and falls to several circuits', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian; const hit = () => { g.recoil = 0; w.completeCircuit(box(3), { x: 0, z: 0 }, false); };
  g.state = 'charge'; hit(); assert.equal(g.health, 6);
  g.state = 'open'; let hits = 0; while (w.guardian) { hit(); hits += 1; } assert.equal(hits, 6); assert.equal(w.tally.guardian, REWARD.guardian);
});
test('ignition needs three relays and a fallen guardian, happens once, and doubles what follows', () => {
  const w = quietWorld(); w.relays.forEach((r) => { r.live = true; });
  w.completeCircuit(box(3), { x: 0, z: 0 }, false); assert.ok(!w.ignited);
  w.guardianDown = true; w.completeCircuit(box(3), { x: 0, z: 0 }, false); assert.ok(w.ignited);
  w.completeCircuit(box(3), { x: 0, z: 0 }, false); assert.equal(w.tally.ignition, REWARD.ignition);
  const before = w.score; w.chain = 1; place(w, 'scarab', 0, 0); w.completeCircuit(box(3), { x: 0, z: 0 }, false); assert.equal(w.score - before, 200);
});
test('a full run lasts sixty seconds and pays the survival bonuses', () => {
  const hiding = quietWorld(); hold(hiding, [[0, 0, RUN_SECONDS + 1]]);
  assert.ok(hiding.survived); assert.equal(hiding.score, REWARD.survive, 'no flawless bonus for a run that restored nothing');
  const w = quietWorld(); w.relays[0].live = true; hold(w, [[0, 0, RUN_SECONDS + 1]]);
  assert.ok(w.over && w.survived); assert.equal(w.time, RUN_SECONDS); assert.equal(w.score, REWARD.survive + REWARD.flawless);
  const { score } = w; w.step(STEP, 1, 0); assert.equal(w.score, score, 'nothing moves after the end');
});
for (const half of [0, 1]) {
  test(`whole automated runs keep every invariant (set ${half + 1})`, () => {
    for (let seed = 1 + half * 4; seed <= 4 + half * 4; seed += 1) {
      const w = new ForgeWorld(seed), p = new Autopilot(seed % 2 ? SKILL.regular : SKILL.novice, seed);
      let last = 0;
      while (!w.over) {
        const d = p.decide(w, STEP); w.step(STEP, d.x, d.z);
        assert.ok(w.score >= last); last = w.score;
        assert.ok(Number.isFinite(w.kilo.x) && Math.hypot(w.kilo.x, w.kilo.z) <= ARENA_RADIUS);
        assert.ok(w.chain >= 1 && w.chain <= CHAIN.max && w.kilo.integrity >= 0 && w.kilo.integrity <= PLAYER.integrity);
        for (const e of w.events) if (e.type === 'spawn' && w.time > 1) assert.ok(Math.hypot(e.x - w.kilo.x, e.z - w.kilo.z) > 2.6, `spawned on KILO at ${w.time}`);
        for (const f of w.foes) assert.ok(Math.hypot(f.x, f.z) <= ARENA_RADIUS + 0.5 || f.age < SPAWN.warp);
        w.events.length = 0;
      }
      const sum = Object.values(w.tally).reduce((a, b) => a + b, 0);
      assert.equal(sum, w.score, 'the breakdown adds up to the score');
    }
  });
}

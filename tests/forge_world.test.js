import test from 'node:test';
import assert from 'node:assert/strict';
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { CONDUITS, route } from '../game/src/circuit_network.js';
import { makeFoe } from '../game/src/foe_minds.js';
import { ARENA_RADIUS, CHAIN, CONDUIT, ECLIPSE, MINE, PLAYER, RELAY, REWARD, RUN_SECONDS, SPAWN, STEP, TRAIL } from '../game/src/forge_rules.js';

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
test('a group pays more than its machines one by one, and only a group raises the combo', () => {
  const w = quietWorld(), take = (kinds) => { for (const kind of kinds) place(w, kind, 0, 0); w.completeCircuit(box(2), { x: 0, z: 0 }); };
  take(['scarab', 'scarab', 'stinger']);
  assert.equal(w.score, 400 * 2, 'three machines: twice their worth'); assert.equal(w.chain, 2);
  take(['scarab']); assert.equal(w.score, 800 + 100 * 2); assert.equal(w.chain, 2, 'a single keeps the combo but does not raise it');
  for (let i = 0; i < 12; i += 1) take(['scarab', 'scarab', 'scarab']);
  assert.equal(w.chain, CHAIN.max);
  hold(w, [[0, 0, CHAIN.window + 0.1]]); assert.equal(w.chain, 1);
});
test('an enemy on the drawn line counts, one clearly outside does not', () => {
  const w = quietWorld();
  place(w, 'scarab', 2.1, 0); place(w, 'scarab', 2.6, 0);
  w.completeCircuit(box(2), { x: 0, z: 0 });
  assert.equal(w.stats.captured, 1);
});
test('a shielded wisp is not captured; an open one is', () => {
  const w = quietWorld(); const f = place(w, 'wisp', 0, 0, { stun: 0, state: 'shut' });
  w.completeCircuit(box(2), { x: 0, z: 0 }); assert.equal(w.stats.captured, 0); assert.equal(seen(w, 'deflect').length, 1);
  f.state = 'open'; w.completeCircuit(box(2), { x: 0, z: 0 }); assert.equal(w.stats.captured, 1);
});
test('a mine spoils the capture and the chain but costs no integrity', () => {
  const w = quietWorld(); w.chain = 4;
  place(w, 'mine', 0.5, 0, { age: MINE.arm + 1 }); const f = place(w, 'scarab', 0, 0);
  w.completeCircuit(box(2), { x: 0, z: 0 });
  assert.equal(w.score, 0); assert.equal(w.chain, 1); assert.ok(!f.gone); assert.equal(w.kilo.integrity, PLAYER.integrity); assert.equal(seen(w, 'spoiled').length, 1);
});
test('a relay needs captured enemies, restores once and pays once', () => {
  const w = quietWorld(), r = w.relays[1], around = () => w.completeCircuit(box(2, r.x, r.z), { x: r.x, z: r.z });
  around(); assert.equal(r.cells, 0, 'an empty loop does not charge it');
  for (let i = 0; i < RELAY.cells; i += 1) { place(w, 'scarab', r.x, r.z); around(); }
  assert.ok(r.live); assert.equal(w.tally.relays, REWARD.relay);
  place(w, 'scarab', r.x, r.z); around(); assert.equal(w.tally.relays, REWARD.relay); assert.equal(seen(w, 'relay').length, 1);
});
test('crossing one live conduit twice closes a circuit through it; a dead one does nothing', () => {
  for (const live of [true, false]) {
    const w = quietWorld(), r = w.relays[0]; r.live = live; // the conduit runs from the star to (0, -5.5)
    w.kilo.x = -0.6; w.kilo.z = -4.3; w.restartTrail(-0.6, -4.3); place(w, 'scarab', 1.2, -3.2);
    hold(w, [[1, 0, 0.42]]); assert.equal(w.anchors.length, live ? 1 : 0); assert.equal(seen(w, 'anchor').length, live ? 1 : 0);
    hold(w, [[0, 1, 0.3], [-1, 0, 0.42]]);
    assert.equal(w.stats.captured, live ? 1 : 0); assert.equal(w.stats.living, live ? 1 : 0);
    if (live) { assert.equal(w.score, 100, 'the gold pays extra only for a group'); assert.equal(w.anchors.length, 1, 'the closing crossing ties the next line'); }
  }
});
test('two different live conduits close through the star, and are worth more', () => {
  const w = quietWorld(); w.relays[0].live = w.relays[1].live = true;
  w.kilo.x = -0.5; w.kilo.z = -3; w.restartTrail(-0.5, -3); for (let i = 0; i < CONDUIT.group; i += 1) place(w, 'scarab', 1.6, -1.2);
  hold(w, [[1, 0, 0.5], [0, 1, 0.8]]);
  assert.equal(w.stats.captured, 3); assert.equal(w.tally.captures, 300 * 2 * CONDUIT.power[2]);
  assert.deepEqual(seen(w, 'circuit')[0].via, [0, 1]);
});
test('going back and forth over a conduit with nothing in between earns nothing', () => {
  const w = quietWorld(); w.relays[0].live = true; w.kilo.x = -1.5; w.kilo.z = -3; w.restartTrail(-1.5, -3);
  for (let i = 0; i < 12; i += 1) hold(w, [[i % 2 ? -1 : 1, i % 4 < 2 ? 0.4 : -0.4, 0.4]]);
  assert.equal(w.score, 0); assert.equal(w.chain, 1); assert.equal(w.stats.circuits, 0);
});
test('line tied to a live conduit outlasts loose line, then lets go', () => {
  const w = quietWorld(); w.relays[0].live = true; w.kilo.x = -1; w.kilo.z = -3; w.restartTrail(-1, -3);
  hold(w, [[1, 0, 0.5], [0, 0, TRAIL.life + 0.5]]);
  assert.ok(w.trail.length > 2 && w.trail.every((p) => p.s >= w.anchors[0].s), 'only the tied part is left');
  hold(w, [[0, 0, CONDUIT.hold - TRAIL.life]]); assert.equal(w.anchors.length, 0); assert.ok(w.trail.length <= 1); assert.equal(seen(w, 'anchorLost').length, 1);
});
test('a small empty loop does not cost the rest of the line', () => {
  const w = quietWorld(); w.kilo.x = -4; w.kilo.z = 3; w.restartTrail(-4, 3);
  hold(w, [[1, 0, 0.8]]); const before = w.trail.length;
  hold(w, [[0, -1, 0.25], [-1, 0, 0.25], [0, 1, 0.4]]);
  assert.equal(seen(w, 'circuit').length, 0); assert.ok(w.trail.length > before / 2); assert.equal(w.trail[0].x, -4);
});
test('a Living Circuit feeds the nearest dormant relay; a plain loop has to go round it', () => {
  const w = quietWorld(); w.relays[0].live = true;
  place(w, 'scarab', 0, 0); w.completeCircuit(box(2), { x: 1, z: 1 }); assert.ok(w.relays.every((r) => r.live || r.cells === 0));
  place(w, 'scarab', 0, 0); w.completeCircuit(box(2), { x: 1, z: 1 }, [0]); assert.equal(w.relays[1].cells, 1);
});
test('the preview marks exactly what a clean finish then catches', () => {
  const w = quietWorld(); w.kilo.x = -1.6; w.kilo.z = 1.6; w.restartTrail(-1.6, 1.6);
  const inside = place(w, 'scarab', 0, 0); place(w, 'scarab', 4.5, 0);
  hold(w, [[1, 0, 0.42], [0, -1, 0.42], [-1, 0, 0.42]]); assert.deepEqual(w.preview()?.held, [inside.id]);
  hold(w, [[0, 1, 0.6]]); assert.equal(w.stats.captured, 1); assert.ok(inside.gone); assert.equal(w.preview(), null);
});
test('coming back to line that has just run out is explained', () => {
  const w = quietWorld(); w.kilo.x = -2; w.kilo.z = 1.5; w.restartTrail(-2, 1.5); place(w, 'scarab', 0, 0);
  hold(w, [[1, 0, 0.5], [0, -1, 0.4], [-1, 0, 0.35], [0, 0, TRAIL.life - 1.4], [0, 1, 0.6]]);
  assert.equal(w.stats.captured, 0); assert.equal(seen(w, 'late').length, 1);
});
test('a sever cuts only the older part of the trail', () => {
  const w = quietWorld(); hold(w, [[1, 0, 0.6]]);
  const before = w.trail.length; w.severTrail(3, { id: 1 });
  assert.equal(w.trail.length, before - 4); assert.equal(w.kilo.integrity, PLAYER.integrity);
});
test('several enemies touching KILO at once cost one segment, then mercy holds', () => {
  const w = quietWorld(); w.chain = 3;
  for (let i = 0; i < 4; i += 1) place(w, 'stinger', w.kilo.x, w.kilo.z, { stun: 0 });
  w.step(STEP, 0, 0); assert.equal(w.kilo.integrity, PLAYER.integrity - 1); assert.equal(w.chain, 1);
  hold(w, [[0, 0, PLAYER.mercy - 0.1]]); assert.equal(w.kilo.integrity, PLAYER.integrity - 1);
});
test('only a live sting and an armed mine hurt; every other machine is shoved aside', () => {
  const touch = (kind, extra) => { const w = quietWorld(); const f = place(w, kind, w.kilo.x + 0.2, w.kilo.z, { stun: 0, swarm: { x: 0, z: 0, spread: 1 }, slot: 0, ...extra }); w.step(STEP, 0, 0); return { lost: PLAYER.integrity - w.kilo.integrity, moved: f.vx > 1, bump: seen(w, 'bump').length }; };
  for (const [kind, extra] of [['scarab'], ['sever'], ['wisp', { state: 'open' }], ['stinger', { state: 'rest' }]]) { const r = touch(kind, extra); assert.equal(r.lost, 0, kind); assert.ok(r.moved && r.bump === 1, kind); }
  for (const [kind, extra] of [['stinger', { state: 'aim' }], ['stinger', { state: 'dash', aim: 0 }], ['mine', { age: MINE.arm + 0.1 }]]) assert.equal(touch(kind, extra).lost, 1, kind);
});
test('a dash bowls scarabs over; a star that burns cannot be lost', () => {
  const w = quietWorld(), bug = place(w, 'scarab', 5, 0, { stun: 0, swarm: { x: 5, z: 0, spread: 0.1 }, slot: 0 });
  place(w, 'stinger', 3, 0, { stun: 0, state: 'dash', aim: Math.PI / 2 }); hold(w, [[0, 0, 0.25]]);
  assert.ok(bug.stun > 1); assert.equal(seen(w, 'bowled').length, 1);
  w.ignited = true; place(w, 'mine', w.kilo.x, w.kilo.z, { age: 5, stun: 0 }); hold(w, [[0, 0, 0.1]]); assert.equal(w.kilo.integrity, PLAYER.integrity);
});
test('a conduit that has just lent a side is dark until it refills', () => {
  const w = quietWorld(); w.relays[0].live = true; assert.ok(w.conduits.some((c) => c.id === 0));
  w.spent[0] = w.time + CONDUIT.refill; assert.ok(!w.conduits.some((c) => c.id === 0));
  hold(w, [[0, 0, CONDUIT.refill + 0.05]]); assert.ok(w.conduits.some((c) => c.id === 0));
});
test('the guardian is only hurt while open, and harder by a Living Circuit', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian, hit = (via) => { g.recoil = 0; w.completeCircuit(box(3, g.x, g.z), { x: 0, z: 0 }, via); };
  g.state = 'charge'; hit(); assert.equal(g.health, ECLIPSE.health);
  g.state = 'open'; hit(); assert.equal(g.health, ECLIPSE.health - ECLIPSE.loop[0]); hit([0]); assert.equal(g.health, ECLIPSE.health - ECLIPSE.loop[0] - ECLIPSE.loop[1]);
  while (w.guardian) hit(); assert.equal(w.tally.guardian, REWARD.guardian);
});
test('one loop can restore the last relay and hold a guardian on its last layer: the relay breaks it, once', () => {
  const w = quietWorld(); w.relays[0].live = w.relays[1].live = true; w.relays[2].cells = RELAY.cells - 1; w.summonGuardian();
  const g = w.guardian; g.state = 'open'; g.health = 1; place(w, 'scarab', g.x, g.z + 1.5);
  w.completeCircuit(box(3, g.x, g.z), { x: g.x, z: g.z }, [0]); assert.ok(w.guardianDown); assert.equal(w.tally.guardian, REWARD.guardian);
});
test('the network KILO rebuilt strikes the guardian as it lands and knocks it open', () => {
  for (const live of [0, 2, 3]) {
    const w = quietWorld(); w.relays.forEach((r, i) => { r.live = i < live; }); w.kilo.z = 6; w.summonGuardian(); const g = w.guardian;
    assert.equal(g.health, ECLIPSE.health); while (g.state === 'arrive') w.step(1 / 120, 0, 0);
    assert.equal(g.health, ECLIPSE.health - live); assert.equal(g.state, live > 0 ? 'open' : 'charge');
  }
});
test('the guardian is solid: KILO slides round it unhurt, and is hurt only by its strikes', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian; g.state = 'open'; g.clock = -99; w.kilo.x = g.x; w.kilo.z = g.z + 4;
  hold(w, [[0, -1, 1]]); assert.ok(Math.hypot(w.kilo.x - g.x, w.kilo.z - g.z) >= ECLIPSE.radius); assert.equal(w.stats.hits, 0);
});
test('two live neighbours are joined by an arc, and crossing it twice closes a loop outside the ring', () => {
  for (const both of [true, false]) {
    const w = quietWorld(); w.relays[1].live = true; w.relays[2].live = both; // the arc runs through (0, 5.5)
    w.kilo.x = -1.2; w.kilo.z = 4.6; w.restartTrail(-1.2, 4.6); place(w, 'scarab', 0, 6.4);
    hold(w, [[0, 1, 0.32], [1, 0, 0.32], [0, -1, 0.36]]);
    assert.equal(w.stats.captured, both ? 1 : 0); if (both) assert.deepEqual(seen(w, 'circuit')[0].via, [4]);
  }
});
test('light takes the shortest way through the network', () => {
  const [, spoke1, , , arc] = CONDUITS, corners = (a, b) => route(a, b).map((p) => [+p.x.toFixed(2), +p.z.toFixed(2)]), r1 = [4.76, 2.75];
  assert.deepEqual(corners({ conduit: spoke1, s: 2 }, { conduit: spoke1, s: 5 }), []);
  assert.deepEqual(corners({ conduit: CONDUITS[0], s: 2 }, { conduit: spoke1, s: 2 }), [[0, 0]], 'through the star');
  assert.deepEqual(corners({ conduit: spoke1, s: 4 }, { conduit: arc, s: 0.5 }), [r1], 'through the relay they share');
  assert.ok(route({ conduit: arc, s: 2 }, { conduit: arc, s: 9 }).every((p) => Math.abs(Math.hypot(p.x, p.z) - RELAY.orbit) < 0.01), 'along the arc');
});
test('SOLAR throws machines clear and dazes them; it catches nothing by itself', () => {
  const w = quietWorld(); w.relays[0].live = true; const f = place(w, 'scarab', 0.8, -3, { stun: 0, swarm: { x: 0, z: -3, spread: 0 }, slot: 0 }); w.kilo.x = -0.5; w.kilo.z = -3; w.restartTrail(-0.5, -3);
  hold(w, [[1, 0, 0.12]]); assert.ok(f.stun > 1 && f.vx > 0); assert.equal(w.stats.captured, 0); assert.equal(seen(w, 'answer').length, 1);
  hold(w, [[-1, 0, 0.5], [1, 0, 0.5]]); assert.equal(seen(w, 'answer').length, 1, 'then it has to charge again');
});
test('GRAVITY gathers scattered machines into one small loop', () => {
  const caught = (relays) => {
    const w = new ForgeWorld(3, { relays }); w.foes = []; w.swarms = []; w.direct = () => {}; w.relays[1].live = true;
    for (let i = 0; i < 6; i += 1) { const a = i * 1.05, x = 1.7 + Math.cos(a) * 3.2, z = 3 + Math.sin(a) * 3.2; w.foes.push(makeFoe(w, 'scarab', x, z, { age: 5, swarm: w.swarms[w.swarms.push({ x, z, tx: x, tz: z, wait: 99, spread: 0 }) - 1], slot: 0 })); }
    w.kilo.x = 2.4; w.kilo.z = 0.6; w.restartTrail(2.4, 0.6); hold(w, [[0, 1, 0.2]]); w.kilo.x = -6; w.kilo.z = -4; hold(w, [[0, 0, 2.8]]); // step away and let it work
    const at = seen(w, 'answer')[0]; return w.foes.filter((f) => Math.hypot(f.x - at.x, f.z - at.z) < 2.2).length;
  };
  assert.ok(caught([1]) >= 5, `${caught([1])}`); assert.ok(caught([]) <= 1, `${caught([])}`);
});
test('TEMPEST slows machines and nothing else', () => {
  const run = (relays) => { const w = quietWorld(); w.options.relays = relays; w.fields = relays.length ? [{ kind: 'tempest', x: 0, z: 0, until: 99 }] : []; const f = place(w, 'stinger', 0, 0, { stun: 0, state: 'dash', aim: 0 }), z0 = f.z; w.kilo.z = -8; const k0 = w.kilo.x; hold(w, [[1, 0, 0.2]]); return [f.z - z0, w.kilo.x - k0]; };
  const [slow, still] = [run([2]), run([])]; assert.ok(slow[0] < still[0] * 0.5); assert.equal(slow[1], still[1]);
});
test('the relays fight ECLIPSE each in their own way, and none of them can finish it', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian; g.state = 'charge';
  w.answerGuardian('solar'); assert.equal(g.health, ECLIPSE.health - 1); g.health = 1; w.answerGuardian('solar'); assert.equal(g.health, 1);
  w.answerGuardian('gravity'); assert.equal(g.state, 'open'); w.answerGuardian('tempest'); const { clock } = g; hold(w, [[0, 0, 0.5]]); assert.ok(g.clock - clock < 0.25);
});
test('a loop tears off one layer, then ECLIPSE breaks away; its strike shorts the arcs it crosses', () => {
  const w = quietWorld(); w.relays.forEach((r) => { r.live = true; }); w.summonGuardian(); const g = w.guardian; g.state = 'open';
  w.completeCircuit(box(3, g.x, g.z), { x: 0, z: 0 }); hold(w, [[0, 0, ECLIPSE.slip + 0.05]]); assert.equal(g.state, 'glide');
  assert.equal(w.conduits.length, 6); hold(w, [[0, 0, ECLIPSE.glide + ECLIPSE.telegraph + 0.1]]); assert.equal(g.state, 'strike'); assert.ok(w.conduits.length < 6);
  hold(w, [[0, 0, ECLIPSE.short + 0.1]]); assert.equal(w.conduits.length, 6);
});
test('scarabs do not walk over the drawn line', () => {
  const w = quietWorld(); w.kilo.x = 5; w.kilo.z = 5; w.restartTrail(-3, 0); for (let i = 1; i < 40; i += 1) w.pushTrailPoint(-3 + i * 0.16, 0);
  const swarm = { x: 0, z: -3, tx: 0, tz: -3, wait: 99, spread: 0 }; w.swarms.push(swarm); const f = place(w, 'scarab', 0, 2, { stun: 0, swarm, slot: 0 });
  hold(w, [[0, 0, 2.5]]); assert.ok(f.z > 0);
});
test('ignition needs three relays and a fallen guardian, happens once, and doubles what follows', () => {
  const w = quietWorld(); w.relays.forEach((r) => { r.live = true; });
  w.completeCircuit(box(3), { x: 0, z: 0 }); assert.ok(!w.ignited);
  w.guardianDown = true; w.completeCircuit(box(3), { x: 0, z: 0 }); assert.ok(w.ignited);
  w.completeCircuit(box(3), { x: 0, z: 0 }); assert.equal(w.tally.ignition, REWARD.ignition);
  const before = w.score; w.chain = 1; place(w, 'scarab', 0, 0); w.completeCircuit(box(3), { x: 0, z: 0 }); assert.equal(w.score - before, 200);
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

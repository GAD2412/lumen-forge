import test from 'node:test';
import assert from 'node:assert/strict';
import { ForgeWorld } from '../game/src/forge_world.js';
import { Autopilot, SKILL } from '../game/src/autopilot.js';
import { onGate } from '../game/src/golden_gates.js';
import { makeFoe } from '../game/src/foe_minds.js';
import { ARENA_RADIUS, CHAIN, ECLIPSE, GATE, HERD, PLAYER, RANKS, REWARD, RUN_SECONDS, SPAWN, STEP, TRAIL } from '../game/src/forge_rules.js';

/** A world with nobody in it and a director that never sends anyone. */
function quietWorld() {
  const w = new ForgeWorld(3);
  w.foes = []; w.herds = []; w.direct = () => {}; w.events = [];
  return w;
}
const place = (w, kind, x, z, extra) => { const f = makeFoe(w, kind, x, z, { age: 5, stun: 99, slot: 0, herd: { x, z, tx: x, tz: z, wait: 99, spread: 0 }, ...extra }); w.foes.push(f); return f; };
const box = (r, x = 0, z = 0) => [{ x: x - r, z: z - r }, { x: x + r, z: z - r }, { x: x + r, z: z + r }, { x: x - r, z: z + r }];
const seen = (w, type) => w.events.filter((e) => e.type === type);
/** Hold directions for a while: [[ix, iz, seconds], ...] */
const hold = (w, moves) => { for (const [x, z, s] of moves) for (let i = 0; i < Math.round(s / STEP); i += 1) w.step(STEP, x, z); };
/** KILO at (x, z) with a fresh line. */
const at = (w, x, z) => { w.kilo.x = x; w.kilo.z = z; w.restartTrail(x, z); return w; };
const raise = (w, ...ids) => { for (const i of ids) { w.docks[i].live = true; w.docks[i].cells = GATE.cells; } };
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
  take(['scarab', 'scarab', 'scarab']);
  assert.equal(w.tally.captures, 300 * 2, 'three bugs: twice their worth'); assert.equal(w.chain, 2);
  take(['scarab']); assert.equal(w.tally.captures, 600 + 100 * 2); assert.equal(w.chain, 2, 'a single keeps the combo but does not raise it');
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
test('a small empty loop does not cost the rest of the line', () => {
  const w = quietWorld(); w.kilo.x = -4; w.kilo.z = 3; w.restartTrail(-4, 3);
  hold(w, [[1, 0, 0.8]]); const before = w.trail.length;
  hold(w, [[0, -1, 0.25], [-1, 0, 0.25], [0, 1, 0.4]]);
  assert.equal(seen(w, 'circuit').length, 0); assert.ok(w.trail.length > before / 2); assert.equal(w.trail[0].x, -4);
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
test('several enemies touching KILO at once cost one segment, then mercy holds', () => {
  const w = quietWorld(); w.chain = 3;
  for (let i = 0; i < 4; i += 1) place(w, 'stinger', w.kilo.x, w.kilo.z, { stun: 0 });
  w.step(STEP, 0, 0); assert.equal(w.kilo.integrity, PLAYER.integrity - 1); assert.equal(w.chain, 1);
  hold(w, [[0, 0, PLAYER.mercy - 0.1]]); assert.equal(w.kilo.integrity, PLAYER.integrity - 1);
});
test('flying the whole ring again and again catches nothing: no lap closes', () => {
  for (const radius of [4.6, 5, 5.4]) {
    const w = new ForgeWorld(9);
    while (!w.over) { const { x, z } = w.kilo, d = Math.hypot(x, z) || 1, pull = (radius - d) * 0.8, a = Math.round(Math.atan2(x / d + (z / d) * pull, -z / d + (x / d) * pull) / (Math.PI / 4)) * (Math.PI / 4); w.step(STEP, Math.round(Math.cos(a)), Math.round(Math.sin(a))); }
    assert.equal(w.stats.captured, 0);
  }
});
test('catches fill the nearest dormant gate; one loop raises one gate, once, and pays once', () => {
  const w = quietWorld(), d = w.docks[1], take = (n) => { for (let i = 0; i < n; i += 1) place(w, 'scarab', d.x, d.z); w.completeCircuit(box(2, d.x, d.z), { x: d.x, z: d.z }); };
  w.completeCircuit(box(2, d.x, d.z), { x: d.x, z: d.z }); assert.equal(d.cells, 0, 'an empty loop feeds nothing');
  take(GATE.cells * 2); assert.ok(d.live); assert.equal(w.powered, 1); assert.equal(w.tally.gates, REWARD.gate); assert.equal(seen(w, 'gate').length, 1);
  assert.equal(w.docks.reduce((n, o) => n + (o.live ? 0 : o.cells), 0), GATE.cells - 1, 'what is left over goes on to the next');
});
test('out through a gate and back through the same one closes on gold and pays double; a dormant gate does nothing', () => {
  for (const live of [true, false]) {
    const w = at(quietWorld(), -0.6, -5.6); if (live) raise(w, 0); // gate 0 runs from the star straight up the screen
    place(w, 'scarab', 1.2, -4.2);
    hold(w, [[1, 0, 0.42]]); assert.equal(w.anchors.length, live ? 1 : 0);
    hold(w, [[0, 1, 0.36], [-1, 0, 0.45]]);
    assert.equal(w.stats.captured, live ? 1 : 0); assert.equal(w.stats.golden, live ? 1 : 0); assert.equal(w.tally.captures, live ? 100 * GATE.power : 0);
    if (live) { assert.ok(!w.gates.includes(0), 'then it is dark for a moment'); hold(w, [[0, 0, GATE.refill + 0.1]]); assert.ok(w.gates.includes(0)); }
  }
});
test('two different gates close nothing between them', () => {
  const w = at(quietWorld(), -0.5, -3.5); raise(w, 0, 1); place(w, 'scarab', 1.8, -1.4);
  hold(w, [[1, 0, 0.6], [0, 1, 0.8]]); assert.ok(w.anchors.length >= 2); assert.equal(w.stats.captured, 0);
});
test('weaving over a gate with nothing in between earns nothing', () => {
  const w = at(quietWorld(), -1.5, -3); raise(w, 0);
  for (let i = 0; i < 12; i += 1) hold(w, [[i % 2 ? -1 : 1, i % 4 < 2 ? 0.4 : -0.4, 0.4]]);
  assert.equal(w.score, 0); assert.equal(w.chain, 1); assert.equal(w.stats.circuits, 0);
});
test('line tied to a gate outlasts loose line, then lets go', () => {
  const w = at(quietWorld(), -1, -3); raise(w, 0);
  hold(w, [[1, 0, 0.5], [0, 0, TRAIL.life + 0.3]]); assert.ok(w.trail.length > 2 && w.trail.every((p) => p.s >= w.anchors[0].s), 'only the tied part is left');
  hold(w, [[0, 0, GATE.hold - TRAIL.life]]); assert.equal(w.anchors.length, 0); assert.ok(w.trail.length <= 1); assert.equal(seen(w, 'anchorLost').length, 1);
});
test('only a live sting hurts; every bug is shoved aside', () => {
  const touch = (kind, extra) => { const w = quietWorld(); const f = place(w, kind, w.kilo.x + 0.2, w.kilo.z, { stun: 0, ...extra }); w.step(STEP, 0, 0); return { lost: PLAYER.integrity - w.kilo.integrity, moved: f.vx > 1, bump: seen(w, 'bump').length }; };
  for (const [kind, extra] of [['scarab'], ['goldie'], ['stinger', { state: 'rest' }]]) { const r = touch(kind, extra); assert.equal(r.lost, 0, kind); assert.ok(r.moved && r.bump === 1, kind); }
  for (const extra of [{ state: 'roam' }, { state: 'aim' }, { state: 'dash', aim: 0 }]) assert.equal(touch('stinger', extra).lost, 1);
});
test('a herd runs from KILO together, and keeps off the dark star', () => {
  const w = at(quietWorld(), 5.2, -2.6), herd = { x: 5.2, z: 0, tx: 5.2, tz: 0, wait: 99, spread: 0.6 }; w.herds.push(herd);
  const bugs = [0, 1, 2].map((i) => place(w, 'scarab', 5.2 + (i - 1) * 0.9, 0, { stun: 0, herd, slot: i / 3 }));
  hold(w, [[0, 1, 0.45]]); const mean = bugs.reduce((n, b) => n + b.z / 3, 0); assert.ok(mean > 0.3, `${mean}`); assert.ok(bugs.every((b) => b.scare > 0.3), 'all of it as soon as one is scared');
  hold(w, [[-1, 0, 2]]); assert.ok(bugs.every((b) => Math.hypot(b.x, b.z) >= HERD.shun - 0.05 && Math.hypot(b.x, b.z) <= HERD.roam + 0.01));
});
test('bugs cross neither the drawn line nor a golden gate', () => {
  const w = at(quietWorld(), 0, 0); w.kilo.x = 0; w.kilo.z = -8; w.restartTrail(3, 3.5); for (let i = 1; i < 26; i += 1) w.pushTrailPoint(3 + i * 0.16, 3.5);
  const f = place(w, 'scarab', 4.5, 4.4, { stun: 0, herd: { x: 5, z: 1, tx: 5, tz: 1, wait: 99, spread: 0 } }); w.herds.push(f.herd); hold(w, [[0, 0, 2.5]]); assert.ok(f.z > 3.5);
  const v = quietWorld(); raise(v, 0); const b = place(v, 'scarab', 1.6, -4.6, { stun: 0, herd: { x: -3, z: -4.6, tx: -3, tz: -4.6, wait: 99, spread: 0 } }); v.herds.push(b.herd); v.kilo.z = 6; hold(v, [[0, 0, 3]]); assert.ok(b.x > 0.3, `${b.x}`);
});
test('a dash bowls bugs over; a star that burns cannot be lost', () => {
  const w = quietWorld(), bug = place(w, 'scarab', 5, 0, { stun: 0 });
  place(w, 'stinger', 3, 0, { stun: 0, state: 'dash', aim: Math.PI / 2 }); hold(w, [[0, 0, 0.25]]);
  assert.ok(bug.stun > 1); assert.equal(seen(w, 'bowled').length, 1);
  w.ignited = true; place(w, 'stinger', w.kilo.x, w.kilo.z, { stun: 0, state: 'aim' }); hold(w, [[0, 0, 0.1]]); assert.equal(w.kilo.integrity, PLAYER.integrity);
});
test('the guardian is only hurt while open, and harder on gold', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian, hit = (gate) => { g.recoil = 0; w.completeCircuit(box(3, g.x, g.z), { x: 0, z: 0 }, gate); };
  g.state = 'charge'; hit(); assert.equal(g.health, ECLIPSE.health); assert.equal(seen(w, 'deflect').length, 1);
  g.state = 'open'; hit(); assert.equal(g.health, ECLIPSE.health - ECLIPSE.loop[0]); hit(0); assert.equal(g.health, ECLIPSE.health - ECLIPSE.loop[0] - ECLIPSE.loop[1]);
  while (w.guardian) hit(); assert.equal(w.tally.guardian, REWARD.guardian);
});
test('one loop can raise the last gate and hold a guardian on its last layer: it breaks once and the run goes on', () => {
  for (const gate of [-1, 0]) for (const health of [1, 2, 3]) { // V3 froze here
    const w = quietWorld(); raise(w, 0, 1); w.docks[2].cells = GATE.cells - 1; w.summonGuardian();
    const g = w.guardian; g.state = 'open'; g.health = health; place(w, 'scarab', g.x, g.z + 1.5);
    w.completeCircuit(box(3, g.x, g.z), { x: g.x, z: g.z }, gate); assert.equal(w.powered, 3); assert.equal(w.guardianDown, health <= 1 + ECLIPSE.loop[gate + 1]);
    assert.equal(w.tally.guardian, w.guardianDown ? REWARD.guardian : 0); hold(w, [[1, 0, 1], [0, 1, 1]]); assert.ok(w.time > 1.9);
  }
});
test('the gates KILO raised strike the guardian as it lands and knock it open', () => {
  for (const live of [0, 2, 3]) {
    const w = quietWorld(); raise(w, ...[0, 1, 2].slice(0, live)); w.kilo.z = 6; w.summonGuardian(); const g = w.guardian;
    while (g.state === 'arrive') w.step(STEP, 0, 0);
    assert.equal(g.health, ECLIPSE.health - live); assert.equal(g.state, live > 0 ? 'open' : 'charge');
  }
});
test('the guardian is solid: KILO slides round it unhurt, and is hurt only by its strikes', () => {
  const w = quietWorld(); w.summonGuardian(); const g = w.guardian; g.state = 'open'; g.clock = -99; w.kilo.x = g.x; w.kilo.z = g.z + 4;
  hold(w, [[0, -1, 1]]); assert.ok(Math.hypot(w.kilo.x - g.x, w.kilo.z - g.z) >= ECLIPSE.radius); assert.equal(w.stats.hits, 0);
});
test('OVERDRIVE raises every gate for nothing, turns them, and they tear at ECLIPSE but never finish it', () => {
  const w = quietWorld(); w.kilo.x = 0; w.kilo.z = 0; w.time = ECLIPSE.overheat - 0.01; w.phase = 3; w.summonGuardian(); w.guardian.state = 'open'; w.guardian.health = 2; w.kilo.mercy = 99;
  hold(w, [[0, 0, 0.1]]); assert.equal(w.powered, 3); assert.equal(w.tally.gates, 0); assert.equal(w.stats.gates, 0); assert.equal(w.report().goals.gates, false);
  hold(w, [[0, 0, 8.5]]); assert.ok(w.turn > 2.5); assert.equal(w.guardian.health, 1); assert.ok(seen(w, 'guardianHit').every((e) => e.by === 'sweep'));
});
test('a gate that turns carries its tie and never throws KILO a loop', () => {
  const w = at(quietWorld(), -1, -3); raise(w, 0); hold(w, [[1, 0, 0.3]]); const [a] = w.anchors, was = w.tieAt(a); w.turn = 0.5;
  assert.deepEqual(w.tieAt(a), onGate(0, a.along, 0.5)); assert.notDeepEqual(w.tieAt(a), was);
  place(w, 'scarab', 0, -3); for (let i = 0; i < 200; i += 1) { w.turn += 0.02; w.step(STEP, 0, 0); } assert.equal(w.stats.captured, 0);
});
test('ignition needs only a fallen guardian and a loop round the star, happens once, and doubles what follows', () => {
  const w = quietWorld(); w.completeCircuit(box(3), { x: 0, z: 0 }); assert.ok(!w.ignited);
  w.guardianDown = true; w.completeCircuit(box(3), { x: 0, z: 0 }); assert.ok(w.ignited); assert.equal(w.outcome, null);
  w.completeCircuit(box(3), { x: 0, z: 0 }); assert.equal(w.tally.ignition, REWARD.ignition);
  const before = w.score; w.chain = 1; place(w, 'scarab', 0, 0); w.completeCircuit(box(3), { x: 0, z: 0 }); assert.equal(w.score - before, 200);
});
test('a full run lasts sixty seconds, pays the bonuses, and is won, survived or lost', () => {
  const hiding = quietWorld(); hiding.summonGuardian = () => {}; hold(hiding, [[0, 0, RUN_SECONDS + 1]]);
  assert.equal(hiding.outcome, 'survived'); assert.equal(hiding.score, REWARD.survive, 'no flawless bonus for a run that raised nothing');
  const w = quietWorld(); w.summonGuardian = () => {}; w.stats.gates = 1; w.ignited = true; hold(w, [[0, 0, RUN_SECONDS + 1]]);
  assert.equal(w.outcome, 'won'); assert.equal(w.time, RUN_SECONDS); assert.equal(w.score, REWARD.survive + REWARD.flawless);
  const { score } = w; w.step(STEP, 1, 0); assert.equal(w.score, score, 'nothing moves after the end');
  const l = quietWorld(); for (let i = 0; i < PLAYER.integrity; i += 1) { l.kilo.mercy = 0; l.hurtKilo({ kind: 'stinger' }); } assert.equal(l.outcome, 'looped');
  assert.ok(RANKS.every(([, from], i) => i === 0 || from < RANKS[i - 1][1]) && RANKS.at(-1)[1] === 0);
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

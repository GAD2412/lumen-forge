// What each creature wants, and how it warns before it acts. Movement only: damage and capture live in forge_world.js.
import { ARENA_RADIUS, BULL, BUMP, DOCK, FOES, GATE, HERD, RUN_SECONDS, SPAWN } from './forge_rules.js';
import { crossSegments } from './loop_geometry.js';
import { crossGates, fromGate, onGate } from './golden_gates.js';

const TAU = Math.PI * 2;
/** A [start, end] pair of numbers that changes evenly over the run. */
const over = ([a, b], world) => a + (b - a) * (world.time / RUN_SECONDS);

export function makeFoe(world, kind, x, z, extra = {}) {
  return {
    id: (world.nextId += 1), kind, x, z, vx: 0, vz: 0, face: world.random() * TAU,
    age: 0, stun: 0, scare: 0, state: 'roam', clock: 0, seed: world.random(), radius: FOES[kind].radius, ...extra,
  };
}

/** Ease a foe's velocity toward (wx, wz); a stunned foe only coasts to a stop. */
function steer(foe, wx, wz, grip, dt) {
  const k = 1 - Math.exp(-grip * dt);
  foe.vx += (wx - foe.vx) * k;
  foe.vz += (wz - foe.vz) * k;
  if (Math.hypot(foe.vx, foe.vz) > 0.25) turnTo(foe, Math.atan2(foe.vx, foe.vz), 9 * dt);
}

function turnTo(foe, angle, amount) {
  let d = (angle - foe.face) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  foe.face += Math.max(-amount, Math.min(amount, d));
}

const setState = (foe, state) => { foe.state = state; foe.clock = 0; };

/** Bodies keep a shell's width apart, so a herd reads as a count and not as a heap. */
function apart(world, foe, room = HERD.gap, force = 9) {
  let x = 0, z = 0;
  for (const other of world.foes) {
    if (other === foe) continue;
    const ox = foe.x - other.x, oz = foe.z - other.z, gap = Math.hypot(ox, oz);
    if (gap < room && gap > 0.001) { const push = ((room - gap) * force) / gap; x += ox * push; z += oz * push; }
  }
  return { x, z };
}

/** Once the bull is about, a calm bug grazes by itself: it takes a scare to bunch them. */
export function stray(world, foe) { foe.herd = { x: foe.x, z: foe.z, tx: foe.x, tz: foe.z, wait: 0.4 + world.random(), spread: 0 }; foe.slot = 0; world.herds.push(foe.herd); }

/** Bugs that the bull has frightened run to each other, bunch up and stay there shaking: nothing is easier to loop. */
function huddle(world, foe, dt) {
  foe.huddle -= dt; foe.scare = 1;
  if (foe.huddle <= 0) { stray(world, foe); return; }
  let x = 0, z = 0, n = 0;
  for (const f of world.foes) if (f.huddle > 0 && Math.hypot(f.x - foe.x, f.z - foe.z) < BULL.crowd) { x += f.x; z += f.z; n += 1; }
  if (n === 0) return;
  const r = Math.hypot(x, z) / n || 1, out = Math.max(1, BULL.bunch / r) / n, dx = x * out - foe.x, dz = z * out - foe.z, d = Math.hypot(dx, dz) || 1, run = BULL.flee * Math.min(1, d / 1.4), push = apart(world, foe, BULL.gap);
  steer(foe, (dx / d) * run + push.x, (dz / d) * run + push.z, HERD.grip, dt);
}

/** A herd runs straight away from KILO, all of it as soon as one is scared, so where he stands is where they do not go. */
function herdMind(world, foe, dt) {
  if (foe.huddle > 0) { huddle(world, foe, dt); return; }
  const { kilo } = world, { herd } = foe, { fear } = HERD, run = over(HERD.run, world);
  const kx = foe.x - kilo.x, kz = foe.z - kilo.z, near = Math.hypot(kx, kz) || 1, push = apart(world, foe), shy = herd.spread === 0 && foe.scare < 0.3 ? apart(world, foe, HERD.alone, 1) : null;
  if (shy) { const m = Math.hypot(shy.x, shy.z); if (m > 0.05) { const k = Math.min(HERD.shy, m * 2) / m; push.x += shy.x * k; push.z += shy.z * k; herd.x = herd.tx = foe.x; herd.z = herd.tz = foe.z; } }
  const alarm = Math.max(0, Math.min(1, (fear - near) / 1.2)) * Math.min(1, Math.hypot(kilo.vx, kilo.vz) / 4);
  foe.scare += (alarm - foe.scare) * (1 - Math.exp(-dt * (alarm > foe.scare ? 14 : 2.2)));
  herd.alarm = Math.max(herd.alarm ?? 0, foe.scare);
  const a = foe.slot * TAU + world.time * 0.4, tx = herd.x + Math.cos(a) * herd.spread, tz = herd.z + Math.sin(a) * herd.spread, dx = tx - foe.x, dz = tz - foe.z, d = Math.hypot(dx, dz) || 1;
  const calm = Math.min(HERD.pace * 1.4, d * 2.2) * (1 - foe.scare), panic = Math.max(foe.scare, near < fear + 1.6 ? herd.alarm * 0.6 : 0) * run;
  steer(foe, (dx / d) * calm + (kx / near) * panic + push.x, (dz / d) * calm + (kz / near) * panic + push.z, HERD.grip, dt);
}

/** A herd grazes round the ring away from KILO, or gathers in the light of a golden gate. One that has run settles where it stopped. */
export function moveHerds(world, dt) {
  for (const herd of world.herds) {
    herd.wait -= dt;
    const own = world.foes.filter((f) => f.herd === herd), x = own.reduce((n, f) => n + f.x, 0) / own.length, z = own.reduce((n, f) => n + f.z, 0) / own.length;
    herd.spread = own.length === 1 ? 0 : HERD.gap * (0.42 + own.length * 0.09);
    if (herd.alarm > 0.25) { herd.x = x; herd.z = z; herd.tx = x; herd.tz = z; herd.wait = Math.max(herd.wait, 1.1); }
    herd.alarm = Math.max(0, (herd.alarm ?? 0) - dt * 1.6);
    if (herd.wait <= 0) {
      herd.wait = 2.2 + world.random() * 1.6;
      const here = Math.atan2(herd.z, herd.x), lit = world.gatesUp;
      if (lit.length > 0 && world.random() < HERD.lure) {
        const p = onGate(lit[Math.floor(world.random() * lit.length)], 4.2), q = (world.random() < 0.5 ? 1 : -1) * 1.9, d = Math.hypot(p.x, p.z);
        herd.tx = p.x - (p.z / d) * q; herd.tz = p.z + (p.x / d) * q;
      } else for (let i = 0; i < 4; i += 1) {
        const a = here + (world.random() < 0.5 ? -1 : 1) * (0.4 + world.random() * 0.9), d = HERD.graze[0] + world.random() * (HERD.graze[1] - HERD.graze[0]);
        herd.tx = Math.cos(a) * d; herd.tz = Math.sin(a) * d;
        if (Math.hypot(herd.tx - world.kilo.x, herd.tz - world.kilo.z) > 4.5) break;
      }
    }
    const dx = herd.tx - herd.x, dz = herd.tz - herd.z, d = Math.hypot(dx, dz);
    if (d > 0.1) { herd.x += (dx / d) * Math.min(d, HERD.pace * dt); herd.z += (dz / d) * Math.min(d, HERD.pace * dt); }
  }
}

export function moveFoe(world, foe, dt) {
  foe.age += dt;
  if (foe.age < SPAWN.warp) return;
  if (foe.stun > 0) {
    foe.stun -= dt;
    const k = Math.exp(-3.2 * dt);
    foe.vx *= k; foe.vz *= k;
  } else {
    foe.clock += dt;
    herdMind(world, foe, dt);
  }
  const from = { x: foe.x, z: foe.z };
  foe.x += foe.vx * dt; foe.z += foe.vz * dt;
  keepOnFloor(world, foe, dt);
  if (foe.stun <= 0) fence(world, foe, from);
  blockedByGates(world, foe, from, dt);
}

/** The drawn line is a fence to a bug: it stops at it and turns back. */
function fence(world, foe, from) {
  const { trail } = world;
  for (let i = 0; i + 1 < trail.length; i += 1) {
    if (Math.abs(trail[i].x - foe.x) > 0.6 || Math.abs(trail[i].z - foe.z) > 0.6 || !crossSegments(from, foe, trail[i], trail[i + 1])) continue;
    foe.x = from.x; foe.z = from.z; foe.vx *= -0.4; foe.vz *= -0.4;
    return;
  }
}

/** A golden gate is a wall to a bug, and one that turns pushes the bugs before it. */
function blockedByGates(world, foe, from, dt) {
  for (const id of world.gatesUp) {
    const was = fromGate(id, from.x, from.z), now = fromGate(id, foe.x, foe.z);
    if (now.along < GATE.from - 0.2 || now.along > GATE.to + 0.2 || was.along < 0) continue;
    const side = was.side < 0 ? -1 : 1, room = Math.min(GATE.thick, Math.abs(was.side) + 3 * dt); // one that stands in it is eased out, never thrown
    if (now.side * side >= room) continue;
    const p = onGate(id, now.along), w = onGate(id, 1);
    foe.x = p.x - w.z * side * room; foe.z = p.z + w.x * side * room;
  }
}

/** Hold a body inside the rim and outside the docks and the bull, who pushes rather than teleports. */
export function keepOnFloor(world, body, dt) {
  const b = world.bull;
  if (b && b.state !== 'charge' && b.state !== 'arrive') {
    const dx = body.x - b.x, dz = body.z - b.z, d = Math.hypot(dx, dz) || 1, room = BULL.radius + body.radius * 0.8;
    if (d < room) { const push = Math.min(room - d, 14 * dt); body.x += (dx / d) * push; body.z += (dz / d) * push; }
  }
  for (const r of world.docks) {
    const dx = body.x - r.x, dz = body.z - r.z, d = Math.hypot(dx, dz), room = DOCK.radius + body.radius * 0.8;
    if (d < room && d > 1e-6) { body.x = r.x + (dx / d) * room; body.z = r.z + (dz / d) * room; }
  }
  const d = Math.hypot(body.x, body.z) || 1;
  const bug = body !== world.kilo;
  if (bug && !world.tamed && d < HERD.shun) { const push = Math.min(HERD.shun - d, 5 * dt); body.x += (body.x / d) * push; body.z += (body.z / d) * push; }
  const room = bug ? HERD.roam : ARENA_RADIUS - body.radius - 0.1;
  if (d > room) { body.x *= room / d; body.z *= room / d; }
}

/** KILO runs into a harmless bug: it is shoved aside. */
export function bump(world, foe) {
  const k = world.kilo, dx = foe.x - k.x, dz = foe.z - k.z, d = Math.hypot(dx, dz) || 1;
  foe.vx = (dx / d) * BUMP.push + k.vx * 0.3; foe.vz = (dz / d) * BUMP.push + k.vz * 0.3; foe.scare = 1;
  if (world.time < (foe.bumped ?? -1) + BUMP.again) return;
  foe.bumped = world.time; world.emit('bump', { x: foe.x, z: foe.z, kind: foe.kind });
}

/** The moment to rope him. */
export const dizzy = (bull) => Boolean(bull) && bull.state === 'dazed';

/** How long the bull stays in his state, as far as it is known. */
export function lasts(world, bull) {
  return { arrive: BULL.enter, stalk: over(BULL.patience, world), aim: over(BULL.aim, world) * (bull.run > 0 ? BULL.again : 1), dazed: over(BULL.daze, world) + (world.finale ? BULL.spent : 0) + (bull.gate ? BULL.gate : 0), shake: BULL.shake }[bull.state] ?? Infinity;
}

/** He comes over the rim on the side away from KILO. */
export function makeBull(world) {
  const { kilo } = world, a = Math.hypot(kilo.x, kilo.z) > 1 ? Math.atan2(-kilo.z, -kilo.x) : -Math.PI / 3, x = Math.cos(a) * 4.4, z = Math.sin(a) * 4.4;
  return { kind: 'bull', x, z, vx: 0, vz: 0, radius: BULL.radius, face: Math.atan2(kilo.x - x, kilo.z - z), aim: 0, state: 'arrive', clock: 0, age: 0, ropes: BULL.ropes, run: 0, side: world.random() < 0.5 ? 1 : -1, near: Infinity, hit: false, gate: false };
}

/** Stalk, paw, charge, crash, sit dizzy, shake it off, and again: faster as the minute runs out. */
export function moveBull(world, dt) {
  const b = world.bull, { kilo } = world, dx = kilo.x - b.x, dz = kilo.z - b.z, d = Math.hypot(dx, dz) || 1;
  b.age += dt; b.clock += dt;
  const done = b.clock > lasts(world, b);
  if (b.state === 'stalk') {
    const pull = Math.max(-1, Math.min(1, d - BULL.keep));
    steer(b, ((dx / d) * pull - (dz / d) * b.side * 0.7) * BULL.walk, ((dz / d) * pull + (dx / d) * b.side * 0.7) * BULL.walk, 4, dt);
    turnTo(b, Math.atan2(dx, dz), 8 * dt);
    if (done && d > 2.6) { b.run = 0; paw(world, b); }
  } else if (b.state === 'aim') {
    steer(b, 0, 0, 9, dt);
    if (b.clock < lasts(world, b) * BULL.lock) b.aim = Math.atan2(dx + kilo.vx * BULL.lead, dz + kilo.vz * BULL.lead); // the line locks before he goes, so it can be dodged
    else if (!b.locked) { b.locked = true; world.emit('lock', { x: b.x, z: b.z }); }
    turnTo(b, b.aim, 14 * dt);
    if (done) { setState(b, 'charge'); b.near = Infinity; b.hit = b.passed = b.scared = false; world.emit('charge', { x: b.x, z: b.z }); }
  } else if (b.state === 'charge') charge(world, b, dt);
  else {
    steer(b, 0, 0, 5, dt);
    if (b.state === 'dazed') { const r = Math.hypot(b.x, b.z) || 1, to = Math.max(BULL.rest[0], Math.min(BULL.rest[1], r)), k = (r + Math.max(-5 * dt, Math.min(5 * dt, to - r))) / r; b.x *= k; b.z *= k; }
    if (done) { b.gate = false; b.side = -b.side; setState(b, b.state === 'dazed' ? 'shake' : 'stalk'); }
  }
  if (b.state === 'charge') return;
  const r = Math.hypot(b.x, b.z); if (r > BULL.reach) { b.x *= BULL.reach / r; b.z *= BULL.reach / r; }
  b.x += b.vx * dt; b.z += b.vz * dt;
}

function paw(world, b) { setState(b, 'aim'); b.locked = false; world.emit('warn', { x: b.x, z: b.z }); }

function charge(world, b, dt) {
  const { kilo } = world, sx = Math.sin(b.aim), sz = Math.cos(b.aim), v = BULL.charge * Math.min(1, 0.35 + b.clock * 3), from = { x: b.x, z: b.z };
  b.face = b.aim; b.vx = sx * v; b.vz = sz * v; b.x += b.vx * dt; b.z += b.vz * dt;
  const d = Math.hypot(kilo.x - b.x, kilo.z - b.z), ahead = (kilo.x - b.x) * sx + (kilo.z - b.z) * sz; b.near = Math.min(b.near, d);
  if (!b.passed && ahead < 0) { b.passed = true; if (b.near < BULL.ole && !b.hit) world.ole(b); }
  for (const f of world.foes) {
    const x = f.x - b.x, z = f.z - b.z, gap = Math.hypot(x, z) || 1; if (f.gone || f.age < SPAWN.warp || gap > BULL.panic) continue;
    if (!b.scared) { b.scared = true; world.emit('panic', { x: f.x, z: f.z }); }
    f.huddle = BULL.huddle;
    if (gap < BULL.bowl && !(f.stun > 0)) { f.vx = (x / gap) * 5; f.vz = (z / gap) * 5; f.stun = BULL.daze_bug; world.emit('bowled', { x: f.x, z: f.z }); }
  }
  const hit = crossGates(world.gates, from, b), r = Math.hypot(b.x, b.z);
  if (hit) { b.x = hit.x; b.z = hit.z; world.spent[hit.gate] = world.time + GATE.refill; }
  else if (r < BULL.reach || b.x * sx + b.z * sz < 0) return;
  b.run += 1;
  if (!hit && b.run < BULL.runs[world.phase]) { b.vx = b.vz = 0; paw(world, b); world.emit('turn', { x: b.x, z: b.z }); return; }
  b.gate = Boolean(hit); b.vx = -sx * 4; b.vz = -sz * 4; setState(b, 'dazed'); world.emit('crash', { x: b.x, z: b.z, gate: hit ? hit.gate : -1 });
}

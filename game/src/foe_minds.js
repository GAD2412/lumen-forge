// What each enemy wants, and how it warns before it acts. Movement only: damage and capture live in forge_world.js.
import { ARENA_RADIUS, BUMP, ECLIPSE, FOES, MINE, POWER, RELAY, RUN_SECONDS, SCARAB, SEVER, SPAWN, STINGER, TRAIL, WISP, YIELD } from './forge_rules.js';
import { crossSegments, distanceToSegment } from './loop_geometry.js';

const TAU = Math.PI * 2;
/** A [start, end] pair of numbers that changes evenly over the run. */
const over = ([a, b], world) => a + (b - a) * (world.time / RUN_SECONDS);

export function makeFoe(world, kind, x, z, extra = {}) {
  return {
    id: (world.nextId += 1), kind, x, z, vx: 0, vz: 0, face: world.random() * TAU,
    age: 0, stun: 0, state: 'roam', clock: 0, seed: world.random(), radius: FOES[kind].radius, ...extra,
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

/** The push that takes a machine sideways out of the lane KILO is flying down, not ahead of him. */
function stepAside(world, foe, power) {
  const { vx, vz, x, z } = world.kilo, speed = Math.hypot(vx, vz);
  if (speed < 2) return { x: 0, z: 0 };
  const ux = vx / speed, uz = vz / speed, dx = foe.x - x, dz = foe.z - z, ahead = dx * ux + dz * uz, side = dz * ux - dx * uz;
  if (ahead < -0.2 || ahead > SCARAB.sight || Math.abs(side) > SCARAB.lane) return { x: 0, z: 0 };
  const k = (side < 0 ? -1 : 1) * power * (1 - (Math.abs(side) / SCARAB.lane) * 0.6);
  return { x: -uz * k, z: ux * k };
}

function scarabMind(world, foe, dt) {
  const swarm = foe.swarm;
  const a = foe.slot * TAU + world.time * 0.5;
  const tx = swarm.x + Math.cos(a) * swarm.spread, tz = swarm.z + Math.sin(a) * swarm.spread;
  const dx = tx - foe.x, dz = tz - foe.z, d = Math.hypot(dx, dz) || 1;
  const v = Math.min(over(SCARAB.pace, world) * 1.35, d * 2.4);
  const kx = foe.x - world.kilo.x, kz = foe.z - world.kilo.z, near = Math.hypot(kx, kz) || 1;
  const shy = near < SCARAB.shy ? (SCARAB.shy - near) * over(SCARAB.push, world) * Math.min(1, Math.hypot(world.kilo.vx, world.kilo.vz) / 5) : 0;
  const lane = stepAside(world, foe, over(SCARAB.dodge, world));
  // Bodies keep a shell's width apart, so a swarm reads as a count and not as a heap.
  let px = 0, pz = 0;
  for (const other of world.foes) {
    if (other === foe || other.kind !== 'scarab') continue;
    const ox = foe.x - other.x, oz = foe.z - other.z, gap = Math.hypot(ox, oz);
    if (gap < SCARAB.gap && gap > 0.001) { const push = ((SCARAB.gap - gap) * 11) / gap; px += ox * push; pz += oz * push; }
  }
  steer(foe, (dx / d) * v + (kx / near) * shy + px + lane.x, (dz / d) * v + (kz / near) * shy + pz + lane.z, SCARAB.grip, dt);
}

/** A swarm grazes along the ring, away from KILO and never through the middle, or gathers at a dormant relay near it. */
export function moveSwarms(world, dt) {
  for (const swarm of world.swarms) {
    swarm.wait -= dt;
    if (swarm.wait <= 0) {
      swarm.wait = 2 + world.random() * 1.6;
      const roll = world.random();
      const here = Math.atan2(swarm.z, swarm.x), dormant = world.relays.filter((r) => !r.live && r.x * swarm.x + r.z * swarm.z > 0);
      if (roll < SCARAB.relay && dormant.length > 0) {
        const r = dormant[Math.floor(world.random() * dormant.length)];
        const a = world.random() * TAU;
        swarm.tx = r.x + Math.cos(a) * 1.9; swarm.tz = r.z + Math.sin(a) * 1.9;
      } else for (let i = 0; i < 4; i += 1) {
        const a = here + (world.random() < 0.5 ? -1 : 1) * (0.4 + world.random() * 0.9), d = SCARAB.graze[0] + world.random() * (SCARAB.graze[1] - SCARAB.graze[0]);
        swarm.tx = Math.cos(a) * d; swarm.tz = Math.sin(a) * d;
        if (Math.hypot(swarm.tx - world.kilo.x, swarm.tz - world.kilo.z) > SCARAB.wary) break;
      }
    }
    const pace = 1.0 + 0.9 * (world.time / 60);
    const dx = swarm.tx - swarm.x, dz = swarm.tz - swarm.z, d = Math.hypot(dx, dz);
    if (d > 0.1) { swarm.x += (dx / d) * Math.min(d, pace * dt); swarm.z += (dz / d) * Math.min(d, pace * dt); }
    for (const f of world.fields) if (f.kind === 'gravity') drawIn(world, swarm, f, dt); // the formation goes with its machines
  }
}

function stingerMind(world, foe, dt) {
  const kilo = world.kilo;
  const dx = kilo.x - foe.x, dz = kilo.z - foe.z, d = Math.hypot(dx, dz) || 1;
  if (foe.state === 'roam') {
    const side = foe.seed < 0.5 ? 1 : -1;
    const pull = d > 4.4 ? 1 : -0.35;
    steer(foe, ((dx / d) * pull - (dz / d) * side * 0.6) * STINGER.stalk, ((dz / d) * pull + (dx / d) * side * 0.6) * STINGER.stalk, 4, dt);
    turnTo(foe, Math.atan2(dx, dz), 8 * dt);
    if (foe.clock > 1.1 + foe.seed && d < STINGER.range) { setState(foe, 'aim'); world.emit('warn', { x: foe.x, z: foe.z, kind: 'stinger' }); }
  } else if (foe.state === 'aim') {
    steer(foe, 0, 0, 9, dt);
    if (foe.clock < STINGER.aim * STINGER.lock) foe.aim = Math.atan2(dx + kilo.vx * STINGER.lead, dz + kilo.vz * STINGER.lead); // the line locks before the dash, so it can be dodged
    turnTo(foe, foe.aim, 14 * dt);
    if (foe.clock > STINGER.aim) { setState(foe, 'dash'); world.emit('dash', { x: foe.x, z: foe.z }); }
  } else if (foe.state === 'dash') {
    foe.vx = Math.sin(foe.aim) * STINGER.dash; foe.vz = Math.cos(foe.aim) * STINGER.dash;
    for (const f of world.foes) if (f.kind === 'scarab' && !(f.stun > 0.4) && Math.hypot(f.x - foe.x, f.z - foe.z) < STINGER.bowl) { // it bowls scarabs over: they lie on their backs, waiting for a loop
      const dx = f.x - foe.x, dz = f.z - foe.z, d = Math.hypot(dx, dz) || 1; f.vx = (dx / d) * 2.5; f.vz = (dz / d) * 2.5; f.stun = STINGER.daze; world.emit('bowled', { x: f.x, z: f.z });
    }
    if (foe.clock > STINGER.dashTime) setState(foe, 'rest');
  } else {
    steer(foe, 0, 0, 6, dt);
    if (foe.clock > STINGER.rest) setState(foe, 'roam');
  }
}

/** The trail point a Sever would most like to cut: old enough to hurt, young enough to still be there. */
function severTarget(world, foe) {
  let best = null, bestD = Infinity;
  for (let i = 0; i + 1 < world.trail.length; i += 3) {
    const p = world.trail[i], age = world.time - p.born;
    if (age < TRAIL.life * 0.22 || age > TRAIL.life * 0.72) continue;
    const d = Math.hypot(p.x - foe.x, p.z - foe.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function severMind(world, foe, dt) {
  if (foe.state === 'roam') {
    const p = severTarget(world, foe);
    const tx = p ? p.x : Math.sin(world.time * 0.35 + foe.seed * 9) * 5, tz = p ? p.z : Math.cos(world.time * 0.3 + foe.seed * 7) * 5;
    const dx = tx - foe.x, dz = tz - foe.z, d = Math.hypot(dx, dz) || 1;
    const pace = p ? SEVER.walk : SEVER.walk * 0.55;
    const lane = stepAside(world, foe, YIELD.sever);
    steer(foe, (dx / d) * pace + lane.x, (dz / d) * pace + lane.z, 4, dt);
    if (p && d < SEVER.reach * 0.8 && foe.clock > 0.8) { setState(foe, 'aim'); world.emit('warn', { x: foe.x, z: foe.z, kind: 'sever' }); }
  } else if (foe.state === 'aim') {
    steer(foe, 0, 0, 10, dt);
    if (foe.clock > SEVER.windup) {
      const cut = nearestTrailSegment(world, foe.x, foe.z);
      if (cut && cut.distance < SEVER.reach) world.severTrail(cut.index, foe);
      setState(foe, 'rest');
    }
  } else {
    steer(foe, 0, 0, 5, dt);
    if (foe.clock > SEVER.rest) setState(foe, 'roam');
  }
}

function nearestTrailSegment(world, x, z) {
  let best = null;
  for (let i = 0; i + 1 < world.trail.length; i += 1) {
    const distance = distanceToSegment(x, z, world.trail[i], world.trail[i + 1]);
    if (best === null || distance < best.distance) best = { index: i, distance };
  }
  return best;
}

function wispMind(world, foe, dt) {
  if (foe.state === 'roam') setState(foe, 'open');
  if (foe.state === 'open' && foe.clock > WISP.open) { setState(foe, 'shut'); world.emit('shield', { x: foe.x, z: foe.z }); }
  else if (foe.state === 'shut' && foe.clock > WISP.shut) setState(foe, 'open');
  const a = world.time * 0.42 + foe.seed * TAU, d = 3.2 + 2.6 * Math.sin(world.time * 0.23 + foe.seed * 11);
  const dx = Math.cos(a) * d - foe.x, dz = Math.sin(a) * d - foe.z, m = Math.hypot(dx, dz) || 1;
  const v = Math.min(WISP.drift, m);
  const lane = stepAside(world, foe, YIELD.wisp);
  steer(foe, (dx / m) * v + lane.x, (dz / m) * v + lane.z, 3, dt);
}

const MINDS = { scarab: scarabMind, stinger: stingerMind, sever: severMind, wisp: wispMind };

export function moveFoe(world, foe, dt) {
  foe.age += dt;
  if (foe.kind === 'mine') { foe.vx = 0; foe.vz = 0; return; }
  if (foe.age < SPAWN.warp) return;
  for (const f of world.fields) if (f.kind === 'tempest' && Math.hypot(f.x - foe.x, f.z - foe.z) < POWER.tempest.reach) dt *= POWER.tempest.slow;
  if (foe.stun > 0) {
    foe.stun -= dt;
    const k = Math.exp(-3.2 * dt);
    foe.vx *= k; foe.vz *= k;
  } else {
    foe.clock += dt;
    MINDS[foe.kind](world, foe, dt);
  }
  const from = { x: foe.x, z: foe.z };
  foe.x += foe.vx * dt; foe.z += foe.vz * dt;
  for (const f of world.fields) if (f.kind === 'gravity') drawIn(world, foe, f, dt);
  keepOnFloor(world, foe, dt);
  if (foe.kind === 'scarab' && foe.stun <= 0) fence(world, foe, from);
}

/** GRAVITY draws a body toward the well, more gently from far off, and then carries it round and round. */
function drawIn(world, body, { x, z }, dt) {
  const dx = x - body.x, dz = z - body.z, d = Math.hypot(dx, dz) || 1, { reach, pull, orbit, turn } = POWER.gravity;
  if (d > reach) return;
  const step = Math.max(-1, Math.min(1, (d - orbit) * 4)) * pull * (1 - 0.5 * (d / reach)) * dt;
  body.x += (dx / d) * step; body.z += (dz / d) * step;
  if (!body.kind || d > orbit + 0.35) return;
  body.stun = Math.max(body.stun, 0.12); body.vx = (-dz / d) * turn; body.vz = (dx / d) * turn;
  for (const o of world.foes) { // spaced round the ring, so they can be counted
    const gx = body.x - o.x, gz = body.z - o.z, gap = Math.hypot(gx, gz);
    if (o !== body && gap > 0.001 && gap < SCARAB.gap) { const k = ((SCARAB.gap - gap) * 2.5 * dt) / gap; body.x += gx * k; body.z += gz * k; }
  }
}

/** The drawn line is a fence to a scarab: it stops at it and turns back. */
function fence(world, foe, from) {
  const { trail } = world;
  for (let i = 0; i + 1 < trail.length; i += 1) {
    if (Math.abs(trail[i].x - foe.x) > 0.6 || Math.abs(trail[i].z - foe.z) > 0.6 || !crossSegments(from, foe, trail[i], trail[i + 1])) continue;
    foe.x = from.x; foe.z = from.z; foe.vx *= -0.4; foe.vz *= -0.4;
    return;
  }
}

/** Hold a body inside the rim and outside the relays and the guardian, which pushes rather than teleports. */
export function keepOnFloor(world, body, dt) {
  const g = world.guardian;
  if (g) {
    const dx = body.x - g.x, dz = body.z - g.z, d = Math.hypot(dx, dz) || 1, room = ECLIPSE.radius + body.radius * 0.8;
    if (d < room) { const push = Math.min(room - d, 14 * dt); body.x += (dx / d) * push; body.z += (dz / d) * push; }
  }
  for (const r of world.relays) {
    const dx = body.x - r.x, dz = body.z - r.z, d = Math.hypot(dx, dz), room = RELAY.radius + body.radius * 0.8;
    if (d < room && d > 1e-6) { body.x = r.x + (dx / d) * room; body.z = r.z + (dz / d) * room; }
  }
  const d = Math.hypot(body.x, body.z), room = ARENA_RADIUS - body.radius - 0.1;
  if (d > room) { body.x *= room / d; body.z *= room / d; }
}

export const mineArmed = (foe) => foe.age > MINE.arm;

/** The only two machines that hurt KILO: an armed mine, and a Stinger until its sting is stuck in the floor. */
export const dangerous = (foe) => (foe.kind === 'mine' ? mineArmed(foe) : foe.kind === 'stinger' && foe.state !== 'rest' && foe.stun <= 0 && foe.age >= SPAWN.warp);

/** KILO runs into a harmless machine: it is shoved aside, and a scarab takes its swarm with it. */
export function bump(world, foe) {
  const k = world.kilo, dx = foe.x - k.x, dz = foe.z - k.z, d = Math.hypot(dx, dz) || 1;
  foe.vx = (dx / d) * BUMP.push + k.vx * 0.3; foe.vz = (dz / d) * BUMP.push + k.vz * 0.3;
  if (world.time < (foe.bumped ?? -1) + BUMP.again) return;
  foe.bumped = world.time; world.emit('bump', { x: foe.x, z: foe.z, kind: foe.kind });
  if (foe.swarm) { foe.swarm.wait = 1.2; foe.swarm.tx = foe.swarm.x + (dx / d) * 3; foe.swarm.tz = foe.swarm.z + (dz / d) * 3; }
}

export const perchPoint = (i) => ({ x: Math.cos(ECLIPSE.perches[i]) * ECLIPSE.perch, z: Math.sin(ECLIPSE.perches[i]) * ECLIPSE.perch });

/** The guardian: telegraph, strike, then stand open long enough to be circled, then glide to its other perch. */
export function moveGuardian(world, dt) {
  const g = world.guardian;
  g.hot = world.time >= ECLIPSE.overheat; g.age += dt; g.recoil = Math.max(0, g.recoil - dt); g.stall = Math.max(0, g.stall - dt);
  g.clock += g.stall > 0 ? dt * POWER.tempest.slow : dt;
  if (g.slip > 0) { g.slip -= dt; if (g.slip <= 0 && g.state === 'open') { moveOn(g); return; } }
  if (g.state === 'arrive' && g.clock > ECLIPSE.descend) {
    // It lands on the network KILO has rebuilt: every live relay strikes it, and that knocks its core open.
    if (world.relaysLive > 0) openGuardian(world, g, 'network'); else startAttack(world, g);
    if (world.relaysLive > 0) world.hurtGuardian(world.relaysLive, 'network');
  }
  else if (g.state === 'charge' && g.clock > ECLIPSE.telegraph) { setState(g, 'strike'); world.emit('strike', { attack: g.attack, x: g.x, z: g.z }); world.shortArcs((x, z) => inStrike(g, x, z, 0.5)); }
  else if (g.state === 'strike' && g.clock > ECLIPSE.strike) openGuardian(world, g, 'spent');
  else if (g.state === 'open' && world.time < ECLIPSE.overheat && g.clock > ECLIPSE.open + ECLIPSE.openPerRelay * world.relaysLive) moveOn(g);
  else if (g.state === 'glide') {
    const t = Math.min(1, g.clock / ECLIPSE.glide), k = t * t * (3 - 2 * t), to = perchPoint(g.perch);
    g.x = g.from.x + (to.x - g.from.x) * k; g.z = g.from.z + (to.z - g.from.z) * k;
    if (t >= 1) startAttack(world, g);
  }
}

function moveOn(g) { g.perch = 1 - g.perch; g.from = { x: g.x, z: g.z }; g.slip = 0; setState(g, 'glide'); }

/** `by`: 'spent' after its own strike, 'network' when three live relays catch it landing, or 'gravity'. */
export function openGuardian(world, g, by) { g.slip = 0; g.marks = []; setState(g, 'open'); world.emit('exposed', { x: g.x, z: g.z, by }); }

function startAttack(world, g) {
  setState(g, 'charge');
  g.attacks += 1;
  g.attack = g.attacks % 2 === 1 ? 'lance' : 'ember';
  g.marks = [];
  const kilo = world.kilo;
  if (g.attack === 'lance') {
    // One beam points at KILO; the rest split the arena evenly, so the gaps are always wide.
    const aim = Math.atan2(kilo.x - g.x, kilo.z - g.z);
    for (let i = 0; i < ECLIPSE.lances; i += 1) g.marks.push({ x: g.x, z: g.z, angle: aim + (i * TAU) / ECLIPSE.lances });
  } else {
    g.marks.push({ x: kilo.x, z: kilo.z });
    const spin = world.random() * TAU;
    for (let i = 1; i < ECLIPSE.embers; i += 1) {
      const a = spin + (i * TAU) / (ECLIPSE.embers - 1);
      g.marks.push({ x: kilo.x + Math.cos(a) * 4.1, z: kilo.z + Math.sin(a) * 4.1 });
    }
  }
  world.emit('charge', { attack: g.attack, x: g.x, z: g.z });
}

/** Whether a body of this radius at (x, z) stands in the guardian's strike. */
export function inStrike(g, x, z, radius) {
  if (g.state !== 'strike') return false;
  if (g.attack === 'ember') return g.marks.some((m) => Math.hypot(m.x - x, m.z - z) < ECLIPSE.emberRadius + radius * 0.4);
  return g.marks.some((m) => {
    const dx = x - m.x, dz = z - m.z, sx = Math.sin(m.angle), sz = Math.cos(m.angle);
    return dx * sx + dz * sz > 0 && Math.abs(dx * sz - dz * sx) < ECLIPSE.lanceWidth / 2 + radius * 0.6;
  });
}

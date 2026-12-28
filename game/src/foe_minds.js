// What each enemy wants, and how it warns before it acts. Movement only: damage and capture live in forge_world.js.
import { ARENA_RADIUS, ECLIPSE, FOES, MINE, RELAY, SEVER, SPAWN, STINGER, TRAIL, WISP } from './forge_rules.js';
import { distanceToSegment } from './loop_geometry.js';

const TAU = Math.PI * 2;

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

function scarabMind(world, foe, dt) {
  const swarm = foe.swarm;
  const pace = 1.4 + 1.1 * (world.time / 60);
  const a = foe.slot * TAU + world.time * 0.5;
  const tx = swarm.x + Math.cos(a) * swarm.spread, tz = swarm.z + Math.sin(a) * swarm.spread;
  const dx = tx - foe.x, dz = tz - foe.z, d = Math.hypot(dx, dz) || 1;
  const v = Math.min(pace * 1.35, d * 2.4);
  // Scarabs shy away from KILO, less and less as the run goes on: a careful pass herds them into the loop.
  const kx = foe.x - world.kilo.x, kz = foe.z - world.kilo.z, near = Math.hypot(kx, kz) || 1;
  const shy = near < 2 ? (2 - near) * (5 - 3.6 * (world.time / 60)) * Math.min(1, Math.hypot(world.kilo.vx, world.kilo.vz) / 5) : 0; // standing still scares nothing
  // Bodies keep a shell's width apart, so a swarm reads as a count and not as a heap.
  let px = 0, pz = 0;
  for (const other of world.foes) {
    if (other === foe || other.kind !== 'scarab') continue;
    const ox = foe.x - other.x, oz = foe.z - other.z, gap = Math.hypot(ox, oz);
    if (gap < 1.25 && gap > 0.001) { const push = ((1.25 - gap) * 5) / gap; px += ox * push; pz += oz * push; }
  }
  steer(foe, (dx / d) * v + (kx / near) * shy + px, (dz / d) * v + (kz / near) * shy + pz, 6, dt);
}

/** A swarm drifts between places worth fighting over: dormant relays, KILO, or a random spot. */
export function moveSwarms(world, dt) {
  for (const swarm of world.swarms) {
    swarm.wait -= dt;
    if (swarm.wait <= 0) {
      swarm.wait = 2 + world.random() * 1.6;
      const roll = world.random();
      const dormant = world.relays.filter((r) => !r.live);
      if (roll < 0.42 && dormant.length > 0) {
        const r = dormant[Math.floor(world.random() * dormant.length)];
        const a = world.random() * TAU;
        swarm.tx = r.x + Math.cos(a) * 1.9; swarm.tz = r.z + Math.sin(a) * 1.9;
      } else if (roll < 0.42 + 0.14 + 0.14 * (world.time / 60)) {
        swarm.tx = world.kilo.x; swarm.tz = world.kilo.z;
      } else {
        const a = world.random() * TAU, d = Math.sqrt(world.random()) * 6.8;
        swarm.tx = Math.cos(a) * d; swarm.tz = Math.sin(a) * d;
      }
    }
    const pace = 1.0 + 0.9 * (world.time / 60);
    const dx = swarm.tx - swarm.x, dz = swarm.tz - swarm.z, d = Math.hypot(dx, dz);
    if (d > 0.1) { swarm.x += (dx / d) * Math.min(d, pace * dt); swarm.z += (dz / d) * Math.min(d, pace * dt); }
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
    if (foe.clock < STINGER.aim * 0.65) foe.aim = Math.atan2(dx, dz); // the line locks before the dash, so it can be dodged
    turnTo(foe, foe.aim, 14 * dt);
    if (foe.clock > STINGER.aim) { setState(foe, 'dash'); world.emit('dash', { x: foe.x, z: foe.z }); }
  } else if (foe.state === 'dash') {
    foe.vx = Math.sin(foe.aim) * STINGER.dash; foe.vz = Math.cos(foe.aim) * STINGER.dash;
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
    steer(foe, (dx / d) * pace, (dz / d) * pace, 4, dt);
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
  steer(foe, (dx / m) * v, (dz / m) * v, 2, dt);
}

const MINDS = { scarab: scarabMind, stinger: stingerMind, sever: severMind, wisp: wispMind };

export function moveFoe(world, foe, dt) {
  foe.age += dt;
  if (foe.kind === 'mine') { foe.vx = 0; foe.vz = 0; return; }
  if (foe.age < SPAWN.warp) return;
  if (foe.stun > 0) {
    foe.stun -= dt;
    const k = Math.exp(-3.2 * dt);
    foe.vx *= k; foe.vz *= k;
  } else {
    foe.clock += dt;
    MINDS[foe.kind](world, foe, dt);
  }
  foe.x += foe.vx * dt; foe.z += foe.vz * dt;
  keepOnFloor(world, foe);
}

/** Hold a body inside the rim and outside the relays. */
export function keepOnFloor(world, body) {
  for (const r of world.relays) {
    const dx = body.x - r.x, dz = body.z - r.z, d = Math.hypot(dx, dz), room = RELAY.radius + body.radius * 0.8;
    if (d < room && d > 1e-6) { body.x = r.x + (dx / d) * room; body.z = r.z + (dz / d) * room; }
  }
  const d = Math.hypot(body.x, body.z), room = ARENA_RADIUS - body.radius - 0.1;
  if (d > room) { body.x *= room / d; body.z *= room / d; }
}

export const mineArmed = (foe) => foe.age > MINE.arm;

/** The guardian: telegraph, strike, then an opening long enough to be circled. */
export function moveGuardian(world, dt) {
  const g = world.guardian;
  g.clock += dt; g.age += dt; g.recoil = Math.max(0, g.recoil - dt);
  const tx = Math.sin(g.age * 0.5) * 2.4, tz = Math.sin(g.age * 0.77) * 1.8 - 0.4;
  const pace = g.state === 'open' ? 0.35 : 1.1;
  const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz) || 1;
  if (g.state !== 'arrive') { g.x += (dx / d) * Math.min(d, pace * dt); g.z += (dz / d) * Math.min(d, pace * dt); }
  if (g.state === 'arrive' && g.clock > ECLIPSE.descend) startAttack(world, g);
  else if (g.state === 'charge' && g.clock > ECLIPSE.telegraph) { setState(g, 'strike'); world.emit('strike', { attack: g.attack, x: g.x, z: g.z }); }
  else if (g.state === 'strike' && g.clock > ECLIPSE.strike) { setState(g, 'open'); world.emit('exposed', { x: g.x, z: g.z }); }
  else if (g.state === 'open' && g.clock > ECLIPSE.open + ECLIPSE.openPerRelay * world.relaysLive) startAttack(world, g);
}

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

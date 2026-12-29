// What each creature wants, and how it warns before it acts. Movement only: damage and capture live in forge_world.js.
import { ARENA_RADIUS, BUMP, DOCK, ECLIPSE, FOES, GATE, GOLDIE, HERD, RUN_SECONDS, SPAWN, STINGER } from './forge_rules.js';
import { crossSegments } from './loop_geometry.js';
import { fromGate, onGate } from './golden_gates.js';

const TAU = Math.PI * 2;
/** A [start, end] pair of numbers that changes evenly over the run. */
const over = ([a, b], world) => a + (b - a) * (world.time / RUN_SECONDS);
export const isBug = (foe) => foe.kind === 'scarab' || foe.kind === 'goldie';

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
function apart(world, foe) {
  let x = 0, z = 0;
  for (const other of world.foes) {
    if (other === foe || !isBug(other)) continue;
    const ox = foe.x - other.x, oz = foe.z - other.z, gap = Math.hypot(ox, oz);
    if (gap < HERD.gap && gap > 0.001) { const push = ((HERD.gap - gap) * 9) / gap; x += ox * push; z += oz * push; }
  }
  return { x, z };
}

/** A herd runs straight away from KILO, all of it as soon as one is scared, so where he stands is where they do not go. */
function herdMind(world, foe, dt) {
  const { kilo } = world, { herd } = foe, lone = foe.kind === 'goldie', fear = lone ? GOLDIE.fear : HERD.fear, run = lone ? GOLDIE.run : over(HERD.run, world);
  const kx = foe.x - kilo.x, kz = foe.z - kilo.z, near = Math.hypot(kx, kz) || 1, push = apart(world, foe);
  const alarm = Math.max(0, Math.min(1, (fear - near) / 1.2)) * Math.min(1, Math.hypot(kilo.vx, kilo.vz) / 4);
  foe.scare += (alarm - foe.scare) * (1 - Math.exp(-dt * (alarm > foe.scare ? 14 : 2.2)));
  herd.alarm = Math.max(herd.alarm ?? 0, foe.scare);
  const a = foe.slot * TAU + world.time * 0.4, tx = herd.x + Math.cos(a) * herd.spread, tz = herd.z + Math.sin(a) * herd.spread, dx = tx - foe.x, dz = tz - foe.z, d = Math.hypot(dx, dz) || 1;
  const calm = Math.min(HERD.pace * 1.4, d * 2.2) * (1 - foe.scare), panic = Math.max(foe.scare, near < fear + 1.6 ? herd.alarm * 0.6 : 0) * run;
  steer(foe, (dx / d) * calm + (kx / near) * panic + push.x, (dz / d) * calm + (kz / near) * panic + push.z, HERD.grip, dt);
}

/** The older bug: it keeps to its herd's circle and hops sideways out of the lane KILO is flying down. */
function shyMind(world, foe, dt) {
  const { kilo } = world, { herd } = foe, a = foe.slot * TAU + world.time * 0.5, dx = herd.x + Math.cos(a) * herd.spread - foe.x, dz = herd.z + Math.sin(a) * herd.spread - foe.z, d = Math.hypot(dx, dz) || 1;
  const v = Math.min(HERD.pace * 1.5, d * 2.4), kx = foe.x - kilo.x, kz = foe.z - kilo.z, near = Math.hypot(kx, kz) || 1, speed = Math.hypot(kilo.vx, kilo.vz), push = apart(world, foe);
  const shy = near < HERD.shy ? (HERD.shy - near) * over(HERD.push, world) * Math.min(1, speed / 5) : 0;
  if (speed > 2) {
    const ux = kilo.vx / speed, uz = kilo.vz / speed, ahead = kx * ux + kz * uz, side = kz * ux - kx * uz;
    if (ahead > -0.2 && ahead < HERD.sight && Math.abs(side) < HERD.lane) { const k = (side < 0 ? -1 : 1) * over(HERD.dodge, world) * (1 - (Math.abs(side) / HERD.lane) * 0.6); push.x -= uz * k; push.z += ux * k; }
  }
  foe.scare = shy > 0 ? 1 : foe.scare * 0.98;
  steer(foe, (dx / d) * v + (kx / near) * shy + push.x, (dz / d) * v + (kz / near) * shy + push.z, HERD.grip, dt);
}

/** A herd grazes round the ring away from KILO, or gathers in the light of a golden gate. One that has run settles where it stopped. */
export function moveHerds(world, dt) {
  for (const herd of world.herds) {
    herd.wait -= dt;
    if (world.options.herd) {
      const own = world.foes.filter((f) => f.herd === herd), x = own.reduce((n, f) => n + f.x, 0) / own.length, z = own.reduce((n, f) => n + f.z, 0) / own.length;
      if (herd.alarm > 0.25) { herd.x = x; herd.z = z; herd.tx = x; herd.tz = z; herd.wait = Math.max(herd.wait, 1.1); }
      herd.alarm = Math.max(0, (herd.alarm ?? 0) - dt * 1.6);
    }
    if (herd.wait <= 0) {
      herd.wait = 2.2 + world.random() * 1.6;
      const here = Math.atan2(herd.z, herd.x), lit = world.gatesUp;
      if (lit.length > 0 && world.random() < HERD.lure) {
        const p = onGate(lit[Math.floor(world.random() * lit.length)], 4.2, world.turn), q = (world.random() < 0.5 ? 1 : -1) * 1.9, d = Math.hypot(p.x, p.z);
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

function stingerMind(world, foe, dt) {
  const kilo = world.kilo;
  const dx = kilo.x - foe.x, dz = kilo.z - foe.z, d = Math.hypot(dx, dz) || 1;
  if (foe.state === 'roam') {
    const side = foe.seed < 0.5 ? 1 : -1;
    const pull = d > 5 ? 1 : -0.35;
    steer(foe, ((dx / d) * pull - (dz / d) * side * 0.6) * STINGER.stalk, ((dz / d) * pull + (dx / d) * side * 0.6) * STINGER.stalk, 4, dt);
    turnTo(foe, Math.atan2(dx, dz), 8 * dt);
    if (foe.clock > STINGER.patience + foe.seed && d < STINGER.range) { setState(foe, 'aim'); world.emit('warn', { x: foe.x, z: foe.z, kind: 'stinger' }); }
  } else if (foe.state === 'aim') {
    steer(foe, 0, 0, 9, dt);
    if (foe.clock < STINGER.aim * STINGER.lock) foe.aim = Math.atan2(dx + kilo.vx * STINGER.lead, dz + kilo.vz * STINGER.lead); // the line locks before the dash, so it can be dodged
    turnTo(foe, foe.aim, 14 * dt);
    if (foe.clock > STINGER.aim) { setState(foe, 'dash'); world.emit('dash', { x: foe.x, z: foe.z }); }
  } else if (foe.state === 'dash') {
    foe.vx = Math.sin(foe.aim) * STINGER.dash; foe.vz = Math.cos(foe.aim) * STINGER.dash;
    for (const f of world.foes) if (isBug(f) && !(f.stun > 0.4) && Math.hypot(f.x - foe.x, f.z - foe.z) < STINGER.bowl) { // it bowls bugs over: they lie on their backs, waiting for a loop
      const bx = f.x - foe.x, bz = f.z - foe.z, b = Math.hypot(bx, bz) || 1; f.vx = (bx / b) * 2.5; f.vz = (bz / b) * 2.5; f.stun = STINGER.daze; world.emit('bowled', { x: f.x, z: f.z });
    }
    if (foe.clock > STINGER.dashTime) setState(foe, 'rest');
  } else {
    steer(foe, 0, 0, 6, dt);
    if (foe.clock > STINGER.rest) setState(foe, 'roam');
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
    if (!isBug(foe)) stingerMind(world, foe, dt); else if (world.options.herd) herdMind(world, foe, dt); else shyMind(world, foe, dt);
  }
  const from = { x: foe.x, z: foe.z };
  foe.x += foe.vx * dt; foe.z += foe.vz * dt;
  keepOnFloor(world, foe, dt);
  if (!isBug(foe)) return;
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
    const was = fromGate(id, from.x, from.z, world.turn - world.spin * dt), now = fromGate(id, foe.x, foe.z, world.turn);
    if (now.along < GATE.from - 0.2 || now.along > GATE.to + 0.2 || was.along < 0) continue;
    const side = was.side < 0 ? -1 : 1, room = Math.min(GATE.thick, Math.abs(was.side) + 3 * dt); // one that stands in it is eased out, never thrown
    if (now.side * side >= room) continue;
    const p = onGate(id, now.along, world.turn), w = onGate(id, 1, world.turn);
    foe.x = p.x - w.z * side * room; foe.z = p.z + w.x * side * room;
  }
}

/** Hold a body inside the rim and outside the docks and the guardian, which pushes rather than teleports. */
export function keepOnFloor(world, body, dt) {
  const g = world.guardian;
  if (g) {
    const dx = body.x - g.x, dz = body.z - g.z, d = Math.hypot(dx, dz) || 1, room = ECLIPSE.radius + body.radius * 0.8;
    if (d < room) { const push = Math.min(room - d, 14 * dt); body.x += (dx / d) * push; body.z += (dz / d) * push; }
  }
  for (const r of world.docks) {
    const dx = body.x - r.x, dz = body.z - r.z, d = Math.hypot(dx, dz), room = DOCK.radius + body.radius * 0.8;
    if (d < room && d > 1e-6) { body.x = r.x + (dx / d) * room; body.z = r.z + (dz / d) * room; }
  }
  const d = Math.hypot(body.x, body.z) || 1;
  if (isBug(body) && !world.ignited && d < HERD.shun) { const push = Math.min(HERD.shun - d, 5 * dt); body.x += (body.x / d) * push; body.z += (body.z / d) * push; }
  const room = isBug(body) ? HERD.roam : ARENA_RADIUS - body.radius - 0.1;
  if (d > room) { body.x *= room / d; body.z *= room / d; }
}

/** The only creature that hurts KILO, until its sting is stuck in the floor. */
export const dangerous = (foe) => foe.kind === 'stinger' && foe.state !== 'rest' && foe.stun <= 0 && foe.age >= SPAWN.warp;

/** KILO runs into a harmless bug: it is shoved aside. */
export function bump(world, foe) {
  const k = world.kilo, dx = foe.x - k.x, dz = foe.z - k.z, d = Math.hypot(dx, dz) || 1;
  foe.vx = (dx / d) * BUMP.push + k.vx * 0.3; foe.vz = (dz / d) * BUMP.push + k.vz * 0.3; foe.scare = 1;
  if (world.time < (foe.bumped ?? -1) + BUMP.again) return;
  foe.bumped = world.time; world.emit('bump', { x: foe.x, z: foe.z, kind: foe.kind });
}

/** Its core can be torn while it stands open, and in OVERDRIVE at any moment. */
export const bare = (g) => g.state === 'open' || (g.hot && g.state !== 'arrive');

export const perchPoint = (i) => ({ x: Math.cos(ECLIPSE.perches[i]) * ECLIPSE.perch, z: Math.sin(ECLIPSE.perches[i]) * ECLIPSE.perch });

/** The guardian: telegraph, strike, then stand open long enough to be circled, then glide to its other perch. */
export function moveGuardian(world, dt) {
  const g = world.guardian;
  g.hot = world.time >= ECLIPSE.overheat; g.age += dt; g.recoil = Math.max(0, g.recoil - dt); g.clock += dt;
  if (g.slip > 0) { g.slip -= dt; if (g.slip <= 0 && g.state === 'open' && !g.hot) { moveOn(g); return; } }
  if (g.state === 'arrive' && g.clock > ECLIPSE.descend) {
    // It lands on what KILO has built: every golden gate strikes it, and that knocks its core open.
    const n = world.gatesUp.length;
    if (n > 0) { openGuardian(world, g, 'network'); world.hurtGuardian(n, 'network'); } else startAttack(world, g);
  }
  else if (g.state === 'charge' && g.clock > ECLIPSE.telegraph) { setState(g, 'strike'); world.emit('strike', { attack: g.attack, x: g.x, z: g.z }); }
  else if (g.state === 'strike' && g.clock > ECLIPSE.strike) openGuardian(world, g, 'spent');
  else if (g.state === 'open' && g.clock > (g.hot ? ECLIPSE.rage : ECLIPSE.open)) { if (g.hot) startAttack(world, g); else moveOn(g); } // overheated, it stands and strikes again and again
  else if (g.state === 'glide') {
    const t = Math.min(1, g.clock / ECLIPSE.glide), k = t * t * (3 - 2 * t), to = perchPoint(g.perch);
    g.x = g.from.x + (to.x - g.from.x) * k; g.z = g.from.z + (to.z - g.from.z) * k;
    if (t >= 1) startAttack(world, g);
  }
}

function moveOn(g) { g.perch = 1 - g.perch; g.from = { x: g.x, z: g.z }; g.slip = 0; setState(g, 'glide'); }

/** `by`: 'spent' after its own strike, or 'network' when golden gates catch it landing. */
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
      g.marks.push({ x: kilo.x + Math.cos(a) * 5.2, z: kilo.z + Math.sin(a) * 5.2 });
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

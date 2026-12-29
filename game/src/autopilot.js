// A pilot that plays by the same rules as a person: it only holds arrow directions. Tests use it to look for exploits
// and unfair moments, and the ?shot= scenes use it so every screenshot is a real run.
// It imagines flying each circle worth drawing, counts who would be inside and who would be in the way, and flies the best.
import { ARENA_RADIUS, BULL, CHAIN, FOES, GATE, OLE, PLAYER, TRAIL, groupFactor } from './forge_rules.js';
import { dizzy, lasts } from './foe_minds.js';
import { insidePolygon } from './loop_geometry.js';
import { crossGates } from './golden_gates.js';

const TAU = Math.PI * 2;

export const SKILL = {
  // `gold`: whether it plans to close on golden gates or only happens to.
  novice: { think: 0.5, wobble: 0.8, fear: 0.35, radii: [2.6, 3.3], goals: 0.4, blur: 0.9, gold: false },
  regular: { think: 0.26, wobble: 0.4, fear: 0.8, radii: [2.1, 2.7, 3.3], goals: 1, blur: 0.4, gold: true },
  expert: { think: 0.1, wobble: 0.1, fear: 1.3, radii: [1.8, 2.2, 2.7, 3.3, 3.9], goals: 1.7, blur: 0, gold: true },
};

export class Autopilot {
  constructor(skill = SKILL.expert, seed = 7) {
    this.skill = skill;
    this.seed = seed;
    this.plan = null;
    this.thought = 0;
    this.out = { x: 0, z: 0 };
  }

  random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** The direction to hold now, as {x, z} of -1, 0, 1. */
  decide(world, dt) {
    if (this.plan) this.follow(world);
    this.thought -= dt;
    if (this.thought > 0) return this.out;
    this.thought = this.skill.think * (0.7 + this.random() * 0.6);
    this.choose(world);
    const w = this.skill.wobble;
    const want = heading(world.kilo, this.plan);
    this.avoid(world, want);
    this.out = quantize(want.x + (this.random() - 0.5) * w, want.z + (this.random() - 0.5) * w);
    return this.out;
  }

  /** Count how far around the planned circle KILO has already drawn. */
  follow(world) {
    const p = this.plan, k = world.kilo, s = world.stats;
    if (p.circuits !== s.circuits) { p.turned = 0; p.angle = null; p.circuits = s.circuits; }
    const a = Math.atan2(k.z - p.z, k.x - p.x);
    if (p.angle !== null && Math.abs(Math.hypot(k.x - p.x, k.z - p.z) - p.radius) < p.radius * 0.45) p.turned = Math.max(0, p.turned + wrap(a - p.angle) * p.spin);
    p.angle = a;
  }

  choose(world) {
    const spots = [], b = world.bull;
    for (const f of world.foes) spots.push({ x: f.x + f.vx * 0.5, z: f.z + f.vz * 0.5 });
    for (const h of world.herds) spots.push({ x: h.x, z: h.z });
    if (dizzy(b)) spots.push({ x: b.x, z: b.z });
    let best = null;
    const consider = (plan) => {
      if (Math.hypot(plan.x, plan.z) + plan.radius > ARENA_RADIUS - 0.9) return;
      plan.worth = this.imagine(world, plan) + (this.random() - 0.5) * this.skill.blur * 160;
      if (best === null || plan.worth > best.worth) best = plan;
    };
    if (this.plan) { consider(this.plan); if (best) best.worth += Math.abs(best.worth) * 0.15 + 15; } // finish what was begun
    const base = { turned: 0, angle: null, circuits: world.stats.circuits };
    for (const s of spots) for (const radius of this.skill.radii) for (const spin of [1, -1]) consider({ ...base, x: s.x, z: s.z, radius, spin });
    this.plan = best ?? { ...base, x: 0, z: 0, radius: 4, spin: 1, worth: 0 };
  }

  /** Fly the circle in imagination: points per second it would earn, less what the enemies on the way would cost. */
  imagine(world, plan) {
    const dt = 0.07;
    const k = { x: world.kilo.x, z: world.kilo.z };
    const b = world.bull, sum = (BULL.radius + PLAYER.radius) * PLAYER.graze;
    let turned = plan.turned, angle = Math.atan2(k.z - plan.z, k.x - plan.x), t = 0, risk = 0, early = -Infinity;
    const gates = this.skill.gold ? world.gates : [], path = [], ties = world.anchors.map((a) => ({ ...world.tieAt(a), gate: a.gate, s: a.s, at: -1 }));
    while (turned < TAU * 1.02 && t < 4.2) {
      const h = heading(k, plan);
      const from = { x: k.x, z: k.z };
      k.x += h.x * PLAYER.speed * dt; k.z += h.z * PLAYER.speed * dt;
      t += dt;
      path.push({ x: k.x, z: k.z });
      const hit = gates.length > 0 && crossGates(gates, from, k);
      if (hit) {
        for (const tie of ties) if (tie.gate === hit.gate && (tie.at < 0 || (path.length - tie.at) * dt * PLAYER.speed > GATE.apart)) early = Math.max(early, (this.region(world, tie, path, hit, t) - risk * this.skill.fear) / (t + 0.4));
        ties.push({ gate: hit.gate, x: k.x, z: k.z, at: path.length - 1 });
      }
      const a = Math.atan2(k.z - plan.z, k.x - plan.x);
      if (Math.hypot(k.x - plan.x, k.z - plan.z) < plan.radius * 1.4) turned = Math.max(0, turned + wrap(a - angle) * plan.spin);
      angle = a;
      const soon = Math.max(0.25, 1 - t * 0.3);
      if (b && (b.state === 'aim' || b.state === 'charge')) { // where he will be on his line by then
        const go = b.state === 'aim' ? lasts(world, b) - b.clock : 0, run = Math.max(0, t - go) * BULL.charge, sx = Math.sin(b.aim), sz = Math.cos(b.aim);
        const d = t < go ? 9 : Math.hypot(b.x + sx * run - k.x, b.z + sz * run - k.z) - sum;
        if (d < 0.6 && run < 14) risk += soon * (0.6 - d) * 400;
      } else if (b && Math.hypot(b.x - k.x, b.z - k.z) < BULL.radius + 0.6) risk += soon * 40; // solid, so a detour and not a wound
    }
    if (t > TRAIL.life) return -risk;
    return Math.max(early, (this.gain(world, plan, t) - risk * this.skill.fear) / (t + 0.4));
  }

  /** What closing at `hit` on gold from the tie `tie` would be worth, `t` seconds from now. */
  region(world, tie, path, hit, t) {
    const poly = [{ x: tie.x, z: tie.z }];
    if (tie.at < 0) for (let i = 0; i < world.trail.length; i += 3) if (world.trail[i].s > tie.s) poly.push(world.trail[i]);
    for (let i = Math.max(0, tie.at); i < path.length; i += 1) poly.push(path[i]);
    if (insidePolygon(poly, 0, 0)) return 0;
    return this.value(world, (p) => insidePolygon(poly, p.x, p.z), t, GATE.power);
  }

  /** What the finished circle would be worth `t` seconds from now. */
  gain(world, plan, t) { const reach = plan.radius - 0.2; return this.value(world, (p) => Math.hypot(p.x - plan.x, p.z - plan.z) < reach, t, 1); }

  /** The worth of a region that holds what `inside` says, `t` seconds from now. */
  value(world, inside, t, power) {
    const { goals } = this.skill, b = world.bull;
    let caught = 0, base = 0;
    for (const f of world.foes) if (inside(drift(f, t))) { caught += 1; base += FOES[f.kind].score; }
    let gain = base * power * groupFactor(caught) * Math.sqrt(world.chain) * (caught >= CHAIN.raise ? 1.25 : 1); // only a real group raises the combo
    const dormant = caught > 0 ? world.docks.find((d) => !d.live) : null;
    if (dormant) gain += goals * 300 * Math.min(caught, GATE.cells - dormant.cells);
    if (dizzy(b) && t < lasts(world, b) - b.clock && inside(b)) gain += goals * 1500 * power;
    if (world.time + t < world.oleUntil) gain *= OLE.power;
    return gain;
  }

  /** Last-moment reflex on top of the plan. */
  avoid(world, want) {
    const k = world.kilo, b = world.bull;
    if (!b || !(b.state === 'charge' || (b.state === 'aim' && b.clock > lasts(world, b) * BULL.lock))) return;
    const sx = Math.sin(b.aim), sz = Math.cos(b.aim), dx = k.x - b.x, dz = k.z - b.z, ahead = dx * sx + dz * sz, side = dx * sz - dz * sx;
    if (ahead < 0 || Math.abs(side) > BULL.radius + 1) return;
    const out = side < 0 ? -1 : 1, power = 2.4 * (1 - Math.abs(side) / (BULL.radius + 1.6));
    want.x += sz * out * power * this.skill.fear; want.z -= sx * out * power * this.skill.fear;
  }
}

/** Unit direction that eases a body onto the plan's circle and around it. */
function heading(k, p) {
  const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  const pull = Math.max(-1.4, Math.min(2.2, ((d - p.radius) / p.radius) * 2.2));
  const x = -nz * p.spin - nx * pull, z = nx * p.spin - nz * pull, m = Math.hypot(x, z) || 1;
  return { x: x / m, z: z / m };
}

/** Where a bug will be `t` seconds from now: it runs on for a moment, then stops. */
function drift(f, t) { const glide = Math.min(t, 1.2) * 0.7; return { x: f.x + f.vx * glide, z: f.z + f.vz * glide }; }

function wrap(a) {
  let d = a % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function quantize(x, z) {
  if (Math.hypot(x, z) < 0.05) return { x: 0, z: 0 };
  const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) };
}

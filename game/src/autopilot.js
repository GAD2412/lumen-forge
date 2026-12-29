// A pilot that plays by the same rules as a person: it only holds arrow directions. Tests use it to look for exploits
// and unfair moments, and the ?shot= scenes use it so every screenshot is a real run.
// It imagines flying each circle worth drawing, counts who would be inside and who would be in the way, and flies the best.
import { ARENA_RADIUS, CHAIN, CONDUIT, ECLIPSE, FOES, groupFactor, PLAYER, POWER, RELAY, SPAWN, STINGER, WISP } from './forge_rules.js';
import { dangerous } from './foe_minds.js';
import { insidePolygon } from './loop_geometry.js';
import { crossNetwork, route } from './circuit_network.js';

const TAU = Math.PI * 2;

export const SKILL = {
  // `conduits`: whether it plans to close on live conduits or only happens to.
  novice: { think: 0.5, wobble: 0.8, fear: 0.35, radii: [2.3, 3], goals: 0.4, blur: 0.9, conduits: false },
  regular: { think: 0.26, wobble: 0.4, fear: 0.8, radii: [1.7, 2.2, 2.8], goals: 1, blur: 0.4, conduits: true },
  expert: { think: 0.1, wobble: 0.1, fear: 1.3, radii: [1.35, 1.7, 2.2, 2.8, 3.4], goals: 1.7, blur: 0, conduits: true },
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
    if (p.circuits !== s.circuits || p.severed !== s.severed) { p.turned = 0; p.angle = null; p.circuits = s.circuits; p.severed = s.severed; }
    const a = Math.atan2(k.z - p.z, k.x - p.x);
    if (p.angle !== null && Math.abs(Math.hypot(k.x - p.x, k.z - p.z) - p.radius) < p.radius * 0.45) p.turned = Math.max(0, p.turned + wrap(a - p.angle) * p.spin);
    p.angle = a;
  }

  choose(world) {
    const spots = [];
    for (const f of world.foes) if (f.kind !== 'mine') spots.push({ x: f.x + f.vx * 0.5, z: f.z + f.vz * 0.5 });
    for (const s of world.swarms) spots.push({ x: s.x, z: s.z });
    for (const r of world.relays) if (!r.live) { spots.push({ x: r.x, z: r.z }); spots.push({ x: r.x * 0.8, z: r.z * 0.8 }); }
    if (world.guardian) spots.push({ x: world.guardian.x, z: world.guardian.z });
    spots.push({ x: 0, z: 0 });
    if (this.skill.conduits) for (const w of world.fields) if (w.kind === 'gravity') spots.push({ x: w.x, z: w.z }); // it knows what a well is for
    let best = null;
    const consider = (plan) => {
      if (Math.hypot(plan.x, plan.z) + plan.radius > ARENA_RADIUS - 0.75) return;
      plan.worth = this.imagine(world, plan) + (this.random() - 0.5) * this.skill.blur * 160;
      if (best === null || plan.worth > best.worth) best = plan;
    };
    if (this.plan) { consider(this.plan); if (best) best.worth += Math.abs(best.worth) * 0.15 + 15; } // finish what was begun
    const base = { turned: 0, angle: null, circuits: world.stats.circuits, severed: world.stats.severed };
    const g = world.guardian, sweep = g && this.skill.conduits ? [ECLIPSE.perch * Math.sin(Math.PI / 3) + 0.25] : []; // wide enough to cross the conduits beside it
    for (const s of spots) for (const radius of g && s.x === g.x ? [...this.skill.radii, ...sweep] : this.skill.radii) for (const spin of [1, -1]) consider({ ...base, x: s.x, z: s.z, radius, spin });
    this.plan = best ?? { ...base, x: 0, z: 0, radius: 4, spin: 1, worth: 0 };
  }

  /** Fly the circle in imagination: points per second it would earn, less what the enemies on the way would cost. */
  imagine(world, plan) {
    const dt = 0.07;
    const k = { x: world.kilo.x, z: world.kilo.z };
    const g = world.guardian;
    let turned = plan.turned, angle = Math.atan2(k.z - plan.z, k.x - plan.x), t = 0, risk = 0, early = -Infinity;
    const wires = this.skill.conduits ? world.conduits : [], path = [], ties = world.anchors.map((a) => ({ ...a, at: -1 }));
    while (turned < TAU * 1.02 && t < 3.9) {
      const h = heading(k, plan);
      const from = { x: k.x, z: k.z };
      k.x += h.x * PLAYER.speed * dt; k.z += h.z * PLAYER.speed * dt;
      t += dt;
      path.push({ x: k.x, z: k.z });
      const hit = wires.length > 0 && crossNetwork(wires, from, k);
      if (hit) {
        for (const tie of ties) early = Math.max(early, (this.region(world, tie, path, hit, t) - risk * this.skill.fear) / (t + 0.4));
        ties.push({ conduit: hit.conduit, along: hit.s, x: k.x, z: k.z, at: path.length - 1 });
      }
      const a = Math.atan2(k.z - plan.z, k.x - plan.x);
      if (Math.hypot(k.x - plan.x, k.z - plan.z) < plan.radius * 1.4) turned = Math.max(0, turned + wrap(a - angle) * plan.spin);
      angle = a;
      const soon = Math.max(0.25, 1 - t * 0.3);
      for (const f of world.foes) {
        if (f.kind === 'mine' ? f.age + t < 1.3 : f.kind !== 'stinger' || f.stun > t || f.state === 'rest' || f.age + t < SPAWN.warp) continue;
        const glide = f.kind === 'stinger' && f.state === 'dash' ? Math.min(t, STINGER.dashTime - f.clock) : Math.min(t, 0.9);
        const d = Math.hypot(f.x + f.vx * glide - k.x, f.z + f.vz * glide - k.z) - (f.radius + PLAYER.radius) * PLAYER.graze;
        if (d < 0.45) risk += soon * (0.45 - d) * 260;
      }
      if (g) {
        if (Math.hypot(g.x - k.x, g.z - k.z) < ECLIPSE.radius + 0.7) risk += soon * 40; // solid, so a detour and not a wound
        const strikeIn = g.state === 'charge' ? ECLIPSE.telegraph - g.clock : g.state === 'strike' ? 0 : 9;
        if (t > strikeIn - 0.1 && t < strikeIn + ECLIPSE.strike + 0.1 && underMark(g, k)) risk += 160;
      }
    }
    return Math.max(early, (this.gain(world, plan, t) - risk * this.skill.fear) / (t + 0.4));
  }

  /** What closing at `hit` on a conduit from the anchor `tie` would be worth, `t` seconds from now. */
  region(world, tie, path, hit, t) {
    const poly = [{ x: tie.x, z: tie.z }], goals = this.skill.goals, g = world.guardian;
    if (tie.at < 0) for (let i = 0; i < world.trail.length; i += 3) if (world.trail[i].s > tie.s) poly.push(world.trail[i]);
    for (let i = Math.max(0, tie.at); i < path.length; i += 1) poly.push(path[i]);
    poly.push(...route(hit, { conduit: tie.conduit, s: tie.along }));
    let caught = 0, base = 0;
    for (const f of world.foes) {
      const p = drift(world, f, t);
      if (!insidePolygon(poly, p.x, p.z)) continue;
      if (f.kind === 'mine') return 0;
      if (f.kind === 'wisp' && !openAt(f, t)) continue;
      caught += 1; base += FOES[f.kind].score;
    }
    const { options } = world, power = options.power && caught >= CONDUIT.group ? CONDUIT.power[tie.conduit === hit.conduit ? 1 : 2] : 1;
    let gain = base * power * catchWorth(caught, world);
    const dormant = caught > 0 && options.feed ? world.relays.find((r) => !r.live) : null;
    if (dormant) gain += goals * 380 * Math.min(caught, RELAY.cells - dormant.cells);
    if (g && g.state === 'open' && t < openLeft(world, g) && insidePolygon(poly, g.x, g.z)) gain += goals * 1300 * 1.5;
    if (world.ignitable && insidePolygon(poly, 0, 0)) gain += 5000;
    return gain;
  }

  /** What the finished circle would be worth `t` seconds from now. */
  gain(world, plan, t) {
    const reach = plan.radius - 0.2, goals = this.skill.goals, g = world.guardian;
    let caught = 0, base = 0;
    for (const f of world.foes) {
      const p = drift(world, f, t), d = Math.hypot(p.x - plan.x, p.z - plan.z);
      if (f.kind === 'mine') { if (d < plan.radius + 0.7) return 0; continue; }
      if (d > reach || (f.kind === 'wisp' && !openAt(f, t))) continue;
      caught += 1; base += FOES[f.kind].score;
    }
    let gain = base * catchWorth(caught, world);
    if (caught > 0) for (const r of world.relays) if (!r.live && Math.hypot(r.x - plan.x, r.z - plan.z) < reach) gain += goals * 380 * Math.min(caught, RELAY.cells - r.cells);
    if (g && Math.hypot(g.x - plan.x, g.z - plan.z) < reach) {
      if (g.state === 'open' && t < openLeft(world, g)) gain += goals * 1300;
      else if (g.state === 'strike' || (g.state === 'charge' && t > ECLIPSE.telegraph - g.clock + ECLIPSE.strike)) gain += goals * 900;
    }
    if (world.ignitable && Math.hypot(plan.x, plan.z) < reach) gain += 5000;
    return gain;
  }

  /** Last-moment reflex on top of the plan. */
  avoid(world, want) {
    const k = world.kilo, g = world.guardian;
    const push = (x, z, power) => { const m = Math.hypot(x, z) || 1; want.x += (x / m) * power * this.skill.fear; want.z += (z / m) * power * this.skill.fear; };
    for (const f of world.foes) {
      if (!dangerous(f) && !(f.kind === 'mine' && f.age > 0.6)) continue;
      const ax = k.x + k.vx * 0.1 - f.x - f.vx * 0.12, az = k.z + k.vz * 0.1 - f.z - f.vz * 0.12, a = Math.hypot(ax, az);
      const reach = f.radius + 1.15;
      if (a < reach) push(ax, az, 2.4 * (1 - a / reach));
    }
    if (!g || g.state !== 'charge' || g.clock < ECLIPSE.telegraph - 0.55 || !underMark(g, k)) return;
    if (g.attack === 'ember') {
      const m = g.marks.reduce((b, c) => (Math.hypot(c.x - k.x, c.z - k.z) < Math.hypot(b.x - k.x, b.z - k.z) ? c : b));
      push(k.x - m.x, k.z - m.z, 2);
    } else push(g.z - k.z, k.x - g.x, 2);
  }
}

/** A group is worth more than its parts, and only a real group raises the combo. */
const catchWorth = (n, world) => groupFactor(n) * Math.sqrt(world.chain) * (n >= CHAIN.raise ? 1.25 : 1);

/** Unit direction that eases a body onto the plan's circle and around it. */
function heading(k, p) {
  const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  const pull = Math.max(-1.4, Math.min(2.2, ((d - p.radius) / p.radius) * 2.2));
  const x = -nz * p.spin - nx * pull, z = nx * p.spin - nz * pull, m = Math.hypot(x, z) || 1;
  return { x: x / m, z: z / m };
}

/** Where a machine will be `t` seconds from now, with the wells and storms at work on it. */
function drift(world, f, t) {
  let glide = Math.min(t, 1.2) * 0.7, x = f.x, z = f.z;
  for (const w of world.fields) if (w.kind === 'tempest' && Math.hypot(w.x - x, w.z - z) < POWER.tempest.reach) glide *= POWER.tempest.slow;
  x += f.vx * glide; z += f.vz * glide;
  for (const w of world.fields) {
    const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz);
    if (w.kind !== 'gravity' || d > POWER.gravity.reach || d < POWER.gravity.orbit) continue;
    const k = Math.min(d - POWER.gravity.orbit, POWER.gravity.pull * 0.7 * Math.min(t, w.until - world.time)) / d;
    x += dx * k; z += dz * k;
  }
  return { x, z };
}

const openLeft = (world, g) => world.time >= ECLIPSE.overheat ? 99 : ECLIPSE.open + ECLIPSE.openPerRelay * world.relaysLive - g.clock;

function openAt(wisp, t) {
  return wisp.state === 'shut' ? t > WISP.shut - wisp.clock + 0.1 : t < WISP.open - wisp.clock - 0.1;
}

function underMark(g, k) {
  if (g.attack === 'ember') return g.marks.some((m) => Math.hypot(m.x - k.x, m.z - k.z) < ECLIPSE.emberRadius + 0.5);
  return g.marks.some((m) => {
    const dx = k.x - m.x, dz = k.z - m.z, sx = Math.sin(m.angle), sz = Math.cos(m.angle);
    return dx * sx + dz * sz > 0 && Math.abs(dx * sz - dz * sx) < ECLIPSE.lanceWidth / 2 + 0.6;
  });
}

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

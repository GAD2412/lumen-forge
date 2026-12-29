// The whole 60-second game as pure rules: no rendering, no DOM, no clock of its own. Same seed + same input = same run.
import { ARENA_RADIUS, CHAIN, CONDUIT, DIRECTOR, ECLIPSE, FOES, groupFactor, MINE, PHASES, PLAYER, POWER, RELAY, REWARD, RUN_SECONDS, SPAWN, TRAIL } from './forge_rules.js';
import { closeLoop, crossSegments, encloses, findTrailCrossing, polygonArea } from './loop_geometry.js';
import { CONDUITS, crossNetwork, nearestOnConduit, ownerOf, route, standing } from './circuit_network.js';
import { bump, dangerous, inStrike, keepOnFloor, makeFoe, mineArmed, moveFoe, moveGuardian, moveSwarms, openGuardian, perchPoint } from './foe_minds.js';

const STAR = { x: 0, z: 0 };

export class ForgeWorld {
  constructor(seed = 1, options = {}) {
    // Each part of the Living Circuit can be switched off, to measure what it is worth.
    this.options = { conduits: true, arcs: true, relays: [0, 1, 2], hold: true, power: true, feed: true, ...options };
    this.reset(seed);
  }

  reset(seed = 1) {
    this.rng = seed >>> 0;
    this.nextId = 0;
    this.time = 0;
    this.over = false;
    this.phase = 0;
    this.events = [];
    this.kilo = { x: PLAYER.start.x, z: PLAYER.start.z, vx: 0, vz: 0, radius: PLAYER.radius, integrity: PLAYER.integrity, mercy: 0 };
    this.trail = [];
    this.headS = 0;
    this.faded = []; // line that ran out a moment ago, so a loop that comes back too late can be explained
    this.anchors = []; // where the trail crosses live conduits, oldest first
    this.foes = [];
    this.swarms = [];
    this.relays = RELAY.angles.map((a, i) => ({ index: i, x: Math.cos(a) * RELAY.orbit, z: Math.sin(a) * RELAY.orbit, cells: 0, live: false, liveAt: 0, readyAt: 0 }));
    this.shorted = [0, 0, 0]; // until when each arc is dark
    this.spent = [0, 0, 0, 0, 0, 0]; // until when each conduit is refilling
    this.fields = []; // GRAVITY wells and TEMPEST storms still at work
    this.guardian = null;
    this.guardianDown = false;
    this.ignited = false;
    this.ignitedAt = 0;
    this.chain = 1;
    this.chainClock = 0;
    this.score = 0;
    this.spawnClock = 1.5;
    this.countdown = 10;
    this.stats = { captured: 0, largest: 0, bestChain: 1, circuits: 0, living: 0, livingRun: 0, bestLivingRun: 0, hits: 0, severed: 0, spoiled: 0, firstCapture: null, byKind: {} };
    this.tally = { captures: 0, relays: 0, guardian: 0, ignition: 0, survive: 0, flawless: 0 };
    this.addSwarm(0, -0.2, 4, SPAWN.warp, SPAWN.doze);
    this.pushTrailPoint(this.kilo.x, this.kilo.z);
  }

  random() {
    let t = (this.rng = (this.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  emit(type, data = {}) { this.events.push({ type, time: this.time, ...data }); }

  get relaysLive() { return this.relays.reduce((n, r) => n + (r.live ? 1 : 0), 0); }
  get ignitable() { return this.guardianDown && !this.ignited; } // breaking ECLIPSE is enough; relays are the way to break it in time
  /** Unhurt to the end, and not by hiding: at least one relay has to be back. */
  get flawless() { return this.survived && this.stats.hits === 0 && this.relaysLive > 0; }
  /** Three ways a run ends: 'won' with the star burning, 'survived' with it dark, 'looped' when KILO is out. */
  get outcome() { return !this.over ? null : this.ignited ? 'won' : this.survived ? 'survived' : 'looped'; }
  get survived() { return this.over && this.kilo.integrity > 0; }

  /** Advance one fixed step with the held direction (ix, iz), each -1, 0 or 1. */
  step(dt, ix, iz) {
    if (this.over) return;
    this.time += dt;
    this.advancePhase();
    this.moveKilo(dt, ix, iz);
    this.direct(dt);
    this.fields = this.fields.filter((f) => this.time < f.until);
    moveSwarms(this, dt);
    for (const foe of this.foes) moveFoe(this, foe, dt);
    this.foes = this.foes.filter((f) => !f.gone && !(f.kind === 'mine' && f.age > MINE.life));
    this.swarms = this.swarms.filter((s) => this.foes.some((f) => f.swarm === s));
    if (this.guardian) moveGuardian(this, dt);
    this.checkHarm(dt);
    if (this.chainClock > 0) {
      this.chainClock -= dt;
      if (this.chainClock <= 0 && this.chain > 1) { this.chain = 1; this.emit('chainLost'); }
    }
    if (!this.over && this.time >= RUN_SECONDS - 1e-6) this.finish();
  }

  advancePhase() {
    const next = PHASES[this.phase + 1];
    if (next && this.time >= next.from) { this.phase += 1; this.emit('phase', { index: this.phase, name: next.name }); }
    const left = Math.ceil(RUN_SECONDS - this.time);
    if (left <= this.countdown && left > 0) { this.countdown = left - 1; this.emit('tick', { left }); }
  }

  // ---- KILO and the plasma trail -------------------------------------------------------------------------------

  moveKilo(dt, ix, iz) {
    const k = this.kilo;
    const m = Math.hypot(ix, iz) || 1;
    const ease = 1 - Math.exp(-dt / PLAYER.response);
    k.vx += ((ix / m) * PLAYER.speed - k.vx) * ease;
    k.vz += ((iz / m) * PLAYER.speed - k.vz) * ease;
    const from = { x: k.x, z: k.z };
    k.x += k.vx * dt; k.z += k.vz * dt;
    keepOnFloor(this, k, dt);
    k.mercy = Math.max(0, k.mercy - dt);
    this.fadeTrail();
    const to = { x: k.x, z: k.z };
    const moved = Math.hypot(to.x - from.x, to.z - from.z);
    if (moved < 1e-7) return;
    this.headS += moved;
    if (!this.crossOwnTrail(from, to)) this.crossConduits(from, to);
    if (this.faded.length > 1) this.crossFaded(from, to);
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(to.x - last.x, to.z - last.z) >= TRAIL.sample) this.pushTrailPoint(to.x, to.z);
  }

  pushTrailPoint(x, z) { this.trail.push({ x, z, born: this.time, s: this.headS }); }

  restartTrail(x, z) {
    this.trail.length = 0;
    this.faded.length = 0;
    this.anchors.length = 0;
    this.pushTrailPoint(x, z);
  }

  get hold() { return this.options.hold ? CONDUIT.hold : TRAIL.life; }

  /** When a point of the line will be gone. Line drawn since an anchor lives as long as that anchor does. */
  trailEnd(point) {
    let end = point.born + TRAIL.life;
    for (const a of this.anchors) if (a.s <= point.s) end = Math.max(end, a.born + this.hold);
    return end;
  }

  fadeTrail() {
    while (this.anchors.length > 0 && this.time - this.anchors[0].born > this.hold) {
      const [a] = this.anchors.splice(0, 1);
      if (this.anchors.length === 0) this.emit('anchorLost', { x: a.x, z: a.z });
    }
    while (this.trail.length > 0 && this.time > this.trailEnd(this.trail[0])) this.faded.push({ ...this.trail.shift(), gone: this.time });
    while (this.faded.length > 0 && this.time - this.faded[0].gone > 0.9) this.faded.shift();
  }

  /** The line crossed itself. With something inside it is a circuit; with nothing inside only that small loop is let go. */
  crossOwnTrail(from, to) {
    const hit = findTrailCrossing(this.trail, from, to, this.headS, TRAIL.neck);
    if (!hit) return false;
    if (this.completeCircuit(closeLoop(this.trail, hit), hit, [])) { this.restartTrail(hit.x, hit.z); return true; }
    const p = this.trail[hit.index], s = p.s + Math.hypot(hit.x - p.x, hit.z - p.z);
    this.trail.length = hit.index + 1;
    this.trail.push({ x: hit.x, z: hit.z, born: p.born, s });
    this.anchors = this.anchors.filter((a) => a.s <= s);
    this.headS = s + Math.hypot(to.x - hit.x, to.z - hit.z);
    return false;
  }

  /** KILO came back to line that had just run out: nothing closes, and the player is told why. */
  crossFaded(from, to) {
    for (let i = 0; i + 1 < this.faded.length; i += 1) {
      const hit = this.headS - this.faded[i + 1].s > TRAIL.neck && crossSegments(from, to, this.faded[i], this.faded[i + 1]);
      if (!hit) continue;
      if (this.worth([hit, ...this.faded.slice(i + 1), ...this.trail]) > 0) this.emit('late', { x: hit.x, z: hit.z });
      this.faded.length = 0;
      return;
    }
  }

  get conduits() {
    if (!this.options.conduits) return [];
    const live = standing(this.relays, this.shorted.map((t) => this.options.arcs && this.time >= t));
    return this.spent.some((t) => this.time < t) ? live.filter((c) => this.time >= this.spent[c.id]) : live;
  }

  /** The region a crossing at `hit` closes with an earlier anchor: along the line, then back through the network. */
  conduitRegion(anchor, hit) {
    const poly = [{ x: anchor.x, z: anchor.z }];
    for (const p of this.trail) if (p.s > anchor.s) poly.push({ x: p.x, z: p.z });
    poly.push({ x: hit.x, z: hit.z }, ...route({ conduit: hit.conduit, s: hit.s }, { conduit: anchor.conduit, s: anchor.along }));
    return poly;
  }

  /** The anchor that catches the most from here, as {poly, via, count}; the newest wins a tie. */
  bestRegion(hit) {
    let best = null;
    for (const anchor of this.anchors) {
      const poly = this.conduitRegion(anchor, hit);
      if (polygonArea(poly) < TRAIL.minArea) continue;
      const count = this.worth(poly), a = anchor.conduit.id, b = hit.conduit.id;
      if (count > 0 && (best === null || count >= best.count)) best = { poly, count, via: a === b ? [a] : [a, b], lent: poly.length - poly.findIndex((p) => p.x === hit.x && p.z === hit.z) };
    }
    return best;
  }

  crossConduits(from, to) {
    const hit = crossNetwork(this.conduits, from, to);
    if (!hit) return;
    const region = this.bestRegion(hit), { conduit } = hit;
    if (region && this.completeCircuit(region.poly, hit, region.via, region.lent)) this.restartTrail(hit.x, hit.z);
    const last = this.anchors[this.anchors.length - 1];
    if (last && last.conduit === conduit && this.headS - last.s < 2) this.anchors.pop(); // weaving over one conduit is one crossing
    const relay = this.relays[ownerOf(conduit, hit.s)];
    this.anchors.push({ conduit, along: hit.s, relay: relay.index, x: hit.x, z: hit.z, s: this.headS, born: this.time });
    this.emit('anchor', { x: hit.x, z: hit.z, relay: relay.index });
    if (this.time >= relay.readyAt) this.answer(relay, hit);
  }

  /** A relay answers KILO's crossing, then needs time to charge again. */
  answer(relay, hit) {
    relay.readyAt = this.time + RELAY.recharge;
    const kind = ['solar', 'gravity', 'tempest'][relay.index], power = POWER[kind], at = kind === 'gravity' ? this.wellAhead(hit) : { x: hit.x, z: hit.z };
    this.emit('answer', { relay: relay.index, kind, ...at, from: { x: hit.x, z: hit.z } });
    if (!this.options.relays.includes(relay.index)) return;
    if (this.guardian) this.answerGuardian(kind);
    if (kind === 'solar') this.shove(at.x, at.z, power.reach, power.force, power.stun);
    else this.fields.push({ kind, ...at, until: this.time + power.time });
  }

  /** The relays fight ECLIPSE in their own way, but only a loop can finish it. */
  answerGuardian(kind) {
    const g = this.guardian;
    if (g.state === 'arrive') return;
    if (kind === 'solar' && g.health > 1) this.hurtGuardian(1, 'solar'); // burns a plate off
    if (kind === 'gravity' && g.state !== 'open') openGuardian(this, g, 'gravity'); // drags it down, and its core lies open
    if (kind === 'tempest') { g.stall = POWER.tempest.time; this.emit('stall', { x: g.x, z: g.z }); } // its clock crawls: a late strike, or a long window
  }

  /** A strike that hits an arc shorts it for a while. */
  shortArcs(hits) {
    for (const c of CONDUITS.slice(3)) if (c.ends.every((e) => this.relays[e].live) && c.points.some((p) => hits(p.x, p.z))) { this.shorted[c.id - 3] = this.time + ECLIPSE.short; this.emit('shorted', { conduit: c.id }); }
  }

  /** GRAVITY opens where KILO is heading, but always on open floor, with room to fly round it. */
  wellAhead({ x, z }) {
    const { vx, vz } = this.kilo, v = Math.hypot(vx, vz) || 1, p = { x: x + (vx / v) * POWER.gravity.ahead, z: z + (vz / v) * POWER.gravity.ahead };
    for (const r of this.relays) { const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz) || 1; if (d < 2.6) { p.x = r.x + (dx / d) * 2.6; p.z = r.z + (dz / d) * 2.6; } }
    const d = Math.hypot(p.x, p.z), room = ARENA_RADIUS - 2.3;
    return d > room ? { x: (p.x * room) / d, z: (p.z * room) / d } : p;
  }

  severTrail(index, foe) {
    const p = this.trail[index];
    this.emit('sever', { x: p.x, z: p.z, lost: this.trail.slice(0, index + 1).map(({ x, z }) => ({ x, z })), by: foe.id });
    this.trail.splice(0, index + 1);
    this.anchors = this.anchors.filter((a) => this.trail.length > 0 && a.s >= this.trail[0].s);
    this.stats.severed += 1;
  }

  /**
   * What KILO would catch by going straight to the best closing edge near him: {x, z, held, guardian, via, poly}, or null.
   * It asks the same geometry as the real closing, so what it marks is what a clean finish takes.
   */
  preview() {
    const k = this.kilo, { trail } = this, spots = [];
    for (let i = 0; i + 1 < trail.length && this.headS - trail[i + 1].s >= TRAIL.neck; i += 3) {
      const d = Math.hypot(trail[i].x - k.x, trail[i].z - k.z);
      if (d < CONDUIT.reach) spots.push({ d, x: trail[i].x, z: trail[i].z, via: [], lent: 0, poly: () => [...trail.slice(i), k] });
    }
    if (this.anchors.length > 0) for (const conduit of this.conduits) {
      const p = nearestOnConduit(conduit, k.x, k.z);
      if (!p || p.d > CONDUIT.reach || p.d < 0.05) continue;
      const region = this.bestRegion(p);
      if (region) spots.push({ d: p.d, x: p.x, z: p.z, via: region.via, lent: region.lent, poly: () => region.poly });
    }
    let best = null;
    for (const s of spots) {
      const poly = s.poly(), caught = this.foes.filter((f) => this.capturable(f) && encloses(poly, f.x, f.z, 0));
      const g = this.guardian, guardian = Boolean(g && g.state === 'open' && encloses(poly, g.x, g.z, 0)), star = this.ignitable && encloses(poly, STAR.x, STAR.z, 0), worth = caught.length + (guardian ? 6 : 0) + (star ? 9 : 0) - s.d * 0.25;
      if ((caught.length > 0 || guardian || star) && polygonArea(poly) >= TRAIL.minArea && (best === null || worth > best.worth)) best = { x: s.x, z: s.z, held: caught.map((f) => f.id), guardian, star, via: s.via, lent: s.lent, poly, worth };
    }
    return best;
  }

  // ---- circuits, relays, the star ------------------------------------------------------------------------------

  capturable(foe) {
    if (foe.kind === 'mine' || foe.age < SPAWN.warp || foe.gone) return false;
    return !(foe.kind === 'wisp' && foe.state === 'shut' && foe.stun <= 0);
  }

  /** How much a region holds that closing it would act on. */
  worth(poly) {
    let n = this.foes.reduce((sum, f) => sum + (this.capturable(f) && encloses(poly, f.x, f.z, f.radius * 0.45) ? 1 : 0), 0);
    const g = this.guardian;
    if (g && g.state === 'open' && encloses(poly, g.x, g.z, 0.2)) n += 6;
    if (this.ignitable && encloses(poly, STAR.x, STAR.z, 0)) n += 9;
    return n;
  }

  /** Close a region; `via` lists the conduits that lent it its last `lent` sides. False when there was nothing in it to act on. */
  completeCircuit(poly, at, via = [], lent = via.length) {
    if (polygonArea(poly) < TRAIL.minArea) return false;
    const holds = (body, slack) => encloses(poly, body.x, body.z, slack);
    const caught = this.foes.filter((f) => this.capturable(f) && holds(f, f.radius * 0.45));
    const g = this.guardian;
    const guardianHeld = g && g.state !== 'arrive' && holds(g, 0.2);
    const guardianHit = guardianHeld && g.state === 'open' && g.recoil <= 0;
    const igniting = this.ignitable && holds(STAR, 0);
    const mine = this.foes.find((f) => f.kind === 'mine' && mineArmed(f) && holds(f, 0));
    if (mine && (caught.length > 0 || guardianHit)) {
      mine.gone = true;
      this.stats.spoiled += 1;
      this.breakChain();
      this.emit('spoiled', { x: mine.x, z: mine.z, poly });
      return true;
    }
    for (const f of this.foes) if (f.kind === 'wisp' && !f.gone && !this.capturable(f) && f.age > SPAWN.warp && holds(f, 0)) this.emit('deflect', { x: f.x, z: f.z });
    if (guardianHeld && !guardianHit) this.emit('deflect', { x: g.x, z: g.z, guardian: true });
    const inside = this.relays.find((r) => !r.live && holds(r, 0));
    if (caught.length === 0 && !guardianHit && !igniting) {
      if (inside) this.emit('idle', { x: inside.x, z: inside.z }); // round a relay, but with no machine to feed it
      return false;
    }
    for (const f of caught) f.gone = true;
    const s = this.stats, living = via.length > 0;
    s.circuits += 1;
    s.livingRun = living ? s.livingRun + 1 : 0;
    for (const id of via) this.spent[id] = this.time + CONDUIT.refill;
    if (living) { s.living += 1; s.bestLivingRun = Math.max(s.bestLivingRun, s.livingRun); }
    s.bestChain = Math.max(s.bestChain, this.chain);
    const power = this.options.power ? CONDUIT.power[via.length] : 1;
    const points = caught.length > 0 ? this.scoreCapture(caught, power) : 0;
    // A plain loop feeds the relay it goes round; a Living Circuit sends the light down the conduits to the nearest one.
    const relay = caught.length === 0 ? null : inside ?? (living && this.options.feed ? this.nearestDormant(at) : null);
    this.emit('circuit', {
      poly, x: at.x, z: at.z, via, lent, power, points, chain: this.chain, relay: relay ? relay.index : -1, run: s.livingRun,
      caught: caught.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z })), area: polygonArea(poly),
    });
    this.extendChain(caught.length > 0 && caught.length < CHAIN.raise ? 0 : 1);
    if (relay) this.chargeRelay(relay, caught.length);
    if (guardianHit) this.hurtGuardian(ECLIPSE.loop[living ? 1 : 0], 'loop');
    if (igniting) this.igniteStar();
    return true;
  }

  nearestDormant(at) {
    let best = null;
    for (const r of this.relays) if (!r.live && (best === null || Math.hypot(r.x - at.x, r.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z))) best = r;
    return best;
  }

  scoreCapture(caught, power = 1) {
    const base = caught.reduce((n, f) => n + FOES[f.kind].score, 0);
    const points = Math.round(base * groupFactor(caught.length) * this.chain * power) * (this.ignited ? 2 : 1);
    this.score += points;
    this.tally.captures += points;
    const s = this.stats;
    s.captured += caught.length;
    s.largest = Math.max(s.largest, caught.length);
    if (s.firstCapture === null) s.firstCapture = this.time;
    for (const f of caught) s.byKind[f.kind] = (s.byKind[f.kind] ?? 0) + 1;
    return points;
  }

  extendChain(by) {
    this.chain = Math.min(CHAIN.max, this.chain + by);
    this.chainClock = CHAIN.window;
  }

  breakChain() {
    if (this.chain > 1) this.emit('chainLost');
    this.chain = 1;
    this.chainClock = 0;
  }

  award(kind, points, data) {
    this.score += points;
    this.tally[kind] += points;
    this.emit('award', { kind, points, ...data });
  }

  chargeRelay(relay, cells) {
    relay.cells = Math.min(RELAY.cells, relay.cells + cells);
    if (relay.cells < RELAY.cells) { this.emit('charge_relay', { index: relay.index, x: relay.x, z: relay.z, cells: relay.cells }); return; }
    relay.live = true;
    relay.liveAt = this.time;
    this.emit('relay', { index: relay.index, x: relay.x, z: relay.z, live: this.relaysLive });
    this.award('relays', REWARD.relay, { x: relay.x, z: relay.z, label: 'RELAY RESTORED' });
    this.kilo.integrity = Math.min(PLAYER.integrity, this.kilo.integrity + 1); // a relay mends one segment
    this.shove(relay.x, relay.z, RELAY.pulse, 8, RELAY.stun);
    if (this.relaysLive === 3) this.award('relays', REWARD.allRelays, { x: 0, z: 0, label: 'STAR CORE EXPOSED' });
    if (this.guardian && this.guardian.state !== 'arrive') this.hurtGuardian(1, 'relay');
  }

  /** Push every enemy near (x, z) outward and stun it: a stunned enemy is harmless and easy to circle. */
  shove(x, z, reach, force, stun) {
    for (const f of this.foes) {
      if (f.kind === 'mine' || f.gone) continue;
      const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > reach) continue;
      const k = force * (1 - (d / reach) * 0.65);
      f.vx = (dx / d) * k; f.vz = (dz / d) * k;
      f.stun = Math.max(f.stun, stun);
      if (f.kind !== 'wisp') { f.state = 'roam'; f.clock = 0; }
    }
  }

  /** `by`: 'loop', 'network' as it lands, 'relay' as one comes back, or 'solar'. */
  hurtGuardian(amount, by) {
    const g = this.guardian;
    if (!g) return; // the same loop can restore a relay whose strike already broke it
    g.health = Math.max(0, g.health - amount);
    g.recoil = ECLIPSE.recoil;
    this.emit('guardianHit', { x: g.x, z: g.z, health: g.health, amount, by });
    if (g.health > 0) { if (by === 'loop') g.slip = ECLIPSE.slip; return; }
    this.guardian = null;
    this.guardianDown = true;
    this.emit('guardianDown', { x: g.x, z: g.z });
    this.award('guardian', REWARD.guardian, { x: g.x, z: g.z, label: 'ECLIPSE BROKEN' });
    this.shove(g.x, g.z, 14, 6, 2);
  }

  igniteStar() {
    this.ignited = true;
    this.ignitedAt = this.time;
    let swept = 0;
    for (const f of this.foes) {
      if (f.gone) continue;
      if (f.kind !== 'mine') { swept += FOES[f.kind].score; this.stats.captured += 1; }
      f.gone = true;
    }
    this.score += swept;
    this.tally.captures += swept;
    this.emit('ignite', { x: 0, z: 0 });
    this.award('ignition', REWARD.ignition, { x: 0, z: 0, label: 'STAR REIGNITED' });
    this.spawnClock = 0.9;
  }

  // ---- danger --------------------------------------------------------------------------------------------------

  checkHarm() {
    const k = this.kilo;
    for (const f of this.foes) if (!f.gone && f.kind !== 'mine' && f.age >= SPAWN.warp && !dangerous(f) && Math.hypot(f.x - k.x, f.z - k.z) < (f.radius + k.radius) * PLAYER.graze) bump(this, f);
    if (k.mercy > 0 || this.ignited) return; // the star tames everything: a run that is won cannot be lost
    const g = this.guardian;
    let source = null;
    for (const f of this.foes) {
      if (!f.gone && dangerous(f) && Math.hypot(f.x - k.x, f.z - k.z) < (f.radius + k.radius) * PLAYER.graze) { source = f; break; }
    }
    if (!source && g && g.state !== 'arrive') {
      if (inStrike(g, k.x, k.z, k.radius)) source = g;
    }
    if (source) this.hurtKilo(source);
  }

  hurtKilo(source) {
    const k = this.kilo;
    k.integrity -= 1;
    k.mercy = PLAYER.mercy;
    this.stats.hits += 1;
    if (source.kind === 'mine') source.gone = true;
    this.breakChain();
    this.shove(k.x, k.z, 4.2, 9, 1.3);
    this.emit('hurt', { x: k.x, z: k.z, left: k.integrity, by: source.kind ?? 'eclipse' });
    if (k.integrity <= 0) this.finish();
  }

  finish() {
    this.over = true;
    const survived = this.kilo.integrity > 0;
    if (survived) {
      this.time = RUN_SECONDS;
      this.award('survive', REWARD.survive, { x: this.kilo.x, z: this.kilo.z, label: 'SURVIVED' });
      if (this.flawless) this.award('flawless', REWARD.flawless, { x: this.kilo.x, z: this.kilo.z, label: 'NO HITS' });
    }
    this.emit('over', { survived, ignited: this.ignited });
  }

  // ---- the director: what arrives, when, and where -------------------------------------------------------------

  direct(dt) {
    const guardianDue = this.relaysLive === 3 ? ECLIPSE.earliest : ECLIPSE.arrive;
    if (!this.guardian && !this.guardianDown && this.time >= guardianDue) this.summonGuardian();
    this.spawnClock -= dt;
    if (this.spawnClock > 0) return;
    const threat = this.foes.reduce((n, f) => n + FOES[f.kind].threat, 0);
    const wanted = this.ignited ? DIRECTOR.ignited.threat : DIRECTOR.threat[this.phase] + DIRECTOR.perRelay * this.relaysLive;
    this.spawnClock = this.ignited ? DIRECTOR.ignited.clock : DIRECTOR.clock[this.phase];
    const count = (kind) => this.foes.reduce((n, f) => n + (f.kind === kind ? 1 : 0), 0);
    const room = (kind) => count(kind) < DIRECTOR.caps[kind][this.phase];
    if (!this.ignited && room('mine') && this.random() < 0.3) this.spawnOne('mine');
    if (threat >= wanted) return;
    const menu = [['scarab', count('scarab') < 4 ? 6 : 2.5]];
    if (!this.ignited) for (const [kind, weight] of [['stinger', [0, 2.6, 1.7, 1.6, 0.8]], ['sever', [0, 0, 2.4, 1.3, 0.6]], ['wisp', [0, 0, 0, 2.6, 1.4]]]) if (room(kind)) menu.push([kind, weight[this.phase]]);
    let roll = this.random() * menu.reduce((n, m) => n + m[1], 0);
    const pick = (menu.find((m) => (roll -= m[1]) <= 0) ?? menu[0])[0];
    if (pick === 'scarab') {
      const spot = this.findSpawn();
      this.addSwarm(spot.x, spot.z, 3 + Math.floor(this.random() * (DIRECTOR.swarm[this.phase] - 2)), 0);
    } else this.spawnOne(pick);
  }

  summonGuardian() {
    const k = this.kilo, spots = ECLIPSE.perches.map((_, i) => perchPoint(i));
    const perch = Math.hypot(spots[0].x - k.x, spots[0].z - k.z) > Math.hypot(spots[1].x - k.x, spots[1].z - k.z) ? 0 : 1, { x, z } = spots[perch];
    this.guardian = { kind: 'eclipse', x, z, perch, radius: ECLIPSE.radius, health: ECLIPSE.health, state: 'arrive', clock: 0, age: 0, recoil: 0, stall: 0, slip: 0, attacks: 0, attack: 'lance', marks: [] };
    if (this.phase < 4) { this.phase = 4; this.emit('phase', { index: 4, name: PHASES[4].name }); }
    this.emit('guardian', { x, z });
    this.shove(x, z, 3.4, 7, 1);
  }

  /** A place for something new: on the floor, clear of KILO, his path ahead, the relays and other enemies. */
  findSpawn(room = 1) {
    const k = this.kilo;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 14; i += 1) {
      const a = this.random() * Math.PI * 2, d = 2.4 + Math.sqrt(this.random()) * (ARENA_RADIUS - 3.8);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const gap = Math.min(Math.hypot(x - k.x, z - k.z), Math.hypot(x - k.x - k.vx * 0.6, z - k.z - k.vz * 0.6));
      if (gap < SPAWN.clearance + room) continue;
      let score = -Math.abs(gap - DIRECTOR.distance) * 0.4;
      for (const r of this.relays) {
        const dr = Math.hypot(x - r.x, z - r.z);
        if (dr < 1.8) score -= 9;
        else if (!r.live && dr < 3.2) score += 1.6; // an enemy beside a dormant relay is an invitation
      }
      for (const f of this.foes) if (Math.hypot(x - f.x, z - f.z) < 2.6) score -= f.kind === 'mine' ? 5 : 1.8;
      if (this.guardian && Math.hypot(x - this.guardian.x, z - this.guardian.z) < 2.8) score -= 9;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best ?? { x: -k.x * 0.8, z: -k.z * 0.8 };
  }

  spawnOne(kind) {
    const p = this.findSpawn(kind === 'mine' ? 0 : 1);
    this.foes.push(makeFoe(this, kind, p.x, p.z));
    this.emit('spawn', { x: p.x, z: p.z, kind });
  }

  addSwarm(x, z, size, age, stun = 0) {
    const swarm = { x, z, tx: x, tz: z, wait: 1.6, spread: 0.7 + size * 0.12 };
    this.swarms.push(swarm);
    for (let i = 0; i < size; i += 1) {
      const a = (i / size) * Math.PI * 2;
      this.foes.push(makeFoe(this, 'scarab', x + Math.cos(a) * swarm.spread, z + Math.sin(a) * swarm.spread, { swarm, slot: i / size, age, stun }));
    }
    this.emit('spawn', { x, z, kind: 'scarab' });
  }

  /** The numbers the results screen shows: all of them recorded during the run, none invented. */
  report() {
    const s = this.stats;
    return {
      score: this.score, time: this.time, survived: this.survived, outcome: this.outcome, ignited: this.ignited, guardianDown: this.guardianDown,
      captured: s.captured, largest: s.largest, bestChain: s.bestChain, relays: this.relaysLive, hits: s.hits, tally: { ...this.tally },
      goals: { relays: this.relaysLive === 3, guardian: this.guardianDown, ignite: this.ignited },
    };
  }
}

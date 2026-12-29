// The whole 60-second game as pure rules: no rendering, no DOM, no clock of its own. Same seed + same input = same run.
import { ARENA_RADIUS, CHAIN, DIRECTOR, DOCK, ECLIPSE, FOES, GATE, HERD, PHASES, PLAYER, REWARD, RUN_SECONDS, SPAWN, TRAIL, groupFactor } from './forge_rules.js';
import { closeLoop, crossSegments, encloses, findTrailCrossing, polygonArea } from './loop_geometry.js';
import { crossGates, nearestOnGate, onGate } from './golden_gates.js';
import { bare, bump, dangerous, inStrike, isBug, keepOnFloor, makeFoe, moveFoe, moveGuardian, moveHerds, perchPoint } from './foe_minds.js';

const STAR = { x: 0, z: 0 }, TAU = Math.PI * 2;

export class ForgeWorld {
  constructor(seed = 1, options = {}) {
    // The three ideas of this version can be switched off, to measure what each one is worth.
    this.options = { gates: true, herd: true, living: true, ...options };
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
    this.anchors = []; // where the trail went through golden gates, oldest first
    this.foes = [];
    this.herds = [];
    this.docks = GATE.angles.map((a, index) => ({ index, x: Math.cos(a) * DOCK.orbit, z: Math.sin(a) * DOCK.orbit, cells: 0, live: false }));
    this.spent = [0, 0, 0]; // until when each gate is dark
    this.turn = 0; this.spin = 0; // how far the gates have turned, and how fast they turn now
    this.guardian = null;
    this.guardianDown = false;
    this.sweptAt = 0;
    this.ignited = false;
    this.chain = 1;
    this.chainClock = 0;
    this.score = 0;
    this.spawnClock = 2;
    this.goldieIn = DIRECTOR.goldie[0];
    this.countdown = 10;
    this.stats = { captured: 0, largest: 0, bestChain: 1, circuits: 0, golden: 0, hits: 0, firstCapture: null, byKind: {} };
    this.tally = { captures: 0, gates: 0, guardian: 0, ignition: 0, survive: 0, flawless: 0 };
    this.addHerd(0, 5, 3, SPAWN.warp, SPAWN.doze);
    this.pushTrailPoint(this.kilo.x, this.kilo.z);
  }

  random() {
    let t = (this.rng = (this.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  emit(type, data = {}) { this.events.push({ type, time: this.time, ...data }); }

  get powered() { return this.docks.reduce((n, d) => n + (d.live ? 1 : 0), 0); }
  /** The gates that stand on the floor, and the ones of them that can close a loop right now. */
  get gatesUp() { return this.options.gates ? this.docks.filter((d) => d.live).map((d) => d.index) : []; }
  get gates() { return this.gatesUp.filter((i) => this.time >= this.spent[i]); }
  get overdrive() { return this.options.living && this.time >= ECLIPSE.overheat; }
  get ignitable() { return this.guardianDown && !this.ignited; }
  /** Unhurt to the end, and not by hiding: at least one gate has to stand. */
  get flawless() { return this.survived && this.stats.hits === 0 && this.powered > 0; }
  /** Three ways a run ends: 'won' with the star burning, 'survived' with it dark, 'looped' when KILO is out. */
  get outcome() { return !this.over ? null : this.ignited ? 'won' : this.survived ? 'survived' : 'looped'; }
  get survived() { return this.over && this.kilo.integrity > 0; }

  /** Advance one fixed step with the held direction (ix, iz), each -1, 0 or 1. */
  step(dt, ix, iz) {
    if (this.over) return;
    this.time += dt;
    this.advancePhase();
    this.spin += ((this.overdrive ? GATE.spin : 0) - this.spin) * (1 - Math.exp(-dt * 1.5));
    this.turn += this.spin * dt;
    this.moveKilo(dt, ix, iz);
    this.direct(dt);
    moveHerds(this, dt);
    for (const foe of this.foes) moveFoe(this, foe, dt);
    this.foes = this.foes.filter((f) => !f.gone && !(f.kind === 'goldie' && f.age > DIRECTOR.stay));
    this.herds = this.herds.filter((h) => this.foes.some((f) => f.herd === h));
    if (this.guardian) { moveGuardian(this, dt); this.sweepGuardian(); }
    this.checkHarm();
    if (this.chainClock > 0) {
      this.chainClock -= dt;
      if (this.chainClock <= 0 && this.chain > 1) { this.chain = 1; this.emit('chainLost'); }
    }
    if (!this.over && this.time >= RUN_SECONDS - 1e-6) this.finish();
  }

  advancePhase() {
    const next = PHASES[this.phase + 1];
    if (next && this.time >= next.from) {
      this.phase += 1; this.emit('phase', { index: this.phase, name: next.name });
      if (this.overdrive && this.options.gates) for (const d of this.docks) if (!d.live) this.raise(d, true); // the forge throws everything it has into the last ten seconds
    }
    const left = Math.ceil(RUN_SECONDS - this.time);
    if (left <= this.countdown && left > 0) { this.countdown = left - 1; this.emit('tick', { left }); }
  }

  // ---- KILO and the plasma line --------------------------------------------------------------------------------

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
    if (!this.crossOwnTrail(from, to)) this.flyThrough(from, to);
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

  /** When a point of the line will be gone. Line drawn since a gate lives as long as its tie to the gate does. */
  trailEnd(point) {
    let end = point.born + TRAIL.life;
    for (const a of this.anchors) if (a.s <= point.s) end = Math.max(end, a.born + GATE.hold);
    return end;
  }

  fadeTrail() {
    while (this.anchors.length > 0 && this.time - this.anchors[0].born > GATE.hold) {
      const [a] = this.anchors.splice(0, 1);
      if (this.anchors.length === 0) this.emit('anchorLost', this.tieAt(a));
    }
    while (this.trail.length > 0 && this.time > this.trailEnd(this.trail[0])) this.faded.push({ ...this.trail.shift(), gone: this.time });
    while (this.faded.length > 0 && this.time - this.faded[0].gone > 0.9) this.faded.shift();
  }

  /** The line crossed itself. With something inside it is a loop; with nothing inside only that small loop is let go. */
  crossOwnTrail(from, to) {
    const hit = findTrailCrossing(this.trail, from, to, this.headS, TRAIL.neck);
    if (!hit) return false;
    if (this.completeCircuit(closeLoop(this.trail, hit), hit)) { this.restartTrail(hit.x, hit.z); return true; }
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

  /** Where a tie is now: it slides with its gate when the gates turn. */
  tieAt(anchor) { return onGate(anchor.gate, anchor.along, this.turn); }

  /** What coming back to the gate at `hit` closes: along the line from the earlier crossing, then back along the gate. */
  goldRegion(anchor, hit) {
    const poly = [this.tieAt(anchor)];
    for (const p of this.trail) if (p.s > anchor.s) poly.push({ x: p.x, z: p.z });
    poly.push({ x: hit.x, z: hit.z });
    return poly;
  }

  /** The earlier crossing of this gate that catches the most from here, as {poly, gate, count}; the newest wins. */
  bestRegion(hit) {
    let best = null;
    for (const anchor of this.anchors) {
      if (anchor.gate !== hit.gate || this.headS - anchor.s < GATE.apart) continue;
      const poly = this.goldRegion(anchor, hit);
      if (polygonArea(poly) < TRAIL.minArea || encloses(poly, STAR.x, STAR.z, 0)) continue; // a lap of the forge is no gold loop
      const count = this.worth(poly);
      if (count > 0 && (best === null || count >= best.count)) best = { poly, count, gate: hit.gate };
    }
    return best;
  }

  flyThrough(from, to) {
    const hit = crossGates(this.gates, from, to, this.turn);
    if (!hit) return;
    const region = this.bestRegion(hit);
    if (region && this.completeCircuit(region.poly, hit, hit.gate)) this.restartTrail(hit.x, hit.z);
    const last = this.anchors[this.anchors.length - 1];
    if (last && last.gate === hit.gate && this.headS - last.s < 2) this.anchors.pop(); // weaving over one gate is one crossing
    this.anchors.push({ gate: hit.gate, along: hit.along, s: this.headS, born: this.time });
    this.emit('anchor', { x: hit.x, z: hit.z, gate: hit.gate });
  }

  /**
   * What KILO would catch by going straight to the best closing edge near him: {x, z, held, guardian, star, gate, poly}, or null.
   * It asks the same geometry as the real closing, so what it marks is what a clean finish takes.
   */
  preview() {
    const k = this.kilo, { trail } = this, spots = [], reach = 4.2;
    for (let i = 0; i + 1 < trail.length && this.headS - trail[i + 1].s >= TRAIL.neck; i += 3) {
      const d = Math.hypot(trail[i].x - k.x, trail[i].z - k.z);
      if (d < reach) spots.push({ d, x: trail[i].x, z: trail[i].z, gate: -1, poly: () => [...trail.slice(i), k] });
    }
    if (this.anchors.length > 0) for (const id of this.gates) {
      const p = nearestOnGate(id, k.x, k.z, this.turn), region = p.d < reach && p.d > 0.05 ? this.bestRegion(p) : null;
      if (region) spots.push({ d: p.d, x: p.x, z: p.z, gate: id, poly: () => region.poly });
    }
    let best = null;
    for (const s of spots) {
      const poly = s.poly(), caught = this.foes.filter((f) => this.capturable(f) && encloses(poly, f.x, f.z, 0));
      const g = this.guardian, guardian = Boolean(g && bare(g) && encloses(poly, g.x, g.z, 0)), star = this.ignitable && encloses(poly, STAR.x, STAR.z, 0), worth = caught.length + (guardian ? 6 : 0) + (star ? 9 : 0) - s.d * 0.25;
      if ((caught.length > 0 || guardian || star) && polygonArea(poly) >= TRAIL.minArea && (best === null || worth > best.worth)) best = { x: s.x, z: s.z, held: caught.map((f) => f.id), guardian, star, gate: s.gate, poly, worth };
    }
    return best;
  }

  // ---- loops, gates, the star ----------------------------------------------------------------------------------

  capturable(foe) { return foe.age >= SPAWN.warp && !foe.gone; }

  /** How much a region holds that closing it would act on. */
  worth(poly) {
    let n = this.foes.reduce((sum, f) => sum + (this.capturable(f) && encloses(poly, f.x, f.z, f.radius * 0.45) ? 1 : 0), 0);
    const g = this.guardian;
    if (g && bare(g) && encloses(poly, g.x, g.z, 0.2)) n += 6;
    if (this.ignitable && encloses(poly, STAR.x, STAR.z, 0)) n += 9;
    return n;
  }

  /** Close a region; `gate` is the golden gate that is its last side, or -1. False when there was nothing in it to act on. */
  completeCircuit(poly, at, gate = -1) {
    if (polygonArea(poly) < TRAIL.minArea) return false;
    const holds = (body, slack) => encloses(poly, body.x, body.z, slack);
    const caught = this.foes.filter((f) => this.capturable(f) && holds(f, f.radius * 0.45));
    const g = this.guardian;
    const guardianHeld = g && g.state !== 'arrive' && holds(g, 0.2), guardianHit = guardianHeld && bare(g) && g.recoil <= 0;
    const igniting = this.ignitable && holds(STAR, 0);
    if (guardianHeld && !guardianHit) this.emit('deflect', { x: g.x, z: g.z });
    if (caught.length === 0 && !guardianHit && !igniting) return false;
    for (const f of caught) f.gone = true;
    const s = this.stats, golden = gate >= 0, power = golden ? GATE.power : 1;
    s.circuits += 1;
    if (golden) s.golden += 1;
    if (golden) this.spent[gate] = this.time + (this.overdrive ? 0.5 : 1) * GATE.refill;
    s.bestChain = Math.max(s.bestChain, this.chain);
    const points = caught.length > 0 ? this.scoreCapture(caught, power) : 0;
    const dock = caught.length > 0 ? this.nearestDormant(at) : null; // every catch powers the next gate
    this.emit('circuit', {
      poly, x: at.x, z: at.z, gate, power, points, chain: this.chain, dock: dock ? dock.index : -1,
      caught: caught.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z })), area: polygonArea(poly),
    });
    this.extendChain(caught.length > 0 && caught.length < CHAIN.raise ? 0 : 1);
    if (dock) this.feed(dock, caught.length);
    if (guardianHit) this.hurtGuardian(ECLIPSE.loop[golden ? 1 : 0], 'loop');
    if (igniting) this.igniteStar();
    return true;
  }

  nearestDormant(at) {
    let best = null;
    for (const d of this.docks) if (!d.live && (best === null || Math.hypot(d.x - at.x, d.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z))) best = d;
    return best;
  }

  scoreCapture(caught, power = 1) {
    const base = caught.reduce((n, f) => n + FOES[f.kind].score, 0);
    const points = Math.round(base * groupFactor(caught.length) * this.chain * power) * (this.ignited || this.overdrive ? 2 : 1);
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

  /** Light from a catch runs to a dock; what one does not need goes on to the next. */
  feed(dock, cells) {
    dock.cells += cells;
    if (dock.cells < GATE.cells) { this.emit('charge_gate', { index: dock.index, x: dock.x, z: dock.z, cells: dock.cells }); return; }
    const more = dock.cells - GATE.cells; dock.cells = GATE.cells;
    this.raise(dock);
    const next = more > 0 ? this.nearestDormant(dock) : null;
    if (next) this.feed(next, Math.min(more, GATE.cells - 1)); // one loop raises one gate
  }

  /** `free`: OVERDRIVE raised it, so it pays nothing. */
  raise(dock, free = false) {
    dock.live = true; dock.cells = GATE.cells;
    this.emit('gate', { index: dock.index, x: dock.x, z: dock.z, up: this.powered, free });
    if (!free) this.award('gates', REWARD.gate, { x: dock.x, z: dock.z });
    this.kilo.integrity = Math.min(PLAYER.integrity, this.kilo.integrity + (free ? 0 : 1)); // a gate mends one segment
    const p = onGate(dock.index, 4.2, this.turn);
    this.shove(p.x, p.z, 3.4, GATE.pulse, GATE.stun);
    if (this.guardian && this.guardian.state !== 'arrive' && !free) this.hurtGuardian(1, 'gate');
  }

  /** Push every creature near (x, z) outward and stun it: a stunned one is harmless and easy to circle. */
  shove(x, z, reach, force, stun) {
    for (const f of this.foes) {
      if (f.gone) continue;
      const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > reach) continue;
      const k = force * (1 - (d / reach) * 0.65);
      f.vx = (dx / d) * k; f.vz = (dz / d) * k;
      f.stun = Math.max(f.stun, stun); f.state = 'roam'; f.clock = 0;
    }
  }

  /** In OVERDRIVE the gates turn, and one that sweeps into ECLIPSE tears at it. Only a loop can finish it. */
  sweepGuardian() {
    const g = this.guardian;
    if (!g || !this.overdrive || g.state === 'arrive' || this.time < this.sweptAt || g.health <= 1) return;
    const hit = this.gatesUp.some((id) => { const p = onGate(id, 1, this.turn); return g.x * p.x + g.z * p.z > 0 && Math.abs(g.z * p.x - g.x * p.z) < ECLIPSE.radius * 0.8; });
    if (!hit) return;
    this.sweptAt = this.time + ECLIPSE.sweep;
    this.hurtGuardian(1, 'sweep');
  }

  /** `by`: 'loop', 'network' as it lands, 'gate' as one rises, or 'sweep'. */
  hurtGuardian(amount, by) {
    const g = this.guardian;
    if (!g) return; // the same loop can raise a gate whose strike already broke it
    g.health = Math.max(0, g.health - amount);
    g.recoil = ECLIPSE.recoil;
    this.emit('guardianHit', { x: g.x, z: g.z, health: g.health, amount, by });
    if (g.health > 0) { if (by === 'loop') g.slip = ECLIPSE.slip; return; }
    this.guardian = null;
    this.guardianDown = true;
    this.emit('guardianDown', { x: g.x, z: g.z });
    this.award('guardian', REWARD.guardian, { x: g.x, z: g.z });
    this.shove(g.x, g.z, 14, 6, 2);
  }

  igniteStar() {
    this.ignited = true;
    let swept = 0;
    for (const f of this.foes) {
      if (f.gone) continue;
      swept += FOES[f.kind].score; this.stats.captured += 1;
      f.gone = true;
    }
    this.score += swept;
    this.tally.captures += swept;
    this.emit('ignite', { x: 0, z: 0 });
    this.award('ignition', REWARD.ignition, { x: 0, z: 0 });
    this.spawnClock = 0.9;
  }

  // ---- danger --------------------------------------------------------------------------------------------------

  checkHarm() {
    const k = this.kilo, near = (f) => Math.hypot(f.x - k.x, f.z - k.z) < (f.radius + k.radius) * PLAYER.graze;
    for (const f of this.foes) if (!f.gone && f.age >= SPAWN.warp && !dangerous(f) && near(f)) bump(this, f);
    if (k.mercy > 0 || this.ignited) return; // the star tames everything: a run that is won cannot be lost
    const g = this.guardian;
    let source = this.foes.find((f) => !f.gone && dangerous(f) && near(f)) ?? null;
    if (!source && g && g.state !== 'arrive' && inStrike(g, k.x, k.z, k.radius)) source = g;
    if (source) this.hurtKilo(source);
  }

  hurtKilo(source) {
    const k = this.kilo;
    k.integrity -= 1;
    k.mercy = PLAYER.mercy;
    this.stats.hits += 1;
    this.breakChain();
    this.shove(k.x, k.z, 4.6, 9, 1.3);
    this.emit('hurt', { x: k.x, z: k.z, left: k.integrity, by: source.kind });
    if (k.integrity <= 0) this.finish();
  }

  finish() {
    this.over = true;
    const survived = this.kilo.integrity > 0;
    if (survived) {
      this.time = RUN_SECONDS;
      this.award('survive', REWARD.survive, { x: this.kilo.x, z: this.kilo.z });
      if (this.flawless) this.award('flawless', REWARD.flawless, { x: this.kilo.x, z: this.kilo.z });
    }
    this.emit('over', { survived, ignited: this.ignited });
  }

  // ---- the director: what arrives, when, and where -------------------------------------------------------------

  direct(dt) {
    if (!this.guardian && !this.guardianDown && this.time >= ECLIPSE.arrive) this.summonGuardian();
    if (this.options.herd && !this.ignited && (this.goldieIn -= dt) <= 0) { this.goldieIn = DIRECTOR.goldie[1]; const p = this.findSpawn(); this.addHerd(p.x, p.z, 1, 0, 0, 'goldie'); }
    this.spawnClock -= dt;
    if (this.spawnClock > 0) return;
    const { bugs, clock, stingers, herd, ignited } = DIRECTOR, count = (test) => this.foes.reduce((n, f) => n + (test(f) ? 1 : 0), 0);
    this.spawnClock = this.ignited ? ignited.clock : clock[this.phase];
    if (!this.ignited && count((f) => !isBug(f)) < stingers[this.phase] && this.random() < 0.6) {
      const p = this.findSpawn(1); this.foes.push(makeFoe(this, 'stinger', p.x, p.z)); this.emit('spawn', { x: p.x, z: p.z, kind: 'stinger' }); return;
    }
    const room = (this.ignited ? ignited.bugs : bugs[this.phase]) - count(isBug);
    if (room < 3) return;
    const p = this.findSpawn();
    this.addHerd(p.x, p.z, Math.min(room, 3 + Math.floor(this.random() * (herd[this.phase] - 2))), 0);
  }

  summonGuardian() {
    const k = this.kilo, spots = ECLIPSE.perches.map((_, i) => perchPoint(i));
    const perch = Math.hypot(spots[0].x - k.x, spots[0].z - k.z) > Math.hypot(spots[1].x - k.x, spots[1].z - k.z) ? 0 : 1, { x, z } = spots[perch];
    this.guardian = { kind: 'eclipse', x, z, perch, radius: ECLIPSE.radius, health: ECLIPSE.health, state: 'arrive', clock: 0, age: 0, recoil: 0, slip: 0, attacks: 0, attack: 'lance', marks: [] };
    this.emit('guardian', { x, z });
    this.shove(x, z, 3.6, 7, 1);
  }

  /** A place for something new: on the floor, clear of KILO, his path ahead, the docks and other creatures. */
  findSpawn(room = 0) {
    const k = this.kilo;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 14; i += 1) {
      const a = this.random() * TAU, d = 4.2 + this.random() * 2.4, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const gap = Math.min(Math.hypot(x - k.x, z - k.z), Math.hypot(x - k.x - k.vx * 0.6, z - k.z - k.vz * 0.6));
      if (gap < SPAWN.clearance + room) continue;
      let score = -Math.abs(gap - 6.5) * 0.4;
      for (const r of this.docks) if (Math.hypot(x - r.x, z - r.z) < 2.2) score -= 9;
      for (const f of this.foes) if (Math.hypot(x - f.x, z - f.z) < 3) score -= 1.8;
      if (this.guardian && Math.hypot(x - this.guardian.x, z - this.guardian.z) < 3.4) score -= 9;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best ?? { x: -k.x * 0.8, z: -k.z * 0.8 };
  }

  addHerd(x, z, size, age, stun = 0, kind = 'scarab') {
    const spread = size === 1 ? 0 : HERD.gap * (0.42 + size * 0.09), herd = { x, z, tx: x, tz: z, wait: 1.6, spread };
    this.herds.push(herd);
    for (let i = 0; i < size; i += 1) {
      const a = (i / size) * TAU;
      this.foes.push(makeFoe(this, kind, x + Math.cos(a) * spread, z + Math.sin(a) * spread, { herd, slot: i / size, age, stun }));
    }
    this.emit('spawn', { x, z, kind });
  }

  /** The numbers the results screen shows: all of them recorded during the run, none invented. */
  report() {
    const s = this.stats;
    return {
      score: this.score, time: this.time, survived: this.survived, outcome: this.outcome, ignited: this.ignited, guardianDown: this.guardianDown,
      captured: s.captured, largest: s.largest, bestChain: s.bestChain, gates: this.powered, hits: s.hits, tally: { ...this.tally },
      goals: { gates: this.powered === 3, guardian: this.guardianDown, ignite: this.ignited },
    };
  }
}

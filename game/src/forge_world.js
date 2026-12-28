// The whole 60-second game as pure rules: no rendering, no DOM, no clock of its own. Same seed + same input = same run.
import { ARENA_RADIUS, CHAIN, ECLIPSE, FOES, GROUP_BONUS, MINE, PHASES, PLAYER, RELAY, REWARD, RUN_SECONDS, SPAWN, TRAIL } from './forge_rules.js';
import { closeLoop, crossSegments, encloses, findTrailCrossing, polygonArea } from './loop_geometry.js';
import { inStrike, keepOnFloor, makeFoe, mineArmed, moveFoe, moveGuardian, moveSwarms } from './foe_minds.js';

const STAR = { x: 0, z: 0 };

export class ForgeWorld {
  constructor(seed = 1, options = {}) {
    this.options = { liveWires: true, ...options };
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
    this.tether = null;
    this.foes = [];
    this.swarms = [];
    this.relays = RELAY.angles.map((a, i) => ({ index: i, x: Math.cos(a) * RELAY.orbit, z: Math.sin(a) * RELAY.orbit, cells: 0, live: false, liveAt: 0 }));
    this.guardian = null;
    this.guardianDown = false;
    this.ignited = false;
    this.ignitedAt = 0;
    this.chain = 1;
    this.chainClock = 0;
    this.score = 0;
    this.spawnClock = 2.4;
    this.countdown = 10;
    this.stats = { captured: 0, largest: 0, bestChain: 1, circuits: 0, wireCircuits: 0, hits: 0, severed: 0, spoiled: 0, firstCapture: null, byKind: {} };
    this.tally = { captures: 0, relays: 0, guardian: 0, ignition: 0, survive: 0, flawless: 0 };
    this.addSwarm(0, -0.2, 4, SPAWN.warp);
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
  get ignitable() { return this.guardianDown && this.relaysLive === 3 && !this.ignited; }
  /** Unhurt to the end, and not by hiding: at least one relay has to be back. */
  get flawless() { return this.survived && this.stats.hits === 0 && this.relaysLive > 0; }
  get survived() { return this.over && this.kilo.integrity > 0; }

  /** Advance one fixed step with the held direction (ix, iz), each -1, 0 or 1. */
  step(dt, ix, iz) {
    if (this.over) return;
    this.time += dt;
    this.advancePhase();
    this.moveKilo(dt, ix, iz);
    this.direct(dt);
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
    keepOnFloor(this, k);
    k.mercy = Math.max(0, k.mercy - dt);
    while (this.trail.length > 0 && this.time - this.trail[0].born > TRAIL.life) this.trail.shift();
    const to = { x: k.x, z: k.z };
    const moved = Math.hypot(to.x - from.x, to.z - from.z);
    if (moved < 1e-7) return;
    this.headS += moved;
    if (!this.closeOwnTrail(from, to)) this.closeOnLiveWire(from, to);
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(to.x - last.x, to.z - last.z) >= TRAIL.sample) this.pushTrailPoint(to.x, to.z);
  }

  pushTrailPoint(x, z) { this.trail.push({ x, z, born: this.time, s: this.headS }); }

  restartTrail(x, z) {
    this.trail.length = 0;
    this.tether = null;
    this.pushTrailPoint(x, z);
  }

  closeOwnTrail(from, to) {
    const hit = findTrailCrossing(this.trail, from, to, this.headS, TRAIL.neck);
    if (!hit) return false;
    const poly = closeLoop(this.trail, hit);
    if (polygonArea(poly) < TRAIL.minArea) return false;
    this.restartTrail(hit.x, hit.z);
    this.completeCircuit(poly, hit, false);
    return true;
  }

  /**
   * A restored relay's conduit is a live wire. Crossing one ties the trail to it; crossing a live wire again closes
   * the circuit through the wires (and through the star, when the two wires differ).
   */
  closeOnLiveWire(from, to) {
    if (!this.options.liveWires) return false;
    for (const relay of this.relays) {
      if (!relay.live) continue;
      const hit = crossSegments(from, to, STAR, relay);
      if (!hit) continue;
      const tied = this.tether;
      const start = tied ? this.trail.findIndex((p) => p.s >= tied.s) : -1;
      const whole = start > 0 || (start === 0 && this.trail[0].s - tied.s < 0.5);
      let closed = false;
      if (tied && whole) {
        const poly = [{ x: tied.x, z: tied.z }];
        for (let i = start; i < this.trail.length; i += 1) poly.push({ x: this.trail[i].x, z: this.trail[i].z });
        poly.push({ x: hit.x, z: hit.z });
        if (tied.relay !== relay.index) poly.push({ x: 0, z: 0 });
        if (polygonArea(poly) >= TRAIL.minArea) {
          this.restartTrail(hit.x, hit.z);
          this.completeCircuit(poly, hit, true);
          closed = true;
        }
      }
      this.tether = { relay: relay.index, x: hit.x, z: hit.z, s: this.headS };
      if (!closed) this.emit('tether', { x: hit.x, z: hit.z, relay: relay.index });
      return closed;
    }
    return false;
  }

  severTrail(index, foe) {
    const p = this.trail[index];
    this.emit('sever', { x: p.x, z: p.z, lost: this.trail.slice(0, index + 1).map(({ x, z }) => ({ x, z })), by: foe.id });
    this.trail.splice(0, index + 1);
    if (this.tether && (this.trail.length === 0 || this.trail[0].s > this.tether.s)) this.tether = null;
    this.stats.severed += 1;
  }

  // ---- circuits, relays, the star ------------------------------------------------------------------------------

  capturable(foe) {
    if (foe.kind === 'mine' || foe.age < SPAWN.warp || foe.gone) return false;
    return !(foe.kind === 'wisp' && foe.state === 'shut' && foe.stun <= 0);
  }

  completeCircuit(poly, at, viaWire) {
    const holds = (body, slack) => encloses(poly, body.x, body.z, slack);
    const mine = this.foes.find((f) => f.kind === 'mine' && mineArmed(f) && holds(f, 0));
    if (mine) {
      mine.gone = true;
      this.stats.spoiled += 1;
      this.breakChain();
      this.emit('spoiled', { x: mine.x, z: mine.z, poly });
      return;
    }
    const caught = this.foes.filter((f) => this.capturable(f) && holds(f, f.radius * 0.45));
    const shielded = this.foes.filter((f) => f.kind === 'wisp' && !f.gone && !this.capturable(f) && f.age > SPAWN.warp && holds(f, 0));
    for (const f of shielded) this.emit('deflect', { x: f.x, z: f.z });
    for (const f of caught) f.gone = true;
    const relay = this.relays.find((r) => !r.live && holds(r, 0));
    const g = this.guardian;
    const guardianHeld = g && g.state !== 'arrive' && holds(g, 0.2);
    const guardianHit = guardianHeld && g.state === 'open' && g.recoil <= 0;
    const igniting = this.ignitable && holds(STAR, 0);
    let points = 0;
    if (caught.length > 0) points = this.scoreCapture(caught);
    if (caught.length > 0 || guardianHit || igniting) {
      this.stats.circuits += 1;
      if (viaWire) this.stats.wireCircuits += 1;
      this.stats.bestChain = Math.max(this.stats.bestChain, this.chain);
    }
    this.emit('circuit', {
      poly, x: at.x, z: at.z, viaWire, points, chain: this.chain, relay: relay && caught.length > 0 ? relay.index : -1,
      caught: caught.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z })), area: polygonArea(poly),
    });
    if (caught.length > 0 || guardianHit) this.extendChain();
    if (relay && caught.length > 0) this.chargeRelay(relay, caught.length);
    if (guardianHit) this.hurtGuardian(caught.length >= 3 ? 2 : 1);
    else if (guardianHeld && !guardianHit) this.emit('deflect', { x: g.x, z: g.z, guardian: true });
    if (igniting) this.igniteStar();
  }

  scoreCapture(caught) {
    const base = caught.reduce((n, f) => n + FOES[f.kind].score, 0);
    const group = 1 + GROUP_BONUS * Math.min(caught.length - 1, 5);
    const points = Math.round(base * this.chain * group) * (this.ignited ? 2 : 1);
    this.score += points;
    this.tally.captures += points;
    const s = this.stats;
    s.captured += caught.length;
    s.largest = Math.max(s.largest, caught.length);
    if (s.firstCapture === null) s.firstCapture = this.time;
    for (const f of caught) s.byKind[f.kind] = (s.byKind[f.kind] ?? 0) + 1;
    return points;
  }

  extendChain() {
    this.chain = Math.min(CHAIN.max, this.chain + 1);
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
    if (this.guardian) this.hurtGuardian(1);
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

  hurtGuardian(amount) {
    const g = this.guardian;
    g.health = Math.max(0, g.health - amount);
    g.recoil = ECLIPSE.recoil;
    this.emit('guardianHit', { x: g.x, z: g.z, health: g.health, amount });
    if (g.health > 0) return;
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
    if (k.mercy > 0) return;
    const g = this.guardian;
    let source = null;
    for (const f of this.foes) {
      if (f.gone || f.stun > 0 || f.age < SPAWN.warp || (f.kind === 'mine' && !mineArmed(f))) continue;
      if (Math.hypot(f.x - k.x, f.z - k.z) < (f.radius + k.radius) * PLAYER.graze) { source = f; break; }
    }
    if (!source && g && g.state !== 'arrive') {
      if (Math.hypot(g.x - k.x, g.z - k.z) < ECLIPSE.radius * 0.8 + k.radius * 0.6 || inStrike(g, k.x, k.z, k.radius)) source = g;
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
    this.shove(k.x, k.z, 3.8, 8, 1.3);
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
    const t = this.time;
    const threat = this.foes.reduce((n, f) => n + FOES[f.kind].threat, 0);
    const wanted = this.ignited ? 14 : [4.5, 6, 7.5, 9.5, 6.5][this.phase];
    this.spawnClock = this.ignited ? 0.45 : [1.5, 1.15, 0.95, 0.8, 1.0][this.phase];
    const count = (kind) => this.foes.reduce((n, f) => n + (f.kind === kind ? 1 : 0), 0);
    if (this.phase >= 2 && !this.ignited && count('mine') < (this.phase >= 3 ? 2 : 1) && this.random() < 0.3) this.spawnOne('mine');
    if (threat >= wanted) return;
    const menu = [];
    const offer = (kind, weight, cap) => { if (weight > 0 && (cap === undefined || count(kind) < cap)) menu.push([kind, weight]); };
    offer('scarab', count('scarab') < 3 ? 6 : 2.5);
    offer('stinger', [0, 2.6, 1.7, 1.6, 0.8][this.phase], this.phase >= 3 ? 3 : 2);
    offer('sever', [0, 0, 2.4, 1.3, 0.6][this.phase], this.phase === 3 ? 2 : 1);
    offer('wisp', [0, 0, 0, 2.6, 1.4][this.phase], 3);
    let roll = this.random() * menu.reduce((n, m) => n + m[1], 0);
    const pick = (menu.find((m) => (roll -= m[1]) <= 0) ?? menu[0])[0];
    if (pick === 'scarab') {
      const spot = this.findSpawn();
      this.addSwarm(spot.x, spot.z, 3 + Math.floor(this.random() * (t < 10 ? 2 : 3.6)), 0);
    } else this.spawnOne(pick);
  }

  summonGuardian() {
    this.guardian = { kind: 'eclipse', x: 0, z: -0.4, radius: ECLIPSE.radius, health: ECLIPSE.health, state: 'arrive', clock: 0, age: 0, recoil: 0, attacks: 0, attack: 'lance', marks: [] };
    if (this.phase < 4) { this.phase = 4; this.emit('phase', { index: 4, name: PHASES[4].name }); }
    this.emit('guardian', { x: 0, z: -0.4 });
    if (this.relaysLive > 0) this.hurtGuardian(this.relaysLive);
    this.shove(0, 0, 4, 7, 1);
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
      let score = -Math.abs(gap - 6.5) * 0.4;
      for (const r of this.relays) {
        const dr = Math.hypot(x - r.x, z - r.z);
        if (dr < 1.8) score -= 9;
        else if (!r.live && dr < 3.2) score += 1.6; // an enemy beside a dormant relay is an invitation
      }
      for (const f of this.foes) if (Math.hypot(x - f.x, z - f.z) < 1.9) score -= f.kind === 'mine' ? 5 : 1.5;
      if (score > bestScore) { bestScore = score; best = { x, z }; }
    }
    return best ?? { x: -k.x * 0.8, z: -k.z * 0.8 };
  }

  spawnOne(kind) {
    const p = this.findSpawn(kind === 'mine' ? 0 : 1);
    this.foes.push(makeFoe(this, kind, p.x, p.z));
    this.emit('spawn', { x: p.x, z: p.z, kind });
  }

  addSwarm(x, z, size, age) {
    const swarm = { x, z, tx: x, tz: z, wait: 1.6, spread: 0.62 + size * 0.09 };
    this.swarms.push(swarm);
    for (let i = 0; i < size; i += 1) {
      const a = (i / size) * Math.PI * 2;
      this.foes.push(makeFoe(this, 'scarab', x + Math.cos(a) * swarm.spread, z + Math.sin(a) * swarm.spread, { swarm, slot: i / size, age }));
    }
    this.emit('spawn', { x, z, kind: 'scarab' });
  }

  /** The numbers the results screen shows: all of them recorded during the run, none invented. */
  report() {
    const s = this.stats;
    return {
      score: this.score, time: this.time, survived: this.survived, ignited: this.ignited, guardianDown: this.guardianDown,
      captured: s.captured, largest: s.largest, bestChain: s.bestChain, relays: this.relaysLive, hits: s.hits, tally: { ...this.tally },
      goals: { survive: this.survived, relays: this.relaysLive === 3, flawless: this.flawless },
    };
  }
}

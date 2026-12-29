// Turns the rules into a picture: follows the world each frame and answers every event with light, motion and camera.
import * as T from '../vendor/three.min.js';
import { PALETTE, makeMaterials } from './material_shop.js';
import { BULL, GATE } from './forge_rules.js';
import { CelestialForge } from './celestial_forge.js';
import { StarReactor } from './star_reactor.js';
import { DeepSpace } from './deep_space.js';
import { KiloRobot } from './kilo_robot.js';
import { FoeCast } from './foe_models.js';
import { BullModel } from './bull_bug.js';
import { AnchorMarks, CircuitFlash, GoldEdge, LightOrbs, PlasmaTrail, ShockRings, SparkPool } from './plasma_effects.js';

const KILO_SIZE = 1.45, RIDE_HEIGHT = 2.05;
const PREVIEW_EVERY = 1 / 20; // seconds between looks at what closing now would catch
const CYAN = new T.Color(0.25, 1.3, 1.6), GOLD = new T.Color(1.7, 0.95, 0.3), MINT = new T.Color(0.45, 1.6, 1.0), PINK = new T.Color(1.7, 0.3, 0.75), RED = new T.Color(1.9, 0.35, 0.2), WHITE = new T.Color(1.5, 1.6, 1.7);

export class ForgeView {
  constructor(stage) {
    this.stage = stage; const { scene } = stage;
    this.mats = makeMaterials();
    this.arena = new T.Group(); scene.add(this.arena);
    this.forge = new CelestialForge(this.arena, this.mats);
    this.reactor = new StarReactor(this.arena, this.mats);
    this.space = new DeepSpace(scene, this.mats, stage.renderer);
    this.kilo = new KiloRobot(this.mats); this.kilo.root.scale.setScalar(KILO_SIZE); this.arena.add(this.kilo.root);
    this.shadow = new T.Mesh(new T.CircleGeometry(1.0, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x02040c, transparent: true, opacity: 0.75, depthWrite: false })); this.shadow.position.y = 0.02; this.arena.add(this.shadow);
    // KILO's own mark on the floor. It is drawn over everything, so he is never lost behind a machine.
    this.halo = new T.Mesh(new T.RingGeometry(0.98, 1.1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(0.35, 1.25, 1.45), transparent: true, opacity: 0.8, depthWrite: false })); this.halo.position.y = 0.06; this.halo.renderOrder = 2; this.arena.add(this.halo);
    this.cast = new FoeCast(this.arena, this.mats);
    this.bull = new BullModel(this.mats); this.arena.add(this.bull.root); this.puff = 0;
    this.trail = new PlasmaTrail(this.arena); this.sparks = new SparkPool(this.arena); this.rings = new ShockRings(this.arena); this.flash = new CircuitFlash(this.arena);
    this.orbs = new LightOrbs(this.arena, this.sparks); this.edge = new GoldEdge(this.arena); this.ties = new AnchorMarks(this.arena);
    this.time = 0; this.turn = 0; this.spool = new T.Vector3(); this.point = new T.Vector3();
    this.eye = new T.Vector3(); this.look = new T.Vector3(); this.push = 0; this.lens = { pitch: 0.72, distance: 27.5, z: -0.6, follow: 0.62, mind: 0.3 }; this.free = [3.4, -0.7, 2.7]; // how far KILO may be from the middle of the picture: to a side, up, down
    this.preview = null; this.previewIn = 0; this.ends = []; this.endsLeft = 0; // the anchors of the circuit that has just closed
    this.shown = [0, 1, 2].map(() => ({ live: false, cells: 0, full: 1 })); // what the gates look like: they fill when the light arrives
  }

  /**
   * Draw everything there is once, hidden or not, so that nothing compiles or uploads during play. Hidden things used to
   * reach the graphics card only when a run first showed them, which is why the count of geometries grew on some seeds.
   */
  warm() {
    const { scene, camera, renderer } = this.stage, hidden = [], culled = [], lamps = [];
    this.rings.fire(0, 0, 1, 0xffffff); this.flash.fire([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }], 0xffffff); this.sparks.burst(0, 1, 0, 4, 1, CYAN); this.gameCamera(0);
    scene.traverse((o) => { if (o.isPointLight && !this.arena.getObjectById(o.id)) lamps.push(o); if (!o.visible) hidden.push(o); if (o.frustumCulled) culled.push(o); });
    for (const o of hidden) o.visible = true; for (const o of culled) o.frustumCulled = false;
    for (const on of [true, false]) { for (const l of lamps) l.visible = on; renderer.compile(scene, camera); this.stage.render(); } // the title's lamp makes a second set of shaders
    for (const l of lamps) l.visible = true; for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true;
  }

  reset() {
    this.cast.clear(); this.orbs.clear(); this.bull.root.visible = false; this.kilo.resetPose(); this.stage.shake = 0; this.push = 0;
    this.shown.forEach((r) => { r.live = false; r.cells = 0; r.full = 1; }); this.forge.snap(this.shown); this.reactor.snap(); this.ties.show(null, null, 0); this.edge.show(null, 0); this.preview = null; this.ends = []; this.endsLeft = 0;
  }

  /** The three-quarter view. It goes most of the way with KILO, so he is large and never under the numbers, and leans a little toward the bull. */
  gameCamera(dt, kilo = { x: 0, z: 0 }, bull = null, riding = false) {
    const aspect = this.stage.camera.aspect, fit = Math.max(1, 1.52 / aspect), k = 1 - Math.exp(-dt * 3), { pitch, distance, z, follow, mind } = this.lens, bx = bull ? (bull.x - kilo.x) * mind : 0, bz = bull ? (bull.z - kilo.z) * mind : 0, dist = (distance - this.push * 2.6) * fit;
    this.push = Math.max(0, this.push - dt * 1.5);
    this.look.x += (kilo.x * follow + bx - this.look.x) * k; this.look.z += (z + kilo.z * follow + bz - this.look.z) * k; this.look.y = 0;
    const stay = (v, at, lo, hi) => Math.max(at - hi, Math.min(at - lo, v)), [side, up, down] = this.free; this.look.x = stay(this.look.x, kilo.x, -side, side); this.look.z = stay(this.look.z, kilo.z, riding ? 2.7 : -up, down); // the numbers never cover him
    this.eye.set(this.look.x, Math.sin(pitch) * dist, this.look.z + Math.cos(pitch) * dist);
    this.stage.frame(this.eye, this.look, dt);
  }

  answer(e, world) {
    const { sparks, rings, stage } = this;
    if (e.type === 'circuit') {
      const n = e.caught.length, big = n >= 4, golden = e.gate >= 0;
      const mid = this.flash.fire(e.poly, PALETTE.mint, golden);
      if (golden) { this.forge.surge(e.gate); this.ends = [e.poly[0], { x: e.x, z: e.z }].map(({ x, z }) => ({ x, z, born: Infinity })); this.endsLeft = 0.8; this.closed = e; sparks.burst(e.x, 0.3, e.z, 14, 8, GOLD, { life: 0.7, size: 0.08 }); }
      this.kilo.cheer(); this.push = Math.max(this.push, big ? 0.55 : golden ? 0.4 : 0.2); stage.shake = Math.max(stage.shake, 0.2 + n * 0.06 + e.chain * 0.03);
      if (n === 0) return;
      const dock = e.dock >= 0 ? world.docks[e.dock] : null, to = dock ? { x: dock.x, y: 1.3, z: dock.z } : { x: 0, y: -0.3, z: 0 };
      e.caught.forEach((c, i) => {
        this.cast.capture(c.id, mid.x, mid.z); sparks.burst(c.x, 0.8, c.z, big ? 6 : 9, 6, PINK, { life: 0.5, size: 0.08 });
        this.orbs.send(mid, to, 0.36 + i * 0.07, 0xffb43c, () => { sparks.burst(to.x, 1, to.z, 10, 4, GOLD, { life: 0.5 }); if (dock && i === n - 1) this.fillGates(world); });
      });
      sparks.burst(mid.x, 0.4, mid.z, 14 + n * 6 + e.chain * 3, 9, MINT, { life: 0.8, size: 0.09 });
    } else if (e.type === 'bull') { rings.fire(e.x, e.z, 4, PALETTE.red, 0.9); stage.shake = 0.9; }
    else if (e.type === 'lock') rings.fire(e.x, e.z, 3, PALETTE.red, 0.35);
    else if (e.type === 'charge') { stage.shake = Math.max(stage.shake, 0.45); sparks.burst(e.x, 0.4, e.z, 26, 6, new T.Color(0.6, 0.42, 0.34), { size: 0.2, life: 0.7 }); }
    else if (e.type === 'ole') { this.kilo.cheer(); this.push = Math.max(this.push, 0.4); rings.fire(e.x, e.z, 2.6, PALETTE.amber, 0.55); sparks.burst(e.x, 1, e.z, 26, 7, GOLD, { size: 0.09, life: 0.7 }); }
    else if (e.type === 'crash') { stage.shake = 1.1; rings.fire(e.x, e.z, 4.6, e.gate >= 0 ? 0xffc24d : 0xffffff, 0.55); sparks.burst(e.x, 1.2, e.z, 60, 11, e.gate >= 0 ? GOLD : WHITE, { size: 0.1, life: 0.9 }); sparks.burst(e.x, 0.4, e.z, 30, 6, new T.Color(0.6, 0.45, 0.4), { size: 0.22, life: 1 }); if (e.gate >= 0) this.forge.surge(e.gate); }
    else if (e.type === 'roped') { stage.shake = Math.max(stage.shake, 0.8); this.push = 0.7; rings.fire(e.x, e.z, 4.2, PALETTE.cyan, 0.6, 1); sparks.burst(e.x, 1.6, e.z, 60, 11, CYAN, { size: 0.1, life: 0.9 }); this.kilo.cheer(); }
    else if (e.type === 'sameLoop') rings.fire(e.x, e.z, 2.8, 0x8fa4d0, 0.45, 1);
    else if (e.type === 'gate') { if (e.free) this.fillGates(world); }
    else if (e.type === 'tamed') { stage.shake = 1.1; this.push = 1; this.forge.sweep(0, 0); for (let i = 0; i < 4; i += 1) rings.fire(e.x, e.z, 4 + i * 4, [0xffffff, 0xffd27a, PALETTE.amber, 0xffffff][i], 0.7 + i * 0.28); sparks.burst(e.x, 0.5, e.z, 300, 19, GOLD, { size: 0.1, life: 1.7, up: 1.3 }); this.kilo.cheer(); }
    else if (e.type === 'trample') { this.cast.capture(e.id, e.x, e.z); sparks.burst(e.x, 0.8, e.z, 24, 9, GOLD, { size: 0.09, life: 0.7 }); stage.shake = Math.max(stage.shake, 0.3); }
    else if (e.type === 'hurt') { this.kilo.flinch(); stage.shake = 1; rings.fire(e.x, e.z, 3.4, PALETTE.red, 0.5, 1); sparks.burst(e.x, 1.2, e.z, 60, 9, RED, { size: 0.09, life: 0.8 }); sparks.burst(e.x, 1.2, e.z, 20, 5, CYAN, { life: 0.6 }); }
    else if (e.type === 'anchor') { if (this.endsLeft > 0.7) return; /* the capture is already lighting this spot */ rings.fire(e.x, e.z, 1.2, 0xffffff, 0.4); sparks.burst(e.x, 0.2, e.z, 16, 4.5, WHITE, { life: 0.45 }); }
    else if (e.type === 'late' || e.type === 'anchorLost') { rings.fire(e.x, e.z, 0.9, 0x8fa4d0, 0.45); }
    else if (e.type === 'spawn') rings.fire(e.x, e.z, 2.4, PALETTE.magenta, 0.75);
    else if (e.type === 'bump') sparks.burst(e.x, 0.5, e.z, 8, 4, WHITE, { life: 0.3 });
    else if (e.type === 'bowled') { rings.fire(e.x, e.z, 1.5, PALETTE.amber, 0.4); sparks.burst(e.x, 0.6, e.z, 14, 6, GOLD, { life: 0.5 }); }
  }

  /** The pylons take the light that has just landed; one that is full raises its gate. */
  fillGates(world) {
    this.shown.forEach((s, i) => {
      const d = world.docks[i]; s.cells = Math.max(s.cells, d.cells); if (s.live || !d.live) return;
      s.live = true; this.forge.sweep(d.x, d.z); this.stage.shake = Math.max(this.stage.shake, 0.8); this.push = 0.8;
      this.rings.fire(d.x, d.z, 5, PALETTE.amber, 0.9); this.sparks.burst(d.x, 1, d.z, 120, 10, GOLD, { size: 0.1, life: 1.3, up: 1.2 }); this.onGate?.(i);
    });
  }

  /** Once a frame while the arena is on screen. `spin` is how fast KILO is turning. */
  draw(dt, world, { camera = true } = {}) {
    this.time += dt; const { kilo } = world, t = this.time;
    this.point.set(kilo.x, 0, kilo.z);
    const heading = Math.hypot(kilo.vx, kilo.vz) > 0.5 ? Math.atan2(kilo.vx, kilo.vz) : this.heading ?? Math.PI;
    let spin = (heading - (this.heading ?? heading)) % (Math.PI * 2); if (spin > Math.PI) spin -= Math.PI * 2; if (spin < -Math.PI) spin += Math.PI * 2;
    this.heading = heading; this.turn += ((dt > 0 ? spin / dt : 0) - this.turn) * 0.25;
    const b = world.bull; this.kilo.chased = b && (b.state === 'charge' || (b.state === 'aim' && b.locked)) && Math.hypot(b.x - kilo.x, b.z - kilo.z) < 7 && (kilo.x - b.x) * Math.sin(b.aim) + (kilo.z - b.z) * Math.cos(b.aim) > 0; this.kilo.root.position.copy(this.point); this.shadow.position.x = kilo.x; this.shadow.position.z = kilo.z;
    this.kilo.root.position.y = world.tamed ? RIDE_HEIGHT : 0; this.kilo.root.scale.setScalar(world.tamed ? 1.2 : KILO_SIZE); if (world.tamed) { this.kilo.root.rotation.y = heading; this.kilo.poseRide(dt, 'happy'); } else this.kilo.run(dt, { vx: kilo.vx, vz: kilo.vz, spin: this.turn, power: 0.95 + (world.chain - 1) * 0.12, hurt: kilo.mercy > 0.45 });
    this.kilo.root.visible = kilo.mercy <= 0 || kilo.mercy > 1.05 || Math.sin(t * 38) > -0.35;
    this.halo.position.x = kilo.x; this.halo.position.z = kilo.z; this.halo.scale.setScalar(1 + 0.05 * Math.sin(t * 6));
    this.kilo.nozzle.getWorldPosition(this.spool); this.arena.worldToLocal(this.spool);
    this.trail.update(t, world, Math.hypot(kilo.vx, kilo.vz) > 0.4 ? this.spool : kilo);
    if (Math.hypot(kilo.vx, kilo.vz) > 3 && Math.random() < 0.6) this.sparks.add(this.spool.x, 0.3, this.spool.z, (Math.random() - 0.5) * 2 - kilo.vx * 0.15, 1.2 * Math.random(), (Math.random() - 0.5) * 2 - kilo.vz * 0.15, 0.25, 1.1, 1.5, 0.35, 0.045);
    if ((this.previewIn -= dt) <= 0) { this.previewIn = PREVIEW_EVERY; this.preview = world.over ? null : world.preview(); this.held = new Set(this.preview?.held); }
    this.flash.promise(this.preview?.poly, t); this.edge.show(this.endsLeft > 0.1 ? this.closed : this.preview, t); // the gold side stays for a moment after the loop has shut
    if ((this.endsLeft -= dt) <= 0) this.ends = []; this.ties.show(world, this.preview, t, this.ends); this.cast.sync(world.foes, t, this.held); this.cast.updateLeaving(dt); this.drawBull(dt, t, world);
    const tied = world.anchors[world.anchors.length - 1]?.gate;
    this.shown.forEach((s, i) => { s.full = Math.max(0, Math.min(1, 1 - (world.spent[i] - world.time) / GATE.refill)); s.use = tied === i || this.preview?.gate === i; });
    this.forge.update(dt, t, this.shown, { heat: world.finale && !world.tamed ? 1 : 0, ignited: world.tamed });
    this.reactor.update(dt, t, this.shown.filter((s) => s.live).length, world.tamed); this.space.update(dt, t);
    this.rings.update(dt); this.flash.update(dt); this.orbs.update(dt); this.sparks.update(t, this.stage.camera.aspect);
    if (camera) this.gameCamera(dt, kilo, world.bull, world.tamed);
  }

  /** The bull in his rage, or under KILO once he is tamed. */
  drawBull(dt, t, world) {
    const b = world.bull, { bull, sparks } = this, k = world.kilo, v = Math.hypot(k.vx, k.vz); bull.root.visible = Boolean(b) || world.tamed; if (!bull.root.visible) return;
    if (!b) { bull.place({ x: k.x, z: k.z, vx: k.vx, vz: k.vz, face: this.heading, aim: 0, state: v > 2 ? 'charge' : 'stalk', clock: 1, ropes: BULL.ropes }, t); bull.lane.visible = false; }
    else bull.place(b, t, world);
    if ((this.puff -= dt) > 0) return; const run = b?.state === 'charge', angry = b && (run || b.state === 'aim'); this.puff = angry ? 0.025 : 0.16; // steam from the nose, and dust from the hoofs
    if (angry) { const n = this.arena.worldToLocal(bull.nose()), sx = Math.sin(b.face), sz = Math.cos(b.face); for (const s of [1, -1]) sparks.add(n.x + sz * s * 0.25, n.y, n.z - sx * s * 0.25, sz * s * 2.2 + sx, 0.9, -sx * s * 2.2 + sz, 0.75, 0.8, 0.9, 0.45, 0.2); }
    if (run || (!b && v > 4)) sparks.add(bull.root.position.x + (Math.random() - 0.5) * 2, 0.2, bull.root.position.z + (Math.random() - 0.5) * 2, 0, 1.6 * Math.random(), 0, 0.5, 0.36, 0.3, 0.5, 0.26);
  }

  /** Screen position of a floor point, for the score pop-ups. */
  project(x, y, z) { this.point.set(x, y, z).project(this.stage.camera); return { x: (this.point.x * 0.5 + 0.5) * this.stage.width, y: (-this.point.y * 0.5 + 0.5) * this.stage.height }; }
}

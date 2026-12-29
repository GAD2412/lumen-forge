// Turns the rules into a picture: follows the world each frame and answers every event with light, motion and camera.
import * as T from '../vendor/three.min.js';
import { PALETTE, makeMaterials } from './material_shop.js';
import { CONDUIT, POWER, RELAY } from './forge_rules.js';
import { CONDUITS } from './circuit_network.js';
import { CelestialForge } from './celestial_forge.js';
import { StarReactor } from './star_reactor.js';
import { DeepSpace } from './deep_space.js';
import { KiloRobot } from './kilo_robot.js';
import { FoeCast } from './foe_models.js';
import { EclipseModel } from './eclipse_guardian.js';
import { RELAY_INK, RELAY_TINT } from './relay_machines.js';
import { AnchorMarks, CircuitFlash, FieldMarks, GoldEdge, LightOrbs, PlasmaTrail, ShockRings, SparkPool, StrikeMarks } from './plasma_effects.js';

const KILO_SIZE = 1.36;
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
    this.shadow = new T.Mesh(new T.CircleGeometry(0.58, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x02040c, transparent: true, opacity: 0.5, depthWrite: false })); this.shadow.position.y = 0.02; this.arena.add(this.shadow);
    // KILO's own mark on the floor. It is drawn over everything, so he is never lost behind a machine.
    this.halo = new T.Mesh(new T.RingGeometry(0.6, 0.74, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(0.5, 1.7, 1.9), transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending })); this.halo.position.y = 0.06; this.halo.renderOrder = 6; this.arena.add(this.halo);
    this.cast = new FoeCast(this.arena, this.mats);
    this.eclipse = new EclipseModel(this.mats); this.eclipse.root.visible = false; this.arena.add(this.eclipse.root);
    this.trail = new PlasmaTrail(this.arena); this.sparks = new SparkPool(this.arena); this.rings = new ShockRings(this.arena); this.flash = new CircuitFlash(this.arena);
    this.orbs = new LightOrbs(this.arena, this.sparks); this.marks = new StrikeMarks(this.arena); this.edge = new GoldEdge(this.arena); this.ties = new AnchorMarks(this.arena); this.fields = new FieldMarks(this.arena);
    this.time = 0; this.turn = 0; this.spool = new T.Vector3(); this.point = new T.Vector3();
    this.eye = new T.Vector3(); this.look = new T.Vector3(); this.push = 0; this.lens = { pitch: 0.8, distance: 32, z: 0.35 };
    this.preview = null; this.previewIn = 0; this.ends = []; this.endsLeft = 0; // the anchors of the circuit that has just closed
    this.shown = [0, 1, 2].map(() => ({ live: false, cells: 0, charge: 1 })); // what the relays look like: they fill when the light arrives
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
    this.cast.clear(); this.orbs.clear(); this.eclipse.root.visible = false; this.marks.show(null, 0); this.kilo.resetPose(); this.stage.shake = 0; this.push = 0;
    this.eclipse.mend(); this.shown.forEach((r) => { r.live = false; r.cells = 0; r.charge = 1; }); this.forge.snap(this.shown); this.reactor.snap(); this.ties.show(null, null, 0); this.edge.show(null, 0); this.preview = null; this.ends = []; this.endsLeft = 0;
  }

  /** The fixed three-quarter view of the whole forge. It leans a little toward KILO, and in when something big happens. */
  gameCamera(dt, kilo = { x: 0, z: 0 }) {
    const aspect = this.stage.camera.aspect, fit = Math.max(1, 1.52 / aspect), k = 1 - Math.exp(-dt * 3), { pitch, distance, z } = this.lens, dist = (distance - this.push * 2.6) * fit;
    this.push = Math.max(0, this.push - dt * 1.5);
    this.look.x += (kilo.x * 0.03 - this.look.x) * k; this.look.z += (z + kilo.z * 0.04 - this.look.z) * k; this.look.y = 0;
    this.eye.set(this.look.x, Math.sin(pitch) * dist, this.look.z + Math.cos(pitch) * dist);
    this.stage.frame(this.eye, this.look, dt);
  }

  answer(e, world) {
    const { sparks, rings, stage } = this;
    if (e.type === 'circuit') {
      const n = e.caught.length, big = n >= 4, living = e.via.length > 0;
      const mid = this.flash.fire(e.poly, PALETTE.mint, e.lent);
      for (const i of e.via) this.forge.surge(i);
      if (living) { this.ends = [e.poly[0], { x: e.x, z: e.z }].map(({ x, z }) => ({ x, z, born: Infinity })); this.endsLeft = 0.8; this.closed = e; }
      if (living) sparks.burst(e.x, 0.3, e.z, 10, 7, GOLD, { life: 0.7, size: 0.06 });
      this.kilo.cheer(); this.push = Math.max(this.push, big ? 0.55 : living ? 0.4 : 0.2); stage.shake = Math.max(stage.shake, 0.2 + n * 0.06 + e.chain * 0.03);
      if (n === 0) return;
      const relay = e.relay >= 0 ? world.relays[e.relay] : null, tint = relay ? RELAY_TINT[e.relay] : CYAN, to = relay ? { x: relay.x, y: 0.9, z: relay.z } : { x: 0, y: -0.3, z: 0 };
      const target = relay ? { live: relay.live, cells: relay.cells } : null, index = e.relay;
      e.caught.forEach((c, i) => {
        this.cast.capture(c.id, mid.x, mid.z); sparks.burst(c.x, 0.6, c.z, big ? 5 : 8, 5, PINK, { life: 0.5 });
        this.orbs.send(mid, to, target?.live ? i * 0.07 : 0.4 + i * 0.07, relay ? RELAY_INK[e.relay] : 0x8df4ff, () => {
          sparks.burst(to.x, 0.8, to.z, 10, 4, tint, { life: 0.5 });
          if (target && i === (target.live ? 0 : n - 1)) this.fillRelay(index, target); // a relay that is back wakes with the first light to reach it
        });
      });
      sparks.burst(mid.x, 0.4, mid.z, 14 + n * 6 + e.chain * 3, 8, MINT, { life: 0.8, size: 0.07 });
    } else if (e.type === 'guardian') { stage.shake = 1; }
    else if (e.type === 'guardianHit') {
      if (e.by === 'network') world.relays.forEach((r, i) => { if (!r.live) return; this.forge.surge(i); this.bolt(i, r, e, 4); });
      stage.shake = Math.max(stage.shake, 0.8); this.push = 0.7; rings.fire(e.x, e.z, 4.2, e.by === 'solar' ? 0xffc24d : PALETTE.magenta, 0.6, 1); sparks.burst(e.x, 1.8, e.z, 40 + e.amount * 20, 11, PINK, { size: 0.1, life: 0.9 }); sparks.burst(e.x, 2.2, e.z, 24, 7, new T.Color(0.5, 0.45, 0.65), { size: 0.17, life: 1.2, up: 1.4 }); if (e.by === 'loop') this.kilo.cheer(); }
    else if (e.type === 'stall') { rings.fire(e.x, e.z, 3, 0x4fe6f2, 0.6, 1); sparks.burst(e.x, 2, e.z, 40, 8, RELAY_TINT[2], { life: 0.6 }); }
    else if (e.type === 'guardianDown') { stage.shake = 1.2; this.push = 1; for (let i = 0; i < 3; i += 1) rings.fire(e.x, e.z, 6 + i * 3, [PALETTE.ivory, PALETTE.amber, PALETTE.magenta][i], 0.7 + i * 0.25); sparks.burst(e.x, 1.6, e.z, 120, 17, GOLD, { size: 0.09, life: 1.3 }); sparks.burst(e.x, 1.6, e.z, 60, 11, PINK, { size: 0.1, life: 1.1 }); }
    else if (e.type === 'strike') { stage.shake = Math.max(stage.shake, 0.75); sparks.burst(e.x, 0.6, e.z, 50, 12, RED, { size: 0.08 }); }
    else if (e.type === 'answer') this.answerRelay(e, world);
    else if (e.type === 'shorted') { const c = CONDUITS[e.conduit]; for (let i = 1; i < c.points.length; i += 2) sparks.burst(c.points[i].x, 0.3, c.points[i].z, 7, 5, RED, { life: 0.5 }); }
    else if (e.type === 'exposed') rings.fire(e.x, e.z, 3, e.by === 'gravity' ? 0x8d6bff : PALETTE.amber, 0.7);
    else if (e.type === 'ignite') { stage.shake = 1.1; this.push = 1; this.forge.sweep(0, 0); for (let i = 0; i < 4; i += 1) rings.fire(0, 0, 4 + i * 4, [0xffffff, 0xffd27a, PALETTE.amber, 0xffffff][i], 0.7 + i * 0.28); sparks.burst(0, 0.5, 0, 300, 19, GOLD, { size: 0.1, life: 1.7, up: 1.3 }); this.kilo.cheer(); }
    else if (e.type === 'hurt') { this.kilo.flinch(); stage.shake = 1; rings.fire(e.x, e.z, 3.4, PALETTE.red, 0.5, 1); sparks.burst(e.x, 1.2, e.z, 60, 9, RED, { size: 0.09, life: 0.8 }); sparks.burst(e.x, 1.2, e.z, 20, 5, CYAN, { life: 0.6 }); }
    else if (e.type === 'sever') { for (let i = 0; i < e.lost.length; i += 2) sparks.add(e.lost[i].x, 0.15, e.lost[i].z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.7, 0.4, 1.7, 0.5 + Math.random() * 0.4, 0.07); rings.fire(e.x, e.z, 1.7, PALETTE.magenta, 0.4, 1); sparks.burst(e.x, 0.3, e.z, 26, 7, new T.Color(1.9, 0.4, 1.4), {}); }
    else if (e.type === 'spoiled') { this.flash.fire(e.poly, 0xff3a24, 0, false); rings.fire(e.x, e.z, 3.2, PALETTE.red, 0.55, 1); sparks.burst(e.x, 0.6, e.z, 70, 9, RED, { size: 0.09 }); stage.shake = 0.7; }
    else if (e.type === 'deflect') { rings.fire(e.x, e.z, e.guardian ? 2.8 : 1.5, 0xb79bff, 0.45, 1); sparks.burst(e.x, 1, e.z, 16, 5, new T.Color(1, 0.8, 1.9), {}); }
    else if (e.type === 'anchor') { if (this.endsLeft > 0.7) return; /* the capture is already lighting this spot */ rings.fire(e.x, e.z, 1.2, 0xffffff, 0.4); sparks.burst(e.x, 0.2, e.z, 16, 4.5, WHITE, { life: 0.45 }); }
    else if (e.type === 'late' || e.type === 'anchorLost') { rings.fire(e.x, e.z, 0.9, 0x8fa4d0, 0.45); }
    else if (e.type === 'spawn') rings.fire(e.x, e.z, e.kind === 'scarab' ? 2 : 1.6, e.kind === 'mine' ? PALETTE.red : PALETTE.magenta, 0.75);
    else if (e.type === 'bump') sparks.burst(e.x, 0.5, e.z, 8, 4, WHITE, { life: 0.3 });
    else if (e.type === 'bowled') { rings.fire(e.x, e.z, 1.5, PALETTE.amber, 0.4); sparks.burst(e.x, 0.6, e.z, 14, 6, GOLD, { life: 0.5 }); }
    else if (e.type === 'dash') sparks.burst(e.x, 0.7, e.z, 14, 5, new T.Color(1.8, 0.7, 0.2), { life: 0.4 });
  }

  /** A few orbs of a relay's own light, thrown from it to a point. */
  bolt(index, relay, to, n = 3, y = 1.6) { for (let k = 0; k < n; k += 1) this.orbs.send({ x: relay.x * (1 - k * 0.12), z: relay.z * (1 - k * 0.12) }, { x: to.x, y, z: to.z }, k * 0.04, RELAY_INK[index]); }

  /** The machine flares, its light runs to the crossing, and what it does there can be seen at once. */
  answerRelay(e, world) {
    const { sparks, rings } = this, relay = world.relays[e.relay], tint = RELAY_TINT[e.relay];
    this.forge.relays[e.relay].fire(); this.bolt(e.relay, relay, e.from, 2, 0.4);
    if (e.kind === 'solar') { rings.fire(e.x, e.z, POWER.solar.reach + 0.4, 0xffc24d, 0.55); rings.fire(e.x, e.z, POWER.solar.reach * 0.6, 0xfff0c0, 0.4); for (let i = 0; i < 36; i += 1) { const a = (i / 36) * Math.PI * 2, v = 13 + (i % 3) * 3; sparks.add(e.x, 0.35, e.z, Math.cos(a) * v, 0.8, Math.sin(a) * v, tint.r, tint.g, tint.b, 0.5, 0.09, 4); } }
    else sparks.burst(e.x, 0.5, e.z, 26, e.kind === 'tempest' ? 9 : 5, tint, { life: 0.6, size: 0.07 });
    if (world.guardian && world.guardian.state !== 'arrive') this.bolt(e.relay, relay, world.guardian, 5, 2);
  }

  fillRelay(index, state) {
    const s = this.shown[index], spot = this.forge.relays[index].root.position;
    if (s.live) return;
    s.cells = Math.max(s.cells, state.cells);
    if (!state.live) return;
    s.live = true; this.forge.sweep(spot.x, spot.z); this.stage.shake = Math.max(this.stage.shake, 0.8); this.push = 0.8;
    this.rings.fire(spot.x, spot.z, 5, RELAY_INK[index], 0.9); this.rings.fire(spot.x, spot.z, 2.4, 0xfff0d0, 0.4); this.sparks.burst(spot.x, 1, spot.z, 120, 10, RELAY_TINT[index], { size: 0.1, life: 1.3, up: 1.2 }); this.onRelay?.(index);
  }

  /** Once a frame while the arena is on screen. `spin` is how fast KILO is turning. */
  draw(dt, world, { camera = true } = {}) {
    this.time += dt; const { kilo } = world, t = this.time;
    this.point.set(kilo.x, 0, kilo.z);
    const heading = Math.hypot(kilo.vx, kilo.vz) > 0.5 ? Math.atan2(kilo.vx, kilo.vz) : this.heading ?? Math.PI;
    let spin = (heading - (this.heading ?? heading)) % (Math.PI * 2); if (spin > Math.PI) spin -= Math.PI * 2; if (spin < -Math.PI) spin += Math.PI * 2;
    this.heading = heading; this.turn += ((dt > 0 ? spin / dt : 0) - this.turn) * 0.25;
    this.kilo.root.position.copy(this.point); this.shadow.position.x = kilo.x; this.shadow.position.z = kilo.z;
    this.kilo.run(dt, { vx: kilo.vx, vz: kilo.vz, spin: this.turn, power: 0.95 + (world.chain - 1) * 0.12, hurt: kilo.mercy > 0.45 });
    this.kilo.root.visible = kilo.mercy <= 0 || kilo.mercy > 1.05 || Math.sin(t * 38) > -0.35;
    this.halo.position.x = kilo.x; this.halo.position.z = kilo.z; this.halo.scale.setScalar(1 + 0.05 * Math.sin(t * 6));
    this.kilo.nozzle.getWorldPosition(this.spool); this.arena.worldToLocal(this.spool);
    this.trail.update(t, world, Math.hypot(kilo.vx, kilo.vz) > 0.4 ? this.spool : kilo);
    if (Math.hypot(kilo.vx, kilo.vz) > 3 && Math.random() < 0.6) this.sparks.add(this.spool.x, 0.3, this.spool.z, (Math.random() - 0.5) * 2 - kilo.vx * 0.15, 1.2 * Math.random(), (Math.random() - 0.5) * 2 - kilo.vz * 0.15, 0.25, 1.1, 1.5, 0.35, 0.045);
    if ((this.previewIn -= dt) <= 0) { this.previewIn = PREVIEW_EVERY; this.preview = world.over ? null : world.preview(); this.held = new Set(this.preview?.held); }
    this.flash.promise(this.preview?.poly, t); this.edge.show(this.endsLeft > 0.1 ? this.closed : this.preview, t); // the gold side stays for a moment after the loop has shut
    if ((this.endsLeft -= dt) <= 0) this.ends = []; this.ties.show(world, this.preview, t, this.ends); this.cast.sync(world.foes, t, this.held); this.cast.updateLeaving(dt);
    const g = world.guardian; this.eclipse.root.visible = Boolean(g); if (g) this.eclipse.place(g, t); this.marks.show(g, t); this.fields.show(world.fields, world.time, t);
    world.relays.forEach((r, i) => { this.shown[i].charge = Math.max(0, Math.min(1, 1 - (r.readyAt - world.time) / RELAY.recharge)); });
    // Relays normally light when the freed light lands; if a relay changed any other way, catch up.
    this.forge.update(dt, t, this.shown, world.ignited, world.shorted.map((s) => world.time < s), world.spent.map((s) => Math.max(0, Math.min(1, 1 - (s - world.time) / CONDUIT.refill)))); this.reactor.update(dt, t, this.shown.filter((r) => r.live).length, world.ignited, world.ignitable); this.space.update(dt, t);
    this.rings.update(dt); this.flash.update(dt); this.orbs.update(dt); this.sparks.update(t, this.stage.camera.aspect);
    if (camera) this.gameCamera(dt, kilo);
  }

  /** Screen position of a floor point, for the score pop-ups. */
  project(x, y, z) { this.point.set(x, y, z).project(this.stage.camera); return { x: (this.point.x * 0.5 + 0.5) * this.stage.width, y: (-this.point.y * 0.5 + 0.5) * this.stage.height }; }
}

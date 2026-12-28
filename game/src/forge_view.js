// Turns the rules into a picture: follows the world each frame and answers every event with light, motion and camera.
import * as T from '../vendor/three.min.js';
import { PALETTE, makeMaterials } from './material_shop.js';
import { CelestialForge } from './celestial_forge.js';
import { StarReactor } from './star_reactor.js';
import { DeepSpace } from './deep_space.js';
import { KiloRobot } from './kilo_robot.js';
import { FoeCast } from './foe_models.js';
import { EclipseModel } from './eclipse_guardian.js';
import { CircuitFlash, LightOrbs, PlasmaTrail, ShockRings, SparkPool, StrikeMarks } from './plasma_effects.js';

const KILO_SIZE = 1.3;
const CYAN = new T.Color(0.25, 1.3, 1.6), GOLD = new T.Color(1.7, 0.95, 0.3), MINT = new T.Color(0.45, 1.6, 1.0), PINK = new T.Color(1.7, 0.3, 0.75), RED = new T.Color(1.9, 0.35, 0.2);

export class ForgeView {
  constructor(stage) {
    this.stage = stage; const { scene } = stage;
    this.mats = makeMaterials();
    this.arena = new T.Group(); scene.add(this.arena);
    this.forge = new CelestialForge(this.arena, this.mats);
    this.reactor = new StarReactor(this.arena, this.mats);
    this.space = new DeepSpace(scene, this.mats, stage.renderer);
    this.kilo = new KiloRobot(this.mats); this.kilo.root.scale.setScalar(KILO_SIZE); this.arena.add(this.kilo.root);
    this.shadow = new T.Mesh(new T.CircleGeometry(0.62, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x02040c, transparent: true, opacity: 0.5, depthWrite: false })); this.shadow.position.y = 0.02; this.arena.add(this.shadow);
    this.halo = new T.Mesh(new T.RingGeometry(0.72, 0.82, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(0.3, 1.3, 1.6), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); this.halo.position.y = 0.06; this.arena.add(this.halo);
    this.cast = new FoeCast(this.arena, this.mats);
    this.eclipse = new EclipseModel(this.mats); this.eclipse.root.visible = false; this.arena.add(this.eclipse.root);
    this.trail = new PlasmaTrail(this.arena); this.sparks = new SparkPool(this.arena); this.rings = new ShockRings(this.arena); this.flash = new CircuitFlash(this.arena);
    this.orbs = new LightOrbs(this.arena, this.sparks); this.marks = new StrikeMarks(this.arena);
    this.time = 0; this.turn = 0; this.spool = new T.Vector3(); this.point = new T.Vector3();
    this.eye = new T.Vector3(); this.look = new T.Vector3(); this.zoom = 0; this.push = 0;
    this.shown = [0, 1, 2].map(() => ({ live: false, cells: 0 })); // what the relays look like: they fill when the light arrives
  }

  /** Put every model and effect on screen once so that nothing compiles or uploads during play. */
  warm() {
    this.cast.rehearse(true); this.eclipse.root.visible = true;
    const g = { x: 0, z: 0, state: 'strike', clock: 0, attack: 'ember', marks: Array.from({ length: 5 }, () => ({ x: 0, z: 0, angle: 0 })) };
    this.marks.show(g, 0); this.marks.show({ ...g, attack: 'lance' }, 0); this.rings.fire(0, 0, 1, 0xffffff); this.flash.fire([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }], 0xffffff); this.orbs.send({ x: 0, z: 0 }, { x: 0, z: 0 }, 0, 0xffffff);
    this.sparks.burst(0, 1, 0, 4, 1, CYAN); this.gameCamera(0); this.stage.renderer.compile(this.stage.scene, this.stage.camera); this.stage.render();
    this.cast.rehearse(false); this.eclipse.root.visible = false; this.marks.show(null, 0); this.orbs.clear();
  }

  reset() {
    this.cast.clear(); this.orbs.clear(); this.eclipse.root.visible = false; this.marks.show(null, 0); this.kilo.resetPose(); this.stage.shake = 0; this.push = 0;
    this.eclipse.plates.forEach((p) => { p.lost = 0; }); this.shown.forEach((r) => { r.live = false; r.cells = 0; });
  }

  /** The fixed three-quarter view of the whole forge. It leans a little toward KILO, and in when something big happens. */
  gameCamera(dt, kilo = { x: 0, z: 0 }) {
    const aspect = this.stage.camera.aspect, fit = Math.max(1, 1.52 / aspect), k = 1 - Math.exp(-dt * 3), pitch = 0.8, dist = (32 - this.push * 2) * fit;
    this.push = Math.max(0, this.push - dt * 1.5);
    this.look.x += (kilo.x * 0.045 - this.look.x) * k; this.look.z += (-0.15 + kilo.z * 0.05 - this.look.z) * k; this.look.y = 0;
    this.eye.set(this.look.x, Math.sin(pitch) * dist, this.look.z + Math.cos(pitch) * dist);
    this.stage.frame(this.eye, this.look, dt);
  }

  answer(e, world) {
    const { sparks, rings, stage } = this;
    if (e.type === 'circuit') {
      const n = e.caught.length, big = n >= 4, hex = e.viaWire ? PALETTE.mint : n > 0 ? 0x4fe8ff : 0x2a7fa8;
      const mid = this.flash.fire(e.poly, hex, n > 0);
      if (n === 0) return;
      this.kilo.cheer(); this.push = Math.max(this.push, big ? 0.55 : 0.2); stage.shake = Math.max(stage.shake, 0.25 + n * 0.07);
      rings.fire(mid.x, mid.z, mid.reach * 1.15 + 0.6, hex, 0.5);
      const relay = e.relay >= 0 ? world.relays[e.relay] : null, to = relay ? { x: relay.x, y: 0.9, z: relay.z } : { x: 0, y: -0.3, z: 0 };
      const target = relay ? { live: relay.live, cells: relay.cells } : null, index = e.relay;
      e.caught.forEach((c, i) => {
        this.cast.capture(c.id, mid.x, mid.z); sparks.burst(c.x, 0.6, c.z, big ? 16 : 22, 6, PINK, { life: 0.6 });
        this.orbs.send(mid, to, 0.4 + i * 0.07, relay ? 0xffc45a : 0x8df4ff, () => {
          sparks.burst(to.x, 0.8, to.z, 10, 4, relay ? GOLD : CYAN, { life: 0.5 });
          if (target && i === n - 1) this.fillRelay(index, target);
        });
      });
      sparks.burst(mid.x, 0.4, mid.z, 26 + n * 8, 8.5, e.viaWire ? MINT : CYAN, { life: 0.8, size: 0.07 });
    } else if (e.type === 'guardian') { stage.shake = 1; }
    else if (e.type === 'guardianHit') { stage.shake = Math.max(stage.shake, 0.8); this.push = 0.7; rings.fire(e.x, e.z, 4.2, PALETTE.magenta, 0.6, 1); sparks.burst(e.x, 1.8, e.z, 70, 11, PINK, { size: 0.1, life: 0.9 }); this.kilo.cheer(); }
    else if (e.type === 'guardianDown') { stage.shake = 1.2; this.push = 1; for (let i = 0; i < 3; i += 1) rings.fire(e.x, e.z, 6 + i * 3, [PALETTE.ivory, PALETTE.amber, PALETTE.magenta][i], 0.7 + i * 0.25); sparks.burst(e.x, 1.6, e.z, 120, 17, GOLD, { size: 0.09, life: 1.3 }); sparks.burst(e.x, 1.6, e.z, 60, 11, PINK, { size: 0.1, life: 1.1 }); }
    else if (e.type === 'strike') { stage.shake = Math.max(stage.shake, 0.75); sparks.burst(e.x, 0.6, e.z, 50, 12, RED, { size: 0.08 }); }
    else if (e.type === 'exposed') rings.fire(e.x, e.z, 3, PALETTE.amber, 0.7);
    else if (e.type === 'ignite') { stage.shake = 1.1; this.push = 1; this.forge.sweep(0, 0); for (let i = 0; i < 4; i += 1) rings.fire(0, 0, 4 + i * 4, [0xffffff, 0xffd27a, PALETTE.amber, PALETTE.mint][i], 0.7 + i * 0.28); sparks.burst(0, 0.5, 0, 300, 19, GOLD, { size: 0.1, life: 1.7, up: 1.3 }); this.kilo.cheer(); }
    else if (e.type === 'hurt') { this.kilo.flinch(); stage.shake = 1; rings.fire(e.x, e.z, 3.4, PALETTE.red, 0.5, 1); sparks.burst(e.x, 1.2, e.z, 60, 9, RED, { size: 0.09, life: 0.8 }); sparks.burst(e.x, 1.2, e.z, 20, 5, CYAN, { life: 0.6 }); }
    else if (e.type === 'sever') { for (let i = 0; i < e.lost.length; i += 2) sparks.add(e.lost[i].x, 0.15, e.lost[i].z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.7, 0.4, 1.7, 0.5 + Math.random() * 0.4, 0.07); rings.fire(e.x, e.z, 1.7, 0xa05bff, 0.4, 1); sparks.burst(e.x, 0.3, e.z, 26, 7, new T.Color(1.2, 0.6, 2), {}); }
    else if (e.type === 'spoiled') { this.flash.fire(e.poly, 0xff3a24, false); rings.fire(e.x, e.z, 3.2, PALETTE.red, 0.55, 1); sparks.burst(e.x, 0.6, e.z, 70, 9, RED, { size: 0.09 }); stage.shake = 0.7; }
    else if (e.type === 'deflect') { rings.fire(e.x, e.z, e.guardian ? 2.8 : 1.5, 0xb79bff, 0.45, 1); sparks.burst(e.x, 1, e.z, 16, 5, new T.Color(1, 0.8, 1.9), {}); }
    else if (e.type === 'tether') { rings.fire(e.x, e.z, 1.1, PALETTE.mint, 0.4); sparks.burst(e.x, 0.2, e.z, 14, 4.5, MINT, { life: 0.45 }); }
    else if (e.type === 'spawn') rings.fire(e.x, e.z, e.kind === 'scarab' ? 2 : 1.6, e.kind === 'mine' ? PALETTE.red : PALETTE.magenta, 0.75);
    else if (e.type === 'dash') sparks.burst(e.x, 0.7, e.z, 14, 5, new T.Color(1.8, 0.7, 0.2), { life: 0.4 });
  }

  fillRelay(index, state) {
    const s = this.shown[index], spot = this.forge.relays[index].root.position;
    if (s.live) return;
    s.cells = Math.max(s.cells, state.cells);
    if (!state.live) return;
    s.live = true; this.forge.sweep(spot.x, spot.z); this.stage.shake = Math.max(this.stage.shake, 0.8); this.push = 0.8;
    this.rings.fire(spot.x, spot.z, 5.5, PALETTE.mint, 0.9); this.rings.fire(spot.x, spot.z, 3, 0xffffff, 0.5); this.sparks.burst(spot.x, 1, spot.z, 150, 11, MINT, { size: 0.1, life: 1.3, up: 1.2 }); this.onRelay?.(index);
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
    this.cast.sync(world.foes, t); this.cast.updateLeaving(dt);
    const g = world.guardian; this.eclipse.root.visible = Boolean(g); if (g) this.eclipse.place(g, t); this.marks.show(g, t);
    // Relays normally light when the freed light lands; if a relay changed any other way, catch up.
    this.forge.update(dt, t, this.shown, world.ignited); this.reactor.update(dt, t, this.shown.filter((r) => r.live).length, world.ignited); this.space.update(dt, t);
    this.rings.update(dt); this.flash.update(dt); this.orbs.update(dt); this.sparks.update(t, this.stage.camera.aspect);
    if (camera) this.gameCamera(dt, kilo);
  }

  /** Screen position of a floor point, for the score pop-ups. */
  project(x, y, z) { this.point.set(x, y, z).project(this.stage.camera); return { x: (this.point.x * 0.5 + 0.5) * this.stage.width, y: (-this.point.y * 0.5 + 0.5) * this.stage.height }; }
}

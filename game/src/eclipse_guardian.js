// ECLIPSE, the corrupted guardian: an obsidian sun-eater with brass orbits, two jointed arms, and armour it can lose.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, cone, hoop, hose, joint, plate, turned } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { ECLIPSE } from './forge_rules.js';

const TAU = Math.PI * 2;
const INVITE = 2.75; // where the circling arrows run, in world units
const HULL = new Shell(0.98, 0.98, 0.98, 2.2);

export class EclipseModel {
  constructor(m) {
    this.root = new T.Group(); this.root.scale.setScalar(1.1);
    this.body = joint(this.root, 0, 2.0, 0);
    this.tilt = joint(this.body);
    this.eye = new T.MeshBasicMaterial({ color: glowColor(0xff2f86, 2) });
    this.iris = new T.MeshBasicMaterial({ color: glowColor(0xffffff, 2) });
    this.veins = new T.MeshBasicMaterial({ color: glowColor(0xff2f6a, 1.6) });
    this.buildHull(m);
    this.buildPlates(m);
    this.buildOrbits(m);
    this.arms = [1, -1].map((s) => this.buildArm(m, s));
    this.shieldGlow = new T.MeshBasicMaterial({ color: glowColor(0xff5a9c, 0.9), transparent: true, opacity: 0.2, wireframe: true, depthWrite: false, blending: T.AdditiveBlending });
    this.shield = new T.Mesh(new T.IcosahedronGeometry(1.75, 2), this.shieldGlow); this.tilt.add(this.shield);
    // On the floor: the edge of its solid footprint, and, while the core is open, arrows running round it.
    this.foot = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uLand: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: `uniform float uTime; uniform float uOpen; uniform float uLand; varying vec2 vUv; void main(){ vec2 p = (vUv * 2.0 - 1.0) * ${INVITE.toFixed(2)}; float r = length(p), a = atan(p.y, p.x);
      float edge = smoothstep(0.09, 0.03, abs(r - ${ECLIPSE.radius.toFixed(2)})) * (0.5 + 0.5 * step(0.3, fract(a * 2.5465 + uTime * 0.4)));
      float turn = fract(a * 1.2732 - uTime * 0.9), across = abs(r - ${(INVITE - 0.35).toFixed(2)}), arrow = step(across, 0.34 * (0.97 - turn) * 2.0) * step(0.5, turn) * step(turn, 0.97) + step(across, 0.13) * step(0.12, turn) * step(turn, 0.5);
      vec3 c = mix(vec3(1.5,0.2,0.3), vec3(0.5,1.5,1.0), uOpen) * edge * uLand + vec3(0.55,1.75,1.15) * arrow * uOpen; // the same mint arrows as every other thing to go round
      gl_FragColor = vec4(c, 1.0); }` }));
    this.foot.scale.setScalar(INVITE / 1.1); this.root.add(this.foot);
    this.flash = 0;
  }

  buildHull(m) {
    const kit = new Kit(), { tilt } = this;
    kit.add(m.graphite, HULL.geometry(48, 34), { s: 0.93 });
    // The eye: a corrupted reactor in a toothed brass well, set to face KILO's side of the forge.
    const at = { yaw: 0, pitch: 0.5 };
    kit.add(m.obsidian, HULL.panel({ ...at, w: 0.86, from: 0.72, to: 1.06, lift: (t) => 0.02 + 0.12 * Math.sin(t * Math.PI) ** 0.5, rings: 9, segs: 72 }));
    kit.add(m.brass, HULL.panel({ ...at, w: 0.64, from: 0.86, to: 1.04, lift: (t) => 0.03 + 0.07 * Math.sin(t * Math.PI) ** 0.6, rings: 7, segs: 72 }));
    kit.add(this.eye, HULL.panel({ ...at, w: 0.55, lift: (t) => 0.02 + 0.1 * (1 - t * t), rings: 10, segs: 56 }));
    kit.add(this.iris, HULL.panel({ ...at, w: 0.12, h: 0.42, n: 1.5, lift: () => 0.135, rings: 4, segs: 32 }));
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU; kit.add(m.darkBrass, cone(0.055, 0.17, 8), { m: HULL.seat(at.yaw + Math.cos(a) * 0.76, at.pitch + Math.sin(a) * 0.76, 0.12) }); }
    for (let i = 0; i < 7; i += 1) kit.add(this.veins, HULL.band([[1.3 + i * 0.6, -0.9], [1.45 + i * 0.6, -0.2], [1.3 + i * 0.62, 0.5], [1.5 + i * 0.58, 1.0]], 0.02, 0.008, 20));
    // Broken crown of black sun rays.
    for (const [x, len, tiltZ] of [[-0.78, 0.7, 0.78], [-0.42, 1.0, 0.4], [0, 1.25, 0], [0.44, 0.85, -0.42], [0.8, 0.5, -0.84]]) {
      const ray = new T.Shape(); ray.moveTo(-0.17, 0); ray.quadraticCurveTo(-0.1, len * 0.55, 0.03, len); ray.quadraticCurveTo(0.12, len * 0.5, 0.17, 0); ray.closePath();
      const seat = new T.Matrix4().makeTranslation(x, Math.sqrt(Math.max(0, 1 - x * x)) * 0.92, -0.12).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.2, 0, tiltZ)));
      kit.add(m.obsidian, plate(ray, 0.2, 0.05), { m: seat }).add(this.veins, box(0.035, len * 0.5, 0.22, 0.012), { p: [0.01, len * 0.32, 0], m: seat });
    }
    kit.add(m.brass, turned([[0.3, -1.02], [0.46, -0.94], [0.36, -0.86]], 40)).add(this.veins, turned([[0, -1.32], [0.1, -1.16], [0.26, -1.0], [0.1, -0.95]], 28)).add(m.obsidian, cone(0.2, 0.5, 6), { p: [0, -1.42, 0], r: [Math.PI, 0, 0] });
    kit.into(tilt);
  }

  /** Six armour plates, shed one by one as its health falls. */
  buildPlates(m) {
    this.plates = [[1.3, 0.5], [-1.3, 0.5], [1.25, -0.42], [-1.25, -0.42], [2.45, 0.3], [-2.45, 0.3]].map(([yaw, pitch]) => {
      const g = joint(this.tilt), kit = new Kit();
      kit.add(m.obsidian, HULL.panel({ yaw, pitch, w: 0.5, h: 0.38, n: 3.4, lift: (t) => 0.13 * (1 - t ** 9), rings: 10, segs: 56 }));
      kit.add(m.brass, HULL.panel({ yaw, pitch, w: 0.5, h: 0.38, n: 3.4, from: 0.97, to: 1.08, lift: (t) => 0.01 + 0.05 * Math.sin(t * Math.PI), rings: 5, segs: 56 }));
      kit.add(this.veins, HULL.panel({ yaw, pitch, w: 0.2, h: 0.045, n: 3, lift: () => 0.14, rings: 3, segs: 28 }));
      for (const [a, b] of [[0.34, 0.22], [-0.34, 0.22], [0.34, -0.22], [-0.34, -0.22]]) kit.add(m.brass, ball(0.034, 10, 8), { m: HULL.seat(yaw + a, pitch + b, 0.125) });
      kit.into(g);
      const d = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      return { g, d, lost: 0, spin: new T.Vector3(1.3 + pitch, yaw, -yaw * 0.8) };
    });
  }

  /** Three rings of mass turning round it. Each one comes loose, tips over and crashes as the armour goes. */
  buildOrbits(m) {
    this.orbits = [[1.52, 0.055, 0.35, 0.2], [1.78, 0.042, -0.5, 0.75], [2.02, 0.034, 0.15, -0.6]].map(([R, r, x, z], n) => {
      const g = joint(this.body), kit = new Kit(); g.rotation.set(x, 0, z);
      const spin = joint(g);
      kit.add(m.brass, hoop(R, r, 96, 10), { r: [Math.PI / 2, 0, 0], s: [1, 1, 1.9] });
      for (let i = 0; i < 6 - n; i += 1) {
        const a = (i / (6 - n)) * TAU, p = [Math.cos(a) * R, 0, Math.sin(a) * R];
        kit.add(i % 2 ? m.obsidian : m.darkBrass, box(0.2, 0.17, 0.26, 0.05), { p, r: [0, -a, 0] });
        if (i % 2 === 0) kit.add(this.veins, ball(0.07, 12, 8), { p: [p[0] * 1.06, 0, p[2] * 1.06] });
      }
      kit.into(spin);
      return { g, spin, tip: [x, z], rate: [0.5, -0.36, 0.27][n], holds: [2, 4, 5][n], lost: 0 };
    });
  }

  buildArm(m, s) {
    const shoulder = joint(this.tilt, s * 1.12, -0.12, 0.1), k = new Kit();
    k.add(m.brass, ball(0.21, 20, 14)).add(m.graphite, hose([[0, 0, 0], [s * 0.34, 0.12, 0.05], [s * 0.62, -0.12, 0.18]], 0.12, 14, 10)).add(m.obsidian, box(0.36, 0.3, 0.32, 0.09), { p: [s * 0.32, 0.1, 0.06], r: [0, 0, -s * 0.3] });
    k.into(shoulder);
    const elbow = joint(shoulder, s * 0.64, -0.14, 0.18), k2 = new Kit();
    k2.add(m.brass, ball(0.16, 18, 12)).add(m.obsidian, new Shell(0.17, 0.4, 0.19, 2.6).geometry(24, 18), { p: [s * 0.03, -0.38, 0.12], r: [-0.3, 0, 0] }).add(this.veins, box(0.04, 0.4, 0.04, 0.012), { p: [s * 0.03, -0.36, 0.31], r: [-0.3, 0, 0] });
    for (let i = 0; i < 3; i += 1) { const a = (i - 1) * 0.55; k2.add(m.brass, hose([[Math.sin(a) * 0.1, -0.68, 0.24], [Math.sin(a) * 0.34, -0.86, 0.42], [Math.sin(a) * 0.24, -1.1, 0.4]], 0.05, 12, 7)).add(m.magenta, cone(0.05, 0.16, 8), { p: [Math.sin(a) * 0.24, -1.16, 0.39], r: [Math.PI, 0, 0] }); }
    k2.into(elbow);
    return { shoulder, elbow, s };
  }

  /** Whole again, for the next run. */
  mend() { for (const p of [...this.plates, ...this.orbits]) p.lost = 0; this.now = null; this.jolt = 0; }

  place(g, time) {
    const dt = Math.min(0.05, Math.max(0, time - (this.now ?? time))); this.now = time; this.jolt = Math.max(0, (g.recoil > (this.felt ?? 0) ? 1 : this.jolt ?? 0) - dt * 2.4); this.felt = g.recoil;
    const arriving = g.state === 'arrive' ? Math.min(1, g.clock / ECLIPSE.descend) : 1, ease = 1 - (1 - arriving) ** 3;
    this.root.position.set(g.x, (1 - ease) * 13, g.z);
    this.foot.position.y = 0.06 - this.root.position.y / 1.1; const mark = this.foot.material.uniforms; mark.uTime.value = time; mark.uLand.value = 0.4 + 0.6 * ease;
    mark.uOpen.value += ((g.state === 'open' ? 1 : 0) - mark.uOpen.value) * 0.2;
    const open = g.state === 'open', charge = g.state === 'charge' ? g.clock / ECLIPSE.telegraph : 0;
    const stalled = g.stall > 0, sag = open ? 0.45 + (1 - g.health / ECLIPSE.health) * 0.25 : 0;
    this.body.position.y = 2.0 + Math.sin(time * 1.5) * 0.12 - sag + this.jolt * 0.35; this.body.position.x = stalled || (open && g.hot) ? Math.sin(time * 70) * 0.05 : 0; // stalled, or shaking itself apart with a core that cannot close
    this.tilt.rotation.set((open ? 0.34 : -0.08) + Math.sin(time * 1.1) * 0.05 - this.jolt * 0.5, Math.sin(time * 0.7) * 0.22, Math.sin(time * 0.9) * 0.05 + (g.recoil > 0 ? Math.sin(time * 60) * 0.09 : 0));
    this.orbits.forEach((o) => {
      o.spin.rotation.y += dt * o.rate * (open ? 0.5 : stalled ? 0.2 : 1 + charge * 5);
      o.lost = g.health <= o.holds ? Math.min(1, o.lost + dt * 1.1) : 0; // it slips its bearing, tips, grows in the fall and breaks on the floor
      const fall = o.lost * o.lost; o.g.visible = o.lost < 1; o.g.rotation.set(o.tip[0] * (1 - o.lost) + Math.sin(o.lost * 14) * 0.16 * (1 - o.lost), 0, o.tip[1] * (1 - o.lost)); o.g.position.y = -fall * (this.body.position.y - 0.12) / 1; o.g.scale.setScalar(1 + o.lost * 0.38);
    });
    this.plates.forEach((p, i) => {
      p.lost = i >= g.health - 1 ? Math.min(1, p.lost + dt * 1.25) : 0; // torn off, thrown clear, and gone under the floor
      const out = p.lost * 3.4 + (open ? 0.2 : 0) + charge * 0.05;
      p.g.position.copy(p.d).multiplyScalar(out); p.g.position.y += p.lost * 1.6 - p.lost * p.lost * 5.2; p.g.rotation.set(p.spin.x * p.lost * 3, p.spin.y * p.lost * 2, p.spin.z * p.lost * 3); p.g.visible = p.lost < 1;
    });
    this.arms.forEach(({ shoulder, elbow, s }) => { shoulder.rotation.set(-charge * 0.9, 0, s * (0.1 + 0.08 * Math.sin(time * 1.6 + s) + (g.state === 'strike' ? 0.7 : charge * 0.45) - (open ? 0.2 : 0))); elbow.rotation.set(-0.2 - charge * 0.7, 0, s * charge * 0.4); });
    this.shield.visible = !open; this.shield.rotation.y = time * 0.4; this.shieldGlow.opacity = 0.1 + 0.14 * charge; this.shieldGlow.color.copy(glowColor(stalled ? 0x4fe6f2 : 0xff5a9c, stalled ? 1.6 : 0.9));
    this.flash = Math.max(0, g.recoil);
    const beat = open ? (g.hot ? 2.6 + 0.9 * Math.sin(time * 24) : 1.7 + 0.6 * Math.sin(time * 11)) : 0.75 + charge * 1.6;
    const bare = 1 - g.health / ECLIPSE.health; this.eye.color.copy(glowColor(open ? 0xffa24b : 0xd01e62, beat + bare * 0.5 + this.flash * 3)); this.iris.color.copy(glowColor(0xffffff, open ? 2.6 : 0.9 + charge)); this.veins.color.copy(glowColor(stalled ? 0x4fe6f2 : 0xff2f6a, 0.8 + bare * 1.3 + charge * 1.4 + this.flash * 2));
  }
}

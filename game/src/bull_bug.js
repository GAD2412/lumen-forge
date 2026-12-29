// BULL BUG: the one thing that hurts. A ton of red beetle with brass horns, who paws, charges, crashes and sees stars.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, cone, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { ARENA_RADIUS, BULL } from './forge_rules.js';
import { lasts } from './foe_minds.js';

const TAU = Math.PI * 2;
export const SIZE = 1.8; // the model's own units to floor units

/** A horn: a tube along `points` that narrows to a point. */
function horn(points, r, segs = 30, sides = 18) {
  const g = hose(points, r, segs, sides), p = g.attributes.position, mid = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i <= segs; i += 1) {
    mid.set(0, 0, 0); for (let j = 0; j < sides; j += 1) mid.add(v.fromBufferAttribute(p, i * (sides + 1) + j)); mid.divideScalar(sides);
    const k = Math.max(0.02, 1 - (i / segs) ** 1.6); for (let j = 0; j <= sides; j += 1) { const n = i * (sides + 1) + j; v.fromBufferAttribute(p, n).sub(mid).multiplyScalar(k).add(mid); p.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); return g;
}

const canvas = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

/** The eyes of anybody who has hit something hard. */
let spiral = null;
export const spiralTexture = () => (spiral ??= canvas(128, 128, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#2a1050'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < 17; a += 0.1) g.lineTo(64 + Math.cos(a) * a * 3.4, 64 + Math.sin(a) * a * 3.4); g.stroke();
}));

const STAR = () => { const p = []; for (let i = 0; i < 10; i += 1) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.075 : 0.17; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return plate(p, 0.07, 0.02); };

/** Little gold stars that go round a sore head. */
export function dizzyStars(parent, m, radius = 0.6, n = 5) {
  const ring = joint(parent), g = STAR(); for (let i = 0; i < n; i += 1) { const a = (i / n) * TAU, s = new T.Mesh(g, m.amber); s.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius); s.rotation.y = -a + Math.PI / 2; ring.add(s); } return ring;
}

export class BullModel {
  constructor(m) {
    this.root = new T.Group(); this.body = joint(this.root); this.body.scale.setScalar(SIZE); const { body } = this;
    // ---- the barrel, the hump and the beetle's back
    this.trunk = joint(body, 0, 0.82, 0); const kit = new Kit(), barrel = new Shell(0.72, 0.56, 0.86, 2.3), hump = new Shell(0.8, 0.66, 0.6, 2.2);
    kit.add(m.rubber, barrel.geometry(40, 26), { p: [0, -0.08, -0.32], s: [0.94, 0.94, 0.96] });
    const wing = new Shell(0.44, 0.52, 0.86, 2.3);
    for (const s of [1, -1]) kit.add(m.crimson, wing.geometry(36, 26), { p: [s * 0.34, 0.06, -0.42], r: [0.05, s * 0.05, s * 0.07] }).add(m.brass, wing.band([[0, 0.5], [s * 0.1, 1.15], [Math.PI, 1.0], [Math.PI, 0.1]], 0.045, 0.02, 34), { p: [s * 0.34, 0.06, -0.42], r: [0.05, s * 0.05, s * 0.07] });
    kit.add(m.crimson, hump.geometry(44, 30), { p: [0, 0.16, 0.34] }).add(m.brass, hump.band([[-1.75, -0.35], [-1.3, 0.55], [0, 1.02], [1.3, 0.55], [1.75, -0.35]], 0.07, 0.03, 50), { p: [0, 0.16, 0.34] });
    for (const [y, z, h] of [[0.86, 0.36, 0.34], [0.78, 0.06, 0.3], [0.62, -0.3, 0.26], [0.5, -0.66, 0.22]]) kit.add(m.brass, cone(0.12, h, 14), { p: [0, y, z], r: [-0.5, 0, 0] });
    for (const s of [1, -1]) kit.add(m.brass, cone(0.12, 0.32, 14), { p: [s * 0.74, 0.42, 0.38], r: [0, 0, -s * 0.95] });
    kit.into(this.trunk);
    this.tail = joint(this.trunk, 0, 0.14, -1.18); const tail = new Kit(); tail.add(m.rubber, hose([[0, 0, 0], [0, 0.2, -0.24], [0.06, 0.12, -0.5], [0, 0.34, -0.72]], 0.045, 18, 8)).add(m.brass, cone(0.12, 0.3, 4), { p: [0, 0.46, -0.76], r: [-0.4, 0, 0] }); tail.into(this.tail);
    // ---- the head
    this.head = joint(this.trunk, 0, 0.1, 0.92); const h = new Kit(), skull = new Shell(0.52, 0.46, 0.42, 2.5), snout = new Shell(0.4, 0.27, 0.3, 2.5);
    h.add(m.crimson, skull.geometry(40, 28)).add(m.steel, snout.geometry(32, 22), { p: [0, -0.24, 0.34] }).add(m.brass, snout.band([[-1.6, 0.35], [0, 0.72], [1.6, 0.35]], 0.09, 0.025, 34), { p: [0, -0.24, 0.34] });
    for (const s of [1, -1]) {
      h.add(m.ink, ball(0.085, 16, 12), { p: [s * 0.155, -0.18, 0.62], s: [1.15, 0.85, 0.5] });
      h.add(m.graphite, turned([[0.21, 0], [0.21, 0.1], [0.17, 0.16], [0, 0.16]], 28), { p: [s * 0.42, 0.2, -0.02], r: [0, 0, -s * 1.15] });
      h.add(m.brass, horn([[s * 0.46, 0.22, -0.02], [s * 0.86, 0.32, 0.04], [s * 1.16, 0.62, 0.22], [s * 1.1, 1.06, 0.46]], 0.17));
      for (const [x, y, z, r] of [[0.72, 0.28, 0.01, 0.172], [0.9, 0.36, 0.07, 0.168]]) h.add(m.darkBrass, hoop(r, 0.024, 28, 8), { p: [s * x, y, z], r: [0, Math.PI / 2, 0] });
      h.add(m.crimson, new Shell(0.2, 0.07, 0.12, 2).geometry(18, 12), { p: [s * 0.56, -0.02, -0.06], r: [0, 0, -s * 0.45] });
    }
    h.add(m.brass, hoop(0.13, 0.03, 32, 10), { p: [0, -0.36, 0.63], r: [0.25, 0, 0] });
    for (let i = 0; i < 6; i += 1) h.add(m.lampEye, box(0.088, 0.1, 0.06, 0.02), { p: [(i - 2.5) * 0.095, -0.44, 0.55 - Math.abs(i - 2.5) * 0.025] }); // gritted teeth
    for (const s of [1, -1]) h.add(m.brass, hose([[s * 0.16, 0.42, 0.1], [s * 0.26, 0.86, 0.24], [s * 0.46, 1.04, 0.5]], 0.035, 16, 8)).add(m.brass, ball(0.075, 14, 10), { p: [s * 0.46, 1.04, 0.5] }).add(m.brass, hoop(0.25, 0.035, 32, 8), { p: [s * 0.25, 0.17, 0.36], r: [0, s * 0.12, 0] }); // a bug after all: feelers and goggles
    h.into(this.head); const swirl = new T.MeshBasicMaterial({ map: spiralTexture() });
    this.angry = joint(this.head); const a = new Kit(); for (const s of [1, -1]) a.add(m.lampEye, ball(0.25, 28, 20), { p: [s * 0.25, 0.17, 0.34], s: [1, 1, 0.8] }).add(m.ink, ball(0.1, 18, 12), { p: [s * 0.185, 0.1, 0.505], s: [1, 1.1, 0.5] }).add(m.rubber, box(0.56, 0.13, 0.26, 0.05), { p: [s * 0.25, 0.4, 0.43], r: [0.2, 0, s * 0.46] }); a.into(this.angry);
    this.dazed = joint(this.head); this.swirls = [1, -1].map((s) => { const e = new T.Mesh(new T.CircleGeometry(0.27, 30), swirl); e.position.set(s * 0.26, 0.18, 0.5); e.rotation.y = s * 0.2; this.dazed.add(e); return e; });
    const tongue = new Kit(); tongue.add(m.magentaSoft, pill(0.085, 0.2, 12), { p: [0.1, -0.56, 0.56], r: [0.35, 0, 0.2], s: [1.2, 1, 0.5] }); tongue.into(this.dazed);
    this.stars = dizzyStars(this.head, m, 0.85, 6); this.stars.position.y = 0.95; this.stars.scale.setScalar(1.35);
    // ---- the legs
    this.legs = [[1, 0.46], [-1, 0.46], [1, -0.16], [-1, -0.16], [1, -0.78], [-1, -0.78]].map(([s, z]) => {
      const hip = joint(body, s * 0.5, 0.72, z), k = new Kit(); k.add(m.crimson, new Shell(0.24, 0.3, 0.27, 2.3).geometry(24, 16), { p: [s * 0.06, 0, 0] }).add(m.graphite, pill(0.115, 0.26, 14), { p: [s * 0.08, -0.34, 0.02] }).add(m.brass, hoop(0.135, 0.03, 24, 8), { p: [s * 0.08, -0.46, 0.02], r: [Math.PI / 2, 0, 0] }).add(m.rubber, turned([[0, 0.2], [0.13, 0.2], [0.2, 0], [0, 0]], 22), { p: [s * 0.08, -0.72, 0.04] }); k.into(hip); return hip;
    });
    // ---- the line round him, one coil for each rope he already wears
    this.coils = [0.52, -0.15].map((z) => { const c = new T.Mesh(hoop(1, 0.055, 56, 10), m.cyan); c.scale.set(0.9, 0.78, 1); c.position.set(0, 0.02, z); this.trunk.add(c); return c; });
    // ---- the lane he will run down, and his ring
    const lane = canvas(128, 256, (g) => { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#fff'; g.fillRect(0, 0, 9, 256); g.fillRect(119, 0, 9, 256); g.strokeStyle = '#fff'; g.lineWidth = 24; for (const y of [20, 148]) { g.beginPath(); g.moveTo(28, y); g.lineTo(64, y + 44); g.lineTo(100, y); g.stroke(); } }); lane.wrapT = T.RepeatWrapping;
    this.lane = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new T.MeshBasicMaterial({ map: lane, transparent: true, depthWrite: false })); this.lane.renderOrder = 1; this.lane.position.y = 0.05; this.aim = joint(this.root); this.aim.add(this.lane);
    const target = canvas(256, 256, (g) => { g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 11; for (let i = 0; i < 3; i += 1) { g.save(); g.rotate((i / 3) * TAU); g.beginPath(); g.arc(0, 0, 104, 0.25, 1.65); g.stroke(); g.rotate(1.65); g.beginPath(); g.moveTo(82, -4); g.lineTo(126, -4); g.lineTo(104, 30); g.fill(); g.restore(); } });
    this.ring = new T.Mesh(new T.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: target, color: glowColor(0x62f5b1, 1.3), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); this.ring.position.y = 0.05; this.root.add(this.ring);
    this.root.visible = false; this.daze = 0; this.snout = new T.Vector3();
  }

  /** `bull` is the rules' own; `world` gives the time his state lasts. */
  place(bull, time, world = null) {
    const { state, clock } = bull, total = world ? lasts(world, bull) : 3, k = Math.min(1, clock / total), dizzy = state === 'dazed', aim = state === 'aim', run = state === 'charge', speed = Math.hypot(bull.vx, bull.vz);
    this.root.position.set(bull.x, 0, bull.z); this.body.rotation.y = bull.face;
    const drop = state === 'arrive' ? k : 1, land = drop < 0.6 ? 7 * (1 - (drop / 0.6) ** 2) : 0; this.body.position.y = land; const squash = state === 'arrive' && drop > 0.6 ? Math.sin(((drop - 0.6) / 0.4) * Math.PI) * 0.18 : 0; this.body.scale.set(SIZE * (1 + squash * 0.6), SIZE * (1 - squash), SIZE * (1 + squash * 0.6));
    this.angry.visible = !dizzy; this.dazed.visible = this.stars.visible = dizzy; this.stars.rotation.y = time * 3.4; this.swirls.forEach((e, i) => { e.rotation.z = time * (i ? 5 : -5); });
    this.daze += ((dizzy ? 1 : 0) - this.daze) * 0.16; const z = this.daze, gallop = time * (run ? 26 : 9), stride = run ? 1 : Math.min(0.6, speed / 4), paw = aim ? Math.max(0, Math.sin(time * 15)) : 0;
    this.legs.forEach((l, i) => { const front = i < 2; l.rotation.x = (run ? Math.sin(gallop + (front ? 0 : 2.4)) * 0.95 : Math.sin(gallop + (i % 3 ? Math.PI : 0)) * 0.6 * stride) + (aim && i === 0 ? 0.9 * paw - 0.2 : 0) + z * (front ? -0.7 : 0.55); l.rotation.z = z * (i % 2 ? -0.55 : 0.55); });
    this.trunk.position.set(0, 0.82 + (run ? Math.abs(Math.sin(gallop * 0.5)) * 0.16 : 0) - 0.3 * z, aim ? -0.28 * k + 0.03 * Math.sin(time * 60) * k : 0); this.trunk.rotation.set((aim ? 0.18 * k : run ? 0.1 * Math.sin(gallop) : 0) + 0.03 * Math.sin(time * 2.2), 0, z * 0.12 * Math.sin(time * 4));
    this.head.rotation.set((aim ? 0.42 * k : run ? 0.42 : 0.04 + 0.05 * Math.sin(time * 2.4)) - 0.3 * z - (world ? 0.5 : 0), z * 0.25 * Math.sin(time * 3), state === 'shake' ? 0.5 * Math.sin(time * 34) : z * 0.22 * Math.sin(time * 4.5)); this.tail.rotation.set(run ? 0.7 : 0.1, Math.sin(time * (aim ? 22 : 5)) * 0.5, 0);
    this.coils.forEach((c, i) => { c.visible = i < BULL.ropes - bull.ropes; }); this.ring.visible = dizzy; this.ring.rotation.y = -time * 2.2; this.ring.scale.setScalar(1 + 0.05 * Math.sin(time * 9));
    this.lane.visible = aim || run; if (this.lane.visible) {
      const sx = Math.sin(bull.aim), sz = Math.cos(bull.aim), dot = bull.x * sx + bull.z * sz, R = ARENA_RADIUS, long = Math.max(0.1, -dot + Math.sqrt(Math.max(0, dot * dot + R * R - bull.x ** 2 - bull.z ** 2)) - 0.3), hot = run || k > BULL.lock;
      this.aim.rotation.y = bull.aim; this.lane.scale.set(BULL.radius * 1.75, 1, long * Math.min(1, run ? 1 : k * 3)); const { map, color } = this.lane.material; map.repeat.y = (long * Math.min(1, run ? 1 : k * 3)) / 3.4; map.offset.y = time * (hot ? 4.5 : 1.6); color.copy(glowColor(hot ? 0xff2412 : 0xff5a20, hot ? 1.7 + 0.5 * Math.sin(time * 40) : 0.7 + 0.5 * k)); this.lane.material.opacity = run ? 0.75 : 1;
    }
  }

  /** Where his breath comes out, on the floor plan and above it. */
  nose() { return this.head.localToWorld(this.snout.set(0, -0.2, 0.75)); }
}

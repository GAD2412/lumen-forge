// The corrupted machines: Scarab, Stinger, Sever, Wisp and the Void Mine, each with its own outline and its own tell.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, cone, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { MINE, SEVER, SPAWN, STINGER, WISP } from './forge_rules.js';
import { EclipseModel } from './eclipse_guardian.js';

const TAU = Math.PI * 2;

/** Rings on the floor under every enemy, told apart by shape first and colour second. */
export function makeMarkers() {
  const draw = (paint) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; paint(g);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  };
  const make = (map, hex, power) => new T.MeshBasicMaterial({ map, color: glowColor(hex, power), transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const danger = draw((g) => { // a broken ring with teeth pointing out
    g.globalAlpha = 0.3; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.fill(); g.globalAlpha = 1; // a red pool: do not touch
    g.lineWidth = 13; for (let i = 0; i < 4; i += 1) { g.beginPath(); g.arc(0, 0, 84, (i / 4) * TAU + 0.16, ((i + 1) / 4) * TAU - 0.16); g.stroke(); }
    for (let i = 0; i < 4; i += 1) { g.save(); g.rotate((i / 4) * TAU); g.beginPath(); g.moveTo(100, 0); g.lineTo(78, -13); g.lineTo(78, 13); g.fill(); g.restore(); }
  });
  const mine = draw((g) => { // hazard triangles
    g.lineWidth = 5; g.setLineDash([18, 12]); g.beginPath(); g.arc(0, 0, 116, 0, TAU); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 6; i += 1) { g.save(); g.rotate((i / 6) * TAU); g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(104, 0); g.lineTo(76, -17); g.lineTo(76, 17); g.closePath(); g.stroke(); g.restore(); }
  });
  const lane = draw((g) => { g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 3; i += 1) { g.globalAlpha = 1; g.lineWidth = 20; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(40, 30 + i * 85); g.lineTo(128, 78 + i * 85); g.lineTo(216, 30 + i * 85); g.stroke(); } });
  lane.wrapT = T.RepeatWrapping;
  const locked = draw((g) => { // four brackets that close in: this one is inside
    g.lineWidth = 15; g.lineJoin = 'miter'; g.lineCap = 'butt'; for (let i = 0; i < 4; i += 1) { g.save(); g.rotate((i / 4) * TAU + TAU / 8); g.beginPath(); g.moveTo(70, -44); g.lineTo(114, 0); g.lineTo(70, 44); g.stroke(); g.restore(); }
  });
  return { locked: make(locked, 0x62f5b1, 1.1), danger: make(danger, 0xff2438, 2), mine: make(mine, 0xff3524, 1.8), lane: make(lane, 0xff5a2a, 1.6), shield: make(danger, 0xb9c4e8, 0.9) };
}

const FLAT = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

class FoeModel {
  constructor(m, marks, ringSize) {
    this.m = m;
    this.root = new T.Group();
    this.body = joint(this.root);
    this.mark = marks.danger; this.ringSize = ringSize; this.ring = new T.Mesh(FLAT, marks.danger); this.ring.scale.setScalar(ringSize); this.ring.position.y = 0.03;
    this.root.add(this.ring);
    this.marks = marks;
  }

  /** Shared by all: where it is, how it warps in, and how a stunned machine shivers. */
  place(foe, time) {
    this.root.position.set(foe.x, 0, foe.z);
    this.body.rotation.y = foe.face;
    const warp = foe.kind === 'mine' ? Math.min(1, foe.age / 0.4) : Math.min(1, foe.age / SPAWN.warp);
    const grow = warp >= 1 ? 1 : warp * warp * (3 - 2 * warp);
    this.body.scale.setScalar(0.01 + 0.99 * grow);
    this.body.position.y = (1 - grow) * 2.2;
    this.ring.rotation.y = time * 0.9 + foe.seed * 6;
    this.ring.visible = foe.stun <= 0; this.ring.material = this.mark;
    const dizzy = foe.stun > 0 ? 1 : 0;
    this.body.rotation.z = Math.sin(time * 26 + foe.seed * 20) * 0.13 * dizzy;
    this.animate(foe, time, dizzy);
  }
}

export class ScarabModel extends FoeModel {
  constructor(m, marks) {
    super(m, marks, 2.1);
    const kit = new Kit(), { body } = this, belly = new Shell(0.4, 0.22, 0.52, 2.4);
    kit.add(m.graphite, belly.geometry(28, 18), { p: [0, 0.3, -0.04] });
    kit.add(m.magenta, ball(0.24, 18, 12), { p: [0, 0.42, -0.16], s: [0.72, 0.8, 1.5] }); // the reactor under the plates
    const head = new Shell(0.27, 0.19, 0.24, 2.6);
    kit.add(m.carapace, head.geometry(26, 18), { p: [0, 0.34, 0.52] });
    kit.add(m.brass, head.panel({ yaw: 0, pitch: 0.75, w: 0.3, h: 0.16, n: 3, lift: () => 0.012, rings: 3, segs: 24 }), { p: [0, 0.34, 0.52] });
    for (const s of [1, -1]) {
      kit.add(m.brass, hoop(0.15, 0.022, 24, 6), { p: [s * 0.165, 0.45, 0.6], r: [-0.5, 0, 0] }); // the lid that makes it scowl
      kit.add(m.brass, hose([[s * 0.27, 0.4, 0.56], [s * 0.42, 0.66, 0.7], [s * 0.6, 0.74, 0.92]], 0.026, 14, 6)).add(m.brass, ball(0.05, 10, 8), { p: [s * 0.6, 0.74, 0.92] });
      kit.add(m.darkBrass, hose([[s * 0.08, 0.26, 0.72], [s * 0.17, 0.24, 0.86], [s * 0.06, 0.22, 0.95]], 0.034, 10, 6));
    }
    kit.into(body);
    this.eyes = joint(body, 0, 0.47, 0.62); const look = new Kit();
    for (const s of [1, -1]) look.add(m.lampEye, ball(0.15, 20, 14), { p: [s * 0.165, 0, 0], s: [1, 1.08, 0.9] }).add(m.graphite, ball(0.075, 14, 10), { p: [s * 0.15, 0.04, 0.115], s: [1, 1.1, 0.55] });
    look.into(this.eyes);
    const cover = new Shell(0.27, 0.26, 0.55, 2.35);
    this.covers = [1, -1].map((s) => {
      const hinge = joint(body, s * 0.06, 0.52, 0.3), k = new Kit();
      k.add(m.carapace, cover.geometry(28, 20), { p: [s * 0.2, -0.04, -0.46] });
      k.add(m.brass, cover.band([[0, 0.35], [s * 0.05, 1.1], [Math.PI, 1.0], [Math.PI, 0.2]], 0.05, 0.02, 28), { p: [s * 0.2, -0.04, -0.46] });
      for (let i = 0; i < 2; i += 1) k.add(m.magentaSoft, cover.panel({ yaw: s * 1.3 + (i - 0.5) * 0.9, pitch: 0.42, w: 0.14, h: 0.05, n: 3, lift: () => 0.012, rings: 2, segs: 20 }), { p: [s * 0.2, -0.04, -0.46] });
      k.into(hinge);
      return hinge;
    });
    this.legs = [0, 1].map((set) => { // two tripods that step in turn
      const g = joint(body), k = new Kit();
      for (let i = 0; i < 3; i += 1) {
        const s = (i + set) % 2 ? 1 : -1, z = 0.34 - i * 0.36;
        k.add(m.graphite, hose([[s * 0.3, 0.3, z], [s * 0.58, 0.46, z * 1.25], [s * 0.74, 0.04, z * 1.5]], 0.045, 14, 7)).add(m.brass, ball(0.062, 10, 8), { p: [s * 0.58, 0.46, z * 1.25] }).add(m.brass, cone(0.05, 0.13, 8), { p: [s * 0.75, 0.06, z * 1.5], r: [Math.PI, 0, 0] });
      }
      return k.into(g);
    });
  }

  /** The eyes pop out over their lids when the line closes round it. */
  scare(k, time) { this.eyes.scale.setScalar(1 + 0.42 * k + 0.05 * k * Math.sin(time * 31)); this.eyes.position.y = 0.47 + 0.13 * k; }

  animate(foe, time, dizzy) {
    const step = time * 15 + foe.seed * 9, pace = Math.min(1, Math.hypot(foe.vx, foe.vz) / 2);
    this.legs.forEach((g, i) => { const a = step + i * Math.PI; g.position.y = Math.max(0, Math.sin(a)) * 0.1 * pace; g.rotation.y = Math.cos(a) * 0.17 * pace; });
    this.scare(this.held ? 1 : 0, time + foe.seed * 9);
    const open = 0.07 + 0.05 * Math.sin(time * 5 + foe.seed * 9) + dizzy * 0.75 + (this.held ? 0.3 : 0);
    this.covers.forEach((c, i) => { c.rotation.z = (i ? 1 : -1) * open; c.rotation.x = open * 0.35; });
  }
}

export class StingerModel extends FoeModel {
  constructor(m, marks) {
    super(m, marks, 2.2);
    const { body } = this, fly = joint(body, 0, 0.85, 0), kit = new Kit();
    this.fly = fly;
    kit.add(m.crimson, plate([[0, 0.72], [0.3, 0.1], [0.2, -0.28], [0, -0.18], [-0.2, -0.28], [-0.3, 0.1]], 0.3, 0.08), { r: [Math.PI / 2, 0, 0] }); // arrowhead thorax
    kit.add(m.graphite, new Shell(0.2, 0.17, 0.3, 2.4).geometry(22, 14), { p: [0, 0.04, -0.12] });
    kit.add(m.brass, plate([[0, 0.5], [0.08, 0.1], [0, -0.1], [-0.08, 0.1]], 0.05, 0.015), { p: [0, 0.18, 0.05], r: [Math.PI / 2, 0, 0] });
    for (const s of [1, -1]) kit.add(m.orange, plate([[0, 0.17], [0.075, 0], [0.02, -0.12], [-0.03, 0]], 0.07, 0.014), { p: [s * 0.145, 0.13, 0.34], r: [Math.PI / 2, 0, -s * 0.5] }).add(m.graphite, hose([[s * 0.06, 0.1, 0.55], [s * 0.16, 0.24, 0.8], [s * 0.1, 0.3, 1.02]], 0.02, 10, 6));
    kit.into(fly);
    this.tail = [];
    let parent = joint(fly, 0, 0.02, -0.3);
    for (let i = 0; i < 4; i += 1) {
      const r = 0.23 - i * 0.043, k = new Kit(), g = parent;
      k.add(i % 2 ? m.brass : m.crimson, new Shell(r, r * 0.9, 0.17, 2.3).geometry(24, 14), { p: [0, 0, -0.1] });
      if (i === 3) k.add(m.orange, cone(0.085, 0.52, 14), { p: [0, -0.02, -0.45], r: [-Math.PI / 2, 0, 0] }).add(m.graphite, hoop(0.09, 0.03, 18, 8), { p: [0, 0, -0.22] });
      k.into(g); this.tail.push(g);
      parent = joint(g, 0, 0, -0.2);
    }
    const wing = new T.MeshBasicMaterial({ color: glowColor(0xff8a4a, 0.95), transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
    this.wings = [[1, 0.1, 1], [-1, 0.1, 1], [1, -0.2, 0.72], [-1, -0.2, 0.72]].map(([s, z, k]) => {
      const hinge = joint(fly, s * 0.14, 0.14, z), w = new Kit(), shape = new T.Shape();
      shape.moveTo(0, 0); shape.bezierCurveTo(0.35 * k, 0.34 * k, 0.95 * k, 0.32 * k, 1.08 * k, 0.05); shape.bezierCurveTo(0.9 * k, -0.22 * k, 0.35 * k, -0.2 * k, 0, 0);
      w.add(wing, new T.ShapeGeometry(shape, 12), { r: [-Math.PI / 2, 0, 0], s: [s, 1, 1] });
      w.add(m.orange, hose([[0, 0, 0], [s * 0.45 * k, 0.0, -0.24 * k], [s * 1.02 * k, 0, -0.1 * k]], 0.016, 14, 5));
      w.into(hinge); hinge.userData = { s, k };
      return hinge;
    });
    this.lane = new T.Mesh(new T.PlaneGeometry(0.85, 6.4).rotateX(-Math.PI / 2), marks.lane.clone());
    this.lane.material.map = marks.lane.map.clone(); this.lane.material.map.repeat.set(1, 3.4);
    this.lane.position.set(0, 0.04, 3.6); this.aim = joint(this.root); this.aim.add(this.lane);
  }

  animate(foe, time) {
    const aiming = foe.state === 'aim' && foe.stun <= 0, charge = aiming ? foe.clock / STINGER.aim : 0;
    const flap = foe.state === 'dash' ? 0.1 : foe.state === 'rest' ? 0.25 : 0.55;
    this.wings.forEach((w) => { const { s } = w.userData; w.rotation.z = s * (0.25 + Math.sin(time * (foe.state === 'rest' ? 22 : 60) + foe.seed * 9) * flap); w.rotation.y = foe.state === 'dash' ? s * 0.8 : 0; });
    this.fly.position.y = 0.85 + Math.sin(time * 4 + foe.seed * 9) * 0.08 - (foe.state === 'rest' ? 0.32 : 0);
    this.fly.rotation.x = aiming ? -0.35 * charge : foe.state === 'dash' ? 0.25 : foe.state === 'rest' ? 0.3 : 0.05;
    this.tail.forEach((t, i) => { t.rotation.x = aiming ? 0.3 + 0.12 * Math.sin(time * 40) * charge : 0.14 + Math.sin(time * 3 + i) * 0.06; });
    this.lane.visible = aiming;
    if (aiming) { this.aim.rotation.y = foe.aim; this.lane.material.map.offset.y = time * 2.4; this.lane.material.color.copy(glowColor(0xff5a2a, 0.5 + 1.8 * charge)); }
  }
}

export class SeverModel extends FoeModel {
  constructor(m, marks) {
    super(m, marks, 2.7);
    const { body } = this, kit = new Kit(), shell = new Shell(0.74, 0.34, 0.5, 2.7, 2.5);
    this.hull = joint(body, 0, 0.55, 0);
    kit.add(m.violetMetal, shell.geometry(44, 26));
    kit.add(m.graphite, new Shell(0.66, 0.24, 0.44, 2.6).geometry(32, 18), { p: [0, -0.2, 0] });
    kit.add(m.purple, shell.panel({ yaw: 0, pitch: 1.0, w: 0.34, n: 2, lift: (t) => 0.05 * (1 - t * t), rings: 6, segs: 40 }));
    kit.add(m.brass, shell.panel({ yaw: 0, pitch: 1.0, w: 0.34, from: 1, to: 1.35, n: 2, lift: (t) => 0.05 * Math.sin(t * Math.PI) ** 0.6, rings: 6, segs: 44 }));
    for (let i = -2; i <= 2; i += 1) kit.add(i % 2 ? m.graphite : m.hazard, shell.panel({ yaw: i * 0.2, pitch: 0.16, w: 0.09, h: 0.13, n: 5, roll: 0.35, lift: (t) => 0.02 * (1 - t ** 8), rings: 4, segs: 28 }));
    for (const s of [1, -1]) {
      kit.add(m.hazard, shell.panel({ yaw: s * 1.25, pitch: 0.4, w: 0.26, h: 0.1, n: 5, lift: (t) => 0.024 * (1 - t ** 8), rings: 5, segs: 36 }));
      kit.add(m.graphite, hose([[s * 0.2, 0.18, 0.4], [s * 0.22, 0.42, 0.52]], 0.032, 6, 7)).add(m.purple, ball(0.075, 14, 10), { p: [s * 0.22, 0.46, 0.54] });
    }
    kit.into(this.hull);
    this.legs = [0, 1].map((set) => {
      const g = joint(body), k = new Kit();
      for (let i = 0; i < 4; i += 1) { const s = i < 2 ? 1 : -1, z = (i % 2 ? -0.32 : 0.02); if ((i + (i > 1 ? 1 : 0)) % 2 !== set) continue; k.add(m.graphite, hose([[s * 0.5, 0.42, z], [s * 0.95, 0.72, z * 1.4], [s * 1.08, 0.04, z * 1.7]], 0.07, 14, 8)).add(m.brass, ball(0.095, 12, 8), { p: [s * 0.95, 0.72, z * 1.4] }).add(m.violetMetal, cone(0.085, 0.26, 10), { p: [s * 1.08, 0.13, z * 1.7], r: [Math.PI, 0, 0] }); }
      return k.into(g);
    });
    const teeth = []; for (let i = 0; i < 10; i += 1) { const a = (i / 10) * TAU, b = a + TAU / 20; teeth.push([Math.cos(a) * 0.29, Math.sin(a) * 0.29], [Math.cos(b) * 0.43, Math.sin(b) * 0.43]); }
    this.claws = [1, -1].map((s) => {
      const arm = joint(this.hull, s * 0.52, -0.02, 0.3), k = new Kit();
      k.add(m.graphite, hose([[0, 0, 0], [s * 0.3, 0.12, 0.2], [s * 0.2, 0.08, 0.52]], 0.085, 14, 9)).add(m.hazard, box(0.24, 0.2, 0.26, 0.06), { p: [s * 0.27, 0.12, 0.24], r: [0, s * 0.4, 0] });
      k.into(arm);
      const saw = joint(arm, s * 0.18, 0.1, 0.64), k2 = new Kit();
      k2.add(m.brass, plate(teeth, 0.055, 0.012), { r: [Math.PI / 2, 0, 0] }).add(m.purple, turned([[0, 0.06], [0.11, 0.055], [0.13, 0.03]], 20)).add(m.graphite, hoop(0.2, 0.026, 26, 8), { r: [Math.PI / 2, 0, 0], p: [0, 0.035, 0] });
      k2.into(saw);
      return { arm, saw, s };
    });
  }

  animate(foe, time) {
    const cutting = foe.state === 'aim', k = cutting ? foe.clock / SEVER.windup : 0;
    const step = time * 9 + foe.seed * 7, pace = Math.min(1, Math.hypot(foe.vx, foe.vz) / 2);
    this.legs.forEach((g, i) => { const a = step + i * Math.PI; g.position.y = Math.max(0, Math.sin(a)) * 0.13 * pace; g.rotation.y = Math.cos(a) * 0.14 * pace; });
    this.hull.position.y = 0.55 + Math.sin(step * 2) * 0.03 * pace + k * 0.16 - (foe.state === 'rest' ? 0.1 : 0);
    this.claws.forEach(({ arm, saw, s }) => { saw.rotation.y -= s * (cutting ? 0.75 : foe.state === 'rest' ? 0.03 : 0.22); arm.rotation.x = cutting ? -0.55 * Math.sin(k * Math.PI) : 0; arm.rotation.y = -s * (cutting ? 0.55 * k : 0.08 * Math.sin(time * 2)); });
  }
}

export class WispModel extends FoeModel {
  constructor(m, marks) {
    super(m, marks, 2.3);
    const { body } = this, fly = joint(body, 0, 1.05, 0); this.fly = fly;
    this.domeGlass = new T.MeshPhysicalMaterial({ color: 0xc04a9c, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, side: T.DoubleSide, depthWrite: false, emissive: 0x9a1a6a, emissiveIntensity: 0.55 });
    const dome = new T.Mesh(turned([[0.46, -0.06], [0.5, 0.02], [0.47, 0.2], [0.36, 0.38], [0.2, 0.47], [0, 0.5]], 40, 0.03), this.domeGlass); dome.renderOrder = 2; fly.add(dome);
    const kit = new Kit();
    kit.add(m.brass, hoop(0.49, 0.045, 48, 10), { r: [Math.PI / 2, 0, 0], p: [0, -0.03, 0] });
    kit.add(m.violetMetal, turned([[0.12, -0.16], [0.4, -0.1], [0.44, -0.03], [0.1, 0.02]], 36));
    kit.add(m.brass, turned([[0.05, 0.46], [0.09, 0.49], [0.05, 0.6], [0, 0.66]], 18));
    for (let i = 0; i < 8; i += 1) kit.add(m.purple, ball(0.038, 10, 8), { p: [Math.cos((i / 8) * TAU) * 0.5, -0.03, Math.sin((i / 8) * TAU) * 0.5] });
    kit.into(fly);
    this.heartGlow = new T.MeshBasicMaterial({ color: glowColor(0xffa4d8, 2) });
    this.heart = new T.Mesh(ball(0.19, 20, 14), this.heartGlow); this.heart.position.y = 0.16; fly.add(this.heart);
    this.arms = Array.from({ length: 6 }, (_, i) => {
      const root = joint(fly, Math.cos((i / 6) * TAU) * 0.28, -0.12, Math.sin((i / 6) * TAU) * 0.28), links = [];
      let at = root;
      for (let n = 0; n < 4; n += 1) { const k = new Kit(); k.add(n % 2 ? m.brass : m.violetMetal, pill(0.05 - n * 0.008, 0.09, 8), { p: [0, -0.07, 0] }); if (n === 3) k.add(m.purple, ball(0.045, 10, 8), { p: [0, -0.16, 0] }); k.into(at); links.push(at); at = joint(at, 0, -0.16, 0); }
      return { links, a: (i / 6) * TAU };
    });
    this.shieldGlow = new T.MeshBasicMaterial({ color: glowColor(0xc4d0f0, 1.4), transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false });
    this.shield = joint(fly);
    const hex = []; for (let i = 0; i < 6; i += 1) hex.push([Math.cos((i / 6) * TAU) * 0.33, Math.sin((i / 6) * TAU) * 0.33]);
    const inner = hex.map(([x, y]) => new T.Vector2(x * 0.7, y * 0.7));
    this.panes = Array.from({ length: 6 }, (_, i) => {
      const g = joint(this.shield); g.rotation.y = (i / 6) * TAU;
      const s = new T.Shape(hex.map(([x, y]) => new T.Vector2(x, y))); s.holes.push(new T.Path(inner));
      const pane = new T.Mesh(new T.ShapeGeometry(s), this.shieldGlow); pane.position.set(0, 0.06, 0.78); g.add(pane);
      return pane;
    });
  }

  animate(foe, time) {
    const shut = foe.state === 'shut', near = shut ? Math.min(1, foe.clock / 0.18) : Math.max(0, 1 - foe.clock / 0.25);
    const closing = !shut && foe.clock > WISP.open - 0.45 ? 0.5 + 0.5 * Math.sin(time * 40) : 0; // a flicker says it is about to close
    this.fly.position.y = 1.05 + Math.sin(time * 2.2 + foe.seed * 9) * 0.12;
    this.arms.forEach(({ links, a }) => links.forEach((l, n) => { l.rotation.x = Math.sin(time * 2.6 - n * 0.7 + foe.seed * 9) * 0.22 * Math.sin(a) + 0.08 * Math.sin(a); l.rotation.z = -Math.sin(time * 2.6 - n * 0.7 + foe.seed * 9) * 0.22 * Math.cos(a) - 0.08 * Math.cos(a); }));
    const show = foe.stun > 0 ? 0 : Math.max(near, closing * 0.5);
    this.shield.visible = show > 0.02; this.shield.rotation.y = time * 1.8;
    this.panes.forEach((p) => { p.scale.setScalar(0.3 + 0.7 * near + closing * 0.2); p.position.z = 1.25 - 0.47 * near; });
    this.shieldGlow.opacity = 0.75 * show;
    this.heartGlow.color.copy(glowColor(shut ? 0x5a5f88 : 0xffb8e0, shut ? 0.8 : 2 + Math.sin(time * 9) * 0.4));
    this.ring.material = shut ? this.marks.shield : this.marks.danger;
  }
}

export class MineModel extends FoeModel {
  constructor(m, marks) {
    super(m, marks, 3.2);
    this.mark = marks.mine;
    const { body } = this, core = joint(body, 0, 0.62, 0), kit = new Kit(), shell = new Shell(0.46, 0.46, 0.46, 2.15);
    this.core = core;
    this.fuse = new T.MeshBasicMaterial({ color: glowColor(0xff3524, 2) });
    kit.add(m.graphite, shell.geometry(36, 26));
    for (let i = 0; i < 4; i += 1) {
      kit.add(m.carapace, shell.panel({ yaw: (i / 4) * TAU, pitch: 0.5, w: 0.52, h: 0.3, n: 4, lift: (t) => 0.05 * (1 - t ** 8), rings: 7, segs: 40 }));
      kit.add(m.carapace, shell.panel({ yaw: (i / 4) * TAU + 0.78, pitch: -0.5, w: 0.52, h: 0.3, n: 4, lift: (t) => 0.05 * (1 - t ** 8), rings: 7, segs: 40 }));
      kit.add(m.hazard, shell.panel({ yaw: (i / 4) * TAU, pitch: 0.5, w: 0.2, h: 0.18, n: 1.25, lift: () => 0.062, rings: 3, segs: 24 }));
    }
    kit.add(this.fuse, hoop(0.475, 0.035, 48, 8), { r: [Math.PI / 2, 0, 0] });
    kit.add(this.fuse, ball(0.13, 16, 10), { p: [0, 0.46, 0] }).add(m.brass, turned([[0.12, 0.4], [0.2, 0.43], [0.19, 0.5], [0.12, 0.52]], 26));
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU; kit.add(m.brass, cone(0.085, 0.26, 10), { p: [Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58], r: [0, -a, -Math.PI / 2] }); }
    kit.into(core);
  }

  animate(foe, time) {
    const armed = foe.age > MINE.arm, beat = armed ? 0.5 + 0.5 * Math.sin(time * 9) : Math.sin(foe.age * foe.age * 24) > 0 ? 1 : 0;
    this.core.rotation.set(Math.sin(time * 1.4) * 0.12, time * 0.6, 0);
    this.core.position.y = 0.66 + Math.sin(time * 2) * 0.05;
    this.fuse.color.copy(glowColor(0xff3524, 0.6 + 1.9 * beat));
    this.ring.visible = true;
    this.ring.scale.setScalar(3.2 * (armed ? 1 : 0.5 + (0.5 * foe.age) / MINE.arm));
    const fading = foe.age > MINE.life - 1 ? MINE.life - foe.age : 1; this.body.scale.multiplyScalar(Math.max(0.05, fading));
  }
}

const MODELS = { scarab: ScarabModel, stinger: StingerModel, sever: SeverModel, wisp: WispModel, mine: MineModel };

/** Keeps finished models for the next enemy of the same kind, so nothing is built during play. */
export class FoeCast {
  constructor(scene, mats) {
    this.scene = scene; this.mats = mats; this.marks = makeMarkers(); this.idle = {}; this.shown = new Map(); this.leaving = []; this.shapes = {};
    const need = { scarab: 24, stinger: 4, sever: 3, wisp: 4, mine: 3 }; // the most ever alive at once in 200 runs, plus those still being carried off
    for (const [kind, n] of Object.entries(need)) this.idle[kind] = Array.from({ length: n }, () => this.build(kind));
  }

  /** Machines of one kind share the geometry of the first one built; only their joints are their own. */
  build(kind) {
    const model = new MODELS[kind](this.mats, this.marks), shapes = (this.shapes[kind] ??= []); let n = 0;
    model.root.traverse((o) => { if (o.geometry) { o.geometry = shapes[n] ??= o.geometry; n += 1; } });
    model.root.visible = false; this.scene.add(model.root); return model;
  }

  /** `held` is the set of ids that closing now would catch: they wear mint brackets instead of the hostile ring. */
  sync(foes, time, held = null) {
    const alive = new Set();
    for (const foe of foes) {
      if (foe.gone) continue;
      alive.add(foe.id);
      let model = this.shown.get(foe.id);
      if (!model) { model = this.idle[foe.kind].pop() ?? this.build(foe.kind); model.kind = foe.kind; model.root.visible = true; this.shown.set(foe.id, model); }
      const inside = Boolean(held?.has(foe.id)); model.held = inside; model.place(foe, time);
      const size = model.ringSize * (inside ? 1.2 + 0.08 * Math.sin(time * 12) : 1);
      if (foe.kind !== 'mine') model.ring.scale.setScalar(size);
      if (inside) { model.ring.material = this.marks.locked; model.ring.visible = true; model.ring.rotation.y = 0; }
    }
    for (const [id, model] of this.shown) if (!alive.has(id)) { model.root.visible = false; this.idle[model.kind].push(model); this.shown.delete(id); }
  }

  /** A caught machine turns to gold, so prey and threat never look alike. */
  gild(model, on) {
    const { carapace, crimson, violetMetal, gilt } = this.mats;
    model.shells ??= []; if (!model.shells.length) model.body.traverse((o) => { if ([carapace, crimson, violetMetal].includes(o.material)) model.shells.push([o, o.material]); });
    for (const [mesh, own] of model.shells) mesh.material = on ? gilt : own;
  }

  /** A captured machine jolts up where it stands, then is whirled into the middle of the circuit and shrinks to nothing. */
  capture(id, x, z) {
    const model = this.shown.get(id); if (!model) return;
    this.shown.delete(id); this.gild(model, true); this.leaving.push({ model, x, z, t: 0, fromX: model.root.position.x, fromZ: model.root.position.z }); model.ring.visible = false;
  }

  updateLeaving(dt) {
    this.leaving = this.leaving.filter((l) => {
      l.t += dt / 0.6; const t = Math.max(0, Math.min(1, (l.t - 0.42) / 0.58)), e = t * t, { root, body, ring } = l.model;
      if (l.t < 0.42) { const up = l.t / 0.42; body.position.y = 0.55 * Math.sin(up * Math.PI * 0.5); body.rotation.z = 0.3 * Math.sin(up * 34) * (1 - up); body.scale.setScalar(1 + 0.28 * Math.sin(up * Math.PI)); return true; }
      ring.visible = false;
      root.position.set(l.fromX + (l.x - l.fromX) * e, 0, l.fromZ + (l.z - l.fromZ) * e); body.position.y = 0.55 + Math.sin(t * Math.PI * 0.6) * 0.6; body.rotation.y += dt * (8 + 26 * t); body.scale.setScalar(Math.max(0.01, (1 + 0.25 * Math.sin(t * Math.PI)) * (1 - e)));
      if (t < 1) return true;
      root.visible = false; this.gild(l.model, false); this.idle[l.model.kind].push(l.model); return false;
    });
  }

  clear() { for (const l of this.leaving) { l.model.root.visible = false; this.gild(l.model, false); this.idle[l.model.kind].push(l.model); } this.leaving = []; this.sync([], 0); }
}

/** For the development viewer: the named models in a row. */
export function showcase(scene, mats, names) {
  const marks = makeMarkers(), list = names.split(',');
  const built = list.map((entry, i) => {
    const [name, state = 'roam'] = entry.split(':');
    const model = name === 'eclipse' ? new EclipseModel(mats) : new MODELS[name](mats, marks);
    scene.add(model.root);
    return { name, model, foe: { kind: name, x: (i - (list.length - 1) / 2) * 2.6, z: 0, vx: 0.5, vz: 0.5, face: 0.5, age: 3, stun: 0, state, clock: 0.5, seed: 0.3, aim: 0.5, health: 6, recoil: 0, attack: 'lance', marks: [] } };
  });
  let time = 0;
  return (dt) => { time += dt; built.forEach(({ model, foe }) => { model.place(foe, time); }); };
}

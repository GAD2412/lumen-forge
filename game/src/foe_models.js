// The scarabs: round, pink and frightened. Whatever is small and round is prey; the one thing that hurts is in bull_bug.js.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, cone, hoop, hose, joint } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { SPAWN } from './forge_rules.js';
import { BullModel } from './bull_bug.js';

const TAU = Math.PI * 2;

/** Rings on the floor under every bug. */
export function makeMarkers() {
  const draw = (paint) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; paint(g);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  };
  const make = (map, hex, power, blending = T.AdditiveBlending) => new T.MeshBasicMaterial({ map, color: glowColor(hex, power), transparent: true, depthWrite: false, blending });
  const prey = draw((g) => { // two arrows chasing each other round it: go round this one
    g.lineWidth = 11; for (let i = 0; i < 2; i += 1) { g.save(); g.rotate(i * Math.PI); g.beginPath(); g.arc(0, 0, 100, 0.3, 2.55); g.stroke(); g.rotate(2.55); g.beginPath(); g.moveTo(76, -4); g.lineTo(124, -4); g.lineTo(100, 32); g.closePath(); g.fill(); g.restore(); }
  });
  const locked = draw((g) => { // four brackets that close in: this one is inside
    g.lineWidth = 15; g.lineJoin = 'miter'; g.lineCap = 'butt'; for (let i = 0; i < 4; i += 1) { g.save(); g.rotate((i / 4) * TAU + TAU / 8); g.beginPath(); g.moveTo(70, -44); g.lineTo(114, 0); g.lineTo(70, 44); g.stroke(); g.restore(); }
  });
  return { locked: make(locked, 0x62f5b1, 1.1), prey: make(prey, 0x62f5b1, 0.62) };
}

const FLAT = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

class FoeModel {
  constructor(m, marks, ringSize) {
    this.m = m;
    this.root = new T.Group();
    this.body = joint(this.root);
    this.size = 1; this.spread = 1; this.ringSize = ringSize; this.ring = new T.Mesh(FLAT, marks.prey); this.ring.scale.setScalar(ringSize); this.ring.position.y = 0.03;
    this.root.add(this.ring);
    this.marks = marks;
  }

  /** Shared by all: where it is, how it warps in, and how a stunned machine shivers. */
  place(foe, time) {
    this.root.position.set(foe.x, 0, foe.z);
    this.body.rotation.y = foe.face;
    const warp = Math.min(1, foe.age / SPAWN.warp);
    const grow = warp >= 1 ? 1 : warp * warp * (3 - 2 * warp);
    this.body.scale.setScalar((0.01 + 0.99 * grow) * this.size);
    this.body.position.y = (1 - grow) * 2.2;
    this.ring.rotation.y = time * 0.9 + foe.seed * 6;
    this.ring.visible = warp >= 0.5;
    const dizzy = foe.stun > 0 ? 1 : 0;
    this.body.rotation.z = Math.sin(time * 26 + foe.seed * 20) * 0.13 * dizzy;
    this.animate(foe, time, dizzy); this.ring.material = this.marks.prey;
  }
}

export class ScarabModel extends FoeModel {
  constructor(m, marks, shell = m.carapace) {
    super(m, marks, 2.1);
    this.size = 1.22;
    const kit = new Kit(), { body } = this, belly = new Shell(0.4, 0.22, 0.52, 2.4);
    kit.add(m.graphite, belly.geometry(28, 18), { p: [0, 0.3, -0.04] });
    kit.add(m.magenta, ball(0.24, 18, 12), { p: [0, 0.42, -0.16], s: [0.72, 0.8, 1.5] }); // the reactor under the plates
    const head = new Shell(0.27, 0.19, 0.24, 2.6);
    kit.add(shell, head.geometry(26, 18), { p: [0, 0.34, 0.52] });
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
      k.add(shell, cover.geometry(28, 20), { p: [s * 0.2, -0.04, -0.46] });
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
    this.scare(this.held ? 1 : foe.scare ?? 0, time + foe.seed * 9);
    const open = 0.07 + 0.05 * Math.sin(time * 5 + foe.seed * 9) + dizzy * 0.75 + (this.held ? 0.3 : 0);
    this.covers.forEach((c, i) => { c.rotation.z = (i ? 1 : -1) * open; c.rotation.x = open * 0.35; });
  }
}

/** Keeps finished models for the next enemy of the same kind, so nothing is built during play. */
export class FoeCast {
  constructor(scene, mats) {
    this.scene = scene; this.mats = mats; this.marks = makeMarkers(); this.shown = new Map(); this.leaving = []; this.shapes = [];
    this.idle = Array.from({ length: 30 }, () => this.build()); // the most ever alive at once, plus those still being carried off
  }

  /** They all share the geometry of the first one built; only their joints are their own. */
  build() {
    const model = new ScarabModel(this.mats, this.marks), { shapes } = this; let n = 0;
    model.root.traverse((o) => { if (o.geometry) { o.geometry = shapes[n] ??= o.geometry; n += 1; } });
    model.root.visible = false; this.scene.add(model.root); return model;
  }

  /** `held` is the set of ids that closing now would catch: they wear mint brackets. */
  sync(foes, time, held = null) {
    const alive = new Set();
    for (const foe of foes) {
      if (foe.gone) continue;
      alive.add(foe.id);
      let model = this.shown.get(foe.id);
      if (!model) { model = this.idle.pop() ?? this.build(); model.root.visible = true; this.shown.set(foe.id, model); }
      const inside = Boolean(held?.has(foe.id)); model.held = inside; model.place(foe, time);
      const size = model.ringSize * model.spread * (inside ? 1.2 + 0.08 * Math.sin(time * 12) : 1);
      model.ring.scale.setScalar(size);
      if (inside) { model.ring.material = this.marks.locked; model.ring.visible = true; model.ring.rotation.y = 0; }
    }
    for (const [id, model] of this.shown) if (!alive.has(id)) { model.root.visible = false; this.idle.push(model); this.shown.delete(id); }
  }

  /** A caught machine turns to gold as it jumps, so what is won never looks like what is left. */
  gild(model, on) {
    model.gilded = on;
    const { carapace, gilt } = this.mats;
    model.shells ??= []; if (!model.shells.length) model.body.traverse((o) => { if (o.material === carapace) model.shells.push(o); });
    for (const mesh of model.shells) mesh.material = on ? gilt : carapace;
  }

  /** A captured machine jolts up where it stands, then is whirled into the middle of the circuit and shrinks to nothing. */
  capture(id, x, z) {
    const model = this.shown.get(id); if (!model) return;
    this.shown.delete(id); this.leaving.push({ model, x, z, t: 0, fromX: model.root.position.x, fromZ: model.root.position.z }); model.ring.visible = false;
  }

  updateLeaving(dt) {
    this.leaving = this.leaving.filter((l) => {
      l.t += dt / 0.6; const t = Math.max(0, Math.min(1, (l.t - 0.42) / 0.58)), e = t * t, { root, body, ring } = l.model;
      if (l.t < 0.42) { const up = l.t / 0.42; if (up > 0.45 && l.model.gilded !== true) this.gild(l.model, true); body.position.y = 0.55 * Math.sin(up * Math.PI * 0.5); body.rotation.z = 0.3 * Math.sin(up * 34) * (1 - up); body.scale.setScalar(l.model.size * (1 + 0.28 * Math.sin(up * Math.PI))); return true; }
      ring.visible = false;
      root.position.set(l.fromX + (l.x - l.fromX) * e, 0, l.fromZ + (l.z - l.fromZ) * e); body.position.y = 0.55 + Math.sin(t * Math.PI * 0.6) * 0.6; body.rotation.y += dt * (8 + 26 * t); body.scale.setScalar(l.model.size * Math.max(0.01, (1 + 0.25 * Math.sin(t * Math.PI)) * (1 - e)));
      if (t < 1) return true;
      root.visible = false; this.gild(l.model, false); this.idle.push(l.model); return false;
    });
  }

  clear() { for (const l of this.leaving) { l.model.root.visible = false; this.gild(l.model, false); this.idle.push(l.model); } this.leaving = []; this.sync([], 0); }
}

/** For the development viewer: the named models in a row, `bull:dazed` in a state of his. */
export function showcase(scene, mats, names) {
  const marks = makeMarkers(), list = names.split(','), built = list.map((entry, i) => {
    const [name, state = 'stalk', ropes = 3] = entry.split(':'), model = name === 'bull' ? new BullModel(mats) : new ScarabModel(mats, marks); model.root.visible = true; scene.add(model.root);
    return { model, foe: { x: (i - (list.length - 1) / 2) * 5, z: 0, vx: 0.5, vz: 0.5, face: 0.5, age: 3, stun: 0, state, clock: 1.5, seed: 0.3, aim: 0.5, ropes: Number(ropes) } };
  });
  let time = 0; return (dt) => { time += dt; built.forEach(({ model, foe }) => { model.place(foe, time); }); };
}

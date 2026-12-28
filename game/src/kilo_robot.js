// KILO, the star-forging robot: one model for the title, the game and the results, with its face, spool and poses.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, creased, dirOf, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { glowColor, PALETTE } from './material_shop.js';

const TAU = Math.PI * 2;
const HEAD = new Shell(0.86, 0.7, 0.78, 2.7, 2.45);
const CHEST = new Shell(0.5, 0.4, 0.42, 2.7, 2.6);
const VISOR = { yaw: 0, pitch: -0.07, w: 0.86, h: 0.6, n: 2.9 };

/** A crown fin: a curved solar flame, `len` tall and leaning by `bend`. */
function flame(len, width, bend) {
  const s = new T.Shape();
  s.moveTo(-width * 0.5, 0);
  s.bezierCurveTo(-width * 0.72, len * 0.34, -width * 0.3 + bend * 0.2, len * 0.62, bend, len);
  s.bezierCurveTo(width * 0.42 + bend * 0.34, len * 0.66, width * 0.78, len * 0.34, width * 0.5, 0);
  s.closePath();
  return s;
}

export class KiloRobot {
  constructor(mats) {
    this.root = new T.Group();
    this.glow = { coil: new T.MeshBasicMaterial(), reactor: new T.MeshBasicMaterial(), boots: new T.MeshBasicMaterial() };
    this.mats = mats;
    this.pulse = 0;
    this.body = joint(this.root);
    this.hips = joint(this.body, 0, 0.7, 0);
    this.torso = joint(this.hips, 0, 0.36, 0);
    this.head = joint(this.torso, 0, 0.36, 0.02);
    this.buildHead(mats);
    this.buildTorso(mats);
    this.arms = [1, -1].map((side) => this.buildArm(mats, side));
    this.legs = [1, -1].map((side) => this.buildLeg(mats, side));
    this.buildSpool(mats);
    this.mood = 'focus';
    this.blink = 2;
    this.time = 0;
    this.stride = 0;
    this.gesture = 0;
    this.recoil = 0;
    this.pose = { lean: 0, roll: 0, yaw: 0, headYaw: 0, headPitch: 0, speed: 0 };
    this.setPower(1);
    this.drawFace();
  }

  buildHead(m) {
    const kit = new Kit(), skull = joint(this.head, 0, 0.66, 0);
    this.skull = skull;
    kit.add(m.ceramic, HEAD.geometry(72, 52));
    // Visor: glass, then a graphite gasket, then a brass bezel that stands proud of both.
    kit.add(m.visor, HEAD.panel({ ...VISOR, rings: 16, segs: 96, lift: (t) => 0.012 + 0.035 * (1 - t * t) }));
    kit.add(m.graphite, HEAD.panel({ ...VISOR, from: 0.96, to: 1.08, rings: 6, segs: 96, lift: (t) => 0.004 + 0.05 * Math.sin(t * Math.PI) ** 0.6 }));
    kit.add(m.brass, HEAD.panel({ ...VISOR, from: 1.05, to: 1.19, rings: 10, segs: 96, lift: (t) => -0.006 + 0.066 * Math.sin(t * Math.PI) ** 0.55 }));
    // Shell seams, brow strap and rivets.
    for (const side of [1, -1]) {
      kit.add(m.rubber, HEAD.band([[side * 1.18, 1.1], [side * 1.24, 0.62], [side * 1.3, 0.1], [side * 1.25, -0.5], [side * 0.9, -0.95]], 0.011, 0.004));
      kit.add(m.rubber, HEAD.band([[side * 1.95, 0.75], [side * 2.3, 0.45], [side * 2.75, 0.34], [side * 3.14, 0.32]], 0.01, 0.004));
      for (const [y, p] of [[1.02, 0.7], [1.12, -0.42], [0.72, -0.86], [0.55, 0.86]]) kit.add(m.brass, turned([[0, 0.02], [0.026, 0.018], [0.032, 0], [0.032, -0.02]], 14, 0.004), { m: HEAD.seat(side * y, p) });
      // Ear modules: a turned brass drum around a cyan ring and a graphite cap.
      const ear = new T.Matrix4().makeTranslation(side * 0.8, -0.04, 0).multiply(new T.Matrix4().makeRotationZ(-side * Math.PI / 2));
      kit.add(m.graphite, turned([[0, 0.02], [0.3, 0.02], [0.3, -0.12]], 40), { m: ear });
      kit.add(m.brass, turned([[0.155, 0.04], [0.165, 0.13], [0.225, 0.13], [0.265, 0.09], [0.265, 0]], 48), { m: ear });
      kit.add(m.cyan, turned([[0.115, 0.05], [0.115, 0.105], [0.155, 0.105], [0.155, 0.05]], 40, 0.006), { m: ear });
      kit.add(m.graphite, turned([[0, 0.15], [0.07, 0.145], [0.105, 0.11], [0.112, 0.03]], 32), { m: ear });
      for (let i = 0; i < 6; i += 1) kit.add(m.darkBrass, ball(0.018, 10, 8), { p: [Math.cos((i / 6) * TAU) * 0.244, 0.11, Math.sin((i / 6) * TAU) * 0.244], m: ear });
    }
    // The strap that carries the crown, engraved with ticks.
    kit.add(m.brass, HEAD.band([[-1.5, 0.45], [-1.2, 1.05], [0, 1.42], [1.2, 1.05], [1.5, 0.45]].map(([y, p]) => [y, p]), 0.075, 0.034));
    kit.add(m.amberSoft, HEAD.panel({ yaw: 0, pitch: 0.83, w: 0.075, n: 2, lift: () => 0.05, rings: 3, segs: 24 }));
    kit.add(m.brass, HEAD.panel({ yaw: 0, pitch: 0.83, w: 0.115, n: 2, from: 0.62, to: 1, rings: 6, segs: 36, lift: (t) => 0.015 + 0.05 * Math.sin(t * Math.PI) ** 0.6 }));
    // Three asymmetric solar fins: brass flames with a light-filled channel.
    const fins = [[-0.33, 0.6, 0.32, -0.14, 0.34], [0.02, 0.86, 0.4, 0.12, 0.02], [0.37, 0.44, 0.28, 0.12, -0.46]];
    for (const [x, len, width, bend, tilt] of fins) {
      const seat = new T.Matrix4().makeTranslation(x, 0.6 - Math.abs(x) * 0.42, 0.0).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.14, 0, tilt)));
      kit.add(m.brass, plate(flame(len, width, bend), 0.15, 0.045), { m: seat });
      kit.add(m.amber, plate(flame(len * 0.56, width * 0.3, bend * 0.5), 0.19, 0.012), { p: [0, len * 0.13, 0], m: seat });
      kit.add(m.graphite, box(width * 1.1, 0.09, 0.2, 0.03), { m: seat });
    }
    // Back of the helmet: a service hatch with vents and a small engraved star.
    kit.add(m.ceramicWarm, HEAD.panel({ yaw: Math.PI, pitch: 0.05, w: 0.62, h: 0.42, n: 3.4, lift: (t) => 0.022 * (1 - t ** 10), rings: 12, segs: 72 }));
    kit.add(m.brass, HEAD.panel({ yaw: Math.PI, pitch: 0.05, w: 0.62, h: 0.42, n: 3.4, from: 0.98, to: 1.06, lift: (t) => 0.004 + 0.026 * Math.sin(t * Math.PI), rings: 5, segs: 72 }));
    for (let i = 0; i < 3; i += 1) kit.add(m.graphite, HEAD.panel({ yaw: Math.PI, pitch: -0.14 + i * 0.1, w: 0.34, h: 0.028, n: 4, lift: (t) => 0.026 + 0.004 * (1 - t), rings: 3, segs: 40 }));
    kit.add(m.amberSoft, HEAD.panel({ yaw: Math.PI, pitch: 0.26, w: 0.07, n: 1.1, lift: () => 0.03, rings: 3, segs: 32 }));
    kit.into(skull);
    // The face is drawn: two LED eyes and a mouth on a canvas that hugs the visor glass.
    this.canvas = document.createElement('canvas'); this.canvas.width = 512; this.canvas.height = 356;
    this.faceTexture = new T.CanvasTexture(this.canvas); this.faceTexture.colorSpace = T.SRGBColorSpace; this.faceTexture.anisotropy = 8;
    this.faceMaterial = new T.MeshBasicMaterial({ map: this.faceTexture, transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: new T.Color(1.55, 1.55, 1.55) });
    const face = new T.Mesh(HEAD.panel({ ...VISOR, rings: 12, segs: 72, to: 0.97, lift: (t) => 0.022 + 0.036 * (1 - t * t) }), this.faceMaterial);
    face.renderOrder = 3; skull.add(face);
    const neck = new Kit();
    neck.add(m.rubber, turned([[0.17, -0.12], [0.2, -0.08], [0.16, -0.05], [0.2, -0.02], [0.16, 0.01], [0.2, 0.04], [0.17, 0.08]], 30));
    neck.into(this.head);
  }

  buildTorso(m) {
    const kit = new Kit(), { torso } = this;
    kit.add(m.ceramic, CHEST.geometry(56, 40));
    kit.add(m.rubber, CHEST.band([[-1.57, 0.02], [-0.95, -0.52], [0, -0.7], [0.95, -0.52], [1.57, 0.02]], 0.018, 0.006));
    kit.add(m.brass, turned([[0.15, 0.36], [0.33, 0.34], [0.36, 0.29], [0.3, 0.27]], 40), { p: [0, 0.02, 0] }); // collar
    // Reactor: brass retaining rings, graphite well, star-shaped cyan heart.
    const at = { yaw: 0, pitch: 0.02 };
    kit.add(m.brass, CHEST.panel({ ...at, w: 0.5, from: 0.78, to: 1, lift: (t) => 0.004 + 0.06 * Math.sin(t * Math.PI) ** 0.5, rings: 8 }));
    kit.add(m.graphite, CHEST.panel({ ...at, w: 0.42, lift: (t) => 0.012 + 0.012 * t, rings: 6 }));
    kit.add(m.darkBrass, CHEST.panel({ ...at, w: 0.32, from: 0.86, to: 1, lift: (t) => 0.02 + 0.025 * Math.sin(t * Math.PI), rings: 5 }));
    kit.add(this.glow.reactor, CHEST.panel({ ...at, w: 0.26, lift: (t) => 0.036 + 0.03 * (1 - t * t), rings: 8 }));
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU + 0.52; kit.add(m.graphite, turned([[0, 0.02], [0.02, 0.018], [0.026, 0], [0.026, -0.02]], 12, 0.004), { m: CHEST.seat(Math.cos(a) * 0.52, 0.02 + Math.sin(a) * 0.5, 0.03) }); }
    for (const side of [1, -1]) {
      for (let i = 0; i < 3; i += 1) kit.add(m.graphite, CHEST.panel({ yaw: side * (0.98 + i * 0.13), pitch: -0.3, w: 0.045, h: 0.17, n: 4, lift: (t) => 0.012 * (1 - t), rings: 3, segs: 28 })); // vents
      kit.add(m.brass, CHEST.panel({ yaw: side * 0.95, pitch: 0.34, w: 0.13, h: 0.06, n: 5, lift: (t) => 0.016 * (1 - t ** 8), rings: 6, segs: 40 }));
      kit.add(m.graphite, ball(0.15), { p: [side * 0.5, 0.16, 0] });
    }
    kit.into(torso);
    const waist = new Kit();
    waist.add(m.rubber, turned([[0.24, -0.1], [0.29, -0.05], [0.24, -0.01], [0.29, 0.03], [0.24, 0.07], [0.27, 0.12]], 36));
    waist.add(m.ceramicWarm, turned([[0.2, -0.24], [0.34, -0.2], [0.38, -0.1], [0.33, -0.06], [0.2, -0.05]], 40));
    waist.add(m.brass, turned([[0.36, -0.13], [0.4, -0.12], [0.4, -0.05], [0.34, -0.04]], 40));
    waist.add(m.amber, box(0.13, 0.055, 0.04, 0.012), { p: [0, -0.085, 0.395] });
    waist.into(this.hips);
  }

  buildArm(m, side) {
    const shoulder = joint(this.torso, side * 0.52, 0.16, 0), kit = new Kit();
    const cap = new Shell(0.23, 0.2, 0.24, 2.4);
    kit.add(m.ceramic, cap.geometry(32, 22), { p: [side * 0.07, 0.03, 0] });
    kit.add(m.brass, hoop(0.205, 0.022, 40, 8), { p: [side * 0.09, -0.06, 0], r: [Math.PI / 2, side * 0.35, 0] });
    kit.add(m.rubber, pill(0.085, 0.2), { p: [side * 0.08, -0.2, 0] });
    kit.into(shoulder);
    const elbow = joint(shoulder, side * 0.09, -0.36, 0), low = new Kit();
    low.add(m.graphite, ball(0.115, 20, 14));
    low.add(m.brass, turned([[0, 0.13], [0.06, 0.13], [0.06, -0.13], [0, -0.13]], 20), { r: [0, 0, Math.PI / 2] });
    low.add(m.ceramic, turned([[0.09, -0.06], [0.125, -0.1], [0.185, -0.3], [0.19, -0.36], [0.15, -0.39]], 36, 0.02));
    low.add(m.brass, turned([[0.188, -0.33], [0.212, -0.34], [0.212, -0.4], [0.16, -0.42]], 36));
    low.add(m.cyanSoft, turned([[0.17, -0.235], [0.183, -0.24], [0.187, -0.262], [0.176, -0.266]], 36, 0.004));
    low.into(elbow);
    const hand = joint(elbow, 0, -0.44, 0), h = new Kit();
    h.add(m.graphite, new Shell(0.12, 0.1, 0.09, 2.6).geometry(20, 14), { p: [0, -0.05, 0] });
    h.add(m.brass, box(0.17, 0.05, 0.07, 0.02), { p: [0, -0.03, 0.065] });
    h.into(hand);
    const fingers = [-0.075, 0, 0.075].map((x) => {
      const f = joint(hand, x, -0.12, 0.01), fk = new Kit();
      fk.add(m.graphite, pill(0.034, 0.07, 10), { p: [0, -0.05, 0] }).into(f);
      const tip = joint(f, 0, -0.11, 0), tk = new Kit();
      tk.add(m.brass, ball(0.037, 12, 8)).add(m.rubber, pill(0.032, 0.05, 10), { p: [0, -0.05, 0] }).into(tip);
      f.userData.tip = tip;
      return f;
    });
    const thumb = joint(hand, -side * 0.11, -0.05, 0.04), tk = new Kit();
    tk.add(m.graphite, pill(0.036, 0.09, 10), { p: [0, -0.06, 0] }).into(thumb);
    thumb.rotation.z = -side * 0.7;
    return { side, shoulder, elbow, hand, fingers, thumb };
  }

  buildLeg(m, side) {
    const hip = joint(this.hips, side * 0.23, -0.16, 0), kit = new Kit();
    kit.add(m.rubber, turned([[0.09, 0.06], [0.125, 0.03], [0.1, 0], [0.125, -0.03], [0.1, -0.06], [0.125, -0.09], [0.1, -0.13], [0.12, -0.2]], 26));
    kit.into(hip);
    const foot = joint(hip, 0, -0.24, 0), f = new Kit();
    const boot = new Shell(0.225, 0.215, 0.35, 2.9, 2.7);
    f.add(m.ceramic, boot.geometry(40, 28), { p: [0, -0.06, 0.075] });
    f.add(m.brass, turned([[0.13, 0.1], [0.175, 0.13], [0.2, 0.1], [0.19, 0.03], [0.14, 0.02]], 36));
    const move = new T.Matrix4().makeTranslation(0, -0.06, 0.075);
    f.add(m.brass, boot.panel({ yaw: 0, pitch: -0.12, w: 0.62, h: 0.5, n: 3, lift: (t) => 0.02 * (1 - t ** 6), rings: 10 }), { m: move }); // toe cap
    f.add(m.graphite, boot.panel({ yaw: 0, pitch: 0.42, w: 0.16, h: 0.05, n: 4, lift: () => 0.03, rings: 3 }), { m: move });
    f.add(m.graphite, box(0.5, 0.11, 0.78, 0.05), { p: [0, -0.245, 0.08] });
    for (let i = 0; i < 4; i += 1) f.add(m.rubber, box(0.47, 0.05, 0.1, 0.015), { p: [0, -0.29, -0.2 + i * 0.19] });
    for (const s of [1, -1]) {
      f.add(m.darkBrass, box(0.03, 0.1, 0.42, 0.012), { p: [s * 0.226, -0.1, 0.05] });
      f.add(this.glow.boots, box(0.03, 0.042, 0.34, 0.01), { p: [s * 0.238, -0.1, 0.05] });
    }
    f.add(m.graphite, turned([[0.06, 0], [0.1, 0.02], [0.12, 0.1], [0.08, 0.1]], 24), { p: [0, -0.08, -0.26], r: [-Math.PI / 2, 0, 0] });
    f.add(this.glow.boots, turned([[0, 0.06], [0.07, 0.06], [0.07, 0.02]], 20), { p: [0, -0.08, -0.27], r: [-Math.PI / 2, 0, 0] });
    f.into(foot);
    return { side, hip, foot };
  }

  buildSpool(m) {
    const mount = joint(this.torso, 0, 0.1, -0.6), frame = new Kit();
    this.spool = mount;
    for (const s of [1, -1]) {
      frame.add(m.graphite, plate([[0.02, 0.09], [0.36, 0.06], [0.44, 0.0], [0.36, -0.06], [0.02, -0.09], [-0.09, -0.05], [-0.09, 0.05]], 0.06, 0.016), { p: [s * 0.36, 0, 0], r: [0, -Math.PI / 2, 0] });
      frame.add(m.brass, turned([[0, 0.05], [0.055, 0.05], [0.08, 0.02], [0.08, -0.03]], 24), { p: [s * 0.4, 0, 0], r: [0, 0, -s * Math.PI / 2] });
    }
    frame.add(m.graphite, box(0.78, 0.09, 0.1, 0.03), { p: [0, -0.02, 0.32] });
    // Guide rollers and the brass eye the thread leaves through.
    frame.add(m.brass, turned([[0, 0.2], [0.05, 0.2], [0.032, 0.14], [0.032, -0.14], [0.05, -0.2], [0, -0.2]], 20), { p: [0, -0.36, -0.2], r: [0, 0, Math.PI / 2] });
    frame.add(m.graphite, hose([[0.3, -0.05, -0.02], [0.3, -0.3, -0.16], [0.18, -0.37, -0.2]], 0.024), {}).add(m.graphite, hose([[-0.3, -0.05, -0.02], [-0.3, -0.3, -0.16], [-0.18, -0.37, -0.2]], 0.024), {});
    frame.add(m.brass, hoop(0.075, 0.022, 28, 10), { p: [0, -0.42, -0.3] }).add(this.glow.coil, ball(0.045, 14, 10), { p: [0, -0.42, -0.3] });
    frame.into(mount);
    const reel = joint(mount), kit = new Kit(), axis = { r: [0, 0, Math.PI / 2] };
    kit.add(m.graphite, turned([[0, 0.25], [0.2, 0.25], [0.2, -0.25], [0, -0.25]], 30), axis);
    for (let i = 0; i < 7; i += 1) kit.add(this.glow.coil, hoop(0.215, 0.024, 44, 10), { p: [-0.21 + i * 0.07, 0, 0], r: [0, Math.PI / 2, 0] });
    for (const s of [1, -1]) {
      kit.add(m.brass, hoop(0.345, 0.034, 56, 12), { p: [s * 0.28, 0, 0], r: [0, Math.PI / 2, 0] });
      kit.add(m.graphite, turned([[0, 0.03], [0.1, 0.03], [0.1, -0.03], [0, -0.03]], 24), { p: [s * 0.28, 0, 0], ...axis });
      for (let i = 0; i < 5; i += 1) kit.add(m.brass, box(0.04, 0.27, 0.07, 0.014), { m: new T.Matrix4().makeTranslation(s * 0.28, 0, 0).multiply(new T.Matrix4().makeRotationX((i / 5) * TAU)), p: [0, 0.2, 0] });
      for (let i = 0; i < 10; i += 1) kit.add(m.darkBrass, ball(0.02, 8, 6), { p: [s * 0.312, Math.cos((i / 10) * TAU) * 0.345, Math.sin((i / 10) * TAU) * 0.345] });
    }
    kit.into(reel);
    this.reel = reel;
    this.nozzle = joint(mount, 0, -0.42, -0.3);
  }

  /** Energy level, about 0.15 (spent) to 2 (high combo): spool, reactor and boots brighten together. */
  setPower(level) {
    this.power = level;
    const flick = 1 + Math.sin(this.time * 17) * 0.06 * level;
    this.glow.coil.color.set(PALETTE.cyan).lerp(new T.Color(0xffffff), Math.min(0.5, 0.12 * level + this.pulse * 0.4)).multiplyScalar(0.2 + 1.05 * level * flick + this.pulse * 1.2);
    this.glow.reactor.color.set(0x8ff2ff).multiplyScalar(0.3 + 1.0 * level * flick + this.pulse * 1.2);
    this.glow.boots.color.set(PALETTE.cyan).multiplyScalar(0.3 + 0.95 * level);
  }

  setMood(mood) { if (mood !== this.mood) { this.mood = mood; this.drawFace(); } }

  drawFace(shut = 0) {
    const g = this.canvas.getContext('2d'), W = 512, H = 356, { mood } = this;
    g.clearRect(0, 0, W, H);
    // Faint scan lines keep the visor reading as a display.
    g.fillStyle = 'rgba(40,150,210,.10)'; for (let y = 40; y < H - 40; y += 9) g.fillRect(50, y, W - 100, 2);
    g.lineCap = g.lineJoin = 'round';
    const tint = mood === 'tired' ? '#3a9fc4' : '#7cf0ff';
    const eye = (side, i) => {
      const x = W / 2 + side * 104, y = H * 0.47;
      g.save(); g.translate(x, y); g.shadowColor = '#28d8ff'; g.shadowBlur = 26; g.fillStyle = g.strokeStyle = tint;
      if (mood === 'happy') { g.lineWidth = 27; g.beginPath(); g.arc(0, 26, 47, Math.PI * 1.13, Math.PI * 1.87); g.stroke(); }
      else if (mood === 'hurt') { g.lineWidth = 24; g.beginPath(); g.moveTo(-side * -34, -34); g.lineTo(-side * 26, 0); g.lineTo(side * 34, 34); g.stroke(); }
      else {
        const [rw, rh, tilt] = { focus: [36, 54, 0.1], fierce: [40, 46, 0.24], glee: [46, 60, 0.12], wow: [47, 62, 0], tired: [42, 30, 0.3] }[mood];
        const open = Math.max(0.09, 1 - shut);
        g.rotate(side * tilt);
        g.beginPath(); g.ellipse(0, 0, rw, rh * open, 0, 0, TAU); g.fill();
        g.shadowBlur = 0;
        if (mood === 'focus' || mood === 'fierce' || mood === 'glee' || mood === 'tired') { g.globalCompositeOperation = 'destination-out'; g.beginPath(); const lid = { focus: -0.86, fierce: -0.42, glee: -0.62, tired: -0.35 }[mood]; g.rect(-rw - 30, -rh - 40, rw * 2 + 60, rh * (1 + lid) + 40); g.fill(); g.globalCompositeOperation = 'source-over'; }
        if (open > 0.5 && mood !== 'tired') { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-rw * 0.26, -rh * 0.22, rw * 0.32, rh * 0.26, 0, 0, TAU); g.fill(); }
      }
      g.restore(); return i;
    };
    eye(1); eye(-1);
    g.shadowColor = '#28d8ff'; g.shadowBlur = 16; g.strokeStyle = g.fillStyle = tint; g.lineWidth = 11;
    g.beginPath();
    const my = H * 0.74;
    if (mood === 'glee') { g.moveTo(W / 2 - 62, my - 14); g.quadraticCurveTo(W / 2, my + 2, W / 2 + 62, my - 14); g.quadraticCurveTo(W / 2 + 44, my + 58, W / 2, my + 58); g.quadraticCurveTo(W / 2 - 44, my + 58, W / 2 - 62, my - 14); g.closePath(); g.fill(); }
    else if (mood === 'happy') { g.moveTo(W / 2 - 34, my - 6); g.quadraticCurveTo(W / 2, my + 48, W / 2 + 34, my - 6); g.closePath(); g.fill(); }
    else if (mood === 'wow') { g.ellipse(W / 2, my + 6, 15, 19, 0, 0, TAU); g.stroke(); }
    else if (mood === 'hurt') { for (let i = 0; i <= 6; i += 1) g.lineTo(W / 2 - 36 + i * 12, my + (i % 2 ? 9 : -5)); g.stroke(); }
    else if (mood === 'tired') { g.moveTo(W / 2 - 24, my + 10); g.quadraticCurveTo(W / 2, my - 8, W / 2 + 24, my + 10); g.stroke(); }
    else { g.moveTo(W / 2 - 26, my); g.quadraticCurveTo(W / 2 + 6, my + 22, W / 2 + 30, my - 8); g.stroke(); }
    g.shadowBlur = 0;
    this.faceTexture.needsUpdate = true;
  }

  /** Blink, spin the reel, and let one-shot reactions fade. Call once a frame whatever the pose. */
  breathe(dt) {
    this.time += dt;
    this.gesture = Math.max(0, this.gesture - dt * 2.1);
    this.recoil = Math.max(0, this.recoil - dt * 2.4);
    this.pulse = Math.max(0, this.pulse - dt * 2.6);
    this.blink -= dt;
    const open = this.mood === 'focus' || this.mood === 'fierce' || this.mood === 'wow';
    if (open && this.blink < 0) { this.drawFace(1); if (this.blink < -0.09) { this.blink = 1.6 + Math.random() * 2.6; this.drawFace(0); } }
    this.setPower(this.power);
  }

  arm(i, forward, out, bend, curl = 0.5, twist = 0) {
    const a = this.arms[i];
    a.shoulder.rotation.set(-forward, twist, a.side * out);
    a.elbow.rotation.set(-bend, 0, 0);
    a.fingers.forEach((f, n) => { f.rotation.x = -curl * 0.9; f.userData.tip.rotation.x = -curl * 1.1; f.rotation.z = (n - 1) * (0.28 - curl * 0.26); });
    a.thumb.rotation.x = -curl * 0.8;
  }

  /** In play: `vx, vz` is the ground velocity, `spin` how fast it is turning, `power` the combo energy. */
  run(dt, { vx, vz, spin = 0, power = 1, hurt = false }) {
    this.breathe(dt);
    const speed = Math.min(1, Math.hypot(vx, vz) / 7.4), p = this.pose, ease = (k) => 1 - Math.exp(-dt * k);
    p.speed += (speed - p.speed) * ease(12);
    if (speed > 0.1) { let d = (Math.atan2(vx, vz) - p.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; p.yaw += d * ease(17); p.headYaw += (Math.max(-0.6, Math.min(0.6, d * 0.9)) - p.headYaw) * ease(20); }
    else p.headYaw += (0 - p.headYaw) * ease(6);
    p.roll += (Math.max(-0.3, Math.min(0.3, -spin * 0.035)) - p.roll) * ease(10);
    this.stride += dt * (4 + 15 * p.speed) * p.speed;
    const s = Math.sin(this.stride), c = Math.cos(this.stride), v = p.speed, idle = 1 - v, breath = Math.sin(this.time * 2.4);
    this.root.rotation.y = p.yaw;
    this.body.position.y = Math.abs(c) * 0.09 * v + this.gesture * 0.16 * Math.sin(this.gesture * Math.PI);
    this.body.rotation.set(0.15 * v - this.recoil * 0.55, 0, p.roll);
    this.torso.rotation.set(0.04 * breath * idle, s * 0.12 * v, 0);
    // Turned a little toward the player's side of the screen, so the face is seen even when running away.
    let toCamera = -p.yaw % TAU; if (toCamera > Math.PI) toCamera -= TAU; if (toCamera < -Math.PI) toCamera += TAU;
    const peek = Math.max(-1.05, Math.min(1.05, toCamera * 0.62));
    this.head.rotation.set(-0.15 * v - 0.2 - 0.1 * Math.abs(peek) + breath * 0.02 * idle + this.recoil * 0.4, p.headYaw * 0.6 + peek - s * 0.08 * v, -p.roll * 0.6);
    this.legs.forEach((l, i) => { const k = i ? -s : s, lift = i ? -c : c; l.hip.rotation.x = -k * 0.75 * v; l.foot.rotation.x = Math.max(0, lift) * 0.5 * v; l.hip.position.y = -0.16 + Math.max(0, lift) * 0.12 * v; });
    const g = Math.sin(this.gesture * Math.PI);
    this.arm(0, -s * 0.9 * v + 2.5 * g, 0.28 + 0.12 * v + 0.5 * g, 0.5 + 0.8 * v - 0.6 * g, 0.7 - 0.6 * g);
    this.arm(1, s * 0.9 * v - 0.5 * g, 0.28 + 0.12 * v + 0.7 * g, 0.5 + 0.8 * v, 0.7);
    this.reel.rotation.x -= dt * (1.5 + 16 * v);
    this.setMood(hurt ? 'hurt' : this.gesture > 0.15 ? 'happy' : power > 1.35 ? 'fierce' : 'focus');
    this.setPower(power);
  }

  /** Title: a leap out of the forge, one arm throwing the thread forward. */
  poseHero(dt) {
    this.breathe(dt);
    const w = Math.sin(this.time * 1.5), w2 = Math.sin(this.time * 1.5 + 0.8);
    this.body.position.y = 0.16 + w * 0.05;
    this.body.rotation.set(0.16, 0, -0.1 + w * 0.012);
    this.torso.rotation.set(-0.02, 0.2, 0.04);
    this.head.rotation.set(-0.1 + w2 * 0.025, -0.08 + w * 0.03, 0.09);
    this.legs[0].hip.rotation.set(0.62, 0, 0.1); this.legs[0].foot.rotation.set(0.5, 0, 0);
    this.legs[1].hip.rotation.set(-0.95, 0, -0.12); this.legs[1].foot.rotation.set(0.15, 0.12, 0);
    this.arm(0, -0.55, 0.85, 0.9, 0.85);
    this.arm(1, 0.55, 1.62 + w * 0.02, 0.5, 0.75);
    this.reel.rotation.x -= dt * 5;
    this.setMood('focus'); this.setPower(1.25 + w * 0.12);
  }

  /** Title: heels dug in, leaning back on a line pulled tight in both hands. */
  poseHaul(dt) {
    this.breathe(dt);
    const w = Math.sin(this.time * 2.1), tug = Math.max(0, Math.sin(this.time * 1.4)) ** 6;
    this.body.position.y = -0.06; this.body.rotation.set(-0.3 - tug * 0.1, 0, -0.06);
    this.torso.rotation.set(0.02, 0.16 + w * 0.02, 0); this.head.rotation.set(0.2 + tug * 0.08, 0.5, 0.1 + w * 0.02);
    this.legs[0].hip.rotation.set(0.5, 0, 0.16); this.legs[0].foot.rotation.set(-0.12, 0, 0);
    this.legs[1].hip.rotation.set(-0.62, 0, -0.16); this.legs[1].foot.rotation.set(0.86, 0, 0);
    this.arm(0, 1.05 + tug * 0.15, -0.42, 0.75 + tug * 0.3, 0.95); this.arm(1, 1.25 + tug * 0.1, -0.12, 0.2, 0.95);
    this.reel.rotation.x -= dt * 9;
    this.setMood('glee'); this.setPower(1.5 + w * 0.12);
  }

  /** Results, won: a small star held high. */
  poseVictory(dt) {
    this.breathe(dt);
    const hop = Math.abs(Math.sin(this.time * 2.6));
    this.body.position.y = hop * 0.12; this.body.rotation.set(-0.06, 0, Math.sin(this.time * 2.6) * 0.05);
    this.torso.rotation.set(-0.1, 0, 0); this.head.rotation.set(-0.16, 0, Math.sin(this.time * 2.6) * 0.07);
    this.legs.forEach((l, i) => { l.hip.rotation.set(-hop * 0.2 + (i ? 0.08 : -0.08), 0, l.side * 0.12); l.foot.rotation.set(hop * 0.2, 0, 0); });
    this.arm(0, 0.35, 1.25, 1.75, 0.95); this.arm(1, 0.5, 2.05, 0.25, 0.1);
    this.reel.rotation.x -= dt * 7;
    this.setMood('happy'); this.setPower(1.6);
  }

  /** Results, lost: shoulders down, spool sputtering, eyes at half mast. */
  poseDefeat(dt) {
    this.breathe(dt);
    const sigh = Math.sin(this.time * 1.3);
    this.body.position.y = -0.3 + sigh * 0.012; this.body.rotation.set(0.12, 0, 0.05);
    this.torso.rotation.set(0.26 + sigh * 0.02, 0, 0.05); this.head.rotation.set(0.2 + sigh * 0.03, -0.12, 0.14);
    this.legs[0].hip.rotation.set(-1.25, 0, 0.3); this.legs[0].foot.rotation.set(-0.2, 0, 0);
    this.legs[1].hip.rotation.set(-1.2, 0, -0.34); this.legs[1].foot.rotation.set(-0.2, 0, 0);
    this.arm(0, 0.32, 0.12, 0.5, 0.4); this.arm(1, 0.5, 0.1, 0.35, 0.3);
    this.spool.rotation.z = 0.24;
    this.setMood('tired'); this.setPower(Math.sin(this.time * 23) > 0.86 ? 0.8 : 0.16);
  }

  resetPose() { this.spool.rotation.z = 0; this.body.rotation.set(0, 0, 0); this.legs.forEach((l) => { l.hip.rotation.set(0, 0, 0); l.foot.rotation.set(0, 0, 0); }); this.gesture = this.recoil = this.pulse = 0; this.pose.yaw = Math.PI; }

  cheer() { this.gesture = 1; this.pulse = 1; }
  flinch() { this.recoil = 1; }
}

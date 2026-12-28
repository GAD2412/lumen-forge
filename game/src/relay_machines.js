// The three relays. They share a dais, a ring of cells and five armour petals; what rises out of them is never the same:
// SOLAR a mechanical sun, GRAVITY a crystal inside its orbits, TEMPEST an induction coil.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, cone, hoop, hose, joint, plate, turned } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { RELAY } from './forge_rules.js';
import { beamMaterial } from './star_reactor.js';

const TAU = Math.PI * 2;
/** Their colours: as light in the scene, and as ink on badges and in the HUD. */
export const RELAY_TINT = [new T.Color(1.5, 0.82, 0.18), new T.Color(0.74, 0.42, 1.75), new T.Color(0.12, 1.2, 1.45)];
export const RELAY_INK = ['#ffc24d', '#b69aff', '#4fe6f2'];

/** The relays' marks: a sun, a crystal in its orbit, a bolt. */
export function drawRelayIcon(g, index, s) {
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = s * 0.17; g.beginPath();
  if (index === 0) { g.arc(0, 0, s * 0.42, 0, TAU); g.fill(); for (let i = 0; i < 8; i += 1) { const a = (i / 8) * TAU, c = Math.cos(a), d = Math.sin(a), w = 0.17; g.beginPath(); g.moveTo((c * 0.56 - d * w) * s, (d * 0.56 + c * w) * s); g.lineTo(c * s * 1.06, d * s * 1.06); g.lineTo((c * 0.56 + d * w) * s, (d * 0.56 - c * w) * s); g.fill(); } }
  else if (index === 1) { g.moveTo(0, -s); g.lineTo(s * 0.46, 0); g.lineTo(0, s); g.lineTo(-s * 0.46, 0); g.closePath(); g.fill(); g.beginPath(); g.ellipse(0, 0, s * 1.08, s * 0.38, -0.35, 0.35, Math.PI - 0.35); g.stroke(); g.beginPath(); g.ellipse(0, 0, s * 1.08, s * 0.38, -0.35, Math.PI + 0.75, TAU - 0.75); g.stroke(); }
  else { g.moveTo(s * 0.28, -s * 1.05); g.lineTo(-s * 0.62, s * 0.16); g.lineTo(-s * 0.06, s * 0.16); g.lineTo(-s * 0.28, s * 1.05); g.lineTo(s * 0.62, -s * 0.2); g.lineTo(s * 0.06, -s * 0.2); g.closePath(); g.fill(); }
}

/** A badge face: dark with a coloured mark until the relay is live, then the other way round. `fill` runs round its rim. */
export function drawRelayBadge(canvas, index, { live, fill }) {
  const g = canvas.getContext('2d'), n = canvas.width, u = n / 192, ink = RELAY_INK[index], cells = RELAY.cells;
  g.clearRect(0, 0, n, n); g.save(); g.scale(u, u); g.translate(96, 96);
  g.fillStyle = live ? ink : 'rgba(9,14,32,.92)'; g.beginPath(); g.arc(0, 0, 66, 0, TAU); g.fill(); g.lineWidth = 15;
  if (live) { g.strokeStyle = 'rgba(9,14,32,.85)'; g.beginPath(); g.arc(0, 0, 78, 0, TAU); g.stroke(); g.lineWidth = 10; g.strokeStyle = '#fff8e6'; g.beginPath(); g.arc(0, 0, 78, -Math.PI / 2, -Math.PI / 2 + TAU * fill); g.stroke(); }
  else for (let i = 0; i < cells; i += 1) { const a = -Math.PI / 2 + (i / cells) * TAU; g.strokeStyle = i < fill * cells - 0.01 ? ink : 'rgba(160,185,235,.36)'; g.beginPath(); g.arc(0, 0, 78, a + 0.1, a + TAU / cells - 0.1); g.stroke(); }
  g.fillStyle = g.strokeStyle = live ? '#0d1024' : ink; drawRelayIcon(g, index, 40); g.restore();
}

/** Each machine: build(parts) puts it under `rise`, and returns move(time, on, act): `on` 0 folded to 1 running. */
const MACHINES = [
  function sun(m, rise, glow) {
    const face = joint(rise, 0, 0.78, 0); face.rotation.x = -0.8; // turned up toward the camera
    const core = new Kit(); core.add(glow, ball(0.34, 28, 18)).add(m.brass, hoop(0.42, 0.07, 48, 10)).add(m.darkBrass, turned([[0.2, -0.36], [0.34, -0.2], [0.2, -0.12]], 28), { r: [Math.PI / 2, 0, 0] }); core.into(face);
    const long = new T.Shape(); long.moveTo(-0.13, 0); long.lineTo(-0.05, 0.42); long.lineTo(0, 0.56); long.lineTo(0.05, 0.42); long.lineTo(0.13, 0); long.closePath();
    const wheels = [[8, 1, 0.05], [8, 0.68, -0.05]].map(([n, len, z], w) => {
      const wheel = joint(face, 0, 0, z), rays = Array.from({ length: n }, (_, i) => { const arm = joint(wheel); arm.rotation.z = ((i + w * 0.5) / n) * TAU; const slide = joint(arm, 0, 0.3, 0), k = new Kit(); k.add(w ? m.darkBrass : m.brass, plate(long, 0.07, 0.018), { s: [1.15, len, 1], p: [0, 0.06, 0] }).add(glow, box(0.045, 0.26 * len, 0.09, 0.012), { p: [0, 0.2 * len, 0.02] }); k.into(slide); return slide; });
      return { wheel, rays };
    });
    return (time, on, act) => { face.rotation.y = 0.16 * Math.sin(time * 0.7); wheels.forEach(({ wheel, rays }, w) => { wheel.rotation.z = time * (w ? -0.5 : 0.35) * on + act * act * (w ? -4 : 4); rays.forEach((r) => { r.position.y = 0.08 + on * 0.36 + act * 0.22; r.scale.setScalar(0.35 + 0.65 * on); }); }); };
  },
  function crystal(m, rise, glow, stone) {
    const heart = joint(rise, 0, 0.86, 0); heart.add(new T.Mesh(new T.OctahedronGeometry(0.44, 0).scale(0.92, 1.95, 0.92), stone));
    const inner = new Kit(); inner.add(glow, ball(0.15, 12, 8)); inner.into(heart);
    const orbits = [[0.86, 0.52, 0.4], [1.08, -0.45, -0.35]].map(([R, x, z], n) => {
      const g = joint(rise, 0, 0.86, 0); g.rotation.set(x, 0, z); const spin = joint(g), k = new Kit();
      k.add(m.brass, hoop(R, 0.038, 64, 8), { r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 2 + n; i += 1) { const a = (i / (2 + n)) * TAU; k.add(stone, new T.OctahedronGeometry(0.13, 0).scale(0.8, 1.5, 0.8), { p: [Math.cos(a) * R, 0, Math.sin(a) * R] }); }
      k.into(spin); return { g, spin, rate: n ? -1.1 : 1.5 };
    });
    return (time, on, act) => { heart.position.y = 0.86 + 0.09 * Math.sin(time * 1.9) * on; heart.rotation.y = time * 0.7 * on; heart.scale.setScalar(0.72 + 0.28 * on + act * 0.28); orbits.forEach(({ g, spin, rate }) => { g.scale.setScalar(0.45 + 0.55 * on - act * 0.25); spin.rotation.y = time * rate * on + act * act * 9 * Math.sign(rate); }); };
  },
  function coil(m, rise, glow) {
    const mast = new Kit(); mast.add(m.graphite, turned([[0.34, 0], [0.3, 0.12], [0.24, 0.2], [0.22, 0.95], [0.12, 1.02], [0.1, 1.2]], 32));
    for (let i = 0; i < 7; i += 1) mast.add(i % 2 ? m.copper : m.brass, hoop(0.285 - i * 0.008, 0.05, 32, 8), { p: [0, 0.24 + i * 0.105, 0], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i += 1) { const a = (i / 3) * TAU + 0.4; mast.add(m.graphite, hose([[Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.cos(a) * 0.6, 0.6, Math.sin(a) * 0.6], [Math.cos(a) * 0.42, 0.92, Math.sin(a) * 0.42]], 0.05, 14, 8)).add(glow, ball(0.085, 12, 8), { p: [Math.cos(a) * 0.42, 0.95, Math.sin(a) * 0.42] }); }
    mast.into(rise);
    const top = joint(rise, 0, 1.3, 0), k = new Kit(); k.add(m.steel, hoop(0.42, 0.17, 40, 14), { r: [Math.PI / 2, 0, 0] }).add(glow, hoop(0.42, 0.04, 40, 8), { r: [Math.PI / 2, 0, 0], p: [0, 0.165, 0] }).add(glow, ball(0.17, 18, 12), { p: [0, 0.16, 0] }).add(m.brass, turned([[0.3, 0.02], [0.2, 0.1], [0, 0.1]], 24)); k.into(top);
    // Three forks of lightning that never stand still.
    const bolts = Array.from({ length: 3 }, (_, i) => { const a = (i / 3) * TAU + 1.2, g = joint(top), pts = [[0.55, 0.05], [0.72, 0.16], [0.68, -0.08], [0.95, -0.1], [0.88, -0.34], [1.12, -0.46]].map(([r, y]) => [r, y, 0]); g.rotation.y = a; const b = new Kit(); for (let n = 0; n + 1 < pts.length; n += 1) { const [x0, y0] = pts[n], [x1, y1] = pts[n + 1]; b.add(glow, box(Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.034, 0.034, 0.008), { p: [(x0 + x1) / 2, (y0 + y1) / 2, 0], r: [0, 0, Math.atan2(y1 - y0, x1 - x0)] }); } b.into(g, { cast: false }); return g; });
    return (time, on, act) => { top.position.y = 0.78 + 0.52 * on + act * 0.12; top.rotation.y = time * 0.9 * on; top.scale.setScalar(0.8 + 0.2 * on + act * 0.2); bolts.forEach((b, i) => { b.visible = on > 0.7 && Math.sin(time * 23 + i * 2.1) + Math.sin(time * 37 + i * 4) > (act > 0.05 ? -0.8 : 0.35); b.rotation.x = Math.sin(time * 31 + i) * 0.7; b.scale.setScalar(1 + act * 0.7); }); };
  },
];

export class RelayMachine {
  constructor(scene, m, index) {
    this.index = index;
    const a = RELAY.angles[index], tint = RELAY_TINT[index];
    this.root = joint(scene, Math.cos(a) * RELAY.orbit, 0, Math.sin(a) * RELAY.orbit);
    this.lit = 0; this.kick = 0; this.act = 0; this.shown = ''; this.last = -1;
    this.glow = new T.MeshBasicMaterial(); this.cells = Array.from({ length: RELAY.cells }, () => new T.MeshBasicMaterial());
    const base = new Kit();
    base.add(m.graphite, turned([[1.34, 0], [1.32, 0.05], [1.02, 0.06], [0.98, 0.16], [0.86, 0.22], [0.8, 0.28], [0, 0.28]], 56));
    base.add(m.brass, turned([[1.3, 0.04], [1.36, 0.075], [1.27, 0.09]], 64)).add(m.brass, turned([[0.97, 0.14], [1.03, 0.18], [0.98, 0.22], [0.9, 0.2]], 56)).add(m.brass, turned([[0.6, 0.26], [0.62, 0.35], [0.5, 0.38], [0.44, 0.26]], 44));
    // Sockets for its three conduits: one to the star, two to its neighbours.
    for (const turn of [Math.PI, Math.PI / 2 + 0.5, -Math.PI / 2 - 0.5]) { const b = a + turn, p = [Math.cos(b) * 1.12, 0.1, Math.sin(b) * 1.12]; base.add(m.graphite, box(0.46, 0.2, 0.5, 0.05), { p, r: [0, -b, 0] }).add(this.glow, box(0.3, 0.05, 0.34, 0.02), { p: [p[0], 0.2, p[2]], r: [0, -b, 0] }); }
    base.into(this.root);
    this.cells.forEach((mat, i) => { const k = new Kit(); k.add(mat, hoop(0.75, 0.06, 30, 8, TAU / RELAY.cells - 0.26), { r: [Math.PI / 2, 0, 0.13 + (i / RELAY.cells) * TAU], p: [0, 0.29, 0] }); k.into(this.root); });
    // Five armour petals: shut they make a scorched bud, open they frame the machine.
    const bud = new Shell(0.6, 0.72, 0.6, 2.2, 2);
    this.petals = Array.from({ length: 5 }, (_, i) => {
      const turn = joint(this.root); turn.rotation.y = (i / 5) * TAU;
      const hinge = joint(turn, 0, 0.32, 0.46), k = new Kit(), at = { yaw: 0, pitch: 0.12, w: 0.6, h: 0.9, n: 2.3 }, shift = { p: [0, 0.52, -0.46] };
      k.add(m.steel, bud.panel({ ...at, lift: (t) => 0.05 * (1 - t ** 6), rings: 9, segs: 36 }), shift);
      k.add(m.darkBrass, bud.panel({ ...at, from: 0.95, to: 1.06, lift: (t) => 0.01 + 0.04 * Math.sin(t * Math.PI), rings: 4, segs: 36 }), shift);
      k.add(m.graphite, bud.panel({ ...at, to: 0.98, lift: () => -0.025, rings: 5, segs: 28 }), shift);
      k.add(this.glow, bud.panel({ yaw: 0, pitch: 0.2, w: 0.06, h: 0.5, n: 3, lift: () => 0.056, rings: 2, segs: 20 }), shift);
      k.into(hinge);
      return hinge;
    });
    this.stone = new T.MeshStandardMaterial({ color: 0x2a2150, emissive: 0x000000, roughness: 0.1, metalness: 0.15, flatShading: true });
    this.rise = joint(this.root, 0, 0.3, 0); this.move = MACHINES[index](m, this.rise, this.glow, this.stone);
    this.pillarGlow = beamMaterial(tint.r * 0.85, tint.g * 0.85, tint.b * 0.85);
    this.pillar = new T.Mesh(new T.CylinderGeometry(0.55, 0.85, 5, 32, 1, true), this.pillarGlow); this.pillar.position.y = 2.7; this.root.add(this.pillar);
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 192;
    this.badge = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(this.canvas), transparent: true, depthWrite: false, depthTest: false })); this.badge.material.map.colorSpace = T.SRGBColorSpace;
    this.badge.material.depthTest = true; this.badge.renderOrder = 2; this.root.add(this.badge); // it stands in front of the dais like a nameplate, so whoever flies past hides it
    // Where to draw: a dashed loop on the floor round every dormant relay.
    this.hint = new T.Mesh(new T.RingGeometry(1.95, 2.07, 72, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOn: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uTime; uniform float uOn; varying vec3 vP; void main(){ float a = atan(vP.z, vP.x) / 6.2831853; float dash = smoothstep(0.34, 0.4, abs(fract(a * 18.0 - uTime * 0.5) - 0.5)); gl_FragColor = vec4(vec3(0.72,0.84,1.0) * uOn * (1.0 - dash), 1.0); }' }));
    this.hint.position.y = 0.04; this.root.add(this.hint);
  }

  /** It has just answered a crossing. */
  fire() { this.act = 1; }

  /** `state`: live, cells, and `charge`, how far a live relay is toward its next answer. */
  update(dt, time, state) {
    const target = state.live ? 1 : 0, tint = RELAY_TINT[this.index], charge = state.live ? state.charge ?? 1 : 0;
    this.lit += Math.sign(target - this.lit) * Math.min(Math.abs(target - this.lit), dt * 1.15);
    this.kick = Math.max(0, this.kick - dt * 1.8); this.act = Math.max(0, this.act - dt * 1.5);
    const fill = state.live ? Math.ceil(charge * 24) / 24 : state.cells / RELAY.cells, code = `${state.live}${fill}`;
    if (code !== this.shown) { if (!state.live && this.last >= 0 && state.cells > this.last) this.kick = 1; if (this.shown.startsWith('false') && state.live) this.kick = 1; this.last = state.cells; this.shown = code; drawRelayBadge(this.canvas, this.index, { live: state.live, fill }); this.badge.material.map.needsUpdate = true; }
    const stage = (from, to) => { const t = Math.max(0, Math.min(1, (this.lit - from) / (to - from))); return t * t * (3 - 2 * t); };
    // Armour first, then the machine climbs out, then it starts to run, then the light.
    const armour = stage(0, 0.35), climb = stage(0.18, 0.62), run = stage(0.45, 0.9), light = stage(0.5, 1), ready = 0.45 + 0.55 * charge;
    this.petals.forEach((p, i) => { p.rotation.x = armour * 1.5 + (state.live ? 0 : 0.05 * Math.sin(time * 1.3 + i) * (i === 2 ? 3 : 0.4) + state.cells * 0.09); });
    this.rise.position.y = -0.55 + climb * 0.92 + Math.sin(climb * Math.PI) * 0.3; this.rise.scale.setScalar(0.5 + 0.72 * climb + this.kick * 0.08);
    this.move(time, run, this.act);
    const ember = (state.cells / RELAY.cells) * (0.85 + 0.15 * Math.sin(time * 4 + this.index)); // cold steel until light is fed in
    this.glow.color.setRGB(0.1, 0.14, 0.24).lerp(tint, Math.max(0.16 + ember * 0.7, light * ready)).multiplyScalar(1 + this.kick * 0.8 + this.act * 1.2);
    this.stone.emissive.copy(tint).multiplyScalar(0.05 + 0.2 * ember + 0.34 * light * ready + this.act * 0.4); this.stone.color.setRGB(0.24, 0.24, 0.4).lerp(new T.Color(0.8, 0.7, 1), light);
    this.cells.forEach((c, i) => { const full = state.live ? charge * RELAY.cells > i + 0.5 : i < state.cells; if (full) c.color.copy(tint).multiplyScalar(1.1); else c.color.copy(glowColor(0x32405f, 0.7)); });
    const beam = this.pillarGlow.uniforms.uPower; beam.value = light * 0.26 * ready + this.kick * (state.live ? 1.1 : 0.4) + this.act * 0.9; this.pillar.visible = beam.value > 0.01;
    this.badge.position.set(0, 0.42, 1.42); this.badge.scale.setScalar(1.05 + this.kick * 0.5 + this.act * 0.4);
    this.hint.material.uniforms.uTime.value = time; this.hint.material.uniforms.uOn.value = (1 - light) * (0.55 + 0.25 * Math.sin(time * 3 + this.index)); this.hint.visible = light < 1;
    return light;
  }
}

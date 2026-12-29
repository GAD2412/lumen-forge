// The arena: a dark deck engraved with the clockwork of the sky, always dimmer than what moves on it, inside a brass rim
// whose petals open and light as the golden gates rise. In the last ten seconds heat beats along the rim.
import * as T from '../vendor/three.min.js';
import { Kit, ball, box, cone, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { ARENA_RADIUS, GATE } from './forge_rules.js';
import { GoldenGate } from './golden_gate_model.js';

const TAU = Math.PI * 2;
const FLOOR = 9.4; // half the width the floor drawing covers

/** The deck, painted once per map: fired plates in rings, and the clockwork of the sky engraved in dull brass. `ink` holds a map's colours. */
function engrave(size, ink) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), u = size / (FLOOR * 2);
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = ink.stone(0.5, 0); g.fillRect(0, 0, size, size);
  g.translate(size / 2, size / 2); g.scale(u, u); g.lineCap = 'round';
  const ring = (r, w) => { g.strokeStyle = ink.brass; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  [[1.4, 2.6, 12], [2.6, 4.5, 18], [4.5, 6.6, 24], [6.6, 7.5, 36], [7.5, 9.3, 48]].forEach(([r0, r1, n], row) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + row * 0.13, b = a + TAU / n;
      g.fillStyle = ink.stone(rnd(), row); g.beginPath(); g.arc(0, 0, r1, a, b); g.arc(0, 0, r0, b, a, true); g.closePath(); g.fill();
      g.strokeStyle = ink.seam; g.lineWidth = 0.05; g.stroke();
    }
  });
  for (let i = 0; i < 700; i += 1) { g.strokeStyle = ink.wear(rnd()); g.lineWidth = 0.012 + rnd() * 0.02; const a = rnd() * TAU, r = 1.5 + rnd() * 7.4, l = 0.1 + rnd() * 0.6, d = rnd() * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * r + Math.cos(d) * l, Math.sin(a) * r + Math.sin(d) * l); g.stroke(); }
  g.strokeStyle = g.fillStyle = ink.brass;
  for (let i = 0; i < 24; i += 1) { const long = i % 2 === 0; g.save(); g.rotate((i / 24) * TAU); g.beginPath(); g.moveTo(1.8, -0.14); g.lineTo(long ? 3.5 : 2.6, 0); g.lineTo(1.8, 0.14); g.closePath(); g.lineWidth = 0.04; if (long) g.stroke(); else g.fill(); g.restore(); } // the star's rays
  for (let i = 0; i < 3; i += 1) { g.save(); g.rotate((i / 3) * Math.PI + 0.26); g.lineWidth = 0.035; g.beginPath(); g.ellipse(0, 0, 7.05, 4.5, 0, 0, TAU); g.stroke(); for (const s of [1, -1]) { g.beginPath(); g.arc(s * 7.05, 0, 0.13, 0, TAU); g.fill(); } g.restore(); } // three orbits
  for (let i = 0; i < 24; i += 1) { const p = (i / 24) * TAU; g.save(); g.rotate(p + 0.13); g.translate(8.02, 0); g.lineWidth = 0.03; g.beginPath(); g.arc(0, 0, 0.2, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 0.2, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, 0.2 * Math.abs(Math.cos(p)), 0.2, 0, Math.PI / 2, -Math.PI / 2, Math.cos(p) > 0); g.fill(); g.restore(); } // the moon's phases
  for (let i = 0; i < 120; i += 1) { g.save(); g.rotate((i / 120) * TAU); g.lineWidth = i % 5 ? 0.025 : 0.05; g.beginPath(); g.moveTo(7.36, 0); g.lineTo(i % 5 ? 7.46 : 7.6, 0); g.stroke(); g.restore(); }
  ring(1.72, 0.08); ring(4.5, 0.05); ring(7.32, 0.05); ring(7.64, 0.03); ring(8.42, 0.08);
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}

const FLOOR_LIGHT = `uniform float uTime; uniform float uGold; uniform float uHeat; uniform vec4 uWave; varying vec2 vP;
  void main(){
    float r = length(vP), a = atan(vP.y, vP.x);
    vec3 c = mix(vec3(0.055,0.045,0.27), vec3(0.03,0.12,0.42), smoothstep(3.0, 9.2, r)) * 0.62; // one clear blue, so everything that stands on it stands out
    float ray = 0.5 + 0.5 * sin(a * 9.0 + sin(r * 0.9 - uTime * 1.4) * 0.8), run = pow(0.5 + 0.5 * sin(r * 1.5 - uTime * 7.0), 4.0);
    c += vec3(0.95,0.16,0.05) * uHeat * 0.55 * run * smoothstep(5.6, 9.0, r); // the last ten seconds: heat beats along the rim, and the floor of play stays dark
    c += vec3(1.0,0.52,0.12) * uGold * (0.02 + 0.22 * run * ray * smoothstep(2.0, 8.5, r));
    float w = length(vP - uWave.xy) - uWave.z; c += vec3(1.0,0.62,0.2) * exp(-w * w * 1.8) * uWave.w * 0.5;
    gl_FragColor = vec4(c * smoothstep(9.3, 8.7, r), 1.0); }`;

const HEAT = new T.Color(1.5, 0.2, 0.1);

export class CelestialForge {
  constructor(scene, m) {
    this.root = joint(scene);
    this.buildFloor(m);
    this.buildRim(m);
    this.gates = [0, 1, 2].map((i) => new GoldenGate(this.root, m, i));
    this.buildWall(m);
  }

  buildFloor(m) {
    const color = engrave(2048, { stone: (v, row) => `hsl(${230 + v * 6} ${54 + v * 6}% ${[15, 11, 13.5, 8.5, 11.5][row] + v * 5}%)`, seam: '#060918', brass: '#a57f42', wear: (v) => `rgba(150,170,255,${0.05 + v * 0.1})` });
    color.colorSpace = T.SRGBColorSpace;
    const surface = engrave(1024, { stone: (v) => `rgb(0,${140 + v * 30},${90 + v * 20})`, seam: 'rgb(0,225,40)', brass: 'rgb(0,95,200)', wear: () => 'rgba(0,60,120,.35)' });
    const flat = new T.RingGeometry(1.5, 9.0, 128, 6).rotateX(-Math.PI / 2), uv = flat.attributes.uv, p = flat.attributes.position;
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / (FLOOR * 2) + 0.5, -p.getZ(i) / (FLOOR * 2) + 0.5);
    const floor = new T.Mesh(flat, new T.MeshStandardMaterial({ map: color, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: 0.5 }));
    floor.receiveShadow = true; this.root.add(floor);
    this.floorLight = { uTime: { value: 0 }, uGold: { value: 0 }, uHeat: { value: 0 }, uWave: { value: new T.Vector4() } };
    const light = new T.Mesh(flat, new T.ShaderMaterial({ uniforms: this.floorLight, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: FLOOR_LIGHT }));
    light.position.y = 0.004; this.root.add(light);
  }

  /** The stepped edge: brass kerb, lamps, vents, machine housings and a rail that stays low toward the camera. */
  buildRim(m) {
    const kit = new Kit(), R = ARENA_RADIUS;
    kit.add(m.brass, turned([[R + 0.22, -0.02], [R + 0.24, 0.13], [R + 0.42, 0.16], [R + 0.5, 0.08], [R + 0.52, -0.2]], 128));
    kit.add(m.graphite, turned([[R + 0.5, 0.02], [R + 1.0, -0.02], [R + 1.08, -0.12], [R + 1.08, -0.42], [R + 0.8, -0.6], [R + 0.4, -1.5], [2.2, -2.6], [0, -2.7]], 96));
    kit.add(m.darkBrass, turned([[R + 1.06, -0.16], [R + 1.16, -0.2], [R + 1.16, -0.34], [R + 1.06, -0.38]], 128)).add(m.brass, turned([[R - 0.2, -1.62], [R + 0.05, -1.7], [R - 0.3, -1.9]], 96));
    const lugs = new Kit(); this.gear = joint(this.root); // a toothed ring round the deck that turns once the forge wakes
    for (let i = 0; i < 60; i += 1) { const a = (i / 60) * TAU; lugs.add(i % 5 ? m.darkBrass : m.brass, box(0.3, 0.1, 0.3, 0.03), { p: [Math.cos(a) * (R + 0.98), 0.03, Math.sin(a) * (R + 0.98)], r: [0, -a, 0] }); }
    lugs.into(this.gear, { cast: false });
    for (let i = 0; i < 24; i += 1) {
      const a = ((i + 0.5) / 24) * TAU, x = Math.cos(a), z = Math.sin(a);
      if (i % 2 === 0) kit.add(m.amberSoft, box(0.09, 0.05, 0.42, 0.02), { p: [x * (R + 0.33), 0.165, z * (R + 0.33)], r: [0, -a, 0] });
    }
    // Six housings outside the ring: vents, dials and pipework.
    for (let i = 0; i < 6; i += 1) {
      const a = ((i + 0.5) / 6) * TAU - Math.PI / 2, at = new T.Matrix4().makeRotationY(-a).multiply(new T.Matrix4().makeTranslation(R + 1.75, 0, 0)), tall = Math.sin(a) < 0.3 ? 1 : 0.35;
      kit.add(m.graphite, box(1.3, 1.1 * tall + 0.4, 2.7, 0.16), { p: [0, 0.35 * tall - 0.5, 0], m: at }).add(m.darkBrass, box(1.36, 0.12, 2.76, 0.05), { p: [0, 0.35 * tall - 0.12, 0], m: at });
      for (let k = 0; k < 4; k += 1) kit.add(m.rubber, box(0.05, 0.36 * tall, 0.2, 0.02), { p: [-0.66, 0.35 * tall - 0.38, -0.5 + k * 0.33], m: at });
      kit.add(m.brass, turned([[0.5, 0], [0.5, 0.16], [0.38, 0.2], [0.36, 0.12], [0, 0.12]], 32), { p: [0.05, 0.72 * tall - 0.28, 0.62], m: at }).add(i % 2 ? m.cyanSoft : m.amberSoft, hoop(0.29, 0.03, 30, 8), { p: [0.05, 0.72 * tall - 0.13, 0.62], r: [Math.PI / 2, 0, 0], m: at });
      kit.add(m.brass, hose([[-0.2, 0.7 * tall - 0.35, -1.0], [-0.2, 1.05 * tall - 0.2, -0.8], [0.3, 1.05 * tall - 0.2, -0.3], [0.4, 0.6 * tall - 0.3, 0.1]], 0.075, 24, 10), { m: at });
      kit.add(m.brass, pill(0.17, 0.75, 14), { p: [0.3, 0.72 * tall - 0.12, -0.85], r: [Math.PI / 2, 0, 0], m: at });
    }
    // Two clamps that hold the far side of the platform and frame the view.
    for (const s of [1, -1]) {
      const at = new T.Matrix4().makeRotationY(s > 0 ? 0.42 : Math.PI - 0.42).multiply(new T.Matrix4().makeTranslation(R + 2.5, 0, 0));
      kit.add(m.graphite, hose([[1.6, -3.4, 0], [1.5, -0.6, 0], [0.9, 1.6, 0], [-0.4, 2.7, 0]], 0.42, 30, 14), { m: at });
      for (const [x, y, t] of [[1.52, -0.8, 0.05], [1.18, 0.95, 0.4], [0.3, 2.3, 0.95]]) kit.add(m.brass, hoop(0.46, 0.09, 32, 10), { p: [x, y, 0], r: [Math.PI / 2, t, 0], m: at });
      kit.add(m.brass, cone(0.3, 0.9, 18), { p: [-0.75, 2.72, 0], r: [0, 0, Math.PI / 2 + 0.15], m: at }).add(m.cyan, ball(0.13, 16, 10), { p: [-1.2, 2.64, 0], m: at });
    }
    kit.into(this.root, { cast: false });
  }

  /** The wall: petals that stand shut round the rim and lie open when the gate beside them stands. */
  buildWall(m) {
    const n = this.count = 30, width = (TAU * (ARENA_RADIUS + 0.56)) / n - 0.07, s = new T.Shape(); s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(width / 2 - 0.1, 0.62); s.lineTo(width / 2 - 0.45, 0.92); s.lineTo(-width / 2 + 0.45, 0.92); s.lineTo(-width / 2 + 0.1, 0.62); s.closePath();
    const inlay = new T.Shape(); inlay.moveTo(-width / 2 + 0.28, 0.16); inlay.lineTo(width / 2 - 0.28, 0.16); inlay.lineTo(width / 2 - 0.34, 0.5); inlay.lineTo(width / 2 - 0.58, 0.72); inlay.lineTo(-width / 2 + 0.58, 0.72); inlay.lineTo(-width / 2 + 0.34, 0.5); inlay.closePath();
    this.wallGlow = new T.MeshBasicMaterial({ color: 0xffffff });
    const parts = [[m.steel, plate(s, 0.09, 0.025)], [m.brass, plate(s, 0.05, 0.03).scale(1.03, 1.05, 1).translate(0, 0, -0.03)], [this.wallGlow, plate(inlay, 0.02, 0.006).translate(0, 0, 0.09)]];
    this.wall = parts.map(([mat, g]) => { const mesh = new T.InstancedMesh(g, mat, n); mesh.frustumCulled = false; this.root.add(mesh); return mesh; });
    this.wallOpen = new Array(n).fill(-1);
  }

  moveWall(lights, heat, ignited) {
    const at = new T.Object3D(), tint = new T.Color(), black = new T.Color(0.04, 0.07, 0.2); at.rotation.order = 'YXZ';
    for (let i = 0; i < this.count; i += 1) {
      const a = (i / this.count) * TAU, near = [0, 1, 2].reduce((b, k) => (Math.cos(a - GATE.angles[k]) > Math.cos(a - GATE.angles[b]) ? k : b), 0), away = Math.acos(Math.min(1, Math.cos(a - GATE.angles[near]))) / (TAU / 6);
      const t = Math.max(0, Math.min(1, lights[near] * 1.7 - away * 0.7)), open = t * t * (3 - 2 * t), code = open + Math.round(heat * 40) + (ignited ? 100 : 0);
      if (Math.abs(this.wallOpen[i] - code) < 0.002) continue;
      this.wallOpen[i] = code; const front = Math.max(0, Math.sin(a)); // toward the camera it stands lower, never in front of play
      at.position.set(Math.cos(a) * (ARENA_RADIUS + 0.56), 0.06, Math.sin(a) * (ARENA_RADIUS + 0.56)); at.rotation.set(0.12 - front * 0.75 - open * (1.12 - front * 0.4), -a - Math.PI / 2, 0); at.scale.setScalar(1); at.scale.y = 1 - front * 0.35; at.updateMatrix();
      tint.setRGB(0.3, 0.17, 0.06).lerp(black, 1 - open).lerp(HEAT, heat); if (ignited) tint.setRGB(1.3, 0.85, 0.35);
      for (const mesh of this.wall) { mesh.setMatrixAt(i, at.matrix); mesh.instanceMatrix.needsUpdate = true; }
      this.wall[2].setColorAt(i, tint); this.wall[2].instanceColor.needsUpdate = true;
    }
  }

  /** The flare of a gate that has just been a side of a loop. */
  surge(i) { this.gates[i].surge = 1; }

  /** Show the gates as they are now, without playing how they got there. */
  snap(states) { this.gates.forEach((g, i) => g.snap(states[i])); this.floorLight.uWave.value.w = 0; this.floorLight.uGold.value = this.floorLight.uHeat.value = 0; }

  /** A ring of light that runs over the deck from (x, z). */
  sweep(x, z) { this.floorLight.uWave.value.set(x, z, 0, 1); }

  /** `states`: live, cells and how far each gate has refilled. `heat`: 1 in the last ten seconds. */
  update(dt, time, states, { heat = 0, ignited = false } = {}) {
    const f = this.floorLight, k = 1 - Math.exp(-dt * 2), w = f.uWave.value;
    f.uTime.value = time; f.uGold.value += ((ignited ? 1 : 0) - f.uGold.value) * k; f.uHeat.value += ((ignited ? 0 : heat) - f.uHeat.value) * k;
    w.z += dt * 11; w.w = Math.max(0, w.w - dt * 0.75);
    const lights = this.gates.map((g, i) => g.update(dt, time, states[i]));
    this.gear.rotation.y = this.turned = (this.turned ?? 0) + dt * (ignited ? 0.5 : 0.07 * lights.reduce((a, b) => a + b, 0) + heat * 0.6); this.moveWall(lights, f.uHeat.value, ignited);
  }
}

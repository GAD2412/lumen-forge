// The arena: a sealed brass-and-graphite forge that opens as its relays come back. Floor armour folds away over the engraved
// machinery, conduits climb out of their channels, and the wall round the rim opens like a flower.
import * as T from '../vendor/three.min.js';
import { Kit, ball, box, cone, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { ARENA_RADIUS, RELAY } from './forge_rules.js';
import { RELAY_TINT, RelayMachine } from './relay_machines.js';
import { glowTexture } from './star_reactor.js';

const TAU = Math.PI * 2;
const FLOOR = 9.4; // half the width the floor drawing covers

/** The engraving, painted once per map: `ink` holds the colours that this map uses for stone, seams and brass. */
function engrave(size, ink) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), u = size / (FLOOR * 2);
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = ink.stone(0.5, 0); g.fillRect(0, 0, size, size);
  g.translate(size / 2, size / 2); g.scale(u, u); g.lineCap = 'round';
  const ring = (r, w, style = ink.brass) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  // Fired tiles: rings of wedge plates, each a slightly different tone, with dark seams.
  [[1.4, 2.3, 12], [2.3, 4.1, 18], [4.1, 6.0, 24], [6.0, 7.45, 36], [7.45, 9.3, 48]].forEach(([r0, r1, n], row) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + row * 0.13, b = a + TAU / n;
      g.fillStyle = ink.stone(rnd(), row); g.beginPath(); g.arc(0, 0, r1, a, b); g.arc(0, 0, r0, b, a, true); g.closePath(); g.fill();
      g.strokeStyle = ink.seam; g.lineWidth = 0.035; g.stroke();
    }
  });
  for (let i = 0; i < 900 && ink.wear; i += 1) { g.strokeStyle = ink.wear(rnd()); g.lineWidth = 0.012 + rnd() * 0.02; const a = rnd() * TAU, r = 1.5 + rnd() * 7.4, l = 0.1 + rnd() * 0.5, d = rnd() * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * r + Math.cos(d) * l, Math.sin(a) * r + Math.sin(d) * l); g.stroke(); }
  // Sun rays round the star, long and short by turns.
  g.strokeStyle = g.fillStyle = ink.brass;
  for (let i = 0; i < 24; i += 1) { const long = i % 2 === 0, tip = long ? 3.55 : 2.75; g.save(); g.rotate((i / 24) * TAU); g.beginPath(); g.moveTo(1.8, -0.14); g.lineTo(tip, 0); g.lineTo(1.8, 0.14); g.closePath(); g.lineWidth = 0.035; if (long) g.stroke(); else g.fill(); g.restore(); }
  ring(1.72, 0.07); ring(2.3, 0.025); ring(4.1, 0.05); ring(4.22, 0.018); ring(7.32, 0.045); ring(7.62, 0.02); ring(8.35, 0.05);
  for (let i = 0; i < 180; i += 1) { const a = (i / 180) * TAU, long = i % 15 === 0, mid = i % 5 === 0; g.lineWidth = long ? 0.05 : 0.02; g.beginPath(); g.moveTo(Math.cos(a) * 7.34, Math.sin(a) * 7.34); const r = long ? 7.62 : mid ? 7.54 : 7.44; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  // Tilted orbits, an armillary drawn flat.
  for (let i = 0; i < 3; i += 1) { g.save(); g.rotate((i / 3) * Math.PI + 0.26); g.lineWidth = 0.028; g.beginPath(); g.ellipse(0, 0, 7.2, 4.5, 0, 0, TAU); g.stroke(); for (const s of [1, -1]) { g.beginPath(); g.arc(s * 7.2, 0, 0.11, 0, TAU); g.fill(); } g.restore(); }
  // Moon phases round the edge.
  for (let i = 0; i < 24; i += 1) { const a = (i / 24) * TAU + 0.13, x = Math.cos(a) * 7.98, z = Math.sin(a) * 7.98, p = i / 24; g.save(); g.translate(x, z); g.rotate(a); g.lineWidth = 0.025; g.beginPath(); g.arc(0, 0, 0.17, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 0.17, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, 0.17 * Math.abs(Math.cos(p * TAU)), 0.17, 0, Math.PI / 2, -Math.PI / 2, Math.cos(p * TAU) > 0); g.fill(); g.restore(); }
  // One constellation in each open third of the floor.
  for (let k = 0; k < 3; k += 1) {
    g.save(); g.rotate(Math.PI / 2 + (k / 3) * TAU);
    const stars = [[4.7, -1.5, 0.1], [5.6, -0.8, 0.07], [5.0, 0.1, 0.13], [6.3, 0.5, 0.08], [5.6, 1.5, 0.1], [6.7, -1.7, 0.07]].map(([r, t, s]) => [r, t, s]);
    g.lineWidth = 0.022; g.beginPath(); stars.slice(0, 5).forEach(([x, y]) => g.lineTo(x, y)); g.moveTo(stars[1][0], stars[1][1]); g.lineTo(stars[5][0], stars[5][1]); g.stroke();
    for (const [x, y, s] of stars) { g.beginPath(); for (let i = 0; i < 8; i += 1) { const r = i % 2 ? s * 0.5 : s * 2; g.lineTo(x + Math.cos((i / 8) * TAU) * r, y + Math.sin((i / 8) * TAU) * r); } g.closePath(); g.fill(); }
    g.restore();
  }
  // The channel the arcs rise from, and a plate under each relay.
  ring(5.22, 0.03); ring(5.78, 0.03);
  for (const a of RELAY.angles) { g.save(); g.translate(Math.cos(a) * RELAY.orbit, Math.sin(a) * RELAY.orbit); g.fillStyle = ink.stone(0.1, 2); g.beginPath(); g.arc(0, 0, 1.75, 0, TAU); g.fill(); g.strokeStyle = g.fillStyle = ink.brass; g.lineWidth = 0.06; g.stroke(); g.lineWidth = 0.02; g.beginPath(); g.arc(0, 0, 1.35, 0, TAU); g.stroke(); for (let i = 0; i < 36; i += 1) { g.rotate(TAU / 36); g.beginPath(); g.moveTo(i % 3 ? 1.6 : 1.42, 0); g.lineTo(1.72, 0); g.stroke(); } g.restore(); }
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}

const FLOOR_LIGHT = `uniform sampler2D uMask; uniform float uTime; uniform vec3 uLit; uniform float uGold; uniform vec4 uWave; uniform float uCharge; uniform vec3 uTintA; uniform vec3 uTintB; uniform vec3 uTintC; varying vec2 vP;
  const vec2 A = vec2(0.0,-1.0); const vec2 B = vec2(0.8660254,0.5); const vec2 C = vec2(-0.8660254,0.5);
  // The deck stays dark so that whatever moves on it stands out: a live third shows in its lines and along its edge.
  // Gold over navy goes brown, so the SOLAR third is gold line on plum.
  float third(vec2 d, vec2 r){ return smoothstep(0.42, 0.58, dot(d, r)); }
  void main(){
    float r = length(vP); vec2 d = vP / max(r, 0.001);
    float line = texture2D(uMask, vP / ${(FLOOR * 2).toFixed(1)} * vec2(1.0,-1.0) + 0.5).r;
    vec3 near = vec3(third(d, A), third(d, B), third(d, C));
    vec3 on = near * uLit; float lit = on.x + on.y + on.z; vec3 tint = uTintA * on.x + uTintB * on.y + uTintC * on.z;
    float run = 0.62 + 0.38 * sin(r * 2.4 - uTime * 3.2);
    vec3 c = tint * line * run * 0.2 + (tint - uTintA * on.x * 0.8 + vec3(0.5,0.1,0.62) * on.x * 0.8) * (0.012 + 0.07 * smoothstep(6.2, 9.0, r));
    c += vec3(0.45,0.6,1.0) * line * (0.012 + 0.012 * uCharge) * (1.0 - lit);
    c += vec3(1.5,0.95,0.4) * line * uGold * run;
    vec3 pools = vec3(length(vP - A * 5.5), length(vP - B * 5.5), length(vP - C * 5.5));
    vec3 pool = exp(-pools * pools * 0.22) * uLit; c += (uTintA * pool.x + uTintB * pool.y + uTintC * pool.z) * 0.07;
    // Each third moves the way its relay acts: BLAST throws rays outward, PULL draws rings in, SLOW lets bolts creep across.
    vec2 qa = vP - A * 5.5, qb = vP - B * 5.5; float rays = atan(qa.y, qa.x) * 3.8197;
    float blast = smoothstep(0.32, 0.12, abs(fract(rays) - 0.5)) * smoothstep(0.55, 1.0, sin(pools.x * 1.7 - uTime * 3.4));
    float pull = smoothstep(0.82, 1.0, sin(pools.y * 3.3 + uTime * 2.6 + atan(qb.y, qb.x)));
    float bolt = smoothstep(0.1, 0.03, abs(fract(vP.x * 0.55 + abs(fract(vP.y * 0.8) - 0.5) * 0.7 - uTime * 0.09) - 0.5));
    float fade = smoothstep(9.0, 7.6, r) * smoothstep(1.6, 2.6, r);
    c += (uTintA * blast * on.x * 0.07 + uTintB * pull * on.y * 0.1 + uTintC * bolt * on.z * 0.085) * fade;
    float w = length(vP - uWave.xy) - uWave.z;
    c += (vec3(1.0,0.72,0.3) * (line * 1.4 + 0.14)) * exp(-w * w * 1.6) * uWave.w;
    gl_FragColor = vec4(c * smoothstep(9.3, 8.7, r), 1.0); }`;

// A live conduit is a river of gold running from its relay to the star; `uSurge` is the flare when it closes a circuit.
const WIRE_LIGHT = `uniform float uTime; uniform float uLit; uniform float uCells; uniform float uSurge; uniform float uFull; uniform vec3 uHead; uniform vec3 uTail; varying vec2 vUv;
  void main(){
    float across = abs(vUv.x - 0.5) * 2.0, along = vUv.y;
    float zig = 0.5 + 0.22 * sin(along * 46.0 - uTime * 21.0) * sin(along * 17.0 + uTime * 9.0);
    float arc = smoothstep(0.3, 0.0, abs(vUv.x - zig));
    float core = smoothstep(1.0, 0.0, across);
    float pulse = pow(0.5 + 0.5 * sin(along * 15.0 - uTime * 8.0), 5.0);
    float bead = smoothstep(0.34, 0.0, abs(fract(along * 5.0 + uTime * 1.7) - 0.5)) * smoothstep(0.75, 0.2, across);
    vec3 live = vec3(0.95,0.42,0.03) * core * (0.85 + pulse * 0.35) + vec3(0.5,0.3,0.08) * arc + vec3(0.9,0.66,0.28) * bead;
    live = mix(live, uHead * (core * 0.6 + bead * 0.5 + arc * 0.3), smoothstep(0.3, 0.0, along) * 0.8); live = mix(live, uTail * (core * 0.6 + bead * 0.5 + arc * 0.3), smoothstep(0.7, 1.0, along) * 0.8);
    live *= 0.38 + uSurge * 0.6; // gold at rest, bright only while it closes a loop, never brighter than KILO's own line
    // Just used: it goes dark, and gold runs back in from both ends until it can lend a side again.
    float back = smoothstep(0.0, 0.03, abs(along - 0.5) * 2.0 - (1.0 - uFull)), spark = smoothstep(0.05, 0.0, abs(abs(along - 0.5) * 2.0 - (1.0 - uFull))) * step(uFull, 0.995);
    live = mix(live * max(back, smoothstep(0.45, 0.7, uSurge)), vec3(1.5,1.1,0.5) * core, spark);
    float fill = step(1.0 - along, uCells) * 0.8;
    vec3 dead = mix(vec3(0.3,0.42,0.7) * 0.12, vec3(1.0,0.55,0.12) * 0.55, fill) * core;
    gl_FragColor = vec4(mix(dead, live, uLit), 1.0); }`;

const STAR_GOLD = new T.Color(1.5, 0.8, 0.25);
const wireUniforms = (head, tail) => ({ uTime: { value: 0 }, uLit: { value: 0 }, uCells: { value: 0 }, uSurge: { value: 0 }, uFull: { value: 1 }, uHead: { value: head }, uTail: { value: tail } });
const wireLight = (uniforms) => new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: WIRE_LIGHT, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });

/** A flat piece of ring on the floor from angle `a` on, with uv running across (x) and along (y). */
function sector(r0, r1, a, span, n) {
  const pos = [], uv = [], nor = [], idx = [];
  for (let i = 0; i <= n; i += 1) { const b = a + (span * i) / n; for (const [r, u] of [[r0, 0], [r1, 1]]) { pos.push(Math.cos(b) * r, 0, Math.sin(b) * r); uv.push(u, i / n); nor.push(0, 1, 0); } if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export class CelestialForge {
  constructor(scene, m) {
    this.root = joint(scene);
    this.buildFloor(m);
    this.buildRim(m);
    this.relays = [0, 1, 2].map((i) => new RelayMachine(this.root, m, i));
    this.wires = [0, 1, 2].map((i) => this.buildWire(m, i)); this.arcs = [0, 1, 2].map((i) => this.buildArc(m, i));
    this.armour = [0, 1, 2].map((i) => this.buildArmour(m, i)); this.buildWall(m);
    this.wave = 0;
  }

  buildFloor(m) {
    const color = engrave(2048, { stone: (v, row) => `hsl(${224 + v * 7} ${56 + v * 7}% ${[13, 11, 12.5, 10.5, 9][row] + v * 3}%)`, seam: '#070b18', brass: '#4a4552', wear: (v) => `rgba(190,215,255,${0.03 + v * 0.06})` });
    color.colorSpace = T.SRGBColorSpace;
    const surface = engrave(1024, { stone: (v) => `rgb(0,${135 + v * 50},${95 + v * 30})`, seam: 'rgb(0,225,40)', brass: 'rgb(0,130,140)' });
    const mask = engrave(2048, { stone: () => '#000', seam: '#000', brass: '#fff' });
    const flat = new T.RingGeometry(1.5, 9.0, 128, 6).rotateX(-Math.PI / 2), uv = flat.attributes.uv, p = flat.attributes.position;
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / (FLOOR * 2) + 0.5, -p.getZ(i) / (FLOOR * 2) + 0.5);
    const floor = new T.Mesh(flat, new T.MeshStandardMaterial({ map: color, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: 0.55 }));
    floor.receiveShadow = true; floor.position.y = -0.045; this.root.add(floor); // the armour lies flush over it
    this.floorLight = { uMask: { value: mask }, uTime: { value: 0 }, uLit: { value: new T.Vector3() }, uGold: { value: 0 }, uWave: { value: new T.Vector4() }, uCharge: { value: 0 }, uTintA: { value: RELAY_TINT[0] }, uTintB: { value: RELAY_TINT[1] }, uTintC: { value: new T.Color(0.06, 0.62, 1.05) } }; // bluer than the machine itself: cyan on the floor means KILO's line
    const light = new T.Mesh(flat, new T.ShaderMaterial({ uniforms: this.floorLight, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: FLOOR_LIGHT }));
    light.position.y = -0.041; this.root.add(light);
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

  buildWire(m, i) {
    const a = RELAY.angles[i], from = 1.6, to = RELAY.orbit - 1.0, mid = (from + to) / 2, len = to - from;
    const g = joint(this.root); g.rotation.y = -a; const kit = new Kit();
    for (const s of [1, -1]) { kit.add(m.brass, box(len, 0.07, 0.07, 0.02), { p: [mid, 0.02, s * 0.25] }); for (let k = 0; k < 6; k += 1) kit.add(m.darkBrass, box(0.12, 0.09, 0.13, 0.025), { p: [from + 0.2 + (k / 5) * (len - 0.4), 0.025, s * 0.25] }); }
    kit.add(m.rubber, box(len, 0.03, 0.44, 0.01), { p: [mid, 0.0, 0] });
    kit.into(g, { cast: false });
    const uniforms = wireUniforms(RELAY_TINT[i], STAR_GOLD);
    const strip = new T.Mesh(new T.PlaneGeometry(0.46, len).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), wireLight(uniforms));
    strip.position.set(mid, 0.05, 0); g.add(strip);
    const haze = new T.Mesh(new T.PlaneGeometry(len + 0.6, 1.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTexture(), color: new T.Color(0.55, 0.28, 0.05), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); haze.position.set(mid, 0.03, 0); g.add(haze);
    return { g, uniforms, haze };
  }

  /** The conduit from relay i to the next one round: six sections that climb out of the floor, from both ends inward. */
  buildArc(m, i) {
    const R = RELAY.orbit, gap = 0.235, from = RELAY.angles[i] + gap, span = TAU / 3 - gap * 2, n = 6, step = span / n;
    const parts = Array.from({ length: n }, (_, k) => {
      const g = joint(this.root), kit = new Kit(), a = from + k * step, lay = { r: [Math.PI / 2, 0, a + 0.012] };
      for (const r of [R - 0.27, R + 0.27]) kit.add(m.brass, hoop(r, 0.055, 14, 8, step - 0.024), lay);
      for (const c of [0.18, 0.82]) { const b = a + step * c; for (const r of [R - 0.27, R + 0.27]) kit.add(m.darkBrass, box(0.16, 0.13, 0.2, 0.03), { p: [Math.cos(b) * r, 0.01, Math.sin(b) * r], r: [0, -b, 0] }); }
      kit.add(m.rubber, sector(R - 0.25, R + 0.25, a + 0.01, step - 0.02, 8), { p: [0, 0.012, 0] });
      kit.into(g, { cast: false }); g.visible = false;
      return { g, wait: Math.min(k, n - 1 - k) / (n / 2) };
    });
    const uniforms = wireUniforms(RELAY_TINT[i], RELAY_TINT[(i + 1) % 3]);
    const strip = new T.Mesh(sector(R - 0.24, R + 0.24, from, span, 64), wireLight(uniforms)); strip.position.y = 0.055; strip.visible = false; this.root.add(strip);
    return { parts, uniforms, strip, up: 0 };
  }

  /** Five plates that seal a third of the floor. They unlatch, then fold down under the engraving. */
  buildArmour(m, i) {
    const cuts = [[1.7, 4.55, 2], [4.62, 8.86, 3]];
    return cuts.flatMap(([r0, r1, n]) => Array.from({ length: n }, (_, k) => {
      const wide = TAU / 3 / n, a = RELAY.angles[i] - TAU / 6 + (k + 0.5) * wide, half = wide / 2, turn = joint(this.root); turn.rotation.y = -a;
      const hinge = joint(turn, r1, 0, 0), kit = new Kit(), seam = 0.035, wedge = (a0, b0, w) => { const pts = []; for (let q = 0; q <= 8; q += 1) { const t = -w + (q / 4) * w; pts.push([Math.cos(t) * b0, Math.sin(t) * b0]); } for (let q = 8; q >= 0; q -= 1) { const t = -w + (q / 4) * w; pts.push([Math.cos(t) * a0, Math.sin(t) * a0]); } return pts; };
      const flat = (y) => ({ r: [-Math.PI / 2, 0, 0], p: [-r1, y, 0] });
      kit.add(m.armour, plate(wedge(r0, r1, half - seam / r1), 0.05, 0.016), flat(-0.03));
      kit.add(m.armourDark, plate(wedge(r0 + 0.3, r1 - 0.3, half - 0.32 / r1), 0.02, 0.006), flat(0.002)); // a recessed panel
      for (const s of [1, -1]) for (const r of [r0 + 0.16, r1 - 0.16]) kit.add(m.brass, turned([[0.055, 0], [0.05, 0.02], [0, 0.026]], 12), { p: [Math.cos(s * (half - 0.16 / r)) * r - r1, -0.002, Math.sin(s * (half - 0.16 / r)) * r] });
      for (const s of [-1, 0, 1]) { const r = (r0 + r1) / 2 + s * 0.42; kit.add(m.darkBrass, box(0.07, 0.03, r * wide * 0.4, 0.01), { p: [r - r1, 0.002, 0] }); }
      kit.into(hinge, { cast: false });
      return { hinge, wait: (k + (r0 > 2 ? 0 : 1)) / 4, long: r1 - r0 };
    }));
  }

  /** The wall: petals that stand shut round the rim and lie open when the relay beside them is back. */
  buildWall(m) {
    const n = this.count = 30, width = (TAU * (ARENA_RADIUS + 0.56)) / n - 0.07, s = new T.Shape(); s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(width / 2 - 0.1, 0.62); s.lineTo(width / 2 - 0.45, 0.92); s.lineTo(-width / 2 + 0.45, 0.92); s.lineTo(-width / 2 + 0.1, 0.62); s.closePath();
    const inlay = new T.Shape(); inlay.moveTo(-width / 2 + 0.28, 0.16); inlay.lineTo(width / 2 - 0.28, 0.16); inlay.lineTo(width / 2 - 0.34, 0.5); inlay.lineTo(width / 2 - 0.58, 0.72); inlay.lineTo(-width / 2 + 0.58, 0.72); inlay.lineTo(-width / 2 + 0.34, 0.5); inlay.closePath();
    this.wallGlow = new T.MeshBasicMaterial({ color: 0xffffff });
    const parts = [[m.steel, plate(s, 0.09, 0.025)], [m.brass, plate(s, 0.05, 0.03).scale(1.03, 1.05, 1).translate(0, 0, -0.03)], [this.wallGlow, plate(inlay, 0.02, 0.006).translate(0, 0, 0.09)]];
    this.wall = parts.map(([mat, g]) => { const mesh = new T.InstancedMesh(g, mat, n); mesh.frustumCulled = false; this.root.add(mesh); return mesh; });
    this.wallOpen = new Array(n).fill(-1);
  }

  moveWall(lights, ignited) {
    const at = new T.Object3D(), tint = new T.Color(), black = new T.Color(0.05, 0.07, 0.12); at.rotation.order = 'YXZ';
    for (let i = 0; i < this.count; i += 1) {
      const a = (i / this.count) * TAU, near = [0, 1, 2].reduce((b, k) => (Math.cos(a - RELAY.angles[k]) > Math.cos(a - RELAY.angles[b]) ? k : b), 0), away = Math.acos(Math.min(1, Math.cos(a - RELAY.angles[near]))) / (TAU / 6);
      const t = Math.max(0, Math.min(1, lights[near] * 1.7 - away * 0.7)), open = t * t * (3 - 2 * t), code = open + (ignited ? 2 : 0) + 10 * near;
      if (Math.abs(this.wallOpen[i] - code) < 0.002) continue;
      this.wallOpen[i] = code; const front = Math.max(0, Math.sin(a)); // toward the camera it stands lower, never in front of play
      at.position.set(Math.cos(a) * (ARENA_RADIUS + 0.56), 0.06, Math.sin(a) * (ARENA_RADIUS + 0.56)); at.rotation.set(0.12 - front * 0.75 - open * (1.12 - front * 0.4), -a - Math.PI / 2, 0); at.scale.setScalar(1); at.scale.y = 1 - front * 0.35; at.updateMatrix();
      tint.copy(RELAY_TINT[near]).multiplyScalar(0.48); if (ignited) tint.setRGB(1.2, 0.78, 0.3); tint.lerp(black, 1 - open);
      for (const mesh of this.wall) { mesh.setMatrixAt(i, at.matrix); mesh.instanceMatrix.needsUpdate = true; }
      this.wall[2].setColorAt(i, tint); this.wall[2].instanceColor.needsUpdate = true;
    }
  }

  /** The flare of a conduit (0-2 a spoke, 3-5 an arc) that has just been a side of a circuit. */
  surge(i) { (i < 3 ? this.wires[i] : this.arcs[i - 3]).uniforms.uSurge.value = 1; }

  /** Show the relays as they are now, without playing how they got there. */
  snap(relays) { this.relays.forEach((r, i) => { r.lit = relays[i].live ? 1 : 0; r.kick = r.act = 0; r.shown = ''; r.last = -1; }); this.arcs.forEach((c, i) => { c.up = relays[i].live && relays[(i + 1) % 3].live ? 1 : 0; c.uniforms.uLit.value = c.up; }); this.floorLight.uWave.value.w = 0; this.floorLight.uGold.value = 0; }

  /** A ring of light that runs over the engraving from (x, z). */
  sweep(x, z) { this.floorLight.uWave.value.set(x, z, 0, 1); }

  /** `shorted`: which arcs a strike has knocked out. `full`: how far each conduit has refilled since it last lent a side. */
  update(dt, time, relays, ignited, shorted = [], full = []) {
    const f = this.floorLight, k = 1 - Math.exp(-dt * 2), w = f.uWave.value, ease = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
    f.uTime.value = time;
    f.uGold.value += ((ignited ? 0.75 : 0) - f.uGold.value) * k;
    w.z += dt * 11; w.w = Math.max(0, w.w - dt * 0.75);
    f.uCharge.value = 0.5 + 0.5 * Math.sin(time * 1.4);
    const lights = this.relays.map((r, i) => {
      const light = r.update(dt, time, relays[i]), { g, uniforms: u, haze } = this.wires[i], up = ease(r.lit * 1.6 - 0.2);
      f.uLit.value.setComponent(i, light);
      g.position.y = -0.13 + 0.13 * up + 0.12 * Math.sin(up * Math.PI);
      u.uTime.value = time; u.uLit.value = light; u.uFull.value = full[i] ?? 1; u.uCells.value = relays[i].cells / RELAY.cells; u.uSurge.value = Math.max(0, u.uSurge.value - dt * 1.3); haze.material.opacity = light * (full[i] ?? 1) * (0.4 + 0.1 * Math.sin(time * 9 + i));
      this.armour[i].forEach(({ hinge, wait, long }) => { const t = Math.max(0, Math.min(1, r.lit * 1.9 - wait * 0.7)), down = ease((t - 0.25) / 0.75); hinge.visible = t < 1; hinge.position.y = 0.09 * Math.sin(Math.min(1, t * 2.4) * Math.PI) - 0.22 * down; hinge.rotation.z = down * (0.7 / long); });
      return r.lit;
    });
    this.arcs.forEach((c, i) => {
      const live = relays[i].live && relays[(i + 1) % 3].live, u = c.uniforms, dark = shorted[i];
      c.up = Math.max(0, Math.min(1, c.up + (live ? dt * 0.85 : -dt * 4)));
      c.parts.forEach(({ g, wait }) => { const t = Math.max(0, Math.min(1, c.up * 2 - wait)), e = ease(t); g.visible = t > 0; g.position.y = -0.34 + 0.34 * e + 0.16 * Math.sin(e * Math.PI); });
      const lit = live && c.up > 0.75 ? (dark ? (Math.sin(time * 47 + i) > 0.86 ? 0.5 : 0.04) : 1) : 0;
      c.strip.visible = c.up > 0.7; u.uTime.value = time; u.uFull.value = full[i + 3] ?? 1; u.uLit.value += (lit - u.uLit.value) * (1 - Math.exp(-dt * 12)); u.uSurge.value = Math.max(0, u.uSurge.value - dt * 1.3);
    });
    this.gear.rotation.y = this.turned = (this.turned ?? 0) + dt * (ignited ? 0.5 : 0.09 * lights.reduce((a, b) => a + b, 0)); this.moveWall(lights, ignited);
  }
}

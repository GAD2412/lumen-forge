// The arena: an engraved brass-and-graphite observatory floor, three relays to restore, and the live wires between them.
import * as T from '../vendor/three.min.js';
import { Kit, Shell, ball, box, cone, hoop, hose, joint, pill, plate, turned } from './part_kit.js';
import { glowColor } from './material_shop.js';
import { ARENA_RADIUS, RELAY } from './forge_rules.js';
import { beamMaterial, glowTexture } from './star_reactor.js';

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
  // A dais under each relay.
  for (const a of RELAY.angles) { g.save(); g.translate(Math.cos(a) * RELAY.orbit, Math.sin(a) * RELAY.orbit); g.fillStyle = ink.stone(0.1, 2); g.beginPath(); g.arc(0, 0, 1.75, 0, TAU); g.fill(); g.strokeStyle = g.fillStyle = ink.brass; g.lineWidth = 0.06; g.stroke(); g.lineWidth = 0.02; g.beginPath(); g.arc(0, 0, 1.35, 0, TAU); g.stroke(); for (let i = 0; i < 36; i += 1) { g.rotate(TAU / 36); g.beginPath(); g.moveTo(i % 3 ? 1.6 : 1.42, 0); g.lineTo(1.72, 0); g.stroke(); } g.restore(); }
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}

const FLOOR_LIGHT = `uniform sampler2D uMask; uniform float uTime; uniform vec3 uLit; uniform float uGold; uniform vec4 uWave; uniform float uCharge; varying vec2 vP;
  const vec2 A = vec2(0.0,-1.0); const vec2 B = vec2(0.8660254,0.5); const vec2 C = vec2(-0.8660254,0.5);
  float third(vec2 d, vec2 r){ return smoothstep(0.42, 0.58, dot(d, r)); }
  void main(){
    float r = length(vP); vec2 d = vP / max(r, 0.001);
    float line = texture2D(uMask, vP / ${(FLOOR * 2).toFixed(1)} * vec2(1.0,-1.0) + 0.5).r;
    vec3 near = vec3(third(d, A), third(d, B), third(d, C));
    float lit = dot(near, uLit);
    float run = 0.62 + 0.38 * sin(r * 2.4 - uTime * 3.2);
    vec3 c = vec3(1.0,0.62,0.22) * line * lit * run * 0.16;
    c += vec3(0.45,0.6,1.0) * line * (0.012 + 0.012 * uCharge) * (1.0 - lit);
    c += vec3(1.5,0.95,0.4) * line * uGold * run;
    vec3 pools = vec3(length(vP - A * 5.5), length(vP - B * 5.5), length(vP - C * 5.5));
    c += vec3(0.7,0.4,0.1) * dot(exp(-pools * pools * 0.3), uLit) * 0.16;
    float w = length(vP - uWave.xy) - uWave.z;
    c += (vec3(1.0,0.72,0.3) * (line * 1.4 + 0.14)) * exp(-w * w * 1.6) * uWave.w;
    gl_FragColor = vec4(c * smoothstep(9.3, 8.7, r), 1.0); }`;

// A live conduit is a river of gold running from its relay to the star; `uSurge` is the flare when it closes a circuit.
const WIRE_LIGHT = `uniform float uTime; uniform float uLit; uniform float uCells; uniform float uSurge; varying vec2 vUv;
  void main(){
    float across = abs(vUv.x - 0.5) * 2.0, along = vUv.y;
    float zig = 0.5 + 0.22 * sin(along * 46.0 - uTime * 21.0) * sin(along * 17.0 + uTime * 9.0);
    float arc = smoothstep(0.3, 0.0, abs(vUv.x - zig));
    float core = smoothstep(1.0, 0.0, across);
    float pulse = pow(0.5 + 0.5 * sin(along * 15.0 - uTime * 8.0), 5.0);
    float bead = smoothstep(0.34, 0.0, abs(fract(along * 5.0 + uTime * 1.7) - 0.5)) * smoothstep(0.75, 0.2, across);
    vec3 live = vec3(0.95,0.42,0.03) * core * (0.85 + pulse * 0.35) + vec3(0.5,0.3,0.08) * arc + vec3(0.9,0.66,0.28) * bead;
    live *= 1.0 + uSurge * 0.7;
    float fill = step(1.0 - along, uCells) * 0.8;
    vec3 dead = mix(vec3(0.3,0.42,0.7) * 0.12, vec3(1.0,0.55,0.12) * 0.55, fill) * core;
    gl_FragColor = vec4(mix(dead, live, uLit), 1.0); }`;

/** The relays' marks, shared by the floating badges and the HUD: a ringed planet, a flame, a wave. */
export function drawRelayIcon(g, index, s) {
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = s * 0.16; g.beginPath();
  if (index === 0) { g.arc(0, 0, s * 0.44, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, 0, s, s * 0.3, -0.45, 0, TAU); g.stroke(); }
  else if (index === 1) { g.moveTo(0, -s); g.bezierCurveTo(s * 0.2, -s * 0.4, s * 0.8, -s * 0.1, s * 0.66, s * 0.4); g.bezierCurveTo(s * 0.55, s * 0.9, -s * 0.55, s * 0.9, -s * 0.66, s * 0.4); g.bezierCurveTo(-s * 0.72, 0, -s * 0.3, -s * 0.1, -s * 0.26, -s * 0.42); g.bezierCurveTo(-s * 0.05, -s * 0.3, 0, -s * 0.6, 0, -s); g.fill(); }
  else for (const y of [-0.5, 0.02, 0.54]) { g.beginPath(); g.moveTo(-s * 0.9, y * s); g.bezierCurveTo(-s * 0.5, (y - 0.5) * s, -s * 0.35, (y + 0.4) * s, 0, y * s); g.bezierCurveTo(s * 0.35, (y - 0.5) * s, s * 0.5, (y + 0.4) * s, s * 0.9, y * s); g.stroke(); }
}

class Relay {
  constructor(scene, m, index) {
    this.index = index;
    const a = RELAY.angles[index], x = Math.cos(a) * RELAY.orbit, z = Math.sin(a) * RELAY.orbit;
    this.root = joint(scene, x, 0, z);
    this.lit = 0; this.kick = 0; this.shown = -1;
    this.glow = new T.MeshBasicMaterial(); this.cells = Array.from({ length: RELAY.cells }).map(() => new T.MeshBasicMaterial());
    const base = new Kit();
    base.add(m.graphite, turned([[1.0, 0], [0.98, 0.14], [0.86, 0.2], [0.8, 0.26], [0, 0.26]], 48));
    base.add(m.brass, turned([[0.97, 0.12], [1.02, 0.15], [0.98, 0.19], [0.9, 0.18]], 56)).add(m.brass, turned([[0.6, 0.24], [0.62, 0.33], [0.5, 0.36], [0.44, 0.24]], 44));
    for (let i = 0; i < 3; i += 1) { const b = (i / 3) * TAU + 0.52; base.add(m.darkBrass, box(0.26, 0.2, 0.3, 0.05), { p: [Math.cos(b) * 0.88, 0.16, Math.sin(b) * 0.88], r: [0, -b, 0] }); }
    // The conduit socket, facing the star.
    base.add(m.graphite, box(0.5, 0.22, 0.34, 0.06), { p: [-Math.cos(a) * 1.0, 0.1, -Math.sin(a) * 1.0], r: [0, -a, 0] }).add(this.glow, box(0.52, 0.06, 0.12, 0.02), { p: [-Math.cos(a) * 1.0, 0.2, -Math.sin(a) * 1.0], r: [0, -a, 0] });
    base.into(this.root);
    this.cells.forEach((mat, i) => { const k = new Kit(); k.add(mat, hoop(0.74, 0.055, 30, 8, TAU / RELAY.cells - 0.26), { r: [Math.PI / 2, 0, 0.13 + (i / RELAY.cells) * TAU], p: [0, 0.27, 0] }); k.into(this.root); });
    // Five armour petals: shut they make a scorched bud, open they frame the crystal.
    const bud = new Shell(0.6, 0.72, 0.6, 2.2, 2);
    this.petals = Array.from({ length: 5 }, (_, i) => {
      const turn = joint(this.root); turn.rotation.y = (i / 5) * TAU;
      const hinge = joint(turn, 0, 0.3, 0.46), k = new Kit();
      const at = { yaw: 0, pitch: 0.12, w: 0.6, h: 0.9, n: 2.3 }, shift = { p: [0, 0.52, -0.46] };
      k.add(index === i % 3 ? m.darkBrass : m.ceramicWarm, bud.panel({ ...at, lift: (t) => 0.05 * (1 - t ** 6), rings: 9, segs: 36 }), shift);
      k.add(m.brass, bud.panel({ ...at, from: 0.95, to: 1.06, lift: (t) => 0.01 + 0.04 * Math.sin(t * Math.PI), rings: 4, segs: 36 }), shift);
      k.add(m.graphite, bud.panel({ ...at, to: 0.98, lift: () => -0.025, rings: 5, segs: 28 }), shift);
      k.add(this.glow, bud.panel({ yaw: 0, pitch: 0.2, w: 0.045, h: 0.45, n: 3, lift: () => 0.056, rings: 2, segs: 20 }), shift);
      k.into(hinge);
      return hinge;
    });
    this.pistons = Array.from({ length: 3 }, (_, i) => { const b = (i / 3) * TAU + 0.52, g = joint(this.root, Math.cos(b) * 0.88, 0.2, Math.sin(b) * 0.88), k = new Kit(); k.add(m.brass, turned([[0.05, 0], [0.05, 0.5], [0.09, 0.52], [0.09, 0.62], [0, 0.66]], 20)); k.into(g); return g; });
    // The crystal: a faceted planet, a blade of flame, or a twisted drop.
    this.heart = joint(this.root, 0, 0.5, 0);
    this.crystalGlow = new T.MeshStandardMaterial({ color: 0x0f3a30, emissive: 0x000000, roughness: 0.12, metalness: 0.1, flatShading: true });
    const stone = [() => new T.IcosahedronGeometry(0.36, 0), () => new T.OctahedronGeometry(0.34, 0).scale(0.85, 1.9, 0.85), () => new T.ConeGeometry(0.36, 0.95, 6, 3).translate(0, 0.12, 0)][index]();
    this.heart.add(new T.Mesh(stone, this.crystalGlow));
    this.core = new T.Mesh(ball(0.13, 12, 8), this.glow); this.heart.add(this.core);
    if (index === 0) this.heart.add(new T.Mesh(new T.TorusGeometry(0.55, 0.035, 8, 40).rotateX(1.2), m.brass));
    this.rings = [0.62, 0.74, 0.86].map((R, i) => { const g = joint(this.root, 0, 0.9, 0), k = new Kit(); k.add(m.brass, hoop(R, 0.026, 52, 8, i === 1 ? TAU * 0.8 : TAU), { r: [Math.PI / 2, 0, 0] }).add(m.darkBrass, box(0.12, 0.1, 0.12, 0.03), { p: [R, 0, 0] }); k.into(g, { receive: false }); return g; });
    this.pillarGlow = beamMaterial(1.3, 0.8, 0.26);
    this.pillar = new T.Mesh(new T.CylinderGeometry(0.5, 0.72, 5, 32, 1, true), this.pillarGlow); this.pillar.position.y = 2.7; this.root.add(this.pillar);
    // The floating badge: which relay it is, and how many of its cells are filled.
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 192;
    this.badge = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(this.canvas), transparent: true, depthWrite: false, depthTest: false })); this.badge.material.map.colorSpace = T.SRGBColorSpace;
    this.badge.position.y = 2.15; this.badge.renderOrder = 8; this.root.add(this.badge);
    // Where to draw: a dashed loop on the floor round every dormant relay.
    this.hint = new T.Mesh(new T.RingGeometry(1.95, 2.07, 72, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOn: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform float uTime; uniform float uOn; varying vec3 vP; void main(){ float a = atan(vP.z, vP.x) / 6.2831853; float dash = smoothstep(0.34, 0.4, abs(fract(a * 18.0 - uTime * 0.5) - 0.5)); gl_FragColor = vec4(vec3(0.72,0.84,1.0) * uOn * (1.0 - dash), 1.0); }' }));
    this.hint.position.y = 0.025; this.root.add(this.hint);
  }

  drawBadge(cells, live) {
    // Dormant: a dark face, pale mark, gold segments filling. Live: a solid gold face.
    const g = this.canvas.getContext('2d'), n = RELAY.cells;
    g.clearRect(0, 0, 192, 192); g.save(); g.translate(96, 96);
    g.fillStyle = live ? '#ffc24d' : 'rgba(9,14,32,.88)'; g.beginPath(); g.arc(0, 0, 66, 0, TAU); g.fill();
    g.lineWidth = 15; g.lineCap = 'butt';
    for (let i = 0; i < n; i += 1) { const a = -Math.PI / 2 + (i / n) * TAU; g.strokeStyle = live || i < cells ? '#ffc24d' : 'rgba(160,185,235,.4)'; g.beginPath(); g.arc(0, 0, 77, a + 0.08, a + TAU / n - 0.08); g.stroke(); }
    g.fillStyle = g.strokeStyle = live ? '#3a1c02' : '#c9d8f5'; drawRelayIcon(g, this.index, 36); g.restore();
    this.badge.material.map.needsUpdate = true;
  }

  update(dt, time, state) {
    const target = state.live ? 1 : 0;
    this.lit += Math.sign(target - this.lit) * Math.min(Math.abs(target - this.lit), dt * 1.15);
    this.kick = Math.max(0, this.kick - dt * 1.8);
    const code = state.live ? 9 : state.cells;
    if (code !== this.shown) { if (this.shown >= 0) this.kick = 1; this.shown = code; this.drawBadge(state.cells, state.live); }
    const stage = (from, to) => { const t = Math.max(0, Math.min(1, (this.lit - from) / (to - from))); return t * t * (3 - 2 * t); };
    // Armour first, then the crystal, then the rings, then the light.
    const armour = stage(0, 0.35), rise = stage(0.2, 0.6), align = stage(0.4, 0.85), light = stage(0.5, 1), over = Math.sin(rise * Math.PI) * 0.25;
    this.petals.forEach((p, i) => { p.rotation.x = armour * 0.98 + (state.live ? 0 : 0.05 * Math.sin(time * 1.3 + i) * (i === 2 ? 3 : 0.4) + state.cells * 0.09); });
    this.heart.position.y = 0.5 + rise * 0.72 + over + light * 0.07 * Math.sin(time * 2);
    this.heart.rotation.y = time * (0.2 + light * 1.5); this.heart.scale.setScalar(0.7 + rise * 0.55 + this.kick * 0.2);
    this.rings.forEach((r, i) => { const skew = 1 - align; r.position.y = 0.42 + align * (0.82 + (i - 1) * 0.2) + skew * i * 0.05; r.rotation.set(skew * (0.5 - i * 0.42), time * (0.5 + i * 0.3) * (0.05 + align) * (i % 2 ? -1 : 1), skew * (i * 0.5 - 0.4)); r.scale.setScalar(0.88 + align * 0.12 + this.kick * 0.1); });
    this.pistons.forEach((p, i) => { p.position.y = -0.18 + rise * 0.38 + light * 0.05 * Math.sin(time * 6 + i * 2); });
    const ember = (state.cells / RELAY.cells) * (0.85 + 0.15 * Math.sin(time * 4 + this.index)); // cold steel until light is fed in
    this.glow.color.setRGB(0.12 + 1.2 * ember, 0.17 + 0.55 * ember, 0.3 - 0.15 * ember).lerp(new T.Color(1.55, 0.86, 0.2), light).multiplyScalar(1 + this.kick);
    this.crystalGlow.emissive.setRGB(0.02 + 0.4 * ember, 0.03 + 0.18 * ember, 0.06).lerp(new T.Color(0.85, 0.42, 0.05), light);
    this.crystalGlow.color.setRGB(0.24, 0.28, 0.4).lerp(new T.Color(1, 0.86, 0.5), light);
    this.cells.forEach((c, i) => c.color.copy(state.live || i < state.cells ? glowColor(0xffb43a, 1.7) : glowColor(0x32405f, 0.7)));
    const beam = this.pillarGlow.uniforms.uPower; beam.value = light * 0.34 + this.kick * (state.live ? 1.1 : 0.4); this.pillar.visible = beam.value > 0.01;
    this.badge.position.y = 2.05 + rise * 0.55 + Math.sin(time * 1.8 + this.index) * 0.05; this.badge.scale.setScalar((state.live ? 0.86 : 1.16) + this.kick * 0.5);
    this.hint.material.uniforms.uTime.value = time; this.hint.material.uniforms.uOn.value = (1 - light) * (0.55 + 0.25 * Math.sin(time * 3 + this.index));
    this.hint.visible = light < 1;
    return light;
  }
}

export class CelestialForge {
  constructor(scene, m) {
    this.root = joint(scene);
    this.buildFloor(m);
    this.buildRim(m);
    this.relays = [0, 1, 2].map((i) => new Relay(this.root, m, i));
    this.wires = [0, 1, 2].map((i) => this.buildWire(m, i));
    this.wave = 0;
  }

  buildFloor(m) {
    const color = engrave(2048, { stone: (v, row) => `hsl(${221 + v * 7} ${33 + v * 7}% ${[23, 19.5, 22.5, 18.5, 15][row] + v * 4}%)`, seam: '#070b18', brass: '#4a4552', wear: (v) => `rgba(190,215,255,${0.03 + v * 0.06})` });
    color.colorSpace = T.SRGBColorSpace;
    const surface = engrave(1024, { stone: (v) => `rgb(0,${135 + v * 50},${95 + v * 30})`, seam: 'rgb(0,225,40)', brass: 'rgb(0,130,140)' });
    const mask = engrave(2048, { stone: () => '#000', seam: '#000', brass: '#fff' });
    const flat = new T.RingGeometry(1.5, 9.0, 128, 6).rotateX(-Math.PI / 2), uv = flat.attributes.uv, p = flat.attributes.position;
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / (FLOOR * 2) + 0.5, -p.getZ(i) / (FLOOR * 2) + 0.5);
    const floor = new T.Mesh(flat, new T.MeshStandardMaterial({ map: color, roughnessMap: surface, metalnessMap: surface, roughness: 1, metalness: 1, envMapIntensity: 0.8 }));
    floor.receiveShadow = true; this.root.add(floor);
    this.floorLight = { uMask: { value: mask }, uTime: { value: 0 }, uLit: { value: new T.Vector3() }, uGold: { value: 0 }, uWave: { value: new T.Vector4() }, uCharge: { value: 0 } };
    const light = new T.Mesh(flat, new T.ShaderMaterial({ uniforms: this.floorLight, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: FLOOR_LIGHT }));
    light.position.y = 0.004; this.root.add(light);
  }

  /** The stepped edge: brass kerb, lamps, vents, machine housings and a rail that stays low toward the camera. */
  buildRim(m) {
    const kit = new Kit(), R = ARENA_RADIUS;
    kit.add(m.brass, turned([[R + 0.22, -0.02], [R + 0.24, 0.13], [R + 0.42, 0.16], [R + 0.5, 0.08], [R + 0.52, -0.2]], 128));
    kit.add(m.graphite, turned([[R + 0.5, 0.02], [R + 1.0, -0.02], [R + 1.08, -0.12], [R + 1.08, -0.42], [R + 0.8, -0.6], [R + 0.4, -1.5], [2.2, -2.6], [0, -2.7]], 96));
    kit.add(m.darkBrass, turned([[R + 1.06, -0.16], [R + 1.16, -0.2], [R + 1.16, -0.34], [R + 1.06, -0.38]], 128)).add(m.brass, turned([[R - 0.2, -1.62], [R + 0.05, -1.7], [R - 0.3, -1.9]], 96));
    for (let i = 0; i < 48; i += 1) { const a = (i / 48) * TAU; kit.add(i % 2 ? m.darkBrass : m.graphite, box(0.16, 0.07, 0.5, 0.02), { p: [Math.cos(a) * (R + 0.76), 0.02, Math.sin(a) * (R + 0.76)], r: [0, -a, 0] }); }
    for (let i = 0; i < 24; i += 1) {
      const a = ((i + 0.5) / 24) * TAU, x = Math.cos(a), z = Math.sin(a), low = z > 0.55;
      if (i % 2 === 0) kit.add(m.amberSoft, box(0.09, 0.05, 0.42, 0.02), { p: [x * (R + 0.33), 0.165, z * (R + 0.33)], r: [0, -a, 0] });
      if (low) continue;
      kit.add(m.brass, turned([[0.075, 0], [0.05, 0.08], [0.04, 0.55], [0.07, 0.6], [0, 0.68]], 14), { p: [x * (R + 0.88), 0, z * (R + 0.88)] });
    }
    kit.add(m.brass, new T.TorusGeometry(R + 0.88, 0.032, 8, 90, TAU * 0.66), { p: [0, 0.56, 0], r: [Math.PI / 2, 0, Math.PI - TAU * 0.08] });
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
    const uniforms = { uTime: { value: 0 }, uLit: { value: 0 }, uCells: { value: 0 }, uSurge: { value: 0 } };
    const strip = new T.Mesh(new T.PlaneGeometry(0.46, len).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: WIRE_LIGHT, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    strip.position.set(mid, 0.05, 0); g.add(strip);
    const haze = new T.Mesh(new T.PlaneGeometry(len + 0.6, 1.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTexture(), color: new T.Color(0.55, 0.28, 0.05), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); haze.position.set(mid, 0.03, 0); g.add(haze);
    return { uniforms, haze };
  }

  /** The flare of a conduit that has just been a side of a circuit. */
  surge(i) { this.wires[i].uniforms.uSurge.value = 1; }

  /** Show the relays as they are now, without playing how they got there. */
  snap(relays) { this.relays.forEach((r, i) => { r.lit = relays[i].live ? 1 : 0; r.kick = 0; r.shown = -1; }); this.floorLight.uWave.value.w = 0; this.floorLight.uGold.value = 0; }

  /** A ring of light that runs over the engraving from (x, z). */
  sweep(x, z) { this.floorLight.uWave.value.set(x, z, 0, 1); }

  update(dt, time, relays, ignited) {
    const f = this.floorLight, k = 1 - Math.exp(-dt * 2), w = f.uWave.value;
    f.uTime.value = time;
    f.uGold.value += ((ignited ? 0.75 : 0) - f.uGold.value) * k;
    w.z += dt * 11; w.w = Math.max(0, w.w - dt * 0.75);
    f.uCharge.value = 0.5 + 0.5 * Math.sin(time * 1.4);
    this.relays.forEach((r, i) => {
      const light = r.update(dt, time, relays[i]), wire = this.wires[i];
      f.uLit.value.setComponent(i, light);
      wire.uniforms.uTime.value = time; wire.uniforms.uLit.value = light; wire.uniforms.uCells.value = relays[i].cells / RELAY.cells; wire.uniforms.uSurge.value = Math.max(0, wire.uniforms.uSurge.value - dt * 1.3); wire.haze.material.opacity = light * (0.4 + 0.1 * Math.sin(time * 9 + i));
    });
  }
}

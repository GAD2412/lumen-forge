// The star: one burning sphere used everywhere it appears. In its well under the floor, over the title, in KILO's hands.
import * as T from '../vendor/three.min.js';
import { Kit, box, hoop, joint, plate, turned } from './part_kit.js';

const TAU = Math.PI * 2;

const STAR_VERTEX = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = normalize(position); vec4 m = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }';
const STAR_FRAGMENT = `uniform float uTime; uniform float uHeat; uniform float uGain; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  float h(vec3 p){ return fract(sin(dot(p, vec3(17.1,113.5,71.7))) * 43758.5); }
  float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  void main(){
    vec3 p = vP * 3.4; float t = uTime * 0.35;
    float w = n(p + t) * 0.6 + n(p * 2.3 - t * 1.4) * 0.3 + n(p * 5.0 + t * 2.0) * 0.18;
    float cells = smoothstep(0.32, 0.86, w), rim = pow(clamp(1.0 - dot(vN, vV), 0.0, 1.0), 1.7);
    vec3 ember = mix(vec3(0.16,0.035,0.02), vec3(0.75,0.16,0.03), cells);
    vec3 fire = mix(vec3(1.25,0.36,0.05), vec3(2.0,1.15,0.42), cells);
    fire = mix(fire, vec3(2.5,2.05,1.3), smoothstep(0.62, 1.0, w) * 0.8);
    vec3 c = mix(ember, fire, uHeat) + vec3(1.7,0.62,0.14) * rim * (0.25 + uHeat);
    gl_FragColor = vec4(c * uGain, 1.0); }`;

/** Soft round light on a transparent square, for coronas and pools of light. */
export function glowTexture(rays = 0) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.18, 'rgba(255,255,255,.52)'); fade.addColorStop(0.45, 'rgba(255,255,255,.15)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 256, 256);
  g.translate(128, 128); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < rays; i += 1) { const long = i % 2 ? 78 : 126, ray = g.createLinearGradient(0, 0, long, 0); ray.addColorStop(0, 'rgba(255,255,255,.55)'); ray.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = ray; g.beginPath(); g.moveTo(0, -7); g.lineTo(long, 0); g.lineTo(0, 7); g.fill(); g.rotate(TAU / rays); }
  return new T.CanvasTexture(c);
}

export class LivingStar {
  constructor(radius, { corona = 4.6, rays = 12, gain = 1, haze = 0.75 } = {}) {
    this.root = new T.Group();
    this.uniforms = { uTime: { value: 0 }, uHeat: { value: 1 }, uGain: { value: gain } }; this.haze = haze;
    this.sphere = new T.Mesh(new T.SphereGeometry(radius, 48, 32), new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT }));
    this.corona = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(rays), color: new T.Color(1.0, 0.5, 0.16), transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    this.corona.scale.setScalar(radius * corona); this.reach = radius * corona;
    this.root.add(this.sphere, this.corona);
  }

  update(time, heat) {
    this.uniforms.uTime.value = time; this.uniforms.uHeat.value = heat;
    this.corona.material.opacity = (0.2 + 0.75 * heat) * this.haze;
    this.corona.material.rotation = time * 0.07;
    this.corona.scale.setScalar(this.reach * (0.7 + 0.3 * heat) * (1 + 0.03 * Math.sin(time * 3.1)));
  }
}

/** The well at the heart of the forge: the star burns below the floor, and eight brass blades open as the gates rise. */
export class StarReactor {
  constructor(scene, m) {
    this.root = joint(scene);
    const kit = new Kit();
    kit.add(m.graphite, turned([[1.5, -0.03], [1.4, -0.03], [1.34, -0.5], [1.2, -0.55], [1.16, -1.25], [0, -1.3]], 64));
    kit.add(m.brass, turned([[1.34, -0.42], [1.24, -0.42], [1.24, -0.52], [1.36, -0.54]], 64));
    kit.add(m.brass, turned([[1.4, -0.01], [1.42, 0.035], [1.58, 0.035], [1.62, -0.01]], 72));
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU; kit.add(m.darkBrass, box(0.07, 0.4, 0.05, 0.015), { p: [Math.cos(a) * 1.2, -0.85, Math.sin(a) * 1.2], r: [0, -a, 0] }); }
    kit.into(this.root, { cast: false });
    this.star = new LivingStar(0.6, { corona: 4.4 }); this.star.root.position.y = -0.7; this.root.add(this.star.root);
    const wedge = new T.Shape(), half = Math.PI / 8, R = 1.5;
    wedge.moveTo(0, 0); wedge.lineTo(R, -R * Math.tan(half)); wedge.lineTo(R, R * Math.tan(half)); wedge.closePath();
    this.blades = Array.from({ length: 8 }, (_, i) => {
      const g = joint(this.root, 0, -0.07 - (i % 2) * 0.012, 0), slide = joint(g), k = new Kit(); g.rotation.y = -(i / 8) * TAU;
      k.add(i % 2 ? m.brass : m.darkBrass, plate(wedge, 0.05, 0.012), { r: [-Math.PI / 2, 0, 0] });
      k.add(m.graphite, box(0.5, 0.03, 0.05, 0.01), { p: [0.95, 0.035, 0] });
      k.into(slide, { cast: false });
      return slide;
    });
    this.light = new T.PointLight(0xffa040, 0, 12, 1.5); this.light.position.y = 2.6; this.root.add(this.light);
    this.beamGlow = beamMaterial(1.2, 0.72, 0.28);
    this.beam = new T.Mesh(new T.CylinderGeometry(1.5, 0.95, 9, 40, 1, true), this.beamGlow); this.beam.position.y = 4.4; this.root.add(this.beam);
    // Once ECLIPSE is broken the star can be lit: two arrows chase each other round it on the floor.
    this.call = { value: 0 }; this.clock = { value: 0 };
    this.invite = new T.Mesh(new T.RingGeometry(1.75, 2.75, 96, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uOn: this.call, uTime: this.clock }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uOn; uniform float uTime; varying vec3 vP; void main(){ float r = (length(vP.xz) - 1.75), a = fract(atan(vP.z, vP.x) / 3.14159265 + uTime * 0.55); float body = smoothstep(0.17, 0.12, abs(r - 0.5)) * smoothstep(0.1, 0.25, a) * step(a, 0.8), head = step(0.8, a) * smoothstep(0.02, 0.0, abs(r - 0.5) - (0.98 - a) * 2.6); gl_FragColor = vec4(vec3(1.9, 1.25, 0.35) * max(body, head) * uOn, 1.0); }' }));
    this.invite.position.y = 0.09; this.invite.renderOrder = 3; this.root.add(this.invite);
    this.open = 0.3; this.heat = 0.15;
  }

  snap() { this.call.value = 0; this.open = 0.34; this.heat = 0.12; this.beamGlow.uniforms.uPower.value = 0; }

  /** `live` gates that stand, `ignited` for the finale, `ready` when one loop round it would light it. Until then it stays a dim ember, well under the light of play. */
  update(dt, time, live, ignited, ready = false) {
    const k = 1 - Math.exp(-dt * 2.6); this.clock.value = time; this.call.value += ((ready ? 0.85 + 0.25 * Math.sin(time * 8) : 0) - this.call.value) * Math.min(1, dt * 8); this.invite.visible = this.call.value > 0.01;
    this.open += ((ignited || ready ? 1.36 : [0.34, 0.62, 0.94, 1.3][live]) - this.open) * k;
    this.heat += ((ignited ? 1.25 : ready ? 0.8 : [0.12, 0.25, 0.4, 0.62][live]) - this.heat) * k;
    this.blades.forEach((b) => { b.position.x = this.open; });
    this.star.update(time, this.heat);
    this.star.root.position.y = -0.75 + this.heat * 0.12;
    this.star.root.scale.setScalar(1 + Math.max(0, this.heat - 1) * 1.6);
    this.light.intensity = 2 + this.heat * this.heat * 17; // it floods the deck only once it burns
    const beam = this.beamGlow.uniforms.uPower; beam.value += ((ignited ? 1.5 : ready ? 0.7 : live === 3 ? 0.35 : 0) - beam.value) * k;
    this.beam.visible = beam.value > 0.01;
  }
}

/** A column of light: brightest at its foot and through its middle, gone at the top and at the sides. */
export function beamMaterial(r, g, b) {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uColor: { value: new T.Color(r, g, b) }, uPower: { value: 0 } },
    vertexShader: 'varying float vUp; varying float vF; void main(){ vUp = uv.y; vec4 p = modelViewMatrix * vec4(position,1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uPower; varying float vUp; varying float vF; void main(){ float up = max(0.0, 1.0 - vUp); gl_FragColor = vec4(uColor * uPower * up * up * vF * vF * vF, 1.0); }' });
}

/** Title and results: the reignited star inside three brass gimbal rings. */
export class HeroStar {
  constructor(m, radius = 2.2) {
    this.root = new T.Group();
    this.star = new LivingStar(radius, { corona: 4.4, rays: 16, gain: 0.62, haze: 0.42 }); this.root.add(this.star.root);
    this.rings = [[1.2, 0.024], [1.35, 0.026], [1.52, 0.03]].map(([k, r], n) => {
      const g = joint(this.root), kit = new Kit(), R = radius * k;
      kit.add(m.brass, hoop(R, radius * r, 120, 12), { s: [1, 1, 1.7] });
      for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TAU, p = [Math.cos(a) * R, Math.sin(a) * R, 0]; kit.add(i % 3 ? m.darkBrass : m.graphite, box(radius * 0.12, radius * 0.08, radius * 0.15, radius * 0.025), { p, r: [0, 0, a] }); if (i % 3 === 0) kit.add(m.cyanSoft, box(radius * 0.05, radius * 0.05, radius * 0.165, radius * 0.01), { p, r: [0, 0, a] }); }
      kit.into(g, { cast: false, receive: false });
      return { g, n };
    });
  }

  update(time, heat = 1) {
    this.star.update(time, heat);
    this.rings.forEach(({ g, n }) => { g.rotation.set(1.22 + 0.16 * Math.sin(time * 0.4 + n * 2), 0.5 * Math.sin(time * 0.23 + n * 1.7), [0.5, -0.35, 0.08][n]); g.children.forEach((c) => { c.rotation.z = time * [0.4, -0.3, 0.2][n]; }); });
  }
}

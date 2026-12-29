// A golden gate: a pylon on the rim that fills with the light of each catch, and the low gold rail it lays from the star
// to the rim. A bug cannot cross it; KILO can. It lies dim until KILO uses it, so the light on the floor is always his.
import * as T from '../vendor/three.min.js';
import { Kit, ball, box, hoop, joint, turned } from './part_kit.js';
import { DOCK, GATE } from './forge_rules.js';
import { glowTexture } from './star_reactor.js';

const TAU = Math.PI * 2, LONG = GATE.to - GATE.from, MID = (GATE.to + GATE.from) / 2;
const ease = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/** The gold strip on the floor under the gate: arrows run along it both ways. It goes dark when used and refills from the ends. */
const STRIP = `uniform float uTime; uniform float uLit; uniform float uFull; uniform float uUse; varying vec2 vUv;
  void main(){ float d = abs(vUv.y - 0.5) * 2.0, far = abs(vUv.x - 0.5) * 2.0, on = smoothstep(0.0, 0.03, far - (1.0 - uFull));
    float run = fract(far * 4.0 - d * 0.35 - uTime * 1.2), arrow = smoothstep(0.0, 0.08, run) * smoothstep(0.55, 0.45, run) * smoothstep(0.7, 0.6, d), rim = smoothstep(0.8, 0.86, d);
    vec3 gold = mix(mix(vec3(0.98,0.5,0.03), vec3(1.25,1.0,0.55), arrow), vec3(1.5,1.05,0.4), rim) * mix(0.42, 1.15, uUse);
    vec3 dark = mix(vec3(0.16,0.1,0.05), vec3(0.4,0.26,0.1), rim); gl_FragColor = vec4(mix(dark, gold, on), smoothstep(1.0, 0.94, d) * uLit * mix(max(rim, arrow * 0.35), 1.0, max(uUse, 1.0 - on))); }`;

export class GoldenGate {
  constructor(root, spokes, m, index) {
    const a = GATE.angles[index]; this.index = index; this.up = 0; this.surge = 0; this.kick = 0; this.last = 0;
    // ---- the pylon on the rim
    this.dock = joint(root, Math.cos(a) * DOCK.orbit, 0, Math.sin(a) * DOCK.orbit); this.dock.rotation.y = -a;
    const base = new Kit(); this.cells = Array.from({ length: GATE.cells }, () => new T.MeshBasicMaterial());
    base.add(m.graphite, turned([[1.12, 0], [1.1, 0.12], [0.9, 0.2], [0.74, 0.62], [0.7, 0.66], [0, 0.66]], 48));
    base.add(m.brass, turned([[1.1, 0.08], [1.18, 0.12], [1.08, 0.17]], 56)).add(m.brass, turned([[0.72, 0.6], [0.78, 0.66], [0.66, 0.72], [0.5, 0.68]], 48));
    base.into(this.dock);
    this.cells.forEach((mat, i) => { const k = new Kit(); k.add(mat, hoop(0.94, 0.085, 24, 10, TAU / GATE.cells - 0.24), { r: [Math.PI / 2, 0, 0.12 + (i / GATE.cells) * TAU], p: [0, 0.27, 0] }); k.into(this.dock, { cast: false }); });
    this.lampGlow = new T.MeshBasicMaterial(); this.lamp = new T.Mesh(new T.OctahedronGeometry(0.42, 0).scale(1, 1.5, 1), this.lampGlow); this.lamp.position.y = 1.25; this.dock.add(this.lamp);
    // ---- the gate itself, on the hub that turns
    this.arm = joint(spokes); this.arm.rotation.y = -a;
    this.posts = [GATE.from, GATE.to].map((x) => {
      const post = joint(this.arm, x, 0, 0), kit = new Kit();
      kit.add(m.graphite, turned([[0.34, 0], [0.32, 0.12], [0.2, 0.18], [0.17, 0.4], [0, 0.42]], 28)).add(m.brass, turned([[0.32, 0.05], [0.38, 0.1], [0.3, 0.16]], 32)).add(this.lampGlow, ball(0.2, 20, 14), { p: [0, 0.5, 0] }); kit.into(post); return post;
    });
    const rail = new Kit(); for (const z of [0.42, -0.42]) rail.add(m.brass, box(LONG, 0.12, 0.09, 0.03), { p: [LONG / 2, 0.06, z] }); this.rail = joint(this.arm, GATE.from, 0, 0); rail.into(this.rail);
    this.uniforms = { uTime: { value: 0 }, uLit: { value: 0 }, uFull: { value: 1 }, uUse: { value: 0 } };
    this.strip = new T.Mesh(new T.PlaneGeometry(LONG, 0.78).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: STRIP }));
    this.strip.position.set(MID, 0.05, 0); this.strip.renderOrder = 1; this.arm.add(this.strip);
    this.haze = new T.Mesh(new T.PlaneGeometry(LONG + 1.6, 3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTexture(), color: new T.Color(0.55, 0.26, 0.03), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); this.haze.position.set(MID, 0.03, 0); this.arm.add(this.haze);
  }

  snap(state) { this.up = state.live ? 1 : 0; this.surge = this.kick = 0; this.last = state.cells; }

  /** `state`: {live, cells, full, use}, `use` while KILO is tied to it or about to close on it. Returns how far it is up, 0 to 1. */
  update(dt, time, { live, cells, full = 1, use = false }) {
    if (cells !== this.last) { this.last = cells; this.kick = 1; }
    this.up = Math.max(0, Math.min(1, this.up + (live ? dt * 1.6 : -dt * 4))); this.surge = Math.max(0, this.surge - dt * 1.6); this.kick = Math.max(0, this.kick - dt * 2.4);
    this.use = (this.use ?? 0) + ((use ? 1 : 0) - (this.use ?? 0)) * Math.min(1, dt * 12);
    const { up, uniforms: u } = this, rise = ease(up * 2), run = ease(up * 2 - 1), bright = Math.max(this.use, Math.min(1, this.surge * 1.6));
    this.arm.visible = up > 0; this.posts.forEach((p, i) => { p.position.y = -0.7 + 0.7 * rise; p.position.x = i ? GATE.from + LONG * ease(up * 1.5) : GATE.from; }); this.rail.scale.x = Math.max(0.01, run);
    this.lampGlow.color.setRGB(2.2, 1.25, 0.28).multiplyScalar(live ? 0.42 + 0.6 * bright : 0.1 + 0.14 * cells + this.kick * 0.5);
    u.uTime.value = time; u.uLit.value = run; u.uFull.value = full; u.uUse.value = bright; this.haze.material.opacity = run * bright * 0.8;
    this.cells.forEach((c, i) => { const on = live || i < cells; c.color.setRGB(on ? 2 : 0.1, on ? 1.15 : 0.14, on ? 0.25 : 0.3).multiplyScalar(on ? 0.75 + this.kick * 0.9 : 1); });
    this.lamp.rotation.y = time * (live ? 2.4 : 0.5); this.lamp.position.y = 1.25 + 0.08 * Math.sin(time * 2.6) + this.kick * 0.25; this.lamp.scale.setScalar((live ? 1 : 0.75) + this.kick * 0.35);
    return up;
  }
}

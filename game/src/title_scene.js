// The two dramatic scenes: the title, with KILO lassoing the forged LUMEN FORGE lettering, and the results, won or lost.
import * as T from '../vendor/three.min.js';
import { Kit, joint } from './part_kit.js';
import { KiloRobot } from './kilo_robot.js';
import { HeroStar, LivingStar } from './star_reactor.js';
import { ScarabModel, makeMarkers } from './foe_models.js';

const K = 0.27; // stroke width of the lettering, for a letter 1 tall
const cut = (points, holes = []) => { const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))); s.holes = holes.map((h) => new T.Path(h.map(([x, y]) => new T.Vector2(x, y)))); return s; };

/** Our own lettering: heavy machined strokes with clipped corners, each letter drawn by hand in a box 1 tall. */
const LETTERS = {
  L: [0.66, [cut([[0, 0], [0.66, 0], [0.66, 0.2], [0.6, K], [K, K], [K, 1], [0.06, 1], [0, 0.94]])]],
  U: [0.78, [cut([[0, 1], [0, 0.18], [0.18, 0], [0.6, 0], [0.78, 0.18], [0.78, 1], [0.78 - K, 1], [0.78 - K, 0.33], [0.45, K], [0.33, K], [K, 0.33], [K, 1]])]],
  M: [1.0, [cut([[0, 0], [K, 0], [K, 0.52], [0.44, 0.2], [0.56, 0.2], [1 - K, 0.52], [1 - K, 0], [1, 0], [1, 0.94], [0.94, 1], [0.78, 1], [0.5, 0.6], [0.22, 1], [0.06, 1], [0, 0.94]])]],
  E: [0.68, [cut([[0, 0.06], [0.06, 0], [0.68, 0], [0.68, 0.19], [0.63, 0.24], [K, 0.24], [K, 0.385], [0.55, 0.385], [0.55, 0.56], [0.5, 0.61], [K, 0.61], [K, 0.76], [0.68, 0.76], [0.68, 0.95], [0.63, 1], [0, 1]])]],
  N: [0.8, [cut([[0, 0], [K, 0], [K, 0.56], [0.55, 0], [0.8, 0], [0.8, 1], [0.8 - K, 1], [0.8 - K, 0.44], [0.25, 1], [0.06, 1], [0, 0.94]])]],
  F: [0.68, [cut([[0, 0], [K, 0], [K, 0.36], [0.55, 0.36], [0.55, 0.55], [0.5, 0.6], [K, 0.6], [K, 0.75], [0.68, 0.75], [0.68, 0.95], [0.63, 1], [0.06, 1], [0, 0.94]])]],
  R: [0.78, [cut([[0, 0], [K, 0], [K, 0.3], [0.36, 0.3], [0.5, 0], [0.8, 0], [0.63, 0.35], [0.78, 0.5], [0.78, 0.82], [0.6, 1], [0.06, 1], [0, 0.94]], [[[K, 0.53], [K, 0.77], [0.47, 0.77], [0.52, 0.72], [0.52, 0.58], [0.47, 0.53]]])]],
  G: [0.8, [cut([[0.18, 0], [0.8, 0], [0.8, 0.56], [0.42, 0.56], [0.42, 0.36], [0.54, 0.36], [0.54, 0.24], [0.34, 0.24], [K, 0.32], [K, 0.68], [0.34, 0.76], [0.8, 0.76], [0.8, 0.94], [0.74, 1], [0.18, 1], [0, 0.82], [0, 0.18]])]],
};

/** The faces: hot metal cooling from top to bottom, with a thin bright line where the edge catches light. */
function faceMaterial(top, bottom) {
  return new T.ShaderMaterial({ uniforms: { uTop: { value: new T.Color(...top) }, uBottom: { value: new T.Color(...bottom) }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uBottom; uniform float uTime; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(uBottom, uTop, smoothstep(0.05, 0.85, h)); c *= 0.93 + 0.07 * step(0.5, fract(vP.y * 11.0)); float glint = fract((vP.x * 0.35 + vP.y * 0.5) * 0.35 - uTime * 0.11); c += vec3(0.9,0.85,0.7) * smoothstep(0.035, 0.0, abs(glint - 0.5)); gl_FragColor = vec4(c, 1.0); }' });
}

export class Wordmark {
  constructor(m) {
    this.root = new T.Group();
    this.faces = [faceMaterial([1.0, 0.98, 0.9], [0.5, 0.8, 1.0]), faceMaterial([1.0, 0.74, 0.2], [0.98, 0.3, 0.03])];
    const top = this.line('LUMEN', this.faces[0], m), low = this.line('FORGE', this.faces[1], m);
    top.group.position.y = 1.13; low.group.scale.x = low.group.scale.y = top.width / low.width; low.group.position.y = 1 - top.width / low.width; this.width = top.width;
    this.low = low.group; this.root.add(top.group, low.group);
  }

  line(text, face, m) {
    const group = new T.Group(); let x = 0;
    for (const ch of text) {
      if (ch === 'O') { // the O is the star itself, held in a brass ring
        const ring = joint(group, x + 0.5, 0.5, 0), g = new T.TorusGeometry(0.405, 0.095, 20, 72); g.scale(1, 1, 1.7); const hoop = new T.Mesh(g, m.brass); hoop.castShadow = true; ring.add(hoop);
        for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2, stud = new T.Mesh(new T.BoxGeometry(0.08, 0.13, 0.4), i % 2 ? m.graphite : m.brass); stud.position.set(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0); stud.rotation.z = a; ring.add(stud); }
        this.star = new LivingStar(0.31, { corona: 4.4, rays: 12 }); ring.add(this.star.root); x += 1.0 + 0.1; continue;
      }
      const [width, shapes] = LETTERS[ch], g = new T.ExtrudeGeometry(shapes, { depth: 0.26, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.05, bevelSegments: 4 }); g.translate(0, 0, -0.13);
      const mesh = new T.Mesh(g, [face, m.brass]); mesh.position.x = x; mesh.castShadow = true; group.add(mesh); x += width + 0.1;
    }
    return { group, width: x - 0.1 };
  }

  update(time) { for (const f of this.faces) f.uniforms.uTime.value = time; this.star.update(time, 1); }
}

const SPARK = new T.Color(0.5, 1.5, 1.8);
const THREAD = `uniform float uTime; uniform float uHead; varying vec2 vUv; varying float vF; void main(){ float core = smoothstep(0.55, 0.95, vF), flow = 0.75 + 0.25 * sin(vUv.x * 90.0 - uTime * 14.0); float on = step(vUv.x, uHead); gl_FragColor = vec4((vec3(0.05,0.62,0.95) * flow + vec3(1.3,1.6,1.7) * core) * on, 1.0); }`;

/** A glowing plasma thread through the given points. */
function thread(points, radius) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal'), g = new T.TubeGeometry(curve, 260, radius, 10);
  const m = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uHead: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.0); vF = max(0.0, dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: THREAD });
  return { mesh: new T.Mesh(g, m), curve, uniforms: m.uniforms };
}

/** Columns of light belong to play; behind lettering they only get in the way. */
function showBeams(view, on) { view.reactor.beam.material.visible = on; for (const r of view.forge.relays) r.pillar.material.visible = on; }

export class TitleScene {
  constructor(view) {
    this.view = view; this.stage = view.stage; const m = view.mats;
    this.root = new T.Group(); this.stage.scene.add(this.root); this.root.visible = false;
    this.hero = new KiloRobot(m); this.root.add(this.hero.root);
    this.word = new Wordmark(m); this.root.add(this.word.root);
    this.star = new HeroStar(m, 2.2); this.root.add(this.star.root);
    this.prize = new LivingStar(0.25, { corona: 8.5, rays: 12, gain: 1.35, haze: 1.1 }); this.root.add(this.prize.root);
    const marks = makeMarkers(); this.bugs = [0, 1, 2].map((i) => { const b = new ScarabModel(m, marks); b.root.scale.setScalar(0.62); this.root.add(b.root); return { b, i }; });
    this.warm = new T.PointLight(0xffa24a, 0, 30, 1.2); this.root.add(this.warm);
    this.time = 0; this.mode = null; this.heat = 1; this.dust = 0;
  }

  /** Enter 'title', 'won' or 'lost'. The forge stays behind the scene, lit to match. */
  show(mode) {
    this.mode = mode; this.root.visible = Boolean(mode); this.view.arena.visible = true;
    const { view } = this;
    if (!mode) { view.space.place('play'); showBeams(view, true); this.stage.camera.fov = 24; this.stage.camera.updateProjectionMatrix(); view.arena.position.set(0, 0, 0); view.kilo.root.visible = view.halo.visible = view.shadow.visible = true; this.stage.bloom.strength = 0.24; view.forge.relays.forEach((r) => { r.badge.visible = true; }); return; }
    this.stage.bloom.strength = 0.16; view.forge.relays.forEach((r) => { r.badge.visible = false; });
    view.space.place('title'); view.kilo.root.visible = view.halo.visible = view.shadow.visible = false; view.trail.floor.mesh.visible = view.trail.curtain.mesh.visible = false; view.eclipse.root.visible = false; view.marks.show(null, 0); view.cast.clear();
    this.hero.resetPose(); this.hero.root.rotation.set(0, 0, 0); this.word.root.visible = mode === 'title'; this.prize.root.visible = mode === 'won'; this.bugs.forEach(({ b }) => { b.root.visible = mode === 'title'; });
    this.layout();
  }

  /** Places everything from the window's shape, so nothing important is ever cropped. */
  layout() {
    const { camera } = this.stage; camera.fov = 30; camera.updateProjectionMatrix();
    const D = 9, h = 2 * D * Math.tan((15 * Math.PI) / 180), w = h * camera.aspect, narrow = Math.min(1, camera.aspect / 1.5);
    this.D = D; this.h = h; this.w = w; this.eyeY = 2.35;
    const { hero, word, star } = this, title = this.mode === 'title';
    this.stage.camera.position.set(0, this.eyeY, 17); this.stage.camera.lookAt(0, this.eyeY, 0);
    const z = 17 - D, bottom = this.eyeY - h / 2;
    hero.root.scale.setScalar((title ? 1.06 : 1.08) * narrow);
    hero.root.position.set(w * (title ? 0.285 : 0.27), bottom + h * (title ? 0.05 : this.mode === 'won' ? 0.1 : 0.17), z);
    hero.root.rotation.y = title ? -0.42 : -0.3;
    star.root.position.set(w * (title ? 0.62 : 0.72), this.eyeY + (title ? 1.5 : 1.9), z - 9); star.root.scale.setScalar(title ? 1.12 : 1.2); this.warm.position.set(w * 0.5, this.eyeY + 1.5, z - 3);
    // The lettering is sized like the interface, by the shorter fit, so on a wide window it never reaches the tagline.
    const fit = Math.min(w, h * 1.6), across = (u) => -w / 2 + (u + 0.5) * fit;
    const size = (fit * 0.49) / word.width; word.root.scale.setScalar(size); word.root.position.set(across(-0.432), this.eyeY + h * 0.436 - size * 2.13, z); word.root.rotation.set(0.02, 0.06, 0);
    if (this.line) { this.root.remove(this.line.mesh); this.line.mesh.geometry.dispose(); this.line.mesh.material.dispose(); this.line = null; }
    if (title) {
      // The thread leaves the raised hand, circles the whole name and closes at the hand again: the game's one idea.
      hero.poseHero(0); hero.root.updateMatrixWorld(true); const H = hero.arms[1].hand.getWorldPosition(new T.Vector3()); this.grip = H;
      const L = across(-0.462), R = across(0.105), top = this.eyeY + h * 0.466, low = word.root.position.y - h * 0.03;
      this.line = thread([[H.x, H.y + 0.03, H.z + 0.05], [across(0.108), H.y + h * 0.13, z + 0.1], [across(0.112), this.eyeY + h * 0.3, z - 0.1], [R - fit * 0.05, top - h * 0.02, z - 0.15], [across(-0.2), top + h * 0.004, z - 0.3], [L + fit * 0.05, top - h * 0.01, z - 0.2], [L, top - h * 0.12, z + 0.1], [L + fit * 0.004, low + h * 0.1, z + 0.35], [L + fit * 0.06, low, z + 0.45], [across(-0.15), low - h * 0.012, z + 0.45], [across(0.02), low - h * 0.02, z + 0.4], [H.x - fit * 0.035, H.y - h * 0.06, H.z + 0.15], [H.x, H.y - 0.02, H.z + 0.05]], 0.024);
      this.root.add(this.line.mesh);
      const spots = [[0.118, 0.07, 0.8], [0.455, 0.09, -0.5], [0.44, 0.33, -2.2]];
      this.bugs.forEach(({ b, i }) => { b.root.position.set(w * spots[i][0], bottom + h * spots[i][1], z + spots[i][2]); });
    }
    showBeams(this.view, false); this.view.arena.position.set(0, title ? -0.75 : -0.6, 0);
  }

  update(dt) {
    this.time += dt; const t = this.time, { hero, view } = this, title = this.mode === 'title';
    const heat = this.mode === 'lost' ? 0.12 : 1; this.heat += (heat - this.heat) * (1 - Math.exp(-dt * 3));
    this.star.update(t, this.heat); this.warm.intensity = 16 * this.heat; this.word.update(t);
    if (title) { hero.poseHero(dt); this.line.uniforms.uTime.value = t; if (Math.random() < 0.5) view.sparks.burst(this.grip.x, this.grip.y, this.grip.z + 0.1, 1, 1.6, SPARK, { life: 0.6, size: 0.022 }); } else if (this.mode === 'won') hero.poseVictory(dt); else hero.poseDefeat(dt);
    if (this.mode === 'won') { hero.arms[1].hand.getWorldPosition(this.prize.root.position); this.prize.root.position.y += 0.4; this.prize.root.position.x -= 0.1; this.prize.root.position.z += 0.1; this.prize.update(t * 1.6, 1); }
    this.bugs.forEach(({ b, i }) => { if (title) b.place({ kind: 'scarab', x: b.root.position.x, z: b.root.position.z, y: 0, vx: 1, vz: 1, face: [0.5, -0.9, -0.7][i] + Math.sin(t + i) * 0.1, age: 9, stun: 0, seed: i / 3 }, t); });
    if (title) { const { w, h, D } = this, bottom = this.eyeY - h / 2, spots = [[0.118, 0.07, 0.8], [0.455, 0.09, -0.5], [0.44, 0.33, -2.2]]; this.bugs.forEach(({ b, i }) => { b.root.position.set(w * spots[i][0], bottom + h * spots[i][1], 17 - D + spots[i][2]); }); }
    // Behind: the forge itself, alive on the title, dark after a loss.
    view.time += dt; const lit = this.mode === 'lost' ? view.shown : [0, 1, 2].map(() => ({ live: true, cells: 3 }));
    view.forge.update(dt, view.time, lit, this.mode !== 'lost'); view.reactor.update(dt, view.time, this.mode === 'lost' ? 0 : 3, this.mode !== 'lost'); view.space.update(dt, view.time); view.rings.update(dt); view.flash.update(dt); view.orbs.update(dt); view.sparks.update(view.time, this.stage.camera.aspect);
    this.stage.scene.environmentIntensity = this.mode === 'lost' ? 0.5 : 0.62;
    if ((this.dust -= dt) < 0) { this.dust = this.mode === 'lost' ? 0.12 : 0.03; const { w } = this, warm = Math.random() < 0.6; view.sparks.add((Math.random() - 0.5) * w * 1.3, Math.random() * 3 - 0.5, 3 + Math.random() * 6, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 1.2, 0, warm ? 1.3 : 0.2, warm ? 0.6 : 0.9, warm ? 0.15 : 1.2, 2.2, 0.03, 0.4); }
  }
}

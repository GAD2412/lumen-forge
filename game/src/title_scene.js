// The pictures around a run: the title with its forged lettering, and the results, won or lost.
import * as T from '../vendor/three.min.js';
import { joint } from './part_kit.js';
import { KiloRobot } from './kilo_robot.js';
import { LivingStar } from './star_reactor.js';
import { ScarabModel, makeMarkers } from './foe_models.js';
import { BullModel, SIZE, dizzyStars } from './bull_bug.js';
import { BULL } from './forge_rules.js';

const K = 0.27; // stroke width of the lettering, for a letter 1 tall
const cut = (points, holes = []) => { const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))); s.holes = holes.map((h) => new T.Path(h.map(([x, y]) => new T.Vector2(x, y)))); return s; };

/** Our own lettering: heavy machined strokes with clipped corners, each letter drawn by hand in a box 1 tall. */
const LETTERS = {
  L: [0.66, [cut([[0, 0], [0.66, 0], [0.66, 0.2], [0.6, K], [K, K], [K, 1], [0.06, 1], [0, 0.94]])]],
  U: [0.78, [cut([[0, 1], [0, 0.18], [0.18, 0], [0.6, 0], [0.78, 0.18], [0.78, 1], [0.78 - K, 1], [0.78 - K, 0.33], [0.45, K], [0.33, K], [K, 0.33], [K, 1]])]],
  M: [1.0, [cut([[0, 0], [K, 0], [K, 0.52], [0.44, 0.2], [0.56, 0.2], [1 - K, 0.52], [1 - K, 0], [1, 0], [1, 0.94], [0.94, 1], [0.78, 1], [0.5, 0.6], [0.22, 1], [0.06, 1], [0, 0.94]])]],
  E: [0.68, [cut([[0, 0.06], [0.06, 0], [0.68, 0], [0.68, 0.19], [0.63, 0.24], [K, 0.24], [K, 0.385], [0.55, 0.385], [0.55, 0.56], [0.5, 0.61], [K, 0.61], [K, 0.76], [0.68, 0.76], [0.68, 0.95], [0.63, 1], [0, 1]])]],
  B: [0.76, [cut([[0, 0.06], [0.06, 0], [0.6, 0], [0.76, 0.16], [0.76, 0.42], [0.67, 0.51], [0.74, 0.58], [0.74, 0.84], [0.58, 1], [0.06, 1], [0, 0.94]], [[[K, 0.23], [K, 0.4], [0.47, 0.4], [0.51, 0.36], [0.51, 0.27], [0.47, 0.23]], [[K, 0.61], [K, 0.77], [0.45, 0.77], [0.49, 0.73], [0.49, 0.65], [0.45, 0.61]]])]],
  D: [0.8, [cut([[0, 0.06], [0.06, 0], [0.58, 0], [0.8, 0.22], [0.8, 0.78], [0.58, 1], [0.06, 1], [0, 0.94]], [[[K, 0.26], [K, 0.74], [0.46, 0.74], [0.54, 0.66], [0.54, 0.34], [0.46, 0.26]]])]],
  N: [0.8, [cut([[0, 0], [K, 0], [K, 0.56], [0.55, 0], [0.8, 0], [0.8, 1], [0.8 - K, 1], [0.8 - K, 0.44], [0.25, 1], [0.06, 1], [0, 0.94]])]],
  F: [0.68, [cut([[0, 0], [K, 0], [K, 0.36], [0.55, 0.36], [0.55, 0.55], [0.5, 0.6], [K, 0.6], [K, 0.75], [0.68, 0.75], [0.68, 0.95], [0.63, 1], [0.06, 1], [0, 0.94]])]],
  R: [0.78, [cut([[0, 0], [K, 0], [K, 0.3], [0.36, 0.3], [0.5, 0], [0.8, 0], [0.63, 0.35], [0.78, 0.5], [0.78, 0.82], [0.6, 1], [0.06, 1], [0, 0.94]], [[[K, 0.53], [K, 0.77], [0.47, 0.77], [0.52, 0.72], [0.52, 0.58], [0.47, 0.53]]])]],
  G: [0.8, [cut([[0.18, 0], [0.8, 0], [0.8, 0.56], [0.42, 0.56], [0.42, 0.36], [0.54, 0.36], [0.54, 0.24], [0.34, 0.24], [K, 0.32], [K, 0.68], [0.34, 0.76], [0.8, 0.76], [0.8, 0.94], [0.74, 1], [0.18, 1], [0, 0.82], [0, 0.18]])]],
};

/** The faces: hot metal cooling from top to bottom, with a thin bright line where the edge catches light. */
function faceMaterial(top, bottom) {
  return new T.ShaderMaterial({ uniforms: { uTop: { value: new T.Color(...top) }, uBottom: { value: new T.Color(...bottom) }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uBottom; uniform float uTime; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(uBottom, uTop, smoothstep(0.05, 0.85, h)); float glint = fract((vP.x * 0.35 + vP.y * 0.5) * 0.35 - uTime * 0.11); c += vec3(0.9,0.85,0.7) * smoothstep(0.035, 0.0, abs(glint - 0.5)); gl_FragColor = vec4(c, 1.0); }' });
}

export class Wordmark {
  constructor(m) {
    this.root = new T.Group();
    this.faces = [faceMaterial([1.0, 0.98, 0.9], [0.5, 0.8, 1.0]), faceMaterial([1.1, 0.86, 0.2], [1.05, 0.36, 0.03])];
    this.stars = []; const top = this.line('BUG', this.faces[0], m.cyanSoft, m), low = this.line('RODEO', this.faces[1], m.magentaSoft, m);
    this.width = low.width; const k = Math.min(1.7, (low.width * 0.89) / top.width); low.group.scale.x = 0.89; low.group.scale.y = 0.98; top.group.position.y = 1.12; top.group.scale.x = top.group.scale.y = k; this.height = 1.12 + k;
    this.low = low.group; this.root.add(top.group, low.group);
  }

  line(text, face, edge, m) {
    const group = new T.Group(); let x = 0;
    for (const ch of text) {
      if (ch === 'O') { // the O is the star itself, held in a brass ring
        const ring = joint(group, x + 0.5, 0.5, 0), g = new T.TorusGeometry(0.405, 0.095, 20, 72); g.scale(1, 1, 1.7); const hoop = new T.Mesh(g, m.brass); hoop.castShadow = true; ring.add(hoop);
        for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2, stud = new T.Mesh(new T.BoxGeometry(0.08, 0.13, 0.4), i % 2 ? m.graphite : m.brass); stud.position.set(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0); stud.rotation.z = a; ring.add(stud); }
        const star = new LivingStar(0.31, { corona: 4.4, rays: 12 }); ring.add(star.root); this.stars.push(star); x += 1.0 + 0.1; continue;
      }
      const [width, shapes] = LETTERS[ch], g = new T.ExtrudeGeometry(shapes, { depth: 0.26, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.05, bevelSegments: 4 }); g.translate(0, 0, -0.13);
      for (const [grow, back, skin] of [[0.075, -0.1, m.ink], [0.115, -0.2, edge]]) { const o = new T.ExtrudeGeometry(shapes.map((q) => new T.Shape(q.getPoints())), { depth: 0.02, bevelEnabled: true, bevelSize: grow, bevelThickness: 0.02, bevelSegments: 5 }); const rim = new T.Mesh(o, skin); rim.position.set(x, 0, back); group.add(rim); }
      const mesh = new T.Mesh(g, [face, edge]); mesh.position.x = x; mesh.castShadow = true; group.add(mesh); x += width + 0.1;
    }
    return { group, width: x - 0.1 };
  }

  update(time) { for (const f of this.faces) f.uniforms.uTime.value = time; for (const s of this.stars) s.update(time, 1); }
}

/** The sky of these pictures: rays of one saturated colour that turn slowly round the star. */
const BURST = `uniform float uTime; uniform float uAspect; uniform float uHeat; uniform vec3 uNear; uniform vec3 uFar; varying vec2 vUv; void main(){ vec2 p = (vUv - vec2(0.69, 0.6)) * vec2(uAspect, 1.0); float r = length(p), a = atan(p.y, p.x);
  float ray = smoothstep(-0.12, 0.12, sin(a * 11.0 + uTime * 0.12)); vec3 far = uFar * mix(0.58, 1.0, ray), near = uNear * mix(0.7, 1.0, ray);
  vec3 c = mix(near, far, smoothstep(0.1, 0.85, r)); c += uNear * exp(-r * r * 7.0) * 0.9 * uHeat; c *= 1.0 - 0.35 * smoothstep(0.35, 0.0, vUv.y); gl_FragColor = vec4(c, 1.0); }`;

const THREAD = `uniform float uTime; uniform float uHead; varying vec2 vUv; varying float vF; void main(){ float core = smoothstep(0.55, 0.95, vF), flow = 0.75 + 0.25 * sin(vUv.x * 90.0 - uTime * 14.0); float on = step(vUv.x, uHead); gl_FragColor = vec4((vec3(0.06,0.8,1.2) * flow + vec3(1.5,1.7,1.8) * core) * on, 1.0); }`;

/** A glowing plasma thread through the given points. */
function thread(points, radius) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal'), g = new T.TubeGeometry(curve, 260, radius, 10);
  const m = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uHead: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.0); vF = max(0.0, dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: THREAD });
  return { mesh: new T.Mesh(g, m), curve, uniforms: m.uniforms };
}

/**
 * The pictures around a run. `eye`, `look`: the camera. `near`, `far`: the sky. `kilo`: x, y, z, size, turn. `bull`: x, y, z,
 * size, turn. `bugs`: x, z, turn, size.
 */
const STAGES = {
  // He runs for his life, still swinging the line round the bugs, with the bull's breath on his neck.
  title: {
    eye: [0, 2.7, 12.4], look: [0, 2.35, 0], near: [0.02, 0.26, 0.78], far: [0.07, 0.02, 0.34], kilo: [0.8, 0.0, 2.7, 0.9, 0.12], bull: [2.75, 0.95, -1.2, 2.25, -0.2], state: 'charge',
    bugs: [[2.9, 1.3, -0.3, 0.86], [2.3, 2.2, 0.15, 0.86], [3.35, 2.3, -0.5, 0.86]],
  },
  lost: {
    eye: [-2.4, 3.1, 12.4], look: [-2.4, 2.25, 0], near: [0.85, 0.07, 0.12], far: [0.16, 0.02, 0.2], kilo: [0, 0, 0, 1.12, -0.12], bull: [0.35, -0.5, 0, 1.8, -0.12], state: 'stalk',
    bugs: [[-1.5, 3.1, 0.95, 0.62], [1.75, 3.2, -0.75, 0.66]],
  },
  won: {
    eye: [-2.6, 3.4, 13.3], look: [-2.6, 2.62, 0], near: [1.1, 0.62, 0.12], far: [0.42, 0.06, 0.34], kilo: [0.3, 2.62, 0.1, 1.05, -0.24], bull: [0.35, -0.35, 0, 1.75, -0.3], state: 'stalk',
    bugs: [[-1.6, 3.2, 0.95, 0.66], [2.2, 3.3, -0.75, 0.7]],
  },
};
STAGES.held = { ...STAGES.won, eye: [-2.4, 3.1, 12.4], look: [-2.4, 2.3, 0], near: [0.16, 0.2, 0.55], far: [0.05, 0.06, 0.3], kilo: [-0.5, 0.05, 2.6, 1.15, 0.1], bull: [1.5, -0.1, -1.6, 1.7, -0.5], bugs: [] }; // the minute is up and he is still wild

const HORN = new T.Vector3(0, 0.32, 0.12); // where he hangs, limp, between the horns

export class TitleScene {
  constructor(view) {
    this.view = view; this.stage = view.stage; const m = view.mats;
    this.root = new T.Group(); this.stage.scene.add(this.root); this.root.visible = false;
    this.hero = new KiloRobot(m); this.root.add(this.hero.root); this.sore = dizzyStars(this.hero.skull, m, 0.62); this.sore.position.y = 0.55;
    this.word = new Wordmark(m); this.rig = new T.Group(); this.rig.add(this.word.root); this.root.add(this.rig); // the lettering hangs before the camera
    const marks = makeMarkers(); this.bugs = STAGES.title.bugs.map(() => { const b = new ScarabModel(m, marks); b.held = true; this.root.add(b.root); return b; });
    this.bull = new BullModel(m); this.root.add(this.bull.root);
    this.backdrop = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { uTime: { value: 0 }, uAspect: { value: 1.6 }, uHeat: { value: 1 }, uNear: { value: new T.Vector3() }, uFar: { value: new T.Vector3() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 1.0, 1.0); }', fragmentShader: BURST })); this.backdrop.renderOrder = -10; this.backdrop.frustumCulled = false; this.root.add(this.backdrop);
    this.warm = new T.PointLight(0xfff0dc, 0, 30, 1.2); this.root.add(this.warm);
    this.time = 0; this.mode = null; this.dust = 0; this.point = new T.Vector3();
  }

  /** Enter 'title', 'won', 'held' or 'lost', or nothing for play. */
  show(mode) {
    const { view } = this; this.mode = mode; this.root.visible = Boolean(mode); view.space.place(mode ? 'title' : 'play');
    view.arena.visible = view.space.root.visible = !mode; view.kilo.root.visible = view.halo.visible = view.shadow.visible = !mode;
    if (!mode) { this.stage.camera.fov = 24; this.stage.camera.updateProjectionMatrix(); this.stage.bloom.strength = 0.24; return; }
    this.stage.bloom.strength = 0.07; view.orbs.clear(); view.cast.clear(); this.stage.scene.environmentIntensity = 0.62;
    const sky = this.backdrop.material.uniforms; sky.uNear.value.set(...STAGES[mode].near); sky.uFar.value.set(...STAGES[mode].far); sky.uHeat.value = mode === 'held' ? 0.2 : 1;
    this.hero.resetPose(); this.word.root.visible = mode === 'title'; this.sore.visible = mode === 'lost';
    this.layout();
  }

  /** Places everything from the window's shape, so nothing important is ever cropped. */
  layout() {
    const { camera } = this.stage, { hero, word } = this, c = STAGES[this.mode], back = Math.max(1, 1.6 / camera.aspect);
    camera.fov = 30; camera.updateProjectionMatrix(); camera.position.set(...c.eye).multiplyScalar(back); camera.lookAt(...c.look); camera.updateMatrixWorld();
    const D = 9, h = 2 * D * Math.tan(Math.PI / 12), w = this.w = h * camera.aspect, fit = Math.min(w, h * 1.6), size = (fit * 0.43) / word.width; // sized like the interface, by the shorter fit
    this.rig.position.copy(camera.position); this.rig.quaternion.copy(camera.quaternion);
    word.root.scale.setScalar(size); word.root.position.set(-w / 2 + 0.055 * fit, h * 0.355 - size * word.height, -D); word.root.rotation.set(0.02, 0.06, 0);
    const [x, y, z, k, turn] = c.kilo; hero.root.scale.setScalar(k); hero.root.position.set(x, y, z); hero.root.rotation.set(0, turn, 0); this.warm.position.set(1, 3.4, 6); this.warm.intensity = 9;
    this.bugs.forEach((b, i) => { b.root.visible = i < c.bugs.length; if (b.root.visible) b.root.scale.setScalar(c.bugs[i][3]); });
    this.pose(0); this.tie(c);
  }

  /** On the title the line runs from KILO's fist, over his head and round the bugs. */
  tie(c) {
    if (this.line) { this.root.remove(this.line.mesh); this.line.mesh.geometry.dispose(); this.line.mesh.material.dispose(); this.line = null; }
    if (this.mode !== 'title') return;
    this.hero.root.updateMatrixWorld(true); const hand = this.hero.arms[0].hand.getWorldPosition(new T.Vector3()), n = c.bugs.length, cx = c.bugs.reduce((a, b) => a + b[0], 0) / n, cz = c.bugs.reduce((a, b) => a + b[1], 0) / n;
    const ring = Array.from({ length: 41 }, (_, i) => { const a = -2.4 + (i / 38) * Math.PI * 2; return [cx + Math.cos(a) * 1.5, 0.1 + 0.02 * Math.sin(a * 3), cz + Math.sin(a) * 1.15]; });
    this.line = thread([[hand.x, hand.y, hand.z], [hand.x + 0.4, hand.y + 0.1, hand.z + 0.1], [hand.x + 0.65, hand.y - 0.7, hand.z + 0.1], ...ring], 0.09); this.root.add(this.line.mesh);
  }

  /** Everybody's pose at this moment. */
  pose(dt) {
    const t = this.time, { hero, bull, mode } = this, c = STAGES[mode], [bx, by, bz, size, turn] = c.bull, buck = Math.abs(Math.sin(t * 5.2));
    bull.root.visible = true; bull.place({ x: bx, z: bz, vx: 0, vz: 0, face: turn, aim: 0, state: c.state, clock: 1, ropes: mode === 'won' ? 1 : BULL.ropes }, t); bull.lane.visible = bull.ring.visible = false; bull.root.position.y = by; bull.root.scale.setScalar(size / SIZE);
    if (mode === 'title') hero.poseFlee(dt);
    else if (mode === 'won') { hero.poseRide(dt, 'happy'); hero.root.position.y = c.kilo[1] + buck * 0.12; bull.root.position.y = by + buck * 0.12; }
    else if (mode === 'held') { hero.pose.yaw = 0; hero.run(dt, { vx: 0, vz: 0 }); hero.root.rotation.y = c.kilo[4]; hero.setMood('tired'); }
    else { hero.poseHung(dt); bull.root.updateMatrixWorld(true); bull.head.localToWorld(this.point.copy(HORN)); hero.root.position.copy(this.point); this.sore.rotation.y = t * 3; }
    c.bugs.forEach(([x, z, face], i) => { const b = this.bugs[i]; b.size = 1; b.place({ x, z, vx: 1.4, vz: 1.4, face: face + Math.sin(t * 2.4 + i * 2) * 0.12, age: 9, stun: 0, seed: i / 5, scare: 1 }, t); b.ring.visible = false; b.body.position.y = Math.max(0, Math.sin(t * 7 + i * 1.9)) * 0.16; });
  }

  update(dt) {
    this.time += dt; const t = this.time, { view, mode } = this, sky = this.backdrop.material.uniforms; sky.uTime.value = t; sky.uAspect.value = this.stage.camera.aspect;
    this.pose(dt); if (this.line) this.line.uniforms.uTime.value = t; if (mode === 'title') this.word.update(t);
    view.time += dt; view.rings.update(dt); view.sparks.update(view.time, this.stage.camera.aspect);
    if ((this.dust -= dt) > 0) return; this.dust = 0.03; const { w } = this, n = this.bull.nose();
    view.sparks.add((Math.random() - 0.5) * w * 1.3, Math.random() * 3 - 0.5, 1 + Math.random() * 5, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 1.2, 0, 1.3, 0.6, 0.15, 2.2, 0.03, 0.4);
    if (mode !== 'won') for (const s of [1, -1]) view.sparks.add(n.x + s * 0.3, n.y, n.z, s * 1.8, 0.5, 1, 0.75, 0.8, 0.95, 0.5, 0.22);
  }
}

// The pictures around a run: the title with its forged LUMEN FORGE lettering, and the results, won or lost.
import * as T from '../vendor/three.min.js';
import { Kit, ball, joint } from './part_kit.js';
import { KiloRobot } from './kilo_robot.js';
import { HeroStar, LivingStar } from './star_reactor.js';
import { ScarabModel, StingerModel, makeMarkers } from './foe_models.js';
import { GATE } from './forge_rules.js';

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
    this.faces = [faceMaterial([1.0, 0.98, 0.9], [0.5, 0.8, 1.0]), faceMaterial([1.0, 0.74, 0.2], [0.98, 0.3, 0.03])];
    this.stars = []; const top = this.line('BUG', this.faces[0], m.cyanSoft, m), low = this.line('RODEO', this.faces[1], m.magentaSoft, m);
    this.width = low.width; low.group.scale.x = low.group.scale.y = 0.89; top.group.position.y = 1.03; top.group.scale.x = top.group.scale.y = 1.7;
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
  vec3 c = mix(near, far, smoothstep(0.1, 0.85, r)); c += vec3(1.0,0.42,0.08) * exp(-r * r * 9.0) * 0.8 * uHeat; c *= 1.0 - 0.35 * smoothstep(0.35, 0.0, vUv.y); gl_FragColor = vec4(c, 1.0); }`;

const THREAD = `uniform float uTime; uniform float uHead; varying vec2 vUv; varying float vF; void main(){ float core = smoothstep(0.55, 0.95, vF), flow = 0.75 + 0.25 * sin(vUv.x * 90.0 - uTime * 14.0); float on = step(vUv.x, uHead); gl_FragColor = vec4((vec3(0.06,0.8,1.2) * flow + vec3(1.5,1.7,1.8) * core) * on, 1.0); }`;

/** A glowing plasma thread through the given points. */
function thread(points, radius) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal'), g = new T.TubeGeometry(curve, 260, radius, 10);
  const m = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uHead: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.0); vF = max(0.0, dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: THREAD });
  return { mesh: new T.Mesh(g, m), curve, uniforms: m.uniforms };
}

/**
 * The three pictures around a run, all staged in the forge itself: KILO rides a giant bug, the stingers rope KILO, or
 * the star burns. `eye`, `look`: the camera. `kilo`: x, z, size, turn, height. `bugs`: x, z, turn, size. `mount`: the bug
 * he rides: x, z, size, turn, height.
 */
const STAGES = {
  title: {
    eye: [0, 2.35, 12.4], look: [0, 2.35, 0], near: [0.36, 0.05, 0.62], far: [0.08, 0.05, 0.5], sky: [2.6, 3.3, -9, 1.5], kilo: [2.62, -0.55, 1.2, -0.2, 1.62], live: [], mount: [2.62, 0, 3.2, -0.28, -0.42],
    bugs: [],
    threat: [-0.24, 0.62, 2.2, 0.62, 0.98], // the stinger that flies at KILO: x, y, z, turn, size
  },
  lost: {
    near: [0.78, 0.07, 0.36], far: [0.17, 0.03, 0.36], eye: [-2.4, 3.9, 12.4], look: [-2.4, 1.55, 0], sky: [5.6, 5.6, -26, 2.3], kilo: [0.24, 1.6, 1.34, -0.24], live: [],
    bugs: [[-1.5, 3.3, 0.95, 0.82], [1.1, 3.35, -0.75, 0.72], [-0.1, 3.75, 0.05, 0.6], [-1.75, 1.3, 0.7, 0.66], [0, 0, -0.1, 0.6]], // the last one sits on his head
  },
  won: {
    near: [0.08, 0.42, 0.95], far: [0.05, 0.09, 0.5], eye: [-2.4, 3.9, 12.4], look: [-2.4, 1.75, 0], sky: [5.2, 5.4, -26, 2.4], kilo: [0.34, 1.6, 1.26, -0.24], live: [0, 1, 2],
    bugs: [[-1.5, 3.2, 0.95, 0.66], [1.1, 3.3, -0.75, 0.7], [-0.25, 3.7, 0.1, 0.62], [-1.75, 1.3, 0.8, 0.6], [2.2, 1.2, -0.8, 0.6]],
  },
};

STAGES.held = { ...STAGES.won, near: [0.16, 0.2, 0.55], far: [0.05, 0.06, 0.3], live: [] }; // the minute is up and the star is still dark: KILO stands there without it

export class TitleScene {
  constructor(view) {
    this.view = view; this.stage = view.stage; const m = view.mats;
    this.root = new T.Group(); this.stage.scene.add(this.root); this.root.visible = false;
    this.hero = new KiloRobot(m); this.root.add(this.hero.root);
    this.word = new Wordmark(m); this.rig = new T.Group(); this.rig.add(this.word.root); this.root.add(this.rig); // the lettering hangs before the camera
    this.star = new HeroStar(m, 2.2); this.root.add(this.star.root);
    this.prize = new LivingStar(0.25, { corona: 8.5, rays: 12, gain: 1.35, haze: 1.1 }); this.root.add(this.prize.root);
    const marks = makeMarkers(); this.bugs = STAGES.won.bugs.map(() => { const b = new ScarabModel(m, marks); this.root.add(b.root); return b; });
    this.mount = new ScarabModel(m, marks); this.mount.size = 1; this.root.add(this.mount.root); const mouth = new Kit(); // it screams
    mouth.add(m.ink, ball(0.115, 24, 16), { p: [0, 0.255, 0.735], s: [1.15, 1, 0.5] }).add(m.magenta, ball(0.07, 18, 12), { p: [0, 0.2, 0.765], s: [1.15, 0.6, 0.5] }); mouth.into(this.mount.body);
    const { eyes } = this.mount, white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, emissive: 0xcfd8ff, emissiveIntensity: 0.32 }), pupils = new Kit(); // terror: wide white eyes and pin-sharp pupils
    eyes.traverse((o) => { if (o.material === m.lampEye) o.material = white; else if (o.material) o.visible = false; });
    for (const q of [1, -1]) pupils.add(m.ink, ball(0.056, 20, 14), { p: [q * 0.158, 0.022, 0.12], s: [1, 1.1, 0.4] }).add(m.white, ball(0.017, 12, 8), { p: [q * 0.158 - 0.018, 0.046, 0.141], s: [1, 1, 0.4] }); pupils.into(eyes);
    this.threat = new StingerModel(m, marks); this.threat.sign.removeFromParent(); const lamp = new T.PointLight(0xffd0b0, 9, 2.6, 1.6); lamp.position.set(-0.3, 1.6, 1.6); this.threat.body.add(lamp); this.root.add(this.threat.root);
    this.backdrop = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { uTime: { value: 0 }, uAspect: { value: 1.6 }, uHeat: { value: 1 }, uNear: { value: new T.Vector3() }, uFar: { value: new T.Vector3() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 1.0, 1.0); }', fragmentShader: BURST })); this.backdrop.renderOrder = -10; this.backdrop.frustumCulled = false; this.root.add(this.backdrop);
    this.warm = new T.PointLight(0xff6a9a, 0, 30, 1.2); this.root.add(this.warm);
    this.time = 0; this.mode = null; this.heat = 1; this.dust = 0;
  }

  /** Enter 'title', 'won', 'held' or 'lost', or nothing for play. */
  show(mode) {
    const { view } = this; this.mode = mode; this.root.visible = Boolean(mode); view.space.place(mode ? 'title' : 'play');
    view.arena.visible = view.space.root.visible = true;
    if (!mode) { this.stage.camera.fov = 24; this.stage.camera.updateProjectionMatrix(); view.kilo.root.visible = view.halo.visible = view.shadow.visible = true; this.stage.bloom.strength = 0.24; return; }
    this.stage.bloom.strength = 0.16;
    view.kilo.root.visible = view.halo.visible = view.shadow.visible = false; view.trail.floor.mesh.visible = view.trail.curtain.mesh.visible = false; view.eclipse.root.visible = false; view.marks.show(null, 0); view.ties.show(null, null, 0); view.edge.show(null, 0); view.flash.promise(null); view.orbs.clear(); view.cast.clear();
    this.hero.resetPose(); const title = mode === 'title'; this.word.root.visible = this.mount.root.visible = this.threat.root.visible = title; const sky = this.backdrop.material.uniforms; sky.uNear.value.set(...STAGES[mode].near); sky.uFar.value.set(...STAGES[mode].far); view.arena.visible = view.space.root.visible = false; this.prize.root.visible = mode === 'won'; this.star.root.visible = !title; this.star.rings.forEach(({ g }) => { g.visible = false; });
    this.layout();
  }

  lit(i) { const live = STAGES[this.mode].live.includes(i); return { live, cells: live ? GATE.cells : i, full: 1 }; }

  /** Places everything from the window's shape, so nothing important is ever cropped. */
  layout() {
    const { camera } = this.stage, { hero, word, star } = this, c = STAGES[this.mode], back = Math.max(1, 1.6 / camera.aspect);
    camera.fov = 30; camera.updateProjectionMatrix(); camera.position.set(...c.eye).multiplyScalar(back); camera.lookAt(...c.look); camera.updateMatrixWorld();
    const D = 9, h = this.h = 2 * D * Math.tan(Math.PI / 12), w = this.w = h * camera.aspect, fit = Math.min(w, h * 1.6), size = (fit * 0.455) / word.width; // sized like the interface, by the shorter fit
    this.rig.position.copy(camera.position); this.rig.quaternion.copy(camera.quaternion);
    word.root.scale.setScalar(size); word.root.position.set(-w / 2 + 0.065 * fit, h * 0.378 - size * 2.71, -D); word.root.rotation.set(0.02, 0.06, 0);
    const [x, z, k, turn, y = 0.05] = c.kilo; hero.root.scale.setScalar(k); hero.root.position.set(x, y, z); hero.root.rotation.set(0, turn, 0);
    star.root.position.set(...c.sky.slice(0, 3)); star.root.scale.setScalar(c.sky[3]); this.warm.position.set(3, 4, -3);
    this.bugs.forEach((b, i) => { b.root.visible = i < c.bugs.length; if (b.root.visible) b.root.scale.setScalar(c.bugs[i][3]); });
    this.tie(c);
  }

  /** The line. On the title it runs from KILO's fist round the bug he has caught; after a loss it is wound round him. */
  tie(c) {
    if (this.line) { this.root.remove(this.line.mesh); this.line.mesh.geometry.dispose(); this.line.mesh.material.dispose(); this.line = null; }
    const { hero } = this, V = () => new T.Vector3();
    if (this.mode === 'title') {
      hero.poseRide(0); hero.root.updateMatrixWorld(true); const [x, z, k] = c.mount, hand = hero.arms[0].hand.getWorldPosition(V());
      const ring = Array.from({ length: 41 }, (_, i) => { const a = 1.25 + (i / 38) * Math.PI * 2; return [x + 0.1 + Math.cos(a) * 1.02 * k, 0.12 - 0.02 * i / 40, z + 0.5 + Math.sin(a) * 0.86 * k]; });
      this.line = thread([[hand.x, hand.y, hand.z], [hand.x + 0.1, hand.y - 0.5, hand.z + 1.2], [ring[0][0] - 0.2, 1.1, ring[0][2] - 0.3], ...ring], 0.075);
    } else if (this.mode === 'lost') {
      hero.poseTied(0); hero.root.updateMatrixWorld(true); const o = hero.torso.getWorldPosition(V()), k = c.kilo[2], [bx, bz] = c.bugs[0], turns = 3.5, coils = Array.from({ length: 50 }, (_, i) => { const t = i / 49, a = 1.9 + t * turns * Math.PI * 2; return [o.x + Math.cos(a) * 0.86 * k, o.y + (0.3 - 0.62 * t + 0.05 * Math.sin(a * 2)) * k, o.z + Math.sin(a) * 0.66 * k]; }), E = coils.at(-1);
      this.line = thread([...coils, ...[0.35, 0.7].map((q) => [E[0] + (bx + 0.5 - E[0]) * q, E[1] + (0.42 - E[1]) * q, E[2] + (bz - E[2]) * q]), [bx + 0.5, 0.42, bz], [bx + 0.1, 0.5, bz + 0.1]], 0.05);
    }
    if (this.line) this.root.add(this.line.mesh);
  }

  update(dt) {
    this.time += dt; const t = this.time, { hero, view, mode } = this, c = STAGES[mode];
    this.heat += ((mode === 'lost' || mode === 'held' ? 0.12 : 1) - this.heat) * (1 - Math.exp(-dt * 3)); this.star.update(t, this.heat); this.warm.intensity = 16 * this.heat;
    if (this.line) this.line.uniforms.uTime.value = t; const sky = this.backdrop.material.uniforms; sky.uTime.value = t; sky.uAspect.value = this.stage.camera.aspect; sky.uHeat.value = this.heat;
    if (mode === 'title') {
      const [x, z, size, turn, y] = c.mount, buck = Math.sin(t * 5.2), { mount } = this; mount.held = true; mount.size = size;
      mount.place({ kind: 'scarab', x, z, vx: 2, vz: 2, face: turn, age: 9, stun: 0, seed: 0.4 }, t); mount.ring.visible = false; mount.root.position.y = y; mount.body.position.y = 0.12 + 0.1 * buck; mount.body.rotation.z = 0.05 * Math.sin(t * 2.6); hero.root.position.y = c.kilo[4] + 0.12 + 0.1 * buck;
      const [sx, sy, sz, face, big] = c.threat, { threat } = this, jab = Math.max(0, Math.sin(t * 1.7)) ** 3; threat.size = big; // it darts at him and draws back
      threat.place({ kind: 'stinger', x: sx + jab * 0.2, z: sz, vx: 0, vz: 0, face, aim: face, age: 9, stun: 0, seed: 0.3, state: 'roam', clock: 0 }, t); threat.root.position.y = sy; threat.root.rotation.z = 0.27; threat.ring.visible = threat.aim.visible = false;
      this.word.update(t); hero.poseRide(dt);
    } else if (mode === 'won') { hero.poseVictory(dt); hero.arms[1].hand.getWorldPosition(this.prize.root.position); this.prize.root.position.y += 0.5; this.prize.root.position.z += 0.1; this.prize.update(t * 1.6, 1); } else if (mode === 'held') { hero.pose.yaw = 0; hero.run(dt, { vx: 0, vz: 0 }); hero.root.rotation.y = c.kilo[3]; hero.setMood('tired'); } else hero.poseTied(dt);
    c.bugs.forEach(([x, z, face], i) => {
      const b = this.bugs[i]; b.size = 1; b.place({ kind: 'scarab', x, z, vx: 1.4, vz: 1.4, face: face + Math.sin(t * 2.4 + i * 2) * 0.12, age: 9, stun: 0, seed: i / 5 }, t);
      if (mode === 'lost' && i === 4) hero.skull.localToWorld(b.root.position.set(0.24, 0.66, 0.1));
      b.ring.visible = false; b.body.position.y = Math.max(0, Math.sin(t * 7 + i * 1.9)) * (mode === 'lost' ? 0.1 : 0.16);
    });
    // Behind: the forge itself, awake on the title and after a win, dark after a loss.
    view.time += dt; const lost = mode === 'lost' || mode === 'held';
    view.forge.update(dt, view.time, lost ? view.shown : [0, 1, 2].map((i) => this.lit(i)), { ignited: mode === 'won' }); view.reactor.update(dt, view.time, lost ? 0 : c.live.length, false); view.space.update(dt, view.time); view.rings.update(dt); view.flash.update(dt); view.orbs.update(dt); view.sparks.update(view.time, this.stage.camera.aspect);
    this.stage.scene.environmentIntensity = lost ? 0.5 : 0.62;
    if ((this.dust -= dt) < 0) { this.dust = lost ? 0.12 : 0.03; const { w } = this, warm = Math.random() < 0.6; view.sparks.add((Math.random() - 0.5) * w * 1.3, Math.random() * 3 - 0.5, 1 + Math.random() * 5, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 1.2, 0, warm ? 1.3 : 0.2, warm ? 0.6 : 0.9, warm ? 0.15 : 1.2, 2.2, 0.03, 0.4); }
  }
}

// The pictures around a run: the title with its forged LUMEN FORGE lettering, and the results, won or lost.
import * as T from '../vendor/three.min.js';
import { Kit, joint } from './part_kit.js';
import { KiloRobot } from './kilo_robot.js';
import { HeroStar, LivingStar } from './star_reactor.js';
import { ScarabModel, StingerModel, makeMarkers } from './foe_models.js';
import { RELAY } from './forge_rules.js';
import { RELAY_INK } from './relay_machines.js';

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
    const top = this.line('LUMEN', this.faces[0], m.cyanSoft, m), low = this.line('FORGE', this.faces[1], m.magentaSoft, m);
    top.group.position.y = 1.13; low.group.scale.x = low.group.scale.y = top.width / low.width; low.group.position.y = 1 - top.width / low.width; this.width = top.width;
    this.low = low.group; this.root.add(top.group, low.group);
  }

  line(text, face, edge, m) {
    const group = new T.Group(); let x = 0;
    for (const ch of text) {
      if (ch === 'O') { // the O is the star itself, held in a brass ring
        const ring = joint(group, x + 0.5, 0.5, 0), g = new T.TorusGeometry(0.405, 0.095, 20, 72); g.scale(1, 1, 1.7); const hoop = new T.Mesh(g, m.brass); hoop.castShadow = true; ring.add(hoop);
        for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2, stud = new T.Mesh(new T.BoxGeometry(0.08, 0.13, 0.4), i % 2 ? m.graphite : m.brass); stud.position.set(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0); stud.rotation.z = a; ring.add(stud); }
        this.star = new LivingStar(0.31, { corona: 4.4, rays: 12 }); ring.add(this.star.root); x += 1.0 + 0.1; continue;
      }
      const [width, shapes] = LETTERS[ch], g = new T.ExtrudeGeometry(shapes, { depth: 0.26, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.05, bevelSegments: 4 }); g.translate(0, 0, -0.13);
      const mesh = new T.Mesh(g, [face, edge]); mesh.position.x = x; mesh.castShadow = true; group.add(mesh); x += width + 0.1;
    }
    return { group, width: x - 0.1 };
  }

  update(time) { for (const f of this.faces) f.uniforms.uTime.value = time; this.star.update(time, 1); }
}

const SPARK = new T.Color(0.5, 1.5, 1.8);
const THREAD = `uniform float uTime; uniform float uHead; varying vec2 vUv; varying float vF; void main(){ float core = smoothstep(0.55, 0.95, vF), flow = 0.75 + 0.25 * sin(vUv.x * 90.0 - uTime * 14.0); float on = step(vUv.x, uHead); gl_FragColor = vec4((vec3(0.06,0.8,1.2) * flow + vec3(1.5,1.7,1.8) * core) * on, 1.0); }`;

/** A glowing plasma thread through the given points. */
function thread(points, radius) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal'), g = new T.TubeGeometry(curve, 260, radius, 10);
  const m = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uHead: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.0); vF = max(0.0, dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: THREAD });
  return { mesh: new T.Mesh(g, m), curve, uniforms: m.uniforms };
}

/**
 * The three pictures around a run, all staged in the forge itself: KILO ropes the scarabs, the scarabs rope KILO, or the
 * star burns. `eye`, `look`: the camera. `kilo`: x, z, size, turn. `bugs`: x, z, turn, size, height. `threat`: the stinger
 * diving at him from behind his catch: x, y, z, turn, size.
 */
const STAGES = {
  title: {
    eye: [-1.6, 4.7, 12.4], look: [-1.6, 1.3, 0], sky: [5.4, 4.4, -26, 2.2], kilo: [1.36, 1.9, 1.3, -0.62], loop: [-0.96, 3.15, 1.62, 1.34], live: [1], threat: [-0.8, 0.35, 0.9, 0.7, 1.2],
    bugs: [[-1.55, 3.62, 0.35, 0.8], [-0.35, 3.78, -0.12, 0.9], [-1.05, 2.75, 0.15, 0.8], [0.04, 2.75, -0.3, 0.78], [-1.88, 2.65, 0.5, 0.66]],
  },
  lost: {
    eye: [-2.4, 3.9, 12.4], look: [-2.4, 1.55, 0], sky: [5.6, 5.6, -26, 2.3], kilo: [0.24, 1.6, 1.34, -0.24], live: [],
    bugs: [[-1.5, 3.3, 0.95, 0.82], [1.1, 3.35, -0.75, 0.72], [-0.1, 3.75, 0.05, 0.6], [-1.75, 1.3, 0.7, 0.66], [0, 0, -0.1, 0.6]], // the last one sits on his head
  },
  won: {
    eye: [-2.4, 3.9, 12.4], look: [-2.4, 1.75, 0], sky: [5.2, 5.4, -26, 2.4], kilo: [0.34, 1.6, 1.26, -0.24], live: [0, 1, 2],
    bugs: [[-1.5, 3.2, 0.95, 0.66], [1.1, 3.3, -0.75, 0.7], [-0.25, 3.7, 0.1, 0.62], [-1.75, 1.3, 0.8, 0.6], [2.2, 1.2, -0.8, 0.6]],
  },
};

STAGES.held = { ...STAGES.won, live: [] }; // the minute is up and the star is still dark: KILO stands there without it

export class TitleScene {
  constructor(view) {
    this.view = view; this.stage = view.stage; const m = view.mats;
    this.root = new T.Group(); this.stage.scene.add(this.root); this.root.visible = false;
    this.hero = new KiloRobot(m); this.root.add(this.hero.root);
    this.word = new Wordmark(m); this.rig = new T.Group(); this.rig.add(this.word.root); this.root.add(this.rig); // the lettering hangs before the camera
    this.star = new HeroStar(m, 2.2); this.root.add(this.star.root);
    this.prize = new LivingStar(0.25, { corona: 8.5, rays: 12, gain: 1.35, haze: 1.1 }); this.root.add(this.prize.root);
    const marks = makeMarkers(); this.bugs = STAGES.title.bugs.map(() => { const b = new ScarabModel(m, marks); this.root.add(b.root); return b; });
    this.threat = new StingerModel(m, marks); this.root.add(this.threat.root);
    this.warm = new T.PointLight(0xff6a9a, 0, 30, 1.2); this.root.add(this.warm);
    this.floor = new T.MeshBasicMaterial({ color: new T.Color(0.1, 0.85, 0.5), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false });
    this.time = 0; this.mode = null; this.heat = 1; this.dust = 0; this.next = 0;
  }

  /** Enter 'title', 'won', 'held' or 'lost', or nothing for play. */
  show(mode) {
    const { view } = this; this.mode = mode; this.root.visible = Boolean(mode); view.space.place(mode ? 'title' : 'play');
    if (!mode) { this.stage.camera.fov = 24; this.stage.camera.updateProjectionMatrix(); view.kilo.root.visible = view.halo.visible = view.shadow.visible = true; this.stage.bloom.strength = 0.24; view.forge.relays.forEach((r) => { r.badge.visible = true; }); return; }
    this.stage.bloom.strength = mode === 'title' ? 0.24 : 0.16; view.forge.relays.forEach((r) => { r.badge.visible = false; });
    view.kilo.root.visible = view.halo.visible = view.shadow.visible = false; view.trail.floor.mesh.visible = view.trail.curtain.mesh.visible = false; view.eclipse.root.visible = false; view.marks.show(null, 0); view.fields.show([], 0, 0); view.ties.show(null, null, 0); view.edge.show(null, 0); view.flash.promise(null); view.orbs.clear(); view.cast.clear();
    this.hero.resetPose(); this.word.root.visible = this.threat.root.visible = mode === 'title'; this.prize.root.visible = mode === 'won';
    if (mode === 'title') view.forge.snap([0, 1, 2].map((i) => this.lit(i)));
    this.layout();
  }

  lit(i) { const live = STAGES[this.mode].live.includes(i); return { live, cells: live ? RELAY.cells : i, charge: 1 }; }

  /** Places everything from the window's shape, so nothing important is ever cropped. */
  layout() {
    const { camera } = this.stage, { hero, word, star } = this, c = STAGES[this.mode], back = Math.max(1, 1.6 / camera.aspect);
    camera.fov = 30; camera.updateProjectionMatrix(); camera.position.set(...c.eye).multiplyScalar(back); camera.lookAt(...c.look); camera.updateMatrixWorld();
    const D = 9, h = this.h = 2 * D * Math.tan(Math.PI / 12), w = this.w = h * camera.aspect, fit = Math.min(w, h * 1.6), size = (fit * 0.455) / word.width; // sized like the interface, by the shorter fit
    this.rig.position.copy(camera.position); this.rig.quaternion.copy(camera.quaternion);
    word.root.scale.setScalar(size); word.root.position.set(-w / 2 + 0.065 * fit, h * 0.452 - size * 2.13, -D); word.root.rotation.set(0.02, 0.06, 0);
    const [x, z, k, turn] = c.kilo; hero.root.scale.setScalar(k); hero.root.position.set(x, 0.05, z); hero.root.rotation.set(0, turn, 0);
    star.root.position.set(...c.sky.slice(0, 3)); star.root.scale.setScalar(c.sky[3]); this.warm.position.set(3, 4, -3);
    this.bugs.forEach((b, i) => b.root.scale.setScalar(c.bugs[i][3]));
    this.tie(c);
  }

  /** The line. On the title it runs from both hands to the floor and once round the catch; after a loss, round KILO. */
  tie(c) {
    if (this.line) { this.root.remove(this.line.mesh, this.catch); this.line.mesh.geometry.dispose(); this.line.mesh.material.dispose(); this.catch?.geometry.dispose(); this.line = this.catch = null; }
    const { hero } = this, V = () => new T.Vector3();
    if (this.mode === 'title') {
      const [cx, cz, rx, rz] = c.loop, ring = Array.from({ length: 29 }, (_, i) => { const a = -0.35 - (i / 28) * Math.PI * 2; return [cx + Math.cos(a) * rx, 0.22, cz + Math.sin(a) * rz]; }), K = ring[0];
      hero.poseHaul(0); hero.root.updateMatrixWorld(true); const A = hero.arms[0].hand.getWorldPosition(V()), B = this.grip = hero.arms[1].hand.getWorldPosition(V());
      this.line = thread([[A.x, A.y, A.z], [B.x, B.y, B.z], ...[0.25, 0.5, 0.75].map((k) => [B.x + (K[0] - B.x) * k, B.y + (K[1] - B.y) * k, B.z + (K[2] - B.z) * k]), ...ring], 0.075); // straight to the floor: it is under tension
      this.catch = new T.Mesh(new T.ShapeGeometry(new T.Shape(ring.slice(0, -1).map(([x, , z]) => new T.Vector2(x, -z)))).rotateX(-Math.PI / 2), this.floor); this.catch.position.y = 0.05; this.root.add(this.catch);
    } else if (this.mode === 'lost') {
      hero.poseTied(0); hero.root.updateMatrixWorld(true); const o = hero.torso.getWorldPosition(V()), k = c.kilo[2], [bx, bz] = c.bugs[0], turns = 3.5, coils = Array.from({ length: 50 }, (_, i) => { const t = i / 49, a = 1.9 + t * turns * Math.PI * 2; return [o.x + Math.cos(a) * 0.86 * k, o.y + (0.3 - 0.62 * t + 0.05 * Math.sin(a * 2)) * k, o.z + Math.sin(a) * 0.66 * k]; }), E = coils.at(-1);
      this.line = thread([...coils, ...[0.35, 0.7].map((q) => [E[0] + (bx + 0.5 - E[0]) * q, E[1] + (0.42 - E[1]) * q, E[2] + (bz - E[2]) * q]), [bx + 0.5, 0.42, bz], [bx + 0.1, 0.5, bz + 0.1]], 0.05);
    }
    if (this.line) this.root.add(this.line.mesh);
  }

  update(dt) {
    this.time += dt; const t = this.time, { hero, view, mode } = this, c = STAGES[mode];
    this.heat += ((mode === 'lost' || mode === 'held' ? 0.12 : 1) - this.heat) * (1 - Math.exp(-dt * 3)); this.star.update(t, this.heat); this.warm.intensity = 16 * this.heat;
    if (this.line) this.line.uniforms.uTime.value = t;
    if (mode === 'title') {
      const [x, y, z, turn, size] = c.threat, { threat } = this, near = 0.5 + 0.5 * Math.sin(t * 1.7);
      threat.place({ kind: 'stinger', x: x + near * 0.25, z: z + near * 0.4, face: turn, age: 9, stun: 0, seed: 0.3, state: 'dash', clock: 0 }, t); threat.ring.visible = false; threat.root.position.y = y + Math.sin(t * 5) * 0.05; threat.root.scale.setScalar(size);
      this.word.update(t); hero.poseHaul(dt); hero.setMood('wow'); this.floor.opacity = 0.7 + 0.12 * Math.sin(t * 5);
      if ((this.next -= dt) < 0) { this.next = 0.16; const a = Math.random() * 6; view.orbs.send({ x: c.loop[0] * 0.4 + Math.cos(a) * 0.7, z: c.loop[1] - 3.4 }, { x: 0, y: 1.3, z: -RELAY.orbit }, 0, RELAY_INK[0]); } // their light wakes the first relay
      if (Math.random() < 0.6) view.sparks.burst(this.grip.x, this.grip.y, this.grip.z + 0.1, 1, 1.6, SPARK, { life: 0.6, size: 0.022 });
    } else if (mode === 'won') { hero.poseVictory(dt); hero.arms[1].hand.getWorldPosition(this.prize.root.position); this.prize.root.position.y += 0.5; this.prize.root.position.z += 0.1; this.prize.update(t * 1.6, 1); } else if (mode === 'held') { hero.run(dt, { vx: 0, vz: 0 }); hero.root.rotation.y = c.kilo[3]; } else hero.poseTied(dt);
    this.bugs.forEach((b, i) => {
      const [x, z, face] = c.bugs[i]; b.held = mode === 'title'; b.place({ kind: 'scarab', x, z, vx: 1.4, vz: 1.4, face: face + Math.sin(t * (b.held ? 9 : 2.4) + i * 2) * 0.12, age: 9, stun: 0, seed: i / 5 }, t);
      if (mode === 'lost' && i === 4) hero.skull.localToWorld(b.root.position.set(0.24, 0.66, 0.1));
      b.ring.visible = false; b.body.position.y = Math.max(0, Math.sin(t * 7 + i * 1.9)) * (mode === 'lost' ? 0.1 : 0.16);
    });
    // Behind: the forge itself, awake on the title and after a win, dark after a loss.
    view.time += dt; const lost = mode === 'lost' || mode === 'held';
    view.forge.update(dt, view.time, lost ? view.shown : [0, 1, 2].map((i) => this.lit(i)), mode === 'won'); view.reactor.update(dt, view.time, lost ? 0 : c.live.length, false); view.space.update(dt, view.time); view.rings.update(dt); view.flash.update(dt); view.orbs.update(dt); view.sparks.update(view.time, this.stage.camera.aspect);
    this.stage.scene.environmentIntensity = lost ? 0.5 : 0.62;
    if ((this.dust -= dt) < 0) { this.dust = lost ? 0.12 : 0.03; const { w } = this, warm = Math.random() < 0.6; view.sparks.add((Math.random() - 0.5) * w * 1.3, Math.random() * 3 - 0.5, 1 + Math.random() * 5, (Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 1.2, 0, warm ? 1.3 : 0.2, warm ? 0.6 : 0.9, warm ? 0.15 : 1.2, 2.2, 0.03, 0.4); }
  }
}

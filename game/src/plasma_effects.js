// Plasma and impact: the drawn trail, the closing circuit, sparks, shock rings and the guardian's warnings. All pooled.
import * as T from '../vendor/three.min.js';
import { ECLIPSE, POWER, TRAIL } from './forge_rules.js';
import { beamMaterial } from './star_reactor.js';

const TAU = Math.PI * 2;
const additive = (o) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, ...o });
const PLAIN = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

/** A strip of light through a moving list of points: one flat ribbon on the floor and one low curtain standing on it. */
class Strip {
  constructor(scene, max, upright, fragmentShader, uniforms) {
    this.max = max; this.upright = upright;
    this.pos = new Float32Array(max * 6); this.data = new Float32Array(max * 6);
    const g = new T.BufferGeometry(), idx = [];
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aData', new T.BufferAttribute(this.data, 3).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < max - 1; i += 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(idx);
    this.mesh = new T.Mesh(g, additive({ uniforms, fragmentShader, vertexShader: 'attribute vec3 aData; varying vec3 vD; void main(){ vD = aData; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
  }

  /** `at(i)` gives {x, z, age, s}: age 0 fresh to 1 gone, s the length along the trail. */
  lay(count, at, half) {
    const n = Math.min(count, this.max), { pos, data } = this;
    for (let i = 0; i < n; i += 1) {
      const p = at(i), a = at(Math.max(0, i - 1)), ax = a.x, az = a.z, b = at(Math.min(n - 1, i + 1));
      let nx = -(b.z - az), nz = b.x - ax; const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m;
      const c = at(i), w = half * (1 - 0.55 * c.age), j = i * 6;
      if (this.upright) { pos[j] = pos[j + 3] = c.x; pos[j + 2] = pos[j + 5] = c.z; pos[j + 1] = 0.05; pos[j + 4] = 0.05 + w * 2; }
      else { pos[j] = c.x - nx * w; pos[j + 2] = c.z - nz * w; pos[j + 3] = c.x + nx * w; pos[j + 5] = c.z + nz * w; pos[j + 1] = pos[j + 4] = 0.07; }
      data[j] = -1; data[j + 3] = 1; data[j + 1] = data[j + 4] = p.age; data[j + 2] = data[j + 5] = c.s;
    }
    const g = this.mesh.geometry; g.setDrawRange(0, Math.max(0, n - 1) * 6); g.attributes.position.needsUpdate = g.attributes.aData.needsUpdate = true;
    this.mesh.visible = n > 1;
  }
}

export class PlasmaTrail {
  constructor(scene) {
    this.uniforms = { uTime: { value: 0 }, uPower: { value: 0 } };
    const tint = 'uniform float uTime; uniform float uPower; varying vec3 vD; vec3 hue(){ return vec3(0.1,0.78,1.0); } /* always cyan: gold belongs to the conduits */';
    this.floor = new Strip(scene, 460, false, `${tint} void main(){ float d = abs(vD.x), life = 1.0 - smoothstep(0.74, 1.0, vD.y);
      float flow = 0.72 + 0.28 * sin(vD.z * 7.0 - uTime * 19.0) * sin(vD.z * 2.3 + uTime * 5.0), wob = 0.1 * sin(vD.z * 9.0 - uTime * 24.0);
      float core = smoothstep(0.3, 0.05, abs(vD.x + wob)), glow = pow(max(0.0, 1.0 - d), 1.8), flick = mix(1.0, step(0.35, fract(sin(floor(vD.z * 5.0) * 91.7) * 43.1 + uTime * 3.0)), smoothstep(0.7, 0.95, vD.y));
      gl_FragColor = vec4((hue() * glow * (1.25 + 0.5 * uPower) * flow + vec3(1.2,1.6,1.7) * core) * life * flick, 1.0); }`, this.uniforms);
    this.curtain = new Strip(scene, 460, true, `${tint} void main(){ float up = vD.x * 0.5 + 0.5, life = 1.0 - smoothstep(0.6, 0.95, vD.y); float tongue = 0.6 + 0.4 * sin(vD.z * 5.0 - uTime * 13.0); gl_FragColor = vec4(hue() * pow(max(0.0, 1.0 - up), 2.2) * tongue * life * (0.45 + 0.35 * uPower), 1.0); }`, this.uniforms);
    this.head = { x: 0, z: 0, age: 0, s: 0 }; this.slot = { x: 0, z: 0, age: 0, s: 0 };
  }

  update(time, world, spool) {
    const { trail } = world, n = trail.length;
    this.uniforms.uTime.value = time; this.uniforms.uPower.value += ((world.chain - 1) / 7 - this.uniforms.uPower.value) * 0.1;
    this.head.x = spool.x; this.head.z = spool.z; this.head.s = world.headS;
    const at = (i) => { if (i >= n) return this.head; const p = trail[i], o = this.slot; o.x = p.x; o.z = p.z; o.s = p.s; o.age = Math.min(1, Math.max(0, 1 - (world.trailEnd(p) - world.time) / TRAIL.life)); return o; };
    const count = n > 0 ? n + 1 : 0;
    this.floor.lay(count, at, 0.3); this.curtain.lay(count, at, 0.27);
  }
}

/** Sparks: one instanced draw call; each spark's whole flight is worked out on the graphics card from its launch. */
export class SparkPool {
  constructor(scene, max = 1500) {
    this.max = max; this.next = 0; this.time = 0;
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const make = (name, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.from = make('aFrom', 3); this.speed = make('aSpeed', 3); this.life = make('aLife', 4); this.color = make('aColor', 3);
    this.life.array.fill(-99);
    this.uniforms = { uTime: { value: 0 }, uAspect: { value: 1.6 } };
    this.mesh = new T.Mesh(g, additive({ uniforms: this.uniforms, vertexShader: `attribute vec3 aFrom; attribute vec3 aSpeed; attribute vec4 aLife; attribute vec3 aColor; uniform float uTime; uniform float uAspect; varying vec2 vQ; varying vec3 vC;
      void main(){ float t = uTime - aLife.x, k = t / aLife.y; vQ = position.xy; vC = aColor * (1.0 - k) * (1.0 - k) * 2.0;
        if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float drag = aLife.w, e = exp(-drag * t); vec3 p = aFrom + aSpeed * (1.0 - e) / drag; p.y = max(0.05, p.y - 3.2 * t * t);
        vec3 v = aSpeed * e; vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0), b = projectionMatrix * viewMatrix * vec4(p + v * 0.035, 1.0);
        vec2 d = (b.xy / b.w - a.xy / a.w) * vec2(uAspect, 1.0); float len = length(d); d = len > 1e-5 ? d / len : vec2(1.0, 0.0);
        float size = aLife.z * (1.0 - k * 0.6) * projectionMatrix[1][1] / a.w; vec2 o = d * position.x * (size + len) + vec2(-d.y, d.x) * position.y * size;
        gl_Position = a; gl_Position.xy += o / vec2(uAspect, 1.0) * a.w; }`, fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float d = max(0.0, 1.0 - length(vQ)); gl_FragColor = vec4(vC * (d * d + smoothstep(0.65, 1.0, d) * 1.2), 1.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }

  add(x, y, z, vx, vy, vz, r, g, b, life, size, drag = 3) {
    const i = this.next; this.next = (i + 1) % this.max;
    this.from.setXYZ(i, x, y, z); this.speed.setXYZ(i, vx, vy, vz); this.life.setXYZW(i, this.time, life, size, drag); this.color.setXYZ(i, r, g, b); this.dirty = true;
  }

  burst(x, y, z, n, speed, color, { life = 0.7, size = 0.06, up = 0.7, drag = 3 } = {}) {
    for (let i = 0; i < n; i += 1) { const a = Math.random() * TAU, v = speed * (0.35 + Math.random() * 0.75); this.add(x, y, z, Math.cos(a) * v, (Math.random() * up + 0.1) * v, Math.sin(a) * v, color.r, color.g, color.b, life * (0.5 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), drag); }
  }

  update(time, aspect) {
    this.time = time; this.uniforms.uTime.value = time; this.uniforms.uAspect.value = aspect;
    if (this.dirty) { for (const a of [this.from, this.speed, this.life, this.color]) a.needsUpdate = true; this.dirty = false; }
  }
}

/** Short flat rings that race outward: captures, relays, hits. */
export class ShockRings {
  constructor(scene, n = 14) {
    const g = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.pool = Array.from({ length: n }, () => {
      const m = new T.Mesh(g, additive({ uniforms: { uT: { value: 1 }, uC: { value: new T.Color() }, uTeeth: { value: 0 }, uSize: { value: 1 } }, vertexShader: PLAIN, fragmentShader: 'uniform float uT; uniform float uSize; uniform vec3 uC; uniform float uTeeth; varying vec2 vUv; void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x), e = 1.0 - pow(max(0.0, 1.0 - uT), 3.0); float w = (0.42 * (1.0 - uT) + 0.05) / uSize; r += uTeeth * 0.05 * abs(fract(a * 3.8197) - 0.5); float ring = smoothstep(w, 0.0, abs(r - e * 0.9)), fill = smoothstep(e * 0.9, 0.0, r) * 0.22 / uSize; gl_FragColor = vec4(uC * (ring + fill) * (1.0 - uT) * 1.7, 1.0); }' }));
      m.visible = false; m.renderOrder = 3; scene.add(m); return { m, t: 1, life: 1 };
    });
    this.next = 0;
  }

  fire(x, z, radius, hex, life = 0.6, teeth = 0) {
    const r = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    r.t = 0; r.life = life; r.m.visible = true; r.m.position.set(x, 0.1, z); r.m.scale.setScalar(radius); r.m.material.uniforms.uSize.value = Math.max(1, radius); r.m.material.uniforms.uC.value.set(hex); r.m.material.uniforms.uTeeth.value = teeth;
  }

  update(dt) { for (const r of this.pool) if (r.m.visible) { r.t += dt / r.life; r.m.material.uniforms.uT.value = Math.min(1, r.t); if (r.t >= 1) r.m.visible = false; } }
}

const FILL_MAX = 512; // corners: a line of the longest life KILO can fly, with room to spare

/**
 * The closed circuit: the region fills with mint, a pulse of light runs once round its real boundary, then the line snaps
 * tight around the catch. Sides drawn by KILO stay cyan; sides lent by the conduits are gold.
 */
export class CircuitFlash {
  constructor(scene, n = 4) {
    this.scene = scene;
    this.pool = Array.from({ length: n + 1 }, () => {
      const uniforms = { uT: { value: 1 }, uC: { value: new T.Color() }, uMid: { value: new T.Vector3() }, uBad: { value: 0 }, uA: { value: 0.8 } };
      // Painted, not added: it darkens the floor to deep teal, so the machines on it stand out instead of dissolving in light.
      const corners = new Float32Array(FILL_MAX * 3).fill(0.045), shape = new T.BufferGeometry(); shape.setAttribute('position', new T.BufferAttribute(corners, 3).setUsage(T.DynamicDrawUsage)); shape.setIndex(new T.BufferAttribute(new Uint16Array(FILL_MAX * 3), 1).setUsage(T.DynamicDrawUsage));
      const fill = new T.Mesh(shape, additive({ blending: T.NormalBlending, uniforms, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: `uniform float uT; uniform vec3 uC; uniform vec3 uMid; uniform float uA; varying vec3 vP;
        float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
        void main(){ float r = length(vP.xz - uMid.xy) / uMid.z, front = 1.0 - uT * 1.25; float lattice = smoothstep(0.12, 0.0, hex(vP.xz * 1.9)); float off = (r - front) * 7.0, edge = exp(-off * off); float flash = exp(-uT * 7.0);
          gl_FragColor = vec4(uC * (0.3 + flash * 0.4 + lattice * 0.24 + edge * 0.4), uA * (1.0 - smoothstep(0.6, 1.0, uT))); }` }));
      fill.renderOrder = 1; fill.frustumCulled = false; fill.visible = false; scene.add(fill);
      const holder = new T.Group(); scene.add(holder);
      const rope = new Strip(holder, 480, false, `uniform float uT; uniform float uBad; varying vec3 vD; void main(){ float c = smoothstep(0.45, 0.0, abs(vD.x)), run = uT * 2.1 - vD.z; float pulse = smoothstep(0.16, 0.0, abs(run - 0.05)) + 0.35 * step(0.0, run);
        vec3 side = mix(mix(vec3(0.12,0.85,1.1), vec3(1.7,0.95,0.25), step(0.5, vD.y)), vec3(1.6,0.2,0.12), uBad); gl_FragColor = vec4((side * (1.0 - abs(vD.x)) * 1.5 + vec3(1.6) * c * (0.35 + pulse)) * (1.0 - uT * uT), 1.0); }`, uniforms);
      rope.mesh.visible = false; rope.mesh.renderOrder = 4;
      return { uniforms, fill, holder, rope, t: 1, mid: { x: 0, z: 0 } };
    });
    this.next = 0; this.soon = this.pool.pop(); this.soon.uniforms.uC.value.set(0x62f5b1); // the region that closing now would make
  }

  /** Written into buffers made once: a new geometry for every catch is what made the count of live geometries wander. */
  pour(f, poly) {
    let x = 0, z = 0, reach = 0.5; for (const p of poly) { x += p.x / poly.length; z += p.z / poly.length; } for (const p of poly) reach = Math.max(reach, Math.hypot(p.x - x, p.z - z));
    const tri = T.ShapeUtils.triangulateShape(poly.map((p) => new T.Vector2(p.x, p.z)), []), { position } = f.fill.geometry.attributes, { index } = f.fill.geometry;
    poly.forEach((p, i) => position.setXYZ(i, p.x, 0.045, p.z)); tri.forEach((t, i) => index.setXYZ(i * 3, t[0], t[1], t[2])); position.needsUpdate = index.needsUpdate = true; f.fill.geometry.setDrawRange(0, tri.length * 3);
    f.uniforms.uMid.value.set(x, z, reach); f.fill.visible = true; return { x, z, reach };
  }

  /** A faint pool of mint where a loop is about to shut, so what it will take can be read at a glance. */
  promise(poly, time) { const { soon } = this; soon.fill.visible = Boolean(poly); if (!poly) return; if (poly !== soon.poly) { soon.poly = poly; this.pour(soon, poly); } soon.uniforms.uT.value = 0.3; soon.uniforms.uA.value = 0.5 + 0.12 * Math.sin(time * 9); }

  /** `lent`: how many of the last corners start a side that a conduit lent. `good` false is a spoiled region. */
  fire(poly, hex, lent = 0, good = true) {
    const f = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    const { x, z, reach } = this.pour(f, poly);
    f.rope.lay(poly.length + 1, (i) => { const p = poly[i % poly.length]; return { x: p.x - x, z: p.z - z, age: lent > 0 && i >= poly.length - lent ? 1 : 0, s: i / poly.length }; }, 0.24);
    f.holder.position.set(x, 0.05, z); f.holder.scale.setScalar(1); f.squeeze = good; f.uniforms.uBad.value = good ? 0 : 1;
    f.uniforms.uC.value.set(hex); f.t = 0;
    return { x, z, reach };
  }

  update(dt) {
    for (const f of this.pool) {
      if (!f.fill.visible) continue;
      f.t += dt / 0.95; f.uniforms.uT.value = Math.min(1, f.t);
      if (f.squeeze) f.holder.scale.setScalar(1 - 0.88 * Math.max(0, Math.min(1, (f.t - 0.5) * 2.4)) ** 2);
      if (f.t >= 1) f.fill.visible = f.rope.mesh.visible = false;
    }
  }
}

/** The side a conduit lends: arrows of white gold run along it from the crossing back to the first anchor. It is painted, not added, so it stays a hard gold edge beside KILO's glowing line. */
export class GoldEdge {
  constructor(scene) {
    this.uniforms = { uTime: { value: 0 } };
    this.strip = new Strip(scene, 260, false, `uniform float uTime; varying vec3 vD; void main(){ float d = abs(vD.x), run = fract(vD.z * 0.8 + d * 0.5 - uTime * 2.4), arrow = smoothstep(0.0, 0.06, run) * smoothstep(0.5, 0.44, run) * smoothstep(0.74, 0.66, d), rim = smoothstep(0.8, 0.88, d);
      gl_FragColor = vec4(mix(mix(vec3(0.9,0.42,0.02), vec3(1.15,1.08,0.85), arrow), vec3(0.16,0.05,0.02), rim), smoothstep(1.0, 0.94, d)); }`, this.uniforms); this.strip.mesh.material.blending = T.NormalBlending;
    this.strip.mesh.position.y = 0.05; this.strip.mesh.renderOrder = 3; this.strip.mesh.visible = false;
  }

  /** `poly` ends with the corners the conduits lend; the side runs on to its first corner. */
  show(preview, time) {
    const { strip } = this, n = preview?.lent ?? 0; strip.mesh.visible = n > 0; if (n === 0) return;
    const { poly } = preview, from = poly.length - n, s = [0]; for (let i = 1; i <= n; i += 1) { const a = poly[from + i - 1], b = poly[(from + i) % poly.length]; s.push(s[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
    this.uniforms.uTime.value = time; strip.lay(n + 1, (i) => { const p = poly[(from + i) % poly.length]; return { x: p.x, z: p.z, age: 0, s: s[i] }; }, 0.42);
  }
}

/**
 * The two ends of a Living Circuit. A gold post in a column of light stands where the line is tied to a live conduit; the
 * dashed one is where crossing now would close a catch, with a dotted line to it from KILO.
 */
export class AnchorMarks {
  constructor(scene, n = 4) {
    const flat = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), stone = new T.OctahedronGeometry(0.27, 0).scale(1, 1.7, 1), gold = new T.MeshBasicMaterial({ color: new T.Color(2.0, 1.45, 0.55) }), column = new T.CylinderGeometry(0.34, 0.5, 3.4, 24, 1, true);
    const node = (aim) => {
      const uniforms = { uTime: { value: 0 }, uPower: { value: 1 } }, root = new T.Group();
      const disc = new T.Mesh(flat, additive({ uniforms, depthTest: false, vertexShader: PLAIN, fragmentShader: `uniform float uTime; uniform float uPower; varying vec2 vUv; void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x), beat = fract(uTime * 1.3);
        float ring = smoothstep(0.1, 0.03, abs(r - 0.5)) * ${aim ? 'smoothstep(0.25, 0.32, abs(fract(a * 0.9549 + uTime * 0.7) - 0.5))' : '1.0'}, wave = smoothstep(0.09, 0.0, abs(r - ${aim ? '(0.95 - 0.45 * beat)' : '(0.5 + 0.45 * beat)'})) * (${aim ? 'beat' : '1.0 - beat'}), core = ${aim ? '0.0' : 'smoothstep(0.24, 0.14, r)'};
        gl_FragColor = vec4((${aim ? 'vec3(1.0, 1.7, 1.35)' : 'vec3(1.7, 1.15, 0.4)'} * (ring + wave * 0.5) * 0.55 + vec3(1.2, 1.1, 0.9) * core) * uPower, 1.0); }` }));
      disc.position.y = 0.1; disc.scale.setScalar(aim ? 1.35 : 1.2); disc.renderOrder = 6; root.add(disc);
      const pin = new T.Mesh(stone, gold); pin.visible = !aim; root.add(pin); root.visible = false; scene.add(root);
      const light = aim ? beamMaterial(0.35, 1.2, 0.85) : beamMaterial(1.5, 0.85, 0.2), post = new T.Mesh(column, light); post.position.y = 1.7; root.add(post);
      return { root, pin, uniforms, light: light.uniforms.uPower };
    };
    this.nodes = Array.from({ length: n }, () => node(false)); this.target = node(true);
    this.dots = { value: 1 };
    this.link = new T.Mesh(new T.PlaneGeometry(1, 0.17).rotateX(-Math.PI / 2).translate(0.5, 0, 0), additive({ uniforms: { uLong: this.dots, uTime: this.target.uniforms.uTime }, depthTest: false, vertexShader: PLAIN, fragmentShader: 'uniform float uLong; uniform float uTime; varying vec2 vUv; void main(){ float dot = smoothstep(0.32, 0.24, abs(fract(vUv.x * uLong * 2.4 - uTime * 2.6) - 0.5)); gl_FragColor = vec4(vec3(1.1, 1.5, 1.5) * dot, 1.0); }' }));
    this.link.position.y = 0.1; this.link.renderOrder = 6; this.link.visible = false; scene.add(this.link);
  }

  /** `ends` are the two anchors of the circuit that has just closed; they stay lit while its region fades. */
  show(world, preview, time, ends = []) {
    const ties = world ? [...ends, ...world.anchors.slice(-2).filter((a) => !ends.some((e) => Math.hypot(e.x - a.x, e.z - a.z) < 0.6))] : []; // never two lights on one spot
    this.nodes.forEach((n, i) => {
      const a = ties[i]; n.root.visible = Boolean(a); if (!a) return;
      const left = a.born + world.hold - world.time; // it blinks before it lets go
      n.root.position.set(a.x, 0, a.z); n.uniforms.uTime.value = time; n.uniforms.uPower.value = left < 1.4 ? 0.25 + 0.75 * Math.abs(Math.sin(time * 11)) : 1; n.light.value = 0.26 * n.uniforms.uPower.value; n.pin.position.y = 0.72 + 0.07 * Math.sin(time * 5); n.pin.rotation.y = time * 2.4;
    });
    const { target, link } = this; target.root.visible = link.visible = Boolean(preview); if (!preview) return;
    const { x, z } = world.kilo, dx = preview.x - x, dz = preview.z - z, d = Math.hypot(dx, dz);
    target.root.position.set(preview.x, 0, preview.z); target.uniforms.uTime.value = time; target.light.value = 0.3 + 0.2 * Math.sin(time * 9); link.position.x = x; link.position.z = z; link.rotation.y = -Math.atan2(dz, dx); link.scale.x = d; this.dots.value = d;
  }
}

/** What GRAVITY and TEMPEST have opened on the floor: a well that winds inward, with the loop to fly round it, and a storm. */
export class FieldMarks {
  constructor(scene, n = 3) {
    const flat = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), stone = new T.OctahedronGeometry(0.3, 0).scale(0.9, 1.7, 0.9);
    this.pool = Array.from({ length: n }, () => {
      const uniforms = { uTime: { value: 0 }, uOn: { value: 0 }, uStorm: { value: 0 }, uSize: { value: 4 } }, root = new T.Group();
      const disc = new T.Mesh(flat, additive({ uniforms, vertexShader: PLAIN, fragmentShader: `uniform float uTime; uniform float uOn; uniform float uStorm; uniform float uSize; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec2 p = (vUv * 2.0 - 1.0) * uSize; float r = length(p), a = atan(p.y, p.x);
          float arms = pow(0.5 + 0.5 * sin(a * 3.0 + log(r + 0.25) * 5.0 + uTime * 5.5), 3.0) * smoothstep(uSize, 1.2, r) * smoothstep(0.2, 0.7, r);
          float loop = smoothstep(0.075, 0.03, abs(r - 2.35)) * smoothstep(0.2, 0.27, abs(fract(a * 2.2282 - uTime * 0.8) - 0.5));
          vec3 well = vec3(0.62, 0.34, 1.5) * (arms * 0.55 + smoothstep(0.08, 0.0, abs(r - 0.42)) * 0.8) + vec3(1.25, 1.2, 1.5) * loop;
          float cell = floor(a * 3.8197 + 12.0), beat = floor(uTime * 11.0), fork = h(vec2(cell, beat)); float zig = (fract(a * 3.8197 + 12.0) - 0.5) + 0.28 * sin(r * 7.0 + fork * 40.0) + 0.12 * sin(r * 17.0 + beat);
          float bolt = smoothstep(0.07, 0.0, abs(zig)) * step(0.62, fork) * smoothstep(uSize, uSize * 0.6, r) * smoothstep(0.2, 0.9, r);
          vec3 storm = vec3(0.1, 0.95, 1.15) * (smoothstep(0.06, 0.02, abs(r - uSize * 0.96)) * step(0.72, fract(a * 9.55 + uTime * 0.6)) + smoothstep(uSize, uSize * 0.5, r) * (0.05 + 0.05 * sin(r * 5.0 - uTime * 9.0))) + vec3(0.8, 1.5, 1.6) * bolt;
          gl_FragColor = vec4(mix(well, storm * step(r, uSize), uStorm) * uOn, 1.0); }` }));
      disc.position.y = 0.06; disc.renderOrder = 1; root.add(disc);
      const crystal = new T.Mesh(stone, new T.MeshBasicMaterial({ color: new T.Color(1.15, 0.75, 2.1) })); crystal.position.y = 0.9; root.add(crystal); root.visible = false; scene.add(root);
      return { root, disc, crystal, uniforms };
    });
  }

  show(fields, now, time) {
    this.pool.forEach((p, i) => {
      const f = fields[i]; p.root.visible = Boolean(f); if (!f) return;
      const storm = f.kind === 'tempest', size = storm ? POWER.tempest.reach : POWER.gravity.reach, left = f.until - now, age = (storm ? POWER.tempest : POWER.gravity).time - left, on = Math.min(1, age / 0.25, left / 0.4);
      p.root.position.set(f.x, 0, f.z); p.disc.scale.setScalar(size); p.uniforms.uSize.value = size; p.uniforms.uTime.value = time; p.uniforms.uOn.value = on; p.uniforms.uStorm.value = storm ? 1 : 0;
      p.crystal.visible = !storm; p.crystal.scale.setScalar(Math.max(0.01, on)); p.crystal.rotation.y = time * 3; p.crystal.position.y = 0.85 + 0.1 * Math.sin(time * 5);
    });
  }
}

/** Freed light: captured enemies become orbs that arc to the relay they feed, or home to the star. */
export class LightOrbs {
  constructor(scene, sparks, n = 28) {
    this.sparks = sparks; const g = new T.SphereGeometry(0.17, 14, 10);
    this.pool = Array.from({ length: n }, () => { const m = new T.Mesh(g, new T.MeshBasicMaterial()); m.visible = false; scene.add(m); return { m, t: 1, a: new T.Vector3(), b: new T.Vector3() }; }); this.next = 0;
  }

  send(from, to, delay, hex, onLand) {
    const o = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    o.a.set(from.x, 0.7, from.z); o.b.set(to.x, to.y ?? 0.9, to.z); o.t = -delay; o.onLand = onLand; o.m.material.color.set(hex).multiplyScalar(2); o.m.visible = true; o.m.position.copy(o.a);
  }

  clear() { for (const o of this.pool) { o.m.visible = false; o.onLand = null; } }

  update(dt) {
    for (const o of this.pool) {
      if (!o.m.visible) continue;
      o.t += dt / 0.55; const t = Math.max(0, o.t), e = t * t * (3 - 2 * t);
      o.m.position.lerpVectors(o.a, o.b, e); o.m.position.y += Math.sin(Math.min(1, t) * Math.PI) * 1.9; o.m.scale.setScalar(o.t < 0 ? 0.6 + 0.4 * Math.sin(o.t * 30) : 1.15 - 0.4 * t);
      const c = o.m.material.color; if (t > 0 && Math.random() < 0.7) this.sparks.add(o.m.position.x, o.m.position.y, o.m.position.z, 0, 0.2, 0, c.r * 0.5, c.g * 0.5, c.b * 0.5, 0.35, 0.07, 2);
      if (o.t >= 1) { o.m.visible = false; const land = o.onLand; o.onLand = null; if (land) land(); }
    }
  }
}

/** The guardian's warnings on the floor, and the strike that follows them. */
export class StrikeMarks {
  constructor(scene) {
    const lane = new T.PlaneGeometry(1, 18).rotateX(-Math.PI / 2).translate(0, 0, 9), disc = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.uniforms = { uK: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 } };
    const laneGlow = additive({ uniforms: this.uniforms, vertexShader: PLAIN, fragmentShader: `uniform float uK; uniform float uHot; uniform float uTime; varying vec2 vUv; void main(){ float d = abs(vUv.x - 0.5) * 2.0, along = 1.0 - vUv.y; float edge = smoothstep(0.78, 0.9, d) * (1.0 - smoothstep(0.96, 1.0, d)); float chev = step(0.5, fract(along * 16.0 - d * 0.55 - uTime * 2.2)); float grow = step(along, uK * 1.25); vec3 warn = vec3(1.0,0.2,0.12) * (edge * 1.5 + chev * 0.42 * (1.0 - d * 0.4) * (0.4 + uK)) * grow; vec3 hot = vec3(1.0,0.34,0.3) * (1.0 - d) * 2.6 + vec3(2.0,1.7,1.5) * smoothstep(0.42, 0.0, d); gl_FragColor = vec4(mix(warn, hot, uHot) * (1.0 - smoothstep(0.85, 1.0, along)), 1.0); }` });
    const discGlow = additive({ uniforms: this.uniforms, vertexShader: PLAIN, fragmentShader: `uniform float uK; uniform float uHot; uniform float uTime; varying vec2 vUv; void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x); float rim = smoothstep(0.07, 0.0, abs(r - 0.92)), dash = step(0.35, fract(a * 2.5465 + uTime * 0.6)); float fill = smoothstep(uK, uK - 0.06, r) * 0.42; vec3 warn = vec3(1.0,0.26,0.1) * (rim * (0.7 + dash * 1.2) + fill); vec3 hot = vec3(1.7,0.8,0.35) * (1.0 - smoothstep(0.7, 1.0, r)); gl_FragColor = vec4(mix(warn, hot, uHot) * step(r, 1.0), 1.0); }` });
    this.lanes = Array.from({ length: ECLIPSE.lances }, () => { const m = new T.Mesh(lane, laneGlow); m.scale.x = ECLIPSE.lanceWidth * 1.5; m.position.y = 0.09; scene.add(m); return m; });
    this.discs = Array.from({ length: ECLIPSE.embers }, () => { const m = new T.Mesh(disc, discGlow); m.scale.setScalar(ECLIPSE.emberRadius); m.position.y = 0.09; scene.add(m); return m; });
    const fire = beamMaterial(2.6, 0.8, 0.3); this.fire = fire.uniforms.uPower;
    this.pillars = this.discs.map(() => { const m = new T.Mesh(new T.CylinderGeometry(ECLIPSE.emberRadius * 0.75, ECLIPSE.emberRadius * 0.95, 5, 28, 1, true), fire); m.position.y = 2.5; scene.add(m); return m; });
    this.show(null, 0);
  }

  show(g, time) {
    const on = g && (g.state === 'charge' || g.state === 'strike'), hot = on && g.state === 'strike';
    this.uniforms.uTime.value = time; this.uniforms.uK.value = on ? (hot ? 1 : g.clock / ECLIPSE.telegraph) : 0; this.uniforms.uHot.value = hot ? 1 - (g.clock / ECLIPSE.strike) * 0.6 : 0; this.fire.value = hot ? 1 - g.clock / ECLIPSE.strike : 0;
    this.lanes.forEach((m, i) => { const k = on && g.attack === 'lance' ? g.marks[i] : null; m.visible = Boolean(k); if (k) { m.position.x = k.x; m.position.z = k.z; m.rotation.y = k.angle; } });
    this.discs.forEach((m, i) => { const k = on && g.attack === 'ember' ? g.marks[i] : null; m.visible = Boolean(k); this.pillars[i].visible = Boolean(k) && hot; if (k) { m.position.x = this.pillars[i].position.x = k.x; m.position.z = this.pillars[i].position.z = k.z; } });
  }
}

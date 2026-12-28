// The workshop every model is built in: smooth shells, panels that follow a shell's curve, turned and cut metal parts,
// and a Kit that welds the parts of one rigid piece into as few meshes as it has materials.
import * as T from '../vendor/three.min.js';

const TAU = Math.PI * 2;

/** A superellipsoid shell: rounder than a box, squarer than a ball. `at(dir)` gives the point and normal along a direction. */
export class Shell {
  constructor(rx, ry, rz, nv = 2.6, nh = nv) { Object.assign(this, { rx, ry, rz, nv, nh }); }

  at(d, lift = 0, out = { p: new T.Vector3(), n: new T.Vector3() }) {
    const { rx, ry, rz, nv, nh } = this;
    const ax = Math.abs(d.x / rx), ay = Math.abs(d.y / ry), az = Math.abs(d.z / rz);
    const h = Math.pow(ax, nh) + Math.pow(az, nh);
    const f = Math.pow(h, nv / nh) + Math.pow(ay, nv);
    const k = Math.pow(f, -1 / nv);
    out.p.copy(d).multiplyScalar(k);
    const x = ax * k, y = ay * k, z = az * k, hh = Math.pow(Math.max(1e-9, Math.pow(x, nh) + Math.pow(z, nh)), nv / nh - 1);
    out.n.set((Math.sign(d.x) * hh * Math.pow(x, nh - 1)) / rx, (Math.sign(d.y) * Math.pow(y, nv - 1)) / ry, (Math.sign(d.z) * hh * Math.pow(z, nh - 1)) / rz).normalize();
    out.p.addScaledVector(out.n, lift);
    return out;
  }

  geometry(w = 56, h = 40) {
    const g = new T.SphereGeometry(1, w, h), pos = g.attributes.position, nor = g.attributes.normal, d = new T.Vector3(), o = { p: new T.Vector3(), n: new T.Vector3() };
    for (let i = 0; i < pos.count; i += 1) {
      d.fromBufferAttribute(pos, i); d.x *= this.rx; d.y *= this.ry; d.z *= this.rz; d.normalize();
      this.at(d, 0, o); pos.setXYZ(i, o.p.x, o.p.y, o.p.z); nor.setXYZ(i, o.n.x, o.n.y, o.n.z);
    }
    return g;
  }

  /**
   * A panel lying on the shell: a superellipse outline `w` by `h` radians around (yaw, pitch), from radius share `from`
   * to `to`, raised by lift(t) with t running 0 to 1 across it. A disc when from is 0, else a ring that hugs the curve.
   */
  panel({ yaw = 0, pitch = 0, w, h = w, n = 2, from = 0, to = 1, lift = () => 0.01, rings = 10, segs = 64, roll = 0 }) {
    const pos = [], uv = [], idx = [], out = [], d = new T.Vector3(), o = { p: new T.Vector3(), n: new T.Vector3() };
    const q = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, roll, 'YXZ'));
    for (let r = 0; r <= rings; r += 1) {
      const t = r / rings, s = from + (to - from) * t;
      for (let a = 0; a <= segs; a += 1) {
        const c = Math.cos((a / segs) * TAU), si = Math.sin((a / segs) * TAU);
        const x = Math.sign(c) * Math.abs(c) ** (2 / n), y = Math.sign(si) * Math.abs(si) ** (2 / n);
        d.set(Math.tan(x * w * s * 0.9) / 0.9, Math.tan(y * h * s * 0.9) / 0.9, 1).normalize().applyQuaternion(q);
        this.at(d, lift(t), o); pos.push(o.p.x, o.p.y, o.p.z); out.push(o.n.x, o.n.y, o.n.z); uv.push(x * s * 0.5 + 0.5, y * s * 0.5 + 0.5);
      }
    }
    for (let r = 0; r < rings; r += 1) for (let a = 0; a < segs; a += 1) { const i = r * (segs + 1) + a, j = i + segs + 1; idx.push(i, j, i + 1, i + 1, j, j + 1); }
    return finish(pos, uv, idx, out);
  }

  /** A band laid along the shell through the given [yaw, pitch] points: straps, seams, piping. */
  band(points, half, lift = 0.012, segs = 60) {
    const curve = new T.CatmullRomCurve3(points.map(([y, p]) => dirOf(y, p)));
    const pos = [], uv = [], idx = [], out = [], o = { p: new T.Vector3(), n: new T.Vector3() }, side = new T.Vector3(), d = new T.Vector3();
    const across = [-1, -0.82, -0.4, 0, 0.4, 0.82, 1];
    for (let i = 0; i <= segs; i += 1) {
      const c = curve.getPoint(i / segs).normalize(), tan = curve.getTangent(i / segs);
      side.crossVectors(c, tan).normalize();
      for (const s of across) {
        d.copy(c).addScaledVector(side, s * half).normalize();
        this.at(d, lift * Math.sqrt(Math.max(0, 1 - s ** 4)) - (Math.abs(s) === 1 ? 0.006 : 0), o);
        pos.push(o.p.x, o.p.y, o.p.z); out.push(o.n.x, o.n.y, o.n.z); uv.push(i / segs, s * 0.5 + 0.5);
      }
    }
    const m = across.length;
    for (let i = 0; i < segs; i += 1) for (let j = 0; j < m - 1; j += 1) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    return finish(pos, uv, idx, out);
  }

  /** Where to seat a separate part on the shell so that its +y points straight out. */
  seat(yaw, pitch, lift = 0) {
    const o = this.at(dirOf(yaw, pitch), lift);
    return new T.Matrix4().compose(o.p, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), o.n), new T.Vector3(1, 1, 1));
  }
}

export const dirOf = (yaw, pitch) => new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

function finish(pos, uv, idx, out) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (out) {
    // Panels must face away from the shell they lie on: compare with the shell's own normals and turn over if not.
    let agree = 0;
    for (let i = 0; i < out.length; i += 3) agree += out[i] * g.attributes.normal.array[i] + out[i + 1] * g.attributes.normal.array[i + 1] + out[i + 2] * g.attributes.normal.array[i + 2];
    if (agree < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  }
  return g;
}

export const box = (w, h, d, r = Math.min(w, h, d) * 0.24, s = 3) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, Math.min(w, h, d) * 0.499));
export const ball = (r, w = 24, h = 16) => new T.SphereGeometry(r, w, h);
export const pill = (r, len, seg = 14) => new T.CapsuleGeometry(r, len, 6, seg);
export const hoop = (R, r, seg = 48, tube = 12, arc = TAU) => new T.TorusGeometry(R, r, tube, seg, arc);
export const cone = (r, h, seg = 16) => new T.ConeGeometry(r, h, seg);
export const hose = (points, r, seg = 24, sides = 8) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), seg, r, sides);

/** A turned part: [radius, height] stations around +y, each corner eased by a small bevel so edges catch light. */
export function turned(stations, seg = 40, bevel = 0.012) {
  let sweep = 0; // the outside faces out only when the profile climbs, so a falling one is read backwards
  for (let i = 1; i < stations.length; i += 1) sweep += (stations[i][0] + stations[i - 1][0]) * (stations[i][1] - stations[i - 1][1]);
  if (sweep < 0) stations = [...stations].reverse();
  const pts = [];
  stations.forEach(([r, y], i) => {
    const prev = stations[i - 1], next = stations[i + 1];
    if (!prev || !next) { pts.push(new T.Vector2(r, y)); return; }
    for (const [o, k] of [[prev, 1], [next, 1]]) {
      const dx = o[0] - r, dy = o[1] - y, m = Math.hypot(dx, dy) || 1, b = Math.min(bevel * k, m * 0.45);
      pts.push(new T.Vector2(Math.max(0, r + (dx / m) * b), y + (dy / m) * b));
    }
  });
  const g = new T.LatheGeometry(pts, seg);
  return creased(g);
}

/** Flat-shade only where faces meet sharply, so turned and cut parts keep crisp edges and round sides. */
export function creased(geometry, angle = 0.62) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position, faces = p.count / 3, map = new Map(), fn = [];
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const key = (v) => `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`;
  const keys = [];
  for (let f = 0; f < faces; f += 1) {
    a.fromBufferAttribute(p, f * 3); b.fromBufferAttribute(p, f * 3 + 1); c.fromBufferAttribute(p, f * 3 + 2);
    const k = [key(a), key(b), key(c)];
    const n = b.sub(a).cross(c.sub(a)).clone(); fn.push(n); // left area-weighted
    for (const q of k) { keys.push(q); if (!map.has(q)) map.set(q, []); map.get(q).push(f); }
  }
  const nor = new Float32Array(p.count * 3), lim = Math.cos(angle), s = new T.Vector3(), u = fn.map((n) => n.clone().normalize());
  for (let i = 0; i < p.count; i += 1) {
    const f = Math.floor(i / 3); s.set(0, 0, 0);
    for (const o of map.get(keys[i])) if (u[o].dot(u[f]) > lim) s.add(fn[o]);
    s.normalize(); nor.set([s.x, s.y, s.z], i * 3);
  }
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return g;
}

/** A plate cut from an outline (list of [x, y], or a Shape) with bevelled edges, centred on z. */
export function plate(outline, depth, bevel = 0.02, curveSegments = 14) {
  const shape = Array.isArray(outline) ? new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y))) : outline;
  const g = new T.ExtrudeGeometry(shape, { depth: Math.max(1e-3, depth - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return creased(g, 0.5);
}

/** Collects the parts of one rigid piece and welds them: one mesh per material. */
export class Kit {
  constructor() { this.bins = new Map(); }

  add(material, geometry, { p = [0, 0, 0], r = [0, 0, 0], s = 1, m = null } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const local = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s));
    if (m) local.premultiply(m);
    g.applyMatrix4(local);
    if (local.determinant() < 0) flip(g);
    g.morphAttributes = {};
    if (!this.bins.has(material)) this.bins.set(material, []);
    this.bins.get(material).push(g);
    return this;
  }

  /** The same part on both sides: `make(side)` with side 1 then -1. */
  both(make) { make(1); make(-1); return this; }

  into(group, { cast = true, receive = true } = {}) {
    for (const [material, list] of this.bins) {
      const mesh = new T.Mesh(list.length === 1 ? list[0] : T.mergeGeometries(list), material);
      const solid = !material.transparent && !material.isMeshBasicMaterial;
      mesh.castShadow = cast && solid; mesh.receiveShadow = receive && solid;
      group.add(mesh);
    }
    this.bins.clear();
    return group;
  }
}

function flip(g) {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, v = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k += 1) { const t = v[(i + 1) * n + k]; v[(i + 1) * n + k] = v[(i + 2) * n + k]; v[(i + 2) * n + k] = t; }
  }
}

export const joint = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };

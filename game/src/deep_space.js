// What hangs behind the forge: a painted nebula, a planet with a lit rim, drifting wreckage and a slow brass gantry.
import * as T from '../vendor/three.min.js';
import { Kit, box, hoop, joint } from './part_kit.js';

const TAU = Math.PI * 2;
const NOISE = `float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+1.7; a*=0.5; } return s; }`;

export class DeepSpace {
  constructor(scene, m, renderer) {
    this.root = joint(scene);
    this.sky = new T.Mesh(new T.SphereGeometry(110, 48, 32), new T.MeshBasicMaterial({ map: this.paintNebula(renderer), side: T.BackSide, depthWrite: false }));
    this.root.add(this.sky);
    this.planet = new T.Mesh(new T.SphereGeometry(1, 72, 48), new T.ShaderMaterial({
      uniforms: { uSun: { value: new T.Vector3(0.75, 0.6, -0.25).normalize() } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uSun; varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
        void main(){ float day = smoothstep(-0.25, 0.9, dot(vN, uSun)); float bands = fbm(vec3(vP.x * 2.0, vP.y * 9.0, vP.z * 2.0) + fbm(vP * 4.0) * 1.3);
          vec3 c = mix(vec3(0.03,0.06,0.17), vec3(0.16,0.2,0.46), bands); c = mix(c, vec3(0.5,0.26,0.36), smoothstep(0.56, 0.78, bands) * 0.55);
          float rim = pow(clamp(1.0 - dot(vN, vV), 0.0, 1.0), 3.2); gl_FragColor = vec4(c * (0.16 + day * 1.15) + vec3(0.2,0.62,1.0) * rim * (0.22 + day * 1.25), 1.0); }`,
    }));
    this.root.add(this.planet);
    // Wreckage of the old constellation machines: one instanced mesh.
    const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), m.graphite, 60), d = new T.Object3D(); this.rocks = joint(this.root);
    let s = 31; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i += 1) { const a = rnd() * TAU, r = 14 + rnd() * 17; d.position.set(Math.cos(a) * r, -9 + rnd() * 11, Math.sin(a) * r - 5); d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); d.scale.set(0.12 + rnd() ** 3 * 0.9, 0.1 + rnd() ** 3 * 0.6, 0.14 + rnd() ** 3 * 0.8); d.updateMatrix(); rocks.setMatrixAt(i, d.matrix); }
    this.rocks.add(rocks);
    // Two great rings below the platform, turning against each other.
    this.gantry = [[15.5, -4.6, 0.09], [19.5, -8.5, -0.055]].map(([R, y, rate], n) => {
      const g = joint(this.root, 0, y, 0), kit = new Kit();
      kit.add(n ? m.graphite : m.darkBrass, hoop(R, 0.34, 140, 8), { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.55] }).add(m.brass, hoop(R - 0.75, 0.07, 140, 6), { r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 36; i += 1) { const a = (i / 36) * TAU; kit.add(i % 6 ? m.graphite : m.brass, box(1.15, 0.36, i % 6 ? 0.34 : 0.9, 0.08), { p: [Math.cos(a) * (R - 0.2), 0, Math.sin(a) * (R - 0.2)], r: [0, -a, 0] }); if (i % 6 === 3) kit.add(n ? m.cyanSoft : m.amberSoft, box(0.5, 0.1, 0.16, 0.03), { p: [Math.cos(a) * (R - 0.2), 0.24, Math.sin(a) * (R - 0.2)], r: [0, -a, 0] }); }
      kit.into(g, { cast: false, receive: false });
      return { g, rate };
    });
    this.place('play');
  }

  /** The sky is painted once into a texture, so its noise costs nothing while playing. */
  paintNebula(renderer) {
    const target = new T.WebGLRenderTarget(2048, 1024, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const paint = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 vUv; ${NOISE}
      void main(){ float a = vUv.x * 6.2831853, e = (vUv.y - 0.5) * 3.1415926; vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
        float f = fbm(d * 2.6 + 3.0), g = fbm(d * 5.0 + f * 2.0), dust = smoothstep(0.42, 0.75, fbm(d * 3.7 + 9.0));
        vec3 c = mix(vec3(0.004,0.008,0.028), vec3(0.018,0.05,0.14), smoothstep(0.25, 0.75, f));
        c += vec3(0.16,0.045,0.2) * pow(smoothstep(0.42, 0.85, g), 1.6) * (1.0 - dust * 0.7) + vec3(0.02,0.15,0.22) * pow(smoothstep(0.5, 0.9, fbm(d * 3.1 - 4.0)), 1.5) * 1.3;
        vec3 q = d * 150.0, i = floor(q); float r = h(i), s = smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * step(0.988, r); c += mix(vec3(0.6,0.8,1.0), vec3(1.0,0.8,0.55), h(i + 3.0)) * s * (0.4 + 5.0 * pow(h(i + 7.0), 6.0));
        gl_FragColor = vec4(c, 1.0); }` }));
    const scene = new T.Scene(); scene.add(paint);
    renderer.setRenderTarget(target); renderer.render(scene, new T.Camera()); renderer.setRenderTarget(null);
    paint.geometry.dispose(); paint.material.dispose();
    return target.texture;
  }

  /** The planet sits where each camera needs it. */
  place(view) {
    if (view === 'play') { this.planet.position.set(-25, -30, -24); this.planet.scale.setScalar(17); }
    else { this.planet.position.set(-30, 3, -72); this.planet.scale.setScalar(21); }
  }

  update(dt, time) {
    this.gantry.forEach(({ g, rate }) => { g.rotation.y += dt * rate; });
    this.rocks.rotation.y = time * 0.012; this.rocks.position.y = Math.sin(time * 0.3) * 0.3; this.sky.rotation.y = time * 0.002;
  }
}

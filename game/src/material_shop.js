// The palette and every shared material. Energy colours carry values above 1 so that only real light sources bloom.
import * as T from '../vendor/three.min.js';

export const PALETTE = { navy: 0x080e20, ivory: 0xe8e1cf, amber: 0xffba45, cyan: 0x36e5ff, magenta: 0xf13780, mint: 0x62f5b1, violet: 0x9a6bff, red: 0xff3b3b };

export const glowColor = (hex, power) => new T.Color(hex).multiplyScalar(power);

/** Adds a soft edge light to a lit material, so dark shapes stay cut out from a dark world. */
export function withRim(material, hex, strength = 0.5, power = 2.6) {
  const rim = new T.Color(hex).multiplyScalar(strength);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.uniforms.uFlash = material.userData.flash ?? { value: new T.Color(0, 0, 0) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform vec3 uFlash;')
      .replace('#include <opaque_fragment>', `float rimEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${power.toFixed(2)});
        outgoingLight += uRim * rimEdge + uFlash;\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `rim${power}`;
  return material;
}

/** Small canvas textures for wear: speckle for fired ceramic, streaks for brushed brass, pitting for cast metal. */
function wear(kind, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  let seed = kind.length * 7919;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = kind === 'ceramic' ? '#8a8a8a' : '#9a9a9a'; g.fillRect(0, 0, size, size);
  if (kind === 'brass') for (let i = 0; i < 900; i += 1) { const v = 90 + rnd() * 130; g.strokeStyle = `rgba(${v},${v},${v},.28)`; const y = rnd() * size; g.beginPath(); g.moveTo(rnd() * size - 60, y); g.lineTo(rnd() * size + 60, y + (rnd() - 0.5) * 3); g.stroke(); }
  else for (let i = 0; i < 700; i += 1) { const v = 70 + rnd() * 150, r = 1 + rnd() * (kind === 'ceramic' ? 14 : 5); g.fillStyle = `rgba(${v},${v},${v},${kind === 'ceramic' ? 0.06 : 0.22})`; g.beginPath(); g.arc(rnd() * size, rnd() * size, r, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4;
  return t;
}

export function makeMaterials() {
  const ceramicWear = wear('ceramic'), brassWear = wear('brass'), castWear = wear('graphite');
  const physical = (o) => new T.MeshPhysicalMaterial(o), standard = (o) => new T.MeshStandardMaterial(o);
  const light = (hex, power, extra = {}) => new T.MeshBasicMaterial({ color: glowColor(hex, power), ...extra });
  return {
    ceramic: withRim(physical({ color: 0xece5d3, roughness: 0.62, roughnessMap: ceramicWear, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.9 }), 0x9fdcff, 0.4, 3),
    ceramicWarm: withRim(physical({ color: 0xd9c9a6, roughness: 0.6, roughnessMap: ceramicWear, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.35 }), 0x9fdcff, 0.3, 3),
    brass: withRim(standard({ color: 0xeab65c, roughness: 0.42, roughnessMap: brassWear, metalness: 1, envMapIntensity: 1.35 }), 0xffc56b, 0.28, 2.6),
    darkBrass: withRim(standard({ color: 0x8f6430, roughness: 0.55, roughnessMap: brassWear, metalness: 1, envMapIntensity: 1.1 }), 0xffb04a, 0.12, 3),
    graphite: withRim(standard({ color: 0x39435a, roughness: 0.62, roughnessMap: castWear, metalness: 0.72, envMapIntensity: 1.05 }), 0x5fb8ff, 0.3, 2.8),
    steel: withRim(standard({ color: 0x59657f, roughness: 0.46, roughnessMap: castWear, metalness: 0.85, envMapIntensity: 1.2 }), 0x9fc4ff, 0.3, 2.6),
    ink: new T.MeshBasicMaterial({ color: 0x0a0722 }),
    lampEye: standard({ color: 0xfff3d6, roughness: 0.25, metalness: 0, emissive: 0xffe2b0, emissiveIntensity: 0.16 }),
    armour: standard({ color: 0x3a4766, roughness: 0.52, roughnessMap: castWear, metalness: 0.7, envMapIntensity: 0.9 }), armourDark: standard({ color: 0x28324c, roughness: 0.66, roughnessMap: castWear, metalness: 0.65, envMapIntensity: 0.8 }),
    copper: withRim(standard({ color: 0xd9743c, roughness: 0.38, roughnessMap: brassWear, metalness: 1, envMapIntensity: 1.3 }), 0xff9a5c, 0.25, 2.6),
    rubber: withRim(standard({ color: 0x161b28, roughness: 0.82, metalness: 0.05 }), 0x5fb8ff, 0.22, 2.6),
    visor: withRim(physical({ color: 0x050a1b, roughness: 0.07, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 }), 0x3aa8ff, 0.5, 3.2),
    obsidian: withRim(physical({ color: 0x1b1430, roughness: 0.34, roughnessMap: castWear, metalness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.4 }), 0xf13780, 0.85, 2.4),
    carapace: withRim(physical({ color: 0xe0308a, roughness: 0.36, roughnessMap: castWear, metalness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 1.4 }), 0xff5fa6, 0.95, 2.1),
    gilt: withRim(physical({ color: 0xffb91f, roughness: 0.3, roughnessMap: castWear, metalness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.4 }), 0xffe9a0, 1.1, 1.9), // what a caught machine turns to
    crimson: withRim(physical({ color: 0xe01410, roughness: 0.36, roughnessMap: castWear, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.1 }), 0xff6a3c, 0.8, 2.4),
    violetMetal: withRim(physical({ color: 0x7a34e8, roughness: 0.34, roughnessMap: castWear, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.3 }), 0xd6a8ff, 0.9, 2.3),
    hazard: withRim(standard({ color: 0xffb02e, roughness: 0.5, metalness: 0.25 }), 0xffd58a, 0.25, 2.6),
    cyan: light(PALETTE.cyan, 1.7), cyanSoft: light(PALETTE.cyan, 1.05), white: light(0xeafcff, 2.2),
    amber: light(0xffa62e, 1.55), amberDim: light(0xa8641c, 0.7), amberSoft: light(PALETTE.amber, 1.05),
    mint: light(PALETTE.mint, 1.7), magenta: light(0xff2f86, 2.2), magentaSoft: light(PALETTE.magenta, 1.2),
    red: light(0xff3524, 2.5), orange: light(0xff5a1c, 2.7), purple: light(0xff3fb4, 2.4),
  };
}

/** The little studio that metal and glass reflect: a warm softbox above, a cyan strip to the left, magenta low right. */
export function makeReflections(renderer) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x0a1230);
  const panel = (hex, power, w, h, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: glowColor(hex, power), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  panel(0xffe6c4, 7, 7, 4, 3, 8, 5);
  panel(0xffffff, 5, 2, 6, 7, 3, 5);
  panel(0x9fd8ff, 4.5, 2.4, 9, -8, 2, 1);
  panel(0x7fa8ff, 2.2, 9, 3, -2, 3, -9);
  panel(0xff7a9d, 1.4, 3, 4, 7, -2, -5);
  panel(0xffb14a, 0.6, 9, 2, 0, -5, 5);
  const pmrem = new T.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose();
  return map;
}

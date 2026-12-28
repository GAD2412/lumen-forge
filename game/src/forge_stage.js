// The stage: renderer, lights, reflections, camera and the glow pass. It knows nothing about the rules of the game.
import * as T from '../vendor/three.min.js';
import { makeReflections } from './material_shop.js';

export class ForgeStage {
  constructor(canvas, { quality = 'high' } = {}) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x050914);
    this.scene.environment = makeReflections(this.renderer);
    this.scene.environmentIntensity = 0.62;
    this.camera = new T.PerspectiveCamera(24, 1.6, 1, 220);
    this.quality = quality; this.sharpness = 1; this.slowFor = 0;
    this.shake = 0;
    this.addLights();
    this.composer = new T.EffectComposer(this.renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: quality === 'high' ? 4 : 0 }));
    this.composer.addPass(new T.RenderPass(this.scene, this.camera));
    this.bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.24, 0.5, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new T.OutputPass());
    this.resize();
  }

  addLights() {
    this.key = new T.DirectionalLight(0xffdcae, 2.1);
    this.key.position.set(7, 15, 8);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(this.quality === 'high' ? 2048 : 1024);
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.03; this.key.shadow.radius = 4;
    this.shadowReach(11);
    this.rimLight = new T.DirectionalLight(0x74ccff, 1.9); this.rimLight.position.set(-9, 6, -9);
    this.backLight = new T.DirectionalLight(0xff4a92, 0.55); this.backLight.position.set(10, 4, -8);
    this.fill = new T.HemisphereLight(0x7fa6ff, 0x1a1230, 0.42);
    this.scene.add(this.key, this.key.target, this.rimLight, this.backLight, this.fill);
  }

  shadowReach(r) {
    const c = this.key.shadow.camera;
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 46; c.updateProjectionMatrix();
  }

  /** On a computer that cannot keep up, trade sharpness for speed: a step down after 1.5 seconds of frames under 42 a second. */
  watch(dt) {
    this.slowFor = dt > 0.024 && dt < 0.1 ? this.slowFor + dt : Math.max(0, this.slowFor - dt * 2);
    if (this.slowFor > 1.5 && this.sharpness > 0.45) { this.sharpness *= 0.8; this.slowFor = 0; this.resize(); }
  }

  resize(width = window.innerWidth, height = window.innerHeight) {
    const ratio = Math.max(0.6, Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.25) * this.sharpness);
    this.width = width; this.height = height;
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio); this.composer.setSize(width, height);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }

  /** Look from `eye` to `target`; the shake is a small, quickly fading offset, never a rotation. */
  frame(eye, target, dt = 0) {
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const s = this.shake * this.shake * 0.24, t = performance.now() * 0.001;
    this.camera.position.set(eye.x + Math.sin(t * 71) * s, eye.y + Math.sin(t * 57 + 1) * s, eye.z);
    this.camera.lookAt(target.x + Math.sin(t * 71) * s, target.y + Math.sin(t * 57 + 1) * s, target.z);
  }

  render() {
    this.renderer.info.reset();
    this.composer.render();
  }
}

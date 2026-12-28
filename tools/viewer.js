// Development only: one model on a plain floor. ?model=kilo&pose=hero&yaw=0.5&pitch=0.2&dist=9
import * as T from '../game/vendor/three.min.js';
import { ForgeStage } from '../game/src/forge_stage.js';
import { makeMaterials } from '../game/src/material_shop.js';

const q = new URLSearchParams(location.search), num = (k, d) => Number(q.get(k) ?? d);
const stage = new ForgeStage(document.getElementById('c')), mats = makeMaterials();
const floor = new T.Mesh(new T.CircleGeometry(9, 64), new T.MeshStandardMaterial({ color: 0x1a2440, roughness: 0.6, metalness: 0.4 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; stage.scene.add(floor);
const name = q.get('model') ?? 'kilo';
let tick = () => {}, height = num('h', 1.5);
if (name === 'forge') {
  const { CelestialForge } = await import('../game/src/celestial_forge.js'), { DeepSpace } = await import('../game/src/deep_space.js'), { StarReactor } = await import('../game/src/star_reactor.js');
  const { KiloRobot } = await import('../game/src/kilo_robot.js'), { FoeCast } = await import('../game/src/foe_models.js');
  floor.visible = false;
  const forge = new CelestialForge(stage.scene, mats), space = new DeepSpace(stage.scene, mats, stage.renderer), star = new StarReactor(stage.scene, mats), live = num('live', 1);
  const kilo = new KiloRobot(mats); kilo.resetPose(); kilo.root.scale.setScalar(num('size', 0.95)); kilo.root.position.set(1.4, 0, 4.2); stage.scene.add(kilo.root);
  const cast = new FoeCast(stage.scene, mats), foes = ['scarab', 'scarab', 'scarab', 'stinger', 'sever', 'wisp', 'mine'].map((kind, i) => ({ id: i + 1, kind, x: [-2, -1, -1.7, 4, -5.2, 1.5, 6.6][i], z: [1.6, 2.4, 3, 0, -2.4, -3.4, 0.2][i], vx: 1, vz: 1, face: i, age: 4, stun: 0, state: 'roam', clock: 0.3, seed: i / 7, aim: 0 }));
  let time = 0; const relays = [0, 1, 2].map((i) => ({ live: i < live, cells: i < live ? 3 : i }));
  tick = (dt) => { time += dt; forge.update(dt, time, relays, false); space.update(dt, time); star.update(dt, time, live, false); kilo.run(dt, { vx: -5, vz: 1 }); cast.sync(foes, time); };
} else if (name === 'kilo') {
  const { KiloRobot } = await import('../game/src/kilo_robot.js');
  const poses = (q.get('pose') ?? 'hero').split(',');
  const all = poses.map((pose, i) => { const k = new KiloRobot(mats); k.resetPose(); k.root.position.x = (i - (poses.length - 1) / 2) * 3; k.root.rotation.y = num('turn', 0); stage.scene.add(k.root); return [k, pose]; });
  tick = (dt) => all.forEach(([k, pose]) => { if (pose === 'run') { k.run(dt, { vx: 5, vz: 5, power: 1 }); } else if (pose === 'idle') { k.run(dt, { vx: 0, vz: 0 }); k.root.rotation.y = num('turn', 0); } else k[{ hero: 'poseHero', win: 'poseVictory', lose: 'poseDefeat' }[pose]](dt); });
} else {
  const { showcase } = await import('../game/src/foe_models.js');
  tick = showcase(stage.scene, mats, name);
}
const yaw = num('yaw', 0.5), pitch = num('pitch', 0.15), dist = num('dist', 11);
const target = new T.Vector3(num('x', 0), height, 0);
const eye = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
for (let i = 0; i < num('warm', 40); i += 1) tick(1 / 60);
let frames = 0;
const loop = () => { tick(1 / 60); stage.frame(eye, target); stage.render(); if ((frames += 1) === 4) document.title = 'ready'; requestAnimationFrame(loop); };
loop();

// ?shot=title|play|over&seed=1 stops the game at a real moment for a screenshot: the autopilot plays an ordinary run by
// the ordinary rules and the picture is what the game then shows. Nothing is staged, placed or painted for the camera.
import { STEP } from './forge_rules.js';
import { Autopilot, SKILL } from './autopilot.js';

const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Play from the start to `until` seconds (or the end) with the picture following every frame. */
export function playTo(game, seed, skill, until) {
  const pilot = new Autopilot(SKILL[skill], seed * 97 + 11), { world, view, hud } = game, dt = 1 / 60;
  game.start(seed); game.running = true;
  while (!world.over && world.time < until) {
    for (let i = 0; i < Math.round(dt / STEP); i += 1) { const d = pilot.decide(world, STEP); world.step(STEP, d.x, d.z); }
    game.tell(); view.draw(dt, world); hud.update(dt, world, game.advice());
  }
}

export function stageShot(game, params) {
  game.shot = true; game.sound.wake = () => {}; Math.random = seeded(5);
  const shot = params.get('shot'), seed = Number(params.get('seed') ?? 1), skill = params.get('skill') ?? 'expert', dt = 1 / 60;
  if (shot === 'title') { for (let i = 0; i < Number(params.get('t') ?? 2.2) * 60; i += 1) game.scene.update(dt); }
  else {
    playTo(game, seed, skill, shot === 'play' ? Number(params.get('t') ?? 40) : 99);
    if (shot === 'over') { game.best = Number(params.get('best') ?? 0); game.finish(); for (let i = 0; i < 90; i += 1) game.scene.update(dt); }
  }
  game.stage.render(); document.documentElement.dataset.shot = shot;
  // The picture holds still; it is drawn again each frame so the browser always has a finished one to capture.
  let n = 0; const hold = () => { game.stage.render(); if ((n += 1) === 6) window.shotReady = true; requestAnimationFrame(hold); }; hold();
}

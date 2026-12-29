// LUMEN FORGE: a 60-second arcade run. This file only conducts: rules, picture, sound and screens live in their own files.
import { RELAY, RUN_SECONDS, STEP, groupFactor } from './forge_rules.js';
import { RELAY_INK } from './relay_machines.js';
import { ForgeWorld } from './forge_world.js';
import { ArrowInput } from './arrow_input.js';
import { ForgeHud } from './forge_hud.js';
import { ForgeSound } from './forge_sound.js';
import { ForgeStage } from './forge_stage.js';
import { ForgeView } from './forge_view.js';
import { TitleScene } from './title_scene.js';
import { stageShot } from './shot_scenes.js';

const params = new URLSearchParams(location.search);
const BEST_KEY = 'lumen-forge-best';
const readBest = () => { try { return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch { return 0; } };
const saveBest = (n) => { try { localStorage.setItem(BEST_KEY, String(n)); } catch { /* private mode: the record lasts until the tab closes */ } };

export class LumenForge {
  constructor() {
    this.stage = new ForgeStage(document.getElementById('forge'), { quality: params.get('quality') ?? 'high' });
    this.view = new ForgeView(this.stage); this.scene = new TitleScene(this.view); this.sound = new ForgeSound();
    this.hud = new ForgeHud(document.getElementById('hud'), (what) => this.act(what));
    this.world = new ForgeWorld(1); this.best = readBest(); this.view.onRelay = () => { // told as the machine wakes, after the catch that paid for it
      const n = this.view.shown.filter((s) => s.live).length; this.sound.cue('relay');
      this.hud.banner(`RELAY ${n}/3`, n === 3 ? '+4,500. The whole ring is live' : '+1,500. Its gold line is yours to use', '#ffd27a');
    };
    this.input = new ArrowInput((e) => this.key(e), () => this.pause(true));
    this.view.warm(); this.screen = null; this.paused = false; this.slow = 0; this.late = 0; this.frames = [];
    addEventListener('resize', () => { this.stage.resize(); if (this.screen !== 'play') this.scene.layout(); });
    this.goTitle();
  }

  // ---- screens -----------------------------------------------------------------------------------------------

  goTitle() { this.screen = 'title'; this.view.reset(); this.scene.show('title'); this.hud.show('title'); this.hud.setBest(this.best); this.sound.setHum(0, 1); this.sound.play(-1); }

  start(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.world.reset(seed); this.view.reset(); this.scene.show(null); this.hud.show('play'); this.screen = 'play'; this.running = false; this.debt = 0; this.after = 0; this.bowledAt = -9; this.told = [0, 0, 0]; this.reasons = 0; this.paused = false; this.hud.el.pause.hidden = true;
    this.sound.wake(); this.sound.cue('start'); this.sound.play(0); this.hud.say('Hold an arrow key to begin.');
  }

  finish() {
    const r = this.world.report(), record = r.score > this.best; if (record) { this.best = r.score; saveBest(r.score); }
    this.screen = 'results'; this.scene.show({ won: 'won', survived: 'held', looped: 'lost' }[r.outcome]); this.hud.show('results'); this.hud.setBest(0); this.hud.results(r, this.best, record);
    this.sound.play(-1); this.sound.cue(r.outcome === 'won' ? 'won' : 'lost'); if (record) setTimeout(() => this.sound.cue('record'), 900); this.shownAt = performance.now();
  }

  act(what) {
    this.sound.wake(); this.sound.play(this.sound.phase);
    if (what === 'start') this.start(); else if (what === 'title') { this.sound.cue('ui'); this.goTitle(); } else if (what === 'sound') this.hud.setSound(this.sound.toggle());
  }

  key(e) {
    const go = e.code === 'Enter' || e.code === 'Space';
    if (e.code === 'KeyM') this.act('sound');
    else if (this.paused) { if (go || e.code === 'Escape' || e.code.startsWith('Arrow')) this.pause(false); }
    else if (this.screen === 'play') { if (e.code === 'Escape' || e.code === 'KeyP') this.pause(true); }
    else if (go && !e.target.closest?.('button') && !(this.screen === 'results' && performance.now() - this.shownAt < 500)) this.act('start');
    else if (e.code === 'Escape' && this.screen === 'results') this.act('title');
  }

  pause(on) {
    if (this.shot || (on && (this.screen !== 'play' || this.after > 0))) { return; }
    this.paused = on; this.hud.el.pause.hidden = !on; this.sound.hush(on);
  }

  // ---- the run -----------------------------------------------------------------------------------------------

  /** The next objective in a few words. Each lesson is said only until the player has done it once. */
  advice() {
    const w = this.world, s = w.stats;
    if (!this.running) return 'Hold an <em>arrow key</em> to begin';
    if (w.over) return '';
    if (w.ignited) return 'You <em>win</em>. Every catch pays <em>×2</em>';
    if (w.ignitable) return '<em>Circle the star</em> to ignite it';
    if (w.guardian) return w.guardian.state === 'open' ? 'Core open. <em>Circle ECLIPSE</em>' : 'Leave the <b>red marks</b>';
    if (s.circuits === 0) return '<em>Loop</em> the round bugs. <b>Dodge spikes</b>';
    if (!this.view.shown.some((r) => r.live)) return 'Loop bugs <em>and a relay</em> together';
    if (s.living === 0) return w.anchors.length > 0 ? 'Go round the bugs and back to <i>gold</i>' : 'Cross the <i>gold line</i> to tie on';
    return w.relaysLive < 3 ? `Loop bugs with <em>relay ${w.relaysLive + 1} of 3</em>` : 'Loop <em>3 or more</em> through <i>gold</i>';
  }

  /** Words never lie over KILO: anything that would is moved out to the side it leans to. */
  besideKilo(p, gap = innerWidth * 0.15) {
    const w = this.world.kilo, k = this.view.project(w.x, 1.2, w.z); if (Math.abs(p.y - k.y) < innerHeight * 0.16 && Math.abs(p.x - k.x) < gap) p.x = k.x + (p.x < k.x ? -gap : gap);
    return p;
  }

  hear(e) {
    const { sound, hud, view, world } = this, at = () => view.project(e.x, 1.4, e.z);
    switch (e.type) {
      case 'circuit': {
        const n = e.caught.length, living = e.via.length > 0; this.missed = null; if (living) sound.cue('living', e.run);
        if (n === 0) { sound.cue('close'); break; }
        sound.cue('capture', n); if (e.chain > 1) sound.cue('chain', e.chain);
        const xs = e.poly.map((p) => p.x), zs = e.poly.map((p) => p.z), midX = (Math.min(...xs) + Math.max(...xs)) / 2;
        // The number stands just off the region, above or below it, on the side away from KILO: it never covers him or the catch.
        const above = view.project(midX, 0, Math.min(...zs)), below = view.project(midX, 0, Math.max(...zs)), kilo = at(), far = (p) => Math.hypot(p.x - kilo.x, p.y - kilo.y);
        above.y -= innerHeight * 0.07; below.y += innerHeight * 0.075; const spot = above.y > innerHeight * 0.26 && (below.y > innerHeight * 0.77 || far(above) > far(below)) ? above : { x: below.x, y: Math.min(innerHeight * 0.77, below.y) };
        this.besideKilo(spot, innerWidth * 0.2);
        const paid = `+${e.points.toLocaleString('en-US')}`, ink = living ? '#ffd27a' : '#a9f6ff'; if (n === 1) { hud.pop(paid, spot, ink, 0.8); if (living) this.slow = 0.03; break; } // one bug is a small thing: no headline
        hud.makeWay(); hud.pop(`${n} CAUGHT`, spot, ink, 1 + Math.min(0.5, n / 12), paid, (this.reasons += 1) > 4 ? '' : [living && e.power > 1 ? `GOLD ×${e.power}` : '', n >= 3 ? `GROUP ×${groupFactor(n)}` : ''].filter(Boolean).join('  '));
        if (n >= 4 || living) this.slow = 0.055; break;
      }
      case 'relay': this.slow = 0.07; hud.say(`Relay restored. ${e.live} of 3.`); break;
      case 'charge_relay': sound.cue('feed', e.cells); break;
      case 'phase': sound.play(e.index); if (e.index < 4) hud.banner(e.name, ['', 'Dodge the red lane, then loop the stuck stinger', 'Saw crabs cut your line. Never loop a mine', 'Catch wisps while the shield is open'][e.index]); break;
      case 'guardian': sound.cue('guardian'); hud.banner('ECLIPSE', world.relaysLive === 3 ? 'Your relays knock it open. Circle it' : 'Dodge, then circle its open core', '#ff8aa8'); hud.say('Eclipse, the corrupted guardian, has arrived.'); break;
      case 'guardianHit': sound.cue('guardianHit'); if (e.health > 0) hud.pop(`−${e.amount}`, this.besideKilo(view.project(e.x, 4.2, e.z)), e.by === 'loop' ? '#ff9db8' : '#ffd27a', 1.4, e.by === 'loop' ? 'ARMOUR TORN' : e.by === 'solar' ? 'SOLAR STRIKE' : 'RELAY STRIKE'); this.slow = 0.07; break;
      case 'guardianDown': sound.cue('guardianDown'); hud.banner('ECLIPSE BROKEN', 'Circle the star to win', '#ffc65c'); this.slow = 0.14; break;
      case 'ignite': sound.cue('ignite'); hud.banner('STAR REIGNITED', 'You win. +10,000, and every catch pays double', '#ffdf9a'); this.slow = 0.16; break;
      case 'hurt': sound.cue('hurt'); hud.hurt(); this.slow = 0.08; hud.say(`Hit. Integrity ${e.left}.`); break;
      case 'tick': sound.cue('tick', e.left); if (e.left !== 10 || world.ignited) break; // the last ten seconds always say what can still win the run
        if (world.guardian) hud.banner('CORE OVERHEATED', 'It cannot close any more. Circle it', '#ff8aa8'); else if (world.ignitable) hud.banner('TEN SECONDS', 'Circle the star to win', '#ffc65c'); break;
      case 'bump': sound.cue('bump'); break;
      case 'bowled': sound.cue('bowled'); if (world.time > (this.bowledAt ?? -9) + 1) hud.pop('BOWLED', at(), '#ffd27a', 0.8, 'LOOP THEM NOW'); this.bowledAt = world.time; break;
      case 'spoiled': sound.cue('spoiled'); hud.pop('SPOILED', at(), '#ff7a62', 1, 'MINE INSIDE'); break;
      case 'idle': hud.pop('EMPTY', at(), '#c9d8f5', 0.8, 'NO BUGS INSIDE'); break;
      case 'late': this.missed = { x: e.x, z: e.z, at: world.time + 0.3 }; break; // told only if no loop shuts right after
      case 'exposed': sound.cue('exposed'); if (e.by === 'network') break; hud.pop('CORE OPEN', view.project(e.x, 3.6, e.z), '#ffe2a6', 1); break;
      case 'answer': sound.cue('answer', e.relay); if ((this.told[e.relay] += 1) === 1) { const r = world.relays[e.relay]; hud.pop(RELAY.names[e.relay], this.besideKilo(view.project(r.x, 0, r.z + 2.6)), RELAY_INK[e.relay], 0.9, ['BLASTS THEM BACK', 'PULLS THEM IN', 'SLOWS THEM'][e.relay]); } break;
      case 'deflect': sound.cue('deflect'); hud.pop('SHIELDED', at(), '#d5dcf2', 0.8); break;
      case 'warn': case 'sever': case 'dash': case 'shield': case 'charge': case 'strike': case 'chainLost': case 'anchor': case 'anchorLost': sound.cue(e.type); break;
      default:
    }
  }

  tell() { for (const e of this.world.events) { this.view.answer(e, this.world); this.hear(e); } this.world.events.length = 0; }

  /** Whole fixed steps for the time that has passed; what is left over waits for the next frame. */
  advance(dt, steer = this.input.direction) {
    const w = this.world; this.debt += dt;
    while (this.debt >= STEP && !w.over) { this.debt -= STEP; w.step(STEP, steer.x, steer.z); }
    this.tell();
    if (this.missed && w.time > this.missed.at) { this.sound.cue('late'); this.hud.pop('TOO LATE', this.view.project(this.missed.x, 1.4, this.missed.z), '#c9d8f5', 0.8, 'THE LINE FADED'); this.missed = null; }
  }

  frame(dt) {
    if (this.paused) dt = 0;
    if (this.screen !== 'play') { this.scene.update(dt); this.stage.render(); return; }
    const w = this.world;
    if (!this.running && this.input.any) this.running = true;
    let pace = 1; if (this.slow > 0) { this.slow -= dt; pace = 0.12; }
    if (this.running && !w.over && dt > 0) this.advance(dt * pace);
    this.sound.setHum(this.paused || w.over ? 0 : Math.min(1, Math.hypot(w.kilo.vx, w.kilo.vz) / 7.4), w.chain);
    this.view.draw(dt * (w.over ? 0.35 : Math.max(pace, 0.35)), w); this.hud.update(dt, w, this.advice()); this.hud.clearOf(this.view.project(w.kilo.x, 2, w.kilo.z)); this.stage.render();
    if (w.over && dt > 0 && (this.after += dt) > (w.ignited ? 1.5 : 1.15)) this.finish();
  }

  loop() {
    let last = performance.now();
    const tick = (now) => { const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; this.stage.watch(dt); this.frame(dt); if (this.onFrame) this.onFrame(now); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
}

const game = new LumenForge();
await document.fonts.ready;
if (params.has('shot')) stageShot(game, params); else game.loop();
if (params.has('debug')) window.lumenForge = game;
export { RUN_SECONDS };

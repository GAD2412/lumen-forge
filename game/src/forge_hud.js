// Everything written on the screen: title, score, clock, combo, relays, guardian bar, hints and the results.
import { CHAIN, ECLIPSE, PHASES, PLAYER, RELAY, RUN_SECONDS } from './forge_rules.js';
import { RELAY_INK, drawRelayBadge } from './relay_machines.js';

const ARROW = (turn) => `<i><svg viewBox="0 0 20 20" style="rotate:${turn}deg"><path d="M10 3l8 12H2z"/></svg></i>`;
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="#62f5b1" stroke-width="4"><path d="M3 13l6 6L21 5"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="#8392bb" stroke-width="3"><circle cx="12" cy="12" r="9"/></svg>';
const number = (n) => Math.round(n).toLocaleString('en-US');

export class ForgeHud {
  constructor(root, act) {
    root.innerHTML = `
      <div class="vignette"></div><div class="hurt"></div>
      <section class="play" hidden>
        <div class="strip"><i></i></div>
        <div class="score"><span class="label">SCORE</span><b>0</b><div class="chain"><b>×1</b><div><span>COMBO</span><i></i></div></div></div>
        <div class="clock"><span class="label"></span><b>60</b><span class="unit">SEC</span></div>
        <div class="state"><div class="hull" role="img"></div><div class="relays"></div></div>
        <div class="banner"></div>
        <div class="boss" hidden><span class="label">ECLIPSE — CORRUPTED GUARDIAN</span><div></div></div>
        <div class="hint panel" hidden></div>
      </section>
      <section class="title" hidden>
<p class="pitch"><b>Loop the bugs.</b><b>Light the relays.</b><b>Wake the star.</b></p>
        <div class="actions"><button class="start" data-act="start">START</button><div class="keys" role="img" aria-label="Move with the arrow keys">${ARROW(0)}${ARROW(-90)}${ARROW(180)}${ARROW(90)}</div></div><p class="rule"><b>60 seconds</b>Arrow keys only</p>
      </section>
      <section class="results" hidden></section>
      <div class="corner"><span class="best" hidden></span><button class="sound" data-act="sound" aria-pressed="true">Sound on</button></div>
      <div class="pause" hidden><b>PAUSED</b><span>Press Enter to continue</span></div>
      <div class="live" aria-live="polite"></div>`;
    const $ = (s) => root.querySelector(s); this.root = root; this.$ = $;
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) { b.blur(); act(b.dataset.act); } });
    this.el = { play: $('.play'), title: $('.title'), results: $('.results'), pause: $('.pause'), score: $('.score>b'), chain: $('.chain'), chainN: $('.chain b'), chainBar: $('.chain i'), clock: $('.clock'), time: $('.clock b'), phase: $('.clock .label'), strip: $('.strip i'), hull: $('.hull'), relays: $('.relays'), boss: $('.boss'), bossBar: $('.boss div'), hint: $('.hint'), banner: $('.banner'), hurt: $('.hurt'), live: $('.live'), best: $('.best'), sound: $('.sound'), corner: $('.corner') };
    this.el.hull.innerHTML = '<i></i>'.repeat(PLAYER.integrity); this.el.bossBar.innerHTML = '<i></i>'.repeat(ECLIPSE.health);
    this.icons = [0, 1, 2].map((i) => { const c = document.createElement('canvas'); c.width = c.height = 128; const box = document.createElement('span'); box.append(c, RELAY.verbs[i]); box.style.setProperty('--ink', RELAY_INK[i]); this.el.relays.append(box); return c; });
    this.pops = Array.from({ length: 12 }, () => { const p = document.createElement('div'); p.className = 'pop'; this.el.play.append(p); return p; }); this.nextPop = 0; this.motions = new Map();
    this.seen = {};
  }

  show(screen) {
    for (const s of ['play', 'title', 'results']) this.el[s].hidden = s !== screen;
    this.el.corner.hidden = screen === 'play'; this.seen = {}; this.shownScore = 0;
    this.motions.clear(); for (const p of [...this.pops, this.el.banner]) p.style.opacity = 0; this.el.hint.hidden = true; this.el.hurt.style.opacity = 0;
  }

  setBest(best) { this.el.best.hidden = best <= 0; this.el.best.innerHTML = `Best <b>${number(best)}</b>`; }
  setSound(on) { this.el.sound.textContent = on ? 'Sound on' : 'Sound off'; this.el.sound.setAttribute('aria-pressed', String(on)); }
  say(text) { this.el.live.textContent = text; }

  /** Write only what changed since the last frame. */
  once(key, value, write) { if (this.seen[key] !== value) { this.seen[key] = value; write(value); } }

  update(dt, world, hint) {
    const { el } = this, left = Math.max(0, RUN_SECONDS - world.time);
    this.shownScore += (world.score - this.shownScore) * (1 - Math.exp(-dt * 14)); if (Math.abs(world.score - this.shownScore) < 1) this.shownScore = world.score;
    this.once('score', number(this.shownScore), (v) => { el.score.textContent = v; });
    this.once('time', Math.ceil(left), (v) => { el.time.textContent = v; el.clock.classList.toggle('last', v <= 10); });
    this.once('phase', world.phase, (v) => { el.phase.textContent = `LEVEL ${v + 1}/${PHASES.length}`; });
    el.strip.style.transform = `scaleX(${(left / RUN_SECONDS).toFixed(4)})`;
    this.once('chain', world.chain, (v) => { el.chain.classList.toggle('on', v > 1); el.chain.classList.toggle('hot', v >= 5); if (v > 1) el.chainN.textContent = `×${v}`; });
    if (world.chain > 1) el.chainBar.style.setProperty('--left', Math.max(0, world.chainClock / CHAIN.window).toFixed(3));
    this.once('hull', world.kilo.integrity, (v) => { [...el.hull.children].forEach((c, i) => c.classList.toggle('gone', i >= v)); el.hull.classList.toggle('low', v === 1); el.hull.setAttribute('aria-label', `Integrity ${v} of ${PLAYER.integrity}`); });
    world.relays.forEach((r, i) => {
      const fill = r.live ? Math.ceil(Math.max(0, Math.min(1, 1 - (r.readyAt - world.time) / RELAY.recharge)) * 24) / 24 : r.cells / RELAY.cells;
      this.once(`relay${i}`, `${r.live}${fill}`, () => { drawRelayBadge(this.icons[i], i, { live: r.live, fill }); this.icons[i].parentNode.classList.toggle('lit', r.live); });
    });
    this.once('boss', world.guardian ? world.guardian.health : -1, (v) => { el.boss.hidden = v < 0; [...el.bossBar.children].forEach((c, i) => c.classList.toggle('gone', i >= v)); });
    this.once('hint', hint, (v) => { el.hint.hidden = !v; if (v) el.hint.innerHTML = v; });
    this.animate(dt);
    const hurt = Number(el.hurt.style.opacity) || 0; if (hurt > 0) el.hurt.style.opacity = Math.max(0, hurt - dt * 1.6).toFixed(3);
  }

  /** What KILO flies under goes faint: the player never loses sight of him. `p` is where his head is on the screen. */
  clearOf(p) {
    const x = p.x / innerWidth, y = p.y / innerHeight;
    this.once('overClock', y < 0.2 && Math.abs(x - 0.5) < 0.14, (v) => this.el.clock.classList.toggle('faint', v));
    this.once('overState', y < 0.33 && x > 0.7, (v) => this.$('.state').classList.toggle('faint', v));
    this.once('overScore', y < 0.3 && x < 0.25, (v) => this.$('.play .score').classList.toggle('faint', v));
  }

  hurt() { this.el.hurt.style.opacity = 1; }

  /** Pop-ups and banners move on the game's own clock, so they slow, pause and stop together with it. */
  animate(dt) {
    for (const [node, m] of this.motions) {
      m.t += dt / m.life; const { t } = m, arrive = Math.min(1, t / 0.13), leave = Math.max(0, (t - 0.7) / 0.3), ease = 1 - (1 - arrive) ** 3;
      if (t >= 1) { node.style.opacity = 0; this.motions.delete(node); continue; }
      node.style.opacity = (ease * (1 - leave)).toFixed(3);
      node.style.transform = m.rise ? `translate(-50%, ${(-45 - 95 * (1 - (1 - t) ** 2)).toFixed(1)}%) scale(${(0.5 + ease * 0.5 + 0.16 * Math.sin(arrive * Math.PI)).toFixed(3)})` : `scale(${(1.45 - 0.45 * ease).toFixed(3)})`;
    }
  }

  banner(text, small, color) { this.el.banner.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`; this.el.banner.style.color = color ?? ''; this.motions.set(this.el.banner, { t: 0, life: 1.7, rise: false }); }
  /** A catch is the news: whatever was still being said fades at once. */
  makeWay() { for (const p of this.pops) { const m = this.motions.get(p); if (m) m.t = Math.max(m.t, 0.88); } }
  /** `small` stands under the text; `tag` over it, saying why it paid so much. */
  pop(text, at, color, size = 1, small = '', tag = '') {
    // While a banner is up its band is taken: anything that would land there appears just under it.
    const busy = this.motions.has(this.el.banner), low = innerHeight * 0.27, clear = busy && at.y < low ? low : Math.max(innerHeight * 0.19, at.y), taken = this.pops.filter((o) => this.motions.has(o) && Math.abs(o.at.x - at.x) < innerWidth * 0.16 && Math.abs(o.at.y - clear) < innerHeight * 0.1), y = taken.length ? Math.max(...taken.map((o) => o.at.y)) + innerHeight * 0.1 : clear, p = this.pops[this.nextPop]; p.at = { x: at.x, y }; this.nextPop = (this.nextPop + 1) % this.pops.length; p.textContent = text; if (tag) p.prepend(Object.assign(document.createElement('i'), { textContent: tag })); if (small) p.append(Object.assign(document.createElement('small'), { textContent: small })); p.style.color = color; p.style.fontSize = `${2.5 * size}em`; const high = y < innerHeight * 0.33; p.style.left = `${Math.max(high ? innerWidth * 0.31 : 90, Math.min(high ? innerWidth * 0.62 : innerWidth - 90, at.x))}px`; // up there the corners belong to the score and the relays
     p.style.top = `${y}px`; this.motions.set(p, { t: 0, life: 1.1, rise: true }); }

  results(r, best, isRecord) {
    const won = r.outcome === 'won', held = r.outcome === 'survived', h1 = won ? 'STAR<br>REIGNITED' : held ? 'STILL<br>DARK' : 'LOOPED!';
    const why = won ? 'KILO broke ECLIPSE and lit the star. The forge is awake.' : held ? `KILO lasted the minute, but the star never lit. ${r.guardianDown ? 'It was open: one loop round it wins.' : r.relays === 3 ? 'Next time, circle ECLIPSE while its core is open.' : 'Each relay you light knocks a layer off ECLIPSE.'}` : `The bugs roped KILO with ${Math.ceil(RUN_SECONDS - r.time)} seconds to go.`;
    const facts = [[r.captured, 'Bugs looped'], [`×${r.bestChain}`, 'Best combo'], [`${r.relays}/3`, 'Relays lit'], [r.largest, 'Biggest loop']];
    const goals = [['relays', 'Light 3 relays'], ['guardian', 'Break ECLIPSE'], ['ignite', 'Ignite the star']]; // the way to a win, in order
    this.el.results.className = `results ${r.outcome}`;
    this.el.results.innerHTML = `<small class="kicker">${won ? 'YOU WIN' : held ? 'TIME UP' : 'GAME OVER'}</small><h1>${h1}</h1><p>${why}</p>
      <div class="total"><b>${number(r.score)}</b>${isRecord ? '<span class="new">NEW RECORD</span>' : `<span>Best<br>${number(best)}</span>`}</div>
      <div class="facts">${facts.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>
      <ul class="goals">${goals.map(([k, t]) => `<li class="${r.goals[k] ? 'done' : ''}" aria-label="${t}: ${r.goals[k] ? 'done' : 'not yet'}">${r.goals[k] ? TICK : CROSS}${t}</li>`).join('')}</ul>
      <div class="actions"><button class="start" data-act="start">PLAY AGAIN</button><button class="quiet" data-act="title">Title</button></div>`;
    this.say(`${h1.replace('<br>', ' ')}. Score ${number(r.score)}.`);
  }
}

// Drives the shipped page the way a player does and checks every screen, key and edge case: node tools/flowtest.mjs
// Each part opens its own tab, so the parts run side by side. A run is fast-forwarded with the game's own fixed steps.
import assert from 'node:assert/strict';
import { openChrome, serve } from './snap.mjs';

const site = await serve('game'), browser = await openChrome(['--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required']);
const results = [];

async function open({ before, size = [1280, 800], query = '?debug' } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] } }), page = await context.newPage(), problems = [];
  page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 200)); });
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(site.url)) problems.push(`left the page: ${r.url()}`); });
  if (before) await page.addInitScript(before);
  await page.goto(`${site.url}/${query}`); await page.waitForFunction(() => window.lumenForge);
  return { page, problems, context, look: (f, a) => page.evaluate(f, a) };
}
const part = async (name, options, body) => {
  const t = performance.now(), tab = await open(options);
  try { const note = await body(tab); assert.deepEqual([...new Set(tab.problems)], [], 'no console problems'); results.push(`ok    ${name}${note ? `: ${note}` : ''} (${((performance.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { results.push(`FAIL  ${name}: ${e.message}`); process.exitCode = 1; }
  await tab.context.close();
};
const state = () => { const g = window.lumenForge, w = g.world; return { screen: g.screen, time: w.time, score: w.score, x: w.kilo.x, z: w.kilo.z, hull: w.kilo.integrity, relays: w.relaysLive, outcome: w.outcome, foes: w.foes.length, paused: g.paused, held: g.input.held.length }; };
/** Plays on from here to the end of the run with the autopilot, much faster than real time. */
const rush = async (skill) => { const { Autopilot, SKILL } = await import('./src/autopilot.js'), g = window.lumenForge, p = new Autopilot(SKILL[skill], 5); g.running = true; while (!g.world.over) { for (let i = 0; i < 2; i += 1) { const d = p.decide(g.world, 1 / 120); g.world.step(1 / 120, d.x, d.z); } g.tell(); } };
/** Waits by the game's own clock, so a busy computer cannot change what is being tested. */
const played = async (page, seconds) => { const from = await page.evaluate(() => window.lumenForge.world.time); await page.waitForFunction((t) => window.lumenForge.world.time >= t, from + seconds, { timeout: 15000 }); };
const ended = (page) => page.waitForFunction(() => window.lumenForge.screen === 'results', null, { timeout: 15000 });

await Promise.all([
  part('start waits for the first arrow, KILO steers, nothing scrolls', {}, async ({ page, look }) => {
    assert.equal((await look(state)).screen, 'title'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    let s = await look(state); assert.equal(s.screen, 'play'); assert.equal(s.time, 0, 'the clock waits');
    await page.keyboard.down('ArrowRight'); await played(page, 0.4); s = await look(state); assert.ok(s.x > 0.5 && s.time > 0.2, `moved right to ${s.x}`);
    await page.keyboard.down('ArrowUp'); await played(page, 0.35); const up = await look(state); assert.ok(up.z < s.z - 0.3 && up.x > s.x, 'two arrows steer diagonally');
    await page.keyboard.down('ArrowLeft'); await played(page, 0.45); const back = await look(state); assert.ok(back.x < up.x + 0.6, 'the latest of two opposite arrows wins');
    for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft']) await page.keyboard.up(k);
    assert.deepEqual(await look(() => [scrollX, scrollY, document.documentElement.scrollHeight <= innerHeight]), [0, 0, true]);
  }),
  part('losing focus lets go of the keys and pauses, Enter goes on', {}, async ({ page, look }) => {
    await page.keyboard.press('Enter'); await page.keyboard.down('ArrowDown'); await played(page, 0.3);
    await look(() => window.dispatchEvent(new Event('blur'))); const a = await look(state); assert.ok(a.paused && a.held === 0);
    await page.waitForTimeout(400); const b = await look(state); assert.equal(b.time, a.time, 'time stands still'); assert.equal(b.z, a.z);
    await page.keyboard.press('Enter'); await played(page, 0.1); const c = await look(state); assert.ok(!c.paused && c.time > b.time);
    await page.keyboard.press('KeyP'); assert.ok((await look(state)).paused); await page.keyboard.press('Escape'); assert.ok(!(await look(state)).paused); await page.keyboard.up('ArrowDown');
  }),
  part('results, clean restart, record kept over a reload, back to the title', {}, async ({ page, look }) => {
    await page.keyboard.press('Enter'); await look(rush, 'expert'); await ended(page); const end = await look(state);
    await page.keyboard.press('Enter'); assert.equal((await look(state)).screen, 'results', 'a key still held from the fight does not skip the results');
    const text = await page.locator('.results').innerText(); assert.ok(text.includes(end.score.toLocaleString('en-US')), 'the final score is shown'); for (const goal of ['Light 3 relays', 'Break ECLIPSE', 'Ignite the star', 'NEW RECORD', { won: 'YOU WIN', survived: 'TIME UP', looped: 'GAME OVER' }[end.outcome]]) assert.ok(text.includes(goal), goal);
    await page.waitForTimeout(600); await page.keyboard.press('Enter'); await page.waitForTimeout(200); const s = await look(state);
    assert.deepEqual([s.screen, s.time, s.score, s.hull, s.relays, s.x], ['play', 0, 0, 3, 0, 0], 'nothing carries over');
    await look(rush, 'novice'); await ended(page); await page.getByRole('button', { name: 'Title' }).click(); assert.equal((await look(state)).screen, 'title');
    await page.reload(); await page.waitForFunction(() => window.lumenForge); const best = await look(() => window.lumenForge.best); assert.ok(best >= end.score); assert.ok((await page.locator('.best').innerText()).includes(best.toLocaleString('en-US')));
    return `score ${end.score}`;
  }),
  part('mouse start and the sound switch', {}, async ({ page, look }) => {
    await page.locator('.sound').click(); assert.equal(await look(() => window.lumenForge.sound.on), false); await page.keyboard.press('KeyM'); assert.equal(await look(() => window.lumenForge.sound.on), true);
    await page.getByRole('button', { name: 'START' }).click(); assert.equal((await look(state)).screen, 'play');
  }),
  part('a spoiled record in storage', { before: () => localStorage.setItem('lumen-forge-best', '{broken') }, async ({ look }) => { assert.equal(await look(() => window.lumenForge.best), 0); }),
  part('storage that throws', { before: () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }) }, async ({ page, look }) => { await page.keyboard.press('Enter'); await look(rush, 'novice'); await ended(page); }),
  part('every screen fits every window', {}, async ({ page, look }) => {
    const misses = [];
    for (const [w, h] of [[1920, 1080], [1280, 800], [1024, 768], [844, 390], [640, 640]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const screen of ['title', 'play', 'results']) {
        await look((s) => { const g = window.lumenForge; g.sound.wake(); if (s === 'title') g.goTitle(); else if (s === 'play') g.start(3); else { g.world.over = true; g.finish(); } }, screen); await page.waitForTimeout(80);
        misses.push(...await look(([s, W, H]) => [...document.querySelectorAll(`.${s} *, .corner *`)].filter((n) => n.offsetParent && n.innerText && !n.closest('.pop,.banner') && getComputedStyle(n).opacity !== '0').map((n) => [n, n.getBoundingClientRect()]).filter(([, r]) => r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)).map(([n]) => `${W}x${H} ${s} ${n.className || n.tagName} "${n.innerText.slice(0, 20)}"`), [screen, w, h]));
        assert.deepEqual(await look(() => { const c = document.getElementById('forge'); return [c.clientWidth, c.clientHeight]; }), [w, h]);
      }
    }
    assert.deepEqual(misses, []);
  }),
  part('twenty runs in a row leave nothing behind', {}, async ({ page, look }) => {
    const size = () => { globalThis.gc?.(); const g = window.lumenForge, i = g.stage.renderer.info; return { heap: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length, nodes: document.querySelectorAll('*').length }; };
    let seed = Math.floor(Math.random() * 1e6); // new runs every time: everything must be loaded before the first
    const once = async () => { await look(async ([skill, seed]) => { const g = window.lumenForge, { Autopilot, SKILL } = await import('./src/autopilot.js'); g.start(seed); const p = new Autopilot(SKILL[skill], 5); g.running = true; let n = 0; while (!g.world.over) { for (let i = 0; i < 4; i += 1) { const d = p.decide(g.world, 1 / 120); g.world.step(1 / 120, d.x, d.z); } g.tell(); g.view.draw(1 / 30, g.world); g.hud.update(1 / 30, g.world, ''); if ((n += 1) % 60 === 0) g.stage.render(); } g.finish(); g.scene.update(0.1); g.stage.render(); g.goTitle(); g.scene.update(0.1); g.stage.render(); }, ['expert', seed++]); };
    for (let i = 0; i < 3; i += 1) await once(); await page.waitForTimeout(300); const a = await look(size);
    for (let i = 0; i < 17; i += 1) await once(); await page.waitForTimeout(300); const b = await look(size);
    for (const k of ['geometries', 'textures', 'programs', 'nodes']) assert.ok(b[k] <= a[k] + 2, `${k} grew from ${a[k]} to ${b[k]}`); assert.ok(b.heap < a.heap + 12, `heap grew from ${a.heap} to ${b.heap} MB`);
    return `heap ${a.heap} to ${b.heap} MB, ${b.geometries} geometries, ${b.textures} textures, ${b.programs} programs`;
  }),
  part('the score and effects are heard and never clip', {}, async ({ page, look }) => {
    await page.keyboard.press('Enter');
    const levels = await look(async () => {
      const s = window.lumenForge.sound, c = s.ctx, out = [], meter = c.createAnalyser(); meter.fftSize = 8192; s.master.connect(meter); const d = new Float32Array(8192);
      for (let phase = 0; phase < 5; phase += 1) { s.phase = phase; let peak = 0, sum = 0, n = 0; for (let i = 0; i < 14; i += 1) { await new Promise((r) => setTimeout(r, 130)); meter.getFloatTimeDomainData(d); for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n += 1; } if (i === 5) { s.cue('capture', 5); s.cue('relay'); s.cue('hurt'); } } out.push([+Math.sqrt(sum / n).toFixed(3), +peak.toFixed(2)]); }
      return out;
    });
    assert.ok(levels.every(([rms]) => rms > 0.01), `silent: ${JSON.stringify(levels)}`); assert.ok(levels.every(([, peak]) => peak < 1.6), `too loud before the limiter: ${JSON.stringify(levels)}`);
    return `level and peak per phase before the limiter ${JSON.stringify(levels)}`;
  }),
]);
console.log(results.join('\n')); await browser.close(); site.close();

// Plays the shipped page in a real browser with real key events and reports what a player would meet:
// frame times, draw calls, memory across restarts, console errors and network use. node tools/playtest.mjs [runs] [quality]
// FROM=34 UNTIL=52 skips ahead with the game's own steps and measures only that stretch, the busiest of a run.
import { openChrome, serve } from './snap.mjs';

const RUNS = Number(process.argv[2] ?? 1), QUALITY = process.argv[3] ?? 'high';
const site = await serve('game'), browser = await openChrome(['--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required']);
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
const problems = [], outside = [];
page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 300)); });
page.on('request', (r) => { if (!r.url().startsWith(site.url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
await page.goto(`${site.url}/?debug&quality=${QUALITY}`); await page.waitForFunction(() => window.lumenForge);
await page.waitForTimeout(800);
// The pilot decides inside the page; the keys it wants are pressed through the browser like a person's.
await page.evaluate(async () => {
  const { Autopilot, SKILL } = await import('./src/autopilot.js'); const g = window.lumenForge; window.seen = [];
  window.newPilot = (skill, seed) => { window.pilot = new Autopilot(SKILL[skill], seed); window.frameTimes = []; let last = 0; g.onFrame = (now) => { if (g.screen === 'play' && last) window.frameTimes.push(now - last); last = now; }; };
  window.wish = () => { const d = window.pilot.decide(g.world, 1 / 60); return [d.x < 0 ? 'ArrowLeft' : d.x > 0 ? 'ArrowRight' : '', d.z < 0 ? 'ArrowUp' : d.z > 0 ? 'ArrowDown' : '']; };
});
const memory = () => page.evaluate(() => { globalThis.gc?.(); const { memory: m, programs } = window.lumenForge.stage.renderer.info; return { heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), geometries: m.geometries, textures: m.textures, programs: programs.length }; });
for (let run = 0; run < RUNS; run += 1) {
  await page.evaluate(([s, n]) => window.newPilot(s, n), [process.env.SKILL ?? 'expert', 11 + run * 97]);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => window.lumenForge.screen === 'play');
  if (process.env.FROM) await page.evaluate((from) => { const g = window.lumenForge, w = g.world; g.running = true; while (!w.over && w.time < from) { for (let i = 0; i < 2; i += 1) { const d = window.pilot.decide(w, 1 / 120); w.step(1 / 120, d.x, d.z); } g.tell(); } }, Number(process.env.FROM));
  const until = Number(process.env.UNTIL ?? 99);
  let held = ['', '']; let peak = { calls: 0, triangles: 0 };
  for (;;) {
    const [want, screen, info, time] = await page.evaluate(() => { const g = window.lumenForge, i = g.stage.renderer.info.render; return [g.world.over ? ['', ''] : window.wish(), g.screen, { calls: i.calls, triangles: i.triangles }, g.world.time]; });
    if (screen !== 'play' || time > until) break;
    if (info.calls > peak.calls) peak = info;
    for (const k of [0, 1]) if (held[k] !== want[k]) { if (held[k]) await page.keyboard.up(held[k]); if (want[k]) await page.keyboard.down(want[k]); }
    held = want; await page.waitForTimeout(16);
  }
  for (const k of held) if (k) await page.keyboard.up(k);
  const r = await page.evaluate(() => { const f = window.frameTimes.slice(5).sort((a, b) => a - b), at = (p) => +f[Math.floor(f.length * p)].toFixed(1), w = window.lumenForge.world; return { score: w.score, seconds: +w.time.toFixed(1), outcome: w.outcome, ropes: w.stats.ropes, oles: w.stats.oles, bugs: w.stats.captured, hits: w.stats.hits, frames: f.length, fps: +(1000 / (f.reduce((a, b) => a + b, 0) / f.length)).toFixed(1), p50: at(0.5), p95: at(0.95), p99: at(0.99), worst: +f[f.length - 1].toFixed(1), over33ms: f.filter((v) => v > 33.4).length }; });
  console.log(JSON.stringify({ run: run + 1, ...r, peakCalls: peak.calls, peakTriangles: peak.triangles, ...(await memory()) }));
  if (process.env.SNAP) await page.screenshot({ path: `${process.env.SNAP}/result${run}.jpg`, type: 'jpeg', quality: 88 });
  await page.waitForTimeout(900);
}
console.log('console problems:', problems.length ? [...new Set(problems)] : 'none'); console.log('requests outside the page:', outside.length ? outside : 'none');
await browser.close(); site.close();

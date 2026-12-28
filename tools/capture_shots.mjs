// Photographs the running game for screenshots/, as shots.json lists it: whole 1280 by 800 frames, uncropped and
// unedited, each saved at the best JPEG quality that stays under the competition's 256 KiB.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { openChrome, serve } from './snap.mjs';

const LIMIT = 256 * 1024, site = await serve('game'), browser = await openChrome(); mkdirSync('screenshots', { recursive: true });
await Promise.all(JSON.parse(readFileSync('shots.json', 'utf8')).map(async ({ name, query }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', (e) => { console.error(name, e.message); process.exitCode = 1; });
  await page.goto(`${site.url}/${query}`); await page.waitForFunction(() => window.shotReady, null, { timeout: 30000 });
  for (let quality = 95; ; quality -= 1) { const shot = await page.screenshot({ type: 'jpeg', quality }); if (shot.length <= LIMIT) { writeFileSync(`screenshots/${name}`, shot); console.log(name, quality, `${(shot.length / 1024).toFixed(0)} KiB`); break; } }
}));
await browser.close(); site.close();

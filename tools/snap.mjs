// Takes pictures of pages in headless Chrome: node tools/snap.mjs <outdir> <name>=<path-and-query> ...
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { homedir } from 'node:os';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.local/lib/node_modules/@playwright/mcp/node_modules/playwright-core');
export const { chromium } = require(existsSync(bundled) ? bundled : 'playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };

/** Serves a folder on a free local port. */
export function serve(root) {
  return new Promise((done) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = resolve(join(root, path.endsWith('/') ? `${path}index.html` : path));
      if (!file.startsWith(resolve(root)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(res);
    }).listen(0, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
  });
}

export const openChrome = (extra = []) => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...extra] });

if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const [out, ...jobs] = process.argv.slice(2);
  mkdirSync(out, { recursive: true });
  const site = await serve('.'), browser = await openChrome();
  const [w, h] = (process.env.SIZE ?? '1280x800').split('x').map(Number);
  await Promise.all(jobs.map(async (job) => {
    const at = job.indexOf('='), name = job.slice(0, at), page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => console.log(`${name}: ${e.stack?.split('\n').slice(0, 4).join(' | ')}`));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`${name}: ${m.text().slice(0, 600)}`); });
    await page.goto(`${site.url}/${job.slice(at + 1)}`);
    await page.waitForFunction(() => document.title === 'ready' || window.shotReady, null, { timeout: 25000 }).catch(() => console.log(`${name}: never became ready`));
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 90 });
  }));
  await browser.close(); site.close();
}

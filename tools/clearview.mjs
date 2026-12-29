// Is KILO ever under a number? Stands him on every spot of the arena, lets the camera settle, and measures the box round his
// whole body against every part of the display, at three window sizes. Also: how much of the arena's rim is in the picture.
import { openChrome, serve } from './snap.mjs';

const site = await serve('game'), browser = await openChrome(); let bad = 0;
await Promise.all([[1280, 800], [1920, 1080], [1024, 768]].map(async ([width, height]) => {
  const page = await browser.newPage({ viewport: { width, height } }); await page.goto(`${site.url}/?debug`); await page.waitForFunction(() => window.lumenForge);
  const r = await page.evaluate(() => {
    const g = window.lumenForge, { view, world, hud, stage } = g; g.start(3); g.frame = () => {}; world.time = 30; world.chain = 8; hud.update(1, world, ''); hud.el.ropes.hidden = false;
    const boxes = ['.score>b', '.chain', '.clock b', '.hull', '.ropes'].map((s) => [s, document.querySelector(`.play ${s}`).getBoundingClientRect()]), out = [], tall = { foot: 0, ride: 0 };
    for (const tamed of [false, true]) for (let x = -8; x <= 8; x += 0.5) for (let z = -8; z <= 8; z += 0.5) {
      if (Math.hypot(x, z) > 8.05) continue; world.tamed = tamed; const k = world.kilo; k.x = x; k.z = z; k.vx = k.vz = 0; for (let i = 0; i < 12; i += 1) view.gameCamera(0.5, k, null, tamed); view.draw(0.016, world, { camera: false }); view.arena.updateMatrixWorld(true); stage.camera.updateMatrixWorld();
      let l = 1e9, r2 = -1e9, t = 1e9, b = -1e9; view.kilo.root.traverse((o) => { if (!o.isMesh) return; const at = o.geometry.attributes.position; for (let i = 0; i < at.count; i += Math.max(1, Math.floor(at.count / 60))) { const p = view.point.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(stage.camera), X = (p.x * 0.5 + 0.5) * innerWidth, Y = (-p.y * 0.5 + 0.5) * innerHeight; l = Math.min(l, X); r2 = Math.max(r2, X); t = Math.min(t, Y); b = Math.max(b, Y); } });
      const key = tamed ? 'ride' : 'foot'; tall[key] = Math.max(tall[key], (b - t) / innerHeight);
      for (const [name, q] of boxes) if (l < q.right && r2 > q.left && t < q.bottom && b > q.top) out.push(`${key} (${x},${z}) ${name}`);
      if (t < 0 || b > innerHeight || l < 0 || r2 > innerWidth) out.push(`${key} (${x},${z}) off the screen`);
    }
    return { out, tall };
  });
  bad += r.out.length; console.log(`${width}x${height}: KILO is up to ${(r.tall.foot * 100).toFixed(0)}% of the height, riding ${(r.tall.ride * 100).toFixed(0)}%; covered at ${r.out.length} spots`, r.out.slice(0, 6), r.out.slice(-3));
}));
await browser.close(); site.close(); process.exitCode = bad ? 1 : 0;

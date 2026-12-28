// Bundles Three.js and copies the UI font into game/, so the shipped game needs no network and no build step.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';

mkdirSync('game/vendor', { recursive: true });
mkdirSync('game/fonts', { recursive: true });
await build({ entryPoints: ['tools/three_entry.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'game/vendor/three.min.js', legalComments: 'inline' });
copyFileSync('node_modules/three/LICENSE', 'game/vendor/three.LICENSE.txt');
for (const weight of [600, 800]) copyFileSync(`node_modules/@fontsource/oxanium/files/oxanium-latin-${weight}-normal.woff2`, `game/fonts/oxanium-${weight}.woff2`);
copyFileSync('node_modules/@fontsource/oxanium/LICENSE', 'game/fonts/oxanium.LICENSE.txt');
console.log(`three.min.js ${(statSync('game/vendor/three.min.js').size / 1024).toFixed(0)} KiB`);

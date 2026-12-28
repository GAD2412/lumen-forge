// Hands in LUMEN FORGE: copies the finished game and its screenshots to the output folder and writes the dossier the
// judge reads. Node 22 and its standard library only. To try it: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = import.meta.dirname, out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
for (const folder of ['game', 'screenshots']) cpSync(join(here, folder), join(out, folder), { recursive: true });
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (problem) {
  if (!(problem instanceof DossierError)) throw problem;
  console.error(problem.message);
  process.exitCode = 1;
}

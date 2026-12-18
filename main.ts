// Packaging step for the hand-in. The playable bundle and its
// screenshots are mirrored into the output directory, then the
// vendored dossier builder inspects that tree and its description
// is written alongside as dossier.json. Plain Node, no dependencies:
// point MAKEFUN_OUTPUT_DIR at a folder and run this file directly.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(destination, { recursive: true });

for (const bundlePart of ['game', 'screenshots']) {
  const source = join(repoRoot, bundlePart);
  if (bundlePart === 'screenshots' && !existsSync(source)) continue;
  cpSync(source, join(destination, bundlePart), { recursive: true });
}

const sizeLimits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossierPath = join(destination, 'dossier.json');
writeFileSync(dossierPath, buildDossier(destination, sizeLimits));
console.log('dossier written to', dossierPath);

// Bannerfall Tactics hand-in: copy game/ and screenshots/ into the output
// directory and write dossier.json with the kit's buildDossier, under the
// caps this bounty gates on. Runs on Node 22.18+ standard library only,
// twice with byte-identical output: the copy walks paths in sorted order
// and the dossier is a pure function of the copied tree.

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps from the bounty rules: dossier text 160 KiB, at most 4 screenshots
// of 256 KiB, game/ at most 993 entries and 48 MiB, paths 1,000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTreeSorted(from: string, to: string): number {
  let files = 0;
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) files += copyTreeSorted(src, dst);
    else if (entry.isFile()) {
      cpSync(src, dst);
      files++;
    } else {
      throw new Error('refusing non-regular file in hand-in: ' + src);
    }
  }
  return files;
}

function main(): void {
  // Start from a clean slate so a second run cannot inherit stale files.
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    rmSync(join(outputDir, name), { recursive: true, force: true });
  }
  mkdirSync(outputDir, { recursive: true });
  const gameFiles = copyTreeSorted(join(repoRoot, 'game'), join(outputDir, 'game'));
  const shotFiles = copyTreeSorted(
    join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
  if (shotFiles < 3 || shotFiles > 4) {
    throw new Error('screenshots/ must hold 3 or 4 images, found ' + shotFiles);
  }
  const dossier = buildDossier(repoRoot, CAPS);
  if (dossier.length > 1572864) {
    throw new Error('dossier.json exceeds the 1.5 MiB cap: ' + dossier.length);
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    'Bannerfall Tactics hand-in: ' + gameFiles + ' game files, ' +
    shotFiles + ' screenshots, dossier.json ' + dossier.length + ' bytes (' +
    Math.round(dossier.length / 1572864 * 100) + '% of cap) -> ' + outputDir);
}

main();

// Aurora Courier — Ring Runner Skies — hand-in program (Node 22, standard library only).
// The game is the static site under game/: a golden-hour flight game over
// an archipelago: thread the courier rings, then land on runway 36.
// Played offline in a desktop browser. This program copies game/ and screenshots/ into the output
// directory and writes dossier.json there with the vendored make.fun
// library, so the judge reads exactly what a player would open.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: at most 4 screenshots of at
// most 256 KiB each, a bounded game/ tree, and a dossier text budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

// A short, honest pre-flight: name anything that would make the dossier
// refuse this entry, before asking it to build one.
function preflight(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(root, 'game', 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  const shotsDir = join(root, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
    : [];
  if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4): ${shots.join(', ')}`);
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  console.error('main.ts: entry is not ready to hand in:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(outDir, { recursive: true });
  copyTree(join(root, 'game'), join(outDir, 'game'));
  copyTree(join(root, 'screenshots'), join(outDir, 'screenshots'));
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
    console.log(`Aurora Courier — Ring Runner Skies handed in: game/, screenshots/ and dossier.json written to ${outDir}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}

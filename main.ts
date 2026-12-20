// Aurora Courier — hand-in program for the make.fun flight-game bounty.
//
// What it does, in order:
//   1. Sanity-checks the entry sitting next to this file (the playable
//      page and the screenshot set) and bails out early if anything is off.
//   2. Copies game/ and screenshots/ into the output directory.
//   3. Asks the vendored dossier builder to describe that output, and
//      stores the bytes it returns as dossier.json alongside the copies.
//
// Running it locally (Node 22, nothing to install — standard library only):
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Without MAKEFUN_OUTPUT_DIR the output lands in /output, which is where
// the grading harness expects to pick the entry up. To just fly the game
// instead of packaging it, run `node serve.ts` and open the URL it prints.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// The bounty gate, spelled out once so the preflight below and the
// dossier builder are always judged against the same numbers.
const GATE: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

const SHOT_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

// Everything is anchored to this file's folder, not the caller's cwd,
// so the program behaves the same wherever it is launched from.
const repoRoot = dirname(fileURLToPath(import.meta.url));

function outputDirectory(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR?.trim();
  return resolve(fromEnv ? fromEnv : '/output');
}

// The page the browser will open first has to actually be there;
// a game folder without it is a folder of loose assets, not a game.
function checkPlayablePage(problems: string[]): void {
  const page = join(repoRoot, 'game', 'index.html');
  if (!existsSync(page) || !statSync(page).isFile()) {
    problems.push('game/index.html is missing — there is no page to play.');
  }
}

// Screenshots are the entry's shop window: a handful of stills, each
// small enough to travel inside the dossier. Hidden files (editor
// droppings, .DS_Store and friends) are ignored rather than counted.
function checkScreenshots(problems: string[]): void {
  const folder = join(repoRoot, 'screenshots');
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    problems.push('screenshots/ is missing — the entry needs its stills.');
    return;
  }

  const shots = readdirSync(folder).filter((name) => !name.startsWith('.'));
  const cap = GATE.screenshots!;
  if (shots.length === 0 || shots.length > cap.max) {
    problems.push(
      `screenshots/ holds ${shots.length} file(s); the gate allows between 1 and ${cap.max}.`,
    );
  }

  for (const name of shots) {
    const full = join(folder, name);
    if (!statSync(full).isFile()) {
      problems.push(`screenshots/${name} is not a plain file.`);
      continue;
    }
    if (!SHOT_EXTENSIONS.has(extname(name).toLowerCase())) {
      problems.push(`screenshots/${name} is not a PNG or JPEG image.`);
    }
    const { size } = statSync(full);
    if (size > cap.max_bytes) {
      problems.push(`screenshots/${name} is ${size} bytes, over the ${cap.max_bytes}-byte cap.`);
    }
  }
}

function collectProblems(): string[] {
  const problems: string[] = [];
  checkPlayablePage(problems);
  checkScreenshots(problems);
  return problems;
}

// Copy the two payload folders across, then let the vendored builder
// read the copied tree back and describe it. Building from the output
// (rather than from the repo) means the dossier can only ever describe
// what was actually handed in.
function handIn(outDir: string): number {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, GATE);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  return dossier.byteLength;
}

function main(): void {
  const problems = collectProblems();
  if (problems.length > 0) {
    console.error('Aurora Courier is not ready to hand in:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }

  const outDir = outputDirectory();
  try {
    const bytes = handIn(outDir);
    console.log(`Aurora Courier handed in: game/, screenshots/ and dossier.json (${bytes} bytes) are in ${outDir}`);
  } catch (err) {
    if (err instanceof DossierError) {
      // The builder refused the entry on the gate's terms — say so plainly.
      console.error(`Dossier refused: ${err.message}`);
    } else {
      console.error(`Hand-in failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exitCode = 1;
  }
}

main();

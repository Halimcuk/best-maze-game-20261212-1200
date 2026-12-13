// LUMEN HEDGE hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output directory and writes
// dossier.json with buildDossier from the vendored make.fun library, unchanged.
// Output resolution: MAKEFUN_OUTPUT_DIR, else /output when it exists and is writable,
// else a local output/ folder beside this file. The output directory itself is never
// removed (the grader mounts it); only its contents are cleared, one entry at a time.
// Serve the game locally with `node serve.ts`, then open http://localhost:8123/game/
import { accessSync, constants, cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function resolveOutputDir(): string {
  if (process.env.MAKEFUN_OUTPUT_DIR) return process.env.MAKEFUN_OUTPUT_DIR;
  try {
    if (existsSync('/output')) {
      accessSync('/output', constants.W_OK);
      return '/output';
    }
  } catch {
    // /output exists but is not writable here: fall through to the local folder.
  }
  return join(here, 'output');
}

const out = resolveOutputDir();
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log(`LUMEN HEDGE handed in: game/, screenshots/ and dossier.json written to ${out}`);

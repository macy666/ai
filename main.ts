/*
 * Emberfall entrypoint (Node 22.18+ runs this TypeScript file as-is).
 *
 * Hands the game in: copies game/ and screenshots/ from beside this file to
 * the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR locally)
 * and writes dossier.json there with buildDossier from the kit's vendored
 * library (vendor/makefun-game.ts, copied unchanged from the official kit),
 * so the dossier matches the gate's own rebuild byte for byte.
 *
 * Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
 * Then open out/game/index.html in a desktop browser to play.
 * Everything is local: no network, no dependencies, no secrets.
 */
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const root: string = dirname(fileURLToPath(import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

for (const required of ["game/index.html", "game/engine.js", "game/app.js", "game/style.css", "LICENSE", "README.md"]) {
  if (!existsSync(join(root, required))) {
    console.error(`missing required file: ${required}`);
    process.exit(1);
  }
}

mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The scorer's caps for this competition (kit.json): dossier text, screenshot
// count/size, and game/ file count, total bytes and path length.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log("Emberfall hand-in written to " + out + "/");
  console.log(`  dossier.json: ${dossier.length} bytes`);
  console.log("  open " + join(out, "game/index.html") + " in a desktop browser to play");
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

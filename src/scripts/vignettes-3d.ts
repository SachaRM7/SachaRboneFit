/**
 * Rend les vignettes de la bibliothèque 3D : npx tsx src/scripts/vignettes-3d.ts [id…]
 * À relancer après un changement de mouvement ou de mannequin.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";
import { zonesDe } from "../lib/exercises-3d";
import { PROPRES, REPERTOIRE } from "../lib/exercises-3d/repertoire";
import { exerciceMoveKit } from "../lib/movekit";
import { CATALOGUE_PAR_SLUG } from "../lib/referentiels/catalogue";
import { parSlug } from "../lib/street/fit";
import type { Zone } from "../lib/exercises-3d/zones";

const racine = process.cwd();
const sortie = path.join(racine, "public/models/exercises-3d/vignettes");
const PARALLELE = 3;

const page3d = `
import * as THREE from "three";
import { Acteur, cadrer, eclairer, chargerMannequin, FOND, regler, sol, suivreCamera } from "@/components/exercises/three/moteur";
import { creerMouvement } from "@/lib/exercises-3d";
let modele, rendu;
window.preparer = async (fichiers) => {
  modele = await chargerMannequin((nom) => fichiers[nom]);
  rendu = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  rendu.setSize(320, 240);
  regler(rendu);
};
window.vignette = (id, cibles, aides) => {
  const m = creerMouvement(id), scene = new THREE.Scene();
  scene.background = new THREE.Color(FOND);
  eclairer(scene, rendu);
  scene.add(sol());
  const a = new Acteur(modele, m, cibles, aides, m.charge?.defaut ?? 0);
  scene.add(a.groupe);
  const camera = new THREE.PerspectiveCamera(30, 320 / 240, 0.05, 40);
  suivreCamera(scene, camera, cadrer(camera, m).cible);
  a.aller(m.cycle ? 0.3 : 0.85);
  rendu.render(scene, camera);
  a.liberer();
  return rendu.domElement.toDataURL("image/webp", 0.8).split(",")[1];
};`;

async function main() {
  const demandes = process.argv.slice(2);
  const taches = [...Object.keys(REPERTOIRE), ...Object.keys(PROPRES)]
    .filter((id) => !demandes.length || demandes.includes(id))
    .map((id): [string, Zone[], Zone[]] => {
      const mk = exerciceMoveKit(id), cat = CATALOGUE_PAR_SLUG.get(id);
      if (!(id in REPERTOIRE)) return [id, zonesDe(cat?.musclesPrincipaux ?? (parSlug.has(id) ? ["core"] : [])), zonesDe(cat?.musclesSecondaires ?? [])];
      return [id, zonesDe(mk?.muscles ?? []), zonesDe(mk?.secondaires ?? [])];
    });
  const { outputFiles } = await build({
    stdin: { contents: page3d, resolveDir: racine, loader: "ts" }, bundle: true, write: false, alias: { "@": path.join(racine, "src") }, logLevel: "error",
  });
  const mannequin = Object.fromEntries(await Promise.all(["mannequin.bin", "relief.webp", "ombre.webp", "muscles.png"].map(async (nom) =>
    [nom, `data:${nom.endsWith("bin") ? "application/octet-stream" : `image/${nom.split(".")[1]}`};base64,${(await fs.readFile(`public/models/exercises-3d/${nom}`)).toString("base64")}`])));
  await fs.mkdir(sortie, { recursive: true });
  const navigateur = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  let octets = 0;
  await Promise.all(Array.from({ length: PARALLELE }, async (_, k) => {
    const p = await navigateur.newPage();
    await p.setContent("<body></body>");
    await p.addScriptTag({ content: outputFiles[0]!.text });
    await p.evaluate((b) => (window as unknown as { preparer(b: Record<string, string>): Promise<void> }).preparer(b), mannequin);
    for (let i = k; i < taches.length; i += PARALLELE) {
      const b64 = await p.evaluate((t) => (window as unknown as { vignette(...a: typeof t): string }).vignette(...t), taches[i]!);
      const image = Buffer.from(b64, "base64");
      octets += image.length;
      await fs.writeFile(path.join(sortie, `${taches[i]![0]}.webp`), image);
    }
  }));
  await navigateur.close();
  console.log(`${taches.length} vignettes, ${(octets / 1e6).toFixed(1)} Mo.`);
}
void main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

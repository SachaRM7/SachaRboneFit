/**
 * Photographie chaque état du modèle 3D : ce sont les images fixes de l'application.
 * Même moteur, même cadrage que le lecteur, donc la 3D les remplace sans saut.
 *
 *   node src/scripts/mascotte-3d/affiches.mjs      (Playwright et son Chromium)
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

const racine = path.resolve(import.meta.dirname, "../../.."), TAILLES = { compact: 144, normal: 288, hero: 512 };
const ETATS = ["analyse", "technique", "planification", "training", "attention", "repos", "encouragement", "progres", "calibration", "debrief", "intervention", "ready", "beast"];
const { outputFiles } = await build({ stdin: { contents: 'import { creerLecteur } from "@/components/coach/mascotte3d/lecteur"; window.creer = creerLecteur;', resolveDir: racine, loader: "ts" }, bundle: true, write: false, format: "iife", tsconfig: path.join(racine, "tsconfig.json") });
const serveur = createServer((q, r) => { if (q.url === "/") return void r.setHeader("content-type", "text/html").end("<script src=/s.js></script>"); if (q.url === "/s.js") return void r.end(outputFiles[0].text); const f = path.join(racine, "public", q.url); if (existsSync(f)) r.end(readFileSync(f)); else { r.statusCode = 404; r.end(); } });
await new Promise((ok) => serveur.listen(0, ok));
const navigateur = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), page = await navigateur.newPage(); await page.goto(`http://localhost:${serveur.address().port}/`);
for (const etat of ETATS) {
  const png = await page.evaluate(async (e) => { const c = document.createElement("canvas"); c.width = c.height = 1024; const l = await window.creer(c, e); l.aller(0); const u = c.toDataURL("image/png"); l.liberer(); return u.split(",")[1]; }, etat);
  for (const [taille, cote] of Object.entries(TAILLES)) {
    const cible = etat === "encouragement" ? `3d/affiche-encouragement-${taille}.webp` : `w/coach-${etat}-${taille}.webp`;
    await sharp(Buffer.from(png, "base64")).resize(cote, cote).webp({ quality: 84, alphaQuality: 100, effort: 6 }).toFile(path.join(racine, "public/coach-mascot", cible));
  }
}
await navigateur.close(); serveur.close(); console.log(`${ETATS.length} états photographiés`);

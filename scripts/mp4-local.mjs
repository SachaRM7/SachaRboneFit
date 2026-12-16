// Secours hors ligne pour un export annoté déjà encodé. FFmpeg avec libx264.
// Les entrées et sorties sont des chemins locaux. Aucune URL ni écrasement.
import { resolve, extname } from "node:path";
import { statSync, lstatSync } from "node:fs";
import { spawnSync } from "node:child_process";

const paths = process.argv.slice(2);
if (paths.length !== 2 || paths.some((p) => extname(p).toLowerCase() !== ".mp4")) {
  console.error("Usage : node scripts/mp4-local.mjs export.mp4 copie.mp4");
  process.exit(1);
}
const [source, destination] = paths.map((p) => resolve(p));
if (!statSync(source, { throwIfNoEntry: false })?.isFile()) {
  console.error("Export MP4 introuvable.");
  process.exit(1);
}
if (lstatSync(destination, { throwIfNoEntry: false })) {
  console.error("La destination existe déjà. Choisis un nouveau fichier.");
  process.exit(1);
}
const result = spawnSync("ffmpeg", [
  "-hide_banner", "-nostdin", "-loglevel", "error", "-n",
  "-protocol_whitelist", "file", "-f", "mov", "-i", source,
  "-map", "0:v:0", "-map_metadata", "-1", "-map_chapters", "-1", "-an",
  "-vf", "scale=in_range=auto:out_range=tv,format=yuv420p",
  "-c:v", "libx264", "-profile:v", "baseline", "-crf", "18",
  "-movflags", "+faststart", destination,
], { stdio: "inherit" });
if (result.error) console.error("FFmpeg est requis avec l’encodeur libx264.");
process.exitCode = result.status ?? 1;

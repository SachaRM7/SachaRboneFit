import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { ETATS_MASCOTTE, TAILLES_MASCOTTE, urlAffiche3D } from "@/lib/coach/mascotte-assets";
import { lirePaquet } from "./format";
import { declarerVisible, DELAI_BARRE, pageOccupee, suivreScene } from "./scene";
import { resoudreMascotteEcran } from "@/lib/coach/resoudre-mascotte";
import { apparition, AVANT_SOMMEIL, clignement, EMOTION_ETAT, EMOTION_GESTE, oeilCligne, REACTIONS, regardLibre, sEndort } from "./regie";

const PUBLIC = path.join(process.cwd(), "public"), brut = gunzipSync(readFileSync(path.join(PUBLIC, "coach-mascot/3d/coach.bin")));
const paquet = lirePaquet(brut.buffer.slice(brut.byteOffset, brut.byteOffset + brut.byteLength) as ArrayBuffer);
const etats = ETATS_MASCOTTE;

describe("le modèle livré couvre tout ce que l'application peut demander", () => {
  it("une animation par état et par geste", () => {
    for (const nom of [...etats, ...Object.keys(EMOTION_GESTE)]) expect(paquet.clips[nom], nom).toBeDefined();
  });
  it("chaque expression employée existe sur les deux yeux et la bouche", () => {
    for (const nom of ["oeilG", "oeilD", "bouche"]) { const cles = paquet.mailles.find((m) => m.nom === nom)!.cles!; for (const e of [...Object.values(EMOTION_ETAT), ...Object.values(EMOTION_GESTE)]) if (e !== "neutre") expect(cles[e], `${nom} ${e}`).toBeDefined(); }
    expect(paquet.mailles.find((m) => m.nom === "oeilG")!.cles!.clignement).toBeDefined();
  });
  it("les boucles se referment : la dernière image est la première", () => {
    for (const etat of etats) { const c = paquet.clips[etat]!; for (const [os, r] of c.rotations) { const n = r.length / 4; if (n === 1) continue; let p = 0; for (let k = 0; k < 4; k++) p += (r[k * n]! / 32767) * (r[k * n + n - 1]! / 32767); expect(Math.abs(p), `${etat} · ${paquet.os[os]!.n}`).toBeGreaterThan(0.9995); } }
  });
  it("aucun membre ne fait un tour entre deux images", () => {
    for (const [nom, c] of Object.entries(paquet.clips)) for (const [os, r] of c.rotations) { const n = r.length / 4; for (let i = 1; i < n; i++) { let p = 0; for (let k = 0; k < 4; k++) p += (r[k * n + i]! / 32767) * (r[k * n + i - 1]! / 32767); expect(p, `${nom} · ${paquet.os[os]!.n} · ${i}`).toBeGreaterThan(0.75); } }
  });
  it("chaque état a son image fixe, tirée du même modèle", () => {
    for (const e of etats) for (const t of TAILLES_MASCOTTE) expect(existsSync(path.join(PUBLIC, urlAffiche3D(e, t))), `${e}/${t}`).toBe(true);
  });
});

describe("il réagit à ce que fait l'athlète", () => {
  it("chaque réaction emploie un geste et une expression qui existent", () => {
    const cles = paquet.mailles.find((m) => m.nom === "bouche")!.cles!;
    for (const [e, r] of Object.entries(REACTIONS)) { expect(r.geste ?? r.emotion, e).toBeDefined(); if (r.geste) expect(paquet.clips[r.geste], e).toBeDefined(); if (r.emotion) expect(cles[r.emotion], e).toBeDefined(); }
  });
  it("une série validée reste un signe discret : quinze séries ne font pas quinze sauts", () => { expect(REACTIONS.serie_validee.geste).toBe("hochement"); });
  it("il ne s'endort jamais pendant une séance", () => {
    for (const e of ["training", "repos", "calibration", "attention", "intervention", "encouragement", "beast"] as const) expect(sEndort(e, 9999), e).toBe(false);
    expect(sEndort("ready", AVANT_SOMMEIL)).toBe(true); expect(sEndort("ready", AVANT_SOMMEIL - 1)).toBe(false);
  });
});

describe("la régie reste calme", () => {
  it("cligne vite, entre deux et cinq secondes environ, et rouvre toujours", () => {
    const pas = 1 / 120; let ferme = 0, debuts = 0, avant = 0, instants: number[] = [];
    for (let t = 0; t < 120; t += pas) { const v = clignement(t); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (v > 0) ferme += pas; if (v > 0 && avant === 0) { debuts++; instants = [...instants, t]; } avant = v; }
    expect(ferme / 120).toBeLessThan(0.12); expect(debuts).toBeGreaterThan(20); expect(debuts).toBeLessThan(50); expect(Math.max(...instants.slice(1).map((x, i) => x - instants[i]!))).toBeLessThan(6);
  });
  it("ne fait pas cligner des yeux déjà fermés, ni l'œil du clin d'œil", () => {
    expect(oeilCligne("joyeux", "gauche")).toBe(false); expect(oeilCligne("clin", "gauche")).toBe(false); expect(oeilCligne("clin", "droit")).toBe(true); expect(oeilCligne("neutre", "gauche")).toBe(true);
  });
  it("le regard libre reste dans l'écran et ne saute jamais", () => {
    let avant = regardLibre(0); for (let t = 0; t < 60; t += 1 / 60) { const r = regardLibre(t); expect(Math.abs(r[0])).toBeLessThanOrEqual(0.0101); expect(Math.abs(r[1])).toBeLessThanOrEqual(0.0051); expect(Math.hypot(r[0] - avant[0], r[1] - avant[1])).toBeLessThan(0.004); avant = r; }
  });
  it("un accessoire part de rien et finit à sa taille", () => { expect(apparition(0)).toBe(0); expect(apparition(1)).toBe(1); expect(Math.max(...Array.from({ length: 50 }, (_, i) => apparition(i / 49)))).toBeLessThan(1.15); });
});

describe("un seul Coach à l'écran", () => {
  it("passe dans la barre quand la page ne le montre plus, sans sauter entre deux pages", () => {
    vi.useFakeTimers(); const a = {}, b = {}; const quitter = suivreScene(() => {});
    declarerVisible(a, true); expect(pageOccupee()).toBe(true);
    declarerVisible(a, false); vi.advanceTimersByTime(DELAI_BARRE - 50); declarerVisible(b, true); vi.advanceTimersByTime(2000); expect(pageOccupee()).toBe(true);
    declarerVisible(b, false); vi.advanceTimersByTime(DELAI_BARRE + 10); expect(pageOccupee()).toBe(false);
    declarerVisible(a, true); expect(pageOccupee()).toBe(true); declarerVisible(a, false); quitter(); vi.useRealTimers();
  });
  it("accompagne ce que l'écran donne à faire", () => {
    expect(resoudreMascotteEcran("/exercises/12")).toBe("technique"); expect(resoudreMascotteEcran("/historique")).toBe("analyse"); expect(resoudreMascotteEcran("/sessions/new")).toBe("planification"); expect(resoudreMascotteEcran("/sessions/abc")).toBe("debrief"); expect(resoudreMascotteEcran("/profil")).toBe("ready");
  });
});

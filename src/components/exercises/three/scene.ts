import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { creerMouvement } from "@/lib/exercises-3d";
import { anglesPose, ARTICULATIONS, nomArticulation, premierTrajet, type Articulation } from "@/lib/exercises-3d/correction";
import { calculer, ERREURS, type Erreur } from "@/lib/exercises-3d/mouvement";
import type { V } from "@/lib/exercises-3d/maths";
import type { Zone } from "@/lib/exercises-3d/zones";
import type { Tempo } from "@/lib/engine/execution";
import { Acteur, cadrer, eclairer, lireMannequin, sol, type Mannequin, type Rendu } from "./moteur";

export type Vue = "defaut" | "face" | "profil" | "dos";
export interface Lecteur {
  jouer(v: boolean): void;
  vitesse(v: number): void;
  aller(phase: number): void;
  vue(v: Vue): void;
  rendu(v: Rendu): void;
  charge(kg: number): void;
  erreur(e: Erreur | null): void;
  liberer(): void;
}
let modele: Promise<Mannequin> | null = null;
function chargerModele() {
  modele ??= fetch("/models/exercises-3d/mannequin.bin")
    .then((r) => {
      if (!r.ok) throw new Error("Mannequin indisponible");
      return r.arrayBuffer();
    })
    .then(lireMannequin)
    .catch((e) => {
      // Un échec réseau ne doit pas condamner les essais suivants.
      modele = null;
      throw e;
    });
  return modele;
}

/** Une répétition complète, en secondes, selon le tempo de la fiche. */
function rythme(tempo: Tempo | null, premier: "excentrique" | "concentrique") {
  const t = tempo ?? { excentrique: 2, pauseEtire: 0.4, concentrique: 1.4, pauseContracte: 0.4 };
  const exc = Math.max(0.6, t.excentrique), con = Math.max(0.6, t.concentrique);
  const phases = premier === "excentrique"
    ? [exc, t.pauseEtire + 0.12, con, t.pauseContracte + 0.25]
    : [con, t.pauseContracte + 0.12, exc, t.pauseEtire + 0.25];
  const total = phases.reduce((a, b) => a + b, 0);
  const doux = (x: number) => x * x * (3 - 2 * x);
  return {
    total,
    avancement(phase: number) {
      let s = phase * total;
      if (s < phases[0]!) return doux(s / phases[0]!);
      s -= phases[0]!;
      if (s < phases[1]!) return 1;
      s -= phases[1]!;
      return s < phases[2]! ? doux(1 - s / phases[2]!) : 0;
    },
  };
}

export async function creerLecteur(
  hote: HTMLDivElement,
  o: { id: string; cibles: Zone[]; aides: Zone[]; kg: number; tempo: Tempo | null; surPhase: (p: number) => void; signal: AbortSignal },
): Promise<Lecteur> {
  const mouvement = creerMouvement(o.id);
  if (!mouvement) throw new Error("Mouvement inconnu");
  const donnees = await chargerModele();
  o.signal.throwIfAborted();
  const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  rendu.toneMapping = THREE.ACESFilmicToneMapping;
  rendu.toneMappingExposure = 1.15;
  rendu.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  eclairer(scene, true);
  scene.add(sol());
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  const controles = new OrbitControls(camera, rendu.domElement);
  controles.enablePan = false;
  controles.enableDamping = true;
  controles.maxPolarAngle = Math.PI * 0.52;
  // La page doit continuer à défiler sous un doigt vertical.
  rendu.domElement.style.touchAction = "pan-y";
  const acteur = new Acteur(donnees, mouvement, o.cibles, o.aides, o.kg);
  scene.add(acteur.groupe);
  const temps = mouvement.cycle ? null : rythme(o.tempo, premierTrajet(mouvement));
  const duree = temps?.total ?? mouvement.duree ?? 2;

  // Les deux articulations qui travaillent le plus portent leur angle, comme sur un schéma.
  const debut = anglesPose(calculer(mouvement, 0).pose.pts), fin = anglesPose(calculer(mouvement, mouvement.cycle ? 0.5 : 1).pose.pts);
  const suivies = [...ARTICULATIONS]
    .map((j) => ({ j, a: Math.abs(fin[j][0]! - debut[j][0]!) }))
    .sort((a, b) => b.a - a.a).slice(0, 2).map((x) => x.j);
  const calque = document.createElement("div");
  calque.className = "lecteur3d-angles";
  calque.hidden = true;
  const etiquettes = suivies.map((j: Articulation) => {
    const e = document.createElement("span");
    calque.append(e);
    return { j, e };
  });
  hote.append(rendu.domElement, calque);
  rendu.domElement.setAttribute("aria-hidden", "true");

  let image = 0, libere = false, sale = true, joue = false, vitesse = 1, phase = 0, avant = performance.now(), notifie = 0;
  let erreur: Erreur | null = null;
  let vueActuelle: Vue = "defaut";
  controles.addEventListener("change", () => (sale = true));
  const azimuts: Record<Exclude<Vue, "defaut">, number> = { face: 0, profil: 90, dos: 180 };
  function placer(v: Vue) {
    vueActuelle = v;
    const { cible, distance } = v === "defaut" ? cadrer(camera, mouvement!) : cadrer(camera, mouvement!, azimuts[v], 8);
    controles.target.copy(cible);
    controles.minDistance = distance * 0.45;
    controles.maxDistance = distance * 1.6;
    controles.update();
    sale = true;
  }
  const point = new THREE.Vector3();
  function annoter() {
    if (calque.hidden) return;
    const pts = acteur.image.pose.pts;
    const a = anglesPose(pts);
    const l = hote.clientWidth, h = hote.clientHeight;
    let precedent = -Infinity;
    etiquettes.forEach(({ j, e }) => {
      const p = pts[(j === "coude" ? "coude" : j === "epaule" ? "epaule" : j === "genou" ? "genou" : "hanche") + "G"] as V;
      point.set(...p).project(camera);
      const x = (point.x * 0.5 + 0.5) * l;
      let y = Math.min(h - 40, Math.max(64, (0.5 - point.y * 0.5) * h - 34));
      if (Math.abs(y - precedent) < 34) y = precedent + 36;
      precedent = y;
      const droite = x < l / 2;
      e.textContent = `${nomArticulation(j)} ${Math.round(a[j][0]!)}°`;
      e.style.transform = `translate(${Math.min(l - 108, Math.max(8, x + (droite ? 34 : -138)))}px, ${y}px)`;
    });
  }
  function redimensionner() {
    const l = Math.max(hote.clientWidth, 1), h = Math.max(hote.clientHeight, 1);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    rendu.setSize(l, h);
    placer(vueActuelle);
  }
  const observateur = new ResizeObserver(redimensionner);
  observateur.observe(hote);
  redimensionner();
  // Hors de l'écran, on ne calcule rien.
  let visible = true;
  const presence = new IntersectionObserver(([e]) => (visible = e?.isIntersecting ?? true));
  presence.observe(hote);
  function boucle(t: number) {
    if (libere) return;
    image = requestAnimationFrame(boucle);
    const dt = Math.min((t - avant) / 1000, 0.05);
    avant = t;
    if (document.hidden || !visible) return;
    controles.update();
    if (!joue && !sale) return;
    if (joue) phase = (phase + (dt * vitesse) / duree) % 1;
    acteur.aller(temps ? temps.avancement(phase) : phase, erreur);
    rendu.render(scene, camera);
    annoter();
    sale = false;
    if (joue && t - notifie > 80) {
      notifie = t;
      o.surPhase(phase);
    }
  }
  image = requestAnimationFrame(boucle);
  return {
    jouer: (v) => { joue = v; },
    vitesse: (v) => { vitesse = v; },
    aller: (p) => { phase = p; sale = true; },
    vue: placer,
    rendu: (r) => { acteur.rendu(r); calque.hidden = r !== "squelette"; sale = true; },
    charge: (kg) => { acteur.charger(kg); sale = true; },
    erreur: (e) => { erreur = e && e in ERREURS ? e : null; sale = true; },
    liberer() {
      if (libere) return;
      libere = true;
      cancelAnimationFrame(image);
      observateur.disconnect();
      presence.disconnect();
      controles.dispose();
      acteur.liberer();
      rendu.dispose();
      rendu.forceContextLoss();
      rendu.domElement.remove();
      calque.remove();
    },
  };
}

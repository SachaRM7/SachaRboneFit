import * as THREE from "three";
import { cle, Coach, preparer, studio, type Modele } from "./coach";
import { lirePaquet } from "./format";
import { REACTIONS, sEndort, type Etat3D, type Evenement, type Geste } from "./regie";
import { abonner, rattraper } from "./vie";

/**
 * LE LECTEUR — un seul moteur 3D pour toute la page.
 *
 * Chaque mascotte a sa toile 2D ; le moteur dessine l'une puis l'autre et recopie.
 * Un téléphone n'accorde qu'une poignée de contextes 3D : on n'en prend qu'un.
 */
const DOSSIER = "/coach-mascot/3d", CADENCE = 1 / 30;
/** Le cadrage des planches : les affiches et la 3D se superposent exactement. */
export const CADRAGE = { x: -0.042, y: 0.624, largeur: 1.38, distance: 4.4, hauteur: 0.307 } as const;

interface Moteur { rendu: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; modele: Modele; lumiere: THREE.Texture; cote: number }
export interface Lecteur { readonly etat: Etat3D; changer(etat: Etat3D): void; jouer(geste: Geste): void; regarder(x: number, y: number): void; regarderLibrement(): void; visible(oui: boolean): void; aller(t: number): void; liberer(): void }
interface Acteur { coach: Coach; scene: THREE.Scene; toile: HTMLCanvasElement; contexte: CanvasRenderingContext2D; visible: boolean }

async function decompresser(r: Response) {
  if (!r.ok || !r.body) throw new Error("mascotte 3D : modèle absent");
  if (typeof DecompressionStream === "undefined") throw new Error("mascotte 3D : navigateur trop ancien");
  return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
const image = (nom: string) => new THREE.TextureLoader().loadAsync(`${DOSSIER}/${nom}`).then((t) => { t.flipY = false; t.anisotropy = 4; return t; });

async function ouvrir(): Promise<Moteur> {
  const [brut, relief, ombre] = await Promise.all([fetch(`${DOSSIER}/coach.bin`).then(decompresser), image("relief.webp"), image("ombre.webp")]);
  const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); rendu.toneMapping = THREE.NoToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap; rendu.setPixelRatio(1); rendu.setClearColor(0, 0);
  const c = CADRAGE, camera = new THREE.PerspectiveCamera((2 * Math.atan(c.largeur / 2 / c.distance) * 180) / Math.PI, 1, 0.5, 12);
  const z = Math.sqrt(c.distance ** 2 - c.hauteur ** 2); camera.position.set(c.x, c.y + c.hauteur, z); camera.lookAt(c.x, c.y, 0);
  return { rendu, camera, modele: preparer(lirePaquet(brut), { relief, ombre }), lumiere: studio(rendu), cote: 0 };
}
let moteur: Promise<Moteur> | null = null;
const acteurs = new Set<Acteur>(); let boucle = 0, dernier = 0;
export const moteurPret = () => pret;
let pret = false;

/**
 * UN SEUL PERSONNAGE. D'un écran à l'autre, la nouvelle toile reprend la pose où
 * l'ancienne l'a laissée, geste compris, puis glisse vers son propre état.
 */
let souvenir: { etat: Etat3D; geste: { nom: Geste; t: number } | null; a: number } | null = null; const MEMOIRE = 6000;
const retenir = (c: Coach) => { souvenir = { etat: c.etat, geste: c.gesteEnCours, a: performance.now() }; };
let presence = 0; const vivant = () => { presence = performance.now(); };
if (typeof window !== "undefined") { vivant(); for (const e of ["pointerdown", "keydown", "scroll", "pointermove"]) window.addEventListener(e, vivant, { passive: true, capture: true }); }

function dessiner(m: Moteur, a: Acteur) {
  const cote = a.toile.width; if (!cote) return; if (m.cote !== cote) { m.rendu.setSize(cote, cote, false); m.cote = cote; }
  m.rendu.render(a.scene, m.camera); a.contexte.clearRect(0, 0, cote, cote); a.contexte.drawImage(m.rendu.domElement, 0, 0);
}
function tourner(m: Moteur) {
  if (boucle || ![...acteurs].some((a) => a.visible)) return; dernier = 0;
  const image = (t: number) => {
    if (![...acteurs].some((a) => a.visible)) { boucle = 0; return; } boucle = requestAnimationFrame(image);
    const dt = dernier ? (t - dernier) / 1000 : CADENCE; if (dt < CADENCE * 0.9) return; dernier = t;
    for (const a of acteurs) if (a.visible) { a.coach.dormir(sEndort(a.coach.etat, (t - presence) / 1000)); a.coach.avancer(Math.min(0.1, Math.max(0, dt))); dessiner(m, a); }
  };
  boucle = requestAnimationFrame(image);
}

/** Prend une toile et la fait vivre. Rejette si l'appareil ne peut pas : l'image fixe reste alors en place. */
export async function creerLecteur(toile: HTMLCanvasElement, etat: Etat3D): Promise<Lecteur> {
  moteur ??= ouvrir().catch((e) => { moteur = null; throw e; }); const m = await moteur; pret = true; const contexte = toile.getContext("2d"); if (!contexte) throw new Error("mascotte 3D : toile refusée");
  const scene = new THREE.Scene(); scene.environment = m.lumiere; const s = souvenir && performance.now() - souvenir.a < MEMOIRE ? souvenir : null, coach = new Coach(m.modele, s?.etat ?? etat); if (s?.geste) coach.jouer(s.geste.nom, s.geste.t); coach.avancer(0); coach.changer(etat); if (s) souvenir = null; const lampe = cle(toile.width > 200 ? 1024 : 512); scene.add(coach.racine, lampe.groupe); const a: Acteur = { coach, scene, toile, contexte, visible: false }; acteurs.add(a); dessiner(m, a);
  const quitter = abonner((e: Evenement) => { if (a.visible) coach.reagir(REACTIONS[e]); return a.visible; });
  return {
    get etat() { return coach.etat; }, changer: (e) => coach.changer(e), jouer: (g) => coach.jouer(g), regarder: (x, y) => coach.regarder(x, y), regarderLibrement: () => coach.regarder(null),
    visible(oui) { a.visible = oui; if (!oui) return; const e = rattraper(); if (e) coach.reagir(REACTIONS[e]); tourner(m); }, aller(t) { coach.avancer(t); dessiner(m, a); },
    liberer() { quitter(); if (a.visible) retenir(coach); acteurs.delete(a); coach.liberer(); lampe.liberer(); if (!acteurs.size) { cancelAnimationFrame(boucle); boucle = 0; } },
  };
}

import * as THREE from "three";
import type { Clip, MailleLue, Paquet } from "./format";
import { adoucir, apparition, clignement, EMOTION_ETAT, EMOTION_GESTE, FONDU, oeilCligne, presse, regardLibre, type Reaction, type Emotion, type Etat3D, type Geste } from "./regie";

export interface Textures { relief: THREE.Texture; ombre: THREE.Texture }
/** Géométries et matières, partagées par toutes les mascottes de la page. */
export interface Modele { paquet: Paquet; geometries: THREE.BufferGeometry[]; matieres: Record<string, THREE.Material> }

/** Couleur, métal, rugosité, force du liseré sombre — les mêmes que dans Baku (3-squelette.js, 7-accessoires.js). */
const MATIERES: Record<string, [string, number, number, number]> = {
  corps: ["#444549", 0, 0.4, 0.86], sombre: ["#2b2c30", 0.3, 0.36, 0.6], casque: ["#7d7e85", 0.35, 0.38, 0.6], cadre: ["#b4b5bd", 0.6, 0.3, 0.6], noir: ["#050506", 0, 0.08, 0.6], blanc: ["#f0f1f4", 0, 0.42, 0.6], ecran: ["#030304", 0, 0.14, 0],
  a_papier: ["#e6e7ea", 0, 0.55, 0], a_encre: ["#2a2b2e", 0, 0.5, 0], a_gris: ["#a9abb1", 0, 0.5, 0], a_clair: ["#cfd1d6", 0, 0.5, 0], a_fonte: ["#232427", 0.2, 0.42, 0.5], a_acier: ["#b9babf", 0.8, 0.28, 0.3],
};

/** L'ombre cuite teinte la couleur, et chaque volume s'assombrit sur son bord : c'est le trait des planches. */
function matiere(nom: string, t: Textures): THREE.Material {
  if (nom === "lumiere") return new THREE.MeshBasicMaterial({ color: "#ffec00", vertexColors: true, transparent: true, depthWrite: false });
  if (nom === "a_jaune") return new THREE.MeshBasicMaterial({ color: "#ffe000" });
  const [couleur, metalness, roughness, lisere] = MATIERES[nom]!; const cuite = !nom.startsWith("a_") && nom !== "ecran" && nom !== "blanc";
  const m = new THREE.MeshStandardMaterial({ color: couleur, metalness, roughness, ...(cuite ? { map: t.ombre, normalMap: t.relief, normalScale: new THREE.Vector2(1, -1) } : {}) });   // sans tangentes, l'axe vertical du relief s'inverse avec celui des UV
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace("#include <map_fragment>", cuite ? "diffuseColor.rgb *= pow(texture2D(map, vMapUv).g, 2.0);" : "")
      .replace("#include <opaque_fragment>", `outgoingLight = mix(outgoingLight, vec3(0.002), ${lisere.toFixed(2)} * smoothstep(0.50, 0.86, 1.0 - abs(dot(normal, normalize(vViewPosition)))));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `coach-${cuite}-${lisere}`;
  return m;
}
function geometrie(m: MailleLue): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = m.positions.length / 3;
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3)); g.setIndex(new THREE.BufferAttribute(m.index, 1));
  if (m.normales) g.setAttribute("normal", new THREE.BufferAttribute(m.normales, 3, true));
  if (m.uv) g.setAttribute("uv", new THREE.BufferAttribute(m.uv, 2, true));
  if (m.alpha) { const c = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) c[i * 4 + 3] = m.alpha[i]!; g.setAttribute("color", new THREE.BufferAttribute(c, 4, true)); }
  if (m.cles) { g.morphTargetsRelative = true; g.morphAttributes.position = Object.entries(m.cles).map(([nom, d]) => { const a = new THREE.BufferAttribute(d, 3); a.name = nom; return a; }); }
  if (m.nom.startsWith("corps_")) {
    const os = new Uint8Array(n * 4), po = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { os[i * 4] = m.os[i * 2]!; os[i * 4 + 1] = m.os[i * 2 + 1]!; po[i * 4] = m.poids[i]!; po[i * 4 + 1] = 255 - m.poids[i]!; }
    g.setAttribute("skinIndex", new THREE.BufferAttribute(os, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(po, 4, true));
  }
  return g;
}
export function preparer(paquet: Paquet, t: Textures): Modele {
  const matieres: Modele["matieres"] = {}; for (const m of paquet.mailles) matieres[m.matiere] ??= matiere(m.matiere, t);
  return { paquet, geometries: paquet.mailles.map(geometrie), matieres };
}

/** La lumière principale est partagée : une part directe, qui porte ombre entre les pièces, le reste en reflet doux. */
const PART_DIRECTE = 0.7;
export function cle(finesse = 1024) {
  const l = new THREE.DirectionalLight("#ffffff", 2.94 * PART_DIRECTE); l.position.set(-1.9, 3.1, 2.7); l.target.position.set(0, 0.6, 0); l.castShadow = true; l.shadow.mapSize.set(finesse, finesse);
  const c = l.shadow.camera; c.left = c.bottom = -0.95; c.right = c.top = 0.95; c.near = 2; c.far = 6; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.006; l.shadow.radius = 3; const g = new THREE.Group(); g.add(l, l.target); return { groupe: g, liberer: () => l.dispose() };
}
/** Le studio des planches, en lumière d'environnement : mêmes panneaux et mêmes puissances que 4-studio.js. */
export function studio(rendu: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), g = new THREE.PlaneGeometry(1, 1), jetables: THREE.Material[] = []; s.background = new THREE.Color(0.050, 0.051, 0.055);
  const panneau = (x: number, y: number, z: number, l: number, h: number, force: number, teinte = 0xffffff) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(teinte).multiplyScalar(force), side: THREE.DoubleSide }); jetables.push(m); const p = new THREE.Mesh(g, m); p.position.set(x, y - 0.7, z); p.scale.set(l, h, 1); p.lookAt(0, 0, 0); s.add(p); };
  panneau(-1.9, 3.1, 2.7, 1.7, 1.2, 29.6 * (1 - PART_DIRECTE)); panneau(2.5, 1.9, 2.4, 1.2, 1.8, 5.9); panneau(2.6, 1.9, -1.9, 0.8, 2.4, 15.7, 0xf2f6ff); panneau(-2.6, 1.5, -1.8, 0.8, 2.4, 11.6); panneau(0, 4, -0.4, 2.2, 1.6, 3.6);
  const p = new THREE.PMREMGenerator(rendu), carte = p.fromScene(s, 0.02).texture; p.dispose(); g.dispose(); for (const m of jetables) m.dispose(); return carte;
}

/** « beast » : chaque pièce gonfle autour de sa rotule. L'échelle est celle de la pièce, pas de ce qu'elle porte. */
const GONFLE: Record<string, number> = { poitrine: 1.20, ventre: 1.06, cuisse: 1.20, tibia: 1.12, genou: 1.18, pied: 1.05, bras: 1.52, avantbras: 1.34, main: 1.14 };
const volume = (os: string) => GONFLE[os.replace(/[GD]$/, "")] ?? (/^(index|majeur|auriculaire|pouce)/.test(os) ? GONFLE.main! : 1);
const AXE_X = new THREE.Vector3(1, 0, 0);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3();
interface Accessoire { etat: string; pivot: THREE.Group; eclats: boolean }

export class Coach {
  readonly racine = new THREE.Group();
  private os: THREE.Bone[]; private repos: THREE.Quaternion[]; private squelette: THREE.Skeleton; private iBassin: number;
  private yeux: Record<"gauche" | "droit", THREE.Mesh>; private bouche: THREE.Mesh; private visage = new THREE.Group(); private accessoires: Accessoire[] = [];
  private etatCourant: Etat3D; private geste: { nom: Geste; t: number } | null = null; private t = 0; private horloge = 0; private fondu = 1; private depuisEtat = 9;
  private avant: { q: THREE.Quaternion[]; b: THREE.Vector3 }; private poids = new Map<Emotion, number>(); private cible: [number, number] | null = null; private oeil: [number, number] = [0, 0];
  private volumes: number[]; private force = 0; private humeur: { emotion: Emotion; reste: number } | null = null; private sommeil = 0; private dort = false; private iTete: number;

  constructor(private modele: Modele, etat: Etat3D) {
    this.etatCourant = etat; const { paquet, geometries, matieres } = modele;
    this.os = paquet.os.map((o) => { const b = new THREE.Bone(); b.name = o.n; b.position.fromArray(o.t); b.quaternion.fromArray(o.q); return b; });
    paquet.os.forEach((o, i) => (o.p < 0 ? this.racine : this.os[o.p]!).add(this.os[i]!)); this.racine.updateMatrixWorld(true);
    this.repos = this.os.map((b) => b.quaternion.clone()); this.iBassin = paquet.os.findIndex((o) => o.n === "bassin"); this.iTete = paquet.os.findIndex((o) => o.n === "tete"); this.volumes = paquet.os.map((o) => volume(o.n)); this.force = etat === "beast" ? 1 : 0; this.squelette = new THREE.Skeleton(this.os);
    this.avant = { q: this.os.map((b) => b.quaternion.clone()), b: this.os[this.iBassin]!.position.clone() };
    // Ce qui est rigide se pose sur son os, dans le repère du modèle au repos.
    const poser = (os: THREE.Bone, o: THREE.Object3D) => { const n = new THREE.Group(); n.matrixAutoUpdate = false; n.matrix.copy(os.matrixWorld).invert(); os.add(n); n.add(o); };
    poser(this.os[this.iTete]!, this.visage); const formes: Record<string, THREE.Mesh> = {}; const pivots = new Map<string, Accessoire>();
    paquet.mailles.forEach((m, i) => {
      const g = geometries[i]!, mat = matieres[m.matiere]!;
      if (m.nom.startsWith("corps_")) { const s = new THREE.SkinnedMesh(g, mat); s.frustumCulled = false; s.castShadow = s.receiveShadow = m.matiere !== "ecran"; this.racine.add(s); s.bind(this.squelette, new THREE.Matrix4()); return; }
      const maille = new THREE.Mesh(g, mat); maille.frustumCulled = false; maille.castShadow = maille.receiveShadow = m.matiere.startsWith("a_") && m.matiere !== "a_jaune";
      if (!m.nom.startsWith("acc_")) { formes[m.nom] = maille; maille.renderOrder = 1; this.visage.add(maille); return; }
      let a = pivots.get(m.nom);
      if (!a) { const [, e, os] = m.nom.split("_"); g.computeBoundingBox(); const pivot = new THREE.Group(); g.boundingBox!.getCenter(pivot.position); a = { etat: e!, pivot, eclats: os === "racine" && !["repos", "technique"].includes(e!) }; pivots.set(m.nom, a); this.accessoires.push(a); poser(this.os[m.os[0]!]!, pivot); }
      maille.position.copy(a.pivot.position).negate(); a.pivot.add(maille);
    });
    this.yeux = { gauche: formes.oeilG!, droit: formes.oeilD! }; this.bouche = formes.bouche!; this.poids.set(EMOTION_ETAT[etat], 1); this.avancer(0);
  }
  get etat() { return this.etatCourant; }
  private figer() { this.os.forEach((b, i) => this.avant.q[i]!.copy(b.quaternion)); this.avant.b.copy(this.os[this.iBassin]!.position); this.fondu = 0; }
  /** Le geste en cours, pour qu'une autre toile puisse le reprendre au vol. */
  get gesteEnCours() { return this.geste && { ...this.geste }; }
  /** Il change d'état. Un geste entamé se termine d'abord, sauf si l'état réclame l'attention. */
  changer(etat: Etat3D) { if (etat === this.etatCourant) return; const coupe = !this.geste || presse(etat); if (coupe) { this.figer(); this.geste = null; } this.etatCourant = etat; this.t = 0; this.depuisEtat = coupe ? 0 : -9; }
  jouer(nom: Geste, t = 0) { if (this.geste) return; this.figer(); if (t) this.fondu = 1; this.geste = { nom, t }; }
  reagir(r: Reaction) { if (r.geste) this.jouer(r.geste); if (r.emotion) this.humeur = { emotion: r.emotion, reste: r.duree ?? 2 }; }
  /** Il s'assoupit quand il n'y a plus personne, et sursaute quand on revient. */
  dormir(oui: boolean) { if (oui === this.dort) return; this.dort = oui; if (!oui) this.jouer("surprise"); }
  /** Vers où tourner les yeux : −1 à 1 sur chaque axe, ou `null` pour le laisser libre. */
  regarder(x: number, y: number): void; regarder(x: null): void;
  regarder(x: number | null, y = 0) { this.cible = x === null ? null : [Math.max(-1, Math.min(1, x)) * 0.016, Math.max(-1, Math.min(1, y)) * 0.010]; }

  private lire(c: Clip, t: number) {
    const f = Math.min(c.images - 1.0001, (t / c.duree) * (c.images - 1)), k = Math.floor(f), u = f - k, w = adoucir(this.fondu);
    this.os.forEach((b, i) => {
      const r = c.rotations.get(i); if (!r) { b.quaternion.copy(this.repos[i]!); return; }
      const n = r.length / 4; if (n === 1) qa.set(r[0]!, r[1]!, r[2]!, r[3]!); else { qa.set(r[k]!, r[n + k]!, r[2 * n + k]!, r[3 * n + k]!); qb.set(r[k + 1]!, r[n + k + 1]!, r[2 * n + k + 1]!, r[3 * n + k + 1]!); qb.normalize(); qa.normalize().slerp(qb, u); } qa.normalize();
      b.quaternion.copy(w < 1 ? qb.copy(this.avant.q[i]!).slerp(qa, w) : qa);
    });
    if (c.bassin) { va.fromArray(c.bassin, k * 3); const p = this.os[this.iBassin]!.position; p.fromArray(c.bassin, (k + 1) * 3).lerp(va, 1 - u); if (w < 1) p.lerp(this.avant.b, 1 - w); }
  }
  avancer(dt: number) {
    this.sommeil += ((this.dort ? 1 : 0) - this.sommeil) * (1 - Math.exp(-dt * (this.dort ? 1.6 : 9))); if (this.humeur && (this.humeur.reste -= dt) <= 0) this.humeur = null;
    this.horloge += dt; this.depuisEtat += dt; this.fondu = Math.min(1, this.fondu + dt / FONDU); const clips = this.modele.paquet.clips;
    if (this.geste) { this.geste.t += dt; if (this.geste.t >= clips[this.geste.nom]!.duree) { this.figer(); this.geste = null; this.t = 0; if (this.depuisEtat < 0) this.depuisEtat = 0; } }
    if (!this.geste) this.t = (this.t + dt * (1 - 0.45 * this.sommeil)) % clips[this.etatCourant]!.duree;
    this.lire(this.geste ? clips[this.geste.nom]! : clips[this.etatCourant]!, this.geste ? this.geste.t : this.t);
    if (this.sommeil > 0.001) this.os[this.iTete]!.quaternion.multiply(qa.setFromAxisAngle(AXE_X, 0.16 * this.sommeil));
    const veut = this.etatCourant === "beast" && !this.geste ? 1 : 0; if (this.force !== veut) this.force = Math.abs(veut - this.force) < 0.002 ? veut : this.force + (veut - this.force) * (1 - Math.exp(-dt * 5));
    this.racine.scale.setScalar(1 - 0.075 * this.force);   // plus gros, il recule d'un pas pour tenir dans le cadre
    this.os.forEach((o, i) => { const v = 1 + (this.volumes[i]! - 1) * this.force, p = this.modele.paquet.os[i]!.p; o.scale.setScalar(v / (p < 0 ? 1 : 1 + (this.volumes[p]! - 1) * this.force)); });
    // Visage : les formes glissent vers l'expression voulue.
    const voulue = this.humeur?.emotion ?? (this.geste ? EMOTION_GESTE[this.geste.nom] : this.dort ? "endormi" : EMOTION_ETAT[this.etatCourant]), pas = 1 - Math.exp(-dt * 16); if (!this.poids.has(voulue)) this.poids.set(voulue, 0);
    for (const [e, w] of this.poids) { const v = w + ((e === voulue ? 1 : 0) - w) * pas; if (e !== voulue && v < 0.004) this.poids.delete(e); else this.poids.set(e, v); }
    const cl = clignement(this.horloge), regard = this.cible ?? regardLibre(this.horloge); for (const a of [0, 1] as const) this.oeil[a] += (regard[a] - this.oeil[a]) * (1 - Math.exp(-dt * 14));
    const total = [...this.poids.values()].reduce((s, x) => s + x, 0) || 1;
    for (const [m, cote] of [[this.yeux.gauche, "gauche"], [this.yeux.droit, "droit"], [this.bouche, null]] as const) {
      const f = cote && oeilCligne(voulue, cote) ? cl : 0;
      for (const [nom, i] of Object.entries(m.morphTargetDictionary!)) m.morphTargetInfluences![i] = nom === "clignement" ? f : ((this.poids.get(nom as Emotion) ?? 0) / total) * (1 - f);
      const k = cote ? 1 : 0.6; m.position.set(this.oeil[0] * k, this.oeil[1] * k, 0);
    }
    for (const a of this.accessoires) { const e = a.etat === this.etatCourant && !this.geste && !(a.eclats && this.dort) ? apparition((this.depuisEtat - 0.1) / 0.4) : 0; a.pivot.visible = e > 0.001; const v = e * (a.eclats ? 1 + 0.035 * Math.sin(this.horloge * 5) : 1); a.pivot.scale.setScalar(Math.max(0.001, v)); }
  }
  liberer() { this.squelette.dispose(); this.racine.removeFromParent(); }
}

import * as THREE from "three";
import { INDICE, OS, REPOS } from "@/lib/exercises-3d/squelette";
import { ZONES, type Zone } from "@/lib/exercises-3d/zones";
import type { Matiere, Piece, Placement } from "@/lib/exercises-3d/accessoires";
import type { Image3D, Mouvement } from "@/lib/exercises-3d/mouvement";
import { calculer } from "@/lib/exercises-3d/mouvement";
import type { V } from "@/lib/exercises-3d/maths";

export type Rendu = "corps" | "squelette";
const PEAU = new THREE.Color(0xb4b8c1);
const TISSU = new THREE.Color(0x15171c);
const SEMELLE = new THREE.Color(0x24272e);
const CIBLE = new THREE.Color(0xff4a1c);
const AIDE = new THREE.Color(0xf2a27c);

const MATIERES: Record<Matiere, [number, number, number]> = {
  // couleur, rugosité, métal
  acier: [0xaab0ba, 0.32, 0.85],
  cadre: [0x4b5059, 0.5, 0.55],
  coussin: [0x1d2026, 0.75, 0],
  fonte: [0x30343b, 0.6, 0.4],
  accent: [0xff6a35, 0.5, 0.1],
  cable: [0x8d939e, 0.5, 0.4],
  bois: [0x8a6f52, 0.8, 0],
  tapis: [0x2b3a4a, 0.95, 0],
  mur: [0x343841, 0.95, 0],
  rouge: [0xd8413a, 0.55, 0],
  bleu: [0x3f7fd9, 0.55, 0],
  jaune: [0xe3b23c, 0.55, 0],
  vert: [0x48a868, 0.55, 0],
  blanc: [0xd8dbe0, 0.55, 0],
};

export interface Mannequin {
  geometrie: THREE.BufferGeometry;
  filaire: THREE.BufferGeometry;
  zones: Uint8Array;
  creux: Uint8Array;
}
export function lireMannequin(donnees: ArrayBuffer): Mannequin {
  const vue = new DataView(donnees);
  const n = vue.getUint32(0, true), t = vue.getUint32(4, true), f = vue.getUint32(8, true);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const os = new Uint8Array(n * 4), poids = new Uint8Array(n * 4), zones = new Uint8Array(n * 4);
  const creux = new Uint8Array(n);
  const octets = new Uint8Array(donnees);
  for (let i = 0; i < n; i++) {
    const b = 12 + i * 24;
    for (let a = 0; a < 3; a++) {
      pos[i * 3 + a] = vue.getInt16(b + a * 2, true) / 16000;
      nor[i * 3 + a] = vue.getInt8(b + 6 + a) / 127;
    }
    creux[i] = octets[b + 10]!;
    os.set(octets.subarray(b + 12, b + 16), i * 4);
    poids.set(octets.subarray(b + 16, b + 20), i * 4);
    zones.set(octets.subarray(b + 20, b + 24), i * 4);
  }
  const debut = 12 + n * 24;
  const indices = new Uint16Array(donnees.slice(debut, debut + (t + f) * 2));
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometrie.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometrie.setAttribute("skinIndex", new THREE.BufferAttribute(os, 4));
  geometrie.setAttribute("skinWeight", new THREE.BufferAttribute(poids, 4, true));
  geometrie.setIndex(new THREE.BufferAttribute(indices.slice(0, t), 1));
  const filaire = geometrie.clone();
  filaire.setIndex(new THREE.BufferAttribute(indices.slice(t), 1));
  return { geometrie, filaire, zones, creux };
}

const vec = (v: V) => new THREE.Vector3(...v);
const HAUT = new THREE.Vector3(0, 1, 0);
const cylindre = new THREE.CylinderGeometry(1, 1, 1, 24);
const cube = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 24, 16);
/** Formes partagées entre tous les acteurs : jamais libérées avec l'un d'eux. */
const PARTAGEES = new Set<THREE.BufferGeometry>([cylindre, cube, sphere]);
const materiaux = new Map<Matiere, THREE.MeshStandardMaterial>();
const materiau = (m: Matiere) => {
  let r = materiaux.get(m);
  if (!r) {
    const [color, roughness, metalness] = MATIERES[m];
    r = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    materiaux.set(m, r);
  }
  return r;
};
function placerTube(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a);
  const l = d.length();
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(HAUT, l > 1e-6 ? d.divideScalar(l) : HAUT);
  o.scale.set(r, Math.max(l, 1e-4), r);
}
function fabriquer(pieces: Piece[]) {
  const g = new THREE.Group();
  for (const p of pieces) {
    let o: THREE.Mesh;
    if (p.t === "tube") {
      o = new THREE.Mesh(cylindre, materiau(p.m));
      placerTube(o, vec(p.a), vec(p.b), p.r);
    } else if (p.t === "boite") {
      o = new THREE.Mesh(cube, materiau(p.m));
      o.position.set(...p.c);
      o.scale.set(...p.s);
      if (p.q) o.quaternion.set(...p.q);
    } else if (p.t === "boule") {
      o = new THREE.Mesh(sphere, materiau(p.m));
      o.position.set(...p.c);
      o.scale.set(...(p.e ?? [p.r, p.r, p.r]));
    } else {
      o = new THREE.Mesh(new THREE.TorusGeometry(p.r, p.g, 8, 40), materiau(p.m));
      o.position.set(...p.c);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vec(p.axe));
    }
    o.castShadow = p.m !== "tapis" && p.m !== "mur";
    o.receiveShadow = true;
    g.add(o);
  }
  return g;
}
function vider(g: THREE.Object3D) {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !PARTAGEES.has(o.geometry)) o.geometry.dispose();
  });
  g.clear();
}

export const OS_VISIBLES: [string, string][] = (["G", "D"] as const)
  .flatMap((c): [string, string][] => [
    ["cou", "epaule" + c], ["epaule" + c, "coude" + c], ["coude" + c, "poignet" + c],
    ["bassin", "hanche" + c], ["hanche" + c, "genou" + c], ["genou" + c, "cheville" + c],
    ["cheville" + c, "avantPied" + c],
  ])
  .concat([["bassin", "thorax"], ["thorax", "cou"], ["cou", "tete"]]);
const POINTS_VISIBLES = [...new Set(OS_VISIBLES.flat())];

/** Peau, short et chaussures sont peints au pixel, d'après la position au repos. */
function matiereCorps() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uPeau: { value: PEAU }, uTissu: { value: TISSU }, uSemelle: { value: SEMELLE }, uCible: { value: CIBLE }, uAide: { value: AIDE },
    });
    s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vRepos;\nvoid main() {\n vRepos = position;");
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "varying vec3 vRepos;\nuniform vec3 uPeau, uTissu, uSemelle, uCible, uAide;\nvoid main() {")
      .replace("#include <color_fragment>", `
        float tronc = step(abs(vRepos.x), 0.3);
        float tissu = tronc * step(vRepos.y, 1.037) * step(0.709, vRepos.y);
        float semelle = tronc * step(vRepos.y - vRepos.z * 0.06, 0.097);
        // Détails d'habillement : ceinture, ourlet, semelle claire.
        vec3 toile = mix(uTissu, uTissu * 2.6, step(1.008, vRepos.y));
        toile = mix(toile, uTissu * 0.4, step(1.005, vRepos.y) * step(vRepos.y, 1.008) + step(vRepos.y, 0.7195) * step(0.717, vRepos.y));
        vec3 basket = mix(uSemelle, vec3(0.78, 0.8, 0.84), step(vRepos.y, 0.026));
        vec3 base = mix(mix(uPeau, toile, tissu), basket, semelle);
        float voile = mix(0.92, 0.4, tissu) * (1.0 - semelle);
        // Sur le tissu, une teinte chair ferait croire à de la peau nue : on rougit à peine.
        base = mix(base, mix(uAide, uCible, tissu), vColor.g * (1.0 - vColor.r) * (1.0 - semelle) * mix(0.5, 0.13, tissu));
        base = mix(base, uCible, vColor.r * voile);
        diffuseColor.rgb = base * (0.4 + 0.6 * vColor.b);`);
  };
  return m;
}

/** Un corps et son matériel, animés par un mouvement. */
export class Acteur {
  readonly groupe = new THREE.Group();
  image!: Image3D;
  private os = OS.map((n) => {
    const b = new THREE.Bone();
    b.name = n;
    return b;
  });
  private corps: THREE.SkinnedMesh;
  private fil: THREE.SkinnedMesh;
  private squelette = new THREE.Group();
  private materiel = new THREE.Group();
  private mobiles = new Map<string, THREE.Group>();
  private cables = new THREE.Group();
  private couleurs: THREE.BufferAttribute;

  constructor(private modele: Mannequin, readonly mouvement: Mouvement, cibles: readonly Zone[], aides: readonly Zone[], private kg: number) {
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(modele.geometrie.attributes)) g.setAttribute(n, a);
    g.setIndex(modele.geometrie.index);
    this.couleurs = new THREE.BufferAttribute(new Float32Array(modele.creux.length * 3), 3);
    g.setAttribute("color", this.couleurs);
    this.corps = new THREE.SkinnedMesh(g, matiereCorps());
    this.fil = new THREE.SkinnedMesh(modele.filaire, new THREE.MeshBasicMaterial({ color: 0x6fb7ef, wireframe: true, transparent: true, opacity: 0.55 }));
    const inverses = OS.map((n) => new THREE.Matrix4().makeTranslation(...(REPOS[n]!.map((v) => -v) as V)));
    const sq = new THREE.Skeleton(this.os, inverses);
    for (const m of [this.corps, this.fil]) {
      m.bindMode = THREE.DetachedBindMode;
      m.bind(sq, new THREE.Matrix4());
      m.frustumCulled = false;
    }
    this.corps.castShadow = this.corps.receiveShadow = true;
    const orange = new THREE.MeshBasicMaterial({ color: 0xff6a35, depthTest: false, transparent: true });
    const blanc = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
    OS_VISIBLES.forEach(() => this.squelette.add(new THREE.Mesh(cylindre, blanc)));
    POINTS_VISIBLES.forEach(() => {
      const halo = new THREE.Mesh(sphere, blanc);
      halo.scale.setScalar(0.022);
      const p = new THREE.Mesh(sphere, orange);
      p.scale.setScalar(0.017);
      const n = new THREE.Group();
      n.add(halo, p);
      p.renderOrder = 12;
      halo.renderOrder = 11;
      this.squelette.add(n);
    });
    this.squelette.children.slice(0, OS_VISIBLES.length).forEach((o) => (o.renderOrder = 10));
    this.groupe.add(this.corps, this.fil, this.squelette, this.materiel, fabriquer(mouvement.fixe ?? []), this.cables, ...this.os);
    this.colorer(cibles, aides);
    this.charger(kg);
    this.rendu("corps");
    this.aller(0);
  }
  colorer(cibles: readonly Zone[], aides: readonly Zone[]) {
    const { zones, creux } = this.modele;
    for (let i = 0; i < creux.length; i++) {
      let k = 0, a = 0;
      for (const j of [0, 1]) {
        const z = ZONES[zones[i * 4 + j]!]!, w = zones[i * 4 + 2 + j]! / 255;
        if (cibles.includes(z)) k = Math.max(k, w);
        else if (aides.includes(z)) a = Math.max(a, w);
      }
      this.couleurs.setXYZ(i, k, a, creux[i]! / 255);
    }
    this.couleurs.needsUpdate = true;
  }
  charger(kg: number) {
    this.kg = kg;
    for (const g of this.mobiles.values()) vider(g);
    this.materiel.clear();
    this.mobiles.clear();
    for (const [n, f] of Object.entries(this.mouvement.mobile ?? {})) {
      const g = fabriquer(typeof f === "function" ? f(kg) : f);
      this.mobiles.set(n, g);
      this.materiel.add(g);
    }
    if (this.image) this.appliquer();
  }
  rendu(r: Rendu) {
    const s = r === "squelette";
    this.corps.visible = !s;
    this.fil.visible = this.squelette.visible = s;
  }
  aller(u: number, erreur?: string | null) {
    this.image = calculer(this.mouvement, u, erreur);
    this.appliquer();
  }
  private appliquer() {
    const { pose, objets, cables } = this.image;
    for (const n of OS) {
      const i = INDICE[n]!;
      this.os[i]!.position.set(...pose.p[i]!);
      this.os[i]!.quaternion.set(...pose.q[i]!);
    }
    for (const [n, g] of this.mobiles) {
      const o: Placement | undefined = objets[n];
      g.visible = Boolean(o);
      if (!o) continue;
      g.position.set(...o.p);
      g.quaternion.set(...o.q);
    }
    const segments = cables.flatMap((c) => c.pts.slice(1).map((b, i) => [c.pts[i]!, b, c.r ?? 0.0055, c.m ?? "cable"] as const));
    while (this.cables.children.length < segments.length) {
      const m = new THREE.Mesh(cylindre, materiau("cable"));
      m.castShadow = true;
      this.cables.add(m);
    }
    this.cables.children.forEach((o, i) => {
      const s = segments[i];
      o.visible = Boolean(s);
      if (!s) return;
      placerTube(o, vec(s[0]), vec(s[1]), s[2]);
      (o as THREE.Mesh).material = materiau(s[3]);
    });
    const enfants = this.squelette.children;
    OS_VISIBLES.forEach(([a, b], i) => placerTube(enfants[i]!, vec(pose.pts[a]!), vec(pose.pts[b]!), 0.006));
    POINTS_VISIBLES.forEach((n, i) => enfants[OS_VISIBLES.length + i]!.position.set(...pose.pts[n]!));
  }
  liberer() {
    this.corps.geometry.dispose();
    (this.corps.material as THREE.Material).dispose();
    (this.fil.material as THREE.Material).dispose();
    this.corps.skeleton.dispose();
    this.groupe.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh) && !PARTAGEES.has(o.geometry)) o.geometry.dispose();
    });
    this.groupe.removeFromParent();
  }
}

export function eclairer(scene: THREE.Scene, ombres: boolean) {
  scene.add(new THREE.HemisphereLight(0xeef1f7, 0x3a3734, 1.05));
  const cle = new THREE.DirectionalLight(0xfff6ee, 2.7);
  cle.position.set(2.2, 4.2, 3);
  if (ombres) {
    cle.castShadow = true;
    cle.shadow.mapSize.set(1024, 1024);
    const c = cle.shadow.camera;
    c.left = c.bottom = -2;
    c.right = c.top = 2;
    c.near = 0.5;
    c.far = 10;
    cle.shadow.bias = -0.0004;
    cle.shadow.normalBias = 0.035;
    cle.shadow.radius = 5;
  }
  const contre = new THREE.DirectionalLight(0xdbe4f5, 1.7);
  contre.position.set(-2.5, 2.4, -3);
  const appoint = new THREE.DirectionalLight(0xffffff, 0.6);
  appoint.position.set(-3, 1, 2.5);
  scene.add(cle, cle.target, contre, appoint);
}
export function sol(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}
/** Cadre calculé sur tout le mouvement : la caméra ne bouge pas pendant la répétition. */
export function cadrer(camera: THREE.PerspectiveCamera, m: Mouvement, azimut = m.vue ?? 38, elevation = m.haut ?? 12) {
  const boite = new THREE.Box3();
  for (let i = 0; i <= 8; i++) {
    const { pose, objets } = calculer(m, i / 8);
    for (const [n, p] of Object.entries(pose.pts)) if (!n.includes("Dir")) boite.expandByPoint(vec(p));
    for (const [n, o] of Object.entries(objets)) if (!n.startsWith("pile")) boite.expandByPoint(vec(o.p));
  }
  boite.expandByScalar(0.12);
  boite.min.y = Math.min(boite.min.y, 0);
  const s = boite.getBoundingSphere(new THREE.Sphere());
  const cible = s.center;
  const moitie = THREE.MathUtils.degToRad(camera.fov / 2);
  const vertical = Math.min(moitie, Math.atan(Math.tan(moitie) * camera.aspect));
  const distance = ((s.radius * (m.zoom ?? 1)) / Math.sin(vertical)) * 0.94;
  const a = THREE.MathUtils.degToRad(azimut), e = THREE.MathUtils.degToRad(elevation);
  camera.position.set(
    cible.x + distance * Math.sin(a) * Math.cos(e),
    cible.y + distance * Math.sin(e),
    cible.z + distance * Math.cos(a) * Math.cos(e),
  );
  camera.lookAt(cible);
  return { cible, distance };
}

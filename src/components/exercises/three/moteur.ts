import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { INDICE, OS, REPOS } from "@/lib/exercises-3d/squelette";
import { ZONES, type Zone } from "@/lib/exercises-3d/zones";
import type { Matiere, Piece, Placement } from "@/lib/exercises-3d/accessoires";
import type { Image3D, Mouvement } from "@/lib/exercises-3d/mouvement";
import { calculer } from "@/lib/exercises-3d/mouvement";
import type { V } from "@/lib/exercises-3d/maths";

export type Rendu = "corps" | "squelette";
const PEAU = new THREE.Color(0xb0b0b3);
const TISSU = new THREE.Color(0x333334);
const CIBLE = new THREE.Color(0xe35426);
const AIDE = new THREE.Color(0xe08a66);
const LISERE = new THREE.Color(0x9389ea);
/** Fond du lecteur et des vignettes. */
export const FOND = 0x030409;

const MATIERES: Record<Matiere, [number, number, number]> = {
  // couleur, rugosité, métal
  acier: [0xc2c2c2, 0.34, 0.55],
  cadre: [0x747474, 0.55, 0.3],
  coussin: [0x333333, 0.8, 0],
  fonte: [0x3c3c3c, 0.58, 0.05],
  accent: [0xa8a8a8, 0.6, 0.1],
  cable: [0x9a9ca1, 0.5, 0.3],
  bois: [0x404040, 0.85, 0],
  tapis: [0x1c1c1c, 0.95, 0],
  eau: [0x17354a, 0.35, 0],
  colonne: [0x6a6a6a, 0.75, 0],
  mur: [0x181818, 0.95, 0],
  // Disques sobres : le muscle reste la seule couleur vive de l'image.
  rouge: [0x4c4d51, 0.7, 0],
  bleu: [0x4c4d51, 0.7, 0],
  jaune: [0x7c7d81, 0.7, 0],
  vert: [0x4c4d51, 0.7, 0],
  blanc: [0x77787c, 0.7, 0],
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
    }
    // Normale dépliée depuis l'octaèdre (voir `replier` dans le script de sculpture).
    let x = vue.getInt16(b + 6, true) / 32767, y = vue.getInt16(b + 8, true) / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = Math.hypot(x, y, z) || 1;
    nor.set([x / l, y / l, z / l], i * 3);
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
  // Le fichier donne des arêtes ; un triangle plat (a, b, b) n'en dessine qu'une.
  const fil = new Uint16Array((f / 2) * 3);
  for (let i = 0; i < f / 2; i++) fil.set([indices[t + i * 2]!, indices[t + i * 2 + 1]!, indices[t + i * 2 + 1]!], i * 3);
  filaire.setIndex(new THREE.BufferAttribute(fil, 1));
  return { geometrie, filaire, zones, creux };
}

const vec = (v: V) => new THREE.Vector3(...v);
const HAUT = new THREE.Vector3(0, 1, 0);
const cylindre = new THREE.CylinderGeometry(1, 1, 1, 24);
const cube = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 24, 16);
/** Formes partagées entre tous les acteurs : jamais libérées avec l'un d'eux. */
/** Disque de fonte de rayon 1 et d'épaisseur 1 : moyeu, creux, jante bombée. */
const galette = (() => {
  const demi: [number, number][] = [[0, 0.5], [0.17, 0.5], [0.2, 0.34], [0.7, 0.34], [0.76, 0.46], [0.8, 0.5], [0.94, 0.5], [0.985, 0.42], [1, 0.26]];
  return new THREE.LatheGeometry([...demi, ...demi.map(([r, h]) => [r, -h] as const).reverse()].reverse().map(([r, h]) => new THREE.Vector2(r, h)), 48);
})();
const PARTAGEES = new Set<THREE.BufferGeometry>([cylindre, cube, sphere, galette]);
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
      const l = vec(p.a).distanceTo(vec(p.b));
      // Les bâtis sont en tube carré ; un cylindre de fonte plat est un disque.
      const carre = p.m === "cadre" && p.r >= 0.018 && l > p.r * 2;
      o = new THREE.Mesh(carre ? cube : p.m === "fonte" && l < p.r * 1.3 ? galette : cylindre, materiau(p.m));
      placerTube(o, vec(p.a), vec(p.b), carre ? p.r * 1.8 : p.r);
    } else if (p.t === "boite") {
      const arrondi = p.m === "coussin" && Math.min(...p.s) > 0.03;
      o = new THREE.Mesh(arrondi ? new RoundedBoxGeometry(...p.s, 4, Math.min(...p.s) * 0.4) : cube, materiau(p.m));
      o.position.set(...p.c);
      if (!arrondi) o.scale.set(...p.s);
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

/**
 * Peau et short sont peints au pixel, d'après la position au repos. Couleur de sommet :
 * muscle ciblé, muscle en soutien, creux, fessiers (positif : ciblés, négatif : soutien),
 * seuls visibles à travers le short.
 */
function matiereCorps() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uPeau: { value: PEAU }, uTissu: { value: TISSU }, uCible: { value: CIBLE }, uAide: { value: AIDE }, uLisere: { value: LISERE },
    });
    s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vRepos;\nvoid main() {\n vRepos = position;");
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "varying vec3 vRepos;\nuniform vec3 uPeau, uTissu, uCible, uAide, uLisere;\nvoid main() {")
      .replace("#include <color_fragment>", `
        float tissu = step(abs(vRepos.x), 0.3) * step(vRepos.y, 1.034) * step(0.712, vRepos.y);
        // Ceinture et ourlet : une couture sombre, une bande à peine plus claire.
        vec3 toile = uTissu * mix(1.0, 1.45, step(1.004, vRepos.y));
        toile *= 1.0 - 0.6 * (step(1.001, vRepos.y) * step(vRepos.y, 1.004) + step(0.7215, vRepos.y) * step(vRepos.y, 0.7235));
        float k = mix(vColor.r, max(vColor.a, 0.0), tissu);
        float a = mix(vColor.g, max(-vColor.a, 0.0), tissu);
        float plein = smoothstep(0.36, 0.62, k);
        float soutien = smoothstep(0.34, 0.62, a) * (1.0 - plein);
        float bord = smoothstep(0.0, 0.34, max(k, a * 0.8)) * (1.0 - plein) * (1.0 - soutien) * (1.0 - tissu);
        vec3 base = mix(uPeau, toile, tissu);
        base = mix(base, uAide, soutien * mix(0.72, 0.38, tissu));
        base = mix(base, uCible, plein * mix(0.96, 0.62, tissu));
        base = mix(base, uLisere, bord * 0.8);
        diffuseColor.rgb = base * mix(0.12, 1.0, smoothstep(0.1, 1.0, vColor.b));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.95, tissu);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += uLisere * bord * 0.16 + uCible * plein * 0.06 * (1.0 - tissu);");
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
    this.couleurs = new THREE.BufferAttribute(new Float32Array(modele.creux.length * 4), 4);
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
      let k = 0, a = 0, f = 0;
      for (const j of [0, 1]) {
        const z = ZONES[zones[i * 4 + j]!]!, w = zones[i * 4 + 2 + j]! / 255;
        if (cibles.includes(z)) k = Math.max(k, w);
        else if (aides.includes(z)) a = Math.max(a, w);
        if (z === "fessiers") f = cibles.includes(z) ? w : aides.includes(z) ? -w : 0;
      }
      this.couleurs.setXYZW(i, k, a, creux[i]! / 255, f);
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

/** Réglages d'image communs au lecteur, aux vignettes et aux outils. */
export function regler(rendu: THREE.WebGLRenderer) {
  rendu.toneMapping = THREE.NeutralToneMapping;
  rendu.toneMappingExposure = 1;
  rendu.shadowMap.enabled = true;
}
export function eclairer(scene: THREE.Scene, ombres: boolean) {
  // Studio sombre : une grande source haute, un contour froid derrière, peu d'ambiance.
  scene.add(new THREE.HemisphereLight(0xf6f6f8, 0x1c1c1e, 1.05));
  const cle = new THREE.DirectionalLight(0xffffff, 3.1);
  cle.position.set(-1.5, 4.6, 2.6);
  if (ombres) {
    cle.castShadow = true;
    cle.shadow.mapSize.set(2048, 2048);
    const c = cle.shadow.camera;
    c.left = c.bottom = -2;
    c.right = c.top = 2;
    c.near = 0.5;
    c.far = 10;
    cle.shadow.bias = -0.0004;
    cle.shadow.normalBias = 0.035;
    cle.shadow.radius = 2.5;
    cle.shadow.intensity = 0.7;
  }
  const contre = new THREE.DirectionalLight(0xf0f0f4, 1.7);
  contre.position.set(2.4, 2.6, -3);
  const appoint = new THREE.DirectionalLight(0xffffff, 0.45);
  appoint.position.set(3, 1.2, 2.5);
  const studio = new THREE.Group();
  studio.name = "studio";
  studio.add(cle, cle.target, contre, appoint);
  scene.add(studio);
}
/** Le studio tourne avec la caméra : le corps est toujours éclairé du même côté. */
export function suivreCamera(scene: THREE.Scene, camera: THREE.Camera, cible: THREE.Vector3) {
  const d = camera.position.clone().sub(cible);
  scene.getObjectByName("studio")?.rotation.set(0, Math.atan2(d.x, d.z), 0);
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
  for (const p of m.voir ?? []) boite.expandByPoint(vec(p));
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

/**
 * UN SEUL COACH À L'ÉCRAN.
 *
 * Les mascottes posées dans les pages disent si elles se voient. Le bouton de la
 * barre du bas ne montre le Coach que lorsqu'aucune n'est visible : il y passe,
 * il ne s'y dédouble pas.
 */
const visibles = new Set<object>(), oreilles = new Set<() => void>();
/** Le temps de changer d'écran : sans lui, il sauterait dans la barre entre deux pages. */
export const DELAI_BARRE = 450;
let occupee = true, attente: ReturnType<typeof setTimeout> | undefined;

function publier(v: boolean) { if (v === occupee) return; occupee = v; for (const f of oreilles) f(); }
export function reviser() {
  clearTimeout(attente);
  if (visibles.size) publier(true); else attente = setTimeout(() => publier(false), DELAI_BARRE);
}
export function declarerVisible(qui: object, oui: boolean) { if (oui) visibles.add(qui); else visibles.delete(qui); reviser(); }
export const pageOccupee = () => occupee;
export const pageOccupeeServeur = () => true;
export function suivreScene(f: () => void) { oreilles.add(f); reviser(); return () => { oreilles.delete(f); }; }

import { CORRESPONDANCES_MOVEKIT } from "@/lib/movekit/correspondances";
import { versMuscle } from "@/lib/referentiels/muscles";
import { disquesParCote } from "./accessoires";
import type { Charge, Mouvement } from "./mouvement";
import { PROPRES, REPERTOIRE } from "./repertoire";
import type { Zone } from "./zones";

const possede = (o: object, cle: string) => Object.prototype.hasOwnProperty.call(o, cle);

/** Le mouvement 3D d'un exercice de l'app (slug du catalogue ou de Street Workout). */
export function mouvement3dPour(slug: string | null | undefined): string | null {
  if (!slug) return null;
  if (possede(PROPRES, slug)) return slug;
  const id = possede(CORRESPONDANCES_MOVEKIT, slug) ? CORRESPONDANCES_MOVEKIT[slug]! : null;
  return id && possede(REPERTOIRE, id) ? id : null;
}
export function creerMouvement(id: string): Mouvement | null {
  const f = possede(REPERTOIRE, id) ? REPERTOIRE[id] : possede(PROPRES, id) ? PROPRES[id] : null;
  return f ? f() : null;
}
export const en3d = (id: string) => possede(REPERTOIRE, id);
export const vignette3d = (id: string) => `/models/exercises-3d/vignettes/${id}.webp`;

const LIBELLES_MOVEKIT: Record<string, Zone[]> = {
  Dos: ["dorsaux", "haut_dos"], Trapèzes: ["haut_dos"], Cou: ["cou"], "Tibial antérieur": ["tibial"], "Sangle abdominale": ["core"],
};
/** Muscles (vocabulaire de l'app ou de MoveKit) → zones du mannequin. */
export function zonesDe(muscles: readonly string[]): Zone[] {
  return [...new Set(muscles.flatMap((m): Zone[] => LIBELLES_MOVEKIT[m] ?? (versMuscle(m) ? [versMuscle(m)!] : [])))];
}

/** Ce qu'il faut charger, en mots : « 20 + 2,5 kg par côté ». */
export function detailCharge(c: Charge, kg: number): string {
  if (c.type === "barre" || c.type === "ez" || c.type === "hexa") {
    const { disques, reste } = disquesParCote(kg, c.barre ?? 20);
    const texte = disques.length ? `${disques.map((d) => String(d).replace(".", ",")).join(" + ")} kg par côté` : "Barre à vide";
    return reste ? `${texte} (reste ${String(reste).replace(".", ",")} kg)` : texte;
  }
  if (c.type === "halteres") return "Par haltère";
  if (c.type === "kettlebell") return "Par kettlebell";
  if (c.type === "disques") return "Disques, sans l’appareil";
  if (c.type === "lest") return "Lest ajouté";
  return "Pile affichée";
}

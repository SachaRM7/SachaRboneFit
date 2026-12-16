import { z } from "zod";

const valeur = z.number().positive();
const repetitions = valeur.int();
export const mesureSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("duree"), secondes: valeur }),
  z.strictObject({ type: z.literal("portage_cote"), metresGauche: valeur, metresDroite: valeur, kgGauche: valeur, kgDroite: valeur }),
  z.strictObject({ type: z.literal("maintien"), secondes: valeur, kgGauche: valeur, kgDroite: valeur }),
  z.strictObject({ type: z.literal("marche_lestee"), metres: valeur, kg: valeur }),
  z.strictObject({ type: z.literal("distance"), metres: valeur }),
  z.strictObject({ type: z.literal("portage"), metres: valeur, kgGauche: valeur, kgDroite: valeur }),
  z.strictObject({ type: z.literal("unilateral"), repsGauche: repetitions, repsDroite: repetitions }),
  z.strictObject({ type: z.literal("duree_cote"), secondesGauche: valeur, secondesDroite: valeur }),
  z.strictObject({ type: z.literal("fractionne"), secondes: valeur, recuperation: z.number().nonnegative() }),
]);
export type Mesure = z.infer<typeof mesureSchema>;
export type FormatEffort = Mesure["type"];

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 10 });
export function afficherMesure(m: Mesure): string {
  switch (m.type) {
    case "duree": return `${nombre.format(m.secondes)} s`;
    case "portage_cote": return `G ${nombre.format(m.metresGauche)} m à ${nombre.format(m.kgGauche)} kg · D ${nombre.format(m.metresDroite)} m à ${nombre.format(m.kgDroite)} kg`;
    case "maintien": return `${nombre.format(m.secondes)} s · G ${nombre.format(m.kgGauche)} kg · D ${nombre.format(m.kgDroite)} kg`;
    case "marche_lestee": return `${nombre.format(m.metres)} m · ${nombre.format(m.kg)} kg`;
    case "distance": return `${nombre.format(m.metres)} m`;
    case "portage": return `${nombre.format(m.metres)} m · G ${nombre.format(m.kgGauche)} kg · D ${nombre.format(m.kgDroite)} kg`;
    case "unilateral": return `G ${nombre.format(m.repsGauche)} rép. · D ${nombre.format(m.repsDroite)} rép.`;
    case "duree_cote": return `G ${nombre.format(m.secondesGauche)} s · D ${nombre.format(m.secondesDroite)} s`;
    case "fractionne": return `${nombre.format(m.secondes)} s · récupération ${nombre.format(m.recuperation)} s`;
  }
}

// Les estimations de force n'ont de sens qu'avec le couple charge × répétitions.
export function seriesDeForce<T extends { charge: number | null; reps: number | null }>(lignes: T[]) {
  return lignes.filter((s): s is T & { charge: number; reps: number } =>
    s.charge !== null && s.reps !== null);
}

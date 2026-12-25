import { MUSCLES, type Muscle } from "../referentiels/muscles";

/** Zones colorables du mannequin : les muscles de l'app, plus deux zones propres à la 3D. */
export type Zone = Muscle | "cou" | "tibial";
export const ZONES: readonly Zone[] = [...MUSCLES, "cou", "tibial"];
/** Muscles propres à un membre ; ceux du tronc travaillent toujours des deux côtés. */
export const ZONES_MEMBRE: Record<"bras" | "jambe", readonly Zone[]> = {
  bras: ["pectoraux", "dorsaux", "haut_dos", "epaules", "deltoide_posterieur", "biceps", "triceps", "avant_bras"],
  jambe: ["quadriceps", "ischios", "fessiers", "adducteurs", "mollets", "tibial"],
};

import { MUSCLES, type Muscle } from "../referentiels/muscles";

/** Zones colorables du mannequin : les muscles de l'app, plus deux zones propres à la 3D. */
export type Zone = Muscle | "cou" | "tibial";
export const ZONES: readonly Zone[] = [...MUSCLES, "cou", "tibial"];

import { afficherMesure, mesureSchema, type FormatEffort, type Mesure } from "@/lib/engine/mesures";

const champs = {
  duree: [["secondes", "Durée (s)"]],
  portage_cote: [["kgGauche","Main gauche (kg)"],["metresGauche","Gauche (m)"],["kgDroite","Main droite (kg)"],["metresDroite","Droite (m)"]],
  maintien: [["secondes","Durée (s)"],["kgGauche","Main gauche (kg)"],["kgDroite","Main droite (kg)"]],
  marche_lestee: [["metres","Distance (m)"],["kg","Lest (kg)"]],
  distance: [["metres", "Distance (m)"]],
  portage: [["kgGauche", "Main gauche (kg)"], ["kgDroite", "Main droite (kg)"], ["metres", "Trajet total (m)"]],
  unilateral: [["repsGauche", "Rép. gauche"], ["repsDroite", "Rép. droite"]],
  duree_cote: [["secondesGauche", "Gauche (s)"], ["secondesDroite", "Droite (s)"]],
  fractionne: [["secondes", "Effort (s)"], ["recuperation", "Repos réalisé (s)"]],
} as const;

export type ChampMesure = typeof champs[FormatEffort][number][0];
export type SaisieMesure = Partial<Record<ChampMesure, string>>;

export function relireMesure(m?: Mesure | null): SaisieMesure {
  if (!m) return {};
  return Object.fromEntries(Object.entries(m).filter(([k]) => k !== "type").map(([k, v]) => [k, String(v)]));
}

export function lireMesure(type: FormatEffort, valeurs: SaisieMesure) {
  const contenu: Record<string, unknown> = { type };
  for (const [k] of champs[type]) {
    const texte = valeurs[k]?.trim().replace(",", ".");
    if (!texte || !/^\d+(?:\.\d+)?$/.test(texte)) return null;
    contenu[k] = Number(texte);
  }
  return mesureSchema.safeParse(contenu).data ?? null;
}

export function resumeMesure(type: FormatEffort, valeurs: SaisieMesure) {
  const m = lireMesure(type, valeurs);
  return m ? afficherMesure(m) : "Mesure à vérifier";
}

export function ChampsMesure({ format, numero, valeurs, ecrire }: {
  format: FormatEffort;
  numero: number;
  valeurs: SaisieMesure;
  ecrire: (champ: ChampMesure, valeur: string) => void;
}) {
  return <div className="mesures-adaptees">
    {champs[format].map(([cle, libelle]) =>
      <label key={cle}>{libelle}
        <input aria-label={`${libelle} série ${numero}`} inputMode={format === "unilateral" ? "numeric" : "decimal"}
          value={valeurs[cle] ?? ""} onChange={(e) => ecrire(cle, e.target.value)} />
      </label>)}
  </div>;
}

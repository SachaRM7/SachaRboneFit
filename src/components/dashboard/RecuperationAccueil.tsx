import { Barbell, ChevronRight } from "@/components/ui/icons";
import { complementTableauDeBordMemoise } from "@/services/tableau-de-bord";
import type { RecuperationMusculaire } from "@/services/recuperation";
import { CarteRecuperation } from "./CarteRecuperation";
import { DetailsAccueil } from "./DetailsAccueil";
import { Anneau } from "@/components/ui/Anneau";

export async function RecuperationAccueil({ userId }: { userId: string }) {
  let etat: RecuperationMusculaire | null = null;
  try {
    ({ recuperation: etat } = await complementTableauDeBordMemoise(userId));
  } catch { /* La séance reste accessible si le complément échoue. */ }
  return <ResumeRecuperation etat={etat} />;
}

export function ResumeRecuperation({ etat }: { etat: RecuperationMusculaire | null }) {
  // Compter les verdicts existants, sans créer de score ou assimiler l'absence
  // d'historique à une mesure de récupération.
  const proteges = etat?.muscles.filter((m) => m.etat === "a_menager").length ?? 0;
  const recuperent = etat?.muscles.filter((m) => m.etat === "en_cours").length ?? 0;
  const disponibles = etat?.muscles.filter((m) => m.etat === "pret").length ?? 0;
  const resume = !etat ? "Indisponible" : proteges > 0 ? `${proteges} à protéger`
    : recuperent > 0 ? `${recuperent} en récup`
    : disponibles > 0 ? `${disponibles} dispo` : "À découvrir";
  return (
    <DetailsAccueil titre="Ton état musculaire" className="surface surface-lisere home-metric" apercu={<>
      <Anneau part={etat?.muscles.length ? disponibles / etat.muscles.length : null}><Barbell aria-hidden /></Anneau>
      <span className="home-metric-label">Muscles</span>{" "}
      <strong data-long={resume.length > 10} data-attention={proteges > 0 || recuperent > 0}>{resume}</strong>
      <ChevronRight className="home-metric-arrow" size={15} aria-hidden />
    </>}>
      {etat && etat.muscles.length > 0 ? <CarteRecuperation etat={etat} /> : (
        <p>{etat ? "Pas encore d’activité musculaire récente à détailler. Tes séances et tes ressentis alimenteront ce suivi." : "L’état musculaire est momentanément indisponible. Réessaie dans un instant."}</p>
      )}
    </DetailsAccueil>
  );
}

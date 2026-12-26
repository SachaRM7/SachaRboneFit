import { Barbell, Eclats, ChevronRight } from "@/components/ui/icons";

import { Anneau } from "@/components/ui/Anneau";

/** Même géométrie que les résumés streamés, sans afficher de fausse valeur. */
export function AttenteMuscles() {
  return <div className="surface home-metric" role="status" aria-label="Chargement de l’état musculaire">
    <Anneau part={0}><Barbell aria-hidden /></Anneau>
    <span className="home-metric-label">Muscles</span>
    <span className="home-skeleton-value" aria-hidden><span className="home-skeleton" /></span>
  </div>;
}

export function AttenteObservations() {
  return <section className="home-noticed" role="status" aria-label="Chargement des observations du coach">
    <div className="surface surface-coach home-noticed-trigger" data-calme aria-hidden>
      <span className="home-noticed-icon"><Eclats size={19} /></span>
      <span><span className="home-skeleton" /></span><ChevronRight size={20} />
    </div>
  </section>;
}

export function AttenteProgramme() {
  return <div className="home-programme-skeleton" role="status" aria-label="Chargement du programme">
    <span className="home-skeleton" aria-hidden /><span className="home-skeleton" aria-hidden /><span className="home-skeleton" aria-hidden />
  </div>;
}

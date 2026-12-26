"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ETATS_MASCOTTE } from "@/lib/coach/mascotte-assets";
import { MascotteCoach } from "./MascotteCoach";
import type { Etat3D } from "./mascotte3d/regie";

const SCENES: Record<Etat3D, [nom: string, phrase: string]> = {
  analyse: ["Réfléchit", "Il lit tes dernières séances."], technique: ["Explique", "Il te montre le bon geste."], planification: ["Montre le plan", "Voilà ta prochaine étape."], training: ["S’entraîne", "La séance est en cours."],
  attention: ["Attention", "Attends, on regarde ça."], repos: ["Se repose", "Souffle. Tu récupères."], encouragement: ["Bien joué", "Bien joué, Sacha."], progres: ["Progrès", "Tu as progressé, c’est mesuré."],
  calibration: ["Prend tes repères", "On cherche ta bonne charge."], debrief: ["Fait le bilan", "Séance terminée, on fait le point."], intervention: ["A remarqué", "Il a vu quelque chose."], ready: ["Prêt", "On y va ?"], beast: ["En force", "Toutes tes séries sont faites."],
};
const preference = () => window.matchMedia("(prefers-reduced-motion: reduce)");
function suivreReduction(notifier: () => void) {
  const media = preference();
  if (typeof media.addEventListener === "function") { media.addEventListener("change", notifier); return () => media.removeEventListener("change", notifier); }
  media.addListener(notifier); return () => media.removeListener(notifier);
}

/** Le vrai composant de l'application, sans données ni session utilisateur. */
export function ApercuMascotte() {
  const [etat, setEtat] = useState<Etat3D>("ready");
  const reduction = useSyncExternalStore(suivreReduction, () => preference().matches, () => false);
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <header className="flex items-center justify-between gap-4 border-b border-filet pb-5">
        <span className="font-semibold text-encre">SachaRbone Fit</span>
        <Link className="text-sm text-encre-2 underline underline-offset-4" href="/dashboard">Ouvrir mon accueil</Link>
      </header>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight text-encre">Ton coach, en 3D.</h1>
      <p className="mt-3 text-sm text-encre-2">Choisis une situation, ou touche-le : il réagit et te suit du regard.</p>
      <figure className="mt-6 grid justify-items-center gap-4 rounded-2xl border border-filet bg-carte px-4 pb-6 pt-8" data-apercu="scene">
        <div className="mascotte-scene"><MascotteCoach etat={etat} taille="hero" presence="scene" alt={SCENES[etat][0]} /></div>
        <figcaption className="max-w-md text-center text-base font-medium text-encre">{SCENES[etat][1]}</figcaption>
      </figure>
      <div role="group" aria-label="Situation de la mascotte" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ETATS_MASCOTTE.map((e) => (
          <button key={e} type="button" aria-pressed={etat === e} onClick={() => setEtat(e)}
            className={`min-h-11 rounded-xl border border-filet px-3 text-sm ${etat === e ? "bg-primary text-primary-foreground" : "bg-carte text-encre"}`}>{SCENES[e][0]}</button>
        ))}
      </div>
      {reduction && <p role="status" className="mt-4 rounded-xl border border-filet bg-carte p-3 text-sm text-encre">Ton appareil demande de réduire les animations : la mascotte reste fixe. Pour la voir bouger, désactive ce réglage dans les options d’accessibilité.</p>}
      <h2 className="mt-8 text-lg font-semibold text-encre">Dans l’application</h2>
      <div className="mt-3 flex flex-wrap items-end gap-6 rounded-2xl border border-filet bg-carte p-5">
        {([["discrete", "En séance"], ["normale", "Accueil"], ["forte", "Coach"]] as const).map(([presence, nom]) => (
          <figure key={presence} className="grid justify-items-center gap-2"><MascotteCoach etat={etat} taille={presence === "discrete" ? "compact" : "normal"} presence={presence} /><figcaption className="text-xs text-encre-2">{nom}</figcaption></figure>
        ))}
      </div>
    </main>
  );
}

import Link from "next/link";
import { ArrowLeft, ArrowRight, Edit3 } from "@/components/ui/icons";
import "@/app/(app)/session/preparation.css";
import { CarteExercice } from "@/components/session/CarteExercice";
import { MenuSeance } from "./MenuSeance";
import { LienRetour } from "@/components/layout/LienRetour";
import { DeclarerContexte } from "@/components/coach/ContexteCoach";
import { libelleMuscle } from "@/lib/referentiels/libelles";
import { libelleCibleEffort } from "@/components/programme/cible-effort";
import type { SeanceProgrammeDetail } from "@/services/seance-template";

export function SessionOverview({
  detail,
  defaultGymId,
}: {
  detail: SeanceProgrammeDetail;
  defaultGymId: string;
}) {
  const returnTo = `/sessions/new/${detail.id}/details`;
  const startUrl = `/sessions/new/${detail.id}${defaultGymId ? `?gymId=${encodeURIComponent(defaultGymId)}` : ""}`;

  return (
    <main className="min-h-dvh bg-papier px-5 pb-[calc(var(--barre-nav)+6rem)] pt-4 text-encre">
      <DeclarerContexte ecran="programme" typeEntite="seance" entiteId={detail.id} />

      <header className="flex items-center gap-3">
        <LienRetour href="/sessions/new" aria-label="Retour aux séances" className="rond">
          <ArrowLeft size={20} aria-hidden />
        </LienRetour>
        <h1 className="min-w-0 flex-1 truncate text-sm text-encre-2">{detail.programmeNom}</h1>
        <MenuSeance seanceId={detail.id} nom={detail.nom} />
      </header>

      <section className="mt-5" aria-labelledby="session-overview-title">
        <p className="surtitre">Séance {detail.ordreDansSemaine}</p>
        <h2 id="session-overview-title" className="affiche mt-1.5 text-[34px] leading-10">{detail.nom}</h2>
        <p className="sous-titre-page">
          {detail.exercices.length} exercice{detail.exercices.length > 1 ? "s" : ""} · {detail.seriesTotales} séries · ~{detail.dureeEstimeeMinutes} min
        </p>
        <p className="mt-1 text-[13.5px] text-encre-3">
          {detail.muscles.length > 0
            ? detail.muscles.slice(0, 4).map(libelleMuscle).join(" · ")
            : "Les muscles seront précisés avec les exercices"}
        </p>
      </section>

      {detail.exercices.length === 0 ? (
        <section className="mt-3 rounded-3xl border border-filet bg-carte p-5">
          <p className="font-medium">Cette séance est encore vide.</p>
          <p className="mt-1 text-sm text-encre-3">Ajoute un premier exercice pour pouvoir la démarrer.</p>
          <Link href={`/sessions/new/${detail.id}/edit`} prefetch={false} className="mt-4 flex h-11 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground">
            Ajouter un exercice
          </Link>
        </section>
      ) : (
        <div className="prete-grille">
          {detail.exercices.map((exercice) => (
            <Link
              key={exercice.ligneId}
              href={`/exercises/${exercice.exerciseId}?from=${encodeURIComponent(returnTo)}`}
              prefetch={false}
              aria-label={`Voir le détail de ${exercice.nom}`}
              className="surface surface-lisere carte-exercice focus-visible:outline-2 focus-visible:outline-accentue"
            >
              <CarteExercice rang={exercice.ordre} exercice={exercice} precisions={[
                libelleCibleEffort(exercice.rpeCible).replace("Effort : ", ""),
                exercice.tempo && `tempo ${exercice.tempo}`,
                exercice.chargeCible !== null && `${exercice.chargeCible} kg`,
              ].filter((texte): texte is string => Boolean(texte))} />
            </Link>
          ))}
        </div>
      )}

      <div
        className="session-overview-actions fixed inset-x-0 z-20 px-4 pt-3 pointer-events-none"
        style={{ bottom: "var(--barre-nav)" }}
      >
        <div className="pointer-events-auto mx-auto flex max-w-2xl gap-2.5">
          <Link href={`/sessions/new/${detail.id}/edit`} prefetch={false} className="surface flex min-h-[46px] flex-1 items-center justify-center gap-2 !rounded-[10px] text-sm font-medium">
            <Edit3 className="size-4" aria-hidden /> Modifier
          </Link>
          <Link href={startUrl} prefetch={false} className="geste !w-auto flex-[1.5]">
            Démarrer la séance <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </div>
    </main>
  );
}

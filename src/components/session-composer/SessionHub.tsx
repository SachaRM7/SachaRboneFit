"use client";

import { SelecteurPratique } from "@/components/SelecteurPratique";
import Link from "next/link";
import { ArrowRight, Barbell, Check, ChevronRight, Copy, Eclats, Plus } from "@/components/ui/icons";
import { DeclarerContexte, useCoach } from "@/components/coach/ContexteCoach";

interface TemplateSummary {
  id: string;
  /** Repère VISUEL déjà résolu depuis le programme parent actuel. */
  marker: string;
  name: string;
}

interface NextTemplateSummary extends TemplateSummary {
  programName: string;
  programType: string;
  position: number;
  total: number;
}

interface ProgrammeSummary {
  id: string;
  nom: string;
  actif: boolean;
}

export function SessionHub({
  consultation,
  blockName,
  programmes,
  selectedProgrammeId,
  next,
  defaultGymId,
  templates,
  current,
}: {
  /** Le nom du programme AFFICHÉ — celui dont les séances sont listées. */
  consultation?: boolean;
  blockName: string | null;
  programmes: ProgrammeSummary[];
  selectedProgrammeId: string | null;
  /** La prochaine séance de la ROTATION, indépendante du programme affiché. */
  next: NextTemplateSummary | null;
  defaultGymId: string;
  templates: TemplateSummary[];
  current: { sessionId: string; templateId: string; gymId: string | null } | null;
}) {
  const { ouvrir } = useCoach();
  const currentUrl = current
    ? `/sessions/new/${current.templateId}?${new URLSearchParams({
        sessionId: current.sessionId,
        ...(current.gymId ? { gymId: current.gymId } : {}),
      })}`
    : null;

  return (
    <main className="min-h-dvh bg-papier px-5 pb-28 pt-5 text-encre">
      <DeclarerContexte ecran="programme" />

      <header className="mb-[22px]">
        <h1 className="titre-page">Séances</h1>
        <p className="sous-titre-page">{blockName ?? "Choisis ta séance, ou compose-la."}</p>
      </header>
      <div className="mb-5">
        <SelecteurPratique pratique="salle" origine={consultation ? "programme-salle" : undefined} />
      </div>

      {/* Le programme s'affiche ici sans devenir actif : consulter les séances
          d'un autre programme ne doit pas détourner la rotation. Chaque tuile
          dit donc son état — actif, sélectionné ou simplement enregistré — et
          la sélection vit dans l'URL, donc elle se retrouve au retour. */}
      {programmes.length > 1 && (
        <nav
          aria-label="Choisir un programme"
          className="mb-5 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {programmes.map((programme) => {
            const selectionne = programme.id === selectedProgrammeId;
            const description = selectionne
              ? (programme.actif ? "Actif · ses séances" : "Sélectionné · rotation inchangée")
              : (programme.actif ? "Programme actif" : "Programme enregistré");
            return (
              <Link
                key={programme.id}
                href={`/sessions/new?programme=${programme.id}`}
                prefetch={false}
                aria-current={selectionne ? "true" : undefined}
                className={`flex min-w-[10.5rem] shrink-0 flex-col gap-0.5 rounded-2xl border p-3 transition-colors ${
                  selectionne ? "border-accentue-bord bg-accentue-fond" : "border-filet bg-carte"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-medium text-encre">
                  <span className="truncate">{programme.nom}</span>
                  {programme.actif && <Check className="size-3.5 shrink-0 text-gain" aria-hidden />}
                </span>
                <span className="text-xs text-encre-3">{description}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {currentUrl ? (
        <section className="surface surface-lisere home-session mb-6">
          <p className="surtitre"><Barbell size={18} strokeWidth={1.7} aria-hidden />Séance en cours</p>
          <h2 className="affiche">On reprend ?</h2>
          <p className="home-session-meta">Exactement où tu en étais.</p>
          <Link href={currentUrl} className="geste">
            Reprendre la séance <ArrowRight size={18} aria-hidden />
          </Link>
        </section>
      ) : next ? (
        <section className="surface surface-lisere home-session mb-6">
          <p className="surtitre"><Barbell size={18} strokeWidth={1.7} aria-hidden />Prochaine séance</p>
          <h2 className="affiche" data-long={next.name.length > 16}>{next.name}</h2>
          <p className="home-session-meta">
            {next.programType === "libre"
              ? "Séance libre"
              : `${next.programName} · séance ${next.position}/${next.total}`}
          </p>
          <Link href={`/sessions/new/${next.id}?gymId=${defaultGymId}`} prefetch={false} className="geste">
            Commencer <ArrowRight size={18} aria-hidden />
          </Link>
        </section>
      ) : (
        <section className="surface mb-6 p-5">
          <Barbell className="mb-3 text-encre-3" aria-hidden />
          <h2 className="titre-section">Aucune séance n&apos;est encore prévue.</h2>
          <p className="mt-1 text-sm text-encre-2">Construis celle qui correspond à ton envie du jour.</p>
        </section>
      )}

      {templates.length > 0 && (
        <section className="mb-8" aria-labelledby="programmed-sessions">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="programmed-sessions" className="titre-section">Toutes les séances</h2>
            <Link href="/programme" className="-my-3 py-3 text-sm font-medium text-accentue">Gérer</Link>
          </div>
          <div className="space-y-2.5">
            {templates.map((template) => (
              <article
                key={template.id}
                className="surface flex min-h-16 items-center gap-2 py-2.5 pl-3 pr-2"
              >
                <Link
                  href={`/sessions/new/${template.id}/details`}
                  prefetch={false}
                  aria-label={`Voir le détail de ${template.name}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-encre"
                >
                  <span className="rang rang-l" data-eteint={next?.id !== template.id || undefined}>{template.marker}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{template.name}</span>
                    <span className={`block text-xs ${next?.id === template.id ? "text-accentue" : "text-encre-2"}`}>
                      {next?.id === template.id ? "Prochaine dans la rotation" : "Dans la rotation"}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-encre-3" aria-hidden />
                </Link>
                <Link
                  href={`/sessions/compose?source=${template.id}`}
                  prefetch={false}
                  aria-label={`Dupliquer ${template.name}`}
                  onClick={(event) => event.stopPropagation()}
                  className="grid size-10 shrink-0 place-items-center rounded-full text-encre-3 hover:bg-papier-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-encre"
                >
                  <Copy className="size-4" aria-hidden />
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="mb-8" aria-labelledby="composer">
        <h2 id="composer" className="titre-section mb-3">Une autre envie ?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/sessions/compose" className="surface surface-lisere flex min-h-16 items-center gap-3 px-3.5">
            <Plus className="size-5 shrink-0 text-accentue" aria-hidden />
            <span className="flex-1 text-[15px] font-semibold">Composer moi-même</span>
            <ChevronRight className="size-4 text-encre-3" aria-hidden />
          </Link>
          <button type="button" className="surface surface-coach flex min-h-16 items-center gap-3 px-3.5 text-left" onClick={() => ouvrir("construire_seance")}>
            <Eclats className="size-5 shrink-0 text-coach" aria-hidden />
            <span className="flex-1 text-[15px] font-semibold">Demander au Coach</span>
            <ChevronRight className="size-4 text-encre-3" aria-hidden />
          </button>
        </div>
      </section>

      {/* Un programme sans séance se dit : une section absente se lirait comme
          une page qui n'a rien chargé. */}
      {templates.length === 0 && (
        <p className="rounded-2xl border border-filet bg-carte p-4 text-sm text-encre-3">
          {blockName ? `« ${blockName} » n'a encore aucune séance.` : "Aucune séance à afficher."}
        </p>
      )}
    </main>
  );
}

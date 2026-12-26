import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar, Dumbbell, Activity, TrendingDown, Eclats, ChevronRight } from "@/components/ui/icons";
import { AlertList } from "@/components/alerts/AlertList";
import { complementTableauDeBordMemoise, type ComplementTableauDeBord } from "@/services/tableau-de-bord";
import { phase, publier } from "@/lib/mesure/trace";
import { DetailsAccueil } from "./DetailsAccueil";
import { ActionsCoach } from "./ActionsCoach";

/**
 * Ce que l'accueil montre après coup.
 *
 * Alertes, séance de demain, débriefs, historique récent : une vingtaine de
 * requêtes qui pesaient sur le premier affichage sans jamais changer la
 * décision du moment. Rendu par le serveur derrière une limite de suspension,
 * ce bloc arrive dès qu'il est prêt — sans retenir le reste, et sans ajouter la
 * moindre requête depuis le navigateur.
 *
 * Rien ici n'a besoin du navigateur : l'historique passe par des liens dont le
 * préchargement est désactivé, afin que ces cartes secondaires ne lancent pas
 * de rendu serveur tant qu'elles ne sont pas ouvertes.
 */
export async function ComplementTableauDeBord({ userId }: { userId: string }) {
  let data: ComplementTableauDeBord;
  try {
    data = await phase("calcul", "complementTableauDeBord", () =>
      complementTableauDeBordMemoise(userId),
    );
  } catch {
    // Le chemin essentiel est déjà visible : une carte secondaire en panne ne
    // doit jamais transformer l'accueil en écran d'erreur ou en 504.
    publier("complement_indisponible");
    return (
      <p className="text-encre-3 text-sm" role="status">
        Les détails de l&apos;accueil sont momentanément indisponibles.
      </p>
    );
  }

  // La seconde borne du streaming. Comparée à « essentiel », elle dit combien
  // de temps le complément a retenu la réponse après le premier contenu.
  publier("complement");

  return <ObservationsAccueil data={data} />;
}

export function ObservationsAccueil({ data }: { data: ComplementTableauDeBord }) {
  const observations = data.alertesPreSeance.length + Number(!!data.precalcSession) + Number(!!data.weeklyDebrief);
  const attention = data.alertesPreSeance.some((a) => a.priority === "danger" || a.priority === "warning");
  return (
    <section className="home-noticed" aria-label="Le coach">
      <DetailsAccueil titre="Les observations du coach" className="surface surface-coach home-noticed-trigger" calme={observations === 0} apercu={<>
        <span className="home-noticed-icon"><Eclats size={19} aria-hidden /></span>
        <span>
          <strong>Coach · {observations > 0 ? `${observations} point${observations > 1 ? "s" : ""} à voir` : "Aucune observation"}</strong>
          <small>{attention ? "Un point demande ton attention" : observations > 0 ? "Ce qu’il prépare pour la suite" : "Tes séances récentes et ses conseils"}</small>
        </span>
        <ChevronRight size={20} aria-hidden />
      </>}>
        {observations === 0 && <p>Aucune nouvelle recommandation à afficher.</p>}

      {/* Alertes — le composant existait mais n'était monté nulle part. */}
      {data.alertesPreSeance.length > 0 && (
        <Card className="bg-carte border-filet">
          <CardHeader>
            <CardTitle className="text-encre-2 flex items-center gap-2">
              <TrendingDown className="w-4 h-4" />
              Alertes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AlertList alerts={data.alertesPreSeance} />
          </CardContent>
        </Card>
      )}

      {/* Precalc session preview */}
      {data.precalcSession && (
        <Card className="bg-carte border-filet">
          <CardHeader>
            <CardTitle className="text-encre-2 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Préparer la suite
            </CardTitle>
          </CardHeader>
          <CardContent>
            <details className="coach-preview">
              <summary>Ce que le coach a prévu</summary>
              <p className="text-encre-2 text-sm whitespace-pre-wrap">
                {data.precalcSession.contenu}
              </p>
            </details>
            <Link className="context-link" href="/programme" prefetch={false}>
              Voir la prochaine séance →
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Weekly debrief */}
      {data.weeklyDebrief && (
        <Card className="bg-carte border-filet">
          <CardHeader>
            <CardTitle className="text-encre-2 flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Débrief hebdomadaire
            </CardTitle>
          </CardHeader>
          <CardContent>
            <details className="cursor-pointer">
              <summary className="text-encre-2 text-sm font-medium">
                Semaine du {data.weeklyDebrief.weekStart}
              </summary>
              <p className="text-encre-2 text-sm mt-2 whitespace-pre-wrap">
                {data.weeklyDebrief.contenu}
              </p>
            </details>
          </CardContent>
        </Card>
      )}

      {/* Dernieres seances */}
      {data.recentSessions.length > 0 && (
        <Card className="bg-carte border-filet">
          <CardHeader>
            <CardTitle className="text-encre-2 flex items-center gap-2">
              <Dumbbell className="w-4 h-4" />
              Séances récentes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentSessions.map((s) => (
              <Link
                key={s.id}
                href={`/sessions/${s.id}?templateLettre=${encodeURIComponent(s.templateLettre || "")}&sessionDate=${encodeURIComponent(s.date)}`}
                prefetch={false}
                className="recent-session-story"
              >
                <div>
                  <p className="text-encre font-medium text-sm">
                    {s.templateNom || "Séance libre"}
                    {s.templateLettre && (
                      <span className="text-encre-3 ml-1">
                        ({s.templateLettre})
                      </span>
                    )}
                  </p>
                  <p className="text-encre-3 text-xs">
                    {new Date(`${s.date}T12:00:00`).toLocaleDateString(
                      "fr-FR",
                      { day: "numeric", month: "short" },
                    )}
                    {s.gymNom && ` — ${s.gymNom}`}
                  </p>
                </div>
                <div className="text-right">
                  {s.dureeMinutes != null && (
                    <p className="text-encre-2 text-sm">{s.dureeMinutes} min</p>
                  )}
                  {s.energieFin != null && (
                    <p className="text-encre-3 text-xs">
                      Énergie {s.energieFin}/10
                    </p>
                  )}
                </div>
                <span className="recent-session-link">Voir mon analyse ↗</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
        <ActionsCoach />
      </DetailsAccueil>
    </section>
  );
}

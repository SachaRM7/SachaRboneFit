import Link from "next/link";
import { Activity, ArrowRight } from "@/components/ui/icons";
import { profilStreet } from "@/services/street";

export async function CarteStreet({ userId }: { userId: string }) {
  const { view } = await profilStreet(userId);
  const jour = (new Date(view.date).getUTCDay() + 6) % 7;
  const plan = view.plans[jour]!;
  const titre = view.resume ? "Séance en cours"
    : !view.active ? "From Zero to Hero"
    : view.stop ? "Récupération" : plan.title;
  const detail = view.stop ? "Mets l’effort en pause et vérifie ton bilan du jour."
    : !view.active ? "Au poids du corps, chez toi ou en extérieur."
    : view.resume || !plan.items.length ? view.phase
    : `${plan.items.length} exercice${plan.items.length > 1 ? "s" : ""} · ${plan.min} min`;
  const action = view.resume ? "Reprendre ma séance"
    : !view.active ? "Découvrir le programme"
    : view.stop || !plan.items.length ? "Voir ma semaine" : "Voir ma séance";

  return (
    <section className="home-session" aria-labelledby="titre-street">
      <div className="home-session-top">
        <p className="home-eyebrow">{view.active ? `From Zero to Hero · Semaine ${view.week}` : "Street Workout"}</p>
        <Activity aria-hidden size={20} />
      </div>
      <h2 id="titre-street">{titre}</h2>
      <p className="home-session-meta">{detail}</p>
      <Link className="home-start" href={view.resume ?? "/sessions/new"} prefetch={false}>
        {action} <ArrowRight size={20} aria-hidden />
      </Link>
    </section>
  );
}

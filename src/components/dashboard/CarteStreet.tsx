import Link from "next/link";
import { ArrowRight, Portique } from "@/components/ui/icons";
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
    <section className="surface surface-lisere home-session" aria-labelledby="titre-street">
      <p className="surtitre"><Portique size={17} aria-hidden />{view.active ? `From Zero to Hero · Semaine ${view.week}` : "Street Workout"}</p>
      <h2 id="titre-street" className="affiche" data-long={titre.length > 16}>{titre}</h2>
      <p className="home-session-meta">{detail}</p>
      <Link className="geste" href={view.resume ?? "/sessions/new"} prefetch={false}>
        {action} <ArrowRight size={18} aria-hidden />
      </Link>
    </section>
  );
}

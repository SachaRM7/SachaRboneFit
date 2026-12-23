import Link from "next/link";
import { redirect } from "next/navigation";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { CreditMoveKit } from "@/components/exercises/movekit/MoveKit";
import { Search } from "@/components/ui/icons";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import {
  apercuMoveKit,
  BASE_MOVEKIT,
  chercherMoveKit,
  MATERIELS_MOVEKIT,
  MUSCLES_MOVEKIT,
} from "@/lib/movekit";

const PAR_PAGE = 48;
const texte = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : "";

export default async function MoveKitPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await getAuthenticatedUserId())) redirect("/login");
  const params = await searchParams;
  const q = texte(params.q);
  const muscle = texte(params.muscle);
  const materiel = texte(params.materiel);
  const resultats = chercherMoveKit({ q, muscle, materiel });
  const demandes = Number.parseInt(texte(params.n), 10);
  const n = Math.min(
    Number.isFinite(demandes) ? Math.max(demandes, PAR_PAGE) : PAR_PAGE,
    resultats.length,
  );
  const suite = new URLSearchParams({
    q,
    muscle,
    materiel,
    n: String(n + PAR_PAGE),
  });

  return (
    <div className="px-4 pb-8">
      <EnTeteSecondaire
        titre="Bibliothèque MoveKit"
        vers="/exercises"
        libelleRetour="Retour à la banque d’exercices"
      />
      <p className="pb-4 text-sm text-encre-2">
        {BASE_MOVEKIT.length} mouvements à explorer, en français.
      </p>
      <form className="mb-5 space-y-3" role="search">
        <div className="library-search !mx-0 !mb-0">
          <Search size={20} aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Rechercher un mouvement"
            placeholder="Un mouvement, un muscle, un matériel…"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["muscle", "Muscle", muscle, MUSCLES_MOVEKIT],
              ["materiel", "Matériel", materiel, MATERIELS_MOVEKIT],
            ] as const
          ).map(([nom, libelle, valeur, options]) => (
            <label key={nom} className="text-xs text-encre-3">
              {libelle}
              <select
                name={nom}
                defaultValue={valeur}
                className="mt-1 block min-h-11 w-full rounded-xl border border-filet bg-carte px-3 text-sm text-encre"
              >
                <option value="">Tous</option>
                {options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button className="min-h-11 w-full rounded-xl bg-encre px-4 text-sm font-semibold text-papier">
          Rechercher
        </button>
      </form>
      <p className="mb-3 text-sm text-encre-3" role="status">
        {resultats.length === 0
          ? "Aucun mouvement trouvé. Essaie un autre mot ou retire un filtre."
          : `${resultats.length} mouvement${resultats.length > 1 ? "s" : ""}`}
      </p>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {resultats.slice(0, n).map((e) => {
          const apercu = apercuMoveKit(e.slug);
          return (
            <li key={e.slug}>
              <Link
                href={`/exercises/movekit/${e.slug}`}
                prefetch={false}
                className="block h-full overflow-hidden rounded-xl border border-filet bg-carte"
              >
                {apercu && (
                  // Lue chez MoveKit : la passer par next/image en ferait une copie.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={apercu.image}
                    alt=""
                    loading="lazy"
                    className="aspect-video w-full bg-papier-2 object-cover"
                  />
                )}
                <span className="block p-3">
                  <strong className="block text-sm text-encre">{e.nom}</strong>
                  <span className="mt-1 block text-xs text-encre-3">
                    {e.muscles.join(", ")} · {e.materiel.join(", ")}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {n < resultats.length && (
        <Link
          href={`/exercises/movekit?${suite}`}
          scroll={false}
          prefetch={false}
          className="mt-4 flex min-h-11 items-center justify-center rounded-xl border border-filet text-sm font-semibold text-encre"
        >
          Voir plus ({resultats.length - n} restants)
        </Link>
      )}
      <div className="mt-6">
        <CreditMoveKit />
      </div>
    </div>
  );
}

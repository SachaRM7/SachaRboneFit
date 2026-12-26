import Link from "next/link";
import { redirect } from "next/navigation";
import { CreditMoveKit } from "@/components/exercises/three/CreditMoveKit";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { Search } from "@/components/ui/icons";
import { en3d, vignette3d } from "@/lib/exercises-3d";
import { chercherMoveKit, MATERIELS_MOVEKIT, MUSCLES_MOVEKIT } from "@/lib/movekit";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";

const PAR_PAGE = 48;
const texte = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function Bibliotheque3DPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await getAuthenticatedUserId())) redirect("/login");
  const params = await searchParams;
  const q = texte(params.q), muscle = texte(params.muscle), materiel = texte(params.materiel);
  const resultats = chercherMoveKit({ q, muscle, materiel }).filter((e) => en3d(e.slug));
  const demandes = Number.parseInt(texte(params.n), 10);
  const n = Math.min(Number.isFinite(demandes) ? Math.max(demandes, PAR_PAGE) : PAR_PAGE, resultats.length);
  const suite = new URLSearchParams({ q, muscle, materiel, n: String(n + PAR_PAGE) });

  return (
    <div className="px-5 pb-8">
      <EnTeteSecondaire titre="Exercices en 3D" vers="/exercises" libelleRetour="Retour à la banque d’exercices" />
      <p className="pb-4 text-sm text-encre-2">Tourne autour du geste, règle la charge et compare-toi aux erreurs fréquentes.</p>
      <form className="mb-5 space-y-3" role="search">
        <div className="library-search !mx-0 !mb-0">
          <Search size={20} aria-hidden />
          <input type="search" name="q" defaultValue={q} aria-label="Rechercher un mouvement" placeholder="Un mouvement, un muscle, un matériel…" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {([["muscle", "Muscle", muscle, MUSCLES_MOVEKIT], ["materiel", "Matériel", materiel, MATERIELS_MOVEKIT]] as const).map(([nom, libelle, valeur, options]) => (
            <label key={nom} className="text-xs text-encre-3">
              {libelle}
              <select name={nom} defaultValue={valeur} className="mt-1 block min-h-11 w-full rounded-xl border border-filet bg-carte px-3 text-sm text-encre">
                <option value="">Tous</option>
                {options.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>
        <button className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Rechercher</button>
      </form>
      <p className="mb-3 text-sm text-encre-3" role="status">
        {resultats.length === 0 ? "Aucun mouvement trouvé. Essaie un autre mot ou retire un filtre." : `${resultats.length} mouvement${resultats.length > 1 ? "s" : ""}`}
      </p>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {resultats.slice(0, n).map((e) => (
          <li key={e.slug}>
            <Link href={`/exercises/3d/${e.slug}`} prefetch={false} className="block h-full overflow-hidden rounded-xl border border-filet bg-carte">
              {/* Déjà à la bonne taille et au bon format : rien à optimiser. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vignette3d(e.slug)} alt="" loading="lazy" width={320} height={240} className="aspect-[4/3] w-full bg-[#15181f] object-cover" />
              <span className="block p-3">
                <strong className="block text-sm text-encre">{e.nom}</strong>
                <span className="mt-1 block text-xs text-encre-3">{e.muscles.join(", ")} · {e.materiel.join(", ")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {n < resultats.length && (
        <Link href={`/exercises/3d?${suite}`} scroll={false} prefetch={false} className="mt-4 flex min-h-11 items-center justify-center rounded-xl border border-filet text-sm font-semibold text-encre">
          Voir plus ({resultats.length - n} restants)
        </Link>
      )}
      <div className="mt-6"><CreditMoveKit /></div>
    </div>
  );
}

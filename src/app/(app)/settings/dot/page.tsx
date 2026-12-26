import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { dotGrants, dotActions } from "@/db/schema";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { issuer } from "@/lib/dot/oauth";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
async function revoke(form: FormData) {
  "use server";
  const uid = await getAuthenticatedUserId();
  if (!uid) redirect("/login");
  await db
    .update(dotGrants)
    .set({ revoked: true, refreshHash: null, accessHash: null, codeHash: null })
    .where(
      and(eq(dotGrants.userId, uid), eq(dotGrants.id, String(form.get("id")))),
    );
  revalidatePath("/settings/dot");
}
export default async function Connections() {
  const uid = await getAuthenticatedUserId();
  if (!uid) redirect("/login");
  const grants = await db.query.dotGrants.findMany({
    where: and(eq(dotGrants.userId, uid), eq(dotGrants.revoked, false)),
  });
  const actions = await db.query.dotActions.findMany({
    where: eq(dotActions.userId, uid),
    orderBy: desc(dotActions.date),
    limit: 25,
  });
  return (
    <section className="px-5 py-4 space-y-4">
      <EnTeteSecondaire titre="Mon Dot" vers="/settings" />
      <p>
        {issuer()
          ? issuer() + "/mcp"
          : "La connexion distante n’est pas encore configurée."}
      </p>
      {grants.length === 0 && <p>Aucun accès accordé.</p>}
      {grants.map((g) => (
        <form
          action={revoke}
          key={g.id}
          className="space-y-3 rounded-2xl bg-carte p-4"
        >
          <strong>{new URL(g.callback).hostname}</strong>
          <p>
            {g.scope.includes("fit.write")
              ? "Lecture et écriture"
              : "Lecture seule"}{" "}
            ·{" "}
            {g.renewUntil < new Date().getTime()
              ? "Expiré"
              : g.accessHash
                ? "Autorisé"
                : "En attente"}
          </p>
          <input type="hidden" name="id" value={g.id} />
          <button className="bg-papier-2 rounded-xl p-3">
            Révoquer l’accès
          </button>
        </form>
      ))}
      <h2 className="font-bold">Activité récente</h2>
      {actions.map((a) => (
        <p key={a.id}>
          {a.date.toLocaleString("fr-FR")} · {a.outil} · {a.statut}
        </p>
      ))}
    </section>
  );
}

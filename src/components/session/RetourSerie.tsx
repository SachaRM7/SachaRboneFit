"use client";
import { useState } from "react";
import type { setLogs } from "@/db/schema";
export function RetourSerie({
  serie,
}: {
  serie: Pick<typeof setLogs.$inferSelect, "id" | "rpeEffectif" | "retour">;
}) {
  const [alerte, setAlerte] = useState(serie.retour?.pain);
  const [saved, recorded] = useState(!!serie.retour);
  const [message, setMessage] = useState("");
  return (
    <details className="text-sm text-encre-2">
      <summary className="cursor-pointer py-3">
        Technique et ressenti {saved ? "· renseignés" : ""}
      </summary>
      {alerte && (
        <p role="alert">
          Arrête ce mouvement. Évite de le reprendre si la douleur persiste et
          demande un avis professionnel.
        </p>
      )}
      <form
        className="grid gap-3 pb-3"
        onSubmit={async (ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          if (!["quality", "rir", "rpe", "pain"].some((key) => f.get(key))) {
            setMessage("Choisis au moins un ressenti.");
            return;
          }
          const ok = await fetch("/api/street", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "retour",
              id: serie.id,
              quality: f.get("quality") || undefined,
              rir: f.get("rir") ? Number(f.get("rir")) : undefined,
              rpe: f.get("rpe") ? Number(f.get("rpe")) : undefined,
              pain: f.get("pain") ? f.get("pain") === "oui" : undefined,
            }),
          })
            .then((r) => r.ok)
            .catch(() => false);
          if (ok) recorded(true);
          setMessage(ok ? "Ressenti enregistré" : "Échec de l’enregistrement");
        }}
      >
        <select
          aria-label="Technique"
          className="p-3 bg-papier-2 rounded-xl"
          name="quality"
          defaultValue={serie.retour?.quality ?? ""}
        >
          <option value="">Technique</option>
          <option>Propre</option>
          <option>À revoir</option>
          <option>Dégradée</option>
        </select>
        <label>
          Répétitions en réserve{" "}
          <input
            className="p-3 w-20"
            name="rir"
            type="number"
            min="0"
            max="20"
            defaultValue={serie.retour?.rir}
          />
        </label>
        <label>
          Effort sur 10{" "}
          <input
            className="p-3 w-20"
            name="rpe"
            type="number"
            min="1"
            max="10"
            step=".5"
            defaultValue={serie.rpeEffectif ?? ""}
          />
        </label>
        <select
          className="p-3 bg-papier-2 rounded-xl"
          name="pain"
          aria-label="Douleur"
          defaultValue={
            serie.retour?.pain != null
              ? serie.retour.pain
                ? "oui"
                : "non"
              : ""
          }
          onChange={(e) => setAlerte(e.target.value === "oui")}
        >
          <option value="">Douleur ressentie ?</option>
          <option value="non">Aucune douleur</option>
          <option value="oui">Douleur</option>
        </select>
        <button className="rounded-xl p-3 bg-papier-2">Enregistrer</button>
        <span role="status">{message}</span>
      </form>
    </details>
  );
}

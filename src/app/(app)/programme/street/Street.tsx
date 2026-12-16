"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gear } from "@/lib/street/catalog";
import { checks, goals } from "@/lib/street/adaptive/rules";
import type { profilStreet } from "@/services/street";
import { useSessionStore } from "@/stores/sessionStore";
type View = Awaited<ReturnType<typeof profilStreet>>["view"];
// PostgreSQL jsonb ne conserve pas l’ordre des clés du formulaire.
function comparable(value: View["prefs"]) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  );
}
export function Street({ view: v }: { view: View }) {
  const router = useRouter();
  const [day, pick] = useState((new Date(v.date).getUTCDay() + 6) % 7);
  const [prefs, edit] = useState(v.prefs);
  const [gymId, place] = useState(v.lieux[0]?.id);
  const [filter, search] = useState("");
  const [free, select] = useState<number[]>([]);
  const [rounds, tours] = useState(1);
  const [busy, wait] = useState(false),
    [message, notify] = useState("");
  const p = v.plans[day]!;
  const active = useSessionStore((s) => s.active);
  async function send(body: object) {
    wait(true);
    notify("");
    try {
      const res = await fetch("/api/street", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const val = await res.json();
      if (!res.ok) throw Error(val.error || "Action refusée");
      if (val.url) {
        router.push(val.url);
        return;
      }
      notify("Enregistré");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Connexion indisponible");
    } finally {
      wait(false);
    }
  }
  const save = () => send({ type: "choisir", preferences: prefs });
  const start = (libre?: number[]) =>
    send({
      type: "ouvrir",
      plan: {
        day,
        gymId,
        libre,
        tours: libre && rounds > 1 ? rounds : undefined,
      },
    });
  const dirty = comparable(v.prefs) !== comparable(prefs);
  const progress = v.progress;
  const blocked = busy || !v.active || dirty || v.stop || !!active;
  return (
    <>
      <div className="sw-hero">
        <small>From Zero to Hero · Semaine {v.week}</small>
        <h2>{v.phase}</h2>
        <div className="sw-line">
          <div
            style={{
              width:
                Math.min(100, (100 * progress.days) / (progress.needed ?? 1)) +
                "%",
            }}
          />
        </div>
        <div className="sw-row">
          <span>
            {progress.days} / {progress.needed} jours validés
          </span>
          <span>{v.feu ? "Récupération · " + v.feu : "Bilan à compléter"}</span>
        </div>
        {!v.active ? (
          <button className="sw-primary" disabled={busy} onClick={save}>
            Choisir ce programme
          </button>
        ) : (
          <details>
            <summary>Ma progression</summary>
            <p>
              Pour avancer, valide chaque objectif sur plusieurs jours avec une
              technique propre, sans douleur et avec au moins deux répétitions
              en réserve. Complète ton ressenti depuis l’historique.
            </p>
            {progress.qualified && (
              <button
                className="sw-primary"
                onClick={() =>
                  send({ type: "niveau", stage: v.stage, delta: 1 })
                }
              >
                Accepter la phase suivante
              </button>
            )}
            {v.stage > 0 && (
              <button
                className="sw-primary"
                onClick={() =>
                  send({ type: "niveau", stage: v.stage, delta: -1 })
                }
              >
                Revenir à la phase précédente
              </button>
            )}
          </details>
        )}
      </div>
      <div className="sw-days">
        {["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map((label, i) => (
          <button key={i} aria-pressed={i === day} onClick={() => pick(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sw-block">
        <div className="sw-row">
          <h3>{p.title}</h3>
          {p.min > 0 && <span>{p.min} min</span>}
        </div>
        <p>{p.why}</p>
        {p.warm > 0 && <p>Échauffement · {p.warm / 60} min</p>}
        {p.items.map((it) => (
          <div key={it.eid} className="sw-row sw-move">
            <strong>{v.library.find((r) => r.id === it.eid)?.name}</strong>
            <span>
              {it.sets} × {it.label}
            </span>
            {it.maintien && (
              <p>{it.maintien} · Annulable dans Caméra en direct → Rapports.</p>
            )}
          </div>
        ))}
        {p.cycles && <p>{p.cycles} tours en alternance</p>}
        {v.lieux.length > 0 && (
          <label className="mt-4">
            Lieu
            <select value={gymId} onChange={(e) => place(e.target.value)}>
              {v.lieux.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom}
                </option>
              ))}
            </select>
          </label>
        )}
        {v.resume &&
        (!active || v.resume.endsWith("&sessionId=" + active.id)) ? (
          <Link className="action" href={v.resume}>
            Reprendre la séance
          </Link>
        ) : active ? (
          <p>Termine d’abord la séance en cours.</p>
        ) : v.active && p.items.length > 0 ? (
          <button
            className="sw-primary"
            disabled={blocked}
            onClick={() => start()}
          >
            Commencer la séance
          </button>
        ) : null}
        <span role="status">{message}</span>
      </div>
      <details className="sw-block">
        <summary>Matériel et préférences</summary>
        <label>
          Objectif
          <select
            value={prefs.goal ?? ""}
            onChange={(e) =>
              edit({
                ...prefs,
                goal: (e.target.value as typeof prefs.goal) || undefined,
              })
            }
          >
            <option value="">Équilibré</option>
            {Object.entries(goals)
              .filter(([k]) => k !== "R")
              .map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
          </select>
        </label>
        <label>
          Temps disponible
          <select
            value={prefs.minutes ?? 40}
            onChange={(e) => edit({ ...prefs, minutes: +e.target.value })}
          >
            {[10, 15, 20, 30, 40, 50, 60, 90].map((t) => (
              <option key={t} value={t}>
                {t} min
              </option>
            ))}
          </select>
        </label>
        <p>
          Déclare uniquement le matériel disponible et vérifié pour ce lieu.
        </p>
        {Object.entries(gear).map(([k, l]) => {
          const item = prefs.inventory?.[k];
          const set = (val: Partial<NonNullable<typeof item>>) =>
            edit({
              ...prefs,
              inventory: {
                ...prefs.inventory,
                [k]: { owned: true, safe: false, ...item, ...val },
              },
            });
          return (
            <div key={k}>
              <label>
                <input
                  type="checkbox"
                  checked={!!item?.owned}
                  onChange={(e) =>
                    set({ owned: e.target.checked, safe: false })
                  }
                />
                {l}
              </label>
              {item?.owned && (
                <div className="pl-5">
                  <label>
                    <input
                      type="checkbox"
                      checked={item.safe}
                      onChange={(e) => set({ safe: e.target.checked })}
                    />
                    Stabilité et état vérifiés
                  </label>
                  <label>
                    Capacité (kg)
                    <input
                      className="w-28"
                      type="number"
                      min="0"
                      value={item.capacity ?? ""}
                      onChange={(e) =>
                        set({ capacity: +e.target.value || undefined })
                      }
                    />
                  </label>
                  {["door", "bars", "tower", "rings"].includes(k) && (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!item.weighted}
                        onChange={(e) => set({ weighted: e.target.checked })}
                      />
                      Compatible avec le lest
                    </label>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <details>
          <summary>Conditions techniques</summary>
          {Object.entries(checks).map(([k, l]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!prefs.checks?.[k]}
                onChange={(e) =>
                  edit({
                    ...prefs,
                    checks: { ...prefs.checks, [k]: e.target.checked },
                  })
                }
              />
              <span className="flex-1">{l}</span>
            </label>
          ))}
        </details>
        <label>
          <input
            type="checkbox"
            checked={!!prefs.advanced}
            onChange={(e) => edit({ ...prefs, advanced: e.target.checked })}
          />
          Envisager les variantes avancées
        </label>
        <button className="sw-primary" disabled={busy} onClick={save}>
          Enregistrer et recalculer
        </button>
        {message}
      </details>
      <details className="sw-block">
        <summary>{v.library.length} exercices · Séance libre</summary>
        <input
          type="search"
          placeholder="Rechercher un mouvement"
          value={filter}
          onChange={(e) => search(e.target.value)}
          className="my-3 w-full"
        />
        {free.length > 0 && (
          <div>
            <p>
              {free
                .map((id) => v.library.find((x) => x.id === id)?.name)
                .join(" · ")}
            </p>
            <label>
              Tours
              <select value={rounds} onChange={(e) => tours(+e.target.value)}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <button
              className="sw-primary"
              disabled={blocked || !!v.resume}
              onClick={() => start(free)}
            >
              Lancer {rounds === 1 ? "la séance libre" : "le circuit"}
            </button>
          </div>
        )}
        {v.library
          .filter((r) =>
            (r.name + " " + r.main + " " + r.family)
              .toLowerCase()
              .includes(filter.toLowerCase()),
          )
          .map((r) => (
            <details key={r.id}>
              <summary>
                {r.name}{" "}
                {r.reasons.length
                  ? "· prérequis"
                  : free.includes(r.id)
                    ? "✓"
                    : ""}
              </summary>
              <p>
                <b>{r.cue}</b>
              </p>
              <p>{r.start}</p>
              <ol className="list-decimal pl-5">
                {r.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <p>{r.breath}</p>
              <p>À éviter · {r.errors}</p>
              <p>{r.safety}</p>
              <p>
                Principaux · {r.main}
                <br />
                Secondaires · {r.secondary}
                <br />
                Stabilisateurs · {r.stabilizers}
              </p>
              {r.gates.length > 0 && <p>Étapes · {r.gates.join(" puis ")}</p>}
              <p>Alternatives · {r.alternatives.join(" · ")}</p>
              {r.reasons.length ? (
                <p>{r.reasons.join(" · ")}</p>
              ) : (
                <button
                  className="sw-primary"
                  onClick={() =>
                    select(
                      free.includes(r.id)
                        ? free.filter((i) => i !== r.id)
                        : [...free, r.id],
                    )
                  }
                >
                  {free.includes(r.id) ? "Retirer" : "Ajouter à ma séance"}
                </button>
              )}
            </details>
          ))}
      </details>
      <details className="sw-block">
        <summary>Nutrition du jour</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            send({
              type: "nutrition",
              kcal: Number(f.get("kcal")),
              proteines: Number(f.get("proteines")),
            });
          }}
        >
          <label>
            Énergie (kcal)
            <input
              type="number"
              name="kcal"
              min="0"
              required
              defaultValue={v.nutrition?.kcal}
            />
          </label>
          <label>
            Protéines (g)
            <input
              type="number"
              name="proteines"
              step=".1"
              min="0"
              required
              defaultValue={v.nutrition?.proteines}
            />
          </label>
          <button className="sw-primary">Enregistrer</button>
          {message}
        </form>
      </details>
    </>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { proposition, type Mesures } from "@/lib/video/signal";
import { version } from "@/lib/video/mesures";
import { analyser } from "@/lib/video/capture";
import { mesurer, familles, rapport, type Famille } from "@/lib/video/mesures";
import { dessiner, exporter, couches, type Couches } from "@/lib/video/export";
import {
  conserver,
  liste,
  ouvrir,
  supprimer,
  type Clip,
} from "@/lib/video/coffre";
type Session = {
  id: string;
  date: string;
  serie: string | null;
  numero: number | null;
  exercice?: number;
};
const initial: Couches = {
  angle: true,
  temps: true,
  compteur: true,
  squelette: true,
  trace: true,
  tempo: true,
  repere: false,
};
const human = (n: number | null, unit: string) =>
  n == null ? "Indisponible" : n + unit;
import { DirectAutonome } from "@/components/session/CameraDirecte";
export function Labo(props: Parameters<typeof Archives>[0]) {
  const [direct, changer] = useState(true);
  return (
    <>
      {direct ? <>
        <DirectAutonome />
        <button className="w-full" type="button" onClick={()=>changer(false)}>Vidéos et rapports enregistrés</button>
      </> : <>
        <button type="button" className="sw-primary" onClick={()=>changer(true)}>Retour au direct</button>
        <Archives {...props} />
      </>}
    </>
  );
}
function Archives({
  uid,
  options,
  sessions,
}: {
  uid: string;
  options: { id: number; nom: string }[];
  sessions: Session[];
}) {
  const [reports, update] = useState<
    {
      id: string;
      mouvement: Famille;
      createdAt: string;
      mesures: Mesures;
      version: string;
      partage: boolean;
      applique: boolean;
    }[]
  >([]);
  const refresh = useCallback(async () => {
    const req = await fetch("/api/technique", { cache: "no-store" });
    if (!req.ok) throw Error("Rapports Fit indisponibles.");
    const rows: typeof reports = await req.json();
    update(rows);
    return rows;
  }, []);
  useEffect(() => {
    refresh().catch(() =>
      message("Rapports Fit indisponibles. L’analyse locale reste disponible."),
    );
  }, [refresh]);
  async function action(input: object) {
    const req = await fetch("/api/technique", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!req.ok) throw Error("La modification du rapport Fit a échoué.");
    await refresh();
  }
  const video = useRef<HTMLVideoElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    cancel = useRef<AbortController | null>(null);
  const [id, exercise] = useState(20),
    [session, chooseSession] = useState(""),
    [serie, chooseSet] = useState("");
  const [clip, set] = useState<Clip>(),
    [url, source] = useState(""),
    [mp4, download] = useState("");
  const [layers, toggle] = useState(initial),
    [status, message] = useState(""),
    [busy, wait] = useState(false),
    [progress, tick] = useState(0);
  const [days, keep] = useState(7),
    [saved, entries] = useState<Awaited<ReturnType<typeof liste>>>([]);
  const [password, secret] = useState(""),
    [speed, rate] = useState(1);
  const spec = familles[id as Famille],
    a = clip?.analyse,
    report = a && rapport(a);
  const limited = report?.confidence === "insuffisante";
  useEffect(() => {
    liste(uid)
      .then(entries)
      .catch(() =>
        message("Stockage local indisponible. Garde la page ouverte."),
      );
    return () => cancel.current?.abort();
  }, [uid]);
  useEffect(() => {
    const u = clip?.file ? URL.createObjectURL(clip.file) : "";
    source(u);
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [clip?.file]);
  useEffect(
    () => () => {
      if (mp4) URL.revokeObjectURL(mp4);
    },
    [mp4],
  );
  useEffect(() => {
    const v = video.current,
      canvas = overlay.current;
    if (!v || !canvas || !a) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dessiner(ctx, a, v.currentTime, layers);
    };
    const run = () => {
      draw();
      if (!v.paused) frame = requestAnimationFrame(run);
    };
    v.addEventListener("play", run);
    v.addEventListener("seeked", draw);
    draw();
    return () => {
      cancelAnimationFrame(frame);
      v.removeEventListener("play", run);
      v.removeEventListener("seeked", draw);
    };
  }, [a, layers, url]);
  function load(c?: Clip) {
    set(c);
    download("");
    message("");
    rate(1);
    if (c) {
      exercise(c.exercice);
      chooseSession(c.session ?? "");
      chooseSet(c.serie ?? "");
    }
  }
  function input(file?: File) {
    if (!file) return;
    if (file.size > 128 * 1024 * 1024) {
      message("Choisis un extrait de moins de 128 Mo.");
      return;
    }
    load({
      id: crypto.randomUUID(),
      date: Date.now(),
      exercice: id as Famille,
      session: session || undefined,
      serie: serie || undefined,
      file,
    });
  }
  async function job(fn: (signal: AbortSignal) => Promise<void>) {
    wait(true);
    tick(0);
    message("");
    const c = new AbortController();
    cancel.current = c;
    try {
      await fn(c.signal);
    } catch (e) {
      message(
        c.signal.aborted
          ? "Opération annulée."
          : e instanceof Error
            ? e.message
            : "Opération impossible.",
      );
    } finally {
      cancel.current = null;
      wait(false);
    }
  }
  const unique = [...new Map(sessions.map((s) => [s.id, s])).values()];
  const rows = sessions.filter(
    (s) => s.id === session && s.exercice === id && s.serie,
  );
  return (
    <>
      <div className="sw-hero">
        <small>Laboratoire · Vidéo</small>
        <h2>Observer mon geste</h2>
        <span>
          Analyse locale. Aucun envoi de vidéo. Jusqu’à 2 minutes et 128 Mo.
        </span>
      </div>
      <div className="sw-block">
        <label>
          Mouvement
          <select
            className="w-full"
            disabled={busy || !!clip}
            value={id}
            onChange={(e) => {
              exercise(+e.target.value);
              chooseSet("");
            }}
          >
            {options.map((x) => (
              <option value={x.id} key={x.id}>
                {x.nom}
              </option>
            ))}
          </select>
        </label>
        {!spec ? (
          <p>Analyse technique automatique non disponible pour cet exercice.</p>
        ) : (
          <>
            <p>
              {spec.camera} Filme une seule personne, sans coupe ni déplacement
              du téléphone.
            </p>
            <label>
              Séance
              <select
                disabled={busy || !!clip}
                value={session}
                onChange={(e) => {
                  chooseSession(e.target.value);
                  chooseSet("");
                }}
              >
                <option value="">Sans association</option>
                {unique.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.date} · {x.id.slice(0, 6)}
                  </option>
                ))}
              </select>
            </label>
            {session && (
              <label>
                Série
                <select
                  disabled={busy || !!clip}
                  value={serie}
                  onChange={(e) => chooseSet(e.target.value)}
                >
                  <option value="">Séance entière</option>
                  {rows.map((s) => (
                    <option value={s.serie!} key={s.serie}>
                      Série {s.numero}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!clip && (
              <div className="sw-row mt-4">
                <label className="relative rounded-2xl bg-papier-2 px-4 py-3">
                  Importer une vidéo
                  <input type="file" className="absolute inset-0 w-full opacity-0" accept="video/*"
                    onChange={(e) => input(e.target.files?.[0])} />
                </label>
              </div>
            )}
          </>
        )}
      </div>
      {clip && (
        <div className="sw-block">
          <div className="relative">
            <video
              className="w-full rounded-xl block"
              ref={video}
              playsInline
              muted
              controls={!busy}
              src={url || undefined}
              preload="auto"
              onError={() => message("Vidéo illisible. Essaie un MP4 H.264.")}
            />
            {a && !limited && (
              <canvas
                width={a.width}
                height={a.height}
                ref={overlay}
                className="absolute inset-0 pointer-events-none w-full h-full"
              />
            )}
          </div>
          <div className="sw-row my-2">
            {[0.25, 0.5, 1].map((n) => (
              <button
                disabled={busy}
                key={n}
                aria-pressed={speed === n}
                onClick={() => {
                  rate(n);
                  if (video.current) video.current.playbackRate = n;
                }}
              >
                {String(n).replace(".", ",")} ×
              </button>
            ))}
          </div>
          {!a && (
            <button
              disabled={busy}
              className="sw-primary"
              onClick={() =>
                job(async (signal) => {
                  const v = video.current!;
                  const frames = await analyser(v, tick, signal);
                  signal.throwIfAborted();
                  set({
                    ...clip,
                    analyse: mesurer(
                      frames,
                      clip.exercice,
                      v.videoWidth,
                      v.videoHeight,
                    ),
                  });
                })
              }
            >
              Analyser sur cet appareil
            </button>
          )}
          {busy && (
            <div className="sw-row">
              <progress value={progress} />
              <button onClick={() => cancel.current?.abort()}>Annuler</button>
            </div>
          )}
          {a && report && (
            <>
              <h3>Rapport technique</h3>
              <p>
                Détection · {a.valid} images exploitables sur {a.frames.length}.
                Qualité {report.confidence}.
              </p>
              <p>Cycles complets · {human(report.repetitions, "")}</p>
              <p>
                La qualité indique la visibilité du corps. Les angles restent
                des estimations 2D et peuvent varier selon le navigateur.
                Pour comparer deux prises, garde le même appareil, le même
                navigateur et le même cadrage.
              </p>
              {!limited && (
                <>
                  <div className="sw-row">
                    {(Object.keys(couches) as (keyof Couches)[])
                      .filter((k) => k !== "repere" || id === 20)
                      .map((k) => (
                        <button
                          key={k}
                          disabled={busy}
                          aria-pressed={layers[k]}
                          onClick={() => {
                            download("");
                            toggle({ ...layers, [k]: !layers[k] });
                          }}
                        >
                          {couches[k]}
                        </button>
                      ))}
                  </div>
                  <p>
                    {spec.articulation} · {report.angleMin}° à {report.angleMax}
                    ° apparents
                  </p>
                  <p>
                    Amplitude moyenne · {human(report.amplitude, "°")}
                    <br />
                    Écart entre amplitudes · {human(report.ecart, "°")}
                    <br />
                    Variation des durées · {human(report.coefficient, " %")}
                  </p>
                  <p>
                    Déplacement horizontal visible ·{" "}
                    {human(report.stability, " % du cadre")}. Ce déplacement ne
                    mesure pas l’équilibre.
                  </p>
                  {id === 20 && (
                    <p>
                      Angle moyen épaule–hanche–cheville ·{" "}
                      {human(report.alignment, "°")}
                    </p>
                  )}
                  <p>
                    Écart moyen gauche–droite · {human(report.asymmetry, "°")}
                  </p>
                  {a.reps.length > 0 && (
                    <details open>
                      <summary>Comparer les cycles</summary>
                      <p>
                        Temps avant et après la flexion maximale visible. Les
                        pauses sont incluses.
                      </p>
                      {a.reps.map((r, i) => (
                        <button
                          className="w-full my-1"
                          key={r.start}
                          disabled={busy}
                          onClick={() => {
                            const v = video.current!;
                            v.currentTime = r.start;
                            v.pause();
                            v.playbackRate = speed;
                          }}
                        >
                          {i + 1} · {r.start} s · {r.flexion} + {r.extension} s
                          · {r.amplitude}°{" "}
                          {i === report.representative ? "· repère" : ""}
                        </button>
                      ))}
                    </details>
                  )}
                </>
              )}
              {!limited && !reports.some((r) => r.id === clip.id) && (
                <details>
                  <summary>Conserver les mesures dans Fit</summary>
                  <p>
                    Envoie uniquement les mesures, le mouvement, la version des
                    règles et les associations choisies. Aucun fichier ni point
                    anatomique. Conservation dans ton profil jusqu’à
                    suppression. Ton Dot n’y a pas accès par défaut.
                  </p>
                  <button
                    className="sw-primary"
                    disabled={busy}
                    onClick={() =>
                      job(async () => {
                        const {
                          confidence,
                          repetitions,
                          coefficient,
                          amplitude,
                          ecart,
                        } = report;
                        await action({
                          type: "ajouter",
                          id: clip.id,
                          session: clip.session,
                          serie: clip.serie,
                          mouvement: id,
                          version: a.version,
                          mesures: {
                            confidence,
                            repetitions,
                            coefficient,
                            amplitude,
                            ecart,
                            coverage: a.coverage,
                          },
                        });
                        message("Mesures ajoutées au profil.");
                      })
                    }
                  >
                    Ajouter les mesures à mon profil
                  </button>
                </details>
              )}
              {report.corrections.length > 0 ? (
                <>
                  <h3>Points à revoir</h3>
                  {report.corrections.map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                </>
              ) : (
                <p>Aucune correction étayée par ces mesures.</p>
              )}
              <details>
                <summary>Limites et méthode</summary>
                <p>
                  {a.version} · 10 images par seconde. Angles projetés en 2D. Un
                  cycle doit franchir {spec.haut}° puis {spec.bas}° et revenir à{" "}
                  {spec.haut}°. Les pertes de suivi interrompent le comptage. Le
                  point de repère est le cycle le plus proche de la durée
                  moyenne.
                </p>
                <p>
                  Les occultations, la perspective et les proportions
                  influencent les estimations. Aucune mesure de force
                  articulaire, d’activation musculaire ou de risque médical.
                </p>
              </details>
              {!limited &&
                (mp4 ? (
                  <a className="action" download="Fit-analyse.mp4" href={mp4}>
                    Télécharger le MP4
                  </a>
                ) : (
                  <button
                    className="sw-primary"
                    disabled={busy}
                    onClick={() =>
                      job(async (signal) => {
                        const blob = await exporter(
                          video.current!,
                          a,
                          layers,
                          tick,
                          signal,
                        );
                        download(URL.createObjectURL(blob));
                      })
                    }
                  >
                    Exporter en MP4 annoté · sans son
                  </button>
                ))}
            </>
          )}
          <button
            disabled={busy}
            onClick={() => {
              secret("");
              load();
            }}
          >
            Fermer et vider la mémoire
          </button>
        </div>
      )}
      <div className="sw-block">
        <h3>Coffre de cet appareil</h3>
        <p>
          Sans sauvegarde, le fichier local disparaît à la fermeture de cette
          page. Les copies chiffrées expirées sont purgées à la prochaine
          ouverture. Conserve ta phrase secrète.
        </p>
        <input
          type="password"
          autoComplete="off"
          placeholder="Phrase secrète · 12 caractères"
          className="w-full"
          value={password}
          onChange={(e) => secret(e.target.value)}
        />
        {clip && (
          <>
            <label>
              Conserver
              <select value={days} onChange={(e) => keep(+e.target.value)}>
                {[1, 7, 30].map((d) => (
                  <option key={d} value={d}>
                    {d} j
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={busy}
              className="sw-primary"
              onClick={() =>
                job(async () => {
                  await conserver(uid, clip, password, days);
                  secret("");
                  entries(await liste(uid));
                  message("Copie chiffrée enregistrée sur cet appareil.");
                })
              }
            >
              Sauvegarder pour plus tard
            </button>
          </>
        )}
        {saved.map((r) => (
          <div key={r.id} className="sw-move">
            <p>
              {new Date(r.date).toLocaleString("fr-FR")} · jusqu’au{" "}
              {new Date(r.expires).toLocaleDateString("fr-FR")}
            </p>
            <div className="sw-row">
              <button
                disabled={busy}
                onClick={() =>
                  job(async () => {
                    load(await ouvrir(uid, r.id, password));
                    secret("");
                  })
                }
              >
                Ouvrir
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  job(async () => {
                    await supprimer(uid, r.id);
                    if (clip?.id === r.id) load();
                    entries(await liste(uid));
                    try {
                      const rows = await refresh();
                      if (rows.some((report) => report.id === r.id))
                        await action({ type: "effacer", id: r.id });
                      message("Copie locale et analyse effacées.");
                    } catch {
                      message(
                        "Copie locale effacée. Suppression du rapport Fit non confirmée. Vérifie Mesures dans Fit à la reconnexion.",
                      );
                    }
                  })
                }
              >
                Effacer vidéo et analyse
              </button>
            </div>
          </div>
        ))}
      </div>
      {reports.length > 0 && (
        <div className="sw-block">
          <h3>Mesures dans Fit</h3>
          {reports.map((r) => {
            const motif = r.version === version ? proposition(r.mesures) : null;
            const expired =
              new Date().getTime() - Date.parse(r.createdAt) >= 14 * 86400000;
            return (
              <details key={r.id}>
                <summary>
                  {familles[r.mouvement].nom} ·{" "}
                  {new Date(r.createdAt).toLocaleDateString("fr-FR")}
                </summary>
                <p>
                  {r.version} · {r.mesures.repetitions} cycles détectés ·{" "}
                  {r.mesures.confidence}
                </p>
                <p>
                  Amplitude moyenne · {human(r.mesures.amplitude, "°")} ·
                  Variation des durées · {human(r.mesures.coefficient, " %")}
                </p>
                {motif && !expired ? (
                  <>
                    <p>
                      {motif} Si tu le souhaites, pendant les 14 jours qui
                      suivent ce rapport, Fit plafonnera les nouvelles cibles de
                      ce geste au minimum de répétitions de ta dernière séance
                      récente. Hors circuits et séances libres. Le plan en cours
                      reste inchangé.
                    </p>
                    <button
                      className="sw-primary"
                      disabled={busy}
                      onClick={() =>
                        job(() =>
                          action({
                            type: "appliquer",
                            id: r.id,
                            actif: !r.applique,
                          }),
                        )
                      }
                    >
                      {r.applique
                        ? "Annuler la consolidation"
                        : "Accepter la consolidation"}
                    </button>
                  </>
                ) : (
                  <p>Ce rapport ne change pas ton programme.</p>
                )}
                <div className="sw-row">
                  <button
                    disabled={busy}
                    onClick={() =>
                      job(() =>
                        action({
                          type: "partage",
                          id: r.id,
                          actif: !r.partage,
                        }),
                      )
                    }
                  >
                    {r.partage
                      ? "Retirer l’accès du Dot"
                      : "Partager ces mesures avec mon Dot"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      job(() => action({ type: "effacer", id: r.id }))
                    }
                  >
                    Supprimer le rapport Fit
                  </button>
                </div>
              </details>
            );
          })}
        </div>
      )}
      {status && (
        <p role="status" className="sw-block">
          {status}
        </p>
      )}
    </>
  );
}

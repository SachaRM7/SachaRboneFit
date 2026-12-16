"use client";
import { useEffect, useRef, useState } from "react";
import { Camera } from "@/components/ui/icons";
import { familles, type Famille } from "@/lib/video/mesures";
import { suiviDirect } from "@/lib/video/direct";
import { ouvrirCamera, type Lecture } from "@/lib/video/camera";
import "./camera-directe.css";

const vide: Lecture = {
  count: 0,
  deg: null,
  tempo: "—",
  message: "",
  nouveau: false,
};
type Etat = "repos" | "demarrage" | "direct" | "pause" | "fini";

export function CameraDirecte({
  id,
  appliquer,
  fermer,
}: {
  id: Famille;
  appliquer?: (n: number) => void;
  fermer?: () => void;
}) {
  const spec = familles[id];
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const controller = useRef<AbortController | null>(null);
  const suivi = useRef(suiviDirect(id));
  const [etat, phase] = useState<Etat>("repos");
  const [lecture, afficher] = useState(vide);
  const [face, choisir] = useState<"environment" | "user">("environment");
  const [miroir, inverser] = useState(false);
  const [erreur, alerter] = useState("");
  const [bip, son] = useState(false);
  const actif = etat === "direct" || etat === "demarrage";
  useEffect(() => {
    const quitter = () => {
      if (controller.current) {
        controller.current.abort();
        controller.current = null;
        phase("pause");
        alerter("Suivi suspendu. La caméra est coupée.");
      }
    };
    const visibilite = () => {
      if (document.hidden) quitter();
    };
    window.addEventListener("pagehide", quitter);
    document.addEventListener("visibilitychange", visibilite);
    return () => {
      window.removeEventListener("pagehide", quitter);
      document.removeEventListener("visibilitychange", visibilite);
      controller.current?.abort();
    };
  }, []);
  function arreter(fin: Etat, raison = "") {
    controller.current?.abort();
    controller.current = null;
    phase(fin);
    alerter(raison);
    afficher((v) => ({ ...v, deg: null, message: "" }));
  }
  function demarrer() {
    if (!video.current || !overlay.current || controller.current) return;
    if (etat !== "pause") {
      suivi.current = suiviDirect(id);
      afficher(vide);
    }
    const c = new AbortController();
    controller.current = c;
    phase("demarrage");
    alerter("");
    let audio: AudioContext | undefined;
    if (bip && window.AudioContext) {
      try {
        audio = new AudioContext();
        void audio.resume().catch(() => {});
        c.signal.addEventListener(
          "abort",
          () => {
            void audio?.close().catch(() => {});
          },
          { once: true },
        );
      } catch {
        audio = undefined;
      }
    }
    const echec = (message: string) => {
      if (!c.signal.aborted) arreter("pause", message);
    };
    void ouvrirCamera(
      video.current,
      overlay.current,
      face,
      suivi.current,
      c.signal,
      (v) => {
        afficher(v);
        if (v.nouveau && audio?.state === "running") {
          const note = audio.createOscillator(),
            gain = audio.createGain();
          note.frequency.value = 740;
          gain.gain.value = 0.09;
          note.connect(gain).connect(audio.destination);
          note.start();
          note.stop(audio.currentTime + 0.09);
        }
      },
      echec,
      (reflet) => {
        inverser(reflet);
        phase("direct");
      },
    );
  }
  const fini = etat === "fini";
  return (
    <div className="fit-camera">
      {fermer && (
        <div className="fc-title">
          <h3>{spec.nom}</h3>
          <button
            type="button"
            onClick={() => {
              arreter("fini");
              fermer();
            }}
          >
            Fermer
          </button>
        </div>
      )}
      {!actif && !fini && (
        <p>{spec.camera} Une seule personne dans le cadre.</p>
      )}
      <div className="fc-scene" hidden={!actif}>
        <div className={miroir ? "fc-image fc-mirror" : "fc-image"}>
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            disablePictureInPicture
            aria-label="Retour caméra"
          />
          <canvas ref={overlay} aria-hidden />
        </div>
        <span className="fc-live">
          {etat === "demarrage" ? "Préparation…" : "● En direct"}
        </span>
      </div>
      {actif && (
        <p className="fc-guide">
          {etat === "demarrage"
            ? "Attends le suivi avant de commencer."
            : lecture.message || "Recherche du mouvement…"}
        </p>
      )}
      {etat !== "repos" && (
        <div className="fc-metrics">
          <div>
            <strong aria-live="polite" data-count={lecture.count}>
              {lecture.count}
            </strong>
            Cycles détectés
          </div>
          {actif && (
            <div>
              <strong>{lecture.deg == null ? "—" : lecture.deg + "°"}</strong>
              {spec.articulation} · 2D
            </div>
          )}
          <div>
            <strong>{lecture.tempo}</strong>Dernier cycle
          </div>
        </div>
      )}
      {erreur && <p role="alert">{erreur}</p>}
      {!actif && !fini && (
        <>
          <div className="fc-choice" role="group" aria-label="Caméra">
            <button
              type="button"
              aria-pressed={face === "environment"}
              onClick={() => choisir("environment")}
            >
              Arrière
            </button>
            <button
              type="button"
              aria-pressed={face === "user"}
              onClick={() => choisir("user")}
            >
              Avant · miroir
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={bip}
              onChange={(e) => son(e.target.checked)}
            />{" "}
            Bip par répétition
          </label>
        </>
      )}
      {fini && (
        <p>
          {lecture.count
            ? "Vérifie le nombre de répétitions avant de le noter."
            : "Aucun cycle complet détecté. Vérifie le cadrage et la lumière."}
        </p>
      )}
      <div className="fc-actions">
        {actif ? (
          <>
            <button type="button" onClick={() => arreter("pause")}>
              {etat === "demarrage" ? "Annuler" : "Pause"}
            </button>
            <button
              type="button"
              className="fc-go"
              onClick={() => arreter("fini")}
            >
              Terminer
            </button>
          </>
        ) : (
          <>
            {etat === "pause" && (
              <button type="button" onClick={() => arreter("fini")}>
                Terminer
              </button>
            )}
            <button
              type="button"
              className={fini && appliquer && lecture.count ? "" : "fc-go"}
              onClick={demarrer}
            >
              <Camera size={19} aria-hidden />
              {etat === "pause"
                ? "Reprendre"
                : fini
                  ? "Recommencer"
                  : "Activer la caméra"}
            </button>
            {fini && appliquer && lecture.count > 0 && (
              <button
                className="fc-go"
                type="button"
                onClick={() => appliquer(lecture.count)}
              >
                Reporter {lecture.count} rép.
              </button>
            )}
          </>
        )}
      </div>
      <small>
        {actif
          ? "Angles et répétitions estimés. Seuls les cycles complets et visibles sont comptés."
          : "Traitement sur cet appareil. Aucun enregistrement, micro ou envoi d’images."}
      </small>
    </div>
  );
}

export function DirectAutonome() {
  const [id, mouvement] = useState<Famille>(20);
  return (
    <section className="sw-block">
      <label>
        Exercice suivi
        <select
          className="w-full"
          value={id}
          onChange={(e) => mouvement(+e.target.value as Famille)}
        >
          {([20, 2, 7, 15] as const).map((n) => (
            <option key={n} value={n}>
              {familles[n].nom}
            </option>
          ))}
        </select>
      </label>
      <CameraDirecte key={id} id={id} />
      <p className="mt-4 text-sm">
        Le suivi des autres mouvements est en préparation.
      </p>
    </section>
  );
}

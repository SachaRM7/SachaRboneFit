"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { creerMouvement } from "@/lib/exercises-3d";
import { nomArticulation, reference, type Repetition } from "@/lib/exercises-3d/correction";
import { suiviCorrection } from "@/lib/exercises-3d/suivi-camera";
import { ouvrirCamera, type Lecture } from "@/lib/video/camera";
import "@/components/session/camera-directe.css";
import styles from "./lecteur.module.css";

const VIDE: Lecture = { count: 0, deg: null, message: "", tempo: "—", nouveau: false };

/** Compare le geste filmé au mannequin. Rien ne quitte le téléphone. */
export function CorrecteurCamera({ id, nom, fermer }: { id: string; nom: string; fermer: () => void }) {
  const ref = useMemo(() => {
    const m = creerMouvement(id);
    return m ? reference(m) : null;
  }, [id]);
  const video = useRef<HTMLVideoElement>(null);
  const calque = useRef<HTMLCanvasElement>(null);
  const arret = useRef<AbortController | null>(null);
  const [etat, setEtat] = useState<"repos" | "demarrage" | "direct" | "fini">("repos");
  const [face, setFace] = useState<"environment" | "user">("user");
  const [miroir, setMiroir] = useState(false);
  const [lecture, setLecture] = useState(VIDE);
  const [reps, setReps] = useState<Repetition[]>([]);
  const [alerte, setAlerte] = useState("");

  function terminer(message = "") {
    arret.current?.abort();
    arret.current = null;
    setAlerte(message);
    setEtat("fini");
  }
  useEffect(() => {
    const couper = () => {
      if (arret.current && document.hidden) terminer("Suivi arrêté : la caméra est coupée en arrière-plan.");
    };
    document.addEventListener("visibilitychange", couper);
    return () => {
      document.removeEventListener("visibilitychange", couper);
      arret.current?.abort();
    };
  }, []);
  function demarrer() {
    if (!ref || !video.current || !calque.current || arret.current) return;
    const c = new AbortController();
    arret.current = c;
    const suivi = suiviCorrection(ref);
    setReps([]);
    setLecture(VIDE);
    setAlerte("");
    setEtat("demarrage");
    void ouvrirCamera(video.current, calque.current, face, suivi, c.signal,
      (l) => {
        setLecture(l);
        if (l.nouveau) setReps([...suivi.reps]);
      },
      (m) => { if (!c.signal.aborted) terminer(m); },
      (reflet) => { setMiroir(reflet); setEtat("direct"); },
    );
  }
  if (!ref)
    return (
      <div className={styles.correcteur}>
        <p className={styles.conseil}>Ce mouvement bouge trop peu pour être corrigé à la caméra. Compare-toi plutôt aux erreurs montrées plus haut.</p>
        <button type="button" className={styles.camera} onClick={fermer}>Fermer</button>
      </div>
    );
  const actif = etat === "demarrage" || etat === "direct";
  const bonnes = reps.filter((r) => !r.conseils.length).length;
  // Le défaut le plus fréquent d'abord : un seul point à travailler à la fois.
  const frequence = new Map<string, { n: number; texte: string }>();
  for (const r of reps) for (const k of r.conseils) frequence.set(k.cle, { n: (frequence.get(k.cle)?.n ?? 0) + 1, texte: k.texte });
  const defauts = [...frequence.values()].sort((a, b) => b.n - a.n);
  return (
    <div className={`fit-camera ${styles.correcteur}`} aria-label={`Correcteur : ${nom}`}>
      {!actif && etat !== "fini" && (
        <p>Pose le téléphone à 2 ou 3 mètres, de côté ou de trois quarts, corps entier dans le cadre. L’image reste sur ton téléphone. La mesure est approximative : seuls les écarts nets sont signalés.</p>
      )}
      <div className="fc-scene" hidden={!actif}>
        <div className={miroir ? "fc-image fc-mirror" : "fc-image"}>
          <video ref={video} autoPlay muted playsInline disablePictureInPicture aria-label="Retour caméra" />
          <canvas ref={calque} aria-hidden />
        </div>
        <span className="fc-live">{etat === "demarrage" ? "Préparation…" : "● En direct"}</span>
      </div>
      {actif && <p className={styles.conseil} role="status">{etat === "demarrage" ? "Attends le suivi avant de commencer." : lecture.message}</p>}
      {actif && (
        <div className="fc-metrics">
          <div><strong data-count={lecture.count}>{lecture.count}</strong>Répétitions</div>
          <div><strong>{lecture.deg == null ? "—" : `${lecture.deg}°`}</strong>{nomArticulation(ref.pilote)} · vise {Math.round(ref.fin)}°</div>
        </div>
      )}
      {alerte && <p role="alert">{alerte}</p>}
      {etat === "fini" && !alerte && reps.length === 0 && <p>Aucune répétition complète reconnue. Va plus loin dans le geste, ou vérifie le cadrage et la lumière.</p>}
      {etat === "fini" && reps.length > 0 && (
        <div>
          <p className={styles.conseil}>
            {bonnes} répétition{bonnes > 1 ? "s" : ""} propre{bonnes > 1 ? "s" : ""} sur {reps.length}. {defauts[0] ? `À travailler : ${defauts[0].texte}` : "Rien à corriger."}
          </p>
          <ul className={styles.bilan}>
            {defauts.slice(1, 4).map((d) => <li key={d.texte}><span>{d.texte}</span><span className="chiffres">{d.n}×</span></li>)}
          </ul>
        </div>
      )}
      {!actif && (
        <div className="fc-choice" role="group" aria-label="Caméra">
          <button type="button" aria-pressed={face === "user"} onClick={() => setFace("user")}>Avant · miroir</button>
          <button type="button" aria-pressed={face === "environment"} onClick={() => setFace("environment")}>Arrière</button>
        </div>
      )}
      <div className="fc-actions">
        <button type="button" onClick={() => { arret.current?.abort(); fermer(); }}>Fermer</button>
        {actif ? <button type="button" className="fc-go" onClick={() => terminer()}>Terminer</button>
          : <button type="button" className="fc-go" onClick={demarrer}>{etat === "fini" ? "Recommencer" : "Démarrer la caméra"}</button>}
      </div>
    </div>
  );
}

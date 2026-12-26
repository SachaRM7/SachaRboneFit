"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { vignette3d } from "@/lib/exercises-3d";
import type { Zone } from "@/lib/exercises-3d/zones";
import type { Tempo } from "@/lib/engine/execution";
import type { Lecteur } from "./scene";
import styles from "./apercu.module.css";

interface Props {
  id: string;
  cibles: Zone[];
  aides?: Zone[];
  kg?: number | null;
  tempo?: Tempo | null;
  /** Faux : l'animation s'arrête, par exemple sous un écran ouvert par-dessus. */
  actif?: boolean;
  /** Ce qu'on montre quand la 3D ne peut pas s'afficher : réseau absent, appareil trop ancien. */
  secours: ReactNode;
}

/**
 * Le mouvement en petit, qui tourne en boucle.
 *
 * Purement décoratif : le bouton qui le contient porte le nom de l'action. Le
 * parent lui donne `key={id}` pour repartir de zéro quand l'exercice change.
 */
export function Apercu3D({ id, cibles, aides = [], kg = null, tempo = null, actif = true, secours }: Props) {
  const hote = useRef<HTMLDivElement>(null);
  const lecteur = useRef<Lecteur | null>(null);
  const [etat, setEtat] = useState<"attente" | "pret" | "erreur">("attente");
  const [sansAffiche, setSansAffiche] = useState(false);
  const reglages = useRef({ cibles, aides, kg: kg ?? 0, tempo });

  useEffect(() => {
    const element = hote.current;
    if (!element) return;
    const abandon = new AbortController();
    let ouvert: Lecteur | null = null;
    import("./scene")
      .then(({ creerLecteur }) => creerLecteur(element, { id, ...reglages.current, signal: abandon.signal, apercu: true }))
      .then((l) => {
        if (abandon.signal.aborted) return l.liberer();
        ouvert = lecteur.current = l;
        // Mouvement réduit demandé : une image fixe, prise au milieu du geste.
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) l.aller(0.35);
        setEtat("pret");
      })
      .catch(() => {
        if (!abandon.signal.aborted) setEtat("erreur");
      });
    return () => {
      abandon.abort();
      ouvert?.liberer();
      lecteur.current = null;
    };
  }, [id]);

  useEffect(() => {
    if (etat !== "pret") return;
    lecteur.current?.jouer(actif && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [actif, etat]);

  useEffect(() => {
    if (etat === "pret" && kg !== null) lecteur.current?.charge(kg);
  }, [kg, etat]);

  if (etat === "erreur") return secours;
  return (
    <span className={styles.apercu} data-pret={etat === "pret" ? "" : undefined} aria-hidden>
      {!sansAffiche && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vignette3d(id)} alt="" onError={() => setSansAffiche(true)} />
      )}
      <div ref={hote} />
    </span>
  );
}

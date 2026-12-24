"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Minus, Pause, Play, Plus } from "@/components/ui/icons";
import { creerMouvement, detailCharge, vignette3d } from "@/lib/exercises-3d";
import { ERREURS, type Erreur } from "@/lib/exercises-3d/mouvement";
import type { Zone } from "@/lib/exercises-3d/zones";
import type { Tempo } from "@/lib/engine/execution";
import type { Lecteur, Vue } from "./scene";
import styles from "./lecteur.module.css";

const CorrecteurCamera = dynamic(() => import("./CorrecteurCamera").then((m) => m.CorrecteurCamera), { ssr: false });

export interface PropsLecteur3D {
  id: string;
  nom: string;
  cibles: Zone[];
  aides?: Zone[];
  /** Dernière charge de l'athlète sur cet exercice, telle qu'il l'a saisie. */
  chargeInitiale?: number | null;
  tempo?: Tempo | null;
  /** En séance : le modèle seul, sans correcteur ni erreurs. */
  compact?: boolean;
}

export function Lecteur3D({ id, nom, cibles, aides = [], chargeInitiale = null, tempo = null, compact = false }: PropsLecteur3D) {
  const hote = useRef<HTMLDivElement>(null);
  const lecteur = useRef<Lecteur | null>(null);
  const mouvement = useMemo(() => creerMouvement(id), [id]);
  const charge = mouvement?.charge;
  const max = charge ? Math.max(charge.max, chargeInitiale ?? 0) : 0;
  const [kg, setKg] = useState(() => (charge ? Math.max(charge.min, chargeInitiale ?? charge.defaut) : 0));
  const [etat, setEtat] = useState<"attente" | "pret" | "erreur">("attente");
  const [joue, setJoue] = useState(false);
  const [vitesse, setVitesse] = useState(1);
  const [phase, setPhase] = useState(0);
  const [vue, setVue] = useState<Vue>("defaut");
  const [squelette, setSquelette] = useState(false);
  const [faute, setFaute] = useState<Erreur | null>(null);
  const [camera, setCamera] = useState(false);
  // Les réglages courants, relus si la scène doit être recréée.
  const reglages = useRef({ cibles, aides, kg, tempo });

  useEffect(() => {
    const element = hote.current;
    if (!element) return;
    const abandon = new AbortController();
    let actif: Lecteur | null = null;
    import("./scene")
      .then(({ creerLecteur }) => creerLecteur(element, { id, ...reglages.current, surPhase: setPhase, signal: abandon.signal }))
      .then((l) => {
        if (abandon.signal.aborted) return l.liberer();
        actif = lecteur.current = l;
        setEtat("pret");
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          l.jouer(true);
          setJoue(true);
        }
      })
      .catch(() => {
        if (!abandon.signal.aborted) setEtat("erreur");
      });
    return () => {
      abandon.abort();
      actif?.liberer();
      lecteur.current = null;
    };
  }, [id]);

  if (!mouvement) return null;
  const pret = etat === "pret";
  const jouer = (v: boolean) => {
    lecteur.current?.jouer(v);
    setJoue(v);
  };
  const regler = (v: number) => {
    const n = Math.min(max, Math.max(charge!.min, Math.round(v * 100) / 100));
    setKg(n);
    lecteur.current?.charge(n);
  };
  const montrer = (e: Erreur | null) => {
    setFaute(e);
    lecteur.current?.erreur(e);
    if (e && !joue) jouer(true);
  };

  return (
    <section className={styles.lecteur} aria-label={`Démonstration 3D : ${nom}`}>
      <div className={styles.scene} data-faute={faute ? "" : undefined}>
        {!pret && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vignette3d(id)} alt="" className={styles.affiche} />
        )}
        <div ref={hote} className={styles.toile} />
        {etat === "attente" && <p className={styles.message} role="status">Préparation du modèle 3D…</p>}
        {etat === "erreur" && (
          <p className={styles.message} role="alert">La 3D n’est pas disponible sur cet appareil. Les consignes restent accessibles plus bas.</p>
        )}
        <div className={styles.mode} role="group" aria-label="Affichage du modèle">
          {([["Muscles", false], ["Squelette", true]] as const).map(([libelle, v]) => (
            <button key={libelle} type="button" aria-pressed={squelette === v} disabled={!pret} onClick={() => { setSquelette(v); lecteur.current?.rendu(v ? "squelette" : "corps"); }}>
              {libelle}
            </button>
          ))}
        </div>
        {faute && <p className={styles.faute} role="status"><strong>À éviter : {ERREURS[faute].titre.toLowerCase()}.</strong> {ERREURS[faute].consigne}</p>}
      </div>

      <div className={styles.commandes}>
        <div className={styles.ligne}>
          <button type="button" className={styles.lire} disabled={!pret} onClick={() => jouer(!joue)} aria-label={joue ? "Mettre en pause" : "Lire le mouvement"}>
            {joue ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          </button>
          <input
            type="range" min="0" max="1" step="0.005" value={phase} disabled={!pret} aria-label="Avancement du mouvement" className={styles.piste}
            onChange={(e) => { const v = Number(e.target.value); jouer(false); lecteur.current?.aller(v); setPhase(v); }}
          />
          <button type="button" className={styles.vitesse} disabled={!pret} aria-label={`Vitesse ${vitesse === 1 ? "normale" : "ralentie"}, changer`} onClick={() => { const v = vitesse === 1 ? 0.5 : vitesse === 0.5 ? 0.25 : 1; setVitesse(v); lecteur.current?.vitesse(v); }}>
            {vitesse === 1 ? "1×" : vitesse === 0.5 ? "½×" : "¼×"}
          </button>
        </div>
        <div className={styles.vues} role="group" aria-label="Angle de vue">
          {([["defaut", "3/4"], ["face", "Face"], ["profil", "Profil"], ["dos", "Dos"]] as const).map(([v, libelle]) => (
            <button key={v} type="button" disabled={!pret} aria-pressed={vue === v} onClick={() => { setVue(v); lecteur.current?.vue(v); }}>{libelle}</button>
          ))}
        </div>

        {charge && (
          <div className={styles.charge}>
            <div>
              <span className={styles.titre}>{chargeInitiale != null && kg === chargeInitiale ? "Ta dernière charge" : "Charge affichée"}</span>
              <span className={styles.detail}>{detailCharge(charge, kg)}</span>
            </div>
            <button type="button" aria-label="Alléger" disabled={!pret || kg <= charge.min} onClick={() => regler(kg - charge.pas)}><Minus size={18} aria-hidden /></button>
            <output className="chiffres">{String(kg).replace(".", ",")} kg</output>
            <button type="button" aria-label="Alourdir" disabled={!pret || kg >= max} onClick={() => regler(kg + charge.pas)}><Plus size={18} aria-hidden /></button>
          </div>
        )}

        {!compact && Boolean(mouvement.erreurs?.length) && (
          <div className={styles.erreurs}>
            <span className={styles.titre}>Voir le bon geste ou une erreur fréquente</span>
            <div role="group" aria-label="Geste montré">
              <button type="button" disabled={!pret} aria-pressed={!faute} onClick={() => montrer(null)}>Bon geste</button>
              {mouvement.erreurs!.map((e) => (
                <button key={e} type="button" disabled={!pret} aria-pressed={faute === e} onClick={() => montrer(e)}>{ERREURS[e].titre}</button>
              ))}
            </div>
          </div>
        )}
        {!compact && !mouvement.cycle && (
          camera ? <CorrecteurCamera id={id} nom={nom} fermer={() => setCamera(false)} /> : (
            <button type="button" className={styles.camera} onClick={() => { jouer(false); setCamera(true); }}>
              <Camera size={20} aria-hidden /> Corriger mon geste à la caméra
            </button>
          )
        )}
        {!compact && <p className={styles.note}>Démonstration simplifiée, non validée par un professionnel. La couleur indique les muscles ciblés. Corps adapté de <a href="/models/exercises-3d/ATTRIBUTION.txt" target="_blank" rel="noreferrer">BodyParts3D, © DBCLS, CC BY-SA 2.1 JP</a>.</p>}
      </div>
    </section>
  );
}

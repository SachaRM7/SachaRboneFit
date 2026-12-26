"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "@/components/ui/icons";
import { MemoireDeSaisie } from "@/lib/engine/memoire-de-saisie";
import { prochaineIntention } from "@/lib/engine/intention";
import { useSessionStore } from "@/stores/sessionStore";
import {
  messageDeRefus, phasesDuTempo, tempoAvecSecondes, tempoEnLangageHumain,
  validerReglage,
  type ContexteExecutionClient,
} from "./execution-client";
import { LIMITE_NOTE_EXERCICE } from "@/lib/validators/exercise-instance";
import { DeclarerReglage } from "./DeclarerReglage";
import { MascotteCoach } from "@/components/coach/MascotteCoach";
import { Mannequin } from "@/components/anatomie/Mannequin";
import { faceLaPlusParlante, type Face } from "@/lib/referentiels/anatomie";
import { libelleMuscles } from "@/lib/referentiels/libelles";
import { useGlisserPourFermer } from "@/components/ui/useGlisserPourFermer";

interface Props {
  contexte: ContexteExecutionClient;
  nom: string;
  onFermer: () => void;
  onEnregistre: (maj: ContexteExecutionClient) => void;
  aide?: ReactNode;
}

/**
 * Le détail : ce qu'on ouvre quand on a un doute, pas ce qu'on lit à chaque série.
 *
 * ENREGISTREMENT — la politique, et pourquoi celle-là.
 *
 * Un réglage n'est pas une donnée de séance, c'est un souvenir d'appareil : il
 * vaut indépendamment de ce qui sera soulevé ensuite, et il ne doit pas
 * dépendre d'un bouton qu'on oublie de toucher. Régler le siège puis fermer la
 * feuille d'un revers de pouce — le geste le plus naturel en salle — ne perdait
 * rien à la clôture de séance mais perdait tout à la fermeture de l'écran.
 *
 *   champ de   enregistré à la SORTIE DU CHAMP. Un champ que l'on quitte est
 *   saisie     un champ dont on a fini de décider ; la frappe, elle, n'appelle
 *              jamais le réseau. Une valeur refusée par la validation locale
 *              n'est pas envoyée du tout — le champ garde la saisie et affiche
 *              pourquoi.
 *
 *   liste      enregistrée AU CHANGEMENT, et pas au blur. Choisir dans une
 *   déroulante liste est une décision complète en un geste : attendre d'en
 *              sortir n'ajoute rien, et sur mobile la fermeture du sélecteur
 *              natif ne produit pas toujours de `blur`. Elle n'a donc pas de
 *              `onBlur` du tout — deux déclencheurs pour une seule décision
 *              produiraient une écriture en double.
 *
 *   note       enregistrée à la sortie du champ, et au plus tard à la
 *              fermeture. Un texte libre n'a pas d'état « valide ou non » :
 *              rien ne justifierait de le refuser, donc rien ne justifie non
 *              plus de le faire attendre un bouton.
 *
 * CE QUI COMPTE COMME ENREGISTRÉ — la valeur CONFIRMÉE par le serveur, jamais
 * celle qu'on vient d'envoyer. `MemoireDeSaisie` tient la distinction, et son
 * en-tête explique pourquoi : marquer une valeur comme sue au moment de
 * l'envoi laissait le filet de sortie inerte, et une requête échouée perdait
 * la note en silence.
 *
 * Le serveur reste l'autorité : il revalide tout, et c'est sa réponse qui
 * remplace l'état affiché. La validation locale ne fait qu'éviter un
 * aller-retour pour une erreur qu'on sait déjà.
 *
 * Il n'y a donc plus de bouton « Enregistrer » — un bouton qui ne décide de
 * rien apprend à ne pas le toucher, et ce jour-là quelque chose se perd.
 *
 * La carte de séance porte le strict nécessaire — nom, illustration, séries,
 * tempo, résumé des réglages. Tout le reste vit ici, à un geste de distance :
 * technique, erreurs, respiration, réglages détaillés, note.
 *
 * Une feuille qui monte du bas plutôt qu'une modale centrée : le pouce est en
 * bas de l'écran, et les actions doivent y rester atteignables quand le clavier
 * s'ouvre. Les sections absentes ne s'affichent pas du tout — ni titre vide, ni
 * « non renseigné » décoratif. Ce qui manque se voit à l'endroit où on peut le
 * renseigner, c'est-à-dire dans les réglages.
 */
export function FicheExecution({ contexte, nom, onFermer, onEnregistre, aide }: Props) {
  // Le signalement porte sur l'exercice et vit dans la séance en cours : il
  // s'applique aussi aux séries validées après coup.
  const { active, signalerTempo } = useSessionStore();
  const instanceId = contexte.exerciseInstanceId ?? contexte.exerciseId;
  const tempoSignale = active?.tempoParExercice?.[instanceId] === false;
  const [brouillon, setBrouillon] = useState<Record<string, string>>(
    Object.fromEntries(contexte.reglages.map((r) => [r.cle, r.valeur ?? ""])),
  );
  const [note, setNote] = useState(contexte.note ?? "");
  const [refus, setRefus] = useState<Record<string, string>>({});
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);
  const [expliqueTempo, setExpliqueTempo] = useState(false);
  const [musclesOuverts, setMusclesOuverts] = useState(false);
  const [techniqueOuverte, setTechniqueOuverte] = useState(false);
  /* La face d'ouverture est celle qui montre le plus de ce que l'exercice
     travaille : ouvrir un rowing sur une vue de face n'apprendrait rien. */
  const [faceMuscles, setFaceMuscles] = useState<Face>(() =>
    faceLaPlusParlante(contexte.musclesPrincipaux, contexte.musclesSecondaires));

  /**
   * L'état courant, lisible depuis le démontage.
   *
   * L'effet de nettoyage ne voit que la première valeur capturée s'il lit la
   * variable d'état. La référence, elle, suit.
   */
  const noteRef = useRef(note);
  noteRef.current = note;
  /** Ce que le SERVEUR a confirmé — voir `MemoireDeSaisie`. */
  const memoire = useRef(new MemoireDeSaisie(contexte.note ?? ""));

  const f = contexte.fiche;
  /*
   * Les quatre phases, nommées par ce mouvement-là quand sa fiche le dit.
   * L'assemblage vit dans le moteur : ce composant ne connaît aucun exercice.
   */
  const phases = contexte.tempo
    ? phasesDuTempo(contexte.tempo.tempo, f?.libellesPhasesTempo)
    : [];
  const tempoHumain = tempoEnLangageHumain(phases);

  /**
   * Envoie une modification. Le corps ne porte QUE ce qui a changé : envoyer
   * tout le lot à chaque champ ferait rejeter l'ensemble pour une erreur
   * ailleurs, alors que la personne vient de corriger celui-ci.
   */
  const envoyer = useCallback(async (corps: Record<string, unknown>) => {
    // Le jeton est pris AVANT la requête : c'est lui qui permettra d'écarter
    // une réponse ancienne arrivée après une plus récente.
    const jeton = corps.note !== undefined ? memoire.current.commencer() : 0;
    // L'intention est horodatée ICI, au moment de la décision, et voyage avec
    // la requête : c'est elle qui départage deux écritures en vol DANS LA BASE.
    // Le jeton ci-dessus, lui, ne range que les réponses côté React — il ne
    // protège pas PostgreSQL.
    const intention = prochaineIntention();
    setEnCours(true);
    setErreur(null);
    try {
      const cible = contexte.exerciseInstanceId ?? "sans-appareil";
      const res = await fetch(`/api/execution/${cible}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...corps, exerciseId: contexte.exerciseId, intention }),
      });
      const reponse = await res.json();
      if (!res.ok) {
        // Un échec n'avance rien : la valeur reste non confirmée, donc le
        // filet de sortie partira.
        if (jeton) memoire.current.echec(jeton);
        setErreur(reponse.error ?? "Enregistrement impossible");
        if (reponse.cle) setRefus((r) => ({ ...r, [reponse.cle]: reponse.error }));
        return false;
      }
      // Le serveur fait autorité : c'est SA lecture qui devient la référence.
      if (jeton) {
        const aJour = memoire.current.reussite(jeton, reponse.note ?? "");
        // Réponse périmée : ni l'affichage ni l'état « enregistré » ne bougent.
        if (!aJour) return false;
      }
      onEnregistre({
        ...contexte,
        reglages: reponse.reglages ?? contexte.reglages,
        note: reponse.note !== undefined ? reponse.note : contexte.note,
      });
      setEnregistre(true);
      return true;
    } catch {
      if (jeton) memoire.current.echec(jeton);
      setErreur("Enregistrement impossible");
      return false;
    } finally {
      setEnCours(false);
    }
  }, [contexte, onEnregistre]);

  /**
   * Validation à la frappe : dire « entre 1 et 10 » tout de suite évite
   * d'attendre le serveur pour apprendre qu'on s'est trompé. Aucun appel
   * réseau ici — la frappe ne parle jamais à l'API.
   */
  const saisir = (cle: string, valeur: string) => {
    setBrouillon((b) => ({ ...b, [cle]: valeur }));
    setEnregistre(false);
    const definition = contexte.reglages.find((r) => r.cle === cle)?.definition;
    if (valeur.trim() === "") {
      setRefus((r) => ({ ...r, [cle]: "" }));
      return;
    }
    const verdict = validerReglage(definition, valeur);
    setRefus((r) => ({
      ...r,
      [cle]: verdict.valide ? "" : messageDeRefus(verdict.refus!, definition),
    }));
  };

  /**
   * Quitter un champ, c'est avoir fini de décider : on enregistre.
   *
   * Trois cas volontairement distincts. Inchangé : rien n'est envoyé, le réseau
   * ne sert à rien. Invalide : rien n'est envoyé non plus — une valeur refusée
   * ne doit jamais atteindre la base, et le message reste sous le champ. Vide :
   * envoyé, parce que c'est ainsi qu'on efface un réglage.
   */
  /**
   * Choisir dans une liste est une décision complète en un geste : on
   * enregistre tout de suite, sans attendre un `blur` que le sélecteur natif
   * mobile ne produit pas toujours. Pas de `onBlur` sur ce contrôle — deux
   * déclencheurs pour une seule décision écriraient en double.
   */
  const choisir = (cle: string, valeur: string) => {
    saisir(cle, valeur);
    const enBase = contexte.reglages.find((r) => r.cle === cle)?.valeur ?? "";
    if (valeur === enBase) return;
    void envoyer({ reglages: { [cle]: valeur } });
  };

  const quitterLeChamp = (cle: string) => {
    const valeur = brouillon[cle] ?? "";
    const enBase = contexte.reglages.find((r) => r.cle === cle)?.valeur ?? "";
    if (valeur === enBase) return;
    if (refus[cle]) return;
    void envoyer({ reglages: { [cle]: valeur } });
  };

  /**
   * Quitter le champ de note : on enregistre si la valeur diffère de ce que le
   * serveur a confirmé. Rien n'est marqué comme su ici — seule la réponse le
   * fera.
   */
  const quitterLaNote = () => {
    if (!memoire.current.aSauvegarder(noteRef.current)) return;
    void envoyer({ note: noteRef.current });
  };

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      quitterLaNote();
      onFermer();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
    // `quitterLaNote` lit des références, pas de l'état : la réinscrire à
    // chaque frappe n'apporterait rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onFermer]);

  /**
   * Filet de sortie, au démontage.
   *
   * Il part dès que la valeur saisie diffère de la valeur CONFIRMÉE — donc
   * aussi quand un envoi est encore en vol, puisqu'un envoi parti n'est pas un
   * envoi arrivé. C'est un doublon possible, et il est assumé : l'écriture est
   * idempotente côté serveur, donc le coût maximal est une requête inutile,
   * quand le coût de l'inverse est une note perdue.
   *
   * Les réglages, eux, sont déjà partis au blur et comparés à ce que le
   * serveur a renvoyé dans `contexte.reglages` : même discipline, portée par
   * l'état plutôt que par une référence.
   */
  useEffect(() => () => {
    if (memoire.current.aSauvegarder(noteRef.current)) {
      const cible = contexte.exerciseInstanceId ?? "sans-appareil";
      // `keepalive` : la requête survit au démontage, et même à la fermeture
      // de l'onglet — c'est précisément le cas qu'on refuse de perdre.
      void fetch(`/api/execution/${cible}`, {
        method: "PATCH",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          note: noteRef.current,
          exerciseId: contexte.exerciseId,
          // Le filet part en dernier, donc son intention est la plus récente :
          // il gagne sur tout ce qui serait encore en vol. C'est exactement ce
          // qu'on veut — il porte la dernière valeur que la personne a tapée.
          intention: prochaineIntention(),
        }),
      }).catch(() => {});
    }
  }, [contexte.exerciseInstanceId, contexte.exerciseId]);


  // Tirer la feuille vers le bas la ferme, comme un toucher sur le fond.
  const glisse = useGlisserPourFermer<HTMLDivElement>(() => { quitterLaNote(); onFermer(); });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Détail : ${nom}`}
      className="fixed inset-0 z-50 bg-black/60 flex items-end"
      onClick={() => { quitterLaNote(); onFermer(); }}
    >
      <div
        ref={glisse}
        className="w-full max-h-[92vh] bg-papier rounded-t-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-2.5 px-4 py-3 border-b border-filet shrink-0">
          {/*
            LE COACH QUI EXPLIQUE — et qui ne remplace rien.

            Cette feuille porte la technique et les réglages. La mascotte y est
            le Coach en train d'expliquer, à 40 px, dans l'en-tête. Elle ne
            prend la place NI de l'illustration de l'exercice, NI de la
            démonstration du mouvement, NI de la fiche, NI des réglages : ce
            sont eux qui portent l'information, elle ne porte qu'une intention.
          */}
          <MascotteCoach etat="technique" taille="compact" presence="discrete" />
          <h2 className="font-semibold text-encre truncate flex-1 min-w-0">{nom}</h2>
          <button
            type="button" onClick={() => { quitterLaNote(); onFermer(); }} aria-label="Fermer"
            className="shrink-0 w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-encre-2"
          >
            <X className="w-6 h-6" aria-hidden />
          </button>
        </header>

        {/* Le corps défile, et c'est LUI qui doit dégager la barre de gestes :
            la feuille est collée au bas de l'écran, donc la dernière ligne de
            technique tombait sous le home indicator. */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-5">
          {aide}
          {/*
            L'ORDRE, et pourquoi celui-là.

            Il commençait par le tempo et finissait par la technique, la note
            coincée au milieu : il fallait faire défiler trois écrans pour
            savoir comment exécuter le mouvement. Devant une machine, la
            première question n'est jamais « quel tempo » — c'est « qu'est-ce
            que je travaille », puis « comment je me règle », puis « comment je
            fais ». Le tempo est un raffinement : il vient après avoir su faire
            le geste.

            Muscles · Réglages · Comment faire · Tempo · Ma note.
          */}

          {/*
            Consultatif, et à sa place : dans la fiche, pas sur la carte de
            saisie. Ce qui se lit à chaque série, c'est la charge et les
            répétitions ; ce qui se regarde une fois, quand on se demande ce
            qu'on est en train de travailler, vit ici, à un geste de distance.

            En tête, parce que c'est la première question devant une machine :
            qu'est-ce que je travaille. Le mannequin reste replié — la réponse
            en clair tient sur une ligne.
          */}
          {(contexte.musclesPrincipaux.length > 0 || contexte.musclesSecondaires.length > 0) && (
            <section>
              <button
                type="button"
                onClick={() => setMusclesOuverts((v) => !v)}
                aria-expanded={musclesOuverts}
                className="w-full text-left"
              >
                <h3 className="text-xs uppercase tracking-wide text-encre-3">
                  Muscles travaillés
                  <span className="ml-2 normal-case tracking-normal underline underline-offset-4">
                    {musclesOuverts ? "masquer" : "voir"}
                  </span>
                </h3>
              </button>
              <p className="text-sm text-encre-2 mt-1">
                {libelleMuscles(contexte.musclesPrincipaux)}
                {contexte.musclesSecondaires.length > 0 && (
                  <span className="text-encre-3">
                    {" · aussi "}{libelleMuscles(contexte.musclesSecondaires)}
                  </span>
                )}
              </p>
              {musclesOuverts && (
                <div className="mt-3">
                  <Mannequin
                    mode="exercice"
                    musclesPrincipaux={contexte.musclesPrincipaux}
                    musclesSecondaires={contexte.musclesSecondaires}
                    face={faceMuscles}
                    onFaceChange={setFaceMuscles}
                  />
                  <p className="text-xs text-encre-3 mt-2">
                    Teinte pleine : ce que l&apos;exercice vise. Teinte légère : ce qui
                    participe sans être visé.
                  </p>
                </div>
              )}
            </section>
          )}

          {contexte.exerciseInstanceId && (
            <section data-execution-reglages>
              <h3 className="text-xs uppercase tracking-wide text-encre-3 mb-2">
                Réglages de cet appareil
              </h3>
              {contexte.reglages.length === 0 && (
                <div className="space-y-1">
                  <p className="text-sm text-encre-3">
                    Aucun réglage spécifique n’est encore documenté pour cette machine.
                  </p>
                  {f?.installation && (
                    <p className="text-sm text-encre-2">
                      Les consignes d’installation du mouvement restent disponibles ci-dessous.
                    </p>
                  )}
                  {!contexte.peutDecrire && (
                    <p className="text-xs text-encre-3">
                      Le compte qui tient cette salle à jour peut décrire les réglages physiques.
                    </p>
                  )}
                </div>
              )}
              <div className="space-y-3">
                {contexte.reglages.map((r) => (
                  <div key={r.cle}>
                    <label htmlFor={`r-${r.cle}`} className="block text-sm text-encre-2 mb-1">
                      {r.libelle}
                      {r.definition.type === "cran" && r.definition.min != null && r.definition.max != null && (
                        <span className="text-encre-3 text-xs ml-1">
                          ({r.definition.min}–{r.definition.max})
                        </span>
                      )}
                    </label>
                    {r.definition.type === "choix" ? (
                      <select
                        id={`r-${r.cle}`}
                        value={brouillon[r.cle] ?? ""}
                        onChange={(e) => choisir(r.cle, e.target.value)}
                        className="w-full h-12 rounded-xl border border-filet bg-carte px-3 text-encre"
                      >
                        <option value="">Non renseigné</option>
                        {(r.definition.options ?? []).map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`r-${r.cle}`}
                        // `decimal` plutôt que `numeric` : le pavé décimal
                        // s'ouvre avec la virgule, que le validateur accepte.
                        inputMode={r.definition.type === "texte" ? "text" : "decimal"}
                        value={brouillon[r.cle] ?? ""}
                        onChange={(e) => saisir(r.cle, e.target.value)}
                        onBlur={() => quitterLeChamp(r.cle)}
                        placeholder="Non renseigné"
                        className="w-full h-12 rounded-xl border border-filet bg-carte px-3 text-encre chiffres tabular-nums"
                      />
                    )}
                    {refus[r.cle] && (
                      <p role="alert" className="text-perte text-xs mt-1">{refus[r.cle]}</p>
                    )}
                  </div>
                ))}
              </div>

              {contexte.peutDecrire && (
                <DeclarerReglage
                  exerciseInstanceId={contexte.exerciseInstanceId}
                  exerciseId={contexte.exerciseId}
                  onDeclare={(reglages) => {
                    // Le brouillon accueille la nouvelle clé sans valeur : le
                    // champ est saisissable immédiatement, dans la foulée du
                    // geste, sans recharger la fiche.
                    setBrouillon((b) => {
                      const suite = { ...b };
                      for (const r of reglages) suite[r.cle] ??= r.valeur ?? "";
                      return suite;
                    });
                    onEnregistre({ ...contexte, reglages });
                  }}
                />
              )}
            </section>
          )}

          {/*
            « Comment faire » — une section, pas huit.

            Les huit rubriques de la fiche s'affichaient à la suite, chacune
            avec son titre, APRÈS la note : il fallait faire défiler trois
            écrans avant d'atteindre l'exécution. Elles sont regroupées ici,
            repliées, avec en aperçu la ligne qu'on cherche vraiment devant un
            appareil inconnu — comment s'installer.

            La section disparaît entièrement quand la fiche est vide. Aucun
            titre creux, aucun « non renseigné » : cent quatre exercices du
            catalogue n'ont pas encore de fiche, et le répéter à chaque
            ouverture n'aiderait personne.
          */}
          {f && (
            <section>
              <button
                type="button"
                onClick={() => setTechniqueOuverte((v) => !v)}
                aria-expanded={techniqueOuverte}
                className="w-full text-left"
              >
                <h3 className="text-xs uppercase tracking-wide text-encre-3">
                  Comment faire
                  <span className="ml-2 normal-case tracking-normal underline underline-offset-4">
                    {techniqueOuverte ? "masquer" : "voir"}
                  </span>
                </h3>
              </button>

              {!techniqueOuverte && (f.installation || f.description) && (
                <p className="text-sm text-encre-2 mt-1">{f.installation ?? f.description}</p>
              )}

              {techniqueOuverte && (
                <div className="mt-2 space-y-4">
                  {f.description && <Bloc titre="En bref">{f.description}</Bloc>}
                  {f.installation && <Bloc titre="Installation">{f.installation}</Bloc>}
                  {f.positionDepart && <Bloc titre="Position de départ">{f.positionDepart}</Bloc>}
                  {f.execution && <Bloc titre="Exécution">{f.execution}</Bloc>}
                  {f.amplitude && <Bloc titre="Amplitude">{f.amplitude}</Bloc>}
                  {f.respiration && <Bloc titre="Respiration">{f.respiration}</Bloc>}
                  {/* Un repère, jamais un verdict : voir `FicheTechnique`. */}
                  {f.sensation && <Bloc titre="Ce que tu devrais sentir">{f.sensation}</Bloc>}

                  {f.pointsCles && f.pointsCles.length > 0 && (
                    <Liste titre="Points clés" items={f.pointsCles} />
                  )}
                  {f.erreursFrequentes && f.erreursFrequentes.length > 0 && (
                    <Liste titre="Erreurs fréquentes" items={f.erreursFrequentes} />
                  )}
                  {f.securite && (
                    <section>
                      <h3 className="text-xs uppercase tracking-wide text-perte mb-1">Sécurité</h3>
                      <p className="text-sm text-encre-2">{f.securite}</p>
                    </section>
                  )}
                </div>
              )}
            </section>
          )}

          {contexte.tempo && (
            <section>
              <button
                type="button"
                onClick={() => setExpliqueTempo((v) => !v)}
                aria-expanded={expliqueTempo}
                className="text-left w-full"
              >
                <h3 className="text-xs uppercase tracking-wide text-encre-3">Tempo</h3>
                <p className="chiffres text-encre tabular-nums">
                  {tempoAvecSecondes(phases)}
                  <span className="text-encre-3 text-xs ml-2 underline underline-offset-4">
                    {expliqueTempo ? "masquer" : "que veut dire ce nombre ?"}
                  </span>
                </p>
                <p className="text-xs text-encre-3 mt-1">
                  Notation technique : {contexte.tempo.brut}
                </p>
              </button>
              {tempoHumain && (
                <p className="text-sm text-encre-2 mt-2">{tempoHumain}</p>
              )}
              {expliqueTempo && (
                <ul className="mt-2 space-y-1">
                  {/*
                    Le mot du MOUVEMENT d'abord, le terme du modèle ensuite.

                    Les phases s'affichaient « Descente / Pause basse / Montée /
                    Pause haute ». C'est juste sur un hack squat et faux sur un
                    cable crunch, où l'effort produit descend et où c'est le
                    retour qui remonte : on apprenait l'inverse du geste.

                    D'où vient le mot : de `phasesDuTempo`, qui croise le tempo
                    résolu avec les libellés de la FICHE. Aucun slug n'apparaît
                    ici — un `if slug === "cable-crunch"` dans ce composant
                    serait la même erreur, écrite ailleurs.
                  */}
                  {phases.map((p) => (
                    <li key={p.cle} className="text-sm text-encre-2 flex gap-2">
                      <span className="chiffres tabular-nums w-9 shrink-0 text-encre">
                        {p.secondes} s
                      </span>
                      <span>
                        <span className="text-encre">{p.libelle}</span>
                        {/* Le terme reste visible, en retrait : il s'apprend à
                            force de le lire à côté du geste qu'il nomme. */}
                        {p.propreAuMouvement && (
                          <span className="text-encre-3"> · {p.terme.toLowerCase()}</span>
                        )}
                        <span className="text-encre-3"> — {p.explication}</span>
                      </span>
                    </li>
                  ))}
                  <li className="text-xs text-encre-3 pt-1">
                    {/* Une convention ne se présente pas comme une
                        prescription : le repère général se dit tel quel. */}
                    {contexte.tempo.origine === "seance" ? "Prescrit pour aujourd'hui."
                      : contexte.tempo.origine === "programme" ? "Prescrit par ton programme."
                      : contexte.tempo.origine === "defaut"
                        ? "Repère général, faute de consigne propre à ce mouvement."
                        : "Tempo propre à ce mouvement."}
                  </li>
                </ul>
              )}

              {/* Signalement, pas confirmation.
                  Demander « as-tu respecté ? » à chaque série produirait des
                  clics réflexes, c'est-à-dire de la donnée fausse. On offre
                  seulement de dire que ça n'a PAS tenu — l'absence de réponse
                  reste « inconnu », jamais « respecté ». */}
              <button
                type="button"
                aria-pressed={tempoSignale}
                onClick={() => signalerTempo(instanceId, tempoSignale ? null : false)}
                className={`mt-3 h-10 px-3 rounded-lg border text-sm ${
                  tempoSignale
                    ? "border-perte bg-perte-fond text-perte font-medium"
                    : "border-filet bg-carte text-encre-2"
                }`}
              >
                {tempoSignale ? "Tempo non tenu — signalé" : "Je n'ai pas tenu ce tempo"}
              </button>
            </section>
          )}

          <section>
            <label htmlFor="note-exo" className="block text-xs uppercase tracking-wide text-encre-3 mb-2">
              Ma note
            </label>
            {/* Une zone plutôt qu'une ligne : ce qu'on a à noter devant une
                machine tient rarement en une phrase, et un champ d'une ligne
                cache ce qu'on vient d'écrire. */}
            <textarea
              id="note-exo"
              value={note}
              maxLength={LIMITE_NOTE_EXERCICE}
              rows={3}
              onChange={(e) => { setNote(e.target.value); setEnregistre(false); }}
              onBlur={quitterLaNote}
              placeholder="siège 6 parfait, poignée neutre mieux…"
              className="w-full rounded-xl border border-filet bg-carte px-3 py-2.5 text-encre resize-y"
            />
            {/* Le champ s'arrêtait d'accepter des caractères sans rien dire.
                Le compteur n'apparaît qu'à l'approche : le reste du temps, il
                n'y a rien à surveiller. */}
            {note.length > LIMITE_NOTE_EXERCICE - 60 && (
              <p className="text-xs text-encre-3 mt-1 text-right chiffres tabular-nums">
                {LIMITE_NOTE_EXERCICE - note.length} caractères restants
              </p>
            )}
          </section>
        </div>

        {erreur && (
          <p role="alert" className="px-4 pb-2 text-perte text-sm shrink-0">{erreur}</p>
        )}

        {/* Les actions restent en bas, hors du défilement : le clavier pousse
            le contenu, pas le bouton d'enregistrement. */}
        {/* Rien à valider : tout est déjà enregistré. Le pied dit seulement
            où on en est, et referme. */}
        {/* Le dégagement du bas était fixe : sur un iPhone à indicateur
            d'accueil, le bouton « Fermer » tombait dans la bande réservée au
            geste système. Un appui sur deux atterrissait sur iOS plutôt que
            sur le bouton — et la fiche restait ouverte, ce qui se ressent
            comme « ça ne s'enregistre pas ». */}
        <div
          className="shrink-0 px-4 pt-3 border-t border-filet"
          style={{ paddingBottom: "calc(1.5rem + var(--marge-bas))" }}
        >
          {/*
            La ligne était vide tant qu'aucune écriture n'avait eu lieu.
            Or c'est précisément à ce moment-là qu'on cherche le bouton
            « Enregistrer » — et qu'on conclut qu'il manque. Elle dit
            maintenant, en permanence, qu'il n'y a rien à presser.
          */}
          <p aria-live="polite" className="text-xs text-encre-3 mb-2 h-4">
            {enCours
              ? "Enregistrement…"
              : enregistre
                ? "Enregistré"
                : "Enregistré automatiquement"}
          </p>
          <button
            type="button"
            onClick={() => { quitterLaNote(); onFermer(); }}
            className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-medium"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-xs uppercase tracking-wide text-encre-3 mb-1">{titre}</h3>
      <p className="text-sm text-encre-2">{children}</p>
    </section>
  );
}

function Liste({ titre, items }: { titre: string; items: string[] }) {
  return (
    <section>
      <h3 className="text-xs uppercase tracking-wide text-encre-3 mb-1">{titre}</h3>
      <ul className="space-y-1">
        {items.map((t) => (
          <li key={t} className="text-sm text-encre-2 flex gap-2">
            <span aria-hidden className="text-encre-3">·</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

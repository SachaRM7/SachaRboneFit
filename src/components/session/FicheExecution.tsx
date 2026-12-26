"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Maximize2, X } from "@/components/ui/icons";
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
  /** Le mouvement, animé ou dessiné : la première chose que montre la fiche. */
  mouvement?: ReactNode;
  onAgrandir?: () => void;
  onCoach?: () => void;
  ouvrirSur?: OngletFiche;
}
export type OngletFiche = "geste" | "machine";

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
export function FicheExecution({ contexte, nom, onFermer, onEnregistre, aide, mouvement, onAgrandir, onCoach, ouvrirSur = "geste" }: Props) {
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
  const [onglet, setOnglet] = useState<OngletFiche>(contexte.exerciseInstanceId ? ouvrirSur : "geste");
  const corps = useRef<HTMLDivElement>(null);
  const [musclesOuverts, setMusclesOuverts] = useState(false);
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

  const aMachine = Boolean(contexte.exerciseInstanceId);
  // Trois temps au plus, dans l'ordre où on les vit devant l'appareil.
  const etapes = f ? ([["Installe-toi", f.installation], ["Mets-toi en place", f.positionDepart], ["Fais le mouvement", f.execution]] as const).filter((e): e is [typeof e[0], string] => Boolean(e[1])) : [];
  const champNote = (
    <section className="fiche-note">
      <label htmlFor="note-exo">Ma note</label>
      <textarea
        id="note-exo"
        value={note}
        maxLength={LIMITE_NOTE_EXERCICE}
        rows={3}
        onChange={(e) => { setNote(e.target.value); setEnregistre(false); }}
        onBlur={quitterLaNote}
        placeholder="siège 6 parfait, poignée neutre mieux…"
      />
      {/* Le compteur n'apparaît qu'à l'approche de la limite. */}
      {note.length > LIMITE_NOTE_EXERCICE - 60 && (
        <p className="fiche-discret chiffres">{LIMITE_NOTE_EXERCICE - note.length} caractères restants</p>
      )}
      {/* Il n'y a pas de bouton « Enregistrer » : la ligne le dit, en permanence. */}
      <p aria-live="polite" className="fiche-discret">{enCours ? "Enregistrement…" : enregistre ? "Enregistré" : "Enregistré automatiquement"}</p>
      {erreur && <p role="alert" className="text-perte text-sm">{erreur}</p>}
    </section>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Détail : ${nom}`}
      className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center"
      onClick={() => { quitterLaNote(); onFermer(); }}
    >
      <div
        ref={glisse}
        className="fiche w-full max-h-[92vh] bg-papier rounded-t-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="fiche-tete">
          <h2>{nom}</h2>
          <button type="button" className="rond" onClick={() => { quitterLaNote(); onFermer(); }} aria-label="Fermer">
            <X size={20} aria-hidden />
          </button>
        </header>
        {/* Deux questions, deux onglets : « comment je fais ? » appartient au
            mouvement, « comment je me règle ? » à cet appareil et à cette personne. */}
        {aMachine && (
          <div className="fiche-onglets" role="tablist" aria-label="Fiche de l’exercice">
            {([["geste", "Le geste"], ["machine", "Ma machine"]] as const).map(([cle, libelle]) => (
              <button key={cle} type="button" role="tab" id={`fiche-onglet-${cle}`} aria-selected={onglet === cle} aria-controls={`fiche-${cle}`}
                onClick={() => { quitterLaNote(); setOnglet(cle); corps.current?.scrollTo?.({ top: 0 }); }}>{libelle}</button>
            ))}
          </div>
        )}

        {/* Le corps défile, et c'est LUI qui dégage la barre de gestes quand la
            fiche n'a pas de pied. */}
        <div ref={corps} className="fiche-corps pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div id="fiche-geste" role={aMachine ? "tabpanel" : undefined} aria-labelledby={aMachine ? "fiche-onglet-geste" : undefined} hidden={onglet !== "geste"} className="fiche-volet">
            {mouvement && (
              <div className="fiche-mouvement">
                {mouvement}
                {onAgrandir && <button type="button" className="pilule" onClick={onAgrandir}><Maximize2 size={15} aria-hidden />Voir en grand</button>}
              </div>
            )}
            {aide}

            {/* La section disparaît entièrement quand la fiche est vide. Aucun
                titre creux : la plupart des exercices n'ont pas encore de texte,
                et le répéter à chaque ouverture n'aiderait personne. */}
            {f && (
              <section aria-labelledby="fiche-comment">
                <h3 id="fiche-comment">Comment faire</h3>
                {etapes.length > 0 && (
                  <ol className="fiche-etapes">
                    {etapes.map(([titre, texte]) => <li key={titre}><strong>{titre}</strong><p>{texte}</p></li>)}
                  </ol>
                )}
                {etapes.length === 0 && f.description && <p>{f.description}</p>}
                {f.securite && <p className="fiche-securite"><strong>Sécurité</strong>{f.securite}</p>}
                {f.pointsCles && f.pointsCles.length > 0 && <Liste titre="À garder en tête" items={f.pointsCles} />}
                {f.erreursFrequentes && f.erreursFrequentes.length > 0 && <Liste titre="À éviter" items={f.erreursFrequentes} eviter />}
              </section>
            )}

            <div className="fiche-replis">
              {f && (f.amplitude || f.respiration || f.sensation) && (
                <details>
                  <summary>Pour aller plus loin<ChevronDown size={16} aria-hidden /></summary>
                  <div>
                    {f.amplitude && <Bloc titre="Amplitude">{f.amplitude}</Bloc>}
                    {f.respiration && <Bloc titre="Respiration">{f.respiration}</Bloc>}
                    {/* Un repère, jamais un verdict : voir `FicheTechnique`. */}
                    {f.sensation && <Bloc titre="Ce que tu devrais sentir">{f.sensation}</Bloc>}
                  </div>
                </details>
              )}

              {contexte.tempo && (
                <details>
                  <summary><span>Tempo</span><span className="chiffres">{contexte.tempo.brut}</span><ChevronDown size={16} aria-hidden /></summary>
                  <div>
                    {tempoHumain && <p>{tempoHumain}</p>}
                    <p className="chiffres">{tempoAvecSecondes(phases)}</p>
                    {/*
                      Le mot du MOUVEMENT d'abord, le terme du modèle ensuite :
                      « Descente » est juste sur un hack squat et faux sur un cable
                      crunch. Il vient de `phasesDuTempo`, qui croise le tempo résolu
                      avec les libellés de la fiche — jamais d'un `if slug` ici.
                    */}
                    <ul className="fiche-phases">
                      {phases.map((p) => (
                        <li key={p.cle}>
                          <span className="chiffres">{p.secondes} s</span>
                          <span><strong>{p.libelle}</strong>{p.propreAuMouvement && ` · ${p.terme.toLowerCase()}`} — {p.explication}</span>
                        </li>
                      ))}
                    </ul>
                    {/* Une convention ne se présente pas comme une prescription. */}
                    <p className="fiche-discret">
                      Notation technique : {contexte.tempo.brut}
                    </p>
                    <p className="fiche-discret">
                      {contexte.tempo.origine === "seance" ? "Prescrit pour aujourd'hui."
                        : contexte.tempo.origine === "programme" ? "Prescrit par ton programme."
                        : contexte.tempo.origine === "defaut"
                          ? "Repère général, faute de consigne propre à ce mouvement."
                          : "Tempo propre à ce mouvement."}
                    </p>
                    {/* Signalement, pas confirmation : l'absence de réponse reste
                        « inconnu », jamais « respecté ». */}
                    <button type="button" aria-pressed={tempoSignale} className="fiche-signal" onClick={() => signalerTempo(instanceId, tempoSignale ? null : false)}>
                      {tempoSignale ? "Tempo non tenu — signalé" : "Je n'ai pas tenu ce tempo"}
                    </button>
                  </div>
                </details>
              )}

              {(contexte.musclesPrincipaux.length > 0 || contexte.musclesSecondaires.length > 0) && (
                <details onToggle={(e) => setMusclesOuverts(e.currentTarget.open)}>
                  <summary>Muscles travaillés<ChevronDown size={16} aria-hidden /></summary>
                  <div>
                    <p>
                      {libelleMuscles(contexte.musclesPrincipaux)}
                      {contexte.musclesSecondaires.length > 0 && <span className="fiche-discret">{" · aussi "}{libelleMuscles(contexte.musclesSecondaires)}</span>}
                    </p>
                    {musclesOuverts && (
                      <Mannequin
                        mode="exercice"
                        musclesPrincipaux={contexte.musclesPrincipaux}
                        musclesSecondaires={contexte.musclesSecondaires}
                        face={faceMuscles}
                        onFaceChange={setFaceMuscles}
                      />
                    )}
                  </div>
                </details>
              )}
            </div>
            {!aMachine && champNote}
          </div>

          {aMachine && (
            <div id="fiche-machine" role="tabpanel" aria-labelledby="fiche-onglet-machine" hidden={onglet !== "machine"} className="fiche-volet">
              <section aria-label="Réglages de cet appareil">
                {contexte.reglages.length === 0 && (
                  <p className="fiche-vide">
                    {contexte.peutDecrire
                      ? "Note ici ton siège, ton dossier, ta poignée : tu les retrouveras à chaque séance."
                      : "Aucun réglage spécifique n’est encore documenté pour cette machine. Le compte qui tient cette salle peut les décrire."}
                  </p>
                )}
                <div className="fiche-reglages">
                  {contexte.reglages.map((r) => (
                    <div key={r.cle} data-large={r.definition.type === "choix" || r.definition.type === "texte" || undefined}>
                      <label htmlFor={`r-${r.cle}`}>
                        {r.libelle}
                        {r.definition.type === "cran" && r.definition.min != null && r.definition.max != null && (
                          <small>{r.definition.min}–{r.definition.max}</small>
                        )}
                      </label>
                      {r.definition.type === "choix" ? (
                        <select id={`r-${r.cle}`} value={brouillon[r.cle] ?? ""} onChange={(e) => choisir(r.cle, e.target.value)}>
                          <option value="">À régler</option>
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
                          placeholder="À régler"
                          className="chiffres"
                        />
                      )}
                      {refus[r.cle] && <p role="alert">{refus[r.cle]}</p>}
                    </div>
                  ))}
                </div>
                {contexte.peutDecrire && contexte.exerciseInstanceId && (
                  <DeclarerReglage
                    exerciseInstanceId={contexte.exerciseInstanceId}
                    exerciseId={contexte.exerciseId}
                    onDeclare={(reglages) => {
                      // Le brouillon accueille la nouvelle clé sans valeur : le
                      // champ est saisissable immédiatement, dans la foulée du geste.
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
              {champNote}
            </div>
          )}
        </div>

        {onCoach && (
          <div className="fiche-pied">
            <button type="button" onClick={() => { quitterLaNote(); onCoach(); }}>
              <MascotteCoach etat="technique" taille="normal" presence="discrete" />
              <span><strong>Une question sur cet exercice ?</strong>Demande au coach</span>
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return <p><strong>{titre}</strong>{children}</p>;
}

function Liste({ titre, items, eviter = false }: { titre: string; items: string[]; eviter?: boolean }) {
  const Icone = eviter ? X : Check;
  return (
    <div className="fiche-liste" data-eviter={eviter || undefined}>
      <h4>{titre}</h4>
      <ul>{items.map((t) => <li key={t}><Icone size={15} aria-hidden /><span>{t}</span></li>)}</ul>
    </div>
  );
}

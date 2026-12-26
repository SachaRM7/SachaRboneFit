"use client";
import { DeclarerContexte, ActionsCoachLive, useCoach } from "@/components/coach/ContexteCoach";
import { Suspense, useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSessionStore, type DraftSet } from "@/stores/sessionStore";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Zap, X } from "@/components/ui/icons";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { SeancePrete } from "@/components/session/SeancePrete";
import { EnteteLive } from "@/components/session/EnteteLive";
import { RestTimer } from "@/components/session/RestTimer";
import { useEcranAllume } from "@/components/session/useEcranAllume";
import { useGlisserPourFermer } from "@/components/ui/useGlisserPourFermer";
import { type ExercicePrescrit } from "@/components/session/types";
import { VueFocus } from "@/components/session/VueFocus";
import { ListeCompacte } from "@/components/session/ListeCompacte";
import type { SerieValidee } from "@/components/session/useSaisieSeries";
import {
  avancement,
  exerciceAffiche,
  CLE_VUE_LIVE,
  vueParDefaut,
  ligneeDe,
  slotsARemplir,
  type VueLive,
} from "@/lib/live/vue-live";
import { BandeauAdaptation } from "@/components/session/BandeauAdaptation";
import { initAudioContext, playBeep } from "@/lib/audio/beep";

import { ChangerDeLieu } from "@/components/session/ChangerDeLieu";
import { SOSMachineOccupee } from "@/components/session/SOSMachineOccupee";
import { RemplacerExercice } from "@/components/session/RemplacerExercice";
import { SOSDouleur } from "@/components/session/SOSDouleur";
import { SOSEnergie } from "@/components/session/SOSEnergie";
import { SOSEtat } from "@/components/session/SOSEtat";
import { envoyerIncident } from "@/components/session/incident-en-vol";
import { SOSSymptome } from "@/components/session/SOSSymptome";
import { SOSTempsDepasse } from "@/components/session/SOSTempsDepasse";
import { ClotureSeance } from "@/components/session/ClotureSeance";
import { ProactiveAlert } from "@/components/coach/ProactiveAlert";
import { ObservateurSeance } from "@/components/session/ObservateurSeance";
import { modeSaisieEffort } from "@/lib/engine/reserve";
import { resoudreMascotteLive } from "@/lib/coach/resoudre-mascotte";
import { signalerAuCoach } from "@/components/coach/mascotte3d/vie";
import type {
  ExerciseInstanceWithExercise,
  SubstituteResult,
} from "@/lib/engine/substitutions";
import type { ExerciceRestant } from "@/lib/sos/types";
import type { ExerciceAvecMuscles } from "@/lib/sos/douleur";
import {
  ordreActionnable,
  prochaineEtape,
  reportesDepuisIncidents,
} from "@/lib/live/continuite-seance";

/*
 * `etat` est le CHOISISSEUR, `energie` et `symptome` les deux destinations.
 *
 * Trois états plutôt que deux parce que les deux écrans d'arrivée restent
 * distincts : une baisse d'énergie et une nausée ne se saisissent pas de la
 * même façon, et ne s'enregistrent pas dans le même type d'incident.
 */
type ModaleSOS =
  | "machine"
  | "douleur"
  | "etat"
  | "energie"
  | "symptome"
  | "temps"
  | null;

/** Le rôle vient de la base en texte libre : on le ramène aux trois valeurs du moteur. */
function normaliserRole(
  role: string | null | undefined,
): ExerciceRestant["categorie_role"] {
  return role === "pilier" || role === "substitut" ? role : "accessoire";
}

interface SeanceChargee {
  tours?: number;
  nom: string;
  salleNom?: string | null;
  /** Durées déclarées à l'onboarding, pour le chronomètre de séance. */
  dureeCibleMinutes?: number | null;
  dureeMaxMinutes?: number | null;
  /** Phase du cycle : la calibration ne demande pas la même chose en séance. */
  phaseCycle?: string | null;
  feuBiologiqueJour?: string | null;
  volumeAjustePct?: number | null;
  volumeAjusteRaison?: string | null;
  exercices: (ExercicePrescrit & {
    categorieRole?: string;
    musclesPrincipaux?: string[];
    formatEffort?: import("@/lib/engine/mesures").FormatEffort | null;
    /** La lignée du slot, telle que le serveur la connaît. Voir `lirePlan`. */
    lignee?: string[];
  })[];
}

/** Le bip pour l'oreille, le Coach pour l'œil. Hors du composant : le minuteur attend une fonction stable. */
function finDuRepos() {
  playBeep();
  signalerAuCoach("repos_atteint");
}

export default function PageSeanceLive() {
  return (
    <Suspense fallback={<div className="p-4 text-encre-3">Chargement…</div>}>
      <ContenuSeanceLive />
    </Suspense>
  );
}

/**
 * Écran de séance.
 *
 * Il empilait auparavant TOUS les exercices sur une seule page : le
 * `currentExerciseIndex` du store était mis à jour mais ne pilotait aucun
 * affichage, et le timer de repos ne démarrait jamais — le handler qui le
 * déclenche n'était appelé par aucun composant.
 */
function ContenuSeanceLive() {
  const { templateId } = useParams();
  const searchParams = useSearchParams();
  const gymId = searchParams.get("gymId") || "";
  const sessionId = searchParams.get("sessionId") || "";
  // Le check-in arrive ici avec un plan déjà construit : on le montre, et la
  // séance ne s'ouvre — chronomètre compris — qu'au geste « Démarrer ».
  const apercu = searchParams.get("apercu") === "1";
  const rotationTemplateId = searchParams.get("rotationTemplateId") || "";
  const router = useRouter();

  const {
    active,
    start,
    basculerPause,
    hydraterSets,
    hydraterLignees,
    hydraterDeferredExercises,
    setCurrentExerciseIndex,
    setNotes,
    noterSubstitution,
    startRest,
    skipRest,
    clearRest,
    extendRest,
    skipExercises,
    deferExercise,
    allegerExercises,
  } = useSessionStore();

  const [seance, setSeance] = useState<SeanceChargee | null>(null);
  const [chargement, setChargement] = useState(true);
  // Distinguer « ce gabarit n'a pas pu être lu » de « ce gabarit est vide ».
  // Les deux menaient au même écran, et le second est un mensonge quand c'est
  // le premier qui s'est produit.
  const [echecLecture, setEchecLecture] = useState(false);
  const timerVisible = Boolean(active?.restDurationSeconds);
  // L'écran ne se verrouille pas pendant la séance — sinon le repos se fige et le bip se perd.
  useEcranAllume(Boolean(active));
  /* Le tiroir du Coach : ouvert par un geste, jamais par un événement. */
  const { ouvrir: ouvrirCoach } = useCoach();
  /*
   * Un exercice vient d'être bouclé : le Coach le salue, brièvement.
   *
   * État d'écran, pas de donnée : rien n'est persisté, et il s'efface tout
   * seul. La navigation, elle, a déjà eu lieu — la mascotte accompagne la
   * transition, elle ne la commande pas.
   */
  const [exerciceSalue, setExerciceSalue] = useState(false);
  const [audioPret, setAudioPret] = useState(false);
  const [modaleSOS, setModaleSOS] = useState<ModaleSOS>(null);

  /*
   * La vue choisie — Focus par défaut, retenue localement.
   *
   * Localement, parce qu'elle décrit un APPAREIL et un moment, pas une
   * personne : on veut Focus sur le téléphone en salle et souvent Liste sur un
   * écran large. En faire un réglage de compte imposerait de le synchroniser
   * et de le migrer pour une valeur qui change en changeant d'écran.
   *
   * `useState` avec initialisation paresseuse : `localStorage` n'existe pas au
   * rendu serveur, et le lire pendant le rendu produirait une hydratation
   * incohérente.
   */
  const [vue, setVue] = useState<VueLive>("focus");
  useEffect(() => {
    // Le premier rendu reste identique au serveur. La préférence d'appareil
    // est appliquée au cadre suivant, une fois l'hydratation achevée.
    const cadre = window.requestAnimationFrame(() => {
      try {
        setVue(vueParDefaut(window.localStorage.getItem(CLE_VUE_LIVE)));
      } catch {
        // Navigation privée, stockage refusé : Focus reste le défaut.
      }
    });
    return () => window.cancelAnimationFrame(cadre);
  }, []);

  const choisirVue = (v: VueLive) => {
    setVue(v);
    try {
      window.localStorage.setItem(CLE_VUE_LIVE, v);
    } catch {
      // La préférence ne survivra pas au rechargement, la séance si.
    }
  };
  // Changer de lieu se décide avant de commencer, pas en pleine série : le
  // panneau reste replié tant qu'on ne le demande pas.
  const [changementDeLieu, setChangementDeLieu] = useState(false);
  const [aidesOuvertes, setAidesOuvertes] = useState(false);
  const [dureeSOSMin, setDureeSOSMin] = useState(0);
  const [parcSalle, setParcSalle] = useState<ExerciseInstanceWithExercise[]>(
    [],
  );
  const [musclesCourbatures, setMusclesCourbatures] = useState<string[]>([]);

  // --- Chargement du plan (le template n'est qu'un repli) ---
  useEffect(() => {
    let annule = false;

    const source = sessionId
      ? fetch(`/api/seance-du-jour?sessionLogId=${sessionId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((plan) =>
            plan?.items?.length
              ? {
                  nom: plan.nom ?? "Séance",
                  salleNom: plan.salleNom ?? null,
                  tours: plan.seance.street?.rounds,
                  feuBiologiqueJour: plan.seance.feuBiologiqueJour,
                  volumeAjustePct: plan.seance.volumeAjustePct,
                  volumeAjusteRaison: plan.seance.volumeAjusteRaison,
                  phaseCycle: plan.phaseCycle ?? null,
                  dureeCibleMinutes: plan.dureeCibleMinutes ?? null,
                  dureeMaxMinutes: plan.dureeMaxMinutes ?? null,
                  exercices: plan.items,
                }
              : null,
          )
          .catch(() => null)
      : Promise.resolve(null);

    source
      .then(
        (plan) =>
          plan ??
          fetch(`/api/sessions/${templateId}`)
            // Le repli est le dernier filet : il rend une ligne par exercice
            // programmé, sans consulter ni la salle ni l'état du jour. Sa réponse
            // était lue sans regarder le statut — un 500 donnait un corps
            // `{ error }`, donc `t.exercises` valait `undefined`, donc `[]`, et
            // l'écran annonçait « Aucun exercice dans cette séance ». Une panne
            // serveur se présentait comme un programme vide, et c'est ce qui a
            // fait chercher la cause dans les données pendant des heures.
            .then((r) =>
              r.ok
                ? r.json()
                : Promise.reject(new Error(`gabarit illisible (${r.status})`)),
            )
            .then((t) => ({
              nom: t.nom,
              // Un gabarit peut mêler deux lieux : on n'en nomme un que s'il est seul.
              salleNom: ((noms: string[]) => (noms.length === 1 ? noms[0] : null))(
                [...new Set<string>((t.exercises ?? []).map((e: { gymNom?: string }) => e.gymNom).filter(Boolean))],
              ),
              // Sans elle, une calibration ouverte par le repli réclamait un RPE.
              phaseCycle: t.phaseCycle ?? null,
              exercices: t.exercises ?? [],
            })),
      )
      .then((s: SeanceChargee) => {
        if (!annule) {
          setSeance(s);
          /*
           * Les lignées viennent du plan SERVEUR, pas seulement du brouillon.
           *
           * Le store persisté suffisait à un rafraîchissement ; il ne survit
           * pas à un `localStorage` purgé. Or les séries reviennent bien de
           * Postgres : sans cette ligne, la machine substituée repartait à 0/3
           * alors qu'une série avait été soulevée sur l'ancienne.
           */
          hydraterLignees(
            s.exercices.map((e) => e.lignee ?? []).filter((l) => l.length > 1),
          );
          setChargement(false);
        }
      })
      .catch(() => {
        if (annule) return;
        setEchecLecture(true);
        setChargement(false);
      });

    if (gymId) {
      fetch(`/api/exercise-instances?gymId=${gymId}&sessionLogId=${sessionId}`)
        .then((r) => r.json())
        .then((d) => !annule && Array.isArray(d) && setParcSalle(d))
        .catch(() => {});
    }

    fetch(`/api/daily-state?date=${new Date().toISOString().slice(0, 10)}`)
      .then((r) => r.json())
      .then((d) => {
        if (annule || !d?.courbatures) return;
        setMusclesCourbatures(
          d.courbatures
            .filter((c: { intensite: number }) => c.intensite >= 7)
            .map((c: { muscle: string }) => c.muscle),
        );
      })
      .catch(() => {});

    return () => {
      annule = true;
    };
    // `hydraterLignees` vient de Zustand : sa référence est stable pour la vie
    // du store. L'ajouter ne changerait rien et relancerait le chargement de la
    // séance à la moindre recréation du store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, gymId, sessionId]);

  /**
   * Le store doit porter l'identifiant réel de la ligne `session_logs`.
   *
   * Il le CRÉAIT aussi, et c'est ce qui a produit la séance fantôme : arriver
   * sur cet écran sans `sessionId` déclenchait un `POST /api/sessions` depuis
   * un effet de rendu. Aucun geste, aucune intention — un simple affichage
   * suffisait à ouvrir une séance en base. Après la clôture d'une vraie
   * calibration, une redirection parasite est passée par ici et a créé une
   * « Calibration B — 0/6 exercices » immédiatement après l'enregistrement.
   *
   * Il ne reste donc que le rattachement. La création demande un geste, plus
   * bas, et rien ne naît d'un rendu.
   */
  useEffect(() => {
    if (active || !seance || !sessionId || apercu) return;
    start({ id: sessionId, seanceTemplateId: templateId as string, gymId });
  }, [seance, active, sessionId, apercu, templateId, gymId, start]);

  /**
   * Ouvrir la séance, sur demande explicite.
   *
   * C'est le seul chemin de création restant depuis cet écran. Le chemin
   * normal reste `/session/start`, qui construit le plan du jour et transmet
   * l'identifiant dans l'URL ; celui-ci sert quand on atterrit ici sans être
   * passé par là.
   */
  const [ouverture, setOuverture] = useState(false);
  const demarrer = useCallback(async () => {
    if (ouverture) return;
    setOuverture(true);
    signalerAuCoach("seance_demarree");
    if (sessionId) {
      start({ id: sessionId, seanceTemplateId: templateId as string, gymId });
      router.replace(`/sessions/new/${templateId}?${new URLSearchParams({ gymId, sessionId })}`);
      return;
    }
    try {
      const date = new Date().toISOString().slice(0, 10);

      /*
       * Ouvrir une séance, c'est CONSTRUIRE son plan — pas seulement écrire
       * une ligne.
       *
       * Première version de ce bouton : un `POST /api/sessions`, qui ne crée
       * que la ligne `session_logs`. La séance existait donc sans plan, et
       * l'écran retombait sur la lecture du gabarit — le chemin de repli, sans
       * charges suggérées ni prescription du jour. On avait remplacé une
       * création non demandée par une création incomplète.
       *
       * Le chemin normal, `/session/start`, appelle le constructeur. Celui-ci
       * fait la même chose, avec le même service : deux portes, une seule
       * façon d'ouvrir une séance.
       */
      if (gymId) {
        const res = await fetch("/api/seance-du-jour", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date,
            gymId,
            seanceTemplateId: templateId,
            ...(rotationTemplateId ? { rotationTemplateId } : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const resultat: { seance: { id: string } } = await res.json();
        start({
          id: resultat.seance.id,
          seanceTemplateId: templateId as string,
          gymId,
        });

        /*
         * L'identifiant part dans l'URL, et ce n'est pas cosmétique.
         *
         * Sans lui, un rechargement ne retrouvait la séance que par le
         * brouillon persisté dans le navigateur : vidé, expiré ou ouvert dans
         * un autre onglet, l'écran aurait proposé de démarrer une seconde fois
         * ce qui existait déjà. Et l'écran serait resté sur la lecture de
         * repli, alors que le plan vient d'être construit.
         *
         * Avec l'identifiant dans l'adresse, la reprise ne dépend plus de rien
         * d'autre — c'est ce que fait `/session/start` depuis toujours.
         */
        const params = new URLSearchParams({
          gymId,
          sessionId: resultat.seance.id,
        });
        router.replace(`/sessions/new/${templateId}?${params.toString()}`);
        return;
      }

      /*
       * Sans lieu connu, on ne peut pas construire de plan : le parc décide de
       * ce qui est faisable. On ouvre alors la séance telle quelle, comme
       * avant — l'écran lira le gabarit, et rien n'est perdu.
       */
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          seanceTemplateId: templateId,
          gymId: null,
        }),
      });
      if (!res.ok) throw new Error();
      const creee: { id: string } = await res.json();
      start({ id: creee.id, seanceTemplateId: templateId as string, gymId });
      router.replace(`/sessions/new/${templateId}?sessionId=${creee.id}`);
    } catch {
      toast.error("Impossible de démarrer la séance");
      setOuverture(false);
    }
  }, [ouverture, templateId, gymId, sessionId, rotationTemplateId, start, router]);

  /**
   * Le pilier et le profil de l'exercice affiché.
   *
   * Le plan ne les transporte pas — il décrit une prescription, pas un
   * mouvement. On les retrouve dans le parc de la salle, qui les porte depuis
   * que sa lecture joint `exercises`.
   */
  const pilierDe = (e: ExercicePrescrit) =>
    parcSalle.find((i) => i.id === e.id)?.pilier ?? "";
  const profilDe = (e: ExercicePrescrit) =>
    parcSalle.find((i) => i.id === e.id)?.profilTension ?? "";

  /**
   * La carte devient le nouvel exercice, une fois le serveur d'accord.
   *
   * Ce qui SUIT la substitution : les séries, qui s'enregistreront sous la
   * nouvelle instance — c'est tout l'objet du remplacement. Ce qui ne suit
   * pas : la charge suggérée et l'historique. Ils appartiennent à l'appareil
   * qu'on quitte, et les recopier ferait croire à une continuité qui n'existe
   * pas entre deux machines.
   *
   * La prescription, elle, se conserve : on remplace un mouvement, pas un
   * volume de travail.
   */
  const parcPour = (id: string) => {
    const groupe = parcSalle.find((x) => x.id === id)?.street?.groupe;
    return groupe
      ? parcSalle.filter((x) => x.id === id || (x.street?.possible && x.street.groupe === groupe))
      : parcSalle;
  };
  const remplacer = (ancienId: string, choix: SubstituteResult) => {
    const instance = parcSalle.find((i) => i.id === choix.exerciseInstanceId);
    /*
     * La lignée d'abord : elle retient que ce SLOT de prescription a déjà été
     * occupé par l'ancienne machine.
     *
     * Sans elle, la nouvelle repartait à 0/3 alors qu'une série avait été
     * soulevée — trois séries prescrites, quatre réalisées. Et comme elle vit
     * dans le store persisté, un rafraîchissement ne la perd pas.
     */
    noterSubstitution(ancienId, choix.exerciseInstanceId);
    setSeance((s) =>
      s
        ? {
            ...s,
            exercices: s.exercices.map((e) =>
              e.id !== ancienId
                ? e
                : {
                    ...e,
                    id: choix.exerciseInstanceId,
                    exerciseId: instance?.exerciseId ?? null,
                    nom: choix.exerciseName,
                    machineNom: choix.machineName ?? "",
                    slug: instance?.slug ?? null,
                    formatEffort: instance?.formatEffort ?? null,
                    musclesPrincipaux: instance?.musclesPrincipaux ?? [],
                    conventionCharge: instance?.conventionCharge ?? null,
                    natureCharge: instance?.natureCharge ?? null,
                    incrementsPossibles: instance?.incrementsPossibles ?? [],
                    poidsNonCompte: instance?.poidsNonCompte ?? null,
                    musclesSecondaires: instance?.musclesSecondaires ?? [],
                    chargeCible: null,
                    premiereCharge: undefined,
                    paliersCharges: null,
                    chargeMinimale: null,
                    chargeMax: null,
                    historiqueSeances: [],
                    historiqueMesures: [],
                    cibleStreet: instance?.street?.cible ?? null,
                    ...(instance?.street && {
                      fourchetteRepsMin: instance.street.quantite,
                      fourchetteRepsMax: instance.street.quantite,
                      tempo: null,
                    }),
                    chargeSuggeree: null,
                    repsSuggerees: null,
                    messageProgression: null,
                    motifProgression: null,
                    historique: [],
                    raisonSubstitution: `À la place de ${e.nom}`,
                  },
            ),
          }
        : s,
    );
  };

  const interaction = useCallback(async () => {
    if (!audioPret) {
      await initAudioContext();
      setAudioPret(true);
    }
  }, [audioPret]);

  /**
   * Une série vient d'être validée : lancer le repos, et enchaîner s'il y a lieu.
   *
   * L'ORDRE N'EST PAS UN DÉTAIL.
   *
   * `startRest` mémorise l'exercice auquel le repos se rattache, et
   * `intervalleDepuisLaSeriePrecedente` compare cet index à l'exercice courant
   * pour décider si l'intervalle mesuré veut dire quelque chose. Naviguer AVANT
   * de démarrer le repos rattacherait celui-ci à l'exercice suivant : la mesure
   * `repos_reel_secondes` changerait silencieusement de sens, et deux séances
   * enregistrées de part et d'autre de ce lot cesseraient d'être comparables.
   *
   * On démarre donc le repos sur l'exercice QUI VIENT D'ÊTRE TERMINÉ — la
   * sémantique historique, inchangée — puis on navigue.
   *
   * POURQUOI L'ENCHAÎNEMENT EST AUTOMATIQUE
   *
   * « Exercice suivant » demandait un appui qui n'apporte aucune décision : on
   * vient de finir, il n'y a rien d'autre à faire. Le repos monte devant, et
   * l'exercice suivant est déjà chargé derrière — au moment où l'on referme la
   * feuille, on est au bon endroit sans avoir rien touché.
   */
  const lancerRepos = ({ exerciseInstanceId, reposSecondes, exerciceTermine }: SerieValidee) => {
    // Un exercice terminé a déjà son état, « bien joué » : le hochement est pour les autres.
    if (!exerciceTermine) signalerAuCoach("serie_validee");
    const indexTermine = Math.max(
      0,
      visibles.findIndex((e) => e.id === exerciseInstanceId),
    );

    const derniereSerie = exerciceTermine && etats.every(
      (e, i) => i === indexTermine || e.statut === "termine",
    );
    if (!derniereSerie && reposSecondes && reposSecondes > 0) {
      startRest(reposSecondes, indexTermine);
    }

    /*
     * Le dernier exercice de la séance ne mène nulle part.
     *
     * Pas de navigation vers un index qui n'existe pas, et pas de « prochaine »
     * inventée : l'écran reste sur l'état « exercice terminé », d'où l'on
     * termine la séance.
     */
    if (!exerciceTermine) {
      if (seance?.tours && visibles.length > 1) {
        for (let pas=1;pas<visibles.length;pas++) {
          const suivant=(indexTermine+pas)%visibles.length;
          const ligne=etats[suivant];
          if (ligne && ligne.faites<ligne.cibles && !active?.deferredExerciseIds?.includes(ligne.id)) {
            setCurrentExerciseIndex(suivant);
            break;
          }
        }
      }
      return;
    }

    /* Deux à trois secondes, puis l'écran reprend son cours. Le comportement de
       navigation ci-dessous est celui d'avant ce lot, inchangé. */
    setExerciceSalue(true);
    setTimeout(() => setExerciceSalue(false), 2600);

    const frais = useSessionStore.getState().active;
    // Le contrôleur de série vient d'attester que CE slot est rempli. On
    // applique ce seul fait à l'avancement déjà partagé par Focus et Liste,
    // sans créer un second calcul concurrent.
    const etatsApres = etats.map((etat, i) =>
      i === indexTermine
        ? { ...etat, faites: etat.cibles, statut: "termine" as const }
        : etat,
    );
    const suite = prochaineEtape(
      etatsApres,
      frais?.deferredExerciseIds ?? [],
      indexTermine,
    );
    if (suite.index !== null) setCurrentExerciseIndex(suite.index);
    if (suite.origine === "reporte") {
      toast.info(
        `Il reste ${suite.reportesRestants} exercice${suite.reportesRestants > 1 ? "s" : ""} reporté${suite.reportesRestants > 1 ? "s" : ""}.`,
      );
    }
  };

  /**
   * « Passer » : le repos est écourté volontairement.
   *
   * Le geste appelait `clearRest`, indistinguable d'une fermeture ordinaire —
   * skipper trois repos de 120 s ne laissait donc aucune trace exploitable
   * pendant la séance.
   */
  const passerRepos = () => {
    const repos = useSessionStore.getState().active;
    const atteint = repos?.restStartTimestamp != null && repos.restDurationSeconds != null
      && Date.now() - repos.restStartTimestamp >= repos.restDurationSeconds * 1000;
    if (atteint) clearRest();
    else skipRest();
  };

  /**
   * Le repos se replie en pastille, et la séance redevient accessible.
   *
   * La feuille couvrait tout l'écran pendant deux minutes : impossible de
   * relire la série d'avant ou d'ouvrir la technique sans écourter le repos.
   * Toucher le voile la replie désormais en un minuteur rond.
   *
   * On retient le DÉBUT du repos replié plutôt qu'un simple booléen : un
   * nouveau repos a un autre début, et remonte donc en grand de lui-même.
   *
   * La métamorphose passe par les View Transitions quand le navigateur les
   * connaît (feuille et pastille portent le même `view-transition-name`) ;
   * sinon la pastille apparaît avec sa propre animation.
   */
  const [reposReduitDepuis, setReposReduitDepuis] = useState<number | null>(null);
  const reposReduit = active?.restStartTimestamp != null && reposReduitDepuis === active.restStartTimestamp;
  const basculerRepos = (reduire: boolean) => {
    const appliquer = () => setReposReduitDepuis(reduire ? (active?.restStartTimestamp ?? null) : null);
    const doc = document as Document & { startViewTransition?: (maj: () => void) => unknown };
    const mouvementReduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && !mouvementReduit) {
      doc.startViewTransition(() => flushSync(appliquer));
    } else {
      appliquer();
    }
  };
  // Tirer la feuille de repos vers le bas la replie en pastille.
  const glisseRepos = useGlisserPourFermer<HTMLDivElement>(reposReduit ? null : () => basculerRepos(true));

  /*
   * Consigner un incident, sans jamais retenir personne.
   *
   * La version précédente postait avec un `fetch` ORDINAIRE. Une requête
   * ordinaire est liée au document qui l'a émise : quand le geste qui la
   * déclenche est suivi d'une navigation — « Terminer la séance » pousse vers
   * `/finish` — le navigateur l'annule, et sur Safari mobile presque toujours.
   *
   * Le symptôme le plus sérieux d'une séance était donc aussi le seul à pouvoir
   * se perdre. `envoyerIncident` poste en `keepalive` et rend la main
   * immédiatement : la requête survit au démontage, l'arrêt n'attend rien.
   *
   * Synchrone, et sans valeur de retour : aucun appelant ne peut l'attendre.
   */
  /*
   * La reprise : ce que la BASE porte fait autorité.
   *
   * Le brouillon local protège déjà d'un rafraîchissement. Il ne protège pas
   * d'un `localStorage` vidé — navigation privée, nettoyage iOS sous pression
   * mémoire, autre appareil. On relit donc les séries déjà persistées et on
   * complète le brouillon avec celles qu'il ignore.
   *
   * Une seule requête, après le premier rendu : elle ne retarde pas l'accès à
   * la première série.
   */
  useEffect(() => {
    if (!active?.id) return;
    let annule = false;
    void (async () => {
      try {
        const [seriesRes, incidentsRes] = await Promise.all([
          fetch(`/api/session-logs/${active.id}/series`),
          fetch(`/api/incidents?session_id=${active.id}`),
        ]);
        if (annule) return;
        if (seriesRes.ok) {
          const lignes: DraftSet[] = await seriesRes.json();
          if (Array.isArray(lignes) && lignes.length > 0) hydraterSets(lignes);
        }
        if (incidentsRes.ok && seance) {
          const incidents: Array<{
            type?: string;
            decision?: string;
            contexte?: Record<string, unknown>;
          }> = await incidentsRes.json();
          const reportes = reportesDepuisIncidents(incidents, seance.exercices);
          hydraterDeferredExercises(reportes);
        }
      } catch {
        // Hors ligne : le brouillon local reste, et la clôture réécrira tout.
      }
    })();
    return () => {
      annule = true;
    };
    // Une seule fois par séance : `active.id` ne change pas en cours de route.
  }, [active?.id, hydraterDeferredExercises, hydraterSets, seance]);

  const enregistrerIncident = (data: {
    type: string;
    contexte: Record<string, unknown>;
    decision: string;
  }): void => {
    // Possible depuis que le store porte l'identifiant réel : cet appel
    // renvoyait auparavant 403 à chaque fois, en silence.
    if (!active?.id) return;
    envoyerIncident(
      { sessionLogId: active.id, ...data },
      // Les SOS qui ne naviguent pas restent à l'écran : ils peuvent encore
      // être prévenus. Sur le chemin de l'arrêt, ce toast tombe après la
      // navigation — et dire que le signalement n'est pas passé reste utile.
      { onEchec: () => toast.error("Incident non enregistré") },
    );
  };

  if (chargement) return <div className="p-4 text-encre-3">Chargement…</div>;
  if (active?.pauseDepuis != null && active.seanceTemplateId === templateId) {
    return <main className="live-session p-5">
      <section className="mx-auto max-w-md space-y-5 rounded-3xl bg-carte p-6">
        <p className="eyebrow">{seance?.nom}</p>
        <h1 className="text-3xl font-semibold">Séance en pause</h1>
        <p>{active.sets.length} série(s) dans le carnet. Le repos et la durée sont suspendus.</p>
        <button type="button" className="geste min-h-14" onClick={basculerPause}>
          Reprendre la séance
        </button>
        <Button className="w-full" variant="outline" onClick={() => router.push("/")}>Reprendre plus tard</Button>
      </section>
    </main>;
  }
  if (echecLecture) {
    return (
      <div className="px-5 py-4 space-y-3">
        <p className="text-perte font-semibold">
          Je n&apos;ai pas pu lire cette séance
        </p>
        <p className="text-encre-2 text-sm">
          Ton programme n&apos;est pas en cause : c&apos;est la lecture qui a
          échoué. Réessaie — si ça persiste, c&apos;est côté serveur.
        </p>
        <Button
          variant="outline"
          className="w-full border-filet bg-carte text-encre"
          onClick={() => router.refresh()}
        >
          Réessayer
        </Button>
      </div>
    );
  }
  if (!seance)
    return <div className="p-4 text-encre-3">Séance introuvable</div>;

  /*
   * Rien n'a encore été ouvert : on demande, on ne décide pas.
   *
   * Ce que l'écran montre ici est le programme, pas une séance en cours — et
   * la base ne porte aucune ligne tant que le bouton n'a pas été touché.
   */
  if (!active && (!sessionId || apercu)) {
    return (
      <SeancePrete
        nom={seance.nom}
        salleNom={seance.salleNom}
        exercices={seance.exercices}
        volumeAjustePct={seance.volumeAjustePct}
        volumeAjusteRaison={seance.volumeAjusteRaison}
        modifierHref={`/sessions/new/${templateId}/edit`}
        ouverture={ouverture}
        onRetour={() => router.back()}
        onDemarrer={() => void demarrer()}
      />
    );
  }

  const exercicesSkippes = active?.skippedExerciseIds ?? [];
  const exercicesReportes = active?.deferredExerciseIds ?? [];
  const reductionsRPE = active?.rpeReductions ?? {};
  const visibles = seance.exercices.filter(
    (e) => !exercicesSkippes.includes(e.id),
  );

  /*
   * L'avancement est calculé UNE fois, et les deux vues le lisent.
   *
   * Focus et Liste montrent la même séance : si chacune déduisait de son côté
   * « où en est-on », elles finiraient par se contredire — 2/3 ici, 3/3 là.
   * Toute cette logique vit dans `lib/live/vue-live.ts`, hors de React et
   * testée pour elle-même.
   */
  const etats = avancement(
    visibles.map((e) => ({
      id: e.id,
      nom: e.nom,
      seriesCibles: e.seriesCibles,
    })),
    active?.sets ?? [],
    // Après substitution, les séries faites sur l'ancienne machine comptent
    // pour le slot : la liste compacte doit dire 1/3, pas 0/3.
    active?.lignees ?? [],
  );

  /*
   * `currentExerciseIndex` redevient une VRAIE navigation.
   *
   * Il disait auparavant « le premier exercice non terminé », recalculé à
   * chaque rendu : ouvrir le 4 pour préparer sa machine renvoyait au 2 dès la
   * série suivante. Il porte maintenant ce que la personne a choisi de
   * regarder, et `exerciceAffiche` ne le corrige que s'il ne désigne plus rien.
   */
  const index = exerciceAffiche(etats, active?.currentExerciseIndex ?? null);
  const courant = visibles[index];
  const seanceTerminee = visibles.length > 0 && etats.every((e) => e.statut === "termine");
  const reportesIncomplets = etats.filter(
    (e) => e.statut !== "termine" && exercicesReportes.includes(e.id),
  );
  const idsReportesIncomplets = reportesIncomplets.map((e) => e.id);

  /*
   * Ce que le minuteur de repos annonce.
   *
   * Purement informatif, et volontairement DÉRIVÉ de `slotsARemplir` plutôt que
   * recompté : un second décompte de « la prochaine série » finirait par
   * annoncer la série 3 pendant que l'écran en demande une autre. `null` quand
   * l'exercice est fini — il n'y a alors pas de prochaine série ici, et en
   * inventer une serait un mensonge.
   */
  /*
   * LE VISAGE DU COACH PENDANT CETTE SÉANCE — un seul, résolu une fois.
   *
   * La règle absolue : UNE présence forte par surface. Sans ce point unique,
   * le Live pourrait montrer « repos », « intervention » et « training » en même
   * temps, et la mascotte cesserait de vouloir dire quoi que ce soit.
   *
   * Ce que ce calcul NE fait pas : décider. Il lit des faits déjà établis —
   * une modale de douleur ouverte, un minuteur en cours, l'historique de
   * l'entrée affichée — et choisit l'image. Voir `lib/coach/resoudre-mascotte.ts`.
   *
   * `calibration` NE VIENT PLUS DE LA PHASE DU CYCLE.
   *
   * `modeSaisieEffort(phaseCycle) === "reserve"` était vrai d'un bout à l'autre
   * d'un bloc « Reprise & calibration » : la mascotte de calibration devenait
   * l'état ambiant de séances entières, y compris sur des machines dont
   * l'historique était complet. Le fait qu'on voulait montrer est plus étroit —
   * l'application est en train de construire un repère SUR CETTE ENTRÉE — et
   * l'écran le connaît déjà : c'est exactement ce que `LecteurExercice` écrit
   * sous « Dernière fois » quand il n'a rien à y mettre.
   *
   * La phase du cycle continue de piloter ce qu'elle pilotait : la SAISIE
   * (réserve plutôt que RPE), plus bas. Ces deux questions étaient confondues,
   * elles ne le sont plus.
   */
  const sansRepereIci = (courant?.historique?.length ?? 0) === 0;

  const etatMascotte = resoudreMascotteLive({
    douleur: modaleSOS === "douleur",
    symptome: modaleSOS === "symptome",
    repos: timerVisible,
    calibration: sansRepereIci,
    exerciceTermine: exerciceSalue,
  });

  const prochaineSerie = (() => {
    if (!courant) return null;
    const [prochain] = slotsARemplir(
      ligneeDe(active?.lignees ?? [], courant.id),
      active?.sets ?? [],
      courant.seriesCibles,
    );
    if (prochain === undefined) return null;
    /*
     * Le NOM de l'exercice, parce que le repos peut mener ailleurs.
     *
     * Depuis l'enchaînement automatique, la fin d'un exercice fait passer au
     * suivant pendant que la feuille de repos est devant : « Série 1 » seul
     * laisserait croire qu'on reprend la même machine.
     *
     * Aucune charge n'est fabriquée : `chargeSuggeree` vient du moteur, et à
     * défaut la dernière performance RÉELLE de cette entrée. Quand ni l'une ni
     * l'autre n'existe — une machine sans historique — on annonce l'exercice et
     * le numéro, et rien de plus.
     */
    const charge = courant.chargeSuggeree
      ?? courant.historique?.[0]?.charge
      ?? (courant.premiereCharge?.origine === "charge_programmee"
        ? courant.premiereCharge.charge
        : null);
    return [
      courant.nom,
      `Série ${prochain}`,
      charge != null ? `${charge} × ${courant.fourchetteRepsMin}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  })();

  /*
   * Les actions d'un exercice — montées UNE fois, employées par les deux vues.
   *
   * Le remplacement a besoin du parc de la salle et de la séance en cours, que
   * `TableauSeries` ne connaît pas et n'a pas à connaître. Écrire ce bloc deux
   * fois — une par vue — aurait suffi à ce que les deux divergent : une
   * substitution possible en Liste et pas en Focus, sans que rien ne le dise.
   */
  /*
   * Les lignes d'un exercice et l'avancement de son slot ne sont plus calculés
   * ici puis passés en propriété : `useSaisieSeries` les dérive du store, pour
   * les deux vues à la fois. C'est ce découplage qui a fermé le défaut où une
   * série validée disparaissait de sa carte — l'écran passait au tableau les
   * SLOTS LIBRES en croyant lui passer les LIGNES À RENDRE.
   */
  const ouvrirIncidentExercice = (
    exerciceId: string,
    incident: "machine" | "douleur",
  ) => {
    const position = visibles.findIndex((e) => e.id === exerciceId);
    if (position < 0) return;
    setCurrentExerciseIndex(position);
    setModaleSOS(incident);
  };
  const remplacementDeLExercice = (exercice: (typeof visibles)[number]) => (
    active?.id && gymId ? (
      <RemplacerExercice
        sessionLogId={active.id}
        exerciceId={exercice.id}
        exerciceNom={exercice.nom}
        pilier={pilierDe(exercice)}
        profilTension={profilDe(exercice)}
        gymId={gymId}
        parcSalle={parcPour(exercice.id)}
        dejaAuProgramme={visibles.map((e) => e.id)}
        musclesCourbatures={musclesCourbatures}
        debutant={modeSaisieEffort(seance.phaseCycle) === "reserve"}
        onRemplace={(r) => remplacer(exercice.id, r)}
        onReporter={() => reporterExercice(exercice.id, exercice.nom, false)}
        onMachineOccupee={() => ouvrirIncidentExercice(exercice.id, "machine")}
        affichage="icone"
      />
    ) : null
  );

  const actionsDeLExercice = (exercice: (typeof visibles)[number]) => (
    <>
      <button
        type="button"
        className="live-context-action"
        onClick={() => ouvrirIncidentExercice(exercice.id, "douleur")}
      >
        <Zap aria-hidden /> Douleur
      </button>
    </>
  );

  const etatsActionnables = ordreActionnable(etats, index);
  const parId = new Map(visibles.map((e) => [e.id, e]));
  const restants: ExerciceAvecMuscles[] = etatsActionnables.map((etat, i) => {
    const e = parId.get(etat.id)!;
    return {
      exercise_instance_id: e.id,
      nom: e.nom,
      muscles_principaux: e.musclesPrincipaux ?? [],
      // Sans eux, la douleur ne pourrait pas distinguer une zone visée d'une
      // zone seulement traversée — et retirerait tout ce qui la touche.
      muscles_secondaires: e.musclesSecondaires ?? undefined,
      categorie_role: normaliserRole(e.categorieRole),
      statut: i === 0 ? ("en_cours" as const) : ("à_venir" as const),
      ordre: i + 1,
    };
  });

  const reporterExercice = (id: string, nom: string, consignerMachine = true) => {
    const position = etats.findIndex((e) => e.id === id);
    if (position < 0) return;
    const reports = [...new Set([...exercicesReportes, id])];
    deferExercise(id);
    if (consignerMachine) {
      enregistrerIncident({
        type: "machine_occupee",
        contexte: { exercise_instance_id: id, action: "reporter" },
        decision: "reporter",
      });
    }
    const suite = prochaineEtape(etats, reports, position);
    if (suite.index !== null && suite.index !== position) {
      setCurrentExerciseIndex(suite.index);
      toast.success(`${nom} reporté. On y revient avant de terminer la séance.`);
    } else {
      toast.info("Aucun autre exercice n’est disponible pour le moment.");
    }
    setModaleSOS(null);
  };

  return (
    <div
      className="live-session bg-papier"
      onPointerDown={interaction}
    >
      <DeclarerContexte ecran="seance" typeEntite="instance" entiteId={visibles[index]?.id} sessionLogId={active?.id} />
      <ActionsCoachLive onAction={(action) => { const exo = visibles[index]; if (exo) ouvrirIncidentExercice(exo.id, action); }} />
      <EnteteLive
        nom={seance.nom}
        vue={vue}
        courant={index}
        etats={etats}
        etatMascotte={etatMascotte}
        demarreeA={active ? active.startedAt + (active.pausesMs ?? 0) : undefined}
        onPause={active ? basculerPause : undefined}
        dureeCibleMinutes={seance.dureeCibleMinutes}
        dureeMaxMinutes={seance.dureeMaxMinutes}
        onRetour={() => router.push("/")}
        onAides={() => setAidesOuvertes(true)}
        onVue={choisirVue}
        onDuree={() => {
          setDureeSOSMin(active ? Math.floor((Date.now() - active.startedAt - (active.pausesMs ?? 0)) / 60000) : 0);
          setModaleSOS("temps");
        }}
        onTerminer={() => router.push(`/sessions/new/${templateId}/finish`)}
      />

      <main className="live-session-body">
        <ProactiveAlert onShowSOS={() => setModaleSOS("energie")} />
        <ObservateurSeance
          onDemanderCoach={(evenement) =>
            ouvrirCoach("observation_seance", {
              typeEntite: "instance",
              entiteId: evenement.exerciseInstanceId,
              signal: evenement.type,
            })
          }
          prescriptions={visibles.map((e) => ({
            exerciseInstanceId: e.id,
            seriesCibles: e.seriesCibles,
            fourchetteRepsMin: e.fourchetteRepsMin,
            fourchetteRepsMax: e.fourchetteRepsMax,
            rpeCible: e.rpeCible,
            reposSecondes: e.reposSecondes,
          }))}
          ordreDesExercices={visibles.map((e) => e.id)}
        />

        {visibles.length === 0 ? (
          <p className="text-encre-3">Aucun exercice dans cette séance.</p>
        ) : vue === "focus" ? (
          <VueFocus
            exercices={visibles}
            etats={etats}
            courant={index}
            onNaviguer={setCurrentExerciseIndex}
            rpeReduction={(id) => reductionsRPE[id] ?? 0}
            modeReserve={modeSaisieEffort(seance.phaseCycle) === "reserve"}
            onSerieValidee={lancerRepos}
            actions={actionsDeLExercice}
            remplacement={remplacementDeLExercice}
            reportes={idsReportesIncomplets}
          />
        ) : (
          /* La vue Liste : toute la séance d'un coup, pour scanner ce qui reste
             ou corriger plusieurs séries d'affilée. */
          <ListeCompacte
            exercices={visibles}
            etats={etats}
            courant={index}
            onChoisir={(position) => {
              setCurrentExerciseIndex(position);
              choisirVue("focus");
            }}
            reportes={idsReportesIncomplets}
            note={active?.notesSeance ?? ""}
            onNote={setNotes}
            afficherNote
          />
        )}
      </main>

      <Dialog open={aidesOuvertes} onOpenChange={setAidesOuvertes}>
        <DialogContent className="live-detail-sheet live-session-help-sheet" keepMounted showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Coach et ajustements</DialogTitle>
            <DialogClose className="live-detail-close" aria-label="Fermer"><X aria-hidden /></DialogClose>
          </DialogHeader>
          <div className="live-detail-body">
            <button type="button" className="live-persistent-action" onClick={() => { setAidesOuvertes(false); setModaleSOS("etat"); }}>Mon état a changé</button>
            <button type="button" className="live-persistent-action" onClick={() => {
              setAidesOuvertes(false);
              setDureeSOSMin(active ? Math.floor((Date.now() - active.startedAt - (active.pausesMs ?? 0)) / 60000) : 0);
              setModaleSOS("temps");
            }}>Adapter la durée</button>
        {visibles.length > 0 && modeSaisieEffort(seance.phaseCycle) === "reserve" && (
          <details className="live-calibration">
            <summary>
              <span className="eyebrow">Tes premiers repères</span>
              2 séries par exercice, puis du repos.
            </summary>
            <div>
              <p>
                Une série, c&apos;est plusieurs répétitions du même mouvement, puis une
                pause. Arrête-toi alors que tu pourrais encore faire quelques
                répétitions propres.
              </p>
              <p>
                Après la série, imagine que tu continues avec une technique propre :
                combien de répétitions supplémentaires aurais-tu pu faire ?
              </p>
              <p className="live-calibration-echelle chiffres">
                <span>0 = aucune</span>
                <span>1 = encore une</span>
                <span>2 = encore deux</span>
                <span>3 = encore trois</span>
                <span>5+ = très facile</span>
              </p>
            </div>
          </details>
        )}
        <BandeauAdaptation
          feuJour={seance.feuBiologiqueJour}
          volumeAjustePct={seance.volumeAjustePct}
          volumeAjusteRaison={seance.volumeAjusteRaison}
          exercices={visibles}
        />


        <div className="px-4 pt-1 space-y-2">

          {sessionId &&
            gymId &&
            (changementDeLieu ? (
              <div className="rounded-xl border border-filet bg-carte p-4">
                <ChangerDeLieu
                  sessionLogId={sessionId}
                  lieuActuelId={gymId}
                  onApplique={() => {
                    setChangementDeLieu(false);
                    window.location.reload();
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setChangementDeLieu(true)}
                className="text-encre-2 text-sm underline underline-offset-4"
              >
                Changer de salle
              </button>
            ))}
        </div>

          </div>
        </DialogContent>
      </Dialog>

      {reportesIncomplets.length > 0 && !seanceTerminee && (
        <p className="live-reportes-resume" aria-live="polite">
          Il reste {reportesIncomplets.length} exercice{reportesIncomplets.length > 1 ? "s" : ""} reporté{reportesIncomplets.length > 1 ? "s" : ""}.
        </p>
      )}

      {seanceTerminee && (
        <ClotureSeance
          onTerminer={() => router.push(`/sessions/new/${templateId}/finish`)}
        />
      )}

      {/* Le repos est une feuille qui monte du bas, comme les autres feuilles de
          l'application — et non plus une boîte posée au milieu d'un voile. La
          logique du minuteur, elle, n'a pas changé. */}
      {timerVisible && active?.restDurationSeconds && (
        <div
          className="repos-feuille"
          data-reduit={reposReduit || undefined}
          onClick={(e) => {
            if (!reposReduit && e.target === e.currentTarget) basculerRepos(true);
          }}
        >
          <div className="repos-panneau" ref={glisseRepos}>
            {/* Elle accompagne le compte à rebours sans jamais le masquer, ni
                « Passer », ni « +30 s ». Voir `.repos-mascotte`. */}
            <RestTimer
              startedAt={active.restStartTimestamp}
              exerciceTermine={active.restExerciseIndex != null && etats[active.restExerciseIndex]?.statut === "termine" ? visibles[active.restExerciseIndex]?.nom : null}
              prochaine={prochaineSerie}
              durationSeconds={active.restDurationSeconds}
              onComplete={finDuRepos}
              onSkip={passerRepos}
              onExtend={extendRest}
              reduit={reposReduit}
              onReduire={() => basculerRepos(true)}
              onAgrandir={() => basculerRepos(false)}
            />
          </div>
        </div>
      )}

      {modaleSOS === "machine" && courant && (
        <SOSMachineOccupee
          exercicesDeLaSeance={visibles.map((e) => ({
            id: e.id,
            nom: e.nom,
            machineNom: e.machineNom,
            seriesFaites: etats.find((etat) => etat.id === e.id)?.faites ?? 0,
            seriesCibles: e.seriesCibles,
          }))}
          exerciseInstanceId={courant.id}
          gymId={gymId}
          allInstances={parcPour(courant.id)}
          templateExerciseIds={visibles.map((e) => e.id)}
          musclesCourbatures={musclesCourbatures}
          onClose={() => setModaleSOS(null)}
          onDefer={reporterExercice}
          /*
             Le remplacement s'APPLIQUE, maintenant.

             Ce gestionnaire affichait une notification et refermait la
             fenêtre : la carte ne changeait pas, et les séries continuaient de
             s'enregistrer sous l'exercice qu'on venait de renoncer à faire.
             Le dépannage passe par la même route que le bouton « Remplacer »
             de la carte, avec la raison qui lui correspond.
          */
          onSubstitute={(id, nom) => {
            const remplace = courant.id;
            setModaleSOS(null);
            void (async () => {
              try {
                const res = await fetch("/api/seance-du-jour/substituer", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    sessionLogId: active?.id,
                    remplaceInstanceId: remplace,
                    remplacantInstanceId: id,
                    raison: "occupee",
                  }),
                });
                if (!res.ok) throw new Error();
                const instance = parcSalle.find((i) => i.id === id);
                remplacer(remplace, {
                  exerciseInstanceId: id,
                  exerciseName: nom,
                  machineName: instance?.machineNom ?? null,
                  categorieRole: instance?.categorieRole ?? "accessoire",
                  profilTension: instance?.profilTension ?? "",
                });
                toast.success(`${nom} utilisé à la place`);
              } catch {
                toast.error("Remplacement non enregistré");
              }
            })();
          }}
        />
      )}

      {modaleSOS === "douleur" && (
        <SOSDouleur
          exercicesRestants={restants}
          sessionLogId={active?.id ?? ""}
          onClose={() => setModaleSOS(null)}
          onStopSeance={() => router.push(`/sessions/new/${templateId}/finish`)}
          onSkipExercices={(ids) => {
            skipExercises(ids);
            toast.success(`${ids.length} exercice(s) retiré(s)`);
          }}
          onAllegerExercices={(ids) => {
            allegerExercises(ids);
            toast.success(`Effort allégé sur ${ids.length} exercice(s)`);
          }}
          /* Pas d'`onIncident` ici, et c'est la correction du lot : la douleur
             passe par `/api/douleur`, qui consigne l'incident ET rend ce que la
             règle en dit. La route générique `/api/incidents` n'a pas de suite
             à rendre — elle reste celle des trois autres SOS. */
        />
      )}

      {modaleSOS === "etat" && (
        <SOSEtat
          onEnergie={() => setModaleSOS("energie")}
          onSymptome={() => setModaleSOS("symptome")}
          onClose={() => setModaleSOS(null)}
        />
      )}

      {/*
        Le symptôme général — la troisième notion, distincte des deux autres.

        Pas d'`onDouleur` ici, et c'est le point du lot : un mal de tête n'a
        pas de muscle, donc pas de contrainte, pas de substitution et aucun
        effet sur la récupération musculaire. Il ne passe jamais par
        `/api/douleur`.
      */}
      {modaleSOS === "symptome" && (
        <SOSSymptome
          exercicesRestants={restants}
          onClose={() => setModaleSOS(null)}
          onStopSeance={() => router.push(`/sessions/new/${templateId}/finish`)}
          onAlleger={(coupes) => {
            const idParNom = new Map(visibles.map((e) => [e.nom, e.id]));
            skipExercises(
              coupes
                .map((n) => idParNom.get(n))
                .filter((id): id is string => Boolean(id)),
            );
            toast.success("Séance allégée");
          }}
          onIncident={enregistrerIncident}
        />
      )}

      {modaleSOS === "energie" && (
        <SOSEnergie
          exercicesRestants={restants}
          onClose={() => setModaleSOS(null)}
          onStopSeance={() => router.push(`/sessions/new/${templateId}/finish`)}
          onApply={(coupes, rpeReduit) => {
            const idParNom = new Map(visibles.map((e) => [e.nom, e.id]));
            skipExercises(
              coupes
                .map((n) => idParNom.get(n))
                .filter((id): id is string => Boolean(id)),
            );
            // Le RPE réduit était reçu puis ignoré.
            allegerExercises(
              rpeReduit
                .map((n) => idParNom.get(n))
                .filter((id): id is string => Boolean(id)),
            );
            toast.success("Séance ajustée");
          }}
          onIncident={enregistrerIncident}
        />
      )}

      {modaleSOS === "temps" && (
        <SOSTempsDepasse
          dureeActuelleMin={dureeSOSMin}
          /* La cible venait d'un 60 écrit en dur, alors que l'onboarding la
             demande. Sans durée déclarée, on retombe sur le maximum, puis sur
             une heure — mais l'ordre part maintenant de ce que la personne a dit. */
          dureeCibleMin={
            seance.dureeCibleMinutes ?? seance.dureeMaxMinutes ?? 60
          }
          exercicesRestants={restants}
          seriesRestantesPar={Object.fromEntries(
            visibles.map((e) => [
              e.id,
              Math.max(0, e.seriesCibles - (etats.find((etat) => etat.id === e.id)?.faites ?? 0)),
            ]),
          )}
          reposSecondesPar={Object.fromEntries(
            visibles
              .filter((e) => e.reposSecondes != null)
              .map((e) => [e.id, e.reposSecondes!]),
          )}
          onClose={() => setModaleSOS(null)}
          onApply={({ exercicesCoupes, minutesRestantes }) => {
            const idParNom = new Map(visibles.map((e) => [e.nom, e.id]));
            const ids = exercicesCoupes
              .map((n) => idParNom.get(n))
              .filter((id): id is string => Boolean(id));
            if (ids.length > 0) skipExercises(ids);
            toast.success(
              `Il te reste ${minutesRestantes} min. ${ids.length === 0
                ? "Aucun exercice retiré."
                : `${ids.length} exercice${ids.length > 1 ? "s" : ""} retiré${ids.length > 1 ? "s" : ""}.`}`,
            );
          }}
          onIncident={enregistrerIncident}
        />
      )}
    </div>
  );
}

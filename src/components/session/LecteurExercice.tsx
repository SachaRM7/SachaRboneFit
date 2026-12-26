"use client";
import { CameraDirecte } from "./CameraDirecte";
import { familleDirecte } from "@/lib/video/direct";
import { imagesAffichables } from "@/lib/referentiels/illustrations";
import { ChampsMesure, resumeMesure } from "./ChampsMesure";
import dynamic from "next/dynamic";
import { useRef, useState, type ReactNode } from "react";
import { useCoachFacultatif } from "@/components/coach/ContexteCoach";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { motifSerieInvalide, LIBELLES_MOTIF_INVALIDE } from "@/lib/engine/serie-realisee";
import { chargeAEnregistrer } from "@/lib/validators/exercise-instance";
import {
  Activity,
  Camera,
  Check,
  ChevronRight,
  Dumbbell,
  Info,
  Hourglass,
  Minus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Weight,
  Trash2,
} from "@/components/ui/icons";
import { IllustrationExercice } from "@/components/exercises/IllustrationExercice";
import { DemonstrationMouvement } from "./DemonstrationMouvement";
import { mouvement3dPour, zonesDe } from "@/lib/exercises-3d";
import { FicheExecution, type OngletFiche } from "./FicheExecution";
import { HistoriqueExerciceLive } from "./HistoriqueExerciceLive";
import { useContexteExecution } from "./useContexteExecution";
import { useSaisieSeries, type SerieValidee } from "./useSaisieSeries";
import { cransDeCharge } from "./crans-de-charge";
import { effortPropose, effortSaisi } from "./effort-propose";
import { classeDuMotif, estUneMontee } from "./motif-progression";
import { CHOIX_RESERVE, reserveVersRpe, rpeVersReserve } from "@/lib/engine/reserve";
import {
  consigneDeSaisie,
  libelleChampCharge,
} from "@/lib/validators/exercise-instance";
import { GuidagePremiereSerie, RepereEnCarte } from "./GuidagePremiereSerie";
import { ecrireTempo, lireTempo } from "@/lib/engine/execution";
import { libellesMusclesLive } from "./presentation-live";
import type { ExercicePrescrit } from "./types";

// La 3D arrive après le reste de la carte : saisir une série ne l'attend jamais.
const Apercu3D = dynamic(() => import("@/components/exercises/three/Apercu3D").then((m) => m.Apercu3D), { ssr: false });

/**
 * Le tempo PRESCRIT, écrit comme sur la ligne de prescription.
 *
 * Il n'était visible qu'après le fetch du contexte — c'est-à-dire souvent
 * jamais, et jamais avant la première série. Le tempo de la prescription est
 * pourtant déjà là, dans `exercice.tempo` : il s'affiche maintenant tout de
 * suite, en notation compacte. La lecture en secondes et en mots reste dans la
 * fiche technique, qui a la place pour l'expliquer.
 */
function tempoPrescrit(tempo: string | null | undefined): string | null {
  if (!tempo) return null;
  const lu = lireTempo(tempo);
  return lu ? ecrireTempo(lu) : tempo.trim() || null;
}

/** Trois minutes se lisent mieux que cent quatre-vingts secondes. */
function dureeRepos(secondes: number | null | undefined): string {
  if (secondes == null) return "—";
  if (secondes < 60) return `${secondes} s`;
  const reste = secondes % 60;
  return `${Math.floor(secondes / 60)} min${reste ? ` ${reste}` : ""}`;
}

/** Focus orchestre action, ressenti et aides autour du contrôleur de saisie commun. */
interface Props {
  exercice: ExercicePrescrit;
  rpeReduction: number;
  modeReserve: boolean;
  onSerieValidee: (resultat: SerieValidee) => void;
  /** Les actions propres à l'exercice — remplacement, incidents — déjà montées. */
  actions?: ReactNode;
  remplacement?: ReactNode;
  navigation?: ReactNode;
  /** Aller à l'exercice suivant, quand celui-ci est fini. `null` s'il est le dernier. */
  onSuivant: (() => void) | null;
  reporte?: boolean;
}

export function LecteurExercice({
  exercice,
  rpeReduction,
  modeReserve,
  onSerieValidee,
  actions,
  remplacement,
  navigation,
  onSuivant,
  reporte = false,
}: Props) {
  const coach = useCoachFacultatif();
  const {
    lignes,
    serieCourante,
    ressenti,
    setRessenti,
    exerciceTermine,
    slotRempliAilleurs,
    valeurs,
    ecrire,
    basculer,
    estValidee,
    avancement,
    alerte,
    derniereEnPlus,
    ajouterUneSerie,
    retirerLaDerniereSerie,
  } = useSaisieSeries({ exercice, rpeReduction, modeReserve, onSerieValidee });

  const { contexte: brut, remplacer } = useContexteExecution(exercice);
  // Un tempo de force par défaut ne décrit ni une distance ni un maintien.
  const contexte = brut && exercice.formatEffort && !exercice.tempo
    ? { ...brut, tempo: null }
    : brut;
  const [direct, ouvrirDirect] = useState(false);
  const famille = familleDirecte(exercice.slug);
  const [demonstration, setDemonstration] = useState(false);
  const [fiche, setFiche] = useState<OngletFiche | false>(false);
  const [serieEditee, setSerieEditee] = useState<number | null>(null);

  const faites = lignes.filter(estValidee);
  const sansRepere = (exercice.historique ?? []).length === 0;
  const numeroDuDernierEssai = faites.at(-1) ?? serieCourante;
  const valeursDuDernierEssai = numeroDuDernierEssai === null
    ? null
    : valeurs(numeroDuDernierEssai);
  const tempoDeLaPrescription = tempoPrescrit(exercice.tempo)
    ?? (contexte?.tempo ? ecrireTempo(contexte.tempo.tempo) : null);
  const muscles = libellesMusclesLive(exercice.musclesPrincipaux, exercice.musclesSecondaires);
  const mouvement3d = mouvement3dPour(exercice.slug);
  const dessine = Boolean(exercice.slug && imagesAffichables(exercice.slug).length > 0);
  const dessin = dessine && exercice.slug
    ? <IllustrationExercice slug={exercice.slug} nom={exercice.nom} anime className="w-full h-full" />
    : <Dumbbell className="lecteur-illustration-fallback" />;
  const demanderAuCoach = coach ? () => {
    setFiche(false);
    coach.ouvrir("expliquer_seance", { typeEntite: "instance", entiteId: exercice.id, numeroSerie: serieCourante ?? undefined });
  } : undefined;
  const chargeAffichee = serieCourante !== null ? Number.parseFloat(valeurs(serieCourante).charge.replace(",", ".")) : NaN;
  const reservePrescrite = exercice.rpeCible != null ? rpeVersReserve(exercice.rpeCible) : null;

  const guide = !exercice.formatEffort && exercice.conventionCharge !== "sans_charge" && sansRepere && modeReserve;
  const aide = !guide && !exercice.raisonSubstitution && !exercice.messageProgression ? null : <div className="live-technique-help">
      {(exercice.raisonSubstitution || exercice.messageProgression) && (
        <section aria-label="Pourquoi cette prescription ?">
        <p className="lecteur-mot">
          {exercice.raisonSubstitution && <span>{exercice.raisonSubstitution}</span>}
          {exercice.messageProgression && (
            <span className={classeDuMotif(exercice.motifProgression)}>
              {exercice.messageProgression}
            </span>
          )}
        </p>
        </section>
      )}
      {guide && <GuidagePremiereSerie exercice={exercice} rpeReduction={rpeReduction} />}
  </div>;

  return (
    <article className="focus-carte">
      <section className="focus-exercise-card">
      {navigation}
      {/* ------------------------------------------------------------------
          LE HERO — l'identité de l'exercice, dessin compris.
          ------------------------------------------------------------------ */}
      <header className="lecteur-hero">
        {mouvement3d || dessine ? (
          <button
            type="button"
            onClick={() => setDemonstration(true)}
            aria-label={`Voir la démonstration : ${exercice.nom}`}
            className="lecteur-illustration"
            data-3d={mouvement3d ? "" : undefined}
          >
            {mouvement3d ? (
              <Apercu3D
                key={mouvement3d}
                id={mouvement3d}
                cibles={zonesDe(exercice.musclesPrincipaux ?? [])}
                aides={zonesDe(exercice.musclesSecondaires ?? [])}
                kg={Number.isFinite(chargeAffichee) ? chargeAffichee : null}
                tempo={lireTempo(exercice.tempo ?? "")}
                actif={!demonstration && !direct && !fiche}
                secours={dessin}
              />
            ) : dessin}
          </button>
        ) : (
          <span className="lecteur-illustration" aria-hidden>
            <Dumbbell className="lecteur-illustration-fallback" />
          </span>
        )}
        <div className="lecteur-titre">
          <h2>{exercice.cibleStreet && exercice.machineNom ? exercice.machineNom : exercice.nom}</h2>
          {!exercice.cibleStreet && exercice.machineNom && exercice.machineNom !== exercice.nom && <p>{exercice.machineNom}</p>}
          {/* Ce qu'on cherche en arrivant devant l'appareil : son propre réglage. */}
          {contexte?.resumeReglages && (
            <button type="button" className="lecteur-reglage" onClick={() => setFiche("machine")} aria-label={`Mes réglages : ${contexte.resumeReglages}`}>
              <SlidersHorizontal size={14} aria-hidden /><span>{contexte.resumeReglages}</span>
            </button>
          )}
        {muscles.length > 0 && (
          <div className="focus-exercise-tags" aria-label="Muscles sollicités">
            {muscles.map((muscle) => <span key={muscle}>{muscle}</span>)}
          </div>
        )}
        </div>
      </header>

      <section className="focus-exercise-info" aria-label="Consignes de l'exercice">
        {exercice.cibleStreet ? (
          <div className="focus-exercise-metrics focus-street-metrics">
            <div>
              <strong className="chiffres">{exercice.seriesCibles}</strong>
              <span>{exercice.seriesCibles > 1 ? "Séries" : "Série"}</span>
            </div>
            <div>
              <strong className="chiffres">{exercice.cibleStreet.replace(/(\d)\.(?=\d)/g, "$1,")}</strong>
              <span>Objectif par série</span>
            </div>
            <div>
              <strong className="chiffres">{exercice.reposSecondes != null ? dureeRepos(exercice.reposSecondes) : "Libre"}</strong>
              <span>Repos</span>
            </div>
          </div>
        ) : (
          <div className="focus-exercise-metrics">
            <div>
              <strong className="chiffres">{exercice.seriesCibles}{!exercice.formatEffort && ` × ${exercice.fourchetteRepsMin}–${exercice.fourchetteRepsMax}`}</strong>
              <span>{exercice.formatEffort ? "Séries prévues" : "Séries × reps"}</span>
            </div>
            <div>
              <strong className="chiffres">{reservePrescrite !== null ? `${reservePrescrite} reps` : "—"}</strong>
              <span>{reservePrescrite !== null ? "En réserve" : "Effort libre"}</span>
            </div>
            <div>
              <strong className="chiffres">{dureeRepos(exercice.reposSecondes)}</strong>
              <span>Repos</span>
            </div>
            {/* La seule des quatre qui s'ouvre : toute la case répond, pas une icône de 14 px. */}
            <button type="button" aria-label="Comprendre le tempo" onClick={() => setFiche("geste")}>
              <strong className="chiffres">{tempoDeLaPrescription ?? "—"}</strong>
              <span>Tempo <Info aria-hidden /></span>
            </button>
          </div>
        )}
        {famille && serieCourante !== null && (
          <button type="button" className="focus-technique-link" style={{ minHeight: 44 }} onClick={() => ouvrirDirect(true)}>
            <span><Camera aria-hidden />Caméra en direct</span>
            <ChevronRight className="w-4 h-4" aria-hidden />
          </button>
        )}
        {/* Les deux gestes sur l'exercice, côte à côte. Remplacer flottait en haut à
            droite de la carte, et couvrait les titres longs. */}
        <div className="focus-exercise-gestes">
          <button type="button" className="focus-technique-link" onClick={() => setFiche("geste")}>
            <span><SlidersHorizontal aria-hidden />Technique & réglages</span>
          </button>
          {remplacement}
        </div>
      </section>
      </section>

      {estUneMontee(exercice.motifProgression) && exercice.messageProgression && (
        <p role="status" className="live-progress-notice"><TrendingUp aria-hidden />Charge augmentée · {exercice.messageProgression}</p>
      )}
      {reporte && (
        <p className="live-reporte-bandeau">Reporté · à reprendre avant de terminer</p>
      )}

      {/* ------------------------------------------------------------------
          LES REPÈRES — ce qu'on sait déjà, sans voler la vedette à la série.
          ------------------------------------------------------------------ */}
      {/* ------------------------------------------------------------------
          CE QUI EST FAIT — compacté, jamais effacé.
          ------------------------------------------------------------------ */}
      {faites.length > 0 && (
        <details className="live-completed-sets">
          <summary><Check key={faites.length} className="pop-valide" aria-hidden /> {faites.length} série{faites.length > 1 ? "s" : ""} validée{faites.length > 1 ? "s" : ""} · Voir / modifier</summary>
        <ul className="lecteur-faites">
          {faites.map((numero) => {
            const v = valeurs(numero);
            return (
              <li key={numero}>
                <Check className="w-4 h-4" aria-hidden />
                <span className="lecteur-faite-nom">
                  Série {numero}
                  {numero > exercice.seriesCibles && (
                    <small className="serie-supplementaire">Supplémentaire</small>
                  )}
                </span>
                <span className="lecteur-faite-valeur chiffres">
                  {exercice.formatEffort ? resumeMesure(exercice.formatEffort, v) : <>
                    {exercice.conventionCharge !== "sans_charge" && `${v.charge} ${libelleChampCharge(exercice.natureCharge)} × `}
                    {v.reps} rép.
                  </>}
                  {v.rpe &&
                    (modeReserve
                      ? ` · RIR ${rpeVersReserve(effortSaisi(v.rpe)) ?? "—"}`
                      : ` · RPE ${v.rpe}`)}
                </span>
                {/* Modifiable explicitement : une série validée se fige, elle ne
                    devient pas intouchable. */}
                <button
                  type="button"
                  onClick={() => { setSerieEditee(numero); basculer(numero); }}
                  aria-label={`Modifier la série ${numero}`}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden />
                </button>
                {/* Une série ajoutée reste retirable APRÈS validation : la
                    valider ne doit pas l'enfermer. Même geste, même règle —
                    seule la dernière ajoutée s'enlève. */}
                {derniereEnPlus === numero && (
                  <button
                    type="button"
                    onClick={retirerLaDerniereSerie}
                    aria-label={`Supprimer la série ${numero}`}
                    className="lecteur-faite-supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </details>
      )}

      {/* ------------------------------------------------------------------
          LA SÉRIE EN COURS — une seule représentation éditable.
          ------------------------------------------------------------------ */}
      {serieCourante !== null && (
        <SerieEnCours
          key={`${exercice.id}:${serieCourante}`}
          exercice={exercice}
          ressenti={ressenti}
          setRessenti={(valeur) => setRessenti(valeur ? serieCourante : null)}
          edition={serieEditee === serieCourante}
          numero={serieCourante}
          total={exercice.seriesCibles}
          supplementaire={serieCourante > exercice.seriesCibles}
          /* La suppression appartient à LA SÉRIE AJOUTÉE, pas à un lien perdu
             en bas de carte. Elle n'apparaît que si CETTE série est celle qui
             peut être retirée — seule la dernière l'est. */
          onSupprimer={
            derniereEnPlus === serieCourante ? retirerLaDerniereSerie : null
          }
          modeReserve={modeReserve}
          rpeReduction={rpeReduction}
          premierEssai={sansRepere}
          onAide={() => setFiche("geste")}
          valeurs={valeurs(serieCourante)}
          ecrire={(champ, valeur) => ecrire(serieCourante, champ, valeur)}
          alerte={alerte}
          onValider={() => { basculer(serieCourante); setSerieEditee(null); }}
        />
      )}

      {/* Le point de départ, puis le cran suivant : sur la carte, au moment du
          geste. Les explications restent dans « Technique & réglages ». */}
      {!exercice.formatEffort && exercice.conventionCharge !== "sans_charge" && sansRepere && modeReserve && (
        <RepereEnCarte
          exercice={exercice}
          rpeReduction={rpeReduction}
          valeurs={valeursDuDernierEssai}
          avantPremiereSerie={faites.length === 0}
        />
      )}

      <HistoriqueExerciceLive exercice={exercice} />

      {/* ------------------------------------------------------------------
          LA FIN D'UNE ÉTAPE — pas un formulaire vide.
          ------------------------------------------------------------------ */}
      {(exerciceTermine || slotRempliAilleurs) && (
        <section className="lecteur-fin">
          <p className="eyebrow">Exercice terminé</p>
          <p className="lecteur-fin-titre">
            {exercice.nom}
            <span className="chiffres">
              {avancement.faites} / {avancement.cibles} séries
            </span>
          </p>
          {slotRempliAilleurs && (
            <p className="lecteur-fin-ailleurs">
              Ces séries ont été faites sur une autre machine — elles restent
              attachées à celle qui les a portées.
            </p>
          )}
          {/* La navigation reste un choix : rien ne change d'exercice tout seul.
              Préparer la machine suivante pendant qu'on récupère est un usage
              normal, et un écran qui avance sans consentement l'interdit. */}
          {onSuivant && (
            <button type="button" onClick={onSuivant} className="lecteur-suivant">
              Continuer · exercice suivant
              <ChevronRight className="w-4 h-4" aria-hidden />
            </button>
          )}
        </section>
      )}

      {/* ------------------------------------------------------------------
          LES ACTIONS — hiérarchisées, jamais enterrées.
          ------------------------------------------------------------------ */}
      <div className="lecteur-actions">
        {actions}
        <button type="button" onClick={ajouterUneSerie}>
          <Plus className="w-3.5 h-3.5" aria-hidden />
          Série en plus
        </button>
      </div>

      {direct && famille && serieCourante !== null && (
        <Dialog open onOpenChange={open => ouvrirDirect(open)}>
          <DialogContent className="fc-modal" showCloseButton={false} glisserPourFermer={false}>
            <DialogTitle className="sr-only">Caméra en direct</DialogTitle>
            <CameraDirecte key={exercice.id + ":" + serieCourante} id={famille}
              fermer={() => ouvrirDirect(false)}
              appliquer={(n) => {
                ecrire(serieCourante, "reps", String(n));
                ouvrirDirect(false);
                toast.success("Vérifie les répétitions avant de valider la série.");
              }} />
          </DialogContent>
        </Dialog>
      )}
      {demonstration && exercice.slug && (
        <DemonstrationMouvement
          slug={exercice.slug}
          nom={exercice.nom}
          onFermer={() => setDemonstration(false)}
        />
      )}
      {fiche && contexte && (
        <FicheExecution
          contexte={contexte}
          nom={exercice.nom}
          onFermer={() => setFiche(false)}
          onEnregistre={remplacer}
          ouvrirSur={fiche}
          aide={aide}
          onCoach={demanderAuCoach}
          onAgrandir={exercice.slug ? () => { setFiche(false); setDemonstration(true); } : undefined}
          mouvement={mouvement3d ? (
            <Apercu3D id={mouvement3d} cibles={zonesDe(exercice.musclesPrincipaux ?? [])} aides={zonesDe(exercice.musclesSecondaires ?? [])}
              kg={Number.isFinite(chargeAffichee) ? chargeAffichee : null} tempo={lireTempo(exercice.tempo ?? "")} secours={dessin} />
          ) : dessine ? dessin : undefined}
        />
      )}
      <Dialog open={fiche !== false && !contexte} onOpenChange={(o) => setFiche(o ? "geste" : false)}>
        <DialogContent className="live-detail-sheet">
          <DialogHeader><DialogTitle>Technique & réglages</DialogTitle></DialogHeader>
          <div className="live-detail-body">{aide}<p>La fiche technique n’est pas disponible pour le moment.</p></div>
        </DialogContent>
      </Dialog>
    </article>
  );
}

/**
 * La série qu'on est en train de faire — un bloc DANS la carte.
 *
 * CE QUI A CHANGÉ, ET POURQUOI
 *
 * Trois mesures empilées, chacune sur sa ligne pleine largeur avec des crans de
 * 60 px, mangeaient toute la hauteur : le contexte de l'exercice était repoussé
 * hors de l'écran et le bouton Valider tombait sous la zone du home indicator.
 * L'écran disait « remplis trois compteurs » plutôt que « tu es sur le
 * Deadlift ».
 *
 * Charge et répétitions se partagent maintenant une rangée — ce sont les deux
 * nombres qu'on ajuste ensemble — et la réserve garde sa rangée de pastilles,
 * qui se lit d'un coup d'œil. Les cibles tactiles restent au-dessus des 44 px
 * d'iOS : c'est la hauteur qui a fondu, pas la surface qu'on vise.
 *
 * Les valeurs restent tapables — toucher le nombre ouvre le clavier. Le
 * parcours normal n'en a pas besoin, les cas particuliers oui.
 */
function SerieEnCours({
  exercice,
  edition,
  ressenti,
  setRessenti,
  numero,
  total,
  supplementaire,
  modeReserve,
  rpeReduction,
  onAide,
  premierEssai,
  valeurs,
  ecrire,
  alerte,
  onValider,
  onSupprimer,
}: {
  exercice: ExercicePrescrit;
  edition: boolean;
  ressenti: boolean;
  setRessenti: (valeur: boolean) => void;
  numero: number;
  total: number;
  supplementaire: boolean;
  modeReserve: boolean;
  rpeReduction: number;
  onAide: () => void;
  premierEssai: boolean;
  valeurs: import("./useSaisieSeries").Brouillon;
  ecrire: (champ: keyof import("./useSaisieSeries").Brouillon, valeur: string) => void;
  alerte: { message: string; choix: number[] } | null;
  onValider: () => void;
  /** Retirer cette série ajoutée à la main, ou `null` si elle ne l'est pas. */
  onSupprimer: (() => void) | null;
}) {
  const sansCharge = exercice.conventionCharge === "sans_charge";
  const rapide = !!exercice.cibleStreet || !!exercice.formatEffort || sansCharge;
  const terminerSerie = () => {
    if (rapide && !modeReserve) return onValider();
    if (exercice.formatEffort) return setRessenti(true);
    const motif = motifSerieInvalide({
      charge: chargeAEnregistrer(valeurs.charge, exercice.conventionCharge),
      repsEffectuees: Number.parseInt(valeurs.reps, 10),
      rpeEffectif: null,
    }, { conventionCharge: exercice.conventionCharge, natureCharge: exercice.natureCharge });
    if (motif) { toast.error(LIBELLES_MOTIF_INVALIDE[motif]); return; }
    setRessenti(true);
  };
  const champCharge = useRef<HTMLInputElement>(null);
  const crans = cransDeCharge(exercice, valeurs.charge, (v) => ecrire("charge", v));
  const reps = Number.parseInt(valeurs.reps, 10) || 0;
  const reserve = rpeVersReserve(effortSaisi(valeurs.rpe));
  const rpe = Number.parseFloat(valeurs.rpe.replace(",", "."));
  const reserveCible = rpeVersReserve(effortPropose(exercice.rpeCible, rpeReduction));
  // La prescription est déjà dans la carte du dessus. On ne la redit ici que si
  // elle a changé aujourd'hui, ou si cette carte ne la montre pas.
  const allegee = reserveCible !== (exercice.rpeCible != null ? rpeVersReserve(exercice.rpeCible) : null);
  const consigne = consigneDeSaisie(
    exercice.conventionCharge,
    exercice.natureCharge,
    exercice.poidsNonCompte,
  );
  const afficherCrans = crans.disponible
    && (!premierEssai || valeurs.charge.trim().length > 0);

  return (
    <section className="serie-en-cours" data-etape={ressenti ? "ressenti" : "serie"} data-edition={edition || undefined} aria-label={`Série ${numero}`}>
      <div className="serie-en-cours-tete">
        <p className="serie-en-cours-titre">
          {edition && <Pencil size={14} aria-label="Modification" />}
          {supplementaire ? (
            <>Série <span className="chiffres">{numero}</span> · <strong>Supplémentaire</strong></>
          ) : (
            <>Série <span className="chiffres">{numero}</span> sur <span className="chiffres">{total}</span></>
          )}
        </p>
        {!ressenti && reserveCible !== null && (allegee || exercice.cibleStreet) && (
          <span className="serie-effort-badge">
            <Target aria-hidden />
            {allegee && "Aujourd’hui · "}{reserveCible} reps en réserve
          </span>
        )}
        {/* Discrète, jamais rouge en permanence : c'est un geste rare, pas une
            alarme. Elle ne s'affiche que sur une série hors prescription — la
            prescription, elle, appartient au moteur. */}
        {onSupprimer && (
          <button
            type="button"
            onClick={onSupprimer}
            aria-label={`Supprimer la série ${numero}`}
            className="serie-supprimer"
          >
            <Trash2 className="w-4 h-4" aria-hidden />
          </button>
        )}
      </div>

      {/* Charge et répétitions se partagent une rangée : ce sont les deux
          nombres qu'on ajuste ensemble, et les empiler coûtait un demi-écran. */}
      <div className="mesures-paire" hidden={ressenti}>
        {exercice.formatEffort ? <ChampsMesure format={exercice.formatEffort} numero={numero} valeurs={valeurs} ecrire={ecrire} /> : <>
        {!sansCharge && (
        <div className="mesure">
        <p className="eyebrow">{exercice.natureCharge === "assistance" ? "Assistance (kg)" : exercice.conventionCharge === "poids_par_main" ? "Par main (kg)" : "Poids (kg)"}{consigne && <button type="button" className="mesure-info" aria-label={consigne} onClick={onAide}><Info aria-hidden /></button>}</p>
        <div className="mesure-ligne">
          {/* Les boutons encadrent la valeur : les pouces atteignent les bords de
              l'écran, pas son centre. Ils disparaissent quand l'appareil n'a pas
              de grille connue — un pas par défaut décrirait une machine que
              personne n'a mesurée. */}
          {crans.disponible && <button
              type="button"
              onClick={crans.descendre}
              aria-label="Charge : un cran en dessous"
              disabled={!afficherCrans}
            >
              <Minus className="w-5 h-5" aria-hidden />
            </button>}
          <label className="mesure-valeur-composee">
            <input
              ref={champCharge}
              type="text"
              inputMode="decimal"
              value={valeurs.charge}
              style={{ width: `${Math.max(1.5, valeurs.charge.length || 1)}ch` }}
              onChange={(e) => ecrire("charge", e.target.value)}
              aria-label={`Charge série ${numero}`}
              className="mesure-valeur chiffres"
              placeholder="—"
            />
            <span>kg</span>
          </label>
          {/* Sans grille connue, deux boutons morts ne disaient rien. Celui-ci
              ouvre le clavier : c'est la seule façon de changer cette charge. */}
          {crans.disponible ? <button
              type="button"
              onClick={crans.monter}
              aria-label="Charge : un cran au-dessus"
              disabled={!afficherCrans}
            >
              <Plus className="w-5 h-5" aria-hidden />
            </button> : <button type="button" className="mesure-modifier" onClick={() => { champCharge.current?.focus(); champCharge.current?.select(); }}>
              <Pencil size={15} aria-hidden />Modifier
            </button>}
        </div>
      </div>

        )}
        {/* --- Les répétitions : un cran est un cran --- */}
        <div className="mesure">
          <p className="eyebrow">Répétitions</p>
        <div className="mesure-ligne">
          <button
            type="button"
            onClick={() => ecrire("reps", String(Math.max(0, reps - 1)))}
            aria-label="Une répétition de moins"
          >
            <Minus className="w-5 h-5" aria-hidden />
          </button>
          <label className="mesure-valeur-composee">
            <input
              type="text"
              inputMode="numeric"
              value={valeurs.reps}
              style={{ width: `${Math.max(1.2, valeurs.reps.length)}ch` }}
              onChange={(e) => ecrire("reps", e.target.value)}
              aria-label={`Répétitions série ${numero}`}
              className="mesure-valeur chiffres"
              placeholder="—"
            />
            <span>/ {exercice.repsSuggerees?.[numero - 1] ?? exercice.fourchetteRepsMin}</span>
          </label>
          <button
            type="button"
            onClick={() => ecrire("reps", String(reps + 1))}
            aria-label="Une répétition de plus"
          >
            <Plus className="w-5 h-5" aria-hidden />
          </button>
        </div>
        </div>
        </>}
      </div>

      {/*
        Une charge que l'appareil ne produit pas. Elle n'est PAS remplacée en
        silence : la corriger d'autorité ferait enregistrer autre chose que ce
        qui a été soulevé. L'écran dit ce qui existe autour, et laisse choisir.

        Hors de la paire : elle appartient à la série, et coincée dans une
        demi-colonne son message serait illisible.
      */}
      {!ressenti && alerte && (
        <div className="mesure-alerte">
          <p>{alerte.message}</p>
          <div>
            {alerte.choix.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => ecrire("charge", String(c))}
                className="chiffres"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {ressenti && <div className="live-ressenti-recap">
        <strong>{exercice.formatEffort ? resumeMesure(exercice.formatEffort, valeurs) : <>{!sansCharge && `${valeurs.charge} ${libelleChampCharge(exercice.natureCharge)} · `}{valeurs.reps} reps</>}</strong>
        <button type="button" onClick={() => setRessenti(false)}>{rapide ? "Modifier" : "Modifier charge / reps"}</button>
      </div>}
      {/* La cible reste une prescription ; seul le choix ci-dessous est observé. */}
      {ressenti && <div className="mesure live-ressenti" role="group" aria-label="Après la série : ton ressenti">
        <p className="eyebrow">
          {modeReserve ? "Ton ressenti" : "Effort perçu"}
        </p>
        {modeReserve ? (
          <>
            <p className="reserve-question">
              Combien de répétitions propres aurais-tu encore pu faire ?
            </p>
            {reserveCible !== null && (
              <p className="reserve-objectif">
                Objectif : environ {reserveCible} en réserve · choisis après la série
              </p>
            )}
            <div
              className="mesure-choix"
              role="group"
              aria-label="Ton ressenti : répétitions encore possibles"
            >
              {CHOIX_RESERVE.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reserve === r}
                  aria-label={
                    r === 0
                      ? "0, aucune répétition possible"
                      : r === 5
                        ? "5 ou plus, très facile"
                        : `${r} répétition${r > 1 ? "s" : ""} possible${r > 1 ? "s" : ""}`
                  }
                  onClick={() =>
                    // Un second appui efface : c'est le seul moyen de revenir à
                    // « rien saisi », et rien saisi doit rester possible.
                    ecrire("rpe", reserve === r ? "" : String(reserveVersRpe(r)))
                  }
                  className="chiffres"
                >
                  {r === 5 ? "5+" : r}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="mesure-ligne">
            <button
              type="button"
              onClick={() =>
                ecrire("rpe", String(Math.max(0, (Number.isFinite(rpe) ? rpe : 8) - 0.5)))
              }
              aria-label="Effort perçu : un demi-point de moins"
            >
              <Minus className="w-5 h-5" aria-hidden />
            </button>
            <input
              type="text"
              inputMode="decimal"
              value={valeurs.rpe}
              onChange={(e) => ecrire("rpe", e.target.value)}
              aria-label={`Effort perçu série ${numero}`}
              className="mesure-valeur chiffres"
              placeholder="—"
            />
            <button
              type="button"
              onClick={() =>
                ecrire("rpe", String(Math.min(10, (Number.isFinite(rpe) ? rpe : 8) + 0.5)))
              }
              aria-label="Effort perçu : un demi-point de plus"
            >
              <Plus className="w-5 h-5" aria-hidden />
            </button>
          </div>
        )}
      </div>

      }
      {/* Le geste. Gros, accentué, atteignable au pouce — et le seul de sa
          taille sur l'écran, pour qu'aucun autre ne lui ressemble. */}
      {rapide && !ressenti && !modeReserve && (
        <button type="button" className="min-h-11" onClick={() => setRessenti(true)}>Ressenti facultatif</button>
      )}
      <button type="button" onClick={ressenti ? onValider : terminerSerie} className="serie-valider" disabled={ressenti && modeReserve && reserve === null}>
        <Check className="w-5 h-5" aria-hidden />
        {ressenti ? "Enregistrer la série" : "Valider la série"}
      </button>
    </section>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronDown, Loader2 } from "@/components/ui/icons";
import { useSessionStore } from "@/stores/sessionStore";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EchelleDiscrete } from "@/components/ui/EchelleDiscrete";
import { toast } from "sonner";
import { MascotteCoach } from "@/components/coach/MascotteCoach";
import { signalerAuCoach } from "@/components/coach/mascotte3d/vie";
import { ProgressionSummary } from "@/components/session/ProgressionSummary";
import { ReserveManquante, rpeParExercice } from "@/components/session/ReserveManquante";
import { recapDeLaSeance } from "@/lib/engine/fin-de-seance";

/**
 * Clôturer une séance en dix secondes.
 *
 * L'écran précédent demandait deux choses, et les demandait mal. Un curseur
 * d'énergie préréglé sur 7 : la valeur partait en base inchangée dans la
 * plupart des cas, donc « énergie de fin » était surtout une constante. Et une
 * zone de texte libre pour les notes, qu'on ne remplit pas au clavier, debout,
 * après une séance.
 *
 * Ce qui compte vraiment n'était pas demandé : la réserve des séries laissées
 * vides. C'est pourtant elle qui décide de la charge de la prochaine fois.
 *
 * L'ordre suit donc ce que les données valent : d'abord ce qui manque et qui
 * sert, ensuite ce qui est simplement consigné.
 */

interface InstanceNommee {
  id: string;
  nom: string;
  machineNom: string | null;
}

export default function FinishSessionPage() {
  const { templateId } = useParams();
  const router = useRouter();
  const { active, clear, setNotes, memoriserBilan } = useSessionStore();
  const series = active?.sets;
  const seriesMesurees = useMemo(() => (series ?? []).filter(
    (s) => s.repsEffectuees !== null && s.charge !== null,
  ) as Array<{ exerciseInstanceId: string; repsEffectuees: number; charge: number; rpeEffectif: number | null }>, [series]);

  const energie = active?.bilanEnCours?.energieFin ?? null;
  const notes = active?.notesSeance ?? "";
  const [notesOuvertes, setNotesOuvertes] = useState(false);
  const reserves = active?.bilanEnCours?.reserves ?? {};
  const setEnergie = (valeur: number | null) => memoriserBilan({ energieFin: valeur, reserves });
  const [noms, setNoms] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState(false);
  const envoiEnCours = useRef(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
  /**
   * La séance est close et on s'en va : le garde ci-dessous ne s'applique plus.
   *
   * C'est LA cause de la séance fantôme du 6 septembre. `enregistrer()` vidait
   * le brouillon puis naviguait ; vider le brouillon provoquait un rendu où
   * `active` valait `null`, le garde partait, et son `replace` l'emportait sur
   * la navigation voulue. On retombait sur l'écran de séance SANS
   * `sessionId` — lequel créait alors une nouvelle `session_log` vide, avec le
   * nom de la séance qu'on venait de terminer.
   *
   * Un `ref` et non un `state` : la valeur doit être lue par l'effet du même
   * rendu que celui déclenché par `clear()`, sans attendre un rendu de plus.
   */
  const sortieVolontaire = useRef(false);

  useEffect(() => {
    const verifier = () => {
      // Le premier rendu SSR est vide, même si le brouillon local existe.
      // Attendre sa restauration et lire le store courant avant de rediriger.
      if (!sortieVolontaire.current && !useSessionStore.getState().active) {
        router.replace(`/sessions/new/${templateId}`);
      }
    };
    if (useSessionStore.persist.hasHydrated()) verifier();
    return useSessionStore.persist.onFinishHydration(verifier);
  }, [active, router, templateId]);

  // Le récapitulatif ne dépend que du brouillon : il se calcule une fois.
  const recap = useMemo(
    () =>
      active
        ? recapDeLaSeance({
            demarreeA: active.startedAt,
            maintenant: (active.pauseDepuis ?? Date.now()) - (active.pausesMs ?? 0),
            series: active.sets,
          })
        : null,
    [active],
  );

  // Un seul appel pour tous les noms, au lieu de deux par exercice.
  useEffect(() => {
    if (!series) return;
    const ids = [...new Set(series.map((s) => s.exerciseInstanceId))];
    if (ids.length === 0) return;
    void (async () => {
      const res = await fetch(`/api/exercise-instances?ids=${ids.join(",")}`);
      if (!res.ok) return;
      const lignes: InstanceNommee[] = await res.json().catch(() => []);
      setNoms(
        Object.fromEntries(
          lignes.map((l) => [l.id, l.machineNom ? `${l.nom} — ${l.machineNom}` : l.nom]),
        ),
      );
    })().catch(() => { /* La sauvegarde reste disponible si les noms ne chargent pas. */ });
  }, [series]);

  // D'abord « bien joué », puis il sort sa planchette : la suite de l'écran est un bilan.
  const [aFelicite, setAFelicite] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setAFelicite(true), 4200);
    return () => window.clearTimeout(t);
  }, []);

  const enregistrer = async () => {
    if (!active || envoiEnCours.current || !recap) return;

    const faites = active.sets.filter((s) => s.mesure || (s.repsEffectuees !== null && s.charge !== null));
    if (faites.length === 0) {
      toast.error("Au moins une série est requise");
      return;
    }

    envoiEnCours.current = true;
    setEnvoi(true);
    setErreurEnvoi(null);
    const controleur = new AbortController();
    const delai = window.setTimeout(() => controleur.abort(), 30_000);
    try {
      // Les réserves rattrapées ne s'appliquent qu'aux séries restées vides :
      // ce qui a été noté pendant la séance fait foi.
      const rattrapage = rpeParExercice(reserves);

      const res = await fetch(`/api/session-logs/${active.id}`, {
        method: "PATCH",
        signal: controleur.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dureeMinutes: recap.duree.minutes,
          energieFin: energie,
          notesSeance: notes.trim() || null,
          series: faites.map((s) => ({
            exerciseInstanceId: s.exerciseInstanceId,
            numeroSerie: s.numeroSerie,
            repsEffectuees: s.repsEffectuees,
            charge: s.charge,
            mesure: s.mesure,
            rpeEffectif: s.rpeEffectif ?? rattrapage[s.exerciseInstanceId] ?? null,
            reposReelSecondes: s.reposReelSecondes ?? null,
            // Le signalement vit au niveau de l'exercice ; il retombe ici sur
            // chacune de ses séries, quel que soit l'ordre des gestes. Absent,
            // la valeur reste `null` — jamais `true` par défaut.
            tempoRespecte: active?.tempoParExercice?.[s.exerciseInstanceId] ?? null,
            notes: s.notes ?? null,
          })),
        }),
      });
      if (!res.ok) throw new Error("clôture impossible");

      const sessionLogId = active.id;
      // L'ordre compte : marquer la sortie AVANT de vider le brouillon, sinon
      // le garde ci-dessus repart et recrée une séance.
      sortieVolontaire.current = true;
      clear();
      signalerAuCoach("seance_enregistree");
      toast.success("Séance enregistrée");
      router.replace(`/sessions/${sessionLogId}`);
    } catch {
      setErreurEnvoi("La séance n’a pas pu être enregistrée. Tes séries sont conservées : réessaie.");
      envoiEnCours.current = false;
      setEnvoi(false);
    } finally {
      window.clearTimeout(delai);
    }
  };

  if (!active || !recap) return null;

  return (
    <div className="live-finish min-h-dvh bg-papier text-encre px-5 py-4 space-y-5">
      <div className="live-finish-heading">
        <MascotteCoach etat={aFelicite ? "debrief" : "encouragement"} taille="normal" presence="normale" />
        <div>
        <h1 className="titre-page">Séance terminée</h1>
        <span className="text-xs text-encre-3">
          {new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
        </span>
        </div>
      </div>

      <div className="live-finish-stats surface grid grid-cols-3 divide-x divide-filet">
        <div className="p-3.5">
          <p className="text-xs text-encre-2">Durée</p>
          <p className="affiche mt-1 text-[30px] leading-9">
            {recap.duree.minutes}
            <span className="ml-1 font-sans text-sm text-encre-2">min</span>
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-xs text-encre-2">Exercices</p>
          <p className="affiche mt-1 text-[30px] leading-9">{recap.exercices}</p>
        </div>
        <div className="p-3.5">
          <p className="text-xs text-encre-2">Séries</p>
          <p className="affiche mt-1 text-[30px] leading-9">{recap.series}</p>
        </div>
      </div>

      {/* La durée retenue s'écarte de l'horloge : on le dit plutôt que de
          laisser croire à une séance de dix heures — ou de corriger en silence. */}
      {recap.duree.reprisePlusTard && (
        <p className="text-encre-3 text-xs -mt-3">
          Durée comptée jusqu&apos;à ta dernière série validée : la séance est restée ouverte
          après.
        </p>
      )}

      <ProgressionSummary
        sets={seriesMesurees}
        templateId={active.seanceTemplateId}
        sessionLogId={active.id}
      />

      <ReserveManquante
        aCompleter={recap.aCompleter}
        nomDe={(id) => noms[id] ?? "Cet exercice"}
        reponses={reserves}
        onRepondre={(id, r) => memoriserBilan({ energieFin: energie, reserves: { ...reserves, [id]: r } })}
      />

      <div className="space-y-2">
        <div>
          <h2 className="titre-section">Ton énergie en sortant</h2>
          <p className="text-encre-3 text-xs mt-0.5">Facultatif.</p>
        </div>
        <EchelleDiscrete
          valeur={energie}
          onChange={setEnergie}
          label="Énergie en fin de séance, de 1 à 10"
          legendeBasse="Vidé"
          legendeHaute="En pleine forme"
        />
      </div>

      {/* Les notes passent derrière un repli : elles servent quand on a
          quelque chose à dire, et n'ont pas à occuper l'écran le reste du temps. */}
      <div>
        <button
          type="button"
          onClick={() => setNotesOuvertes((o) => !o)}
          aria-expanded={notesOuvertes}
          className="w-full flex items-center justify-between py-2 text-encre-2 text-sm"
        >
          <span>Ajouter une note{notes.trim() ? " · remplie" : ""}</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${notesOuvertes ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {notesOuvertes && (
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Sensations, douleurs, remarques…"
            className="bg-carte border-filet text-encre"
            autoFocus
          />
        )}
      </div>

      {erreurEnvoi && <p role="alert" className="live-save-error">{erreurEnvoi}</p>}
      <Button
        className="live-save w-full h-13 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
        onClick={enregistrer}
        disabled={envoi}
      >
        {envoi ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Enregistrement…</> : erreurEnvoi ? "Réessayer l’enregistrement" : "Enregistrer la séance"}
      </Button>
    </div>
  );
}

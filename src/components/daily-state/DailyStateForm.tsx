"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { messageErreur } from "@/lib/messages";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CourbaturesModal, type Courbature } from "./CourbaturesModal";
import { SymptomesModal } from "./SymptomesModal";
import { prudenceSymptomes } from "@/lib/engine/symptome-general";
import type { SymptomeDeclare } from "@/lib/referentiels/symptomes";
import { DetailsAccueil } from "@/components/dashboard/DetailsAccueil";
import {
  Moon,
  Zap,
  MapPin,
  ChevronDown,
  ArrowRight,
  Backpack,
  Biceps,
  BouclierCroix,
  ChevronRight,
  Clock,
  DropletOff,
  RepasHeure,
  X,
} from "@/components/ui/icons";
import { toast } from "sonner";
import {
  MATERIEL_PORTABLE,
  LIBELLES_PORTABLE,
} from "@/lib/referentiels/capacites";

interface DailyStateFormProps {
  initialDate: string;
  preselectedGymId?: string;
}

export function DailyStateForm({
  initialDate,
  preselectedGymId,
}: DailyStateFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [courbatures, setCourbatures] = useState<Courbature[]>([]);
  const [symptomes, setSymptomes] = useState<SymptomeDeclare[]>([]);
  const [gyms, setGyms] = useState<{ id: string; nom: string }[]>([]);
  const [defaultGymId, setDefaultGymId] = useState<string>(
    preselectedGymId || "",
  );
  const [sommeil, setSommeil] = useState(7);
  const [energie, setEnergie] = useState(5);
  const [jeune, setJeune] = useState(false);
  const [shiftRecent, setShiftRecent] = useState(false);
  const [shiftType, setShiftType] = useState<"jour" | "nuit" | "aucun">(
    "aucun",
  );
  const [dernierRepas, setDernierRepas] = useState<string | null>(null);
  const [horairePrevu, setHorairePrevu] = useState<string | null>(null);

  // Matériel emporté aujourd'hui. Pré-coché sur les habitudes : quelqu'un qui a
  // toujours ses élastiques dans son sac ne doit pas le redire chaque fois.
  const [materielApporte, setMaterielApporte] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/user")
      .then((r) => r.json())
      .then((d) => {
        const habituel = d?.user?.materielPersonnelHabituel;
        if (Array.isArray(habituel) && habituel.length > 0)
          setMaterielApporte(habituel);
      })
      .catch(() => {});
  }, []);

  // Le chargement des salles ignorait tout ce qui n'etait pas un tableau : une
  // API en erreur laissait la liste vide, sans le moindre message. L'ecran
  // devenait un cul-de-sac — pas de salle selectionnable, donc pas de seance —
  // et rien ne distinguait « la requete a echoue » de « tu n'as aucune salle ».
  const [chargementSalles, setChargementSalles] = useState(true);
  const [erreurSalles, setErreurSalles] = useState<string | null>(null);
  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const reponse = await fetch("/api/gyms");
        const corps = await reponse.json().catch(() => null);
        if (annule) return;
        if (!reponse.ok || !Array.isArray(corps)) {
          setErreurSalles(
            messageErreur("charger tes lieux", corps?.error, reponse.status),
          );
          return;
        }
        setGyms(corps);
      } catch (cause) {
        if (!annule)
          setErreurSalles(
            cause instanceof Error ? cause.message : "Requête impossible",
          );
      } finally {
        if (!annule) setChargementSalles(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, []);

  // Load existing daily state
  useEffect(() => {
    fetch(`/api/daily-state?date=${initialDate}`)
      .then((r) => r.json())
      .then((data) => {
        if (data && data.id) {
          setSommeil(data.sommeilHeures ?? 7);
          setJeune(data.jeuneBool ?? false);
          setShiftRecent(data.shiftRecentBool ?? false);
          setShiftType(
            (data.shiftType as "jour" | "nuit" | "aucun") ?? "aucun",
          );
          setEnergie(data.energieDepart ?? 5);
          setDernierRepas(data.dernierRepasHeure ?? null);
          setHorairePrevu(data.horaireSeancePrevu ?? null);
          if (data.courbatures) setCourbatures(data.courbatures);
          // `null` sur toutes les lignes antérieures au lot 16 : la question
          // n'avait jamais été posée. On le lit comme « aucun symptôme ».
          if (Array.isArray(data.symptomesGeneraux))
            setSymptomes(data.symptomesGeneraux);
          if (data.gymId) setDefaultGymId(data.gymId);
          // Un état déjà saisi aujourd'hui l'emporte sur les habitudes.
          if (Array.isArray(data.materielApporte))
            setMaterielApporte(data.materielApporte);
        }
      });
  }, [initialDate]);

  /*
   * La même règle que pendant la séance, appelée ici pour AFFICHER, pas pour
   * décider à la place de l'utilisateur.
   *
   * Deux barèmes — un pour l'état du jour, un pour la barre SOS — auraient
   * divergé au premier ajustement, et l'application aurait dit « allège » le
   * matin puis « rien à signaler » une heure plus tard, sur la même
   * déclaration.
   */
  const prudence = prudenceSymptomes(symptomes);

  const onSubmit = async () => {
    if (!gyms.some((gym) => gym.id === defaultGymId)) {
      toast.error("Sélectionne une salle");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        date: initialDate,
        gymId: defaultGymId,
        sommeilHeures: sommeil,
        jeuneBool: jeune,
        shiftRecentBool: shiftRecent,
        shiftType: shiftRecent ? shiftType : "aucun",
        energieDepart: energie,
        courbatures,
        symptomesGeneraux: symptomes,
        materielApporte,
        dernierRepasHeure: dernierRepas,
        horaireSeancePrevu: horairePrevu,
      };

      const res = await fetch("/api/daily-state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Erreur");
      }

      const state = await res.json();
      // Ce qu'on emporte change rarement : on le retient pour la fois suivante.
      fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materielPersonnelHabituel: materielApporte }),
      }).catch(() => {});
      router.push(
        `/session/start?date=${initialDate}&dailyStateId=${state.id}&gymId=${defaultGymId}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  };

  const salleValide = gyms.some((gym) => gym.id === defaultGymId);
  const horaires = (debut: number) =>
    Array.from(
      { length: 24 - debut },
      (_, i) => `${String(i + debut).padStart(2, "0")}:00`,
    );
  /* Deux accès au même réglage : la barre du haut et la carte. */
  const choixDuLieu = (id: string, libelle: string) => (
    <select
      id={id}
      aria-label={libelle}
      value={salleValide ? defaultGymId : ""}
      onChange={(event) => setDefaultGymId(event.target.value)}
      disabled={chargementSalles}
    >
      <option value="" disabled>
        {chargementSalles ? "Chargement…" : "Choisir une salle"}
      </option>
      {gyms.map((gym) => (
        <option key={gym.id} value={gym.id}>{gym.nom}</option>
      ))}
    </select>
  );

  return (
    <form
      className="ecran-plein"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <header className="barre-ecran">
        <Link href="/dashboard" prefetch={false} className="rond" aria-label="Fermer le check-in">
          <X size={20} aria-hidden />
        </Link>
        <span className="pilule checkin-lieu">
          <MapPin size={16} aria-hidden />
          {choixDuLieu("daily-gym-haut", "Lieu, en haut")}
          <ChevronDown size={15} aria-hidden />
        </span>
      </header>

      <div className="checkin">
        <div>
          <h1>On fait le point.</h1>
          <p className="checkin-sous-titre">Ajuste ta séance en 5 secondes.</p>
        </div>

        <section className="surface surface-lisere checkin-carte" aria-label="Ton état">
          <div className="checkin-tete">
            <span className="checkin-lieu checkin-champ">
              <MapPin size={15} aria-hidden />
              {choixDuLieu("daily-gym", "Ton lieu aujourd’hui")}
              <ChevronDown size={14} aria-hidden />
            </span>
            <span className="checkin-badge" aria-hidden>Check-in</span>
          </div>

          <Jauge
            id="daily-sleep" titre="Sommeil" icone={<Moon size={21} strokeWidth={1.6} aria-hidden />} ton="lime"
            min={4} max={10} pas={0.5} valeur={sommeil} onChange={setSommeil}
            affichage={<>{sommeil.toLocaleString("fr-FR")} h</>} texte={`${sommeil.toLocaleString("fr-FR")} heures`}
            reperes={[4, 6, 7, 8, 10].map((h) => ({ valeur: h, libelle: `${h}h` }))}
          />
          <Jauge
            id="daily-energy" titre="Énergie au réveil" icone={<Zap size={21} strokeWidth={1.6} aria-hidden />} ton="corail"
            min={1} max={10} pas={1} graduations={0.5} valeur={energie} onChange={setEnergie}
            affichage={<>{energie} <small>/ 10</small></>} texte={`${energie} sur 10`}
            reperes={Array.from({ length: 10 }, (_, i) => ({ valeur: i + 1, libelle: String(i + 1) }))}
          />

          <div className="checkin-bascules">
            <button type="button" aria-pressed={jeune} onClick={() => setJeune(!jeune)}>
              <DropletOff size={16} aria-hidden /> À jeun
            </button>
            <button
              type="button" aria-pressed={shiftRecent}
              onClick={() => {
                setShiftRecent(!shiftRecent);
                // Le cas courant est posé d'emblée : la question restait sinon sans réponse.
                if (!shiftRecent && shiftType === "aucun") setShiftType("nuit");
              }}
            >
              <Clock size={16} aria-hidden /> Horaires décalés
            </button>
          </div>
          {shiftRecent && (
            <fieldset className="checkin-shifts">
              <legend>Ton shift des dernières 48 h</legend>
              {(["jour", "nuit"] as const).map((type) => (
                <label key={type}>
                  <input
                    type="radio" name="shiftType" value={type}
                    checked={shiftType === type} onChange={() => setShiftType(type)}
                  />
                  {type === "jour" ? "De jour" : "De nuit"}
                </label>
              ))}
            </fieldset>
          )}
        </section>

        {erreurSalles && (
          <p role="alert" className="checkin-alerte">Salles non chargées — {erreurSalles}</p>
        )}
        {!chargementSalles && !erreurSalles && gyms.length === 0 && (
          <p className="checkin-alerte">
            Aucune salle enregistrée. <Link href="/gyms">En créer une</Link> pour démarrer.
          </p>
        )}

        <section aria-labelledby="daily-options">
          <h2 id="daily-options">Ajustements optionnels</h2>
          <div className="checkin-tuiles">
            <CourbaturesModal value={courbatures} onChange={setCourbatures} apercu={
              <Tuile icone={<Biceps size={25} strokeWidth={1.4} aria-hidden />} titre="Courbatures" rempli={courbatures.length > 0}
                valeur={courbatures.length ? `${courbatures.length} zone${courbatures.length > 1 ? "s" : ""}` : "Aucune"} />
            } />
            <SymptomesModal value={symptomes} onChange={setSymptomes} apercu={
              <Tuile icone={<BouclierCroix size={24} strokeWidth={1.4} aria-hidden />} titre="Symptômes" rempli={symptomes.length > 0}
                valeur={symptomes.length ? `${symptomes.length} signalé${symptomes.length > 1 ? "s" : ""}` : "RAS"} />
            } />
            <DetailsAccueil titre="Dans ton sac" className="surface surface-lisere checkin-tuile" apercu={
              <Tuile icone={<Backpack size={26} strokeWidth={1.4} aria-hidden />} titre="Dans ton sac" rempli={materielApporte.length > 0}
                valeur={materielApporte.length ? `${materielApporte.length} équipement${materielApporte.length > 1 ? "s" : ""}` : "Matériel"} />
            }>
              <p>Ce que tu emportes compte comme disponible, même si la salle ne l’a pas.</p>
              <div className="checkin-equipment">
                {MATERIEL_PORTABLE.map((m) => (
                  <button
                    key={m} type="button" aria-pressed={materielApporte.includes(m)}
                    onClick={() =>
                      setMaterielApporte((liste) =>
                        liste.includes(m) ? liste.filter((x) => x !== m) : [...liste, m],
                      )
                    }
                  >
                    {LIBELLES_PORTABLE[m]}
                  </button>
                ))}
              </div>
            </DetailsAccueil>
            <DetailsAccueil titre="Repas & heure" className="surface surface-lisere checkin-tuile" apercu={
              <Tuile icone={<RepasHeure size={26} strokeWidth={1.4} aria-hidden />} titre="Repas & heure" rempli={Boolean(dernierRepas || horairePrevu)}
                valeur={[dernierRepas && `Repas ${dernierRepas.slice(0, 2)}h`, horairePrevu && `${horairePrevu.slice(0, 2)}h`].filter(Boolean).join(" · ") || "Non défini"} />
            }>
              <div className="checkin-times">
                <label>
                  Dernier repas
                  <select value={dernierRepas || ""} onChange={(event) => setDernierRepas(event.target.value || null)}>
                    <option value="">Non renseigné</option>
                    {horaires(6).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
                <label>
                  Séance prévue à
                  <select value={horairePrevu || ""} onChange={(event) => setHorairePrevu(event.target.value || null)}>
                    <option value="">Non renseigné</option>
                    {horaires(5).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              </div>
            </DetailsAccueil>
          </div>
          {prudence.conduite !== "continuer" && (
            <p className="checkin-alerte">{prudence.motif}</p>
          )}
        </section>
      </div>

      <div className="pied-ecran">
        <button type="submit" className="geste" disabled={loading || !salleValide}>
          {loading ? "Enregistrement…" : "Voir ma séance adaptée"}
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </form>
  );
}

function Tuile({ icone, titre, valeur, rempli }: {
  icone: ReactNode; titre: string; valeur: string; rempli: boolean;
}) {
  return (
    <>
      <span className="checkin-tuile-icone" data-rempli={rempli || undefined}>{icone}</span>
      <span className="checkin-tuile-titre">{titre}</span>{" "}
      <strong>{valeur}</strong>
      <ChevronRight size={16} aria-hidden />
    </>
  );
}

/**
 * Une mesure, sa jauge et ses graduations.
 *
 * Le curseur reste un vrai `input range` : clavier et lecteurs d'écran le
 * pilotent. Une valeur enregistrée hors de l'échelle (3 h de sommeil) s'affiche
 * telle quelle ; seul le curseur s'arrête au bord.
 */
function Jauge({ id, titre, icone, ton, min, max, pas, graduations = pas, valeur, onChange, affichage, texte, reperes }: {
  id: string; titre: string; icone: ReactNode; ton: "lime" | "corail";
  min: number; max: number; pas: number; graduations?: number;
  valeur: number; onChange: (valeur: number) => void;
  affichage: ReactNode; texte: string;
  reperes: { valeur: number; libelle: string }[];
}) {
  const part = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  return (
    <div className="jauge" data-ton={ton} style={{ "--part": part(valeur) } as CSSProperties}>
      <div className="jauge-tete">
        {icone}
        <label htmlFor={id}>{titre}</label>
        <output htmlFor={id} className="affiche">{affichage}</output>
      </div>
      <input
        id={id} type="range" min={min} max={max} step={pas} value={valeur} aria-valuetext={texte}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="jauge-echelle" aria-hidden>
        {Array.from({ length: Math.round((max - min) / graduations) + 1 }, (_, i) => (
          <i key={i} style={{ "--part": i * graduations / (max - min) } as CSSProperties} />
        ))}
        {reperes.map((r) => (
          <span key={r.valeur} style={{ "--part": part(r.valeur) } as CSSProperties}>{r.libelle}</span>
        ))}
      </div>
    </div>
  );
}

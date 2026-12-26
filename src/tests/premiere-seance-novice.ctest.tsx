import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/components/session/serie-en-vol", () => ({
  pousserSerie: () => {},
  retirerSerieEnVol: () => {},
  revisionSuivante: () => Date.now(),
}));

const execution = vi.hoisted(() => ({ contexte: null as unknown }));
vi.mock("@/components/session/useContexteExecution", () => ({
  useContexteExecution: () => ({
    contexte: execution.contexte,
    remplacer: (suite: unknown) => { execution.contexte = suite; },
  }),
}));

const { LecteurExercice } = await import("@/components/session/LecteurExercice");
const { libellesPremiereCharge } = await import("@/components/session/GuidagePremiereSerie");
const { useSessionStore } = await import("@/stores/sessionStore");

const EXERCICE = {
  id: "leg-press-instance",
  exerciseId: "leg-press-exercise",
  slug: "leg-press",
  nom: "Leg Press",
  machineNom: "Leg Press",
  seriesCibles: 2,
  fourchetteRepsMin: 8,
  fourchetteRepsMax: 12,
  incrementsPossibles: [5],
  paliersCharges: null,
  chargeMinimale: null,
  chargeMax: null,
  poidsNonCompte: null,
  conventionCharge: "pile_affichee",
  natureCharge: "resistance",
  // Une valeur résiduelle ne doit jamais devenir une prescription quand il
  // n'existe aucun historique comparable sur cette machine.
  chargeSuggeree: 40,
  historique: [],
  rpeCible: 7,
  reposSecondes: 120,
};

const CONTEXTE = {
  exerciseInstanceId: EXERCICE.id,
  exerciseId: EXERCICE.exerciseId,
  fiche: {
    installation: "Assieds-toi au fond, dos et bassin contre le dossier.",
    execution: "Descends en contrôlant, puis pousse sans verrouiller les genoux.",
    amplitude: "Arrête la descente avant que le bassin ne décolle.",
    libellesPhasesTempo: {
      excentrique: "Descends le chariot",
      concentrique: "Pousse le chariot",
    },
  },
  tempo: {
    tempo: { excentrique: 3, pauseEtire: 0, concentrique: 1, pauseContracte: 0 },
    brut: "3-0-1-0",
    origine: "defaut",
  },
  reglages: [],
  resumeReglages: null,
  note: null,
  musclesPrincipaux: ["quadriceps"],
  musclesSecondaires: ["fessiers"],
  peutDecrire: false,
};

/**
 * Le guidage de première série vit dans la feuille « Technique & réglages »
 * depuis la refonte compacte du Focus : la carte garde la série, la feuille
 * garde l'aide.
 */
async function ouvrirTechnique(user = userEvent.setup()) {
  await user.click(screen.getByRole("button", { name: "Technique & réglages" }));
}

function rendre(exercice = EXERCICE) {
  return render(
    <LecteurExercice
      exercice={exercice as never}
      rpeReduction={0}
      modeReserve
      onSerieValidee={() => {}}
      onSuivant={null}
    />,
  );
}

beforeEach(() => {
  execution.contexte = CONTEXTE;
  useSessionStore.setState({ active: null });
  useSessionStore.getState().start({
    id: "session-novice",
    seanceTemplateId: "calibration-a",
    gymId: "salle-test",
  });
});

describe("cas 1 — première machine sans historique", () => {
  it("réserve le libellé estimé à une future estimation personnelle", () => {
    const libelles = libellesPremiereCharge({
      charge: 12.5,
      confiance: "moyenne",
      origine: "estimation_personnelle",
      explication: "Capacité personnelle estimée par un futur modèle documenté.",
      versionModele: "cold-start-v1.0.0",
    });
    expect(libelles.badge).toBe("Estimé · confiance moyenne");
    expect(libelles.titre).toBe("Charge d’essai");
  });

  it("ne devine aucune charge et réutilise la convention de la vue Focus", async () => {
    rendre();
    expect(screen.getByLabelText("Charge série 1")).toHaveValue("");
    // Les crans restent en place pour que la carte ne saute pas, mais rien à
    // incrémenter tant qu'aucune charge n'est saisie.
    for (const cran of screen.getAllByRole("button", { name: /Charge : un cran/ })) {
      expect(cran).toBeDisabled();
    }
    expect(within(screen.getByRole("region", { name: "Série 1" })).getByRole("button", { name: "Note le nombre lu sur la pile." })).toBeVisible();
    await ouvrirTechnique();
    expect(screen.getByText("Commence volontairement léger.")).toBeInTheDocument();
  });

  it("affiche et préremplit le premier cran documenté comme repère matériel", async () => {
    rendre({
      ...EXERCICE,
      premiereCharge: {
        charge: 5,
        confiance: "faible",
        origine: "minimum_materiel",
        explication: "Premier réglage réellement documenté sur cet appareil.",
        versionModele: "cold-start-v1.0.0",
      },
    } as never);
    expect(screen.getByLabelText("Charge série 1")).toHaveValue("5");
    // Sur la carte, sans ouvrir « Technique & réglages » : c'est l'info du geste.
    const estimation = screen.getByTestId("charge-essai");
    expect(within(estimation).getByText("Point de départ")).toBeInTheDocument();
    expect(within(estimation).getByText("5 kg")).toBeInTheDocument();
    expect(within(estimation).getByText("Repère matériel")).toBeInTheDocument();
    expect(within(estimation).getByText("Premier cran disponible sur cette machine. On ajuste après ta première série.")).toBeInTheDocument();
    expect(estimation).not.toHaveTextContent(/estimé/i);
  });

  it("préremplit une charge déclarée dans le programme même hors calibration", () => {
    render(
      <LecteurExercice
        exercice={{
          ...EXERCICE,
          premiereCharge: {
            charge: 42.5,
            confiance: "moyenne",
            origine: "charge_programmee",
            explication: "Charge que tu as programmée pour cet exercice.",
            versionModele: "cold-start-v1.0.0",
          },
        } as never}
        rpeReduction={0}
        modeReserve={false}
        onSerieValidee={() => {}}
        onSuivant={null}
      />,
    );

    expect(screen.getByLabelText("Charge série 1")).toHaveValue("42.5");
    expect(screen.getByLabelText("Répétitions série 1")).toHaveValue("8");
  });

  it("sépare la cible du ressenti et ne présélectionne aucune réponse", async () => {
    rendre();
    expect(screen.queryByRole("group", { name: "Ton ressenti : répétitions encore possibles" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Charge série 1"), "20");
    await userEvent.click(screen.getByRole("button", { name: "Valider la série" }));
    expect(screen.getByRole("button", { name: "Enregistrer la série" })).toBeDisabled();
    expect(screen.getByText(/Objectif : environ 3 en réserve/)).toBeInTheDocument();
    const groupe = screen.getByRole("group", {
      name: "Ton ressenti : répétitions encore possibles",
    });
    for (const bouton of within(groupe).getAllByRole("button")) {
      expect(bouton).toHaveAttribute("aria-pressed", "false");
    }
  });

  it("guide vers le cran réel après une réponse explicite", async () => {
    const user = userEvent.setup();
    rendre();
    await user.type(screen.getByLabelText("Charge série 1"), "20");
    await user.click(screen.getByRole("button", { name: "Valider la série" }));
    await user.click(screen.getByRole("button", { name: "5 ou plus, très facile" }));
    // Le conseil apparaît sur la carte dès le ressenti, sans ouvrir la feuille.
    expect(screen.getByText(/essaie 25 kg, le cran suivant/)).toBeVisible();
  });
});

describe("cas 2 — machine avec réglages connus", () => {
  it("montre les réglages essentiels et les valeurs personnelles avant S1", async () => {
    execution.contexte = {
      ...CONTEXTE,
      reglages: [
        { cle: "siege", libelle: "Siège", unite: null, valeur: "4", definition: {} },
        { cle: "dossier", libelle: "Dossier", unite: null, valeur: null, definition: {} },
      ],
      resumeReglages: "Siège 4",
    };
    rendre();
    await ouvrirTechnique();
    await userEvent.click(screen.getByRole("tab", { name: "Ma machine" }));
    expect(screen.getByLabelText("Siège")).toHaveValue("4");
    expect(screen.getByLabelText("Dossier")).toHaveValue("");
    expect(screen.getByLabelText("Dossier")).toHaveAttribute("placeholder", "À régler");
  });

  it("rappelle le réglage sur la carte et ouvre la fiche au bon onglet", async () => {
    execution.contexte = { ...CONTEXTE, reglages: [{ cle: "siege", libelle: "Siège", unite: null, valeur: "4", definition: {} }], resumeReglages: "Siège 4" };
    rendre();
    await userEvent.click(screen.getByRole("button", { name: "Mes réglages : Siège 4" }));
    expect(screen.getByRole("tab", { name: "Ma machine" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Siège")).toBeVisible();
  });
});

describe("cas 3 — machine sans définition de réglage", () => {
  it("reste honnête et garde l'installation générale accessible", async () => {
    rendre();
    await ouvrirTechnique();
    expect(screen.getByText(CONTEXTE.fiche.installation)).toBeVisible();
    await userEvent.click(screen.getByRole("tab", { name: "Ma machine" }));
    const machine = screen.getByRole("tabpanel", { name: "Ma machine" });
    expect(within(machine).getByText(/Aucun réglage spécifique/)).toBeVisible();
    expect(machine.textContent).not.toMatch(/siège\s*\d|dossier\s*\d/i);
  });
});

describe("cas 4 — tempo spécifique", () => {
  it("garde la notation et ajoute le geste contextualisé avec les secondes", async () => {
    const user = userEvent.setup();
    rendre();
    await user.click(screen.getByRole("button", { name: "Technique & réglages" }));
    expect(screen.getByText("3 s · 0 s · 1 s · 0 s")).toBeInTheDocument();
    expect(screen.getByText("Notation technique : 3-0-1-0")).toBeInTheDocument();
    expect(screen.getByText(/Descends le chariot en 3 secondes/)).toBeInTheDocument();
  });
});

describe("cas 5 — exercice de calibration terminé", () => {
  it("enregistre la mesure saisie et la garde comme série visible", async () => {
    const user = userEvent.setup();
    rendre();
    await user.type(screen.getByLabelText("Charge série 1"), "20");
    await user.click(screen.getByRole("button", { name: "Valider la série" }));
    await user.click(screen.getByRole("button", { name: "3 répétitions possibles" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer la série" }));

    expect(document.querySelectorAll(".lecteur-faites li")).toHaveLength(1);
    expect(useSessionStore.getState().active?.sets[0]).toMatchObject({
      charge: 20,
      repsEffectuees: 8,
      rpeEffectif: 7,
    });
    expect(screen.queryByText(/progression/i)).not.toBeInTheDocument();
  });
});


describe("reprise au milieu de la saisie", () => {
  it("retrouve charge, reps et étape ressenti sans créer une série observée", async () => {
    const user = userEvent.setup();
    const vue = rendre();
    await user.type(screen.getByLabelText("Charge série 1"), "22,5");
    await user.click(screen.getByRole("button", { name: "Valider la série" }));
    expect(useSessionStore.getState().active?.sets).toHaveLength(0);
    vue.unmount();
    await useSessionStore.persist.rehydrate();
    rendre();
    expect(screen.getByRole("button", { name: "Enregistrer la série" })).toBeDisabled();
    expect(screen.getByText("22,5 kg · 8 reps")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Modifier charge / reps" }));
    expect(screen.getByLabelText("Charge série 1")).toHaveValue("22,5");
    expect(useSessionStore.getState().active?.sets).toHaveLength(0);
  });
});

it("garde la carte commune pour action, ressenti et édition, puis restitue la série corrigée", async () => {
  const user = userEvent.setup();
  rendre();
  await user.type(screen.getByLabelText("Charge série 1"), "20");
  const carte = screen.getByRole("region", { name: "Série 1" });
  expect(carte).toHaveAttribute("data-etape", "serie");
  await user.click(screen.getByRole("button", { name: "Valider la série" }));
  expect(screen.getByRole("region", { name: "Série 1" })).toBe(carte);
  expect(carte).toHaveAttribute("data-etape", "ressenti");
  await user.click(screen.getByRole("button", { name: "3 répétitions possibles" }));
  await user.click(screen.getByRole("button", { name: "Enregistrer la série" }));
  await user.click(screen.getByRole("button", { name: "Modifier la série 1" }));
  expect(screen.getByRole("region", { name: "Série 1" })).toHaveAttribute("data-edition", "true");
  await user.clear(screen.getByLabelText("Charge série 1"));
  await user.type(screen.getByLabelText("Charge série 1"), "25");
  await user.click(screen.getByRole("button", { name: "Valider la série" }));
  await user.click(screen.getByRole("button", { name: "Enregistrer la série" }));
  expect(useSessionStore.getState().active?.sets).toEqual([expect.objectContaining({ charge: 25, rpeEffectif: 7, numeroSerie: 1 })]);
  // La série corrigée reste là, repliée sous « Voir / modifier ».
  expect(screen.getByText(/1 série validée/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Modifier la série 1" })).toBeInTheDocument();
});

describe("la carte — des repères, pas des boutons", () => {
  it("écrit le repos en minutes et ouvre la fiche depuis toute la case du tempo", async () => {
    rendre({ ...EXERCICE, tempo: "3-0-1-0", reposSecondes: 150 } as never);
    expect(screen.getByText("2 min 30")).toBeVisible();
    expect(screen.getByText("3 reps")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Comprendre le tempo" }));
    expect(screen.getByRole("tab", { name: "Le geste" })).toHaveAttribute("aria-selected", "true");
  });
});

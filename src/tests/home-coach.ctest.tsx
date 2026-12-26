import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AttenteMuscles, AttenteObservations } from "@/components/dashboard/AttentesAccueil";
import { accueilTest, complementTest } from "./fixtures/home";
import { FournisseurCoach, useCoach } from "@/components/coach/ContexteCoach";
import { ContenuTableauDeBord } from "@/components/dashboard/ContenuTableauDeBord";
import { ObservationsAccueil } from "@/components/dashboard/ComplementTableauDeBord";
import { ResumeRecuperation, RecuperationAccueil } from "@/components/dashboard/RecuperationAccueil";
import { changerPratique } from "@/app/(app)/changer-pratique";
import { useSessionStore } from "@/stores/sessionStore";
import type { EtatDuJour } from "@/lib/engine/etat-du-jour";

const { push, refresh, complement } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), complement: vi.fn() }));
vi.mock("@/app/(app)/changer-pratique", () => ({ changerPratique: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/services/tableau-de-bord", () => ({ complementTableauDeBordMemoise: complement }));
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/components/session/serie-en-vol", () => ({ pousserSerie: vi.fn(), retirerSerieEnVol: vi.fn(), revisionSuivante: () => Date.now() }));

function EtatCoach() { const { ouvert, contexte } = useCoach(); return <output aria-label="Contexte coach">{ouvert ? contexte?.ecran : "fermé"}</output>; }
function home(data = accueilTest) {
  return render(<FournisseurCoach>
    <ContenuTableauDeBord data={data}
      recuperation={<ResumeRecuperation etat={complementTest.recuperation} />}
      complement={<ObservationsAccueil data={complementTest} />}
      carteProgramme={<p>Phase de test</p>} />
    <EtatCoach />
  </FournisseurCoach>);
}
beforeEach(() => {
  useSessionStore.setState({ active: null });
  push.mockReset(); refresh.mockReset(); complement.mockReset();
  vi.stubGlobal("fetch", vi.fn());
});

describe("Home : comprendre puis explorer", () => {
  it("affiche les deux pratiques dès l’accueil et ne lance aucune séance au changement", async () => {
    home();
    const choix = within(screen.getByRole("group", { name: "Mode d’entraînement" }));
    expect(choix.getByRole("button", { name: "Salle", pressed: true })).toBeVisible();
    await userEvent.click(choix.getByRole("button", { name: "Street Workout", pressed: false }));
    expect(changerPratique).toHaveBeenCalledWith("street", undefined);
    expect(push).not.toHaveBeenCalled();
    expect(useSessionStore.getState().active).toBeNull();
  });

  it("remplace la carte de salle par le programme Street et préserve le suivi commun", () => {
    render(<FournisseurCoach>
      <ContenuTableauDeBord data={accueilTest} carteStreet={<h2>From Zero to Hero</h2>} />
    </FournisseurCoach>);
    expect(screen.getByRole("button", { name: "Street Workout", pressed: true })).toBeVisible();
    expect(screen.getByRole("heading", { name: "From Zero to Hero" })).toBeVisible();
    expect(screen.queryByText("Séance D")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Poids/ })).toBeVisible();
    expect(screen.getByRole("link", { name: "Programme" })).toHaveAttribute("href", "/programme/street");
  });

  it.each([
    [/Muscles/, "Ton état musculaire"],
    [/Forme/, "Ta forme et ta tendance"],
    [/Poids/, "Ton poids"],
    [/^Programme/, "Ton programme"],
  ] as const)("ouvre et ferme %s avec le même contrôle accessible", async (name, titre) => {
    home(); const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: titre });
    expect(within(dialog).getByRole("heading", { name: titre })).toBeVisible();
    if (titre === "Ta forme et ta tendance") {
      expect(within(dialog).getByText("À adapter")).toBeVisible();
      expect(within(dialog).getByText("OK")).toBeVisible();
    }
    await user.click(within(dialog).getByRole("button", { name: "Fermer les détails" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("remplace les attentes par les données sans faux chiffre ni texte de chargement visible", () => {
    const { container, rerender } = render(<><AttenteMuscles /><AttenteObservations /></>);
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(container.textContent).not.toMatch(/Chargement/);
    expect(container.textContent).not.toMatch(/\d/);
    rerender(<><ResumeRecuperation etat={complementTest.recuperation} /><FournisseurCoach><ObservationsAccueil data={complementTest} /></FournisseurCoach></>);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Muscles/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /Coach · 2 points à voir/ })).toBeVisible();
  });

  it("place la vraie prochaine action avant les synthèses et ne charge aucun détail par fetch", () => {
    const { container } = home();
    expect(Array.from(container.querySelectorAll("h1,h2")).map((el) => el.textContent)).toEqual(["Salut Sacha.", "Séance D", "Aujourd’hui"]);
    expect(screen.getByRole("link", { name: "Commencer" })).toHaveAttribute("href", accueilTest.etat.action.href);
    expect(screen.queryByText("Biceps")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cable Curl :/)).not.toBeInTheDocument();
    expect(screen.queryByText("Calibration B")).not.toBeInTheDocument();
    expect(screen.queryByText("Phase de test")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    // La charte ne pose pas de mascotte sur l’accueil.
    expect(container.querySelectorAll("img.mascotte")).toHaveLength(0);
  });

  it("ouvre le vrai état musculaire, conserve ses détails, puis restitue le focus", async () => {
    home(); const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: /Muscles/ });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Ton état musculaire" });
    expect(within(dialog).getByText("Quadriceps")).toBeInTheDocument();
    expect(within(dialog).getByText("Biceps")).toBeInTheDocument();
    await user.click(within(dialog).getByText("Biceps"));
    expect(within(dialog).getByText("Biceps").closest("details")).toHaveAttribute("open");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("regroupe les observations sans les perdre, y compris préparation et dernières séances", async () => {
    home(); await userEvent.click(screen.getByRole("button", { name: /Coach · 2 points à voir/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Cable Curl : +2 kg proposés.")).toBeVisible();
    expect(within(dialog).getByText(/Préparation de la prochaine/)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: /Calibration B/ })).toHaveAttribute("href", "/sessions/historique-b?templateLettre=B&sessionDate=2026-09-10");
  });

  it("ferme les observations avant d'ouvrir le coach", async () => {
    home(); const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Coach · 2 points à voir/ }));
    await user.click(screen.getByRole("button", { name: "Comprendre ma séance" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Contexte coach")).toHaveTextContent("accueil");
  });

  it("rend le poids et son historique accessibles sans perdre la saisie", async () => {
    home(); await userEvent.click(screen.getByRole("button", { name: /Poids 90,5 kg/ }));
    expect(screen.getByText("Dernier poids : 90,5 kg")).toBeVisible();
    expect(screen.getByRole("link", { name: /Pesées et historique/ })).toHaveAttribute("href", "/bodyweight");
  });

  it("ouvre le coach au contexte accueil, uniquement au toucher", async () => {
    home(); expect(screen.getByLabelText("Contexte coach")).toHaveTextContent("fermé");
    await userEvent.click(screen.getByRole("button", { name: /Ton état du jour demande de l’attention/ }));
    expect(screen.getByLabelText("Contexte coach")).toHaveTextContent("accueil");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("distingue données manquantes et forme favorable", async () => {
    home({ ...accueilTest, user: { nom: "", poidsActuel: null }, feuJour: null, feuTendance: null, poids30jours: [] });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Salut.");
    expect(screen.getByRole("link", { name: /Forme Check-in/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Poids Ajouter/ }));
    expect(screen.getByText("Pas encore de poids enregistré.")).toBeVisible();
  });

  it("mène au check-in tant que l’état du jour manque, puis rend la main au coach", () => {
    const etat = { ...accueilTest.etat, etat: "prete", action: { type: "demarrer_seance", href: "/session/daily-state?date=2026-09-11&gymId=g", templateId: "t" } } as EtatDuJour;
    const { unmount } = home({ ...accueilTest, etat, feuJour: null, dureeMinutes: 55 } as typeof accueilTest);
    expect(screen.getByRole("link", { name: "Prêt pour le check-in" })).toHaveAttribute("href", etat.action.href);
    expect(screen.getByRole("link", { name: /Forme Check-in/ })).toHaveAttribute("href", etat.action.href);
    expect(screen.getByText("· ~55 min")).toBeVisible();
    unmount();
    home({ ...accueilTest, etat, feuJour: "vert" });
    expect(screen.queryByRole("link", { name: /check-in/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Forme Favorable/ })).toBeVisible();
  });

  it("expose une protection réelle avant d'ouvrir le détail", () => {
    render(<ResumeRecuperation etat={{ ...complementTest.recuperation!, muscles: [{ ...complementTest.recuperation!.muscles[0]!, etat: "a_menager", severiteContrainte: 5 }] }} />);
    expect(screen.getByRole("button", { name: /1 à protéger/ })).toBeVisible();
  });

  it("tolère une récupération indisponible sans inventer de muscles prêts", async () => {
    complement.mockRejectedValue(new Error("timeout"));
    render(await RecuperationAccueil({ userId: "utilisateur-test" }));
    expect(screen.getByRole("button", { name: /Muscles Indisponible/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByText(/momentanément indisponible/)).toBeVisible();
  });

  it("ne transforme pas l'absence d'observations en bonne santé prouvée", async () => {
    render(<FournisseurCoach><ObservationsAccueil data={{ ...complementTest, alertesPreSeance: [], precalcSession: null, weeklyDebrief: null, recentSessions: [] }} /></FournisseurCoach>);
    await userEvent.click(screen.getByRole("button", { name: /Coach · Aucune observation/ }));
    expect(screen.getByText("Aucune nouvelle recommandation à afficher.")).toBeVisible();
  });
});

describe("les parcours métier existants restent les seules actions", () => {
  it.each([
    ["sans_salle", "/gyms", "Choisir ma salle"],
    ["salle_vide", "/gyms/salle-test", "Renseigner la salle"],
    ["prete", accueilTest.etat.action.href, "Commencer ma séance"],
    ["deja_entraine", "/progression", "Voir ton évolution"],
    ["semaine_complete", "/progression", "Voir ton évolution"],
  ] as const)("%s conserve le href du moteur", (etat, href, bouton) => {
    home({ ...accueilTest, etat: { ...accueilTest.etat, etat, action: { ...accueilTest.etat.action, href } as EtatDuJour["action"] } });
    expect(screen.getByRole("link", { name: bouton })).toHaveAttribute("href", href);
  });

  it("reprend la séance active au lieu d'en démarrer une autre", async () => {
    useSessionStore.getState().start({ id: "session-test", seanceTemplateId: "modele-b", gymId: "salle-test" });
    home();
    expect(screen.queryByRole("link", { name: "Commencer" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reprendre ma séance" }));
    expect(push).toHaveBeenCalledWith("/sessions/new/modele-b");
    expect(useSessionStore.getState().active?.id).toBe("session-test");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("une séance périmée garde clôture et consentement d'abandon, sans effacer au premier clic", async () => {
    useSessionStore.getState().start({ id: "ancienne", seanceTemplateId: "modele-b", gymId: "salle-test" });
    useSessionStore.setState((s) => ({ active: { ...s.active!, startedAt: Date.now() - 7 * 3600_000 } }));
    home();
    await userEvent.click(await screen.findByRole("button", { name: "Clôturer" }));
    expect(push).toHaveBeenCalledWith("/sessions/new/modele-b/finish");
    await userEvent.click(screen.getByRole("button", { name: "Abandonner" }));
    expect(screen.getByRole("dialog", { name: "Abandonner la séance en cours ?" })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    expect(useSessionStore.getState().active?.id).toBe("ancienne");
  });
});

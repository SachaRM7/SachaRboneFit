import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SeancePrete } from "@/components/session/SeancePrete";
import { phraseAdaptation } from "@/components/session/phrase-adaptation";
import type { ExercicePrescrit } from "@/components/session/types";

vi.mock("@/components/coach/ContexteCoach", () => ({ DeclarerContexte: () => null }));

const exercice = (n: number, plus: Partial<ExercicePrescrit> = {}): ExercicePrescrit => ({
  id: `e${n}`, nom: `Exercice ${n}`, machineNom: `Machine ${n}`, slug: null, seriesCibles: 2,
  fourchetteRepsMin: 8, fourchetteRepsMax: 12, reposSecondes: 180, incrementsPossibles: [], ...plus,
});

it("montre la séance, dit ce qui a changé, et n'attend qu'un geste", async () => {
  const demarrer = vi.fn();
  const { container } = render(<SeancePrete
    nom="Push" salleNom="St-Martin-Du-Touch" exercices={[exercice(1, { slug: "machine-chest-press" }), exercice(2)]}
    volumeAjustePct={-25} volumeAjusteRaison="Sommeil 4.5h → -25%" modifierHref="/sessions/new/t/edit"
    ouverture={false} onRetour={() => {}} onDemarrer={demarrer}
  />);
  expect(screen.getByRole("heading", { name: "Push" })).toBeVisible();
  expect(screen.getByText(/St-Martin-Du-Touch · 2 exercices · ~\d+ min/)).toBeVisible();
  expect(screen.getByText(/Volume ajusté à ton sommeil/)).toBeVisible();
  expect(screen.getAllByText("2×8-12 · 180s")).toHaveLength(2);
  // La miniature est celle de la 3D, pas le dessin.
  expect(container.querySelector(".miniature img")?.getAttribute("src")).toContain("/models/exercises-3d/vignettes/");
  expect(screen.getByRole("link", { name: "Modifier" })).toHaveAttribute("href", "/sessions/new/t/edit");
  expect(demarrer).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Démarrer la séance" }));
  expect(demarrer).toHaveBeenCalledOnce();
});

it("ne dit « adaptée » que si quelque chose a changé, et nomme la vraie cause", () => {
  const intacte = [exercice(1)];
  expect(phraseAdaptation({ exercices: intacte })).toBeNull();
  expect(phraseAdaptation({ volumeAjustePct: 0, exercices: intacte })).toBeNull();
  expect(phraseAdaptation({ volumeAjustePct: -40, volumeAjusteRaison: "Sommeil 4h → -25% ; Jeûne → -15% ; Shift nuit → -20%", exercices: intacte }))
    .toBe("Volume ajusté à ton sommeil, ton jeûne et tes horaires");
  expect(phraseAdaptation({ volumeAjustePct: -10, volumeAjusteRaison: null, exercices: intacte })).toBe("Volume réduit de 10 %");
  expect(phraseAdaptation({ exercices: [exercice(1, { raisonSubstitution: "machine absente" })] })).toBe("1 exercice remplacé pour cette salle");
});

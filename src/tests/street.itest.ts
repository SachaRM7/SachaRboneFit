import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users, streetProfiles, sessionLogs } from "@/db/schema";
import { ouvrirStreet, profilStreet } from "@/services/street";
import {
  terminerSeance,
  enregistrerSerie,
  seriesDeLaSeance,
} from "@/services/seances";
import { lirePlan } from "@/services/plan-seance";
import { catalogue, format, parSlug, semaine } from "@/lib/street/fit";
it("une semaine débutant sur le carnet commun, sans historique inventé", async () => {
  const uid = randomUUID();
  await db.insert(users).values({ id: uid, email: uid + "@test.invalid" });
  await db.insert(streetProfiles).values({ userId: uid });
  const initial = await profilStreet(uid);
  expect(initial.view.library).toHaveLength(73);
  expect(parSlug.size).toBe(73);
  expect(initial.view.plans.map((p) => p.type)).toEqual([
    "force",
    "cardio",
    "force",
    "mobilite",
    "force",
    "cardio",
    "repos",
  ]);
  expect(semaine(initial.data, 215, Date.now()).stage).toBe(0);
  expect(
    initial.view.library.find((r) => r.id === 20)?.reasons.join(""),
  ).not.toContain("Vérifier");
  expect(
    initial.view.library.find((r) => r.id === 0)?.reasons.join(""),
  ).toContain("Support");
  expect(catalogue.filter((r) => format(r) === "portage")).toHaveLength(1);
  for (let day = 0; day < 6; day++) {
    const url = await db.transaction((tx) => ouvrirStreet(uid, { day }, tx));
    expect(await db.transaction((tx) => ouvrirStreet(uid, { day }, tx))).toBe(
      url,
    );
    const id = new URL(url, "https://fit.example").searchParams.get(
      "sessionId",
    )!;
    const plan = await lirePlan(uid, id);
    expect(plan!.items.length).toBeGreaterThan(0);
    const series = plan!.items.flatMap((item) =>
      Array.from({ length: item.seriesCibles }, (_, i) => {
        const n = item.fourchetteRepsMin;
        const mesure =
          item.formatEffort === "duree"
            ? { type: "duree" as const, secondes: n }
            : item.formatEffort === "duree_cote"
              ? {
                  type: "duree_cote" as const,
                  secondesGauche: n,
                  secondesDroite: n,
                }
              : null;
        return {
          exerciseInstanceId: item.id,
          numeroSerie: i + 1,
          charge: mesure ? null : 0,
          repsEffectuees: mesure ? null : n + (i === 0 ? 1 : -1),
          mesure,
        };
      }),
    );
    for (const serie of series)
      await enregistrerSerie({
        userId: uid,
        sessionLogId: id,
        serie,
        revision: Date.now(),
      });
    await terminerSeance({
      userId: uid,
      sessionLogId: id,
      dureeMinutes: 18,
      series,
    });
    expect(await seriesDeLaSeance(uid, id)).toHaveLength(series.length);
    await db
      .update(sessionLogs)
      .set({
        date: new Date(Date.now() - (6 - day) * 86400000)
          .toISOString()
          .slice(0, 10),
      })
      .where(eq(sessionLogs.id, id));
  }
  const after = await profilStreet(uid);
  expect(after.data.log).toHaveLength(6);
  expect(after.view.progress.qualified).toBe(false);
  await expect(
    db.transaction((tx) => ouvrirStreet(uid, { day: 6 }, tx)),
  ).rejects.toThrow();
  await expect(
    db.transaction((tx) => ouvrirStreet(uid, { day: 2, libre: [10] }, tx)),
  ).rejects.toThrow();
});
it("import sélectif, sans doublons, refuse les mesures ambiguës", async () => {
  const { importerStreet } = await import("@/services/import-street");
  const { gyms } = await import("@/db/schema");
  const uid = randomUUID();
  await db.insert(users).values({ id: uid, email: uid + "@test.invalid" });
  const [g] = await db
    .insert(gyms)
    .values({ userId: uid, nom: "Maison" })
    .returning();
  const entry = {
    date: Date.now() - 86400000,
    seconds: 360,
    title: "Test",
    logs: [
      { eid: 20, count: 9 },
      { eid: 10, count: 40, out: 18, back: 22, leftKg: 5, rightKg: 8 },
    ],
  };
  const file = {
    schema: 2,
    log: [
      entry,
      {
        ...entry,
        date: entry.date - 86400000,
        logs: [{ eid: 20, count: 60, timed: true }],
      },
    ],
  };
  expect((await importerStreet(uid, g!.id, file)).map((x) => x.status)).toEqual(
    ["prête", "mesure ambiguë"],
  );
  expect((await profilStreet(uid)).data.log).toHaveLength(0);
  const [first] = await importerStreet(uid, g!.id, file, true);
  expect((await importerStreet(uid, g!.id, file, true))[0]?.status).toBe(
    "déjà importée",
  );
  expect(await seriesDeLaSeance(uid, first!.id!)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        mesure: { type: "portage", metres: 40, kgGauche: 5, kgDroite: 8 },
      }),
    ]),
  );
});

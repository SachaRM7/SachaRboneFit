import { it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users, gyms, setLogs, sessionLogs, streetProfiles, sessionPlanItems } from "@/db/schema";
import { importerStreet } from "@/services/import-street";
import { profilStreet, ouvrirStreet } from "@/services/street";
import { lirePlan } from "@/services/plan-seance";
import { POST } from "@/app/api/street/route";

let compte = "";
vi.mock("@/lib/supabase/auth-helper", () => ({
  getAuthenticatedUserId: async () => compte,
}));
async function decor() {
  const uid = randomUUID();
  await db.insert(users).values({ id: uid, email: uid + "@test.invalid" });
  const [g] = await db
    .insert(gyms)
    .values({ userId: uid, nom: "Maison" })
    .returning();
  return { uid, lieu: g!.id };
}
const jour = (n: number) => Date.now() - n * 86400000;
it("relit les séries compactes, écarte les ambiguïtés et garde les archives hors du moteur", async () => {
  const { uid, lieu } = await decor();
  // Exemple positionnel tel qu’écrit par le sérialiseur sets1 de Hero.
  const row = [
    { leftKg: 8.5, rightKg: 10, out: 12, back: 20 },
    [0],
    [10],
    ["Marche du fermier"],
    ["m"],
    [false],
    [32],
    [27],
    [30],
    [1],
    [90],
    [90],
    [18.5],
    ["Propre"],
    [7],
    [3],
    [false],
  ];
  const base = {
    title: "Circuit",
    date: jour(3),
    seconds: 321,
    notes: "Recette",
    logs: [row],
  };
  const file = {
    schema: 2,
    layout: "sets1",
    log: [
      base,
      { ...base, date: jour(5), archived: true },
      { ...base, date: jour(6), logs: [row.slice(0, -1)] },
      {
        ...base,
        date: jour(7),
        logs: [[{ ...(row[0] as object), out: 22 }, ...row.slice(1)]],
      },
    ],
  };
  const avant = JSON.stringify(file);
  const lecture = await importerStreet(uid, lieu, file);
  expect(lecture.map((x) => x.status)).toEqual([
    "prête",
    "prête",
    "format compact à revoir",
    "mesure ambiguë",
  ]);
  expect(await db.$count(sessionLogs, eq(sessionLogs.userId, uid))).toBe(0);
  const [s, a] = await importerStreet(uid, lieu, file, true);
  expect(JSON.stringify(file)).toEqual(avant);
  expect((await importerStreet(uid, lieu, file, true))[0]?.status).toBe(
    "déjà importée",
  );
  expect(await db.$count(sessionLogs, eq(sessionLogs.userId, uid))).toBe(2);
  expect(
    (
      await db.query.sessionLogs.findFirst({
        where: eq(sessionLogs.id, a!.id!),
      })
    )?.archiveLe,
  ).toBeInstanceOf(Date);
  expect(
    await db.query.sessionLogs.findFirst({ where: eq(sessionLogs.id, s!.id!) }),
  ).toMatchObject({ street: { seconds: 321 }, notesSeance: "Recette" });
  expect((await profilStreet(uid)).data.log).toHaveLength(1);
  await db
    .insert(streetProfiles)
    .values({
      userId: uid,
      preferences: {
        inventory: { cans: { owned: true, safe: true, capacity: 12 } },
      },
    });
  const url = await db.transaction((tx) =>
    ouvrirStreet(uid, { day: 0, libre: [10] }, tx),
  );
  const plan = await lirePlan(
    uid,
    new URL(url, "https://fit.example").searchParams.get("sessionId")!,
  );
  expect(plan!.items[0]!.historiqueMesures).toEqual([
    {
      sessionLogId: s!.id,
      date: expect.any(String),
      series: [
        {
          numero: 1,
          mesure: { type: "portage", metres: 32, kgGauche: 8.5, kgDroite: 10 },
        },
      ],
    },
  ]);
  expect(plan!.items[0]!.historique).toEqual([]);
});
it("une douleur suffit, les champs omis ne sont ni fabriqués ni effacés", async () => {
  const { uid, lieu } = await decor();
  const [s] = await importerStreet(
    uid,
    lieu,
    {
      schema: 2,
      log: [
        {
          date: jour(1),
          title: "Test",
          seconds: 300,
          logs: [{ eid: 20, count: 9 }],
        },
      ],
    },
    true,
  );
  const log = () =>
    db.query.setLogs.findFirst({ where: eq(setLogs.sessionLogId, s!.id!) });
  const id = (await log())!.id;
  async function send(input: object) {
    return (
      await POST(
        new Request("https://fit.example/api/street", {
          method: "POST",
          body: JSON.stringify({ type: "retour", id, ...input }),
        }),
      )
    ).status;
  }
  compte = uid;
  expect(await send({ pain: true })).toBe(200);
  expect((await log())!.retour).toEqual({ pain: true });
  expect((await log())!.rpeEffectif).toBeNull();
  expect(await send({ quality: "À revoir", rir: 0, rpe: 8 })).toBe(200);
  expect((await log())!.retour).toEqual({
    quality: "À revoir",
    rir: 0,
    pain: true,
  });
  expect(
    (await profilStreet(uid)).view.library
      .find((x) => x.id === 20)!
      .reasons.join(" "),
  ).toContain("ménager");
  compte = randomUUID();
  expect(await send({ pain: false })).toBe(409);
  expect((await log())!.retour!.pain).toBe(true);
});
it("remplace seulement par une variante éligible et retrouve la bonne cible à la reprise", async () => {
  const { uid, lieu } = await decor();
  compte = uid;
  const { POST: substituer } = await import("@/app/api/seance-du-jour/substituer/route");
  const { GET: liste } = await import("@/app/api/exercise-instances/route");
  const { instanceStreet } = await import("@/services/street");
  await db.insert(streetProfiles).values({ userId: uid });
  const mur = await db.transaction((tx) => instanceStreet(tx, uid, lieu, 33));
  for (const n of [10, 7, 4]) {
    const [s] = await db.insert(sessionLogs).values({
      userId: uid, gymId: lieu, date: new Date(jour(n)).toISOString().slice(0, 10), dureeMinutes: 15,
    }).returning();
    await db.insert(sessionPlanItems).values({
      sessionLogId: s!.id, exerciseInstanceId: mur.id, ordre: 1, seriesCibles: 1,
      fourchetteRepsMin: 14, fourchetteRepsMax: 14, reposSecondes: 90,
    });
    await db.insert(setLogs).values({
      sessionLogId: s!.id, exerciseInstanceId: mur.id, numeroSerie: 1, repsEffectuees: 14,
      charge: 0, rpeEffectif: 6, retour: { quality: "Propre", pain: false, rir: 3 },
    });
  }
  expect((await profilStreet(uid)).view.library.find((x) => x.id === 20)?.reasons).toEqual([]);
  const lien = await db.transaction((tx) =>
    ouvrirStreet(uid, { day: 0, libre: [33] }, tx),
  );
  const id = new URL(lien, "https://fit.example").searchParams.get("sessionId")!;
  const ancien = (await lirePlan(uid, id))!.items[0]!.id;
  const instance = (eid: number) => db.transaction((tx) => instanceStreet(tx, uid, lieu, eid));
  const inclinee = await instance(0);
  const sol = await instance(20);
  const gainage = await instance(4);
  const parc = () => liste(new Request("https://fit.example/api/exercise-instances?gymId=" + lieu + "&sessionLogId=" + id));
  const donnees = await (await parc()).json();
  expect(donnees.some((i: { id: string }) => i.id === inclinee.id)).toBe(false);
  const essai = async (candidat: string) => (await substituer(new Request("https://fit.example/api/seance-du-jour/substituer", {
    method: "POST",
    body: JSON.stringify({ sessionLogId: id, remplaceInstanceId: ancien, remplacantInstanceId: candidat, raison: "autre" }),
  }))).status;
  expect(await essai(inclinee.id)).toBe(409);
  expect(await essai(gainage.id)).toBe(409);
  compte = randomUUID();
  expect((await parc()).status).toBe(404);
  expect(await essai(sol.id)).toBe(404);
  compte = uid;
  expect(await essai(sol.id)).toBe(200);
  expect((await lirePlan(uid, id))!.items[0]).toMatchObject({
    id: sol.id, fourchetteRepsMin: 3, cibleStreet: "3 rép.", historique: [],
  });
  expect(await essai(sol.id)).toBe(409);
  await db.update(sessionLogs).set({ dureeMinutes: 10 }).where(eq(sessionLogs.id, id));
  expect(await essai(sol.id)).toBe(409);
});

import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/db/client";
import { eq } from "drizzle-orm";
import { users, sessionLogs } from "@/db/schema";
import { version } from "@/lib/video/mesures";
import { GET, POST } from "@/app/api/technique/route";
const a = randomUUID(),
  b = randomUUID();
let auth = a;
vi.mock("@/lib/supabase/auth-helper", () => ({
  getAuthenticatedUserId: async () => auth,
}));
const id = randomUUID();
async function send(data: object) {
  return POST(
    new Request("https://fit.example/api/technique", {
      method: "POST",
      body: JSON.stringify({ id, ...data }),
    }),
  );
}
it("les rapports sont privés, isolés, révocables et strictement structurés", async () => {
  for (const user of [a, b])
    await db.insert(users).values({ id: user, email: user + "@test.invalid" });
  const input = {
    type: "ajouter",
    mouvement: 20,
    version,
    mesures: {
      coverage: 1,
      confidence: "exploitable",
      repetitions: 4,
      amplitude: 76,
      ecart: 20,
      coefficient: 3,
    },
  };
  expect((await send({ ...input, video: "data:" })).status).toBe(400);
  expect((await send(input)).status).toBe(200);
  expect(await (await GET()).json()).toMatchObject([
    { applique: false, partage: false },
  ]);
  auth = b;
  expect(await (await GET()).json()).toEqual([]);
  expect((await send({ type: "appliquer", actif: true })).status).toBe(400);
  auth = a;
  for (const type of ["partage", "appliquer"])
    for (const actif of [true, false])
      expect((await send({ type, actif })).status).toBe(200);
  const [session] = await db
    .insert(sessionLogs)
    .values({ userId: a, date: "2025-03-01" })
    .returning();
  const linked = { ...input, id: randomUUID(), session: session!.id };
  expect((await send(linked)).status).toBe(200);
  expect(
    (await send({ type: "appliquer", actif: true, id: linked.id })).status,
  ).toBe(200);
  await db
    .update(sessionLogs)
    .set({ archiveLe: new Date() })
    .where(eq(sessionLogs.id, session!.id));
  expect((await send({ ...linked, id: randomUUID() })).status).toBe(400);
  expect(
    (await send({ type: "partage", actif: true, id: linked.id })).status,
  ).toBe(400);
  expect(
    (await send({ type: "appliquer", actif: false, id: linked.id })).status,
  ).toBe(200);
  await send({ type: "effacer", id: linked.id });
  await send({ type: "effacer" });
  expect(await (await GET()).json()).toEqual([]);
});

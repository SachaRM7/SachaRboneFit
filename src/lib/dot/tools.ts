import { rapportActif } from "@/db/archivage";
import { techniqueReports } from "@/db/schema";
import { and, eq, desc, isNull, gt, or, sql, asc } from "drizzle-orm";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { db } from "@/db/client";
import {
  users,
  exercises,
  exerciseInstances,
  sessionLogs,
  setLogs,
  setLogRevisions,
  programmeBlocs,
  seanceTemplates,
  exerciseInTemplate,
  sessionPlanItems,
  streetProfiles,
  dailyStates,
  dotActions,
  dotGrants,
} from "@/db/schema";
import { seancesRealisees } from "@/db/archivage";
import { recordsPersonnels, volumeParMuscle } from "@/services/progression";
import { profilStreet } from "@/services/street";
import { preparerProposition } from "@/services/propositions-coach";
import { serieSchema } from "@/lib/validators/serie";
import { preferencesSchema } from "@/lib/street/fit";
import {
  motifSerieInvalide,
  effortRequisPour,
} from "@/lib/engine/serie-realisee";
import { hash } from "./oauth";

type Grant = typeof dotGrants.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const today = () => new Date().toISOString().slice(0, 10);
const date = z.iso.date();
const id = z.uuid();
const titre = z.string().trim().min(1).max(100);
const cle = z
  .uuid()
  .describe("Même UUID pour toute nouvelle tentative de la même action");
const explicit = z
  .literal(true)
  .describe(
    "Seulement si la personne a explicitement communiqué ces données et demandé leur saisie",
  );
const refuse = (): never => {
  throw Error("Opération refusée");
};
const result = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data ?? null) }],
});
const sessionColumns = {
  id: sessionLogs.id,
  date: sessionLogs.date,
  minutes: sessionLogs.dureeMinutes,
};
async function bilan(uid: string, days: number) {
  const depuis = new Date(Date.now() - (days - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  const sessions = await db
    .select(sessionColumns)
    .from(sessionLogs)
    .where(and(seancesRealisees(uid), sql`${sessionLogs.date} >= ${depuis}`));
  return {
    depuis,
    nombre: sessions.length,
    minutes: sessions.reduce((a, s) => a + (s.minutes ?? 0), 0),
    volume: await volumeParMuscle(uid, depuis),
  };
}
export function serveur(g: Grant) {
  const uid = g.userId;
  const mcp = new McpServer({ name: "sacharbone-fit", version: "1.0.0" });
  function tool<T extends z.ZodRawShape>(
    name: string,
    description: string,
    shape: T,
    fn: (arg: z.infer<z.ZodObject<T>>, tx: Tx) => Promise<unknown>,
    write = false,
  ) {
    if (write && !g.scope.split(" ").includes("fit.write")) return;
    const schema = z.strictObject(shape);
    mcp.registerTool(
      name,
      {
        description,
        inputSchema: schema as z.ZodObject<z.ZodRawShape>,
        annotations: {
          readOnlyHint: !write,
          destructiveHint: false,
          openWorldHint: false,
          idempotentHint: true,
        },
      },
      async (input: unknown) => {
        const event = { userId: uid, grantId: g.id, outil: name };
        try {
          const args = schema.parse(input);
          const data = await db.transaction(async (tx) => {
            const [current] = await tx
              .select()
              .from(dotGrants)
              .where(
                and(
                  eq(dotGrants.id, g.id),
                  eq(dotGrants.userId, uid),
                  eq(dotGrants.accessHash, g.accessHash!),
                  eq(dotGrants.revoked, false),
                  gt(dotGrants.expires, Date.now()),
                ),
              )
              .for("share");
            if (
              !current ||
              !current.scope
                .split(" ")
                .includes(write ? "fit.write" : "fit.read")
            )
              return refuse();
            const key = write ? cle.parse(Reflect.get(args, "cle")) : null;
            const fingerprint = key ? hash(name + JSON.stringify(args)) : null;
            if (key) {
              await tx.execute(
                sql`select pg_advisory_xact_lock(hashtext(${uid}))`,
              );
              const old = await tx.query.dotActions.findFirst({
                where: and(eq(dotActions.userId, uid), eq(dotActions.cle, key)),
              });
              if (old) {
                if (old.empreinte !== fingerprint) return refuse();
                await tx
                  .insert(dotActions)
                  .values({ ...event, statut: "rejouée" });
                return old.reponse;
              }
            }
            const value = await fn(args, tx);
            await tx.insert(dotActions).values({
              ...event,
              statut: write ? "traitée" : "lue",
              cle: key,
              empreinte: fingerprint,
              reponse: write ? value : null,
            });
            return value;
          });
          return result(data);
        } catch {
          await db
            .insert(dotActions)
            .values({ ...event, statut: "refusée" })
            .catch(() => {});
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: "Action refusée ou indisponible. Vérifie les droits et les données.",
              },
            ],
          };
        }
      },
    );
  }
  tool("profil", "Fréquence et temps disponibles", {}, async (_, tx) =>
    tx.query.users.findFirst({
      where: eq(users.id, uid),
      columns: {
        frequenceCibleParSemaine: true,
        dureeSeanceCibleMinutes: true,
      },
    }),
  );
  tool(
    "programme",
    "Programme actif et phase Street sélectionnée",
    {},
    async (_, tx) => ({
      fit: await tx
        .select({
          id: programmeBlocs.id,
          nom: programmeBlocs.nom,
          type: programmeBlocs.typeCycle,
        })
        .from(programmeBlocs)
        .where(
          and(
            eq(programmeBlocs.userId, uid),
            eq(programmeBlocs.actif, true),
            isNull(programmeBlocs.archiveLe),
          ),
        ),
      street: await tx.query.streetProfiles.findFirst({
        where: eq(streetProfiles.userId, uid),
        columns: { stage: true },
      }),
    }),
  );
  tool(
    "seance_prevue",
    "Gabarits et séance ouverte. Aucune réalisation implicite.",
    {},
    async (_, tx) => {
      const s = await tx.query.sessionLogs.findFirst({
        where: and(
          eq(sessionLogs.userId, uid),
          isNull(sessionLogs.dureeMinutes),
          isNull(sessionLogs.archiveLe),
        ),
        columns: { id: true, date: true },
        orderBy: desc(sessionLogs.createdAt),
      });
      const slots = s
        ? await tx
            .select({
              instance: sessionPlanItems.exerciseInstanceId,
              series: sessionPlanItems.seriesCibles,
              cible: sessionPlanItems.cibleStreet,
            })
            .from(sessionPlanItems)
            .where(eq(sessionPlanItems.sessionLogId, s.id))
        : [];
      const templates = await tx
        .select({
          id: seanceTemplates.id,
          nom: seanceTemplates.nom,
          ligne: exerciseInTemplate.id,
          instance: exerciseInTemplate.exerciseInstanceId,
          date: seanceTemplates.datePrevue,
        })
        .from(seanceTemplates)
        .innerJoin(
          programmeBlocs,
          eq(programmeBlocs.id, seanceTemplates.blocId),
        )
        .leftJoin(
          exerciseInTemplate,
          and(
            eq(exerciseInTemplate.seanceTemplateId, seanceTemplates.id),
            isNull(exerciseInTemplate.archiveLe),
          ),
        )
        .where(
          and(
            eq(programmeBlocs.userId, uid),
            isNull(programmeBlocs.archiveLe),
            or(
              eq(programmeBlocs.actif, true),
              sql`${seanceTemplates.datePrevue} >= ${today()}`,
            ),
          ),
        )
        .limit(100);
      const { view } = await profilStreet(uid, tx);
      return {
        ouverte: s,
        slots,
        templates,
        street: view.active
          ? view.plans[(new Date().getUTCDay() + 6) % 7]
          : null,
      };
    },
  );
  tool(
    "historique",
    "Séances avec séries effectivement enregistrées",
    {},
    async (_, tx) =>
      tx
        .select(sessionColumns)
        .from(sessionLogs)
        .where(seancesRealisees(uid))
        .orderBy(desc(sessionLogs.date))
        .limit(60),
  );
  tool(
    "performances",
    "Séries réelles d’une séance",
    { session: id },
    async (a, tx) =>
      tx
        .select({
          serie: setLogs.id,
          nom: exercises.nom,
          reps: setLogs.repsEffectuees,
          kg: setLogs.charge,
          mesure: setLogs.mesure,
          rpe: setLogs.rpeEffectif,
        })
        .from(setLogs)
        .innerJoin(sessionLogs, eq(sessionLogs.id, setLogs.sessionLogId))
        .innerJoin(
          exerciseInstances,
          eq(exerciseInstances.id, setLogs.exerciseInstanceId),
        )
        .innerJoin(exercises, eq(exercises.id, exerciseInstances.exerciseId))
        .where(and(eq(sessionLogs.id, a.session), seancesRealisees(uid)))
        .orderBy(asc(setLogs.numeroSerie)),
  );
  tool("records", "Records calculés du carnet", {}, async () =>
    recordsPersonnels(uid),
  );
  tool("objectifs", "Objectif déclaré et échéance", {}, async (_, tx) =>
    tx.query.users.findFirst({
      where: eq(users.id, uid),
      columns: { objectifType: true, objectifChiffre: true, dateCible: true },
    }),
  );
  tool(
    "exercices",
    "Exercices communs et personnels, mouvements Street et conditions",
    {},
    async (_, tx) => ({
      fit: await tx
        .select({ id: exercises.id, nom: exercises.nom, slug: exercises.slug })
        .from(exercises)
        .where(or(isNull(exercises.userId), eq(exercises.userId, uid))),
      street: (await profilStreet(uid, tx)).view.library.map(
        ({ id, name, reasons }) => ({ id, name, reasons }),
      ),
    }),
  );
  tool(
    "materiel",
    "Inventaire personnel sans prix ni notes",
    {},
    async (_, tx) => ({
      inventaire: (
        await tx.query.streetProfiles.findFirst({
          where: eq(streetProfiles.userId, uid),
        })
      )?.preferences.inventory,
      instances: await tx
        .select({
          id: exerciseInstances.id,
          nom: exerciseInstances.machineNom,
          convention: exerciseInstances.conventionCharge,
        })
        .from(exerciseInstances)
        .where(
          and(
            eq(exerciseInstances.userId, uid),
            isNull(exerciseInstances.archiveLe),
          ),
        ),
    }),
  );
  tool("recuperation", "Sommeil et énergie sur 14 bilans", {}, async (_, tx) =>
    tx
      .select({
        date: dailyStates.date,
        sommeil: dailyStates.sommeilHeures,
        energie: dailyStates.energieDepart,
      })
      .from(dailyStates)
      .where(eq(dailyStates.userId, uid))
      .orderBy(desc(dailyStates.date))
      .limit(14),
  );
  tool("nutrition", "Apports saisis sur 14 bilans", {}, async (_, tx) =>
    tx
      .select({ date: dailyStates.date, apports: dailyStates.nutrition })
      .from(dailyStates)
      .where(eq(dailyStates.userId, uid))
      .orderBy(desc(dailyStates.date))
      .limit(14),
  );
  tool(
    "statistiques",
    "Volume longitudinal sur une période en jours",
    { jours: z.int().min(1).max(1825) },
    async (a) => bilan(uid, a.jours),
  );
  tool("generer_bilan", "Synthèse des sept derniers jours", {}, async () =>
    bilan(uid, 7),
  );
  tool(
    "analyses_video",
    "Rapports explicitement partagés, sans images ni fichiers",
    {},
    async (_, tx) =>
      tx
        .select({
          date: techniqueReports.createdAt,
          version: techniqueReports.version,
          mouvement: techniqueReports.mouvement,
          mesures: techniqueReports.mesures,
        })
        .from(techniqueReports)
        .where(
          and(
            eq(techniqueReports.userId, uid),
            eq(techniqueReports.partage, true),
            rapportActif(uid),
          ),
        )
        .orderBy(desc(techniqueReports.createdAt))
        .limit(40),
  );
  tool(
    "mettre_a_jour_objectif",
    "Modifier l’objectif chiffré sur demande",
    { cle, explicit, objectif: titre },
    async (a, tx) => {
      await tx
        .update(users)
        .set({ objectifChiffre: a.objectif })
        .where(eq(users.id, uid));
      return { statut: "appliqué" };
    },
    true,
  );
  tool(
    "ajouter_recuperation",
    "Consigner les valeurs communiquées",
    {
      cle,
      explicit,
      date,
      sommeil: z.number().min(0).max(24),
      energie: z.int().min(1).max(10),
    },
    async (a, tx) => {
      if (a.date > today()) return refuse();
      const set = { sommeilHeures: a.sommeil, energieDepart: a.energie };
      await tx
        .insert(dailyStates)
        .values({ userId: uid, date: a.date, ...set })
        .onConflictDoUpdate({
          target: [dailyStates.userId, dailyStates.date],
          set,
        });
      return { statut: "appliqué" };
    },
    true,
  );
  tool(
    "mettre_a_jour_inventaire",
    "Déclarer la possession. La sécurité reste à vérifier dans Fit.",
    { cle, explicit, materiel: titre, possede: z.boolean() },
    async (a, tx) => {
      const profil = await tx.query.streetProfiles.findFirst({
        where: eq(streetProfiles.userId, uid),
      });
      if (!profil) return refuse();
      const preferences = preferencesSchema.parse({
        ...profil.preferences,
        inventory: {
          ...profil.preferences.inventory,
          [a.materiel]: { owned: a.possede, safe: false },
        },
      });
      await tx
        .update(streetProfiles)
        .set({ preferences })
        .where(eq(streetProfiles.userId, uid));
      return { statut: "à vérifier" };
    },
    true,
  );
  tool(
    "proposer_adaptation",
    "Proposer un volume à valider dans Fit sans l’appliquer",
    { cle, gabarit: id, ligne: id, series: z.int().positive().max(10) },
    async (a, tx) => {
      const p = await preparerProposition({
        userId: uid,
        ecriture: tx,
        seanceTemplateId: a.gabarit,
        operation: {
          type: "ajuster_volume",
          ligneId: a.ligne,
          seriesCibles: a.series,
        },
      });
      return { statut: "proposé", id: p.id };
    },
    true,
  );
  tool(
    "creer_seance",
    "Planifier une copie d’un gabarit pour une date future, sans l’enregistrer comme réalisée",
    { cle, explicit, gabarit: id, date, nom: titre },
    async (a, tx) => {
      if (a.date <= today()) return refuse();
      const [base] = await tx
        .select({ bloc: programmeBlocs.id, lettre: seanceTemplates.lettre })
        .from(seanceTemplates)
        .innerJoin(
          programmeBlocs,
          eq(programmeBlocs.id, seanceTemplates.blocId),
        )
        .where(
          and(
            eq(programmeBlocs.userId, uid),
            eq(seanceTemplates.id, a.gabarit),
            isNull(programmeBlocs.archiveLe),
          ),
        );
      const lignes = await tx
        .select()
        .from(exerciseInTemplate)
        .where(
          and(
            eq(exerciseInTemplate.seanceTemplateId, a.gabarit),
            isNull(exerciseInTemplate.archiveLe),
          ),
        );
      if (!base || !lignes.length) return refuse();
      const [b] = await tx
        .insert(programmeBlocs)
        .values({
          userId: uid,
          nom: "Planning · " + a.nom,
          typeCycle: "planifie",
          dateDebut: a.date,
          actif: false,
        })
        .returning();
      const [s] = await tx
        .insert(seanceTemplates)
        .values({
          blocId: b!.id,
          nom: a.nom,
          lettre: base.lettre,
          ordreDansSemaine: 1,
          datePrevue: a.date,
        })
        .returning();
      await tx.insert(exerciseInTemplate).values(
        lignes.map((l) => ({
          ...l,
          id: undefined,
          createdAt: undefined,
          updatedAt: undefined,
          seanceTemplateId: s!.id,
        })),
      );
      return { statut: "planifiée", id: s!.id };
    },
    true,
  );
  tool(
    "modifier_seance",
    "Déplacer et renommer une séance future",
    { cle, explicit, gabarit: id, date, nom: titre },
    async (a, tx) => {
      if (a.date <= today()) return refuse();
      const rows = await tx
        .update(seanceTemplates)
        .set({ nom: a.nom, datePrevue: a.date })
        .from(programmeBlocs)
        .where(
          and(
            eq(seanceTemplates.id, a.gabarit),
            gt(seanceTemplates.datePrevue, today()),
            eq(seanceTemplates.blocId, programmeBlocs.id),
            eq(programmeBlocs.userId, uid),
            isNull(programmeBlocs.archiveLe),
          ),
        )
        .returning({ id: seanceTemplates.id });
      if (!rows.length) return refuse();
      return { statut: "appliqué" };
    },
    true,
  );
  tool(
    "enregistrer_performance",
    "Ajouter uniquement une série explicitement communiquée sur une séance ouverte. Ne jamais extrapoler ni clôturer.",
    { cle, explicit, session: id, serie: serieSchema.omit({ notes: true }) },
    async (a, tx) => {
      const s = a.serie;
      const [scope] = await tx
        .select({
          formatEffort: exercises.formatEffort,
          conventionCharge: exerciseInstances.conventionCharge,
          natureCharge: exerciseInstances.natureCharge,
          phase: programmeBlocs.typeCycle,
        })
        .from(sessionLogs)
        .innerJoin(
          sessionPlanItems,
          eq(sessionPlanItems.sessionLogId, sessionLogs.id),
        )
        .innerJoin(
          exerciseInstances,
          eq(sessionPlanItems.exerciseInstanceId, exerciseInstances.id),
        )
        .innerJoin(exercises, eq(exercises.id, exerciseInstances.exerciseId))
        .leftJoin(
          seanceTemplates,
          eq(seanceTemplates.id, sessionLogs.seanceTemplateId),
        )
        .leftJoin(programmeBlocs, eq(programmeBlocs.id, seanceTemplates.blocId))
        .where(
          and(
            eq(sessionLogs.userId, uid),
            eq(sessionLogs.id, a.session),
            isNull(sessionLogs.dureeMinutes),
            isNull(sessionLogs.archiveLe),
            eq(exerciseInstances.id, s.exerciseInstanceId),
          ),
        )
        .for("update", { of: sessionLogs });
      if (
        !scope ||
        motifSerieInvalide(s, scope, {
          effortRequis: effortRequisPour(scope.phase),
        })
      )
        return refuse();
      if (
        await tx.query.setLogs.findFirst({
          where: and(
            eq(setLogs.sessionLogId, a.session),
            eq(setLogs.exerciseInstanceId, s.exerciseInstanceId),
            eq(setLogs.numeroSerie, s.numeroSerie),
          ),
        })
      )
        return refuse();
      const reserved = await tx
        .insert(setLogRevisions)
        .values({
          sessionLogId: a.session,
          exerciseInstanceId: s.exerciseInstanceId,
          numeroSerie: s.numeroSerie,
          revision: Date.now(),
        })
        .onConflictDoNothing()
        .returning();
      if (!reserved.length) return refuse();
      const [row] = await tx
        .insert(setLogs)
        .values({
          ...s,
          charge: s.mesure ? null : (s.charge ?? 0),
          sessionLogId: a.session,
        })
        .returning({ id: setLogs.id });
      return { statut: "appliqué", id: row!.id };
    },
    true,
  );
  return mcp;
}

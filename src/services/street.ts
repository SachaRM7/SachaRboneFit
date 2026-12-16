import { rapportActif } from "@/db/archivage";
import { techniqueReports } from "@/db/schema";
import { and, desc, eq, isNull, sql, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import type { Lecteur } from "@/db/lecteur";
import {
  bodyWeights,
  dailyStates,
  exercises,
  exerciseInstances,
  gyms,
  programmeBlocs,
  seanceTemplates,
  sessionLogs,
  sessionPlanItems,
  setLogs,
  streetProfiles,
} from "@/db/schema";
import { feuObserve } from "@/lib/engine/feu-biologique";
import { contraintesActives } from "./contraintes";
import { credited } from "@/lib/street/adaptive/history";
import {
  catalogue,
  convention,
  format,
  mouvement,
  slug,
  parSlug,
  quantite,
  semaine,
  cible,
  dose,
  type Item,
} from "@/lib/street/fit";
import { dayKey } from "@/lib/street/adaptive/common";
import { missing } from "@/lib/street/catalog";
import { CATALOGUE } from "@/lib/referentiels/catalogue";
import { z } from "zod";

export class Refus extends Error {}
const muscles = [
  "pectoraux",
  "epaules",
  "epaules",
  "deltoide_posterieur",
  "biceps",
  "triceps",
  "avant_bras",
  "haut_dos",
  "dorsaux",
  "haut_dos",
  "lombaires",
  "core",
  "core",
  "fessiers",
  "quadriceps",
  "ischios",
  "adducteurs",
  "mollets",
];
const zones = (ids: number[]) => [...new Set(ids.map((i) => muscles[i]!))];
const piliers: Record<string, string> = {
  push: "P1_poussee",
  pull: "P2_tirage",
  leg: "P3_squat",
  hinge: "P4_charniere",
};
const materiel: Record<string, string> = {
  door: "barre_traction",
  bars: "dips",
  band: "elastiques",
  dumbbells: "halteres",
};
export async function profilStreet(
  uid: string,
  tx: Lecteur = db,
  now = Date.now(),
) {
  const date = dayKey(now);
  const profile = await tx.query.streetProfiles.findFirst({
    where: eq(streetProfiles.userId, uid),
  });
  const prefs = profile?.preferences ?? {};
  const state = await tx.query.dailyStates.findFirst({
    where: and(eq(dailyStates.userId, uid), eq(dailyStates.date, date)),
  });
  const feu = feuObserve(state ?? null);
  const poids = await tx.query.bodyWeights.findFirst({
    where: eq(bodyWeights.userId, uid),
    orderBy: desc(bodyWeights.date),
  });
  const contraintes = await contraintesActives(uid, tx, date);
  const rows = await tx
    .select({ s: sessionLogs, l: setLogs, slug: exercises.slug })
    .from(sessionLogs)
    .innerJoin(setLogs, eq(setLogs.sessionLogId, sessionLogs.id))
    .innerJoin(
      exerciseInstances,
      eq(exerciseInstances.id, setLogs.exerciseInstanceId),
    )
    .innerJoin(exercises, eq(exercises.id, exerciseInstances.exerciseId))
    .where(
      and(
        eq(sessionLogs.userId, uid),
        isNull(sessionLogs.archiveLe),
        inArray(exercises.slug, [...parSlug.keys()]),
      ),
    )
    .orderBy(
      desc(sessionLogs.date),
      desc(sessionLogs.createdAt),
      setLogs.numeroSerie,
    );
  const ids = [...new Set(rows.map((r) => r.s.id))];
  const plans = ids.length
    ? await tx
        .select()
        .from(sessionPlanItems)
        .where(inArray(sessionPlanItems.sessionLogId, ids))
    : [];
  const log = ids.flatMap((id) => {
    const series = rows.filter((r) => r.s.id === id),
      s = series[0]!.s;
    const items = plans.filter((p) => p.sessionLogId === id);
    const partial =
      s.dureeMinutes == null ||
      s.street?.partial ||
      !items.length ||
      items.some(
        (p) =>
          series.filter((r) => r.l.exerciseInstanceId === p.exerciseInstanceId)
            .length < p.seriesCibles,
      );
    const logs = series.map(({ l, slug }) => {
      const r = parSlug.get(slug!)!,
        m = l.mesure,
        p = items.find((i) => i.exerciseInstanceId === l.exerciseInstanceId);
      return {
        eid: r.id,
        unit: r.unit,
        count: quantite(m, l.repsEffectuees),
        planned: p?.seriesCibles,
        target: p?.fourchetteRepsMin,
        rpe: l.rpeEffectif,
        rest: l.reposReelSecondes,
        restGoal: p?.reposSecondes,
        kg: m && "kg" in m ? m.kg : l.charge,
        ...(m && "kgGauche" in m
          ? { leftKg: m.kgGauche, rightKg: m.kgDroite }
          : {}),
        ...l.retour,
      };
    });
    const session = {
      date: Date.parse(s.date + "T00:00:00Z"),
      logs,
      partial,
      rounds: s.street?.rounds,
      reduced: s.street?.reduced,
    };
    return [{ ...session, adaptiveCredit: credited(session) }];
  });
  const origin = await tx.query.programmeBlocs.findFirst({
    where: and(
      eq(programmeBlocs.userId, uid),
      eq(programmeBlocs.typeCycle, "street"),
      isNull(programmeBlocs.archiveLe),
    ),
  });
  const week = origin
    ? Math.max(
        1,
        1 +
          Math.floor(
            (Date.parse(date) - Date.parse(origin.dateDebut)) / 604800000,
          ),
      )
    : 1;
  const inventory = prefs.inventory ?? {};
  const exclude = catalogue
    .filter(
      (r) =>
        contraintes.some((c) =>
          [
            ...zones(r.main),
            ...zones(r.secondary),
            ...zones(r.stabilizers),
          ].includes(c.muscle),
        ) ||
        (!prefs.advanced && (r.phase >= 4 || r.ballistic || r.weighted)),
    )
    .map((r) => r.id);
  const data = {
    profile: { weight: poids?.poids },
    inventory,
    log,
    stage: profile?.stage ?? 0,
    stageAt: profile?.stageAt?.getTime(),
    advanced: prefs.advanced,
    coaching: { ...prefs, exclude: [...exclude, ...(prefs.exclude ?? [])] },
    cycle: 4,
    days: {
      [date]: {
        recovered: feu === "vert",
        pain: feu === "rouge",
        sleep: state?.sommeilHeures ?? undefined,
        available: feu === "orange" ? "Courte" : undefined,
        energy: state?.energieDepart ? state.energieDepart / 2 : undefined,
      },
    },
  };
  const current = await tx.query.sessionLogs.findFirst({
    where: and(
      eq(sessionLogs.userId, uid),
      isNull(sessionLogs.archiveLe),
      isNull(sessionLogs.dureeMinutes),
      sql`${sessionLogs.street} is not null`,
    ),
    orderBy: desc(sessionLogs.createdAt),
  });
  const lieux = await tx
    .select({ id: gyms.id, nom: gyms.nom })
    .from(gyms)
    .where(and(eq(gyms.userId, uid), isNull(gyms.archiveLe)));
  const signals = await tx.query.techniqueReports.findMany({
    where: and(
      eq(techniqueReports.userId, uid),
      eq(techniqueReports.applique, true),
      rapportActif(uid),
    ),
    orderBy: desc(techniqueReports.createdAt),
  });
  const view = {
    ...semaine(data, week, now, signals),
    prefs,
    feu,
    lieux,
    date,
    active: !!profile,
    resume: current ? url(current) : null,
    nutrition: state?.nutrition,
  };
  return { view, data, origin };
}
function url(s: typeof sessionLogs.$inferSelect) {
  return (
    "/sessions/new/" +
    s.seanceTemplateId +
    "?gymId=" +
    s.gymId +
    "&sessionId=" +
    s.id
  );
}
export async function instanceStreet(
  tx: Lecteur,
  uid: string,
  gymId: string,
  id: number,
) {
  const r = mouvement(id),
    key = slug(id);
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('street-catalogue'))`,
  );
  const found = await tx
    .select()
    .from(exercises)
    .where(and(eq(exercises.slug, key), isNull(exercises.userId)));
  if (found.length > 1)
    throw new Refus(
      "Plusieurs fiches correspondent à " +
        r.fr +
        ". Rapprochement nécessaire.",
    );
  let ex = found[0];
  if (!ex) {
    const fit = CATALOGUE.find((x) => x.slug === key);
    [ex] = await tx
      .insert(exercises)
      .values({
        slug: key,
        origineStreet: id,
        nom: fit?.nom ?? r.fr,
        pilier: fit?.pilier ?? piliers[r.slot] ?? "core",
        categorieRole: fit?.categorieRole ?? "accessoire",
        type: fit?.type ?? "polyarticulaire",
        profilTension: fit?.profilTension ?? "mi_range",
        equipement:
          fit?.equipement ??
          (r.gear.length
            ? (materiel[r.gear[0]!] ?? "street_" + r.gear[0])
            : "poids_du_corps"),
        musclesPrincipaux: fit?.musclesPrincipaux ?? zones(r.main),
        musclesSecondaires: fit?.musclesSecondaires ?? zones(r.secondary),
        formatEffort: format(r),
        ficheTechnique: {
          description: r.description,
          positionDepart: r.start,
          execution: r.steps.join(" "),
          amplitude: r.range,
          respiration: r.breath,
        },
      })
      .returning();
  }
  if (!ex || ex.formatEffort !== format(r))
    throw new Refus("Format à rapprocher pour " + r.fr);
  const existing = await tx.query.exerciseInstances.findFirst({
    where: and(
      eq(exerciseInstances.exerciseId, ex.id),
      eq(exerciseInstances.gymId, gymId),
      eq(exerciseInstances.conventionCharge, convention(r)),
      isNull(exerciseInstances.archiveLe),
    ),
  });
  if (existing) return existing;
  const [inst] = await tx
    .insert(exerciseInstances)
    .values({
      userId: uid,
      gymId,
      exerciseId: ex.id,
      machineNom: r.fr,
      conventionCharge: convention(r),
      incrementsPossibles: [],
    })
    .returning();
  return inst!;
}
export const depart = z.strictObject({
  day: z.number().int().min(0).max(6),
  gymId: z.uuid().optional(),
  libre: z.array(z.int()).min(1).max(12).optional(),
  tours: z.int().min(1).max(5).optional(),
});
export async function ouvrirStreet(
  uid: string,
  p: z.infer<typeof depart>,
  tx: Lecteur,
) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${uid}))`);
  const { view, data, origin } = await profilStreet(uid, tx);
  if (view.resume) return view.resume;
  if (!view.active) throw new Refus("Sélectionne le programme.");
  const plan = view.plans[p.day]!;
  const rounds = p.libre ? p.tours : plan.cycles;
  const items: Item[] = p.libre
    ? p.libre.map((eid) => {
        const info = view.library.find((x) => x.id === eid);
        if (!info || info.reasons.length)
          throw new Refus(info?.reasons.join(" · ") || "Indisponible");
        return { eid, sets: rounds ?? 1, range: String(info.base) };
      })
    : plan.items;
  if (
    !items.length ||
    new Set(items.map((x) => x.eid)).size !== items.length ||
    view.stop
  )
    throw new Refus("Revois le bilan du jour et les exercices proposés.");
  for (const i of items) {
    const r = mouvement(i.eid);
    if (
      !Number.isFinite(dose(i)) ||
      dose(i) <= 0 ||
      missing(r, data, Math.max(i.kg ?? 0, i.leftKg ?? 0, i.rightKg ?? 0))
        .length
    )
      throw new Refus("Vérifie le matériel de " + r.fr);
  }
  let gymId = p.gymId ?? view.lieux[0]?.id;
  if (gymId && !view.lieux.some((l) => l.id === gymId))
    throw new Refus("Lieu indisponible");
  if (!gymId)
    gymId = (
      await tx
        .insert(gyms)
        .values({ nom: "Maison", userId: uid, equipementsDisponibles: [] })
        .returning()
    )[0]!.id;
  const bloc =
    origin ??
    (
      await tx
        .insert(programmeBlocs)
        .values({
          userId: uid,
          nom: "From Zero to Hero",
          typeCycle: "street",
          actif: false,
          dateDebut: view.date,
        })
        .returning()
    )[0]!;
  const title = p.libre
    ? rounds
      ? "Circuit libre"
      : "Séance libre"
    : plan.title;
  const template =
    (await tx.query.seanceTemplates.findFirst({
      where: and(
        eq(seanceTemplates.blocId, bloc.id),
        eq(seanceTemplates.nom, title),
      ),
    })) ??
    (
      await tx
        .insert(seanceTemplates)
        .values({
          blocId: bloc.id,
          nom: title,
          lettre: "SW",
          ordreDansSemaine: p.day + 1,
        })
        .returning()
    )[0]!;
  const [s] = await tx
    .insert(sessionLogs)
    .values({
      userId: uid,
      date: view.date,
      gymId,
      seanceTemplateId: template.id,
      feuBiologiqueJour: view.feu,
      street: {
        source: "fit",
        title,
        week: view.week,
        day: p.day,
        rounds,
        reduced: !p.libre && plan.reduced,
      },
    })
    .returning();
  for (const [index, i] of items.entries()) {
    const inst = await instanceStreet(tx, uid, gymId, i.eid);
    await tx.insert(sessionPlanItems).values({
      sessionLogId: s!.id,
      ordre: index + 1,
      exerciseInstanceId: inst.id,
      exerciseInstancePrevuId: inst.id,
      seriesCibles: rounds ?? i.sets,
      fourchetteRepsMin: dose(i),
      fourchetteRepsMax: dose(i),
      chargeCible: i.kg || null,
      reposSecondes: rounds
        ? index === items.length - 1
          ? plan.rest || 90
          : 15
        : (i.recovery ?? plan.rest),
      cibleStreet: cible(i),
      messageProgression: i.reason ?? null,
    });
  }
  return url(s!);
}

// Les machines survivent aux changements d'inventaire et de capacités.
// Recalculer les choix à l'affichage ET à la confirmation du remplacement.
export async function choixStreet(uid: string, sessionId: string, gymId: string) {
  const { view } = await profilStreet(uid);
  const permis = new Set(view.library.filter((m) => !m.reasons.length).map((m) => m.id));
  const programme = await db.query.sessionPlanItems.findMany({
    where: eq(sessionPlanItems.sessionLogId, sessionId),
    columns: { exerciseInstanceId: true },
  });
  const occupes = new Set(programme.map((x) => x.exerciseInstanceId));
  const parc = await db
    .select({ id: exerciseInstances.id, slug: exercises.slug, convention: exerciseInstances.conventionCharge, format: exercises.formatEffort })
    .from(exerciseInstances)
    .innerJoin(exercises, eq(exercises.id, exerciseInstances.exerciseId))
    .where(and(eq(exerciseInstances.gymId, gymId), isNull(exerciseInstances.archiveLe), isNull(exercises.userId)));
  const choix = new Map<string, { groupe: string; cible: string; quantite: number; possible: boolean }>();
  for (const i of parc) {
    const m = parSlug.get(i.slug ?? "");
    if (!m || i.convention !== convention(m) || i.format !== format(m)) continue;
    const possible = !view.stop && permis.has(m.id) && !occupes.has(i.id);
    if (!possible && !occupes.has(i.id)) continue;
    choix.set(i.id, {
      groupe: [m.slot, m.unit, i.format, i.convention].join("/"),
      cible: cible({ eid: m.id, sets: 1, range: String(m.base) }),
      quantite: m.base,
      possible,
    });
  }
  return choix;
}
